-- ============================================================================
-- Migration: 20261207_master_stability_repairs.sql
-- Purpose:
--   1. Persist full LIFEQUEST dungeon state (floor, difficulty, loadout,
--      win/kill counters, active 2D encounter checkpoint) in Supabase
--      public.player_dungeon_state so progress survives restarts/devices.
--   2. Add rpc_get_dungeon_state and rpc_save_dungeon_progress under auth.uid().
--   3. Restore deterministic UUID idempotency key in rpc_sync_dungeon_state
--      (fixing NULL idempotency_key passed into _credit_currencies in 20261202)
--      while preserving 8.36x scaling, Strength gates, and 2/day cap.
--   4. Harden rpc_log_workout against still-photo/0-rep spoofing and <20s
--      rapid duplicate submissions while preserving verified workout rewards.
-- Rules:
--   - Purely additive & CREATE OR REPLACE only.
--   - Strictly scoped to LIFEQUEST tables/functions (zero NEXORA impact).
--   - Preserves all existing profiles, XP, levels, achievements, and super_admin.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Persistent Dungeon Columns on public.player_dungeon_state
-- ----------------------------------------------------------------------------

ALTER TABLE public.player_dungeon_state
  ADD COLUMN IF NOT EXISTS difficulty_tier TEXT NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS total_wins INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_enemies_defeated INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_bosses_defeated INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS equipped_weapon_id TEXT NOT NULL DEFAULT 'shadow_gauntlets',
  ADD COLUMN IF NOT EXISTS equipped_armor_id TEXT NOT NULL DEFAULT 'initiate_shroud',
  ADD COLUMN IF NOT EXISTS claimed_encounter_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS active_encounter JSONB,
  ADD COLUMN IF NOT EXISTS player_hp DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS player_max_hp DOUBLE PRECISION;

