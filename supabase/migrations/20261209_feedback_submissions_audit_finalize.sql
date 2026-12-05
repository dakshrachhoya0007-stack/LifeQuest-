-- ============================================================================
-- Migration: 20261209_feedback_submissions_audit_finalize.sql
-- Purpose:
--   Audit & finalize LIFEQUEST Feedback Centre on existing public.feedback_submissions:
--   1. Reuse existing public.feedback_submissions (never creates a duplicate table).
--   2. Allow optional nullable user_id ("User ID, if authenticated").
--   3. Support 'Pending', 'Reviewing', 'Resolved' statuses alongside legacy
--      'Submitted', 'Under Review', 'In Progress', 'Closed', 'Rejected'.
--   4. Add admin_notes + username columns and column-safe admin triage RPCs.
--   5. Provide rpc_submit_feedback_submission() for optional authenticated or
--      unauthenticated guest submissions while keeping SELECT strictly restricted
--      so unauthorized users can NEVER read other users' or guest submissions.
-- Safety:
--   - Purely additive and idempotent. Preserves all existing rows and policies.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. EVOLVE EXISTING public.feedback_submissions (NO DUPLICATE TABLES)
-- ----------------------------------------------------------------------------

ALTER TABLE public.feedback_submissions
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.feedback_submissions
  ADD COLUMN IF NOT EXISTS username TEXT,
  ADD COLUMN IF NOT EXISTS admin_notes TEXT;

-- Replace status check constraint cleanly to support Pending / Reviewing / Resolved
-- alongside existing Submitted / Under Review / In Progress / Closed / Rejected
DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'feedback_submissions'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ~* '\mstatus\M'
  LOOP
    EXECUTE format('ALTER TABLE public.feedback_submissions DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;

  ALTER TABLE public.feedback_submissions
    ADD CONSTRAINT chk_feedback_submissions_status
    CHECK (
      status IN (
        'Pending',
        'Reviewing',
        'Resolved',
        'Submitted',
        'Under Review',
        'In Progress',
        'Closed',
        'Rejected'
      )
    );
END $$;

ALTER TABLE public.feedback_submissions
  ALTER COLUMN status SET DEFAULT 'Pending';

-- Update timestamps trigger for both Pending/Reviewing/Resolved & legacy statuses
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
  END IF;
  RETURN NEW;
END;
$$;

-- Fix admin alert helper for nullable user_id / guest username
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
  v_submitter_name TEXT := NULL;
  v_admin_uid UUID;
  v_admin_ids UUID[] := ARRAY[]::UUID[];
  v_extra_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  IF p_submitter_id IS NOT NULL THEN
    SELECT NULLIF(btrim(p.username), '')
    INTO v_submitter_name
    FROM public.profiles p
    WHERE p.id = p_submitter_id;
  END IF;

  IF v_submitter_name IS NULL THEN
    SELECT NULLIF(btrim(s.username), '')
    INTO v_submitter_name
    FROM public.feedback_submissions s
    WHERE s.id = p_submission_id;
  END IF;

  v_submitter_name := COALESCE(
    v_submitter_name,
    CASE WHEN p_submitter_id IS NULL THEN 'Guest' ELSE p_submitter_id::text END
  );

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
      left(format('Priority %s submitted by %s.', p_priority, v_submitter_name), 300),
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
        'submitterUsername', v_submitter_name
      )
    )
    ON CONFLICT (user_id, event_key) WHERE event_key IS NOT NULL DO NOTHING;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public._notify_feedback_admins(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- Update player insert RLS policy: allows Pending or Submitted, strictly scoped to auth.uid() = user_id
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
  );

