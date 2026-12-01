-- ============================================================================
-- Migration: 20261205_advanced_feedback_centre.sql
-- Purpose:
--   Advanced LIFEQUEST Feedback Centre schema, triggers, strict RLS policies,
--   private attachment Storage bucket + policies, and SECURITY DEFINER RPCs.
-- Safety:
--   - Purely additive and idempotent (IF NOT EXISTS / CREATE OR REPLACE).
--   - Preserves all existing tables, rows, profiles, XP, and legacy feedback_reports.
-- ============================================================================

BEGIN;

-- Ensure admin flag exists on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;

-- Admin check helper (used by RLS policies and SECURITY DEFINER RPCs)
CREATE OR REPLACE FUNCTION public.is_feedback_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = v_uid
      AND is_admin = true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_feedback_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_feedback_admin() TO authenticated;

-- ----------------------------------------------------------------------------
-- 1. TICKET NUMBER SEQUENCE & GENERATOR
-- ----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.feedback_ticket_seq START WITH 1001 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.generate_feedback_ticket_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq BIGINT;
  v_year TEXT := to_char(now() AT TIME ZONE 'UTC', 'YYYY');
BEGIN
  v_seq := nextval('public.feedback_ticket_seq');
  RETURN format('LQ-%s-%s', v_year, lpad(v_seq::text, 4, '0'));
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. FEEDBACK SUBMISSIONS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.feedback_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT NOT NULL UNIQUE DEFAULT public.generate_feedback_ticket_number(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 140),
  description TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 10 AND 4000),
  category TEXT NOT NULL CHECK (
    category IN (
      'Bug Report',
      'Feature Request',
      'Gameplay Feedback',
      'UI/UX Feedback',
      'Performance Issue',
      'Account Problem',
      'Other'
    )
  ),
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (
    priority IN ('Low', 'Medium', 'High', 'Critical')
  ),
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (
    status IN ('Submitted', 'Under Review', 'In Progress', 'Resolved', 'Closed', 'Rejected')
  ),
  reproduction_steps TEXT,
  expected_behavior TEXT,
  actual_behavior TEXT,
  device_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  attachment_path TEXT,
  attachment_mime TEXT,
  attachment_size_bytes INTEGER,
  is_public_approved BOOLEAN NOT NULL DEFAULT false,
  public_approved_at TIMESTAMPTZ,
  duplicate_of_id UUID REFERENCES public.feedback_submissions(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feedback_submissions_user_created
  ON public.feedback_submissions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_submissions_status_priority
  ON public.feedback_submissions (status, priority, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_submissions_public_suggestions
  ON public.feedback_submissions (category, is_public_approved, created_at DESC)
  WHERE category = 'Feature Request' AND is_public_approved = true;

CREATE INDEX IF NOT EXISTS idx_feedback_submissions_ticket_number
  ON public.feedback_submissions (ticket_number);

-- Trigger to manage updated_at & resolved_at automatically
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

DROP TRIGGER IF EXISTS trg_feedback_submissions_timestamps ON public.feedback_submissions;
CREATE TRIGGER trg_feedback_submissions_timestamps
  BEFORE UPDATE ON public.feedback_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_feedback_submissions_timestamps();

-- ----------------------------------------------------------------------------
-- 3. FEEDBACK REPLIES TABLE (Public Responses & Admin Internal Notes)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.feedback_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.feedback_submissions(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL DEFAULT 'admin' CHECK (sender_role IN ('player', 'admin')),
  message TEXT NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 3000),
  is_internal BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feedback_replies_submission_created
  ON public.feedback_replies (submission_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 4. FEEDBACK VOTES TABLE (Community Feature Request Upvotes)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.feedback_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  suggestion_id UUID NOT NULL REFERENCES public.feedback_submissions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_feedback_votes_suggestion_user UNIQUE (suggestion_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_feedback_votes_suggestion
  ON public.feedback_votes (suggestion_id);

-- ----------------------------------------------------------------------------
-- 5. FEEDBACK NOTIFICATIONS TABLE (Deduplicated Status/Reply Alerts)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.feedback_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submission_id UUID NOT NULL REFERENCES public.feedback_submissions(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  message TEXT NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 500),
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_feedback_notifications_user_event UNIQUE (user_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_feedback_notifications_user_created
  ON public.feedback_notifications (user_id, is_read, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.feedback_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_notifications ENABLE ROW LEVEL SECURITY;

-- feedback_submissions: Players can insert ONLY as themselves in Submitted status with no admin flags
DROP POLICY IF EXISTS feedback_submissions_player_insert_own ON public.feedback_submissions;
CREATE POLICY feedback_submissions_player_insert_own
  ON public.feedback_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'Submitted'
    AND is_public_approved = false
    AND duplicate_of_id IS NULL
  );

-- feedback_submissions: Players can select ONLY their own private submissions
DROP POLICY IF EXISTS feedback_submissions_player_select_own ON public.feedback_submissions;
CREATE POLICY feedback_submissions_player_select_own
  ON public.feedback_submissions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- feedback_submissions: Admins can select and update all submissions
DROP POLICY IF EXISTS feedback_submissions_admin_select_all ON public.feedback_submissions;
CREATE POLICY feedback_submissions_admin_select_all
  ON public.feedback_submissions
  FOR SELECT
  TO authenticated
  USING (public.is_feedback_admin());

DROP POLICY IF EXISTS feedback_submissions_admin_update_all ON public.feedback_submissions;
CREATE POLICY feedback_submissions_admin_update_all
  ON public.feedback_submissions
  FOR UPDATE
  TO authenticated
  USING (public.is_feedback_admin())
  WITH CHECK (public.is_feedback_admin());

-- feedback_replies: Players can read ONLY non-internal replies on their own submissions
DROP POLICY IF EXISTS feedback_replies_player_select_own_public ON public.feedback_replies;
CREATE POLICY feedback_replies_player_select_own_public
  ON public.feedback_replies
  FOR SELECT
  TO authenticated
  USING (
    is_internal = false
    AND EXISTS (
      SELECT 1
      FROM public.feedback_submissions s
      WHERE s.id = submission_id
        AND s.user_id = auth.uid()
    )
  );

-- feedback_replies: Admins can read all replies (including internal notes) and insert replies
DROP POLICY IF EXISTS feedback_replies_admin_select_all ON public.feedback_replies;
CREATE POLICY feedback_replies_admin_select_all
  ON public.feedback_replies
  FOR SELECT
  TO authenticated
  USING (public.is_feedback_admin());

DROP POLICY IF EXISTS feedback_replies_admin_insert ON public.feedback_replies;
CREATE POLICY feedback_replies_admin_insert
  ON public.feedback_replies
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_feedback_admin() AND sender_id = auth.uid());

-- feedback_votes: Authenticated users can view votes on approved public Feature Requests
DROP POLICY IF EXISTS feedback_votes_select_approved ON public.feedback_votes;
CREATE POLICY feedback_votes_select_approved
  ON public.feedback_votes
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.feedback_submissions s
      WHERE s.id = suggestion_id
        AND s.category = 'Feature Request'
        AND s.is_public_approved = true
    )
  );

-- feedback_votes: Authenticated users can insert/delete ONLY their own vote on approved Feature Requests
DROP POLICY IF EXISTS feedback_votes_insert_own ON public.feedback_votes;
CREATE POLICY feedback_votes_insert_own
  ON public.feedback_votes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.feedback_submissions s
      WHERE s.id = suggestion_id
        AND s.category = 'Feature Request'
        AND s.is_public_approved = true
    )
  );

