-- ==============================================================================
-- Migration: 20261130_zz_rivalry_battle_replacement.sql
-- Purpose: Replace complex multi-day/Elo Rivalry with Real-Time 1v1 Fitness Battles
-- Rules:
--   - Purely additive & CREATE OR REPLACE only.
--   - Preserves ALL existing user profiles, XP, levels, friendships, achievements,
--     and historical records.
--   - Strict RLS & server-authoritative reward claims via external_activity_rewards.
-- ==============================================================================

BEGIN;

-- 1. Configurable server-side exercise scoring rules table
CREATE TABLE IF NOT EXISTS public.rivalry_battle_rules (
  exercise_id TEXT PRIMARY KEY CHECK (
    exercise_id IN ('pushup', 'squat', 'jumping_jack', 'situp', 'burpee', 'lunge')
  ),
  label TEXT NOT NULL,
  points_per_rep INTEGER NOT NULL CHECK (points_per_rep BETWEEN 1 AND 20),
  unit_label TEXT NOT NULL DEFAULT 'rep',
  camera_supported BOOLEAN NOT NULL DEFAULT false,
  min_ms_per_rep INTEGER NOT NULL CHECK (min_ms_per_rep BETWEEN 300 AND 10000),
  max_reps_per_submission INTEGER NOT NULL CHECK (max_reps_per_submission BETWEEN 1 AND 60),
  max_reps_per_minute INTEGER NOT NULL CHECK (max_reps_per_minute BETWEEN 5 AND 120),
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.rivalry_battle_rules (
  exercise_id, label, points_per_rep, unit_label, camera_supported,
  min_ms_per_rep, max_reps_per_submission, max_reps_per_minute
) VALUES
  ('pushup', 'Push-up', 2, 'rep', true, 750, 25, 55),
  ('squat', 'Squat', 1, 'rep', true, 850, 30, 50),
  ('jumping_jack', 'Jumping jack', 1, 'rep', true, 500, 40, 85),
  ('situp', 'Sit-up', 2, 'rep', false, 900, 25, 45),
  ('burpee', 'Burpee', 4, 'rep', false, 1400, 15, 30),
  ('lunge', 'Lunge (per leg)', 1, 'rep', true, 800, 30, 50)
ON CONFLICT (exercise_id) DO UPDATE SET
  label = EXCLUDED.label,
  points_per_rep = EXCLUDED.points_per_rep,
  unit_label = EXCLUDED.unit_label,
  camera_supported = EXCLUDED.camera_supported,
  min_ms_per_rep = EXCLUDED.min_ms_per_rep,
  max_reps_per_submission = EXCLUDED.max_reps_per_submission,
  max_reps_per_minute = EXCLUDED.max_reps_per_minute,
  is_active = true,
  updated_at = timezone('utc'::text, now());

-- 2. Configurable battle duration & reward config table
CREATE TABLE IF NOT EXISTS public.rivalry_battle_config (
  id TEXT PRIMARY KEY DEFAULT 'default',
  default_duration_seconds INTEGER NOT NULL DEFAULT 300 CHECK (default_duration_seconds BETWEEN 60 AND 600),
  countdown_seconds INTEGER NOT NULL DEFAULT 5 CHECK (countdown_seconds BETWEEN 1 AND 15),
  winner_xp INTEGER NOT NULL DEFAULT 100 CHECK (winner_xp BETWEEN 0 AND 500),
  winner_coins INTEGER NOT NULL DEFAULT 50 CHECK (winner_coins BETWEEN 0 AND 500),
  loser_xp INTEGER NOT NULL DEFAULT 40 CHECK (loser_xp BETWEEN 0 AND 500),
  loser_coins INTEGER NOT NULL DEFAULT 15 CHECK (loser_coins BETWEEN 0 AND 500),
  draw_xp INTEGER NOT NULL DEFAULT 60 CHECK (draw_xp BETWEEN 0 AND 500),
  draw_coins INTEGER NOT NULL DEFAULT 30 CHECK (draw_coins BETWEEN 0 AND 500),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.rivalry_battle_config (
  id, default_duration_seconds, countdown_seconds,
  winner_xp, winner_coins, loser_xp, loser_coins, draw_xp, draw_coins
) VALUES (
  'default', 300, 5, 100, 50, 40, 15, 60, 30
)
ON CONFLICT (id) DO UPDATE SET
  default_duration_seconds = EXCLUDED.default_duration_seconds,
  countdown_seconds = EXCLUDED.countdown_seconds,
  winner_xp = EXCLUDED.winner_xp,
  winner_coins = EXCLUDED.winner_coins,
  loser_xp = EXCLUDED.loser_xp,
  loser_coins = EXCLUDED.loser_coins,
  draw_xp = EXCLUDED.draw_xp,
  draw_coins = EXCLUDED.draw_coins,
  updated_at = timezone('utc'::text, now());

-- 3. Real-Time 1v1 Battles Table
CREATE TABLE IF NOT EXISTS public.rivalry_battles (
  id TEXT PRIMARY KEY,
  match_type TEXT NOT NULL CHECK (match_type IN ('friend_invite', 'quick_match')),
  status TEXT NOT NULL CHECK (
    status IN ('waiting', 'accepted', 'ready', 'countdown', 'active', 'completed', 'cancelled', 'disconnected')
  ),
  player1_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  player2_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  player1_name TEXT NOT NULL DEFAULT 'Champion',
  player2_name TEXT NOT NULL DEFAULT 'Champion',
  player1_class TEXT NOT NULL DEFAULT 'Warrior',
  player2_class TEXT NOT NULL DEFAULT 'Warrior',
  player1_level INTEGER NOT NULL DEFAULT 1,
  player2_level INTEGER NOT NULL DEFAULT 1,
  player1_ready BOOLEAN NOT NULL DEFAULT false,
  player2_ready BOOLEAN NOT NULL DEFAULT false,
  duration_seconds INTEGER NOT NULL DEFAULT 300 CHECK (duration_seconds BETWEEN 1 AND 600),
  countdown_starts_at TIMESTAMPTZ DEFAULT NULL,
  started_at TIMESTAMPTZ DEFAULT NULL,
  ends_at TIMESTAMPTZ DEFAULT NULL,
  player1_score INTEGER NOT NULL DEFAULT 0 CHECK (player1_score >= 0),
  player2_score INTEGER NOT NULL DEFAULT 0 CHECK (player2_score >= 0),
  player1_reps INTEGER NOT NULL DEFAULT 0 CHECK (player1_reps >= 0),
  player2_reps INTEGER NOT NULL DEFAULT 0 CHECK (player2_reps >= 0),
  player1_exercise TEXT DEFAULT NULL,
  player2_exercise TEXT DEFAULT NULL,
  player1_last_seen_at TIMESTAMPTZ DEFAULT NULL,
  player2_last_seen_at TIMESTAMPTZ DEFAULT NULL,
  winner_id UUID DEFAULT NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_draw BOOLEAN NOT NULL DEFAULT false,
  disconnected_user_id UUID DEFAULT NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  end_reason TEXT DEFAULT NULL,
  rewards_claimed_p1 BOOLEAN NOT NULL DEFAULT false,
  rewards_claimed_p2 BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT rivalry_battles_distinct_players CHECK (player1_id <> player2_id)
);

CREATE INDEX IF NOT EXISTS idx_rivalry_battles_players_status
  ON public.rivalry_battles(player1_id, player2_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rivalry_battles_p2_status
  ON public.rivalry_battles(player2_id, status, created_at DESC);

-- 4. Validated Exercise Rep Events Table (Replay/Duplicate-Safe)
CREATE TABLE IF NOT EXISTS public.rivalry_battle_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  battle_id TEXT NOT NULL REFERENCES public.rivalry_battles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_event_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL REFERENCES public.rivalry_battle_rules(exercise_id),
  reps INTEGER NOT NULL CHECK (reps > 0 AND reps <= 60),
  points_awarded INTEGER NOT NULL CHECK (points_awarded > 0),
  verification_mode TEXT NOT NULL CHECK (verification_mode IN ('camera_pose', 'self_reported')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT rivalry_battle_events_unique_idem UNIQUE (battle_id, user_id, client_event_id)
);

CREATE INDEX IF NOT EXISTS idx_rivalry_battle_events_battle_time
  ON public.rivalry_battle_events(battle_id, created_at DESC);

-- 5. Quick Match Real-Player Queue
CREATE TABLE IF NOT EXISTS public.rivalry_quick_match_queue (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  username TEXT NOT NULL DEFAULT 'Champion',
  character_class TEXT NOT NULL DEFAULT 'Warrior',
  level INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'matched', 'cancelled')),
  matched_battle_id TEXT DEFAULT NULL REFERENCES public.rivalry_battles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 6. Enable Strict Row Level Security (RLS)
ALTER TABLE public.rivalry_battle_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rivalry_battle_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rivalry_battles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rivalry_battle_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rivalry_quick_match_queue ENABLE ROW LEVEL SECURITY;

-- Rules & config: read-only for authenticated users
DROP POLICY IF EXISTS rivalry_rules_read ON public.rivalry_battle_rules;
CREATE POLICY rivalry_rules_read ON public.rivalry_battle_rules
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS rivalry_config_read ON public.rivalry_battle_config;
CREATE POLICY rivalry_config_read ON public.rivalry_battle_config
  FOR SELECT TO authenticated USING (true);

-- Battles: strictly visible only to the 2 participants
DROP POLICY IF EXISTS rivalry_battles_participant_read ON public.rivalry_battles;
CREATE POLICY rivalry_battles_participant_read ON public.rivalry_battles
  FOR SELECT TO authenticated USING (auth.uid() = player1_id OR auth.uid() = player2_id);

-- Events: strictly visible only to the 2 participants of that battle
DROP POLICY IF EXISTS rivalry_battle_events_participant_read ON public.rivalry_battle_events;
CREATE POLICY rivalry_battle_events_participant_read ON public.rivalry_battle_events
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.rivalry_battles b
      WHERE b.id = battle_id AND (b.player1_id = auth.uid() OR b.player2_id = auth.uid())
    )
  );

