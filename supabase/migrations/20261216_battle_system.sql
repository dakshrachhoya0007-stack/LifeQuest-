-- LIFEQUEST Complete Competitive Battle System Schema & RLS Policies
-- Additive & idempotent migration preserving all existing user accounts, profiles, XP, Gold, and guilds.

-- 1. Additive User Country & Competitive Suspension Columns on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS country_name text,
  ADD COLUMN IF NOT EXISTS country_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS competitive_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS competitive_suspended_reason text,
  ADD COLUMN IF NOT EXISTS competitive_suspended_until timestamptz;

-- Ensure self-service profile updates cannot tamper with competitive_suspended flags or role columns
CREATE OR REPLACE FUNCTION public.guard_profiles_admin_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_super_admin() OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.role := OLD.role;
    NEW.is_admin := OLD.is_admin;
    NEW.account_status := OLD.account_status;
    NEW.moderation_note := OLD.moderation_note;
    NEW.competitive_suspended := OLD.competitive_suspended;
    NEW.competitive_suspended_reason := OLD.competitive_suspended_reason;
    NEW.competitive_suspended_until := OLD.competitive_suspended_until;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.role := 'player';
    NEW.is_admin := false;
    NEW.account_status := 'active';
    NEW.moderation_note := NULL;
    NEW.competitive_suspended := false;
    NEW.competitive_suspended_reason := NULL;
    NEW.competitive_suspended_until := NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- 2. Country Tournaments
CREATE TABLE IF NOT EXISTS public.battle_tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  tier text NOT NULL CHECK (tier IN ('weekly', 'national', 'continental', 'world')),
  continent_filter text,
  allowed_countries jsonb NOT NULL DEFAULT '[]'::jsonb,
  stage text NOT NULL DEFAULT 'registration' CHECK (
    stage IN ('registration', 'qualification', 'group_stage', 'knockout', 'finals', 'completed')
  ),
  status text NOT NULL DEFAULT 'scheduled' CHECK (
    status IN ('scheduled', 'active', 'completed', 'cancelled')
  ),
  season_number integer NOT NULL DEFAULT 1,
  min_level integer NOT NULL DEFAULT 1,
  reward_battle_coins integer NOT NULL DEFAULT 250,
  reward_title_name text,
  winner_country_code text,
  winner_country_name text,
  registration_closes_at timestamptz NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.battle_tournament_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.battle_tournaments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  country_code text NOT NULL,
  country_name text NOT NULL,
  points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  verified_workouts integer NOT NULL DEFAULT 0 CHECK (verified_workouts >= 0),
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_contribution_at timestamptz,
  UNIQUE (tournament_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.battle_country_standings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.battle_tournaments(id) ON DELETE CASCADE,
  country_code text NOT NULL,
  country_name text NOT NULL,
  continent text NOT NULL,
  points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  verified_workouts integer NOT NULL DEFAULT 0 CHECK (verified_workouts >= 0),
  contributors_count integer NOT NULL DEFAULT 0 CHECK (contributors_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, country_code)
);

-- 3. Guild Wars
CREATE TABLE IF NOT EXISTS public.battle_guild_wars (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  format text NOT NULL CHECK (format IN ('open', 'rival', 'territory', 'championship')),
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'active', 'rejected', 'completed', 'cancelled')
  ),
  challenger_guild_id text NOT NULL,
  challenger_guild_name text NOT NULL,
  challenger_guild_tag text NOT NULL,
  defender_guild_id text,
  defender_guild_name text,
  defender_guild_tag text,
  territory_region_id text,
  territory_region_name text,
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  challenger_score integer NOT NULL DEFAULT 0 CHECK (challenger_score >= 0),
  defender_score integer NOT NULL DEFAULT 0 CHECK (defender_score >= 0),
  winner_guild_id text,
  winner_guild_name text,
  declared_by_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  accepted_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  starts_at timestamptz,
  ends_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.battle_guild_war_contributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  war_id uuid NOT NULL REFERENCES public.battle_guild_wars(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  guild_id text NOT NULL,
  guild_name text NOT NULL,
  points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  verified_sessions integer NOT NULL DEFAULT 0 CHECK (verified_sessions >= 0),
  last_contributed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (war_id, user_id)
);