DROP POLICY IF EXISTS feedback_votes_delete_own ON public.feedback_votes;
CREATE POLICY feedback_votes_delete_own
  ON public.feedback_votes
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- feedback_notifications: Players can read and mark read ONLY their own notifications
DROP POLICY IF EXISTS feedback_notifications_select_own ON public.feedback_notifications;
CREATE POLICY feedback_notifications_select_own
  ON public.feedback_notifications
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS feedback_notifications_update_own ON public.feedback_notifications;
CREATE POLICY feedback_notifications_update_own
  ON public.feedback_notifications
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 7. SAFE PUBLIC FEATURE REQUESTS RPC (NEVER EXPOSES PRIVATE FIELDS)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_list_public_feature_suggestions()
RETURNS TABLE (
  id UUID,
  ticket_number TEXT,
  title TEXT,
  description TEXT,
  priority TEXT,
  status TEXT,
  author_name TEXT,
  vote_count BIGINT,
  viewer_has_voted BOOLEAN,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s.ticket_number,
    s.title,
    s.description,
    s.priority,
    s.status,
    COALESCE(p.username, 'Champion') AS author_name,
    COALESCE(COUNT(v.id), 0)::BIGINT AS vote_count,
    COALESCE(BOOL_OR(v.user_id = v_uid), false) AS viewer_has_voted,
    s.created_at,
    s.updated_at
  FROM public.feedback_submissions s
  LEFT JOIN public.profiles p ON p.id = s.user_id
  LEFT JOIN public.feedback_votes v ON v.suggestion_id = s.id
  WHERE s.category = 'Feature Request'
    AND s.is_public_approved = true
  GROUP BY s.id, p.username
  ORDER BY COUNT(v.id) DESC, s.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_list_public_feature_suggestions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_list_public_feature_suggestions() TO authenticated;

-- ----------------------------------------------------------------------------
-- 8. SECURE PRIVATE STORAGE BUCKET FOR SCREENSHOT ATTACHMENTS
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'feedback-attachments',
  'feedback-attachments',
  false,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

DROP POLICY IF EXISTS feedback_attachments_upload_own ON storage.objects;
CREATE POLICY feedback_attachments_upload_own
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'feedback-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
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
      OR public.is_feedback_admin()
    )
  );

-- ----------------------------------------------------------------------------
-- 9. NOTIFICATION SYNC & DEDUPLICATED EVENT RPCs
-- ----------------------------------------------------------------------------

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
BEGIN
  IF p_user_id IS NULL OR p_submission_id IS NULL OR btrim(COALESCE(p_event_key, '')) = '' THEN
    RETURN;
  END IF;

  INSERT INTO public.feedback_notifications (user_id, submission_id, event_key, message, is_read)
  VALUES (p_user_id, p_submission_id, left(btrim(p_event_key), 140), left(btrim(p_message), 500), false)
  ON CONFLICT (user_id, event_key) DO NOTHING;

  INSERT INTO public.notifications (user_id, category, preference_key, event_key, type, title, body, action_tab, payload)
  VALUES (
    p_user_id,
    'player_progression',
    'achievement',
    left(btrim(p_event_key), 140),
    'feedback_status_update',
    'Feedback Centre Update',
    left(btrim(p_message), 320),
    'feedback',
    jsonb_build_object('actionTab', 'feedback', 'submissionId', p_submission_id)
  )
  ON CONFLICT (user_id, event_key) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_emit_feedback_notification(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

COMMIT;