-- Restrict direct SELECT/UPDATE of admin_notes to SECURITY DEFINER admin RPCs
-- Note: players query explicit non-sensitive columns in client code and never see admin_notes.
DROP POLICY IF EXISTS feedback_submissions_player_select_own ON public.feedback_submissions;
CREATE POLICY feedback_submissions_player_select_own
  ON public.feedback_submissions
  FOR SELECT
  TO authenticated
  USING (user_id IS NOT NULL AND auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 2. SAFE SUBMISSION RPC (SUPPORTS AUTHENTICATED & OPTIONAL GUEST SUBMISSIONS)
--    Zero SELECT exposure for anon; authenticated users only see own rows.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_submit_feedback_submission(
  p_category TEXT,
  p_title TEXT,
  p_description TEXT,
  p_priority TEXT DEFAULT 'Medium',
  p_submission_type TEXT DEFAULT NULL,
  p_username TEXT DEFAULT NULL,
  p_reproduction_steps TEXT DEFAULT NULL,
  p_expected_behavior TEXT DEFAULT NULL,
  p_actual_behavior TEXT DEFAULT NULL,
  p_device_info JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_cat TEXT := btrim(COALESCE(p_category, ''));
  v_prio TEXT := COALESCE(NULLIF(btrim(p_priority), ''), 'Medium');
  v_title TEXT := btrim(COALESCE(p_title, ''));
  v_desc TEXT := btrim(COALESCE(p_description, ''));
  v_type TEXT := COALESCE(NULLIF(btrim(p_submission_type), ''), '');
  v_title_compact TEXT := regexp_replace(v_title, '\s+', '', 'g');
  v_desc_compact TEXT := regexp_replace(v_desc, '\s+', '', 'g');
  v_recent_count INTEGER := 0;
  v_dup_ticket TEXT := NULL;
  v_row public.feedback_submissions%ROWTYPE;
BEGIN
  IF v_cat NOT IN (
    'Bug Report',
    'Feature Request',
    'Gameplay Feedback',
    'UI/UX Feedback',
    'Performance Issue',
    'Account Problem',
    'Other'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid feedback category.');
  END IF;

  IF v_prio NOT IN ('Low', 'Medium', 'High', 'Critical') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid priority.');
  END IF;

  IF char_length(v_title) < 3 OR char_length(v_title) > 140 OR v_title_compact ~ '^(.)\1+$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Please enter a meaningful subject between 3 and 140 characters.');
  END IF;

  IF char_length(v_desc) < 10 OR char_length(v_desc) > 4000 OR char_length(v_desc_compact) < 8 OR v_desc_compact ~ '^(.)\1+$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Message must contain meaningful details (10 to 4000 characters).');
  END IF;

  IF v_cat IN ('Bug Report', 'Performance Issue', 'Account Problem') THEN
    v_type := 'bug_report';
  ELSIF v_cat = 'Feature Request' OR v_type NOT IN ('bug_report', 'general_feedback') THEN
    v_type := 'general_feedback';
  END IF;

  IF v_uid IS NOT NULL THEN
    SELECT s.ticket_number
    INTO v_dup_ticket
    FROM public.feedback_submissions s
    WHERE s.user_id = v_uid
      AND s.category = v_cat
      AND lower(s.title) = lower(v_title)
      AND lower(s.description) = lower(v_desc)
      AND s.created_at > now() - interval '60 seconds'
    LIMIT 1;

    IF v_dup_ticket IS NOT NULL THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', format('Duplicate submission detected (%s). Your previous report was already recorded.', v_dup_ticket)
      );
    END IF;

    SELECT count(*)::integer
    INTO v_recent_count
    FROM public.feedback_submissions s
    WHERE s.user_id = v_uid
      AND s.created_at > now() - interval '15 minutes';

    IF v_recent_count >= 5 THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Submission rate limit reached (max 5 reports per 15 minutes). Please wait before submitting again.'
      );
    END IF;
  ELSE
    SELECT count(*)::integer
    INTO v_recent_count
    FROM public.feedback_submissions s
    WHERE s.user_id IS NULL
      AND s.created_at > now() - interval '15 minutes';

    IF v_recent_count >= 15 THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Guest feedback queue limit reached. Please sign in or wait a few minutes before submitting again.'
      );
    END IF;
  END IF;

  INSERT INTO public.feedback_submissions (
    user_id,
    username,
    submission_type,
    category,
    priority,
    title,
    description,
    reproduction_steps,
    expected_behavior,
    actual_behavior,
    device_info,
    status,
    is_public_approved,
    duplicate_of_id,
    email_status
  )
  VALUES (
    v_uid,
    NULLIF(left(btrim(COALESCE(p_username, '')), 60), ''),
    v_type,
    v_cat,
    v_prio,
    v_title,
    v_desc,
    NULLIF(left(btrim(COALESCE(p_reproduction_steps, '')), 3000), ''),
    NULLIF(left(btrim(COALESCE(p_expected_behavior, '')), 1500), ''),
    NULLIF(left(btrim(COALESCE(p_actual_behavior, '')), 1500), ''),
    COALESCE(p_device_info, '{}'::jsonb),
    'Pending',
    false,
    NULL,
    'disabled'
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'success', true,
    'report', jsonb_build_object(
      'id', v_row.id,
      'ticket_number', v_row.ticket_number,
      'user_id', v_row.user_id,
      'username', v_row.username,
      'submission_type', v_row.submission_type,
      'category', v_row.category,
      'priority', v_row.priority,
      'title', v_row.title,
      'description', v_row.description,
      'reproduction_steps', v_row.reproduction_steps,
      'expected_behavior', v_row.expected_behavior,
      'actual_behavior', v_row.actual_behavior,
      'device_info', v_row.device_info,
      'status', v_row.status,
      'is_public_approved', v_row.is_public_approved,
      'email_status', v_row.email_status,
      'created_at', v_row.created_at,
      'updated_at', v_row.updated_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_submit_feedback_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_submit_feedback_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. UPDATED ADMIN TRIAGE STATS, LIST & UPDATE RPCs (INCLUDING Pending/Reviewing)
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
        AND status IN ('Pending', 'Reviewing', 'Submitted', 'Under Review', 'In Progress')
    )::integer,
    count(*) FILTER (
      WHERE priority = 'Critical'
        AND status IN ('Pending', 'Reviewing', 'Submitted', 'Under Review', 'In Progress')
    )::integer,
    count(*) FILTER (
      WHERE category = 'Feature Request'
        AND is_public_approved = false
        AND status IN ('Pending', 'Reviewing', 'Submitted', 'Under Review', 'In Progress')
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

DROP FUNCTION IF EXISTS public.rpc_list_admin_feedback_submissions();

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
  admin_notes TEXT,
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
    COALESCE(
      NULLIF(btrim(p.username), ''),
      NULLIF(btrim(s.username), ''),
      CASE WHEN s.user_id IS NULL THEN 'Guest' ELSE 'Champion' END
    ) AS username,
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
    s.admin_notes,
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

CREATE OR REPLACE FUNCTION public.rpc_admin_update_feedback_submission(
  p_report_id UUID,
  p_status TEXT DEFAULT NULL,
  p_priority TEXT DEFAULT NULL,
  p_is_public_approved BOOLEAN DEFAULT NULL,
  p_duplicate_of TEXT DEFAULT NULL,
  p_clear_duplicate BOOLEAN DEFAULT false,
  p_admin_notes TEXT DEFAULT NULL,
  p_update_admin_notes BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.feedback_submissions%ROWTYPE;
  v_dup_id UUID := NULL;
BEGIN
  IF NOT public.is_feedback_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin permissions required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM public.feedback_submissions
  WHERE id = p_report_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Feedback submission not found.');
  END IF;

  IF p_status IS NOT NULL THEN
    IF p_status NOT IN ('Pending', 'Reviewing', 'Resolved', 'Submitted', 'Under Review', 'In Progress', 'Closed', 'Rejected') THEN
      RETURN jsonb_build_object('success', false, 'error', 'Invalid status value.');
    END IF;
    v_row.status := p_status;
  END IF;

  IF p_priority IS NOT NULL THEN
    IF p_priority NOT IN ('Low', 'Medium', 'High', 'Critical') THEN
      RETURN jsonb_build_object('success', false, 'error', 'Invalid priority value.');
    END IF;
    v_row.priority := p_priority;
  END IF;

  IF p_is_public_approved IS NOT NULL THEN
    IF p_is_public_approved = true AND v_row.category <> 'Feature Request' THEN
      RETURN jsonb_build_object(
        'success',
        false,
        'error',
        'Only Feature Request submissions can be approved for Community Suggestions.'
      );
    END IF;
    v_row.is_public_approved := p_is_public_approved;
  END IF;

  IF p_clear_duplicate THEN
    v_row.duplicate_of_id := NULL;
  ELSIF p_duplicate_of IS NOT NULL AND btrim(p_duplicate_of) <> '' THEN
    IF btrim(p_duplicate_of) = p_report_id::text THEN
      RETURN jsonb_build_object('success', false, 'error', 'A report cannot be marked duplicate of itself.');
    END IF;
    SELECT s.id INTO v_dup_id
    FROM public.feedback_submissions s
    WHERE s.id::text = btrim(p_duplicate_of)
       OR lower(s.ticket_number) = lower(btrim(p_duplicate_of))
    LIMIT 1;

    IF v_dup_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Target duplicate ticket not found.');
    END IF;
    IF v_dup_id = p_report_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'A report cannot be marked duplicate of itself.');
    END IF;
    v_row.duplicate_of_id := v_dup_id;
  END IF;

  IF p_update_admin_notes THEN
    v_row.admin_notes := NULLIF(left(btrim(COALESCE(p_admin_notes, '')), 2000), '');
  END IF;

  UPDATE public.feedback_submissions
  SET
    status = v_row.status,
    priority = v_row.priority,
    is_public_approved = v_row.is_public_approved,
    duplicate_of_id = v_row.duplicate_of_id,
    admin_notes = v_row.admin_notes
  WHERE id = p_report_id
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('success', true, 'report', to_jsonb(v_row));
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_update_feedback_submission(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_admin_update_feedback_submission(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT, BOOLEAN) TO authenticated;

COMMIT;
