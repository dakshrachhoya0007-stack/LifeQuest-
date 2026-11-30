-- ============================================================================
-- Migration: 20261130_z_permanent_xp_persistence.sql
-- Purpose: Permanent XP Persistence, Atomic Idempotency & Authoritative Bounds
-- Rules:
--   - Purely additive & CREATE OR REPLACE only.
--   - Preserves ALL existing user profiles, XP, levels, quests, achievements,
--     workouts, dungeon clears, and leaderboard progression.
--   - Maintains strict RLS and least-privilege EXECUTE grants.
-- ============================================================================

BEGIN;

-- 1. Authoritative cumulative XP helper matching src/utils/levelProgression.ts
CREATE OR REPLACE FUNCTION public.get_cumulative_xp_for_level(p_level INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_lvl INTEGER := GREATEST(1, COALESCE(p_level, 1));
  v_sum INTEGER := 0;
  v_i INTEGER;
BEGIN
  IF v_lvl <= 1 THEN
    RETURN 0;
  END IF;
  FOR v_i IN 1..(v_lvl - 1) LOOP
    v_sum := v_sum + public.get_xp_required_for_level(v_i);
  END LOOP;
  RETURN v_sum;
END;
$$;

REVOKE ALL ON FUNCTION public.get_cumulative_xp_for_level(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cumulative_xp_for_level(INTEGER) TO authenticated;

-- 2. Non-destructive one-time self-heal: ensure total_xp is never below curve XP for current level + bar XP
DO $$
BEGIN
  PERFORM set_config('app.trusted_rpc', 'true', true);
  UPDATE public.profiles
  SET
    total_xp = GREATEST(
      COALESCE(total_xp, 0),
      public.get_cumulative_xp_for_level(level) + GREATEST(0, COALESCE(player_xp, 0))
    ),
    updated_at = now()
  WHERE COALESCE(total_xp, 0) < (public.get_cumulative_xp_for_level(level) + GREATEST(0, COALESCE(player_xp, 0)));
END $$;

-- 3. Harden _credit_currencies:
--    a) True idempotency check BEFORE mutating profiles or inserting economy_transactions
--    b) Always record a non-null idempotency_key in economy_transactions
--    c) Maintain monotonic total_xp >= cumulative curve XP and explicit updated_at = now()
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
  v_source_type TEXT := COALESCE(NULLIF(btrim(p_source_type), ''), 'system');
  v_tx_idem UUID;
  v_curve_total INTEGER;
BEGIN
  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user %', p_user_id;
  END IF;

  -- Idempotency protection: if caller passed a deterministic/explicit key and it was already recorded,
  -- return current profile cleanly without double-crediting.
  IF p_idempotency_key IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.economy_transactions
    WHERE user_id = p_user_id
      AND source_type = v_source_type
      AND idempotency_key = p_idempotency_key
  ) THEN
    RETURN v_prof;
  END IF;

  v_tx_idem := COALESCE(p_idempotency_key, gen_random_uuid());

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

  v_cur_xp := GREATEST(0, COALESCE(v_prof.player_xp, 0) + v_final_xp);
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

  IF COALESCE(v_prof.forge_xp, 0) + COALESCE(p_forge_xp, 0) < 0 THEN
    RAISE EXCEPTION 'Insufficient Forge XP';
  END IF;
  IF COALESCE(v_prof.gold_balance, 0) + COALESCE(p_gold, 0) < 0 THEN
    RAISE EXCEPTION 'Insufficient Gold';
  END IF;

  SELECT rank_stage, next_threshold INTO v_new_rank, v_next_rank_pts
  FROM public.compute_aether_rank(COALESCE(v_prof.aether_points, 0) + COALESCE(p_aether_points, 0));

  v_curve_total := public.get_cumulative_xp_for_level(v_cur_lvl) + v_cur_xp;

  UPDATE public.profiles
  SET
    level = v_cur_lvl,
    player_xp = v_cur_xp,
    player_xp_next_level = v_next_xp,
    total_xp = GREATEST(COALESCE(total_xp, 0) + GREATEST(0, v_final_xp), v_curve_total),
    forge_xp = COALESCE(forge_xp, 0) + COALESCE(p_forge_xp, 0),
    gold_balance = COALESCE(gold_balance, 0) + COALESCE(p_gold, 0),
    aether_points = GREATEST(0, COALESCE(aether_points, 0) + COALESCE(p_aether_points, 0)),
    aether_rank = v_new_rank,
    aether_points_next_rank = v_next_rank_pts,
    last_active_at = now(),
    updated_at = now()
  WHERE id = p_user_id
  RETURNING * INTO v_prof;

  IF v_final_xp <> 0 THEN
    INSERT INTO public.economy_transactions (user_id, currency, delta, balance_after, source_type, source_id, description, idempotency_key)
    VALUES (p_user_id, 'PLAYER_XP', v_final_xp, v_prof.total_xp, v_source_type, p_source_id, p_description, v_tx_idem);
  END IF;

  IF COALESCE(p_forge_xp, 0) <> 0 THEN
    INSERT INTO public.economy_transactions (user_id, currency, delta, balance_after, source_type, source_id, description, idempotency_key)
    VALUES (p_user_id, 'FORGE_XP', p_forge_xp, v_prof.forge_xp, v_source_type, p_source_id, p_description, v_tx_idem);
  END IF;

  IF COALESCE(p_gold, 0) <> 0 THEN
    INSERT INTO public.economy_transactions (user_id, currency, delta, balance_after, source_type, source_id, description, idempotency_key)
    VALUES (p_user_id, 'GOLD', p_gold, v_prof.gold_balance, v_source_type, p_source_id, p_description, v_tx_idem);
  END IF;

  RETURN v_prof;
