-- LIFEQUEST Guest-First Dashboard Redesign: Strict RLS Hardening & Safe Public Preview RPCs
-- Ensures unauthenticated (anon) visitors can NEVER read player user_ids, usernames,
-- ratings, match participants, guilds member rosters, or private user tables.

-- 1. Tighten Battle tables that previously allowed USING (true) SELECT on user-identifying records
DROP POLICY IF EXISTS "battle_tournament_participants_read" ON public.battle_tournament_participants;
CREATE POLICY "battle_tournament_participants_read" ON public.battle_tournament_participants
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "battle_guild_war_contributions_read" ON public.battle_guild_war_contributions;
CREATE POLICY "battle_guild_war_contributions_read" ON public.battle_guild_war_contributions
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "battle_arena_ratings_read" ON public.battle_arena_ratings;
CREATE POLICY "battle_arena_ratings_read" ON public.battle_arena_ratings
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "battle_arena_matches_read" ON public.battle_arena_matches;
CREATE POLICY "battle_arena_matches_read" ON public.battle_arena_matches
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "battle_arena_participants_read" ON public.battle_arena_participants;
CREATE POLICY "battle_arena_participants_read" ON public.battle_arena_participants
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "battle_guild_wars_read" ON public.battle_guild_wars;
CREATE POLICY "battle_guild_wars_read" ON public.battle_guild_wars
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

-- Keep aggregate non-PII tournaments and country standings readable safely
DROP POLICY IF EXISTS "battle_tournaments_read" ON public.battle_tournaments;
CREATE POLICY "battle_tournaments_read" ON public.battle_tournaments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "battle_country_standings_read" ON public.battle_country_standings;
CREATE POLICY "battle_country_standings_read" ON public.battle_country_standings
  FOR SELECT USING (true);

-- 2. PII-Free Guest Public Preview RPCs (explicit column allowlists, zero user IDs or usernames)
CREATE OR REPLACE FUNCTION public.rpc_guest_public_battle_preview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournaments jsonb;
  v_guild_wars jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(t_row ORDER BY t_row.starts_at ASC), '[]'::jsonb)
  INTO v_tournaments
  FROM (
    SELECT
      bt.id,
      bt.title,
      bt.subtitle,
      bt.tier,
      bt.continent_filter,
      bt.stage,
      bt.status,
      bt.season_number,
      bt.min_level,
      bt.reward_battle_coins,
      bt.reward_title_name,
      bt.winner_country_code,
      bt.winner_country_name,
      bt.registration_closes_at,
      bt.starts_at,
      bt.ends_at,
      (
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'countryCode', cs.country_code,
          'countryName', cs.country_name,
          'continent', cs.continent,
          'points', cs.points,
          'verifiedWorkouts', cs.verified_workouts,
          'contributorsCount', cs.contributors_count
        ) ORDER BY cs.points DESC), '[]'::jsonb)
        FROM public.battle_country_standings cs
        WHERE cs.tournament_id = bt.id
      ) AS country_standings
    FROM public.battle_tournaments bt
    ORDER BY bt.starts_at ASC
    LIMIT 20
  ) t_row;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', gw.id,
    'title', gw.title,
    'format', gw.format,
    'status', gw.status,
    'challengerGuildId', gw.challenger_guild_id,
    'challengerGuildName', gw.challenger_guild_name,
    'challengerGuildTag', gw.challenger_guild_tag,
    'defenderGuildId', gw.defender_guild_id,
    'defenderGuildName', gw.defender_guild_name,
    'defenderGuildTag', gw.defender_guild_tag,
    'territoryRegionId', gw.territory_region_id,
    'territoryRegionName', gw.territory_region_name,
    'challengerScore', gw.challenger_score,
    'defender_score', gw.defender_score,
    'winnerGuildName', gw.winner_guild_name,
    'startsAt', gw.starts_at,
    'endsAt', gw.ends_at
  ) ORDER BY gw.created_at DESC), '[]'::jsonb)
  INTO v_guild_wars
  FROM (
    SELECT * FROM public.battle_guild_wars
    WHERE status IN ('active', 'completed', 'pending')
    ORDER BY created_at DESC
    LIMIT 20
  ) gw;

  RETURN jsonb_build_object(
    'tournaments', v_tournaments,
    'guildWars', v_guild_wars
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_guest_public_battle_preview() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_guest_public_battle_preview() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.rpc_guest_public_guilds_preview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guilds jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', g.id,
    'name', g.name,
    'tag', g.tag,
    'description', g.description,
    'emblem', g.emblem,
    'level', g.level,
    'guildXp', g.guild_xp,
    'weeklyQuestName', g.weekly_quest_name,
    'isPublic', g.is_public,
    'minLevel', COALESCE(g.min_level, 1),
    'maxMembers', COALESCE(g.max_members, 30),
    'membersCount', COALESCE((SELECT COUNT(*)::int FROM public.guild_members gm WHERE gm.guild_id = g.id), 0)
  ) ORDER BY g.guild_xp DESC, g.level DESC), '[]'::jsonb)
  INTO v_guilds
  FROM public.guilds g
  WHERE COALESCE(g.is_public, true) = true
  LIMIT 30;

  RETURN jsonb_build_object('guilds', v_guilds);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_guest_public_guilds_preview() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_guest_public_guilds_preview() TO anon, authenticated;
