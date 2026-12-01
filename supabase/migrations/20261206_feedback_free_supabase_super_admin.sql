-- ============================================================================
-- Migration: 20261206_feedback_free_supabase_super_admin.sql
-- Purpose:
--   1. Verify existing database admin / super_admin roles strictly in Supabase
--      (never grant or promote roles based on email; guard role/is_admin columns).
--   2. Enable 100% free Supabase database-backed in-app notifications for both
--      submitting players and existing super_admin/admin accounts via triggers.
--   3. Keep email notifications optional and disabled by default ('disabled').
--   4. Provide RLS-enforced SECURITY DEFINER RPCs for Feedback Centre triage.
-- Safety:
--   - Purely additive and idempotent.
--   - Preserves ALL existing user accounts, roles, profiles, XP, and reports.
--   - Never auto-promotes or grants admin roles by email.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. VERIFY EXISTING DB ROLES & HARDEN PROFILE ROLE/ADMIN COLUMNS
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'player';

-- Defense-in-depth: clients (anon/authenticated) may never directly update role or is_admin
REVOKE UPDATE (role, is_admin) ON public.profiles FROM PUBLIC, anon, authenticated;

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
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.is_admin IS DISTINCT FROM OLD.is_admin
         OR NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Forbidden: role and admin privileges cannot be modified from client requests.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_guard_admin_columns ON public.profiles;
CREATE TRIGGER trg_profiles_guard_admin_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profiles_admin_columns();

