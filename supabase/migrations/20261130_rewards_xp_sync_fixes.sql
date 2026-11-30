-- ============================================================================
-- Migration: 20261130_rewards_xp_sync_fixes.sql
-- Complaint: LQ-2026-001 (Rewards claiming, persistence, XP sync, consistency)
-- Rules:
--   - Purely additive & CREATE OR REPLACE only.
--   - Preserves ALL existing user profiles, XP, levels, quests, achievements,
--     workouts, and Battle Pass records.
-- ============================================================================

BEGIN;

-- 1. Unify XP curve formula with frontend src/utils/levelProgression.ts
CREATE OR REPLACE FUNCTION public.get_xp_required_for_level(p_level INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_lvl INTEGER := GREATEST(1, COALESCE(p_level, 1));
BEGIN
  IF v_lvl <= 1 THEN
    RETURN 150;
  END IF;
  RETURN round(115 + power(v_lvl::double precision, 1.72) * 38)::INTEGER;
END;
$$;

-- 2. Normalize resolve_period_key so both 'once' and 'special' resolve to 'once'
CREATE OR REPLACE FUNCTION public.resolve_period_key(
  p_frequency TEXT,
  p_timezone TEXT DEFAULT 'UTC'
)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_tz TEXT := COALESCE(NULLIF(trim(p_timezone), ''), 'UTC');
  v_local_ts TIMESTAMP;
  v_freq TEXT := lower(COALESCE(p_frequency, 'daily'));
BEGIN
  BEGIN
    v_local_ts := now() AT TIME ZONE v_tz;
  EXCEPTION WHEN OTHERS THEN
    v_local_ts := now() AT TIME ZONE 'UTC';
  END;

  IF v_freq IN ('once', 'special') THEN
    RETURN 'once';
  ELSIF v_freq = 'weekly' THEN
    RETURN to_char(v_local_ts, 'IYYY-"W"IW');
  ELSE
    RETURN to_char(v_local_ts, 'YYYY-MM-DD');
  END IF;
END;
$$;

-- 3. Align _credit_currencies progression with get_xp_required_for_level
CREATE OR REPLACE FUNCTION public._credit_currencies(
  p_user_id UUID,
  p_player_xp INTEGER DEFAULT 0,
  p_forge_xp INTEGER DEFAULT 0,
  p_gold INTEGER DEFAULT 0,
  p_aether_points INTEGER DEFAULT 0,
  p_source_type TEXT DEFAULT 'system',
  p_source_id TEXT DEFAULT NULL,
  p_description TEXT DEFAULT 'Realm Activity',
  p_idempotency_key UUID DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prof public.profiles%ROWTYPE;
  v_xp_buff_pct INTEGER := 0;
  v_final_xp INTEGER := GREATEST(0, COALESCE(p_player_xp, 0));
  v_cur_xp INTEGER;
  v_cur_lvl INTEGER;
  v_next_xp INTEGER;
  v_new_rank TEXT;
  v_next_rank_pts INTEGER;
BEGIN
  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user %', p_user_id;
  END IF;

  IF p_player_xp > 0 THEN
    SELECT COALESCE(MAX(effect_value), 0) INTO v_xp_buff_pct
    FROM public.player_buffs
    WHERE user_id = p_user_id AND active = true AND effect_type = 'xp' AND uses_remaining > 0;

    IF v_xp_buff_pct > 0 THEN
      v_final_xp := round(p_player_xp * (1 + v_xp_buff_pct / 100.0))::INTEGER;
    END IF;
  ELSE
    v_final_xp := COALESCE(p_player_xp, 0);
  END IF;

  v_cur_xp := GREATEST(0, v_prof.player_xp + v_final_xp);
  v_cur_lvl := GREATEST(1, COALESCE(v_prof.level, 1));
  v_next_xp := GREATEST(
    150,
    COALESCE(v_prof.player_xp_next_level, 150),
    public.get_xp_required_for_level(v_cur_lvl)
  );

  WHILE v_cur_xp >= v_next_xp LOOP
    v_cur_xp := v_cur_xp - v_next_xp;
    v_cur_lvl := v_cur_lvl + 1;
    v_next_xp := public.get_xp_required_for_level(v_cur_lvl);
  END LOOP;

  IF v_prof.forge_xp + COALESCE(p_forge_xp, 0) < 0 THEN
    RAISE EXCEPTION 'Insufficient Forge XP';
  END IF;
  IF v_prof.gold_balance + COALESCE(p_gold, 0) < 0 THEN
    RAISE EXCEPTION 'Insufficient Gold';
  END IF;

  SELECT rank_stage, next_threshold INTO v_new_rank, v_next_rank_pts
  FROM public.compute_aether_rank(v_prof.aether_points + COALESCE(p_aether_points, 0));

  UPDATE public.profiles
  SET
    level = v_cur_lvl,
    player_xp = v_cur_xp,
    player_xp_next_level = v_next_xp,
    total_xp = GREATEST(0, total_xp + GREATEST(0, v_final_xp)),
    forge_xp = forge_xp + COALESCE(p_forge_xp, 0),
    gold_balance = gold_balance + COALESCE(p_gold, 0),
    aether_points = GREATEST(0, aether_points + COALESCE(p_aether_points, 0)),
    aether_rank = v_new_rank,
    aether_points_next_rank = v_next_rank_pts,
    last_active_at = now()
  WHERE id = p_user_id
  RETURNING * INTO v_prof;

  IF v_final_xp <> 0 THEN
    INSERT INTO public.economy_transactions (user_id, currency, delta, balance_after, source_type, source_id, description, idempotency_key)
    VALUES (p_user_id, 'PLAYER_XP', v_final_xp, v_prof.total_xp, p_source_type, p_source_id, p_description, p_idempotency_key);
  END IF;

  IF COALESCE(p_forge_xp, 0) <> 0 THEN
    INSERT INTO public.economy_transactions (user_id, currency, delta, balance_after, source_type, source_id, description, idempotency_key)
    VALUES (p_user_id, 'FORGE_XP', p_forge_xp, v_prof.forge_xp, p_source_type, p_source_id, p_description, p_idempotency_key);
  END IF;

  IF COALESCE(p_gold, 0) <> 0 THEN
    INSERT INTO public.economy_transactions (user_id, currency, delta, balance_after, source_type, source_id, description, idempotency_key)
    VALUES (p_user_id, 'GOLD', p_gold, v_prof.gold_balance, p_source_type, p_source_id, p_description, p_idempotency_key);
  END IF;

  RETURN v_prof;
END;
$$;

REVOKE ALL ON FUNCTION public._credit_currencies(UUID, INTEGER, INTEGER, INTEGER, INTEGER, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- 4. External Activity & Dungeon Synchronization Ledger (Idempotent, Owner Read-Only)
CREATE TABLE IF NOT EXISTS public.external_activity_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (
    source_type IN ('dungeon_entry', 'dungeon_victory', 'weekly_boss_reward', 'community_milestone', 'season_milestone_gold')
  ),
  reward_key TEXT NOT NULL,
  xp_awarded INTEGER NOT NULL DEFAULT 0,
  gold_awarded INTEGER NOT NULL DEFAULT 0,
  label TEXT NOT NULL DEFAULT 'Realm Reward',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_external_activity_reward UNIQUE (user_id, reward_key)
);

CREATE INDEX IF NOT EXISTS idx_external_activity_rewards_user
  ON public.external_activity_rewards (user_id, source_type, created_at DESC);

ALTER TABLE public.external_activity_rewards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS external_activity_rewards_self_read ON public.external_activity_rewards;
CREATE POLICY external_activity_rewards_self_read ON public.external_activity_rewards
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE ON public.external_activity_rewards FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.external_activity_rewards TO authenticated;

-- 5. Fix rpc_log_workout:
--    a) Preserve Vision verification for still photos & cardio/yoga/plank (v_reps = 0)
--    b) Restore INSERT ... ON CONFLICT DO UPDATE for q-2 and q-4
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
  v_raw_reps INTEGER := LEAST(300, GREATEST(0, COALESCE(p_repetitions, 0)));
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
  v_q2_max INTEGER := 10;
  v_q4_max INTEGER := 120;
  v_guild_id TEXT;
  v_challenge_id UUID;
  v_today_workouts INTEGER;
  v_cap_reached BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_idempotency_key IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Idempotency key is required');
  END IF;

  IF v_ex_type NOT IN (
    'squat', 'pushup', 'jumping_jack', 'lunge', 'knee_raise',
    'plank', 'bicep_curl', 'shoulder_press',
    'walking', 'running', 'cycling', 'gym', 'yoga', 'workout'
  ) THEN
    v_ex_type := 'workout';
  END IF;

  -- Plausibility cap: max 45 reps/min. Note: still photos & cardio/yoga/plank may have 0 reps while remaining Vision-verified.
  v_reps := LEAST(v_raw_reps, v_dur * 45);

  PERFORM set_config('app.trusted_rpc', 'true', true);
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;

  SELECT * INTO v_session FROM public.workout_sessions WHERE user_id = v_uid AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'session', to_jsonb(v_session), 'profile', to_jsonb(v_prof));
  END IF;

  SELECT count(*) INTO v_today_workouts
  FROM public.workout_sessions
  WHERE user_id = v_uid
    AND (created_at AT TIME ZONE COALESCE(NULLIF(v_prof.timezone,''), 'UTC'))::date =
        (now() AT TIME ZONE COALESCE(NULLIF(v_prof.timezone,''), 'UTC'))::date;

  IF v_today_workouts >= 6 THEN
    v_cap_reached := true;
    v_xp := 0;
    v_forge := 0;
    v_gold := 0;
    v_aether := 0;
  ELSE
    v_xp := CASE WHEN v_verified THEN GREATEST(10, v_reps) * 4 + 30 ELSE v_dur * 2 + 10 END;
    v_forge := CASE WHEN v_verified THEN GREATEST(10, v_reps) * 5 + 40 ELSE v_dur * 3 + 15 END;
    v_gold := CASE WHEN v_verified THEN 40 + LEAST(60, v_reps) ELSE 20 + LEAST(40, v_dur) END;
    v_aether := CASE WHEN v_verified THEN 40 ELSE 25 END;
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

    PERFORM public._grant_weapon_mastery(v_uid, v_prof.equipped_weapon_id, CASE WHEN v_verified THEN 45 ELSE 30 END);
  END IF;

  UPDATE public.profiles
  SET
    total_workouts_completed = total_workouts_completed + 1,
    total_verified_reps = total_verified_reps + CASE WHEN v_verified THEN v_reps ELSE 0 END
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  IF v_verified THEN
    UPDATE public.player_buffs SET active = true, uses_remaining = 2 WHERE user_id = v_uid AND buff_id = 'buff-1';
    INSERT INTO public.player_achievements (user_id, achievement_id, progress, max_progress, unlocked)
    VALUES (v_uid, 'ach-5', 1, 1, true)
    ON CONFLICT (user_id, achievement_id) DO UPDATE SET progress = 1, unlocked = true;
  END IF;

  v_daily_period := public.resolve_period_key('daily', v_prof.timezone);
  v_weekly_period := public.resolve_period_key('weekly', v_prof.timezone);

  SELECT COALESCE(max_progress, 10) INTO v_q2_max FROM public.quests_catalog WHERE id = 'q-2';
  SELECT COALESCE(max_progress, 120) INTO v_q4_max FROM public.quests_catalog WHERE id = 'q-4';

  IF v_verified AND v_ex_type = 'squat' AND v_reps > 0 THEN
    INSERT INTO public.player_quest_progress (user_id, quest_id, period_key, progress, max_progress, completed)
    VALUES (v_uid, 'q-2', v_daily_period, LEAST(v_q2_max, v_reps), v_q2_max, v_reps >= v_q2_max)
    ON CONFLICT (user_id, quest_id, period_key) DO UPDATE SET
      max_progress = EXCLUDED.max_progress,
      progress = CASE
        WHEN public.player_quest_progress.claimed THEN public.player_quest_progress.progress
        ELSE LEAST(EXCLUDED.max_progress, public.player_quest_progress.progress + v_reps)
      END,
      completed = CASE
        WHEN public.player_quest_progress.claimed THEN public.player_quest_progress.completed
        ELSE (LEAST(EXCLUDED.max_progress, public.player_quest_progress.progress + v_reps) >= EXCLUDED.max_progress)
      END;
  END IF;

  INSERT INTO public.player_quest_progress (user_id, quest_id, period_key, progress, max_progress, completed)
  VALUES (v_uid, 'q-4', v_weekly_period, LEAST(v_q4_max, v_dur), v_q4_max, v_dur >= v_q4_max)
  ON CONFLICT (user_id, quest_id, period_key) DO UPDATE SET
    max_progress = EXCLUDED.max_progress,
    progress = CASE
      WHEN public.player_quest_progress.claimed THEN public.player_quest_progress.progress
      ELSE LEAST(EXCLUDED.max_progress, public.player_quest_progress.progress + v_dur)
    END,
    completed = CASE
      WHEN public.player_quest_progress.claimed THEN public.player_quest_progress.completed
      ELSE (LEAST(EXCLUDED.max_progress, public.player_quest_progress.progress + v_dur) >= EXCLUDED.max_progress)
    END;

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