END;
$$;

REVOKE ALL ON FUNCTION public._credit_currencies(UUID, INTEGER, INTEGER, INTEGER, INTEGER, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- 4. Allow 'community_challenge' in external_activity_rewards
ALTER TABLE public.external_activity_rewards
  DROP CONSTRAINT IF EXISTS external_activity_rewards_source_type_check;

ALTER TABLE public.external_activity_rewards
  ADD CONSTRAINT external_activity_rewards_source_type_check CHECK (
    source_type IN (
      'dungeon_entry',
      'dungeon_victory',
      'weekly_boss_reward',
      'community_milestone',
      'community_challenge',
      'season_milestone_gold'
    )
  );

-- 5. Pass deterministic UUID idempotency_key across all reward RPCs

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
  v_idem UUID;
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

  v_idem := md5('quest:' || v_uid::text || ':' || p_quest_id || ':' || v_period)::uuid;

  v_prof := public._credit_currencies(
    v_uid,
    v_q.player_xp_reward,
    v_q.forge_xp_reward,
    v_q.gold_reward,
    20,
    'quest',
    p_quest_id,
    'Quest Claimed: ' || v_q.title,
    v_idem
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
  v_idem UUID;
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

  v_idem := md5('achievement:' || v_uid::text || ':' || p_achievement_id)::uuid;

  v_prof := public._credit_currencies(
    v_uid,
    v_ach.reward_player_xp,
    v_ach.reward_forge_xp,
    v_ach.reward_gold,
    25,
    'achievement',
    p_achievement_id,
    'Achievement: ' || v_ach.name,
    v_idem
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
  v_idem UUID;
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

  v_idem := md5('story:' || v_uid::text || ':' || v_key)::uuid;

  v_prof := public._credit_currencies(
    v_uid,
    v_safe_pxp,
    v_safe_fxp,
    v_safe_gold,
    25,
    'story',
    v_key,
    COALESCE(NULLIF(left(btrim(p_description), 120), ''), 'Story Milestone: ' || v_key),
    v_idem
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
  v_idem UUID;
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

  v_idem := md5('dynamic_quest:' || v_uid::text || ':' || p_period_key || ':' || p_quest_id)::uuid;

  v_prof := public._credit_currencies(
    v_uid,
    v_q.player_xp_reward,
    v_q.forge_xp_reward,
    v_q.gold_reward,
    0,
    'dynamic_quest',
    p_quest_id,
    'AI Quest Claimed: ' || v_q.title,
    v_idem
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

CREATE OR REPLACE FUNCTION public.rpc_log_water_glass()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_date DATE;
  v_hd public.hydration_daily%ROWTYPE;
  v_newly_rewarded BOOLEAN := false;
  v_goal_newly_claimed BOOLEAN := false;
  v_glass_idem UUID;
  v_goal_idem UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  v_date := (now() AT TIME ZONE COALESCE(NULLIF(v_prof.timezone,''), 'UTC'))::date;

  INSERT INTO public.hydration_daily (user_id, log_date, glasses_count, rewarded_glasses_count)
  VALUES (v_uid, v_date, 1, 0)
  ON CONFLICT (user_id, log_date) DO UPDATE SET
    glasses_count = LEAST(16, public.hydration_daily.glasses_count + 1),
    updated_at = now()
  RETURNING * INTO v_hd;

  IF v_hd.glasses_count <= 8 AND v_hd.glasses_count > v_hd.rewarded_glasses_count THEN
    v_newly_rewarded := true;
    UPDATE public.hydration_daily
    SET rewarded_glasses_count = LEAST(8, GREATEST(rewarded_glasses_count, v_hd.glasses_count))
    WHERE user_id = v_uid AND log_date = v_date
    RETURNING * INTO v_hd;

    v_glass_idem := md5('hydration:' || v_uid::text || ':' || v_date::text || ':' || v_hd.glasses_count::text)::uuid;
    v_prof := public._credit_currencies(
      v_uid, 0, 0, 5, 5,
      'hydration', v_date::text, 'Hydration Glass #' || v_hd.glasses_count, v_glass_idem
    );
    PERFORM public._grant_weapon_mastery(v_uid, v_prof.equipped_weapon_id, 5);
  END IF;

  IF v_hd.glasses_count >= 8 AND NOT v_hd.goal_reward_claimed THEN
    v_goal_newly_claimed := true;
    UPDATE public.hydration_daily SET goal_reward_claimed = true WHERE user_id = v_uid AND log_date = v_date
    RETURNING * INTO v_hd;

    v_goal_idem := md5('hydration_goal:' || v_uid::text || ':' || v_date::text)::uuid;
    v_prof := public._credit_currencies(
      v_uid, 20, 25, 30, 25,
      'hydration_goal', v_date::text, 'Daily Hydration Target Reached (8 Glasses)', v_goal_idem
    );
    UPDATE public.player_buffs SET active = true, uses_remaining = 2 WHERE user_id = v_uid AND buff_id = 'buff-4';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'glassesCount', v_hd.glasses_count,
    'rewardedGlassesCount', v_hd.rewarded_glasses_count,
    'rewardGranted', v_newly_rewarded,
    'goalRewardClaimed', v_hd.goal_reward_claimed,
    'goalNewlyClaimed', v_goal_newly_claimed,
    'profile', to_jsonb(v_prof)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_claim_global_achievement(p_achievement_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_cat public.global_achievements_catalog%ROWTYPE;
  v_existing public.global_achievement_claims%ROWTYPE;
  v_metrics JSONB;
  v_progress INTEGER := 0;
  v_inserted_id TEXT;
  v_idem UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Champion profile not found.');
  END IF;

  SELECT * INTO v_cat FROM public.global_achievements_catalog WHERE id = p_achievement_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Global Exclusive Achievement does not exist.');
  END IF;

  SELECT * INTO v_existing FROM public.global_achievement_claims WHERE achievement_id = p_achievement_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'alreadyClaimedGlobally', true,
      'ownerId', v_existing.owner_id,
      'ownerUsername', v_existing.owner_username,
      'claimedAt', v_existing.claimed_at,
      'error', 'This Global Exclusive Achievement has already been permanently claimed by ' || v_existing.owner_username || '.'
    );
  END IF;

  v_metrics := public._compute_user_legend_metrics(v_uid);
  v_progress := COALESCE((v_metrics->>v_cat.requirement_type)::INTEGER, 0);

  IF v_progress < v_cat.threshold THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Requirement not yet verified (' || v_progress || '/' || v_cat.threshold || ').'
    );
  END IF;

  INSERT INTO public.global_achievement_claims (achievement_id, owner_id, owner_username)
  VALUES (v_cat.id, v_uid, v_prof.username)
  ON CONFLICT (achievement_id) DO NOTHING
  RETURNING achievement_id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    SELECT * INTO v_existing FROM public.global_achievement_claims WHERE achievement_id = p_achievement_id;
    RETURN jsonb_build_object(
      'success', false,
      'alreadyClaimedGlobally', true,
      'ownerId', v_existing.owner_id,
      'ownerUsername', v_existing.owner_username,
      'claimedAt', v_existing.claimed_at,
      'error', 'Another champion (' || COALESCE(v_existing.owner_username, 'a rival') || ') claimed this Global Exclusive Title moments ago!'
    );
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);
  UPDATE public.profiles
  SET
    equipped_legend_title = v_cat.title_tag,
    equipped_legend_style = v_cat.title_style,
    equipped_legend_emblem = v_cat.emblem_icon,
    equipped_legend_achievement_id = v_cat.id
  WHERE id = v_uid;

  v_idem := md5('global_legend:' || v_uid::text || ':' || v_cat.id)::uuid;

  v_prof := public._credit_currencies(
    v_uid,
    v_cat.reward_player_xp,
    v_cat.reward_forge_xp,
    v_cat.reward_gold,
    0,
    'global_legend',
    v_cat.id,
    'World-First Legend Claimed: ' || v_cat.name,
    v_idem
  );

  INSERT INTO public.global_legend_announcements (
    achievement_id, achievement_name, title_tag, title_style, emblem_icon, rarity, owner_id, owner_username
  ) VALUES (
    v_cat.id, v_cat.name, v_cat.title_tag, v_cat.title_style, v_cat.emblem_icon, v_cat.rarity, v_uid, v_prof.username
  );

  RETURN jsonb_build_object(
    'success', true,
    'profile', to_jsonb(v_prof),
    'ownership', jsonb_build_object(
      'achievementId', v_cat.id,
      'ownerId', v_uid,
      'ownerUsername', v_prof.username,
      'claimedAt', now()
    )
  );
END;
$$;

-- 6. Fix rpc_sync_dungeon_state:
--    a) Remove bogus 450 XP / 300 Gold clipping that truncated Floors 17-100 (up to 2290 XP / 1455 Gold)
--    b) Validate/cap against authoritative Shadow Combat Dungeon formula: round(90 + level*22) XP & round(55 + level*14) Gold
--    c) Pass deterministic UUID idempotency_key to _credit_currencies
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
  v_lvl INTEGER := LEAST(100, GREATEST(1, COALESCE(p_dungeon_level, 1)));
  v_max_xp INTEGER := round(90 + v_lvl * 22)::INTEGER;
  v_max_gold INTEGER := round(55 + v_lvl * 14)::INTEGER;
  v_xp INTEGER;
  v_gold INTEGER;
  v_ach6_prog INTEGER := LEAST(5, GREATEST(1, COALESCE(p_highest_cleared, p_total_wins, 1)));
  v_idem UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF v_key = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing dungeon event key.');
  END IF;
  IF v_type NOT IN ('entry', 'victory') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid dungeon event type.');
  END IF;

  v_xp := LEAST(v_max_xp, GREATEST(0, COALESCE(p_xp_awarded, v_max_xp)));
  v_gold := LEAST(v_max_gold, GREATEST(0, COALESCE(p_gold_awarded, v_max_gold)));

  PERFORM set_config('app.trusted_rpc', 'true', true);
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;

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

  INSERT INTO public.external_activity_rewards (user_id, source_type, reward_key, xp_awarded, gold_awarded, label)
  VALUES (v_uid, 'dungeon_victory', v_key, v_xp, v_gold, left(COALESCE(p_label, 'Dungeon Boss Victory'), 120))
  ON CONFLICT (user_id, reward_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', true, 'deduplicated', true, 'profile', to_jsonb(v_prof));
  END IF;

  IF v_xp > 0 OR v_gold > 0 THEN
    v_idem := md5('dungeon_victory:' || v_uid::text || ':' || v_key)::uuid;
    v_prof := public._credit_currencies(
      v_uid,
      v_xp,
      0,
      v_gold,
      25,
      'dungeon_victory',
      left(v_lvl::text, 40),
      left(COALESCE(p_label, 'Dungeon Boss Defeated'), 120),
      v_idem
    );
  END IF;

  UPDATE public.profiles
  SET
    total_bosses_defeated = GREATEST(
      COALESCE(total_bosses_defeated, 0) + 1,
      LEAST(999, GREATEST(1, COALESCE(p_total_wins, 1)))
    ),
    updated_at = now()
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

-- 7. Fix rpc_claim_external_activity_reward:
--    a) Support 'community_challenge' alongside 'weekly_boss_reward', 'community_milestone', 'season_milestone_gold'
--    b) Raise safe reward cap to 2500 XP / 2000 Gold (and 500 Gold for season_milestone_gold)
--    c) Pass deterministic UUID idempotency_key to _credit_currencies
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
  v_idem UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF v_src NOT IN ('weekly_boss_reward', 'community_milestone', 'community_challenge', 'season_milestone_gold') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized reward source type.');
  END IF;
  IF v_key = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing reward key.');
  END IF;

  IF v_src = 'season_milestone_gold' THEN
    v_xp := 0;
    v_gold := LEAST(500, GREATEST(0, COALESCE(p_gold_awarded, 0)));
  ELSE
    v_xp := LEAST(2500, GREATEST(0, COALESCE(p_xp_awarded, 0)));
    v_gold := LEAST(2000, GREATEST(0, COALESCE(p_gold_awarded, 0)));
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

  v_idem := md5(v_src || ':' || v_uid::text || ':' || v_key)::uuid;

  v_prof := public._credit_currencies(
    v_uid,
    v_xp,
    0,
    v_gold,
    CASE WHEN v_src = 'season_milestone_gold' THEN 0 ELSE 15 END,
    v_src,
    v_key,
    left(COALESCE(p_label, 'Realm Reward'), 120),
    v_idem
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
REVOKE ALL ON FUNCTION public.rpc_claim_quest(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_quest(TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_achievement(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_achievement(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_story_reward(TEXT, INTEGER, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_story_reward(TEXT, INTEGER, INTEGER, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_dynamic_quest(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_dynamic_quest(TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_log_water_glass() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_log_water_glass() TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_global_achievement(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_global_achievement(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_sync_dungeon_state(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_sync_dungeon_state(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_external_activity_reward(TEXT, TEXT, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_external_activity_reward(TEXT, TEXT, INTEGER, INTEGER, TEXT) TO authenticated;

COMMIT;
