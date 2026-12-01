-- ============================================================================
-- Migration: 20261203_aether_vision_update05.sql
-- Purpose (LIFEQUEST Update 05):
--   1. Align public.compute_verified_player_strength with the multi-day,
--      daily-capped reduced Strength progression (max 2 sessions/day &
--      50 reps/day counted; 1 STR per 3 effective sessions and per 60 reps).
--   2. Update public.rpc_record_verified_skill_activity so Strength Skill Tree
--      XP is substantially reduced (6..13 XP per verified session, 36/day cap),
--      while leaving Endurance, Discipline, Focus, Resilience, Vitality,
--      Player XP, Gold, Quests, Achievements, and Battle Pass untouched.
-- Rules:
--   - Purely additive & CREATE OR REPLACE only.
--   - Preserves ALL existing user profiles, XP, levels, quests, achievements,
--     workouts, and Battle Pass data.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.compute_verified_player_strength(p_prof public.profiles)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tz TEXT := COALESCE(NULLIF(btrim(p_prof.timezone), ''), 'UTC');
  v_row_count INTEGER := 0;
  v_eff_sessions INTEGER := 0;
  v_eff_reps INTEGER := 0;
BEGIN
  BEGIN
    SELECT
      COALESCE(SUM(d.cnt), 0)::INTEGER,
      COALESCE(SUM(LEAST(2, d.cnt)), 0)::INTEGER,
      COALESCE(SUM(LEAST(50, d.reps)), 0)::INTEGER
    INTO v_row_count, v_eff_sessions, v_eff_reps
    FROM (
      SELECT
        (ws.created_at AT TIME ZONE v_tz)::date AS day_key,
        COUNT(*)::INTEGER AS cnt,
        COALESCE(SUM(GREATEST(0, COALESCE(ws.repetitions, 0))), 0)::INTEGER AS reps
      FROM public.workout_sessions ws
      WHERE ws.user_id = p_prof.id
        AND ws.verified_with_vision = true
      GROUP BY (ws.created_at AT TIME ZONE v_tz)::date
    ) d;
  EXCEPTION WHEN OTHERS THEN
    SELECT
      COALESCE(SUM(d.cnt), 0)::INTEGER,
      COALESCE(SUM(LEAST(2, d.cnt)), 0)::INTEGER,
      COALESCE(SUM(LEAST(50, d.reps)), 0)::INTEGER
    INTO v_row_count, v_eff_sessions, v_eff_reps
    FROM (
      SELECT
        (ws.created_at AT TIME ZONE 'UTC')::date AS day_key,
        COUNT(*)::INTEGER AS cnt,
        COALESCE(SUM(GREATEST(0, COALESCE(ws.repetitions, 0))), 0)::INTEGER AS reps
      FROM public.workout_sessions ws
      WHERE ws.user_id = p_prof.id
        AND ws.verified_with_vision = true
      GROUP BY (ws.created_at AT TIME ZONE 'UTC')::date
    ) d;
  END;

  -- Legacy profile fallback if workout_sessions rows have not been backfilled
  IF COALESCE(v_row_count, 0) = 0 AND COALESCE(p_prof.total_workouts_completed, 0) > 0 THEN
    v_eff_sessions := LEAST(2, GREATEST(0, p_prof.total_workouts_completed));
    v_eff_reps := LEAST(50, GREATEST(0, COALESCE(p_prof.total_verified_reps, 0)));
  END IF;

  RETURN 5
    + FLOOR(GREATEST(0, v_eff_sessions) / 3.0)::INTEGER
    + FLOOR(GREATEST(0, v_eff_reps) / 60.0)::INTEGER
    + FLOOR(GREATEST(1, COALESCE(p_prof.level, 1)) / 2.0)::INTEGER;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_verified_player_strength(public.profiles) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.rpc_record_verified_skill_activity(
  p_activity_type TEXT,
  p_idempotency_key TEXT,
  p_source_type TEXT DEFAULT 'activity',
  p_source_id TEXT DEFAULT '',
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_attr TEXT;
  v_cap INTEGER;
  v_tz TEXT;
  v_today TEXT;
  v_daily_xp INTEGER;
  v_dur INTEGER;
  v_study_dur INTEGER;
  v_reps INTEGER;
  v_dist NUMERIC;
  v_streak INTEGER;
  v_vision INTEGER;
  v_str_vision INTEGER;
  v_str_streak INTEGER;
  v_sub TEXT;
  v_raw_xp INTEGER := 0;
  v_xp_awarded INTEGER := 0;
  v_capped BOOLEAN := false;
  v_prev_row public.player_attribute_progress%ROWTYPE;
  v_new_xp INTEGER;
  v_new_level INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 3 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing idempotency key.');
  END IF;

  -- Check duplicate activity idempotency first
  IF EXISTS (
    SELECT 1 FROM public.skill_activity_ledger
    WHERE user_id = v_uid AND idempotency_key = trim(p_idempotency_key)
  ) THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'xpAwarded', 0,
      'state', public.internal_build_skill_tree_state(v_uid)
    );
  END IF;

  -- Map activity type -> attribute & daily safety cap (Strength reduced to 36/day)
  CASE p_activity_type
    WHEN 'strength_workout' THEN v_attr := 'strength'; v_cap := 36;
    WHEN 'cardio_workout'   THEN v_attr := 'endurance'; v_cap := 120;
    WHEN 'habit_completion' THEN v_attr := 'discipline'; v_cap := 128;
    WHEN 'study_session'    THEN v_attr := 'focus'; v_cap := 114;
    WHEN 'comeback_activity' THEN v_attr := 'resilience'; v_cap := 72;
    WHEN 'recovery_habit'   THEN v_attr := 'vitality'; v_cap := 96;
    ELSE
      RETURN jsonb_build_object('success', false, 'error', 'Invalid skill activity type.');
  END CASE;

  SELECT COALESCE(NULLIF(trim(timezone), ''), 'UTC') INTO v_tz
  FROM public.profiles WHERE id = v_uid;
  v_today := public.resolve_period_key('daily', COALESCE(v_tz, 'UTC'));

  -- Clamp physiological values to safe healthy bounds (ignores any client XP claims)
  v_dur := LEAST(45, GREATEST(0, COALESCE((p_metadata->>'durationMinutes')::INTEGER, 0)));
  v_study_dur := LEAST(60, GREATEST(0, COALESCE((p_metadata->>'durationMinutes')::INTEGER, 0)));
  v_reps := LEAST(60, GREATEST(0, COALESCE((p_metadata->>'repetitions')::INTEGER, 0)));
  v_dist := LEAST(8, GREATEST(0, COALESCE((p_metadata->>'distanceKm')::NUMERIC, 0)));
  v_streak := LEAST(14, GREATEST(0, COALESCE((p_metadata->>'streak')::INTEGER, 0)));
  v_vision := CASE WHEN COALESCE((p_metadata->>'verifiedWithAetherVision')::BOOLEAN, false) THEN 8 ELSE 0 END;
  v_str_vision := CASE WHEN COALESCE((p_metadata->>'verifiedWithAetherVision')::BOOLEAN, false) THEN 2 ELSE 0 END;
  v_str_streak := CASE WHEN v_streak >= 5 THEN 1 ELSE 0 END;
  v_sub := COALESCE(p_metadata->>'subAction', '');

  CASE p_activity_type
    WHEN 'strength_workout' THEN
      -- Substantially reduced Strength XP (6..13 XP max, multi-day progression)
      v_raw_xp := 6 + LEAST(4, LEAST(2, floor(v_dur / 8.0)::INTEGER) + LEAST(2, floor(v_reps / 20.0)::INTEGER)) + v_str_vision + v_str_streak;
    WHEN 'cardio_workout' THEN
      v_raw_xp := 18 + LEAST(14, GREATEST(LEAST(12, floor(v_dur / 3.0)::INTEGER), LEAST(8, floor(v_dist * 2.0)::INTEGER))) + v_vision;
    WHEN 'habit_completion' THEN
      v_raw_xp := 22 + LEAST(10, floor(v_streak / 2.0)::INTEGER);
    WHEN 'study_session' THEN
      v_raw_xp := 20 + CASE WHEN v_study_dur >= 10 THEN LEAST(18, floor(v_study_dur / 3.0)::INTEGER) ELSE 6 END;
    WHEN 'comeback_activity' THEN
      v_raw_xp := 26 + CASE WHEN v_sub = 'quest' THEN 10 ELSE 6 END;
    WHEN 'recovery_habit' THEN
      IF v_sub IN ('sleep', 'yoga') THEN
        v_raw_xp := 24 + LEAST(8, floor(v_dur / 5.0)::INTEGER);
      ELSIF v_sub = 'hydration_goal' THEN
        v_raw_xp := 22;
      ELSE
        v_raw_xp := 16;
      END IF;
  END CASE;

  INSERT INTO public.player_attribute_progress (user_id, attribute_id)
  VALUES (v_uid, v_attr)
  ON CONFLICT (user_id, attribute_id) DO NOTHING;

  SELECT * INTO v_prev_row
  FROM public.player_attribute_progress
  WHERE user_id = v_uid AND attribute_id = v_attr
  FOR UPDATE;

  SELECT COALESCE(SUM(xp_awarded), 0) INTO v_daily_xp
  FROM public.skill_activity_ledger
  WHERE user_id = v_uid AND attribute_id = v_attr AND daily_bucket = v_today;

  v_xp_awarded := LEAST(v_raw_xp, GREATEST(0, v_cap - v_daily_xp));
  v_capped := v_xp_awarded < v_raw_xp;

  INSERT INTO public.skill_activity_ledger (
    user_id, idempotency_key, activity_type, attribute_id,
    source_type, source_id, xp_awarded, safety_capped, daily_bucket, metadata
  )
  VALUES (
    v_uid,
    trim(p_idempotency_key),
    p_activity_type,
    v_attr,
    COALESCE(NULLIF(trim(p_source_type), ''), 'activity'),
    COALESCE(trim(p_source_id), ''),
    v_xp_awarded,
    v_capped,
    v_today,
    COALESCE(p_metadata, '{}'::jsonb) - 'xp' - 'xpAmount' - 'xpAwarded' - 'level'
  );

  v_new_xp := v_prev_row.xp + v_xp_awarded;
  v_new_level := public.compute_skill_attribute_level(v_new_xp);

  UPDATE public.player_attribute_progress
  SET
    xp = v_new_xp,
    level = v_new_level,
    total_activities = total_activities + 1,
    last_activity_at = now(),
    updated_at = now()
  WHERE user_id = v_uid AND attribute_id = v_attr;

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'safetyCapped', v_capped,
    'attributeId', v_attr,
    'xpAwarded', v_xp_awarded,
    'previousLevel', v_prev_row.level,
    'newLevel', v_new_level,
    'leveledUp', v_new_level > v_prev_row.level,
    'state', public.internal_build_skill_tree_state(v_uid)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_verified_skill_activity(TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_verified_skill_activity(TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated;

COMMIT;