-- 6. Harden rpc_claim_quest:
--    a) Normalize 'special'/'once' period keys consistently to 'once'
--    b) Reconcile authoritative DB progress if player_quest_progress row was missing or stale
CREATE OR REPLACE FUNCTION public.rpc_claim_quest(p_quest_id TEXT, p_period_key TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_q public.quests_catalog%ROWTYPE;
  v_qp public.player_quest_progress%ROWTYPE;
  v_period TEXT;
  v_tz TEXT;
  v_today_date DATE;
  v_computed_prog INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  SELECT * INTO v_q FROM public.quests_catalog WHERE id = p_quest_id AND is_active = true;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'Quest not found'); END IF;

  v_tz := COALESCE(NULLIF(trim(v_prof.timezone), ''), 'UTC');
  BEGIN
    v_today_date := (now() AT TIME ZONE v_tz)::date;
  EXCEPTION WHEN OTHERS THEN
    v_tz := 'UTC';
    v_today_date := (now() AT TIME ZONE 'UTC')::date;
  END;

  IF v_q.quest_type IN ('once', 'special') THEN
    v_period := 'once';
  ELSE
    v_period := COALESCE(NULLIF(trim(p_period_key), ''), public.resolve_period_key(v_q.quest_type, v_tz));
  END IF;

  SELECT * INTO v_qp
  FROM public.player_quest_progress
  WHERE user_id = v_uid AND quest_id = p_quest_id AND period_key = v_period
  FOR UPDATE;

  IF v_qp.claimed THEN
    RETURN jsonb_build_object('success', false, 'alreadyClaimed', true, 'error', 'Quest reward already claimed for this period');
  END IF;

  -- Check authoritative DB evidence if progress row is missing or under-synced
  IF NOT FOUND OR NOT v_qp.completed THEN
    IF p_quest_id = 'q-1' THEN
      SELECT count(*)::INTEGER INTO v_computed_prog
      FROM public.habit_logs
      WHERE user_id = v_uid
        AND (period_key = v_period OR (created_at AT TIME ZONE v_tz)::date = v_today_date);
    ELSIF p_quest_id = 'q-2' THEN
      SELECT COALESCE(SUM(repetitions), 0)::INTEGER INTO v_computed_prog
      FROM public.workout_sessions
      WHERE user_id = v_uid
        AND verified_with_vision = true
        AND exercise_type = 'squat'
        AND (created_at AT TIME ZONE v_tz)::date = v_today_date;
    ELSIF p_quest_id = 'q-3' THEN
      SELECT count(*)::INTEGER INTO v_computed_prog
      FROM public.nutrition_logs
      WHERE user_id = v_uid
        AND (logged_at AT TIME ZONE v_tz)::date = v_today_date;
    ELSIF p_quest_id = 'q-4' THEN
      SELECT COALESCE(SUM(duration_minutes), 0)::INTEGER INTO v_computed_prog
      FROM public.workout_sessions
      WHERE user_id = v_uid
        AND to_char(created_at AT TIME ZONE v_tz, 'IYYY-"W"IW') = v_period;
    ELSIF p_quest_id = 'q-6' THEN
      IF EXISTS (
        SELECT 1 FROM public.boss_encounters
        WHERE user_id = v_uid AND (battle_active = true OR cleared = true OR times_defeated > 0)
      ) OR EXISTS (
        SELECT 1 FROM public.external_activity_rewards
        WHERE user_id = v_uid AND source_type IN ('dungeon_entry', 'dungeon_victory')
      ) OR COALESCE(v_prof.total_bosses_defeated, 0) > 0 THEN
        v_computed_prog := v_q.max_progress;
      END IF;
    END IF;

    v_computed_prog := LEAST(v_q.max_progress, GREATEST(COALESCE(v_qp.progress, 0), v_computed_prog));

    IF v_computed_prog >= v_q.max_progress THEN
      INSERT INTO public.player_quest_progress (user_id, quest_id, period_key, progress, max_progress, completed)
      VALUES (v_uid, p_quest_id, v_period, v_q.max_progress, v_q.max_progress, true)
      ON CONFLICT (user_id, quest_id, period_key) DO UPDATE SET
        progress = GREATEST(public.player_quest_progress.progress, EXCLUDED.progress),
        max_progress = EXCLUDED.max_progress,
        completed = true;

      SELECT * INTO v_qp
      FROM public.player_quest_progress
      WHERE user_id = v_uid AND quest_id = p_quest_id AND period_key = v_period
      FOR UPDATE;
    END IF;
  END IF;

  IF NOT FOUND OR (NOT v_qp.completed AND v_qp.progress < v_q.max_progress) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Quest requirements not yet completed');
  END IF;
  IF v_qp.claimed THEN
    RETURN jsonb_build_object('success', false, 'alreadyClaimed', true, 'error', 'Quest reward already claimed for this period');
  END IF;

  UPDATE public.player_quest_progress
  SET completed = true, claimed = true, claimed_at = now()
  WHERE user_id = v_uid AND quest_id = p_quest_id AND period_key = v_period;

  v_prof := public._credit_currencies(
    v_uid,
    v_q.player_xp_reward,
    v_q.forge_xp_reward,
    v_q.gold_reward,
    20,
    'quest',
    p_quest_id,
    'Quest Claimed: ' || v_q.title,
    NULL
  );

  INSERT INTO public.player_achievements (user_id, achievement_id, progress, max_progress, unlocked)
  VALUES (v_uid, 'ach-1', 1, 1, true)
  ON CONFLICT (user_id, achievement_id) DO UPDATE SET progress = 1, unlocked = true;

  RETURN jsonb_build_object(
    'success', true,
    'questId', p_quest_id,
    'periodKey', v_period,
    'rewards', jsonb_build_object(
      'playerXpReward', v_q.player_xp_reward,
      'goldReward', v_q.gold_reward
    ),
    'profile', to_jsonb(v_prof)
  );