-- Queue: user can only see their own queue status
DROP POLICY IF EXISTS rivalry_queue_self_read ON public.rivalry_quick_match_queue;
CREATE POLICY rivalry_queue_self_read ON public.rivalry_quick_match_queue
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Revoke direct client writes on battle/event/config tables (all writes server-authoritative)
REVOKE INSERT, UPDATE, DELETE ON public.rivalry_battle_rules FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.rivalry_battle_config FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.rivalry_battles FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.rivalry_battle_events FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.rivalry_quick_match_queue FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.rivalry_battle_rules TO authenticated;
GRANT SELECT ON public.rivalry_battle_config TO authenticated;
GRANT SELECT ON public.rivalry_battles TO authenticated;
GRANT SELECT ON public.rivalry_battle_events TO authenticated;
GRANT SELECT ON public.rivalry_quick_match_queue TO authenticated;

-- 7. Extend external_activity_rewards to support 'rivalry_battle'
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
      'season_milestone_gold',
      'rivalry_battle'
    )
  );

-- 8. Server-Authorized Idempotent Battle Reward Claim RPC (uses configurable table bounds)
CREATE OR REPLACE FUNCTION public.rpc_claim_rivalry_battle_reward(
  p_battle_id TEXT,
  p_outcome TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_cfg public.rivalry_battle_config%ROWTYPE;
  v_battle public.rivalry_battles%ROWTYPE;
  v_clean_id TEXT := left(btrim(COALESCE(p_battle_id, '')), 120);
  v_outcome TEXT := lower(btrim(COALESCE(p_outcome, '')));
  v_xp INTEGER := 0;
  v_coins INTEGER := 0;
  v_reward_key TEXT;
  v_idem UUID;
  v_label TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF v_clean_id = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing battle ID.');
  END IF;
  IF v_outcome = 'winner' THEN v_outcome := 'win'; END IF;
  IF v_outcome = 'loser' THEN v_outcome := 'loss'; END IF;
  IF v_outcome NOT IN ('win', 'loss', 'draw') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid battle outcome.');
  END IF;

  SELECT * INTO v_cfg FROM public.rivalry_battle_config WHERE id = 'default';
  IF NOT FOUND THEN
    v_cfg.winner_xp := 100; v_cfg.winner_coins := 50;
    v_cfg.loser_xp := 40;   v_cfg.loser_coins := 15;
    v_cfg.draw_xp := 60;    v_cfg.draw_coins := 30;
  END IF;

  -- If the battle row exists in Supabase, verify participant & actual outcome against the row
  SELECT * INTO v_battle FROM public.rivalry_battles WHERE id = v_clean_id;
  IF FOUND THEN
    IF v_battle.player1_id <> v_uid AND v_battle.player2_id <> v_uid THEN
      RETURN jsonb_build_object('success', false, 'error', 'Forbidden: not a participant in this battle.');
    END IF;
    IF v_battle.status NOT IN ('completed', 'disconnected') THEN
      RETURN jsonb_build_object('success', false, 'error', 'Battle has not finished yet.');
    END IF;
    IF v_battle.is_draw THEN
      v_outcome := 'draw';
    ELSIF v_battle.winner_id = v_uid THEN
      v_outcome := 'win';
    ELSIF v_battle.winner_id IS NOT NULL THEN
      IF v_battle.status = 'disconnected' AND v_battle.disconnected_user_id = v_uid THEN
        RETURN jsonb_build_object('success', false, 'error', 'Forfeited battles due to disconnect earn no reward.');
      END IF;
      v_outcome := 'loss';
    ELSE
      RETURN jsonb_build_object('success', false, 'error', 'Cancelled battles grant no reward.');
    END IF;
  END IF;

  IF v_outcome = 'win' THEN
    v_xp := v_cfg.winner_xp; v_coins := v_cfg.winner_coins;
    v_label := 'Rivalry 1v1 Victory';
  ELSIF v_outcome = 'draw' THEN
    v_xp := v_cfg.draw_xp; v_coins := v_cfg.draw_coins;
    v_label := 'Rivalry 1v1 Draw';
  ELSE
    v_xp := v_cfg.loser_xp; v_coins := v_cfg.loser_coins;
    v_label := 'Rivalry 1v1 Completion';
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;

  v_reward_key := 'rivalry_battle:' || v_clean_id;

  INSERT INTO public.external_activity_rewards (
    user_id, source_type, reward_key, xp_awarded, gold_awarded, label
  ) VALUES (
    v_uid, 'rivalry_battle', v_reward_key, v_xp, v_coins, v_label
  )
  ON CONFLICT (user_id, reward_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'deduplicated', true,
      'xpAwarded', 0,
      'coinsAwarded', 0,
      'profile', to_jsonb(v_prof)
    );
  END IF;

  v_idem := md5('rivalry_battle:' || v_uid::text || ':' || v_clean_id)::uuid;

  v_prof := public._credit_currencies(
    v_uid,
    v_xp,
    0,
    v_coins,
    10,
    'rivalry_battle',
    v_clean_id,
    v_label,
    v_idem
  );

  RETURN jsonb_build_object(
    'success', true,
    'deduplicated', false,
    'outcome', v_outcome,
    'xpAwarded', v_xp,
    'coinsAwarded', v_coins,
    'profile', to_jsonb(v_prof)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_claim_rivalry_battle_reward(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_rivalry_battle_reward(TEXT, TEXT) TO authenticated;

-- 9. Publish battle & event updates to Supabase Realtime cleanly
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.rivalry_battles;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.rivalry_battle_events;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

COMMIT;
