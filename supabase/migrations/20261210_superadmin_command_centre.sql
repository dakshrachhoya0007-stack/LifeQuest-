-- ============================================================================
-- Migration: 20261210_superadmin_command_centre.sql
-- Purpose:
--   LIFEQUEST SUPERADMIN COMMAND CENTRE (/superadmin)
--   1. Strict Supabase Auth trusted JWT claim check:
--      (auth.jwt() -> 'app_metadata' ->> 'role') = 'super_admin'
--      (Never trusts user_metadata, email, or client-editable profile columns.)
--   2. Reuses public.feedback_submissions & public.feedback_replies:
--      Adds admin_response, admin_responded_at, admin_responder_id columns
--      and hardens RLS so superadmin read/update policies validate app_metadata.role = 'super_admin'.
--   3. Creates immutable append-only public.superadmin_audit_logs.
--   4. Creates public.system_error_events for real health/error inspection.
--   5. Adds safe audited account_status / moderation_note inspection on public.profiles
--      (strictly read-only for XP/level/role; blocks client mutation via trigger).
--   6. Exposes SECURITY DEFINER superadmin RPCs that double-check public.is_super_admin().
-- Safety:
--   - Purely additive and idempotent. Does not break NEXORA or existing LIFEQUEST data.
--   - Never auto-promotes users or assigns roles by email.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. STRICT SUPERADMIN AUTHORIZATION HELPER (TRUSTED JWT app_metadata ONLY)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin';
$$;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_check()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin();
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_check() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_check() TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. SAFE MODERATION STATUS COLUMN ON PROFILES (CLIENT MUTATION BLOCKED)
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS moderation_note TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_account_status'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT chk_profiles_account_status
      CHECK (account_status IN ('active', 'flagged', 'suspended'));
  END IF;
END $$;

REVOKE UPDATE (account_status, moderation_note) ON public.profiles FROM PUBLIC, anon, authenticated;

-- Extend existing guard trigger so clients can never alter role, is_admin, account_status, or moderation_note
CREATE OR REPLACE FUNCTION public.guard_profiles_admin_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_setting('app.trusted_rpc', true), '') <> 'true'
     AND (
       current_user IN ('anon', 'authenticated')
       OR session_user IN ('anon', 'authenticated', 'authenticator')
       OR current_setting('role', true) IN ('anon', 'authenticated')
     ) THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_admin := false;
      NEW.role := 'player';
      NEW.account_status := 'active';
      NEW.moderation_note := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.is_admin IS DISTINCT FROM OLD.is_admin
         OR NEW.role IS DISTINCT FROM OLD.role
         OR NEW.account_status IS DISTINCT FROM OLD.account_status
         OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note THEN
        RAISE EXCEPTION 'Forbidden: role, admin, and moderation fields cannot be modified by client requests.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. EVOLVE EXISTING public.feedback_submissions & HARDEN SUPERADMIN RLS
-- ----------------------------------------------------------------------------

ALTER TABLE public.feedback_submissions
  ADD COLUMN IF NOT EXISTS admin_response TEXT,
  ADD COLUMN IF NOT EXISTS admin_responded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_responder_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Ensure resolved_at is tracked cleanly across Pending/Reviewing/Resolved/Rejected/Closed
CREATE OR REPLACE FUNCTION public.trg_feedback_submissions_timestamps()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IN ('Resolved', 'Closed') AND OLD.status NOT IN ('Resolved', 'Closed') THEN
      NEW.resolved_at := COALESCE(NEW.resolved_at, now());
    ELSIF NEW.status NOT IN ('Resolved', 'Closed') AND OLD.status IN ('Resolved', 'Closed') THEN
      NEW.resolved_at := NULL;
    END IF;
    IF NEW.is_public_approved = true AND OLD.is_public_approved = false THEN
      NEW.public_approved_at := COALESCE(NEW.public_approved_at, now());
    END IF;
    IF NEW.admin_response IS DISTINCT FROM OLD.admin_response AND NULLIF(btrim(COALESCE(NEW.admin_response, '')), '') IS NOT NULL THEN
      NEW.admin_responded_at := COALESCE(NEW.admin_responded_at, now());
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Enforce superadmin-only JWT claim on feedback admin RLS policies
DROP POLICY IF EXISTS feedback_submissions_admin_select_all ON public.feedback_submissions;
CREATE POLICY feedback_submissions_admin_select_all
  ON public.feedback_submissions
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
  );