-- ----------------------------------------------------------------------------
-- 2. rpc_get_dungeon_state: Authoritative read of player's persistent dungeon state
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_get_dungeon_state(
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
  v_daily_count INTEGER := 0;
  v_daily_limit CONSTANT INTEGER := 2;
  v_player_str INTEGER := 0;
  v_req_str INTEGER := 0;
  v_cur_lv INTEGER := 1;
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
    v_daily_count := GREATEST(0, COALESCE(v_dstate.daily_completions_count, 0));
  ELSE
    v_daily_count := 0;
  END IF;

  v_cur_lv := GREATEST(1, LEAST(100, COALESCE(v_dstate.dungeon_level, 1)));
  v_player_str := public.compute_verified_player_strength(v_prof);
  v_req_str := public.get_required_strength_for_floor(v_cur_lv);

  RETURN jsonb_build_object(
    'success', true,
    'dungeonLevel', v_cur_lv,
    'highestClearedLevel', GREATEST(0, LEAST(100, COALESCE(v_dstate.highest_cleared_level, 0))),
    'difficultyTier', COALESCE(NULLIF(btrim(v_dstate.difficulty_tier), ''), 'normal'),
    'totalWins', GREATEST(0, COALESCE(v_dstate.total_wins, 0)),
    'totalEnemiesDefeated', GREATEST(0, COALESCE(v_dstate.total_enemies_defeated, 0)),
    'totalBossesDefeated', GREATEST(0, COALESCE(v_dstate.total_bosses_defeated, v_prof.total_bosses_defeated, 0)),
    'equippedWeaponId', COALESCE(NULLIF(btrim(v_dstate.equipped_weapon_id), ''), 'shadow_gauntlets'),
    'equippedArmorId', COALESCE(NULLIF(btrim(v_dstate.equipped_armor_id), ''), 'initiate_shroud'),
    'claimedEncounterIds', COALESCE(to_jsonb(v_dstate.claimed_encounter_ids), '[]'::jsonb),
    'activeEncounter', v_dstate.active_encounter,
    'dailyCompletionsDate', COALESCE(v_dstate.daily_completions_date, v_today)::text,
    'dailyCompletionsToday', v_daily_count,
    'dailyCompletionLimit', v_daily_limit,
    'dailyRemaining', GREATEST(0, v_daily_limit - v_daily_count),
    'playerStrength', v_player_str,
    'requiredStrength', v_req_str,
    'updatedAt', v_dstate.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_dungeon_state(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_get_dungeon_state(TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. rpc_save_dungeon_progress: Safe loadout, difficulty, and encounter save
--    (Never allows client to elevate highest_cleared_level, total_wins, or rewards)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_save_dungeon_progress(
  p_difficulty_tier TEXT DEFAULT NULL,
  p_equipped_weapon_id TEXT DEFAULT NULL,
  p_equipped_armor_id TEXT DEFAULT NULL,
  p_active_encounter JSONB DEFAULT NULL,
  p_clear_active_encounter BOOLEAN DEFAULT false,
  p_active_boss_hp DOUBLE PRECISION DEFAULT NULL,
  p_player_hp DOUBLE PRECISION DEFAULT NULL,
  p_player_max_hp DOUBLE PRECISION DEFAULT NULL,
  p_total_enemies_defeated INTEGER DEFAULT NULL,
  p_dungeon_level INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_dstate public.player_dungeon_state%ROWTYPE;
  v_diff TEXT;
  v_max_selectable INTEGER;
  v_next_level INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.player_dungeon_state (user_id)
  VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_dstate
  FROM public.player_dungeon_state
  WHERE user_id = v_uid
  FOR UPDATE;

  v_diff := CASE
    WHEN lower(btrim(COALESCE(p_difficulty_tier, ''))) IN ('normal', 'hard', 'nightmare', 'hell')
      THEN lower(btrim(p_difficulty_tier))
    ELSE v_dstate.difficulty_tier
  END;

  v_max_selectable := LEAST(100, GREATEST(1, COALESCE(v_dstate.highest_cleared_level, 0) + 1));
  v_next_level := CASE
    WHEN p_dungeon_level IS NOT NULL THEN LEAST(v_max_selectable, GREATEST(1, p_dungeon_level))
    ELSE v_dstate.dungeon_level
  END;

  UPDATE public.player_dungeon_state
  SET
    difficulty_tier = v_diff,
    dungeon_level = v_next_level,
    equipped_weapon_id = CASE
      WHEN p_equipped_weapon_id IS NOT NULL AND btrim(p_equipped_weapon_id) <> ''
        THEN left(btrim(p_equipped_weapon_id), 64)
      ELSE equipped_weapon_id
    END,
    equipped_armor_id = CASE
      WHEN p_equipped_armor_id IS NOT NULL AND btrim(p_equipped_armor_id) <> ''
        THEN left(btrim(p_equipped_armor_id), 64)
      ELSE equipped_armor_id
    END,
    active_encounter = CASE
      WHEN COALESCE(p_clear_active_encounter, false) THEN NULL
      WHEN p_active_encounter IS NOT NULL THEN p_active_encounter
      ELSE active_encounter
    END,
    active_boss_hp = CASE
      WHEN COALESCE(p_clear_active_encounter, false) THEN NULL
      WHEN p_active_boss_hp IS NOT NULL THEN GREATEST(0, p_active_boss_hp)
      ELSE active_boss_hp
    END,
    player_hp = CASE
      WHEN COALESCE(p_clear_active_encounter, false) THEN NULL
      WHEN p_player_hp IS NOT NULL THEN GREATEST(0, p_player_hp)
      ELSE player_hp
    END,
    player_max_hp = CASE
      WHEN COALESCE(p_clear_active_encounter, false) THEN NULL
      WHEN p_player_max_hp IS NOT NULL THEN GREATEST(1, p_player_max_hp)
      ELSE player_max_hp
    END,
    total_enemies_defeated = CASE
      WHEN p_total_enemies_defeated IS NOT NULL THEN GREATEST(total_enemies_defeated, p_total_enemies_defeated)
      ELSE total_enemies_defeated
    END,
    updated_at = now()
  WHERE user_id = v_uid
  RETURNING * INTO v_dstate;

  RETURN jsonb_build_object(
    'success', true,
    'dungeonLevel', v_dstate.dungeon_level,
    'highestClearedLevel', v_dstate.highest_cleared_level,
    'difficultyTier', v_dstate.difficulty_tier,
    'equippedWeaponId', v_dstate.equipped_weapon_id,
    'equippedArmorId', v_dstate.equipped_armor_id,
    'totalWins', v_dstate.total_wins,
    'totalEnemiesDefeated', v_dstate.total_enemies_defeated,
    'totalBossesDefeated', v_dstate.total_bosses_defeated,
    'updatedAt', v_dstate.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_save_dungeon_progress(TEXT, TEXT, TEXT, JSONB, BOOLEAN, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_save_dungeon_progress(TEXT, TEXT, TEXT, JSONB, BOOLEAN, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, INTEGER) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Fix rpc_sync_dungeon_state: deterministic UUID idempotency + full state persistence
-- ----------------------------------------------------------------------------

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
  v_xp INTEGER := LEAST(180, GREATEST(0, COALESCE(p_xp_awarded, 0)));
  v_gold INTEGER := LEAST(140, GREATEST(0, COALESCE(p_gold_awarded, 0)));
  v_ach6_prog INTEGER := LEAST(5, GREATEST(1, COALESCE(p_highest_cleared, p_total_wins, 1)));
  v_tz TEXT;
  v_today DATE;
  v_daily_count INTEGER := 0;
  v_daily_limit CONSTANT INTEGER := 2;
  v_req_str INTEGER;
  v_player_str INTEGER;
  v_idem UUID;
  v_next_claimed TEXT[];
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
    v_daily_count := GREATEST(0, COALESCE(v_dstate.daily_completions_count, 0));
  ELSE
    v_daily_count := 0;
  END IF;

  -- Mark q-6 completed once player enters or clears a dungeon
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

  v_next_claimed := COALESCE(v_dstate.claimed_encounter_ids, ARRAY[]::TEXT[]);
  IF NOT (v_key = ANY(v_next_claimed)) THEN
    v_next_claimed := array_append(v_next_claimed, v_key);
    IF array_length(v_next_claimed, 1) > 50 THEN
      v_next_claimed := v_next_claimed[array_length(v_next_claimed, 1) - 49 : array_length(v_next_claimed, 1)];
    END IF;
  END IF;

  UPDATE public.player_dungeon_state
  SET
    dungeon_level = LEAST(100, GREATEST(dungeon_level, v_lv + 1)),
    highest_cleared_level = LEAST(100, GREATEST(highest_cleared_level, COALESCE(p_highest_cleared, v_lv))),
    total_wins = GREATEST(total_wins + 1, COALESCE(p_total_wins, total_wins + 1)),
    total_bosses_defeated = GREATEST(total_bosses_defeated + 1, COALESCE(p_total_wins, total_bosses_defeated + 1)),
    daily_completions_date = v_today,
    daily_completions_count = v_daily_count + 1,
    active_boss_hp = 0,
    active_boss_max_hp = public.compute_dungeon_boss_max_hp(v_lv),
    claimed_encounter_ids = v_next_claimed,
    updated_at = now()
  WHERE user_id = v_uid;

  v_idem := md5('dungeon_victory:' || v_uid::text || ':' || v_key)::uuid;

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
      v_idem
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
-- 5. Harden rpc_log_workout: reject unverified, 0-rep camera exploits & <20s dups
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

  -- Plausibility cap: max 45 reps/min; rep-based exercises require >= 1 verified rep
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

  -- Rapid <20s accidental duplicate protection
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
    -- Matches src/utils/exerciseCounters.ts balanced reward curve (capped at 120 XP, 45 Gold, 25 AP)
    v_xp := LEAST(120, ROUND(25 + v_reps * 1.5 + v_dur * 1.5)::INTEGER);
    v_forge := LEAST(160, ROUND(30 + v_reps * 2.0 + v_dur * 2.0)::INTEGER);
    v_gold := LEAST(45, ROUND(14 + LEAST(24, v_reps * 0.4 + v_dur * 0.4))::INTEGER);
    v_aether := LEAST(25, ROUND(8 + LEAST(12, v_reps * 0.2 + v_dur * 0.2))::INTEGER);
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