-- 4. Arena Live PvP (1v1, 2v2, 4v4) & Strictly Separate Ladders
CREATE TABLE IF NOT EXISTS public.battle_arena_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  season_number integer NOT NULL DEFAULT 1,
  mode text NOT NULL CHECK (mode IN ('1v1', '2v2', '4v4')),
  rating integer NOT NULL DEFAULT 1000 CHECK (rating >= 0),
  peak_rating integer NOT NULL DEFAULT 1000 CHECK (peak_rating >= 0),
  division text NOT NULL DEFAULT 'Silver',
  wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses integer NOT NULL DEFAULT 0 CHECK (losses >= 0),
  draws integer NOT NULL DEFAULT 0 CHECK (draws >= 0),
  current_win_streak integer NOT NULL DEFAULT 0 CHECK (current_win_streak >= 0),
  best_win_streak integer NOT NULL DEFAULT 0 CHECK (best_win_streak >= 0),
  protection_matches_remaining integer NOT NULL DEFAULT 0 CHECK (protection_matches_remaining >= 0),
  calibration_matches_played integer NOT NULL DEFAULT 0 CHECK (calibration_matches_played >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, season_number, mode)
);

CREATE TABLE IF NOT EXISTS public.battle_arena_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode text NOT NULL CHECK (mode IN ('1v1', '2v2', '4v4')),
  queue_type text NOT NULL CHECK (queue_type IN ('ranked', 'casual')),
  season_number integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'inviting' CHECK (
    status IN ('inviting', 'ready_check', 'countdown', 'live', 'completed', 'cancelled', 'disputed', 'voided')
  ),
  exercise_id text NOT NULL,
  duration_seconds integer NOT NULL DEFAULT 180 CHECK (duration_seconds > 0 AND duration_seconds <= 300),
  created_by_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  alpha_score integer NOT NULL DEFAULT 0 CHECK (alpha_score >= 0),
  bravo_score integer NOT NULL DEFAULT 0 CHECK (bravo_score >= 0),
  winner_team text CHECK (winner_team IN ('alpha', 'bravo', 'draw')),
  battle_coins_winner integer NOT NULL DEFAULT 40,
  battle_coins_loser integer NOT NULL DEFAULT 15,
  ready_deadline_at timestamptz,
  countdown_ends_at timestamptz,
  started_at timestamptz,
  ends_at timestamptz,
  completed_at timestamptz,
  rematch_from_match_id uuid REFERENCES public.battle_arena_matches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.battle_arena_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.battle_arena_matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  team text NOT NULL CHECK (team IN ('alpha', 'bravo')),
  ready boolean NOT NULL DEFAULT false,
  invite_accepted boolean NOT NULL DEFAULT false,
  verified_reps integer NOT NULL DEFAULT 0 CHECK (verified_reps >= 0),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  camera_verified boolean NOT NULL DEFAULT false,
  rating_before integer NOT NULL DEFAULT 1000,
  rating_delta integer NOT NULL DEFAULT 0,
  submitted_at timestamptz,
  UNIQUE (match_id, user_id)
);

-- 5. Battle Economy (Non-P2W Battle Coins & Rewards)
CREATE TABLE IF NOT EXISTS public.battle_wallets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  battle_coins integer NOT NULL DEFAULT 0 CHECK (battle_coins >= 0),
  lifetime_earned integer NOT NULL DEFAULT 0 CHECK (lifetime_earned >= 0),
  equipped_victory_animation_id text,
  equipped_arena_skin_id text,
  equipped_guild_banner_id text,
  equipped_country_badge_id text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.battle_coin_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delta integer NOT NULL,
  source text NOT NULL,
  reference_id text,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.battle_reward_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_id text NOT NULL,
  coins_spent integer NOT NULL DEFAULT 0 CHECK (coins_spent >= 0),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, reward_id)
);

-- 6. Moderation, Anti-Cheat Queue, Disputes & Audit Logs
CREATE TABLE IF NOT EXISTS public.battle_suspicious_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain text NOT NULL CHECK (domain IN ('arena', 'country_tournament', 'guild_war')),
  reference_id text NOT NULL,
  reason text NOT NULL,
  telemetry_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected_voided')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.battle_match_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.battle_arena_matches(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'voided_match', 'forfeit_awarded')),
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.battle_admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action text NOT NULL,
  target_id text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_battle_tournaments_status ON public.battle_tournaments (status, starts_at);