END;
$$;

-- 7. Harden rpc_claim_achievement with DB proof fallback so legitimate unlocks claim reliably
CREATE OR REPLACE FUNCTION public.rpc_claim_achievement(p_achievement_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_ach public.achievements_catalog%ROWTYPE;
  v_pa public.player_achievements%ROWTYPE;
  v_verified_prog INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  SELECT * INTO v_ach FROM public.achievements_catalog WHERE id = p_achievement_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'Achievement not found'); END IF;

  SELECT * INTO v_pa FROM public.player_achievements WHERE user_id = v_uid AND achievement_id = p_achievement_id FOR UPDATE;
  IF v_pa.claimed THEN
    RETURN jsonb_build_object('success', false, 'alreadyClaimed', true, 'error', 'Achievement already claimed');
  END IF;

  IF NOT FOUND OR NOT v_pa.unlocked THEN
    IF p_achievement_id = 'ach-1' THEN
      SELECT CASE WHEN EXISTS (SELECT 1 FROM public.player_quest_progress WHERE user_id = v_uid AND claimed = true)
                  OR EXISTS (SELECT 1 FROM public.player_dynamic_quests WHERE user_id = v_uid AND claimed = true)
             THEN 1 ELSE 0 END INTO v_verified_prog;
    ELSIF p_achievement_id = 'ach-2' THEN
      v_verified_prog := GREATEST(COALESCE(v_prof.current_streak, 0), COALESCE(v_prof.longest_streak, 0));
    ELSIF p_achievement_id = 'ach-4' THEN
      v_verified_prog := CASE WHEN COALESCE(v_prof.total_bosses_defeated, 0) >= 1 THEN 1 ELSE 0 END;
    ELSIF p_achievement_id = 'ach-5' THEN
      SELECT CASE WHEN EXISTS (SELECT 1 FROM public.workout_sessions WHERE user_id = v_uid AND verified_with_vision = true)
             THEN 1 ELSE 0 END INTO v_verified_prog;
    ELSIF p_achievement_id = 'ach-6' THEN
      v_verified_prog := COALESCE(v_prof.total_bosses_defeated, 0);
    ELSIF p_achievement_id = 'ach-7' THEN
      v_verified_prog := COALESCE(v_prof.total_workouts_completed, 0);
    END IF;

    IF v_verified_prog >= v_ach.max_progress THEN
      INSERT INTO public.player_achievements (user_id, achievement_id, progress, max_progress, unlocked)
      VALUES (v_uid, p_achievement_id, v_ach.max_progress, v_ach.max_progress, true)
      ON CONFLICT (user_id, achievement_id) DO UPDATE SET
        progress = GREATEST(public.player_achievements.progress, EXCLUDED.progress),
        unlocked = true;

      SELECT * INTO v_pa FROM public.player_achievements WHERE user_id = v_uid AND achievement_id = p_achievement_id FOR UPDATE;
    END IF;
  END IF;

  IF NOT FOUND OR NOT v_pa.unlocked THEN
    RETURN jsonb_build_object('success', false, 'error', 'Achievement not yet unlocked');
  END IF;
  IF v_pa.claimed THEN
    RETURN jsonb_build_object('success', false, 'alreadyClaimed', true, 'error', 'Achievement already claimed');
  END IF;

  UPDATE public.player_achievements SET claimed = true, claimed_at = now()
  WHERE user_id = v_uid AND achievement_id = p_achievement_id;

  v_prof := public._credit_currencies(
    v_uid,
    v_ach.reward_player_xp,
    v_ach.reward_forge_xp,
    v_ach.reward_gold,
    25,
    'achievement',
    p_achievement_id,
    'Achievement: ' || v_ach.name,
    NULL
  );

  RETURN jsonb_build_object(
    'success', true,
    'achievementId', p_achievement_id,
    'rewards', jsonb_build_object(
      'playerXpReward', v_ach.reward_player_xp,
      'goldReward', v_ach.reward_gold
    ),
    'profile', to_jsonb(v_prof)
  );
