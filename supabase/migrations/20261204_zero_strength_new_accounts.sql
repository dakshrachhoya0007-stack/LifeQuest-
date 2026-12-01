-- ============================================================================
-- Migration: 20261204_zero_strength_new_accounts.sql
-- Purpose:
--   Start new accounts strictly at 0 Strength (instead of base 5 STR) while
--   preserving Floor 1 starter dungeon access (0 STR required) and scaling
--   Floor 2+ upward via multi-day Aither Vision workout progression.
-- Rules:
--   - Purely additive & CREATE OR REPLACE only.
--   - Preserves ALL existing user data, workouts, XP, levels, and dungeon clears.
-- ============================================================================

BEGIN;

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
    RETURN 0;
  END IF;
  RETURN ((v_lv - 1) * 5 + FLOOR((v_lv - 1) / 5.0)::INTEGER * 4);
END;
$$;

REVOKE ALL ON FUNCTION public.get_required_strength_for_floor(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_required_strength_for_floor(INTEGER) TO authenticated;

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
  v_has_history BOOLEAN := false;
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

  v_has_history := (v_eff_sessions > 0 OR v_eff_reps > 0);

  RETURN 0
    + FLOOR(GREATEST(0, v_eff_sessions) / 3.0)::INTEGER
    + FLOOR(GREATEST(0, v_eff_reps) / 60.0)::INTEGER
    + CASE WHEN v_has_history THEN FLOOR(GREATEST(1, COALESCE(p_prof.level, 1)) / 2.0)::INTEGER ELSE 0 END;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_verified_player_strength(public.profiles) FROM PUBLIC, anon, authenticated;

COMMIT;