DROP POLICY IF EXISTS feedback_submissions_admin_update_all ON public.feedback_submissions;
CREATE POLICY feedback_submissions_admin_update_all
  ON public.feedback_submissions
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
  );

-- Prevent non-superadmin player inserts from setting admin fields
DROP POLICY IF EXISTS feedback_submissions_player_insert_own ON public.feedback_submissions;
CREATE POLICY feedback_submissions_player_insert_own
  ON public.feedback_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status IN ('Pending', 'Submitted')
    AND is_public_approved = false
    AND duplicate_of_id IS NULL
    AND admin_notes IS NULL
    AND admin_response IS NULL
    AND admin_responded_at IS NULL
    AND admin_responder_id IS NULL
  );

DROP POLICY IF EXISTS feedback_replies_admin_select_all ON public.feedback_replies;
CREATE POLICY feedback_replies_admin_select_all
  ON public.feedback_replies
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
  );

DROP POLICY IF EXISTS feedback_replies_admin_insert ON public.feedback_replies;
CREATE POLICY feedback_replies_admin_insert
  ON public.feedback_replies
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
    AND sender_id = auth.uid()
  );

DROP POLICY IF EXISTS feedback_attachments_read_own_or_admin ON storage.objects;
CREATE POLICY feedback_attachments_read_own_or_admin
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR (
        auth.uid() IS NOT NULL
        AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
      )
    )
  );

-- Keep Feedback Centre existing admin RPCs strict as well:
CREATE OR REPLACE FUNCTION public.is_feedback_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin();
$$;

-- ----------------------------------------------------------------------------
-- 4. IMMUTABLE SUPERADMIN AUDIT LOGS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.superadmin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  admin_email TEXT,
  action TEXT NOT NULL CHECK (char_length(btrim(action)) BETWEEN 2 AND 120),
  target_table TEXT,
  target_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_superadmin_audit_logs_created
  ON public.superadmin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_superadmin_audit_logs_action
  ON public.superadmin_audit_logs (action, created_at DESC);

-- Prevent modification or deletion of audit history (append-only)
CREATE OR REPLACE FUNCTION public.trg_superadmin_audit_logs_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are append-only and cannot be modified or deleted.'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_superadmin_audit_logs_no_update_delete ON public.superadmin_audit_logs;
CREATE TRIGGER trg_superadmin_audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON public.superadmin_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_superadmin_audit_logs_immutable();

ALTER TABLE public.superadmin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS superadmin_audit_logs_select ON public.superadmin_audit_logs;
CREATE POLICY superadmin_audit_logs_select
  ON public.superadmin_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
  );

DROP POLICY IF EXISTS superadmin_audit_logs_insert ON public.superadmin_audit_logs;
CREATE POLICY superadmin_audit_logs_insert
  ON public.superadmin_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
    AND admin_id = auth.uid()
  );

-- ----------------------------------------------------------------------------
-- 5. SYSTEM ERROR EVENTS TABLE (FOR REAL HEALTH MONITORING)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.system_error_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL CHECK (char_length(btrim(source)) BETWEEN 2 AND 100),
  severity TEXT NOT NULL DEFAULT 'error' CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  message TEXT NOT NULL CHECK (char_length(btrim(message)) BETWEEN 2 AND 1000),
  context JSONB NOT NULL DEFAULT '{}'::jsonb,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_system_error_events_created
  ON public.system_error_events (created_at DESC);