END;
$$;

-- 8. Unify rpc_claim_story_reward to use _credit_currencies (same XP curve & ledger history)
CREATE OR REPLACE FUNCTION public.rpc_claim_story_reward(
  p_reward_key TEXT,
  p_player_xp INTEGER DEFAULT 0,
  p_forge_xp INTEGER DEFAULT 0,
  p_gold INTEGER DEFAULT 0,
  p_description TEXT DEFAULT 'Story & Tutorial Milestone'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_key TEXT := btrim(COALESCE(p_reward_key, ''));
  v_prof public.profiles%ROWTYPE;
  v_safe_pxp INTEGER := 0;
  v_safe_fxp INTEGER := 0;
  v_safe_gold INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  CASE v_key
    WHEN 'reclaim-honor-starter-v1' THEN
      v_safe_pxp := 120; v_safe_fxp := 0; v_safe_gold := 100;
    WHEN 'campaign-chapter-1-awakening' THEN
      v_safe_pxp := 80;  v_safe_fxp := 0; v_safe_gold := 75;
    WHEN 'campaign-chapter-2-reclaim-honor' THEN
      v_safe_pxp := 130; v_safe_fxp := 0; v_safe_gold := 120;
    WHEN 'campaign-chapter-3-lost-guardians' THEN
      v_safe_pxp := 200; v_safe_fxp := 0; v_safe_gold := 180;
    WHEN 'campaign-chapter-4-kingdom-reborn' THEN
      v_safe_pxp := 280; v_safe_fxp := 0; v_safe_gold := 250;
    WHEN 'campaign-chapter-5-final-ascension' THEN
      v_safe_pxp := 450; v_safe_fxp := 0; v_safe_gold := 400;
    ELSE
      RETURN jsonb_build_object('success', false, 'error', 'Unknown or unauthorized story reward key.');
  END CASE;

  PERFORM set_config('app.trusted_rpc', 'true', true);
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;

  INSERT INTO public.player_story_rewards (
    user_id, reward_key, player_xp_granted, forge_xp_granted, gold_granted
  ) VALUES (
    v_uid, v_key, v_safe_pxp, v_safe_fxp, v_safe_gold
  )
  ON CONFLICT (user_id, reward_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'alreadyClaimed', true, 'error', 'Story reward already claimed.');
  END IF;

  v_prof := public._credit_currencies(
    v_uid,
    v_safe_pxp,
    v_safe_fxp,
    v_safe_gold,
    25,
    'story',
    v_key,
    COALESCE(NULLIF(left(btrim(p_description), 120), ''), 'Story Milestone: ' || v_key),
    NULL
  );

  RETURN jsonb_build_object(
    'success', true,
    'profile', to_jsonb(v_prof),
    'playerXpGranted', v_safe_pxp,
    'forgeXpGranted', v_safe_fxp,
    'goldGranted', v_safe_gold
  );
END;
$$;

-- 9. Harden rpc_claim_dynamic_quest with trusted_rpc config & consistent completion check
CREATE OR REPLACE FUNCTION public.rpc_claim_dynamic_quest(
  p_quest_id TEXT,
  p_period_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_q public.player_dynamic_quests%ROWTYPE;
  v_prof public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_q
  FROM public.player_dynamic_quests
  WHERE user_id = v_uid AND period_key = p_period_key AND id = p_quest_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Dynamic quest not found.');
  END IF;
  IF v_q.claimed THEN
    RETURN jsonb_build_object('success', false, 'alreadyClaimed', true, 'error', 'Reward already claimed for this quest.');
  END IF;
  IF NOT (v_q.completed OR v_q.progress >= v_q.max_progress) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Complete the quest objective before claiming.');
  END IF;

  UPDATE public.player_dynamic_quests
  SET completed = true, progress = GREATEST(progress, max_progress), claimed = true, claimed_at = now()
  WHERE user_id = v_uid AND period_key = p_period_key AND id = p_quest_id;

  v_prof := public._credit_currencies(
    v_uid,
    v_q.player_xp_reward,
    v_q.forge_xp_reward,
    v_q.gold_reward,
    0,
    'dynamic_quest',
    p_quest_id,
    'AI Quest Claimed: ' || v_q.title,
    NULL
  );

  RETURN jsonb_build_object(
    'success', true,
    'profile', to_jsonb(v_prof),
    'quest', to_jsonb(v_q),
    'rewards', jsonb_build_object(
      'playerXpReward', v_q.player_xp_reward,
      'goldReward', v_q.gold_reward
    )
  );
END;
$$;

-- 10. Idempotent Dungeon Progress & Victory Synchronization RPC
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
  v_type TEXT := lower(btrim(COALESCE(p_event_type, 'entry')));
  v_key TEXT := left(btrim(COALESCE(p_event_key, '')), 120);
  v_xp INTEGER := LEAST(450, GREATEST(0, COALESCE(p_xp_awarded, 0)));
  v_gold INTEGER := LEAST(300, GREATEST(0, COALESCE(p_gold_awarded, 0)));
  v_ach6_prog INTEGER := LEAST(5, GREATEST(1, COALESCE(p_highest_cleared, p_total_wins, 1)));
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

  -- Victory path: idempotent credit & boss counters
  INSERT INTO public.external_activity_rewards (user_id, source_type, reward_key, xp_awarded, gold_awarded, label)
  VALUES (v_uid, 'dungeon_victory', v_key, v_xp, v_gold, left(COALESCE(p_label, 'Dungeon Boss Victory'), 120))
  ON CONFLICT (user_id, reward_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'profile', to_jsonb(v_prof));
  END IF;

  IF v_xp > 0 OR v_gold > 0 THEN
    v_prof := public._credit_currencies(
      v_uid,
      v_xp,
      0,
      v_gold,
      25,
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
    'profile', to_jsonb(v_prof)
  );
END;
$$;

-- 11. Idempotent Sync RPC for Weekly Boss, Community Milestones & Battle Pass Gold
CREATE OR REPLACE FUNCTION public.rpc_claim_external_activity_reward(
  p_source_type TEXT,
  p_reward_key TEXT,
  p_xp_awarded INTEGER DEFAULT 0,
  p_gold_awarded INTEGER DEFAULT 0,
  p_label TEXT DEFAULT 'Realm Reward'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_src TEXT := lower(btrim(COALESCE(p_source_type, '')));
  v_key TEXT := left(btrim(COALESCE(p_reward_key, '')), 120);
  v_xp INTEGER := 0;
  v_gold INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF v_src NOT IN ('weekly_boss_reward', 'community_milestone', 'season_milestone_gold') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized reward source type.');
  END IF;
  IF v_key = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing reward key.');
  END IF;

  IF v_src = 'season_milestone_gold' THEN
    v_xp := 0;
    v_gold := LEAST(300, GREATEST(0, COALESCE(p_gold_awarded, 0)));
  ELSE
    v_xp := LEAST(500, GREATEST(0, COALESCE(p_xp_awarded, 0)));
    v_gold := LEAST(400, GREATEST(0, COALESCE(p_gold_awarded, 0)));
  END IF;

  IF v_xp = 0 AND v_gold = 0 THEN
    SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'profile', to_jsonb(v_prof));
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;

  INSERT INTO public.external_activity_rewards (
    user_id, source_type, reward_key, xp_awarded, gold_awarded, label
  )
  VALUES (
    v_uid, v_src, v_key, v_xp, v_gold, left(COALESCE(p_label, 'Realm Reward'), 120)
  )
  ON CONFLICT (user_id, reward_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'profile', to_jsonb(v_prof));
  END IF;

  v_prof := public._credit_currencies(
    v_uid,
    v_xp,
    0,
    v_gold,
    CASE WHEN v_src = 'season_milestone_gold' THEN 0 ELSE 15 END,
    v_src,
    v_key,
    left(COALESCE(p_label, 'Realm Reward'), 120),
    NULL
  );

  RETURN jsonb_build_object(
    'success', true,
    'deduplicated', false,
    'xpAwarded', v_xp,
    'goldAwarded', v_gold,
    'profile', to_jsonb(v_prof)
  );
END;
$$;

-- Strict Least-Privilege Execute Grants
REVOKE ALL ON FUNCTION public.get_xp_required_for_level(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_xp_required_for_level(INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.resolve_period_key(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_period_key(TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_log_workout(TEXT, TEXT, INTEGER, INTEGER, NUMERIC, BOOLEAN, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_log_workout(TEXT, TEXT, INTEGER, INTEGER, NUMERIC, BOOLEAN, TEXT, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_quest(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_quest(TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_achievement(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_achievement(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_story_reward(TEXT, INTEGER, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_story_reward(TEXT, INTEGER, INTEGER, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_dynamic_quest(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_dynamic_quest(TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_sync_dungeon_state(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_sync_dungeon_state(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_external_activity_reward(TEXT, TEXT, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_external_activity_reward(TEXT, TEXT, INTEGER, INTEGER, TEXT) TO authenticated;

COMMIT;
