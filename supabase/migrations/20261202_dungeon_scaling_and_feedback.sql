-- ============================================================================
-- Migration: 20261202_dungeon_scaling_and_feedback.sql
-- Purpose:
--   Part 1: Dungeon 8.36x boss scaling math, server-side Strength gate,
--           2-completions-per-day cap, low dungeon rewards, and state tracking.
--   Part 2: Feedback & Bug Report Center (public.feedback_reports, strict RLS,
--           admin role support, and user/admin notification integration).
-- Rules:
--   - Purely additive & CREATE OR REPLACE only.
--   - Preserves ALL existing user profiles, XP, levels, quests, achievements,
--     workouts, dungeon clears, and leaderboard progression.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- PART 1: DUNGEON ACCESS CONTROL, 8.36X BOSS SCALING & DAILY 2-CLEAR CAP
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.player_dungeon_state (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  dungeon_level INTEGER NOT NULL DEFAULT 1,
  highest_cleared_level INTEGER NOT NULL DEFAULT 0,
  daily_completions_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  daily_completions_count INTEGER NOT NULL DEFAULT 0,
  active_boss_hp DOUBLE PRECISION,
  active_boss_max_hp DOUBLE PRECISION,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.player_dungeon_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS player_dungeon_state_select_own ON public.player_dungeon_state;
CREATE POLICY player_dungeon_state_select_own
  ON public.player_dungeon_state
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_required_strength_for_floor(p_level INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_lv INTEGER := GREATEST(1, LEAST(100, COALESCE(p_level, 1)));
BEGIN
  IF v_lv <= 1 THEN
    RETURN 5;
  END IF;
  RETURN (5 + (v_lv - 1) * 5 + FLOOR((v_lv - 1) / 5.0)::INTEGER * 4);
END;
$$;

REVOKE ALL ON FUNCTION public.get_required_strength_for_floor(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_required_strength_for_floor(INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.compute_verified_player_strength(p_prof public.profiles)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  RETURN 5
    + GREATEST(0, COALESCE(p_prof.total_workouts_completed, 0)) * 2
    + FLOOR(GREATEST(0, COALESCE(p_prof.total_verified_reps, 0)) / 12.0)::INTEGER
    + FLOOR(GREATEST(1, COALESCE(p_prof.level, 1)) / 2.0)::INTEGER;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_verified_player_strength(public.profiles) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.compute_dungeon_boss_max_hp(p_level INTEGER)
RETURNS DOUBLE PRECISION
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_lv INTEGER := GREATEST(1, LEAST(100, COALESCE(p_level, 1)));
  v_raw DOUBLE PRECISION;
BEGIN
  v_raw := 100.0 * POWER(8.36::DOUBLE PRECISION, (v_lv - 1)::DOUBLE PRECISION);
  IF v_raw < 1000000000000.0 THEN
    RETURN ROUND(v_raw::NUMERIC, 2)::DOUBLE PRECISION;
  END IF;
  RETURN v_raw;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_dungeon_boss_max_hp(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compute_dungeon_boss_max_hp(INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_check_dungeon_access(
  p_target_level INTEGER DEFAULT 1,
  p_timezone TEXT DEFAULT 'UTC'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_dstate public.player_dungeon_state%ROWTYPE;
  v_tz TEXT;
  v_today DATE;
  v_lv INTEGER := GREATEST(1, LEAST(100, COALESCE(p_target_level, 1)));
  v_req_str INTEGER;
  v_player_str INTEGER;
  v_daily_count INTEGER := 0;
  v_daily_limit CONSTANT INTEGER := 2;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found.');
  END IF;

  v_tz := COALESCE(NULLIF(btrim(p_timezone), ''), NULLIF(btrim(v_prof.timezone), ''), 'UTC');
  BEGIN
    v_today := (now() AT TIME ZONE v_tz)::date;
  EXCEPTION WHEN OTHERS THEN
    v_today := (now() AT TIME ZONE 'UTC')::date;
  END;

  INSERT INTO public.player_dungeon_state (user_id, daily_completions_date, daily_completions_count)
  VALUES (v_uid, v_today, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_dstate FROM public.player_dungeon_state WHERE user_id = v_uid;

  IF v_dstate.daily_completions_date = v_today THEN
    v_daily_count := GREATEST(0, v_dstate.daily_completions_count);
  ELSE
    v_daily_count := 0;
  END IF;

  v_req_str := public.get_required_strength_for_floor(v_lv);
  v_player_str := public.compute_verified_player_strength(v_prof);

  RETURN jsonb_build_object(
    'success', true,
    'allowed', (v_player_str >= v_req_str AND v_daily_count < v_daily_limit),
    'targetLevel', v_lv,
    'playerStrength', v_player_str,
    'requiredStrength', v_req_str,
    'dailyCompletionsToday', v_daily_count,
    'dailyCompletionLimit', v_daily_limit,
    'dailyRemaining', GREATEST(0, v_daily_limit - v_daily_count),
    'dailyDateKey', v_today::text,
    'bossMaxHp', public.compute_dungeon_boss_max_hp(v_lv)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_check_dungeon_access(INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_check_dungeon_access(INTEGER, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_sync_dungeon_state(
  p_event_key TEXT,
  p_event_type TEXT,
  p_dungeon_level INTEGER DEFAULT 1,
  p_total_wins INTEGER DEFAULT 0,
  p_highest_cleared INTEGER DEFAULT 0,
  p_xp_awarded INTEGER DEFAULT 0,
  p_gold_awarded INTEGER DEFAULT 0,
  p_label TEXT DEFAULT 'Dungeon Victory'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_dstate public.player_dungeon_state%ROWTYPE;
  v_type TEXT := lower(btrim(COALESCE(p_event_type, 'entry')));
  v_key TEXT := left(btrim(COALESCE(p_event_key, '')), 120);
  v_lv INTEGER := GREATEST(1, LEAST(100, COALESCE(p_dungeon_level, 1)));
  -- Low dungeon rewards capped strictly server-side
  v_xp INTEGER := LEAST(70, GREATEST(0, COALESCE(p_xp_awarded, 0)));
  v_gold INTEGER := LEAST(50, GREATEST(0, COALESCE(p_gold_awarded, 0)));
  v_ach6_prog INTEGER := LEAST(5, GREATEST(1, COALESCE(p_highest_cleared, p_total_wins, 1)));
  v_tz TEXT;
  v_today DATE;
  v_daily_count INTEGER := 0;
  v_daily_limit CONSTANT INTEGER := 2;
  v_req_str INTEGER;
  v_player_str INTEGER;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF v_key = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing dungeon event key.');
  END IF;
  IF v_type NOT IN ('entry', 'victory') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid dungeon event type.');
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found.');
  END IF;

  v_tz := COALESCE(NULLIF(btrim(v_prof.timezone), ''), 'UTC');
  BEGIN
    v_today := (now() AT TIME ZONE v_tz)::date;
  EXCEPTION WHEN OTHERS THEN
    v_today := (now() AT TIME ZONE 'UTC')::date;
  END;

  INSERT INTO public.player_dungeon_state (user_id, daily_completions_date, daily_completions_count)
  VALUES (v_uid, v_today, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_dstate FROM public.player_dungeon_state WHERE user_id = v_uid FOR UPDATE;

  IF v_dstate.daily_completions_date = v_today THEN
    v_daily_count := GREATEST(0, v_dstate.daily_completions_count);
  ELSE
    v_daily_count := 0;
  END IF;

  -- Mark q-6 ("Confront the Void Stalker") completed once player enters or defeats a dungeon
  INSERT INTO public.player_quest_progress (user_id, quest_id, period_key, progress, max_progress, completed)
  VALUES (v_uid, 'q-6', 'once', 1, 1, true)
  ON CONFLICT (user_id, quest_id, period_key) DO UPDATE SET
    progress = 1,
    max_progress = 1,
    completed = true;

  IF v_type = 'entry' THEN
    INSERT INTO public.external_activity_rewards (user_id, source_type, reward_key, xp_awarded, gold_awarded, label)
    VALUES (v_uid, 'dungeon_entry', v_key, 0, 0, left(COALESCE(p_label, 'Dungeon Encounter'), 120))
    ON CONFLICT (user_id, reward_key) DO NOTHING;

    RETURN jsonb_build_object('success', true, 'deduplicated', false, 'profile', to_jsonb(v_prof));
  END IF;

  -- Idempotency check BEFORE daily cap / strength / reward mutation
  IF EXISTS (
    SELECT 1 FROM public.external_activity_rewards
    WHERE user_id = v_uid AND reward_key = v_key
  ) THEN
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'profile', to_jsonb(v_prof));
  END IF;

  -- Enforce server-side Strength gate
  v_req_str := public.get_required_strength_for_floor(v_lv);
  v_player_str := public.compute_verified_player_strength(v_prof);
  IF v_player_str < v_req_str THEN
    RETURN jsonb_build_object(
      'success', false,
      'strengthLocked', true,
      'error', format('Insufficient Strength for Floor %s (requires %s STR, verified %s STR).', v_lv, v_req_str, v_player_str)
    );
  END IF;

  -- Enforce server-side 2/day completion cap
  IF v_daily_count >= v_daily_limit THEN
    RETURN jsonb_build_object(
      'success', false,
      'dailyLimitReached', true,
      'error', format('Daily dungeon limit reached (%s/%s completed today).', v_daily_count, v_daily_limit)
    );
  END IF;

  INSERT INTO public.external_activity_rewards (user_id, source_type, reward_key, xp_awarded, gold_awarded, label)
  VALUES (v_uid, 'dungeon_victory', v_key, v_xp, v_gold, left(COALESCE(p_label, 'Dungeon Boss Victory'), 120))
  ON CONFLICT (user_id, reward_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'profile', to_jsonb(v_prof));
  END IF;

  UPDATE public.player_dungeon_state
  SET
    dungeon_level = LEAST(100, GREATEST(dungeon_level, v_lv + 1)),
    highest_cleared_level = LEAST(100, GREATEST(highest_cleared_level, COALESCE(p_highest_cleared, v_lv))),
    daily_completions_date = v_today,
    daily_completions_count = v_daily_count + 1,
    active_boss_hp = 0,
    active_boss_max_hp = public.compute_dungeon_boss_max_hp(v_lv),
    updated_at = now()
  WHERE user_id = v_uid;

  IF v_xp > 0 OR v_gold > 0 THEN
    v_prof := public._credit_currencies(
      v_uid,
      v_xp,
      0,
      v_gold,
      15,
      'dungeon_victory',
      left(COALESCE(p_dungeon_level, 1)::text, 40),
      left(COALESCE(p_label, 'Dungeon Boss Defeated'), 120),
      NULL
    );
  END IF;

  UPDATE public.profiles
  SET total_bosses_defeated = GREATEST(
    total_bosses_defeated + 1,
    LEAST(999, GREATEST(1, COALESCE(p_total_wins, 1)))
  )
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  INSERT INTO public.player_achievements (user_id, achievement_id, progress, max_progress, unlocked)
  VALUES (v_uid, 'ach-4', 1, 1, true)
  ON CONFLICT (user_id, achievement_id) DO UPDATE SET progress = 1, unlocked = true;

  INSERT INTO public.player_achievements (user_id, achievement_id, progress, max_progress, unlocked)
  VALUES (v_uid, 'ach-6', v_ach6_prog, 5, v_ach6_prog >= 5)
  ON CONFLICT (user_id, achievement_id) DO UPDATE SET
    progress = LEAST(5, GREATEST(public.player_achievements.progress + 1, v_ach6_prog)),
    unlocked = LEAST(5, GREATEST(public.player_achievements.progress + 1, v_ach6_prog)) >= 5;

  RETURN jsonb_build_object(
    'success', true,
    'deduplicated', false,
    'xpAwarded', v_xp,
    'goldAwarded', v_gold,
    'dailyCompletionsToday', v_daily_count + 1,
    'dailyCompletionLimit', v_daily_limit,
    'profile', to_jsonb(v_prof)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_sync_dungeon_state(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_sync_dungeon_state(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- PART 2: FEEDBACK & BUG REPORT CENTER + STRICT RLS + NOTIFICATIONS
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;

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

CREATE TABLE IF NOT EXISTS public.feedback_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submission_type TEXT NOT NULL CHECK (submission_type IN ('general_feedback', 'bug_report')),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 140),
  description TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 10 AND 4000),
  category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 2 AND 80),
  attachment_url TEXT,
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Under Review', 'In Progress', 'Resolved', 'Closed')),
  admin_notes TEXT,
  email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed', 'not_configured')),
  email_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feedback_reports_user_created
  ON public.feedback_reports (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_reports_status_created
  ON public.feedback_reports (status, created_at DESC);

ALTER TABLE public.feedback_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS feedback_reports_user_select_own ON public.feedback_reports;
CREATE POLICY feedback_reports_user_select_own
  ON public.feedback_reports
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS feedback_reports_user_insert_own ON public.feedback_reports;
CREATE POLICY feedback_reports_user_insert_own
  ON public.feedback_reports
  FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'New');

DROP POLICY IF EXISTS feedback_reports_admin_select_all ON public.feedback_reports;
CREATE POLICY feedback_reports_admin_select_all
  ON public.feedback_reports
  FOR SELECT
  USING (public.is_feedback_admin());

DROP POLICY IF EXISTS feedback_reports_admin_update_all ON public.feedback_reports;
CREATE POLICY feedback_reports_admin_update_all
  ON public.feedback_reports
  FOR UPDATE
  USING (public.is_feedback_admin())
  WITH CHECK (public.is_feedback_admin());

CREATE OR REPLACE FUNCTION public.rpc_submit_feedback_report(
  p_submission_type TEXT,
  p_title TEXT,
  p_description TEXT,
  p_category TEXT,
  p_attachment_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_type TEXT := btrim(COALESCE(p_submission_type, ''));
  v_title TEXT := btrim(COALESCE(p_title, ''));
  v_desc TEXT := btrim(COALESCE(p_description, ''));
  v_cat TEXT := btrim(COALESCE(p_category, ''));
  v_attach TEXT := NULLIF(btrim(COALESCE(p_attachment_url, '')), '');
  v_recent_count INTEGER := 0;
  v_report public.feedback_reports%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_type NOT IN ('general_feedback', 'bug_report') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid submission type.');
  END IF;

  IF char_length(v_title) < 3 OR char_length(v_title) > 140 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Title must be between 3 and 140 characters.');
  END IF;

  IF char_length(v_desc) < 10 OR char_length(v_desc) > 4000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Description must be between 10 and 4000 characters.');
  END IF;

  IF v_type = 'general_feedback' AND v_cat NOT IN ('Suggestions', 'Feature requests', 'Improvement ideas', 'General comments') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid General Feedback category.');
  END IF;

  IF v_type = 'bug_report' AND v_cat NOT IN (
    'Gameplay bugs',
    'Incorrect XP or rewards',
    'Dungeon issues',
    'AI Vision problems',
    'Login and account problems',
    'UI/UX problems',
    'Other technical issues'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid Bug Report category.');
  END IF;

  IF v_attach IS NOT NULL AND v_attach !~ '^data:image/(png|jpeg|jpg|webp);base64,' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid screenshot attachment format.');
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_recent_count
  FROM public.feedback_reports
  WHERE user_id = v_uid
    AND created_at > now() - interval '15 minutes';

  IF v_recent_count >= 5 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Rate limit reached: please wait before submitting another report.');
  END IF;

  INSERT INTO public.feedback_reports (
    user_id, submission_type, title, description, category, attachment_url, status
  )
  VALUES (
    v_uid, v_type, v_title, v_desc, v_cat, v_attach, 'New'
  )
  RETURNING * INTO v_report;

  -- Notify all admin profiles inside in-app notifications table
  INSERT INTO public.notifications (user_id, type, title, body, payload)
  SELECT
    p.id,
    'feedback_admin_alert',
    format('New %s: %s', CASE WHEN v_type = 'bug_report' THEN 'Bug Report' ELSE 'Feedback' END, left(v_title, 90)),
    format('Category: %s', v_cat),
    jsonb_build_object(
      'actionTab', 'feedback',
      'reportId', v_report.id,
      'submissionType', v_type,
      'category', v_cat
    )
  FROM public.profiles p
  WHERE p.is_admin = true;

  RETURN jsonb_build_object(
    'success', true,
    'report', to_jsonb(v_report)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_submit_feedback_report(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_submit_feedback_report(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_update_feedback_report_status(
  p_report_id UUID,
  p_status TEXT,
  p_admin_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_status TEXT := btrim(COALESCE(p_status, ''));
  v_report public.feedback_reports%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_feedback_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin permission required';
  END IF;

  IF v_status NOT IN ('New', 'Under Review', 'In Progress', 'Resolved', 'Closed') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid status.');
  END IF;

  UPDATE public.feedback_reports
  SET
    status = v_status,
    admin_notes = CASE WHEN p_admin_notes IS NOT NULL THEN left(btrim(p_admin_notes), 1000) ELSE admin_notes END,
    updated_at = now()
  WHERE id = p_report_id
  RETURNING * INTO v_report;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Feedback report not found.');
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, payload)
  VALUES (
    v_report.user_id,
    'feedback_status_update',
    format('Report Status Updated: %s', v_status),
    format('"%s" (%s) is now %s.', left(v_report.title, 80), v_report.category, v_status),
    jsonb_build_object(
      'actionTab', 'feedback',
      'reportId', v_report.id,
      'status', v_status
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'report', to_jsonb(v_report)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_update_feedback_report_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_update_feedback_report_status(UUID, TEXT, TEXT) TO authenticated;

COMMIT;