-- Strictly verify existing database super_admin / admin role for auth.uid()
-- Checks:
--   1) public.profiles (role IN ('super_admin', 'admin') OR is_admin = true)
--   2) server-signed JWT app_metadata.role IN ('super_admin', 'admin') (never user_metadata or email)
--   3) optional public.user_roles(user_id, role) table if present
CREATE OR REPLACE FUNCTION public.is_feedback_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_app_role TEXT := lower(btrim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '')));
  v_has_profile_admin BOOLEAN := false;
  v_has_user_role BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  IF v_app_role IN ('super_admin', 'admin') THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = v_uid
      AND (
        p.is_admin = true
        OR lower(btrim(COALESCE(p.role, ''))) IN ('super_admin', 'admin')
      )
  ) INTO v_has_profile_admin;

  IF v_has_profile_admin THEN
    RETURN true;
  END IF;

  IF to_regclass('public.user_roles') IS NOT NULL THEN
    BEGIN
      EXECUTE
        'SELECT EXISTS (
           SELECT 1
           FROM public.user_roles ur
           WHERE ur.user_id = $1
             AND lower(btrim(COALESCE(ur.role::text, ''''))) IN (''super_admin'', ''admin'')
         )'
        INTO v_has_user_role
        USING v_uid;
    EXCEPTION
      WHEN OTHERS THEN
        v_has_user_role := false;
    END;
  END IF;

  RETURN COALESCE(v_has_user_role, false);
END;
$$;

REVOKE ALL ON FUNCTION public.is_feedback_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_feedback_admin() TO authenticated;

-- Explicit RPC so clients can ask Supabase whether their verified account is a DB admin
CREATE OR REPLACE FUNCTION public.rpc_check_is_feedback_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_feedback_admin();
$$;

REVOKE ALL ON FUNCTION public.rpc_check_is_feedback_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_check_is_feedback_admin() TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. EXTEND FEEDBACK SUBMISSIONS FOR FREE IN-APP MODE & VALIDATION GUARDS
-- ----------------------------------------------------------------------------

ALTER TABLE public.feedback_submissions
  ADD COLUMN IF NOT EXISTS submission_type TEXT NOT NULL DEFAULT 'general_feedback',
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS email_status TEXT NOT NULL DEFAULT 'disabled',
  ADD COLUMN IF NOT EXISTS email_error TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_feedback_submissions_submission_type'
  ) THEN
    ALTER TABLE public.feedback_submissions
      ADD CONSTRAINT chk_feedback_submissions_submission_type
      CHECK (submission_type IN ('bug_report', 'general_feedback'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_feedback_submissions_email_status'
  ) THEN
    ALTER TABLE public.feedback_submissions
      ADD CONSTRAINT chk_feedback_submissions_email_status
      CHECK (email_status IN ('disabled', 'pending', 'sent', 'failed', 'not_configured'));
  END IF;
END $$;

-- Enforce duplicate-window & anti-spam rate limiting under direct RLS inserts
CREATE OR REPLACE FUNCTION public.trg_feedback_submissions_before_insert_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_title_compact TEXT := regexp_replace(COALESCE(NEW.title, ''), '\s+', '', 'g');
  v_desc_compact TEXT := regexp_replace(COALESCE(NEW.description, ''), '\s+', '', 'g');
  v_recent_count INTEGER := 0;
  v_dup_ticket TEXT := NULL;
BEGIN
  NEW.title := btrim(COALESCE(NEW.title, ''));
  NEW.description := btrim(COALESCE(NEW.description, ''));

  IF NEW.category IN ('Bug Report', 'Performance Issue', 'Account Problem') THEN
    NEW.submission_type := 'bug_report';
  ELSIF NEW.category = 'Feature Request' THEN
    NEW.submission_type := 'general_feedback';
  ELSIF NEW.submission_type NOT IN ('bug_report', 'general_feedback') THEN
    NEW.submission_type := 'general_feedback';
  END IF;

  IF NEW.email_status IS NULL OR NEW.email_status NOT IN ('disabled', 'pending', 'sent', 'failed', 'not_configured') THEN
    NEW.email_status := 'disabled';
  END IF;

  IF v_title_compact ~ '^(.)\1+$' OR char_length(v_title_compact) < 3 THEN
    RAISE EXCEPTION 'Please enter a meaningful title between 3 and 140 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF v_desc_compact ~ '^(.)\1+$' OR char_length(v_desc_compact) < 8 THEN
    RAISE EXCEPTION 'Detailed description must contain meaningful details (10 to 4000 characters).'
      USING ERRCODE = '22023';
  END IF;

  IF v_uid IS NOT NULL
     AND (
       current_user IN ('anon', 'authenticated')
       OR session_user IN ('anon', 'authenticated', 'authenticator')
       OR current_setting('role', true) IN ('anon', 'authenticated')
     ) THEN
    SELECT s.ticket_number
    INTO v_dup_ticket
    FROM public.feedback_submissions s
    WHERE s.user_id = v_uid
      AND s.category = NEW.category
      AND lower(s.title) = lower(NEW.title)
      AND lower(s.description) = lower(NEW.description)
      AND s.created_at > now() - interval '60 seconds'
    LIMIT 1;

    IF v_dup_ticket IS NOT NULL THEN
      RAISE EXCEPTION 'Duplicate submission detected (%). Your previous report was already recorded.', v_dup_ticket
        USING ERRCODE = '23505';
    END IF;

    SELECT count(*)::integer
    INTO v_recent_count
    FROM public.feedback_submissions s
    WHERE s.user_id = v_uid
      AND s.created_at > now() - interval '15 minutes';

    IF v_recent_count >= 5 THEN
      RAISE EXCEPTION 'Submission rate limit reached (max 5 reports per 15 minutes). Please wait before submitting again.'
        USING ERRCODE = '54000';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_feedback_submissions_before_insert_guard ON public.feedback_submissions;
CREATE TRIGGER trg_feedback_submissions_before_insert_guard
  BEFORE INSERT ON public.feedback_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_feedback_submissions_before_insert_guard();

-- ----------------------------------------------------------------------------
-- 3. SUPABASE DB-BACKED IN-APP NOTIFICATIONS (PLAYERS + DB ADMINS)
-- ----------------------------------------------------------------------------

-- Fix conflict target on public.notifications partial unique index (WHERE event_key IS NOT NULL)
CREATE OR REPLACE FUNCTION public.rpc_emit_feedback_notification(
  p_user_id UUID,
  p_submission_id UUID,
  p_event_key TEXT,
  p_message TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_key TEXT := left(btrim(COALESCE(p_event_key, '')), 140);
BEGIN
  IF p_user_id IS NULL OR p_submission_id IS NULL OR v_event_key = '' THEN
    RETURN;
  END IF;

  INSERT INTO public.feedback_notifications (user_id, submission_id, event_key, message, is_read)
  VALUES (p_user_id, p_submission_id, v_event_key, left(btrim(COALESCE(p_message, '')), 500), false)
  ON CONFLICT (user_id, event_key) DO NOTHING;

  INSERT INTO public.notifications (user_id, category, preference_key, event_key, type, title, body, action_tab, payload)
  VALUES (
    p_user_id,
    'player_progression',
    'achievement',
    v_event_key,
    'feedback_status_update',
    'Feedback Centre Update',
    left(btrim(COALESCE(p_message, '')), 320),
    'feedback',
    jsonb_build_object('actionTab', 'feedback', 'submissionId', p_submission_id)
  )
  ON CONFLICT (user_id, event_key) WHERE event_key IS NOT NULL DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_emit_feedback_notification(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- Notify all existing database super_admin / admin users cleanly inside public.notifications
CREATE OR REPLACE FUNCTION public._notify_feedback_admins(
  p_submission_id UUID,
  p_ticket_number TEXT,
  p_submission_type TEXT,
  p_category TEXT,
  p_priority TEXT,
  p_title TEXT,
  p_submitter_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_submitter_name TEXT := 'Champion';
  v_admin_uid UUID;
  v_admin_ids UUID[] := ARRAY[]::UUID[];
  v_extra_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  SELECT COALESCE(NULLIF(btrim(p.username), ''), 'Champion')
  INTO v_submitter_name
  FROM public.profiles p
  WHERE p.id = p_submitter_id;

  SELECT COALESCE(array_agg(p.id), ARRAY[]::UUID[])
  INTO v_admin_ids
  FROM public.profiles p
  WHERE p.is_admin = true
     OR lower(btrim(COALESCE(p.role, ''))) IN ('super_admin', 'admin');

  IF to_regclass('public.user_roles') IS NOT NULL THEN
    BEGIN
      EXECUTE
        'SELECT COALESCE(array_agg(ur.user_id), ARRAY[]::UUID[])
         FROM public.user_roles ur
         WHERE lower(btrim(COALESCE(ur.role::text, ''''))) IN (''super_admin'', ''admin'')'
        INTO v_extra_ids;
      IF v_extra_ids IS NOT NULL AND array_length(v_extra_ids, 1) > 0 THEN
        SELECT COALESCE(array_agg(DISTINCT x), ARRAY[]::UUID[])
        INTO v_admin_ids
        FROM unnest(v_admin_ids || v_extra_ids) AS x;
      END IF;
    EXCEPTION
      WHEN OTHERS THEN
        NULL;
    END;
  END IF;

  IF v_admin_ids IS NULL OR array_length(v_admin_ids, 1) IS NULL THEN
    RETURN;
  END IF;

  FOREACH v_admin_uid IN ARRAY v_admin_ids LOOP
    INSERT INTO public.notifications (
      user_id,
      category,
      preference_key,
      event_key,
      type,
      title,
      body,
      action_tab,
      payload
    )
    VALUES (
      v_admin_uid,
      'player_progression',
      'achievement',
      left(format('fb_admin:%s:%s', p_submission_id::text, v_admin_uid::text), 140),
      'feedback_admin_alert',
      left(format('[%s] %s: %s', p_ticket_number, p_category, p_title), 140),
      left(format('Priority %s submitted by %s.', p_priority, COALESCE(v_submitter_name, p_submitter_id::text)), 300),
      'feedback',
      jsonb_build_object(
        'actionTab', 'feedback',
        'reportId', p_submission_id,
        'ticketNumber', p_ticket_number,
        'submissionType', p_submission_type,
        'category', p_category,
        'priority', p_priority,
        'title', p_title,
        'submitterId', p_submitter_id,
        'submitterUsername', COALESCE(v_submitter_name, 'Champion')
      )
    )
    ON CONFLICT (user_id, event_key) WHERE event_key IS NOT NULL DO NOTHING;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public._notify_feedback_admins(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- Trigger: submission created -> notify player + notify existing DB admins
CREATE OR REPLACE FUNCTION public.trg_feedback_submissions_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.rpc_emit_feedback_notification(
    NEW.user_id,
    NEW.id,
    format('fb_submitted:%s', NEW.id::text),
    format('Ticket %s ("%s") was received under %s.', NEW.ticket_number, NEW.title, NEW.category)
  );

  PERFORM public._notify_feedback_admins(
    NEW.id,
    NEW.ticket_number,
    NEW.submission_type,
    NEW.category,
    NEW.priority,
    NEW.title,
    NEW.user_id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_feedback_submissions_after_insert ON public.feedback_submissions;
CREATE TRIGGER trg_feedback_submissions_after_insert
  AFTER INSERT ON public.feedback_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_feedback_submissions_after_insert();

-- Trigger: status change or Feature Request approval -> notify player
CREATE OR REPLACE FUNCTION public.trg_feedback_submissions_after_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.rpc_emit_feedback_notification(
      NEW.user_id,
      NEW.id,
      format('fb_status:%s:%s:%s', NEW.id::text, NEW.status, extract(epoch FROM clock_timestamp())::bigint),
      format('Ticket %s ("%s") moved to %s.', NEW.ticket_number, NEW.title, NEW.status)
    );
  END IF;

  IF NEW.is_public_approved = true AND OLD.is_public_approved = false THEN
    PERFORM public.rpc_emit_feedback_notification(
      NEW.user_id,
      NEW.id,
      format('fb_approved:%s', NEW.id::text),
      format('Your Feature Request %s ("%s") was approved for Community Voting!', NEW.ticket_number, NEW.title)
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_feedback_submissions_after_update ON public.feedback_submissions;
CREATE TRIGGER trg_feedback_submissions_after_update
  AFTER UPDATE ON public.feedback_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_feedback_submissions_after_update();

-- Trigger: public admin reply -> notify player (NEVER notify for internal notes)
CREATE OR REPLACE FUNCTION public.trg_feedback_replies_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner_id UUID;
  v_ticket TEXT;
  v_title TEXT;
BEGIN
  IF NEW.is_internal = true THEN
    RETURN NEW;
  END IF;

  SELECT s.user_id, s.ticket_number, s.title
  INTO v_owner_id, v_ticket, v_title
  FROM public.feedback_submissions s
  WHERE s.id = NEW.submission_id;

  IF v_owner_id IS NOT NULL AND NEW.sender_role = 'admin' THEN
    PERFORM public.rpc_emit_feedback_notification(
      v_owner_id,
      NEW.submission_id,
      format('fb_reply:%s', NEW.id::text),
      format('Moderator replied on %s ("%s"): %s', v_ticket, v_title, left(NEW.message, 140))
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_feedback_replies_after_insert ON public.feedback_replies;
CREATE TRIGGER trg_feedback_replies_after_insert
  AFTER INSERT ON public.feedback_replies
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_feedback_replies_after_insert();

-- ----------------------------------------------------------------------------
-- 4. ADMIN TRIAGE RPCs (FAIL-CLOSED VIA is_feedback_admin())
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_get_feedback_admin_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total INTEGER := 0;
  v_open_bugs INTEGER := 0;
  v_critical_bugs INTEGER := 0;
  v_pending_ideas INTEGER := 0;
  v_resolved INTEGER := 0;
  v_avg_hours NUMERIC := NULL;
BEGIN
  IF NOT public.is_feedback_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin permissions required.' USING ERRCODE = '42501';
  END IF;

  SELECT
    count(*)::integer,
    count(*) FILTER (
      WHERE (submission_type = 'bug_report' OR category IN ('Bug Report', 'Performance Issue', 'Account Problem'))
        AND status IN ('Submitted', 'Under Review', 'In Progress')
    )::integer,
    count(*) FILTER (
      WHERE priority = 'Critical'
        AND status IN ('Submitted', 'Under Review', 'In Progress')
    )::integer,
    count(*) FILTER (
      WHERE category = 'Feature Request'
        AND is_public_approved = false
        AND status IN ('Submitted', 'Under Review', 'In Progress')
    )::integer,
    count(*) FILTER (WHERE status IN ('Resolved', 'Closed'))::integer,
    round(
      (avg(extract(epoch FROM (resolved_at - created_at)) / 3600.0)
        FILTER (WHERE resolved_at IS NOT NULL))::numeric,
      1
    )
  INTO v_total, v_open_bugs, v_critical_bugs, v_pending_ideas, v_resolved, v_avg_hours
  FROM public.feedback_submissions;

  RETURN jsonb_build_object(
    'totalSubmissions', v_total,
    'openBugs', v_open_bugs,
    'criticalBugs', v_critical_bugs,
    'pendingFeatureRequests', v_pending_ideas,
    'resolvedReports', v_resolved,
    'avgResolutionHours', v_avg_hours
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_feedback_admin_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_get_feedback_admin_stats() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_list_admin_feedback_submissions()
RETURNS TABLE (
  id UUID,
  ticket_number TEXT,
  user_id UUID,
  username TEXT,
  submission_type TEXT,
  category TEXT,
  priority TEXT,
  title TEXT,
  description TEXT,
  reproduction_steps TEXT,
  expected_behavior TEXT,
  actual_behavior TEXT,
  device_info JSONB,
  attachment_path TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  attachment_size_bytes INTEGER,
  status TEXT,
  is_public_approved BOOLEAN,
  public_approved_at TIMESTAMPTZ,
  duplicate_of_id UUID,
  duplicate_of_ticket_number TEXT,
  resolved_at TIMESTAMPTZ,
  email_status TEXT,
  email_error TEXT,
  vote_count BIGINT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_feedback_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin permissions required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s.ticket_number,
    s.user_id,
    COALESCE(p.username, 'Champion') AS username,
    s.submission_type,
    s.category,
    s.priority,
    s.title,
    s.description,
    s.reproduction_steps,
    s.expected_behavior,
    s.actual_behavior,
    s.device_info,
    s.attachment_path,
    s.attachment_name,
    s.attachment_mime,
    s.attachment_size_bytes,
    s.status,
    s.is_public_approved,
    s.public_approved_at,
    s.duplicate_of_id,
    dup.ticket_number AS duplicate_of_ticket_number,
    s.resolved_at,
    s.email_status,
    s.email_error,
    COALESCE(v.vote_cnt, 0)::BIGINT AS vote_count,
    s.created_at,
    s.updated_at
  FROM public.feedback_submissions s
  LEFT JOIN public.profiles p ON p.id = s.user_id
  LEFT JOIN public.feedback_submissions dup ON dup.id = s.duplicate_of_id
  LEFT JOIN LATERAL (
    SELECT count(*) AS vote_cnt
    FROM public.feedback_votes fv
    WHERE fv.suggestion_id = s.id
  ) v ON true
  ORDER BY s.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_list_admin_feedback_submissions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_list_admin_feedback_submissions() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_mark_admin_feedback_notifications_read(
  p_notification_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_unread INTEGER := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.is_feedback_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin permissions required.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.notifications n
  SET read_at = now()
  WHERE n.user_id = v_uid
    AND n.type = 'feedback_admin_alert'
    AND n.read_at IS NULL
    AND (p_notification_id IS NULL OR n.id = p_notification_id);

  SELECT count(*)::integer
  INTO v_unread
  FROM public.notifications n
  WHERE n.user_id = v_uid
    AND n.type = 'feedback_admin_alert'
    AND n.read_at IS NULL;

  RETURN v_unread;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_mark_admin_feedback_notifications_read(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_mark_admin_feedback_notifications_read(UUID) TO authenticated;

COMMIT;
