-- ============================================================================
-- LIFEQUEST COMPETITIVE BATTLE RANKING SYSTEM (18 TIERS · 30-DAY SEASONS)
-- Strictly server-authoritative Battle Points separated from workout XP & Gold.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.battle_ranked_seasons (
  season_number INTEGER PRIMARY KEY,
  season_name TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  reset_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.battle_ranked_standings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_number INTEGER NOT NULL REFERENCES public.battle_ranked_seasons(season_number) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('solo_1v1', 'team_2v2', 'team_4v4')),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  avatar_url TEXT,
  country_code TEXT,
  battle_points INTEGER NOT NULL DEFAULT 0 CHECK (battle_points >= 0),
  peak_battle_points INTEGER NOT NULL DEFAULT 0 CHECK (peak_battle_points >= 0),
  rank_tier TEXT NOT NULL DEFAULT 'Bronze III',
  peak_rank_tier TEXT NOT NULL DEFAULT 'Bronze III',
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  draws INTEGER NOT NULL DEFAULT 0 CHECK (draws >= 0),
  current_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_win_streak >= 0),
  best_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_win_streak >= 0),
  protection_matches_remaining INTEGER NOT NULL DEFAULT 0 CHECK (protection_matches_remaining >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (season_number, category, user_id)
);

CREATE INDEX IF NOT EXISTS idx_battle_ranked_standings_leaderboard
  ON public.battle_ranked_standings (season_number, category, battle_points DESC, wins DESC);

CREATE TABLE IF NOT EXISTS public.battle_guild_ranked_standings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_number INTEGER NOT NULL REFERENCES public.battle_ranked_seasons(season_number) ON DELETE CASCADE,
  guild_id TEXT NOT NULL,
  guild_name TEXT NOT NULL,
  guild_tag TEXT NOT NULL DEFAULT 'GLD',
  country_code TEXT,
  battle_points INTEGER NOT NULL DEFAULT 0 CHECK (battle_points >= 0),
  peak_battle_points INTEGER NOT NULL DEFAULT 0 CHECK (peak_battle_points >= 0),
  rank_tier TEXT NOT NULL DEFAULT 'Bronze III',
  peak_rank_tier TEXT NOT NULL DEFAULT 'Bronze III',
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  draws INTEGER NOT NULL DEFAULT 0 CHECK (draws >= 0),
  current_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_win_streak >= 0),
  best_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_win_streak >= 0),
  total_war_points INTEGER NOT NULL DEFAULT 0 CHECK (total_war_points >= 0),
  contributor_count INTEGER NOT NULL DEFAULT 0 CHECK (contributor_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (season_number, guild_id)
);

CREATE INDEX IF NOT EXISTS idx_battle_guild_ranked_leaderboard
  ON public.battle_guild_ranked_standings (season_number, battle_points DESC, wins DESC);

CREATE TABLE IF NOT EXISTS public.battle_ranked_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_number INTEGER NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('solo_1v1', 'team_2v2', 'team_4v4', 'guild')),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  guild_id TEXT,
  match_or_war_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  outcome TEXT NOT NULL CHECK (outcome IN ('win', 'loss', 'draw', 'forfeit', 'season_reset')),
  base_delta INTEGER NOT NULL DEFAULT 0,
  performance_bonus INTEGER NOT NULL DEFAULT 0,
  fair_play_bonus INTEGER NOT NULL DEFAULT 0,
  total_delta INTEGER NOT NULL DEFAULT 0,
  points_before INTEGER NOT NULL DEFAULT 0,
  points_after INTEGER NOT NULL DEFAULT 0,
  rank_before TEXT NOT NULL,
  rank_after TEXT NOT NULL,
  anti_farm_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_battle_ranked_tx_user
  ON public.battle_ranked_transactions (user_id, season_number, created_at DESC);

CREATE TABLE IF NOT EXISTS public.battle_season_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_number INTEGER NOT NULL,
  season_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('solo_1v1', 'team_2v2', 'team_4v4', 'guild')),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  guild_id TEXT,
  guild_name TEXT,
  final_battle_points INTEGER NOT NULL DEFAULT 0,
  peak_battle_points INTEGER NOT NULL DEFAULT 0,
  final_rank_tier TEXT NOT NULL,
  peak_rank_tier TEXT NOT NULL,
  final_leaderboard_position INTEGER,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  rewards_granted JSONB NOT NULL DEFAULT '[]'::jsonb,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_battle_season_history_user
  ON public.battle_season_history (user_id, season_number DESC);

-- Enable Row-Level Security strictly across all ranked tables
ALTER TABLE public.battle_ranked_seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_ranked_standings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_guild_ranked_standings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_ranked_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_season_history ENABLE ROW LEVEL SECURITY;

-- Public & authenticated read-only access for seasonal standings, leaderboards & badges
DROP POLICY IF EXISTS "battle_ranked_seasons_read" ON public.battle_ranked_seasons;
CREATE POLICY "battle_ranked_seasons_read"
  ON public.battle_ranked_seasons FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_ranked_standings_read" ON public.battle_ranked_standings;
CREATE POLICY "battle_ranked_standings_read"
  ON public.battle_ranked_standings FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_guild_ranked_standings_read" ON public.battle_guild_ranked_standings;
CREATE POLICY "battle_guild_ranked_standings_read"
  ON public.battle_guild_ranked_standings FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_season_history_read" ON public.battle_season_history;
CREATE POLICY "battle_season_history_read"
  ON public.battle_season_history FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_ranked_tx_owner_read" ON public.battle_ranked_transactions;
CREATE POLICY "battle_ranked_tx_owner_read"
  ON public.battle_ranked_transactions FOR SELECT USING (auth.uid() = user_id);

-- Strict server-only mutations: revoke direct client INSERT/UPDATE/DELETE
REVOKE INSERT, UPDATE, DELETE ON public.battle_ranked_seasons FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.battle_ranked_standings FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.battle_guild_ranked_standings FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.battle_ranked_transactions FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.battle_season_history FROM authenticated, anon;
