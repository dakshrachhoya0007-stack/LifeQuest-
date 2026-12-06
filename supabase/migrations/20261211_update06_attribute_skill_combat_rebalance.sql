-- ============================================================================
-- Migration: 20261211_update06_attribute_skill_combat_rebalance.sql
-- Purpose (LIFEQUEST Update 06):
--   1. Align public.compute_verified_player_strength strictly to zero-start
--      verified workouts only (3 sessions/day, 75 reps/day daily caps ->
--      floor(sessions/2) + floor(reps/40)), removing arbitrary level bonuses.
--   2. Rebalance Skill Tree XP curve (compute_skill_attribute_level), daily
--      Strength XP cap (64/day, 10..22 XP per verified session), Constellation
--      Skill Point accrual (floor(total_activities / 2) capped at 120), Tier 4
--      costs (2 -> 1 SP), and eased Tier 4/5 prerequisites.
--   3. Apply moderate Update 06 workout reward uplift (140 XP / 55 Gold /
--      30 AP caps) while preserving strict vision verification, plausibility
--      caps, rapid-dup dedup, and idempotency.
-- Rules:
--   - Purely additive & CREATE OR REPLACE / catalog UPSERT only.
--   - Strictly preserves ALL existing player profiles, XP, levels, unlocked
--     skills, dungeon clears, 8.36x boss scaling, achievements, feedback &
--     superadmin data.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Zero-Start Verified Player Strength (No Arbitrary Level Bonus)
-- ----------------------------------------------------------------------------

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
      COALESCE(SUM(LEAST(3, d.cnt)), 0)::INTEGER,
      COALESCE(SUM(LEAST(75, d.reps)), 0)::INTEGER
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
      COALESCE(SUM(LEAST(3, d.cnt)), 0)::INTEGER,
      COALESCE(SUM(LEAST(75, d.reps)), 0)::INTEGER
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

  -- Legacy profile fallback when workout_sessions rows have not been backfilled
  IF COALESCE(v_row_count, 0) = 0 AND COALESCE(p_prof.total_workouts_completed, 0) > 0 THEN
    v_eff_sessions := LEAST(3, GREATEST(0, p_prof.total_workouts_completed));
    v_eff_reps := LEAST(75, GREATEST(0, COALESCE(p_prof.total_verified_reps, 0)));
  END IF;

  RETURN
    FLOOR(GREATEST(0, v_eff_sessions) / 2.0)::INTEGER
    + FLOOR(GREATEST(0, v_eff_reps) / 40.0)::INTEGER;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_verified_player_strength(public.profiles) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Rebalanced Skill Tree XP Curve & Verified Strength Activity Rewards
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.compute_skill_attribute_level(p_xp INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_xp INTEGER := GREATEST(0, COALESCE(p_xp, 0));
BEGIN
  IF v_xp >= 2060 THEN RETURN 10;
  ELSIF v_xp >= 1640 THEN RETURN 9;
  ELSIF v_xp >= 1280 THEN RETURN 8;
  ELSIF v_xp >= 980 THEN RETURN 7;
  ELSIF v_xp >= 720 THEN RETURN 6;
  ELSIF v_xp >= 500 THEN RETURN 5;
  ELSIF v_xp >= 330 THEN RETURN 4;
  ELSIF v_xp >= 190 THEN RETURN 3;
  ELSIF v_xp >= 80 THEN RETURN 2;
  ELSE RETURN 1;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_skill_attribute_level(INTEGER) FROM PUBLIC, anon, authenticated;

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

  -- Strength daily safety cap 64/day under Update 06 balanced curve
  CASE p_activity_type
    WHEN 'strength_workout' THEN v_attr := 'strength'; v_cap := 64;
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

  v_dur := LEAST(45, GREATEST(0, COALESCE((p_metadata->>'durationMinutes')::INTEGER, 0)));
  v_study_dur := LEAST(60, GREATEST(0, COALESCE((p_metadata->>'durationMinutes')::INTEGER, 0)));
  v_reps := LEAST(60, GREATEST(0, COALESCE((p_metadata->>'repetitions')::INTEGER, 0)));
  v_dist := LEAST(8, GREATEST(0, COALESCE((p_metadata->>'distanceKm')::NUMERIC, 0)));
  v_streak := LEAST(14, GREATEST(0, COALESCE((p_metadata->>'streak')::INTEGER, 0)));
  v_vision := CASE WHEN COALESCE((p_metadata->>'verifiedWithAetherVision')::BOOLEAN, false) THEN 8 ELSE 0 END;
  v_str_vision := CASE WHEN COALESCE((p_metadata->>'verifiedWithAetherVision')::BOOLEAN, false) THEN 4 ELSE 0 END;
  v_str_streak := CASE WHEN v_streak >= 5 THEN 2 ELSE 0 END;
  v_sub := COALESCE(p_metadata->>'subAction', '');

  CASE p_activity_type
    WHEN 'strength_workout' THEN
      -- Update 06 balanced Strength yield (10..22 XP/session under 64/day cap)
      v_raw_xp := 10 + LEAST(6, LEAST(3, floor(v_dur / 6.0)::INTEGER) + LEAST(3, floor(v_reps / 15.0)::INTEGER)) + v_str_vision + v_str_streak;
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

-- ----------------------------------------------------------------------------
-- 3. Constellation Catalog Rebalance (Tier 4 Cost 2 -> 1, Eased Tier 4/5 Gates)
--    & Smoother Skill Point Accrual (floor(activities / 2), cap 120)
-- ----------------------------------------------------------------------------

UPDATE public.constellation_skill_catalog
SET
  point_cost_per_level = 1,
  min_attribute_level = 5,
  min_verified_activities = 5
WHERE id IN ('con-str-6', 'con-agi-6', 'con-vit-6', 'con-vit-7', 'con-dis-6');

UPDATE public.constellation_skill_catalog
SET
  point_cost_per_level = 1,
  min_attribute_level = 6,
  min_verified_activities = 6
WHERE id IN ('con-str-7', 'con-agi-7', 'con-dis-7');

UPDATE public.constellation_skill_catalog
SET
  min_attribute_level = 7,
  min_verified_activities = 8
WHERE id IN ('con-str-8', 'con-agi-8', 'con-vit-8', 'con-dis-8');

CREATE OR REPLACE FUNCTION public.internal_compute_constellation_summary(p_uid UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base INTEGER := 3;
  v_attr_levels INTEGER := 0;
  v_total_activities INTEGER := 0;
  v_verified_activity_sp INTEGER := 0;
  v_milestones INTEGER := 0;
  v_quests INTEGER := 0;
  v_achievements INTEGER := 0;
  v_external_bonus INTEGER := 0;
  v_earned INTEGER := 3;
  v_spent INTEGER := 0;
  v_available INTEGER := 3;
  v_node_levels JSONB := '{}'::jsonb;
  v_txs JSONB := '[]'::jsonb;
BEGIN
  SELECT
    COALESCE(SUM(GREATEST(0, level - 1)), 0),
    COALESCE(SUM(GREATEST(0, total_activities)), 0)
  INTO v_attr_levels, v_total_activities
  FROM public.player_attribute_progress
  WHERE user_id = p_uid;

  SELECT COUNT(*) INTO v_milestones
  FROM public.player_skill_milestones
  WHERE user_id = p_uid;

  SELECT COUNT(*) INTO v_quests
  FROM public.player_quest_progress
  WHERE user_id = p_uid AND claimed = true;

  SELECT COUNT(*) INTO v_achievements
  FROM public.player_achievements
  WHERE user_id = p_uid AND claimed = true;

  v_verified_activity_sp := LEAST(120, FLOOR(v_total_activities / 2.0)::INTEGER);
  v_external_bonus := LEAST(40, FLOOR((v_quests + v_achievements) / 2.0)::INTEGER);
  v_earned := v_base + v_attr_levels + v_verified_activity_sp + v_milestones + v_external_bonus;

  SELECT COALESCE(SUM(points_spent), 0) INTO v_spent
  FROM public.player_constellation_nodes
  WHERE user_id = p_uid;

  v_available := GREATEST(0, v_earned - v_spent);

  SELECT COALESCE(jsonb_object_agg(node_id, current_level), '{}'::jsonb)
  INTO v_node_levels
  FROM public.player_constellation_nodes
  WHERE user_id = p_uid AND current_level > 0;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'idempotencyKey', idempotency_key,
        'txType', tx_type,
        'nodeId', node_id,
        'delta', delta,
        'balanceAfter', balance_after,
        'description', description,
        'createdAt', created_at
      ) ORDER BY created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_txs
  FROM (
    SELECT * FROM public.skill_point_transactions
    WHERE user_id = p_uid
    ORDER BY created_at DESC
    LIMIT 30
  ) t;

  RETURN jsonb_build_object(
    'earnedSkillPoints', v_earned,
    'spentSkillPoints', v_spent,
    'availableSkillPoints', v_available,
    'pointSourcesBreakdown', jsonb_build_object(
      'baseAwakening', v_base,
      'attributeLevels', v_attr_levels,
      'verifiedActivities', v_verified_activity_sp,
      'milestonesAndQuests', v_milestones + v_external_bonus
    ),
    'nodeLevels', v_node_levels,
    'recentPointTransactions', v_txs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.internal_compute_constellation_summary(UUID) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Update 06 Moderate Workout Reward Adjustment (140 XP / 55 Gold / 30 AP)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_log_workout(
  p_exercise_type TEXT,
  p_exercise_name TEXT,
  p_duration_minutes INTEGER DEFAULT 15,
  p_repetitions INTEGER DEFAULT 0,
  p_distance_km NUMERIC DEFAULT NULL,
  p_verified_with_vision BOOLEAN DEFAULT false,
  p_notes TEXT DEFAULT NULL,
  p_idempotency_key UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_ex_type TEXT := lower(btrim(COALESCE(p_exercise_type, 'workout')));
  v_dur INTEGER := LEAST(180, GREATEST(1, COALESCE(p_duration_minutes, 10)));
  v_raw_reps INTEGER := LEAST(500, GREATEST(0, COALESCE(p_repetitions, 0)));
  v_reps INTEGER;
  v_verified BOOLEAN := COALESCE(p_verified_with_vision, false);
  v_xp INTEGER;
  v_forge INTEGER;
  v_gold INTEGER;
  v_aether INTEGER;
  v_prof public.profiles%ROWTYPE;
  v_session public.workout_sessions%ROWTYPE;
  v_daily_period TEXT;
  v_weekly_period TEXT;
  v_guild_id TEXT;
  v_challenge_id UUID;
  v_today_workouts INTEGER;
  v_cap_reached BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_idempotency_key IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Idempotency key is required');
  END IF;
  IF NOT v_verified THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Only Aither Vision verified workout videos or Live Camera motion sessions may earn XP.'
    );
  END IF;

  IF v_ex_type NOT IN (
    'squat', 'pushup', 'jumping_jack', 'lunge', 'knee_raise',
    'plank', 'bicep_curl', 'shoulder_press',
    'walking', 'running', 'cycling', 'gym', 'yoga', 'workout'
  ) THEN
    v_ex_type := 'workout';
  END IF;

  v_reps := LEAST(v_raw_reps, GREATEST(15, v_dur * 45));
  IF v_reps = 0 AND v_ex_type NOT IN ('plank', 'walking', 'running', 'cycling', 'gym', 'yoga', 'workout') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'At least 1 verified repetition is required to earn workout XP.'
    );
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found.');
  END IF;

  SELECT * INTO v_session FROM public.workout_sessions WHERE user_id = v_uid AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'session', to_jsonb(v_session), 'profile', to_jsonb(v_prof));
  END IF;

  SELECT * INTO v_session
  FROM public.workout_sessions
  WHERE user_id = v_uid
    AND exercise_type = left(v_ex_type, 40)
    AND repetitions = v_reps
    AND duration_minutes = v_dur
    AND created_at > now() - interval '20 seconds'
  ORDER BY created_at DESC
  LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'session', to_jsonb(v_session), 'profile', to_jsonb(v_prof));
  END IF;

  SELECT count(*) INTO v_today_workouts
  FROM public.workout_sessions
  WHERE user_id = v_uid
    AND (created_at AT TIME ZONE COALESCE(NULLIF(v_prof.timezone,''), 'UTC'))::date =
        (now() AT TIME ZONE COALESCE(NULLIF(v_prof.timezone,''), 'UTC'))::date;

  IF v_today_workouts >= 12 THEN
    v_cap_reached := true;
    v_xp := 0;
    v_forge := 0;
    v_gold := 0;
    v_aether := 0;
  ELSE
    -- Update 06 moderate reward adjustment (capped at 140 XP, 55 Gold, 30 AP)
    v_xp := LEAST(140, ROUND(30 + v_dur * 1.75 + LEAST(70, v_reps * 1.8))::INTEGER);
    v_forge := LEAST(180, ROUND(36 + v_dur * 2.25 + LEAST(85, v_reps * 2.25))::INTEGER);
    v_gold := LEAST(55, ROUND(14 + v_dur * 0.9 + LEAST(26, v_reps * 0.85))::INTEGER);
    v_aether := LEAST(30, ROUND(10 + v_dur * 0.6 + LEAST(14, FLOOR(v_reps * 0.45)))::INTEGER);
  END IF;

  INSERT INTO public.workout_sessions (
    user_id, exercise_type, exercise_name, duration_minutes, repetitions, distance_km,
    verified_with_vision, xp_awarded, forge_xp_awarded, gold_awarded, aether_points_awarded,
    idempotency_key, workout_data
  )
  VALUES (
    v_uid, left(v_ex_type, 40), left(COALESCE(p_exercise_name, 'Training'), 100), v_dur, v_reps,
    CASE WHEN p_distance_km IS NULL THEN NULL ELSE LEAST(200, GREATEST(0, p_distance_km)) END,
    v_verified, v_xp, v_forge, v_gold, v_aether,
    p_idempotency_key,
    jsonb_build_object(
      'exerciseType', v_ex_type,
      'exerciseName', left(COALESCE(p_exercise_name, 'Training'), 100),
      'durationMinutes', v_dur,
      'repetitions', v_reps,
      'distanceKm', p_distance_km,
      'verifiedWithAetherVision', v_verified,
      'notes', left(COALESCE(p_notes, ''), 500),
      'timestamp', now(),
      'playerXpEarned', v_xp,
      'forgeXpEarned', v_forge,
      'goldEarned', v_gold
    )
  )
  RETURNING * INTO v_session;

  IF NOT v_cap_reached THEN
    v_prof := public._credit_currencies(
      v_uid, v_xp, v_forge, v_gold, v_aether,
      'workout', v_session.id::text,
      'Fitness Session: ' || left(COALESCE(p_exercise_name, 'Workout'), 80),
      p_idempotency_key
    );

    PERFORM public._grant_weapon_mastery(v_uid, v_prof.equipped_weapon_id, 45);
  END IF;

  UPDATE public.profiles
  SET
    total_workouts_completed = total_workouts_completed + 1,
    total_verified_reps = total_verified_reps + v_reps
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  UPDATE public.player_buffs SET active = true, uses_remaining = 2 WHERE user_id = v_uid AND buff_id = 'buff-1';
  INSERT INTO public.player_achievements (user_id, achievement_id, progress, max_progress, unlocked)
  VALUES (v_uid, 'ach-5', 1, 1, true)
  ON CONFLICT (user_id, achievement_id) DO UPDATE SET progress = 1, unlocked = true;

  v_daily_period := public.resolve_period_key('daily', v_prof.timezone);
  v_weekly_period := public.resolve_period_key('weekly', v_prof.timezone);

  IF v_ex_type = 'squat' AND v_reps > 0 THEN
    UPDATE public.player_quest_progress
    SET progress = LEAST(max_progress, progress + v_reps),
        completed = (LEAST(max_progress, progress + v_reps) >= max_progress)
    WHERE user_id = v_uid AND quest_id = 'q-2' AND period_key = v_daily_period AND claimed = false;
  END IF;

  UPDATE public.player_quest_progress
  SET progress = LEAST(max_progress, progress + v_dur),
      completed = (LEAST(max_progress, progress + v_dur) >= max_progress)
  WHERE user_id = v_uid AND quest_id = 'q-4' AND period_key = v_weekly_period AND claimed = false;

  SELECT guild_id INTO v_guild_id FROM public.guild_members WHERE user_id = v_uid LIMIT 1;
  IF v_guild_id IS NOT NULL THEN
    SELECT id INTO v_challenge_id FROM public.guild_challenges
    WHERE guild_id = v_guild_id AND metric = 'workouts'
    ORDER BY created_at DESC LIMIT 1;
    IF v_challenge_id IS NOT NULL THEN
      PERFORM public._record_verified_guild_contribution(
        v_uid, v_guild_id, v_challenge_id, 'workout', v_session.id::text, 1
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'deduplicated', false,
    'dailyCapReached', v_cap_reached,
    'session', to_jsonb(v_session),
    'profile', to_jsonb(v_prof)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_log_workout(TEXT, TEXT, INTEGER, INTEGER, NUMERIC, BOOLEAN, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_log_workout(TEXT, TEXT, INTEGER, INTEGER, NUMERIC, BOOLEAN, TEXT, UUID) TO authenticated;

COMMIT;