ALTER TABLE public.system_error_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS system_error_events_superadmin_select ON public.system_error_events;
CREATE POLICY system_error_events_superadmin_select
  ON public.system_error_events
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
  );

DROP POLICY IF EXISTS system_error_events_superadmin_insert ON public.system_error_events;
CREATE POLICY system_error_events_superadmin_insert
  ON public.system_error_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'super_admin'
  );

-- Controlled RPC for safely logging sanitized runtime errors (read access strictly super_admin)
CREATE OR REPLACE FUNCTION public.rpc_log_system_error_event(
  p_source TEXT,
  p_severity TEXT DEFAULT 'error',
  p_message TEXT DEFAULT 'Runtime error',
  p_context JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sev TEXT := lower(btrim(COALESCE(p_severity, 'error')));
BEGIN
  IF v_sev NOT IN ('info', 'warning', 'error', 'critical') THEN
    v_sev := 'error';
  END IF;

  INSERT INTO public.system_error_events (source, severity, message, context, user_id)
  VALUES (
    left(COALESCE(NULLIF(btrim(p_source), ''), 'client'), 100),
    v_sev,
    left(COALESCE(NULLIF(btrim(p_message), ''), 'Unknown system event'), 1000),
    COALESCE(p_context, '{}'::jsonb),
    auth.uid()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_log_system_error_event(TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_log_system_error_event(TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. SUPERADMIN COMMAND CENTRE RPCs (STRICTLY GATED BY is_super_admin())
-- ----------------------------------------------------------------------------

-- A. Overview KPIs + recent rows (100% real DB aggregates)
CREATE OR REPLACE FUNCTION public.rpc_superadmin_get_overview()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_users INTEGER := 0;
  v_active_users_7d INTEGER := 0;
  v_fb_total INTEGER := 0;
  v_fb_pending INTEGER := 0;
  v_fb_reviewing INTEGER := 0;
  v_fb_resolved INTEGER := 0;
  v_fb_rejected INTEGER := 0;
  v_audit_total INTEGER := 0;
  v_errors_24h INTEGER := 0;
  v_failed_feedback INTEGER := 0;
  v_recent_feedback JSONB := '[]'::jsonb;
  v_recent_audits JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  SELECT
    count(*)::integer,
    count(*) FILTER (WHERE last_active_at >= now() - interval '7 days')::integer
  INTO v_total_users, v_active_users_7d
  FROM public.profiles;

  SELECT
    count(*)::integer,
    count(*) FILTER (WHERE status IN ('Pending', 'Submitted'))::integer,
    count(*) FILTER (WHERE status IN ('Reviewing', 'Under Review', 'In Progress'))::integer,
    count(*) FILTER (WHERE status IN ('Resolved', 'Closed'))::integer,
    count(*) FILTER (WHERE status = 'Rejected')::integer,
    count(*) FILTER (WHERE email_status = 'failed' OR email_error IS NOT NULL)::integer
  INTO v_fb_total, v_fb_pending, v_fb_reviewing, v_fb_resolved, v_fb_rejected, v_failed_feedback
  FROM public.feedback_submissions;

  SELECT count(*)::integer INTO v_audit_total FROM public.superadmin_audit_logs;
  SELECT count(*)::integer INTO v_errors_24h FROM public.system_error_events WHERE created_at >= now() - interval '24 hours';

  SELECT COALESCE(jsonb_agg(row_to_json(rf)), '[]'::jsonb)
  INTO v_recent_feedback
  FROM (
    SELECT
      s.id,
      s.ticket_number,
      s.user_id,
      COALESCE(NULLIF(btrim(p.username), ''), NULLIF(btrim(s.username), ''), CASE WHEN s.user_id IS NULL THEN 'Guest' ELSE 'Champion' END) AS username,
      s.category,
      s.priority,
      s.title,
      s.status,
      s.created_at
    FROM public.feedback_submissions s
    LEFT JOIN public.profiles p ON p.id = s.user_id
    ORDER BY s.created_at DESC
    LIMIT 6
  ) rf;

  SELECT COALESCE(jsonb_agg(row_to_json(ra)), '[]'::jsonb)
  INTO v_recent_audits
  FROM (
    SELECT id, admin_id, admin_email, action, target_table, target_id, details, created_at
    FROM public.superadmin_audit_logs
    ORDER BY created_at DESC
    LIMIT 6
  ) ra;

  RETURN jsonb_build_object(
    'metrics', jsonb_build_object(
      'totalUsers', v_total_users,
      'activeUsers7d', v_active_users_7d,
      'feedbackTotal', v_fb_total,
      'feedbackPending', v_fb_pending,
      'feedbackReviewing', v_fb_reviewing,
      'feedbackResolved', v_fb_resolved,
      'feedbackRejected', v_fb_rejected,
      'auditEventsTotal', v_audit_total,
      'errorEvents24h', v_errors_24h,
      'failedFeedbackCount', v_failed_feedback
    ),
    'recentFeedback', v_recent_feedback,
    'recentAuditLogs', v_recent_audits
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_get_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_get_overview() TO authenticated;

-- B. Feedback Management Listing (with filters, search, sort, user email, response history)
CREATE OR REPLACE FUNCTION public.rpc_superadmin_list_feedback(
  p_status TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_sort_dir TEXT DEFAULT 'desc'
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_search TEXT := lower(btrim(COALESCE(p_search, '')));
  v_status TEXT := NULLIF(btrim(COALESCE(p_status, '')), '');
  v_category TEXT := NULLIF(btrim(COALESCE(p_category, '')), '');
  v_asc BOOLEAN := lower(btrim(COALESCE(p_sort_dir, 'desc'))) = 'asc';
  v_items JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(item_row), '[]'::jsonb)
  INTO v_items
  FROM (
    SELECT jsonb_build_object(
      'id', s.id,
      'ticketNumber', s.ticket_number,
      'userId', s.user_id,
      'username', COALESCE(NULLIF(btrim(p.username), ''), NULLIF(btrim(s.username), ''), CASE WHEN s.user_id IS NULL THEN 'Guest' ELSE 'Champion' END),
      'userEmail', u.email,
      'submissionType', s.submission_type,
      'category', s.category,
      'priority', s.priority,
      'title', s.title,
      'description', s.description,
      'reproductionSteps', s.reproduction_steps,
      'expectedBehavior', s.expected_behavior,
      'actualBehavior', s.actual_behavior,
      'deviceInfo', s.device_info,
      'attachmentPath', s.attachment_path,
      'attachmentName', s.attachment_name,
      'status', s.status,
      'adminNotes', s.admin_notes,
      'adminResponse', s.admin_response,
      'adminRespondedAt', s.admin_responded_at,
      'adminResponderId', s.admin_responder_id,
      'isPublicApproved', s.is_public_approved,
      'duplicateOfId', s.duplicate_of_id,
      'resolvedAt', s.resolved_at,
      'emailStatus', s.email_status,
      'emailError', s.email_error,
      'createdAt', s.created_at,
      'updatedAt', s.updated_at,
      'replies', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'submissionId', r.submission_id,
            'senderId', r.sender_id,
            'senderRole', r.sender_role,
            'message', r.message,
            'isInternal', r.is_internal,
            'createdAt', r.created_at
          )
          ORDER BY r.created_at ASC
        )
        FROM public.feedback_replies r
        WHERE r.submission_id = s.id
      ), '[]'::jsonb)
    ) AS item_row
    FROM public.feedback_submissions s
    LEFT JOIN public.profiles p ON p.id = s.user_id
    LEFT JOIN auth.users u ON u.id = s.user_id
    WHERE (v_status IS NULL OR s.status = v_status)
      AND (v_category IS NULL OR s.category = v_category)
      AND (
        v_search = ''
        OR lower(COALESCE(s.title, '')) LIKE '%' || v_search || '%'
        OR lower(COALESCE(s.description, '')) LIKE '%' || v_search || '%'
        OR lower(COALESCE(s.ticket_number, '')) LIKE '%' || v_search || '%'
        OR lower(COALESCE(p.username, s.username, '')) LIKE '%' || v_search || '%'
        OR lower(COALESCE(u.email, '')) LIKE '%' || v_search || '%'
      )
    ORDER BY
      CASE WHEN v_asc THEN s.created_at END ASC,
      CASE WHEN NOT v_asc THEN s.created_at END DESC
  ) q;

  RETURN jsonb_build_object('reports', v_items);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_list_feedback(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_list_feedback(TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- C. Feedback Update + Admin Response + Notification + Mandatory Audit Log
CREATE OR REPLACE FUNCTION public.rpc_superadmin_update_feedback(
  p_report_id UUID,
  p_status TEXT DEFAULT NULL,
  p_admin_response TEXT DEFAULT NULL,
  p_admin_notes TEXT DEFAULT NULL,
  p_priority TEXT DEFAULT NULL,
  p_is_public_approved BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_admin_email TEXT := NULLIF(btrim(COALESCE(auth.jwt() ->> 'email', '')), '');
  v_row public.feedback_submissions%ROWTYPE;
  v_old_status TEXT;
  v_clean_response TEXT := NULLIF(left(btrim(COALESCE(p_admin_response, '')), 3000), '');
  v_clean_notes TEXT := NULLIF(left(btrim(COALESCE(p_admin_notes, '')), 2000), '');
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM public.feedback_submissions
  WHERE id = p_report_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Feedback submission not found.');
  END IF;

  v_old_status := v_row.status;

  IF p_status IS NOT NULL AND btrim(p_status) <> '' THEN
    IF p_status NOT IN ('Pending', 'Reviewing', 'Resolved', 'Rejected', 'Submitted', 'Under Review', 'In Progress', 'Closed') THEN
      RETURN jsonb_build_object('success', false, 'error', 'Invalid status value.');
    END IF;
    v_row.status := p_status;
  END IF;

  IF p_priority IS NOT NULL AND btrim(p_priority) <> '' THEN
    IF p_priority NOT IN ('Low', 'Medium', 'High', 'Critical') THEN
      RETURN jsonb_build_object('success', false, 'error', 'Invalid priority value.');
    END IF;
    v_row.priority := p_priority;
  END IF;

  IF p_is_public_approved IS NOT NULL THEN
    IF p_is_public_approved = true AND v_row.category <> 'Feature Request' THEN
      RETURN jsonb_build_object('success', false, 'error', 'Only Feature Request submissions can be approved for Community Suggestions.');
    END IF;
    v_row.is_public_approved := p_is_public_approved;
  END IF;

  IF p_admin_notes IS NOT NULL THEN
    v_row.admin_notes := v_clean_notes;
  END IF;

  IF v_clean_response IS NOT NULL THEN
    v_row.admin_response := v_clean_response;
    v_row.admin_responded_at := now();
    v_row.admin_responder_id := v_admin_id;
  END IF;

  UPDATE public.feedback_submissions
  SET
    status = v_row.status,
    priority = v_row.priority,
    is_public_approved = v_row.is_public_approved,
    admin_notes = v_row.admin_notes,
    admin_response = v_row.admin_response,
    admin_responded_at = v_row.admin_responded_at,
    admin_responder_id = v_row.admin_responder_id
  WHERE id = p_report_id
  RETURNING * INTO v_row;

  IF v_clean_response IS NOT NULL THEN
    INSERT INTO public.feedback_replies (submission_id, sender_id, sender_role, message, is_internal)
    VALUES (v_row.id, v_admin_id, 'admin', v_clean_response, false);
  END IF;

  IF v_row.user_id IS NOT NULL AND (v_row.status IS DISTINCT FROM v_old_status OR v_clean_response IS NOT NULL) THEN
    PERFORM public.rpc_emit_feedback_notification(
      v_row.user_id,
      v_row.id,
      format('sa_fb_%s_%s_%s', v_row.id::text, v_row.status, extract(epoch FROM now())::bigint::text),
      CASE
        WHEN v_clean_response IS NOT NULL THEN format('Admin updated %s (%s): %s', v_row.ticket_number, v_row.status, left(v_clean_response, 180))
        ELSE format('Your feedback ticket %s moved to %s.', v_row.ticket_number, v_row.status)
      END
    );
  END IF;

  INSERT INTO public.superadmin_audit_logs (admin_id, admin_email, action, target_table, target_id, details)
  VALUES (
    v_admin_id,
    v_admin_email,
    'feedback.update',
    'feedback_submissions',
    v_row.id::text,
    jsonb_build_object(
      'ticketNumber', v_row.ticket_number,
      'previousStatus', v_old_status,
      'newStatus', v_row.status,
      'priority', v_row.priority,
      'responseAdded', v_clean_response IS NOT NULL
    )
  );

  RETURN jsonb_build_object('success', true, 'report', to_jsonb(v_row));
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_update_feedback(UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_update_feedback(UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

-- D. User Management Listing (Read-only profile metrics + feedback counts; no XP/role edit)
CREATE OR REPLACE FUNCTION public.rpc_superadmin_list_users(
  p_search TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_search TEXT := lower(btrim(COALESCE(p_search, '')));
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_offset INTEGER := GREATEST(COALESCE(p_offset, 0), 0);
  v_total INTEGER := 0;
  v_users JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  SELECT count(*)::integer
  INTO v_total
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  WHERE v_search = ''
     OR lower(COALESCE(p.username, '')) LIKE '%' || v_search || '%'
     OR lower(COALESCE(p.character_class, '')) LIKE '%' || v_search || '%'
     OR lower(COALESCE(u.email, '')) LIKE '%' || v_search || '%'
     OR p.id::text LIKE '%' || v_search || '%';

  SELECT COALESCE(jsonb_agg(u_row), '[]'::jsonb)
  INTO v_users
  FROM (
    SELECT jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'email', u.email,
      'characterClass', p.character_class,
      'level', p.level,
      'totalXp', p.total_xp,
      'aetherRank', p.aether_rank,
      'currentStreak', p.current_streak,
      'totalWorkoutsCompleted', p.total_workouts_completed,
      'accountStatus', p.account_status,
      'moderationNote', p.moderation_note,
      'isOnboarded', p.is_onboarded,
      'feedbackCount', COALESCE(fb.cnt, 0),
      'appRole', NULLIF(lower(btrim(COALESCE(u.raw_app_meta_data ->> 'role', ''))), ''),
      'lastActiveAt', p.last_active_at,
      'createdAt', p.created_at
    ) AS u_row
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    LEFT JOIN LATERAL (
      SELECT count(*)::integer AS cnt
      FROM public.feedback_submissions s
      WHERE s.user_id = p.id
    ) fb ON true
    WHERE v_search = ''
       OR lower(COALESCE(p.username, '')) LIKE '%' || v_search || '%'
       OR lower(COALESCE(p.character_class, '')) LIKE '%' || v_search || '%'
       OR lower(COALESCE(u.email, '')) LIKE '%' || v_search || '%'
       OR p.id::text LIKE '%' || v_search || '%'
    ORDER BY p.created_at DESC
    LIMIT v_limit
    OFFSET v_offset
  ) q;

  RETURN jsonb_build_object('users', v_users, 'total', v_total);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_list_users(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_list_users(TEXT, INTEGER, INTEGER) TO authenticated;

-- E. Audited Safe Moderation Flag / Suspend / Restore (never alters XP/level/role)
CREATE OR REPLACE FUNCTION public.rpc_superadmin_update_user_status(
  p_target_user_id UUID,
  p_account_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_admin_email TEXT := NULLIF(btrim(COALESCE(auth.jwt() ->> 'email', '')), '');
  v_status TEXT := lower(btrim(COALESCE(p_account_status, '')));
  v_reason TEXT := NULLIF(left(btrim(COALESCE(p_reason, '')), 500), '');
  v_prev_status TEXT;
  v_username TEXT;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  IF v_status NOT IN ('active', 'flagged', 'suspended') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid account status.');
  END IF;

  IF p_target_user_id = v_admin_id AND v_status = 'suspended' THEN
    RETURN jsonb_build_object('success', false, 'error', 'You cannot suspend your own superadmin account.');
  END IF;

  SELECT account_status, username
  INTO v_prev_status, v_username
  FROM public.profiles
  WHERE id = p_target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Target player profile not found.');
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);

  UPDATE public.profiles
  SET
    account_status = v_status,
    moderation_note = v_reason
  WHERE id = p_target_user_id;

  PERFORM set_config('app.trusted_rpc', 'false', true);

  INSERT INTO public.superadmin_audit_logs (admin_id, admin_email, action, target_table, target_id, details)
  VALUES (
    v_admin_id,
    v_admin_email,
    'user.account_status_update',
    'profiles',
    p_target_user_id::text,
    jsonb_build_object(
      'username', v_username,
      'previousStatus', v_prev_status,
      'newStatus', v_status,
      'reason', v_reason
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'userId', p_target_user_id,
    'accountStatus', v_status,
    'moderationNote', v_reason
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_update_user_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_update_user_status(UUID, TEXT, TEXT) TO authenticated;

-- F. Reports & Analytics (100% real DB aggregations)
CREATE OR REPLACE FUNCTION public.rpc_superadmin_get_analytics()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_by_status JSONB := '[]'::jsonb;
  v_by_category JSONB := '[]'::jsonb;
  v_by_priority JSONB := '[]'::jsonb;
  v_daily_activity JSONB := '[]'::jsonb;
  v_total_feedback INTEGER := 0;
  v_resolved_feedback INTEGER := 0;
  v_avg_resolution_hours NUMERIC := NULL;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  SELECT
    count(*)::integer,
    count(*) FILTER (WHERE status IN ('Resolved', 'Closed'))::integer,
    round((avg(extract(epoch FROM (resolved_at - created_at)) / 3600.0) FILTER (WHERE resolved_at IS NOT NULL))::numeric, 1)
  INTO v_total_feedback, v_resolved_feedback, v_avg_resolution_hours
  FROM public.feedback_submissions;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('label', status, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
  INTO v_by_status
  FROM (SELECT status, count(*)::integer AS cnt FROM public.feedback_submissions GROUP BY status) s;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('label', category, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
  INTO v_by_category
  FROM (SELECT category, count(*)::integer AS cnt FROM public.feedback_submissions GROUP BY category) c;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('label', priority, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
  INTO v_by_priority
  FROM (SELECT priority, count(*)::integer AS cnt FROM public.feedback_submissions GROUP BY priority) p;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'day', to_char(d::date, 'YYYY-MM-DD'),
      'feedbackCount', COALESCE(fb.cnt, 0),
      'newUsers', COALESCE(pr.cnt, 0)
    )
    ORDER BY d ASC
  ), '[]'::jsonb)
  INTO v_daily_activity
  FROM generate_series((now() AT TIME ZONE 'UTC')::date - 13, (now() AT TIME ZONE 'UTC')::date, interval '1 day') AS d
  LEFT JOIN (
    SELECT (created_at AT TIME ZONE 'UTC')::date AS dt, count(*)::integer AS cnt
    FROM public.feedback_submissions
    WHERE created_at >= (now() AT TIME ZONE 'UTC')::date - 13
    GROUP BY 1
  ) fb ON fb.dt = d::date
  LEFT JOIN (
    SELECT (created_at AT TIME ZONE 'UTC')::date AS dt, count(*)::integer AS cnt
    FROM public.profiles
    WHERE created_at >= (now() AT TIME ZONE 'UTC')::date - 13
    GROUP BY 1
  ) pr ON pr.dt = d::date;

  RETURN jsonb_build_object(
    'totalFeedback', v_total_feedback,
    'resolvedFeedback', v_resolved_feedback,
    'resolutionRatePct', CASE WHEN v_total_feedback > 0 THEN round((v_resolved_feedback::numeric / v_total_feedback::numeric) * 100.0, 1) ELSE 0 END,
    'avgResolutionHours', v_avg_resolution_hours,
    'byStatus', v_by_status,
    'byCategory', v_by_category,
    'byPriority', v_by_priority,
    'dailyActivity', v_daily_activity
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_get_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_get_analytics() TO authenticated;

-- G. System Health DB Check & Real Error Events
CREATE OR REPLACE FUNCTION public.rpc_superadmin_get_system_health()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_failed_feedback JSONB := '[]'::jsonb;
  v_recent_errors JSONB := '[]'::jsonb;
  v_error_count_24h INTEGER := 0;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  SELECT count(*)::integer
  INTO v_error_count_24h
  FROM public.system_error_events
  WHERE created_at >= now() - interval '24 hours';

  SELECT COALESCE(jsonb_agg(row_to_json(fe)), '[]'::jsonb)
  INTO v_failed_feedback
  FROM (
    SELECT id, ticket_number, title, email_status, email_error, created_at
    FROM public.feedback_submissions
    WHERE email_status = 'failed' OR email_error IS NOT NULL
    ORDER BY created_at DESC
    LIMIT 15
  ) fe;

  SELECT COALESCE(jsonb_agg(row_to_json(ee)), '[]'::jsonb)
  INTO v_recent_errors
  FROM (
    SELECT id, source, severity, message, context, user_id, created_at
    FROM public.system_error_events
    ORDER BY created_at DESC
    LIMIT 25
  ) ee;

  RETURN jsonb_build_object(
    'databaseOk', true,
    'errorCount24h', v_error_count_24h,
    'failedFeedbackSubmissions', v_failed_feedback,
    'recentErrorEvents', v_recent_errors
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_get_system_health() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_get_system_health() TO authenticated;

-- H. Security & Audit Logs Listing
CREATE OR REPLACE FUNCTION public.rpc_superadmin_list_audit_logs(
  p_action TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 100
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_action TEXT := NULLIF(btrim(COALESCE(p_action, '')), '');
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 100), 1), 300);
  v_logs JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(l)), '[]'::jsonb)
  INTO v_logs
  FROM (
    SELECT
      id,
      admin_id AS "adminId",
      admin_email AS "adminEmail",
      action,
      target_table AS "targetTable",
      target_id AS "targetId",
      details,
      created_at AS "createdAt"
    FROM public.superadmin_audit_logs
    WHERE v_action IS NULL OR action = v_action
    ORDER BY created_at DESC
    LIMIT v_limit
  ) l;

  RETURN jsonb_build_object('logs', v_logs);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_list_audit_logs(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_list_audit_logs(TEXT, INTEGER) TO authenticated;

COMMIT;

-- ============================================================================
-- PHASE 8 — TRUSTED SUPERADMIN ROLE ASSIGNMENT (RUN MANUALLY IN SUPABASE SQL EDITOR)
-- Never run role assignment from frontend client code or auto-promote emails.
-- Replace 'your-admin-email@example.com' with your verified Supabase Auth user email:
--
-- UPDATE auth.users
-- SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role":"super_admin"}'::jsonb
-- WHERE email = 'your-admin-email@example.com';
--
-- To revoke super_admin role immediately (takes effect on next token refresh):
-- UPDATE auth.users
-- SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) - 'role'
-- WHERE email = 'your-admin-email@example.com';
-- ============================================================================