CREATE INDEX IF NOT EXISTS idx_battle_country_standings_rank ON public.battle_country_standings (tournament_id, points DESC);
CREATE INDEX IF NOT EXISTS idx_battle_guild_wars_status ON public.battle_guild_wars (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_battle_arena_ratings_ladder ON public.battle_arena_ratings (season_number, mode, rating DESC);
CREATE INDEX IF NOT EXISTS idx_battle_arena_matches_status ON public.battle_arena_matches (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_battle_suspicious_status ON public.battle_suspicious_reviews (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_battle_disputes_status ON public.battle_match_disputes (status, created_at DESC);

-- Enable RLS strictly on every battle table
ALTER TABLE public.battle_tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_tournament_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_country_standings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_guild_wars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_guild_war_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_arena_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_arena_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_arena_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_coin_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_reward_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_suspicious_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_match_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.battle_admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public / Authenticated Read Policies for Competitions & Leaderboards
DROP POLICY IF EXISTS "battle_tournaments_read" ON public.battle_tournaments;
CREATE POLICY "battle_tournaments_read" ON public.battle_tournaments FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_tournament_participants_read" ON public.battle_tournament_participants;
CREATE POLICY "battle_tournament_participants_read" ON public.battle_tournament_participants FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_country_standings_read" ON public.battle_country_standings;
CREATE POLICY "battle_country_standings_read" ON public.battle_country_standings FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_guild_wars_read" ON public.battle_guild_wars;
CREATE POLICY "battle_guild_wars_read" ON public.battle_guild_wars FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_guild_war_contributions_read" ON public.battle_guild_war_contributions;
CREATE POLICY "battle_guild_war_contributions_read" ON public.battle_guild_war_contributions FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_arena_ratings_read" ON public.battle_arena_ratings;
CREATE POLICY "battle_arena_ratings_read" ON public.battle_arena_ratings FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_arena_matches_read" ON public.battle_arena_matches;
CREATE POLICY "battle_arena_matches_read" ON public.battle_arena_matches FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_arena_participants_read" ON public.battle_arena_participants;
CREATE POLICY "battle_arena_participants_read" ON public.battle_arena_participants FOR SELECT USING (true);

-- Private Owner + Superadmin Read Policies for Economy & Moderation
DROP POLICY IF EXISTS "battle_wallets_owner_or_admin_read" ON public.battle_wallets;
CREATE POLICY "battle_wallets_owner_or_admin_read" ON public.battle_wallets
  FOR SELECT USING (auth.uid() = user_id OR public.is_super_admin());

DROP POLICY IF EXISTS "battle_coin_tx_owner_or_admin_read" ON public.battle_coin_transactions;
CREATE POLICY "battle_coin_tx_owner_or_admin_read" ON public.battle_coin_transactions
  FOR SELECT USING (auth.uid() = user_id OR public.is_super_admin());

DROP POLICY IF EXISTS "battle_reward_claims_owner_or_admin_read" ON public.battle_reward_claims;
CREATE POLICY "battle_reward_claims_owner_or_admin_read" ON public.battle_reward_claims
  FOR SELECT USING (auth.uid() = user_id OR public.is_super_admin());

DROP POLICY IF EXISTS "battle_disputes_owner_or_admin_read" ON public.battle_match_disputes;
CREATE POLICY "battle_disputes_owner_or_admin_read" ON public.battle_match_disputes
  FOR SELECT USING (auth.uid() = reporter_id OR public.is_super_admin());

DROP POLICY IF EXISTS "battle_suspicious_admin_read" ON public.battle_suspicious_reviews;
CREATE POLICY "battle_suspicious_admin_read" ON public.battle_suspicious_reviews
  FOR SELECT USING (public.is_super_admin());

DROP POLICY IF EXISTS "battle_admin_audit_read" ON public.battle_admin_audit_logs;
CREATE POLICY "battle_admin_audit_read" ON public.battle_admin_audit_logs
  FOR SELECT USING (public.is_super_admin());

-- Dispute creation limited to authenticated participant reporter
DROP POLICY IF EXISTS "battle_disputes_insert_own" ON public.battle_match_disputes;
CREATE POLICY "battle_disputes_insert_own" ON public.battle_match_disputes
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

-- Superadmin mutation policies
DROP POLICY IF EXISTS "battle_tournaments_superadmin_all" ON public.battle_tournaments;
CREATE POLICY "battle_tournaments_superadmin_all" ON public.battle_tournaments
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "battle_suspicious_superadmin_all" ON public.battle_suspicious_reviews;
CREATE POLICY "battle_suspicious_superadmin_all" ON public.battle_suspicious_reviews
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "battle_disputes_superadmin_all" ON public.battle_match_disputes;
CREATE POLICY "battle_disputes_superadmin_all" ON public.battle_match_disputes
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "battle_admin_audit_insert" ON public.battle_admin_audit_logs;
CREATE POLICY "battle_admin_audit_insert" ON public.battle_admin_audit_logs
  FOR INSERT WITH CHECK (public.is_super_admin());
