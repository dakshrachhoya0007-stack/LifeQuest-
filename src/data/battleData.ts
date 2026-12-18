import type {
  ArenaDivision,
  ArenaDivisionDef,
  ArenaExerciseTemplate,
  BattleCountryDef,
  BattleRewardItemDef,
  CompetitiveRankTier,
  CompetitiveRankTierDef,
  GuildWarFormat,
  GuildWarRuleConfig,
} from '../types/game';

export const RANKED_POINTS_PER_DIVISION = 100;
export const RANKED_SEASON_DURATION_DAYS = 30;

export const COMPETITIVE_RANK_TIERS: CompetitiveRankTierDef[] = [
  { tier: 'Bronze III', index: 0, majorGroup: 'Bronze', minPoints: 0, maxPoints: 99, accentHex: '#B45309', glowHex: '#D97706', protectionMatchesAfterPromo: 0, shortLabel: 'B-III' },
  { tier: 'Bronze II', index: 1, majorGroup: 'Bronze', minPoints: 100, maxPoints: 199, accentHex: '#C26D27', glowHex: '#EA580C', protectionMatchesAfterPromo: 1, shortLabel: 'B-II' },
  { tier: 'Bronze I', index: 2, majorGroup: 'Bronze', minPoints: 200, maxPoints: 299, accentHex: '#D97706', glowHex: '#F59E0B', protectionMatchesAfterPromo: 1, shortLabel: 'B-I' },
  { tier: 'Silver III', index: 3, majorGroup: 'Silver', minPoints: 300, maxPoints: 399, accentHex: '#94A3B8', glowHex: '#CBD5E1', protectionMatchesAfterPromo: 1, shortLabel: 'S-III' },
  { tier: 'Silver II', index: 4, majorGroup: 'Silver', minPoints: 400, maxPoints: 499, accentHex: '#CBD5E1', glowHex: '#E2E8F0', protectionMatchesAfterPromo: 1, shortLabel: 'S-II' },
  { tier: 'Silver I', index: 5, majorGroup: 'Silver', minPoints: 500, maxPoints: 599, accentHex: '#E2E8F0', glowHex: '#F8FAFC', protectionMatchesAfterPromo: 1, shortLabel: 'S-I' },
  { tier: 'Gold III', index: 6, majorGroup: 'Gold', minPoints: 600, maxPoints: 699, accentHex: '#D97706', glowHex: '#FBBF24', protectionMatchesAfterPromo: 1, shortLabel: 'G-III' },
  { tier: 'Gold II', index: 7, majorGroup: 'Gold', minPoints: 700, maxPoints: 799, accentHex: '#F59E0B', glowHex: '#FCD34D', protectionMatchesAfterPromo: 1, shortLabel: 'G-II' },
  { tier: 'Gold I', index: 8, majorGroup: 'Gold', minPoints: 800, maxPoints: 899, accentHex: '#FBBF24', glowHex: '#FDE68A', protectionMatchesAfterPromo: 2, shortLabel: 'G-I' },
  { tier: 'Platinum III', index: 9, majorGroup: 'Platinum', minPoints: 900, maxPoints: 999, accentHex: '#06B6D4', glowHex: '#22D3EE', protectionMatchesAfterPromo: 2, shortLabel: 'P-III' },
  { tier: 'Platinum II', index: 10, majorGroup: 'Platinum', minPoints: 1000, maxPoints: 1099, accentHex: '#22D3EE', glowHex: '#67E8F9', protectionMatchesAfterPromo: 2, shortLabel: 'P-II' },
  { tier: 'Platinum I', index: 11, majorGroup: 'Platinum', minPoints: 1100, maxPoints: 1199, accentHex: '#38BDF8', glowHex: '#7DD3FC', protectionMatchesAfterPromo: 2, shortLabel: 'P-I' },
  { tier: 'Diamond III', index: 12, majorGroup: 'Diamond', minPoints: 1200, maxPoints: 1299, accentHex: '#3B82F6', glowHex: '#60A5FA', protectionMatchesAfterPromo: 2, shortLabel: 'D-III' },
  { tier: 'Diamond II', index: 13, majorGroup: 'Diamond', minPoints: 1300, maxPoints: 1399, accentHex: '#6366F1', glowHex: '#818CF8', protectionMatchesAfterPromo: 2, shortLabel: 'D-II' },
  { tier: 'Diamond I', index: 14, majorGroup: 'Diamond', minPoints: 1400, maxPoints: 1499, accentHex: '#8B5CF6', glowHex: '#A78BFA', protectionMatchesAfterPromo: 2, shortLabel: 'D-I' },
  { tier: 'Heroic', index: 15, majorGroup: 'Heroic', minPoints: 1500, maxPoints: 1599, accentHex: '#EF4444', glowHex: '#F97316', protectionMatchesAfterPromo: 2, shortLabel: 'HER' },
  { tier: 'Master', index: 16, majorGroup: 'Master', minPoints: 1600, maxPoints: 1699, accentHex: '#A855F7', glowHex: '#EC4899', protectionMatchesAfterPromo: 2, shortLabel: 'MST' },
  { tier: 'Grandmaster', index: 17, majorGroup: 'Grandmaster', minPoints: 1700, maxPoints: null, accentHex: '#F59E0B', glowHex: '#EF4444', protectionMatchesAfterPromo: 3, shortLabel: 'GM' },
];

export function resolveCompetitiveRank(battlePoints: number): {
  def: CompetitiveRankTierDef;
  tier: CompetitiveRankTier;
  index: number;
  points: number;
  pointsInDivision: number;
  nextThreshold: number | null;
  pointsToNext: number;
  progressPercent: number;
} {
  const safe = Math.max(0, Math.round(Number(battlePoints) || 0));
  let matched = COMPETITIVE_RANK_TIERS[0];
  for (let i = COMPETITIVE_RANK_TIERS.length - 1; i >= 0; i--) {
    if (safe >= COMPETITIVE_RANK_TIERS[i].minPoints) {
      matched = COMPETITIVE_RANK_TIERS[i];
      break;
    }
  }
  const next = COMPETITIVE_RANK_TIERS[matched.index + 1] ?? null;
  const pointsInDivision = safe - matched.minPoints;
  const nextThreshold = next ? next.minPoints : null;
  const pointsToNext = next ? Math.max(0, next.minPoints - safe) : 0;
  const progressPercent = next
    ? Math.max(0, Math.min(100, Math.round((pointsInDivision / RANKED_POINTS_PER_DIVISION) * 100)))
    : 100;
  return {
    def: matched,
    tier: matched.tier,
    index: matched.index,
    points: safe,
    pointsInDivision,
    nextThreshold,
    pointsToNext,
    progressPercent,
  };
}

export function getCompetitiveRankIndex(tier?: string | null): number {
  const idx = COMPETITIVE_RANK_TIERS.findIndex(t => t.tier === tier);
  return idx >= 0 ? idx : 0;
}

export function getCompetitiveRankDef(tier?: string | null): CompetitiveRankTierDef {
  return COMPETITIVE_RANK_TIERS[getCompetitiveRankIndex(tier)];
}

export const RANKED_SEASON_REWARDS: Array<{
  minTier: CompetitiveRankTier;
  label: string;
  rewards: Array<{ id: string; kind: 'badge' | 'frame' | 'title' | 'victory_fx'; name: string }>;
}> = [
  {
    minTier: 'Bronze III',
    label: 'Bronze – Silver Competitors',
    rewards: [
      { id: 'ranked_badge_contender', kind: 'badge', name: 'Season Vanguard Crest' },
    ],
  },
  {
    minTier: 'Gold III',
    label: 'Gold – Platinum Tacticians',
    rewards: [
      { id: 'ranked_badge_gold', kind: 'badge', name: 'Aurelian Season Emblem' },
      { id: 'frame_electric_blue', kind: 'frame', name: 'Ranked Electric Frame' },
    ],
  },
  {
    minTier: 'Diamond III',
    label: 'Diamond Elite',
    rewards: [
      { id: 'ranked_badge_diamond', kind: 'badge', name: 'Diamond Sovereign Sigil' },
      { id: 'fx_victory_pulse_ranked', kind: 'victory_fx', name: 'Kinetic Pulse Victory FX' },
      { id: 'title_champion_spark', kind: 'title', name: 'Title: Season Duelist' },
    ],
  },
  {
    minTier: 'Heroic',
    label: 'Heroic – Grandmaster Legends',
    rewards: [
      { id: 'ranked_badge_grandmaster', kind: 'badge', name: 'Grandmaster Crimson Seal' },
      { id: 'frame_crimson_sovereign', kind: 'frame', name: 'Heroic Flame Frame' },
      { id: 'fx_match_apex_ranked', kind: 'victory_fx', name: 'Grandmaster Finisher FX' },
      { id: 'title_grandmaster_vanguard', kind: 'title', name: 'Title: Ranked Sovereign' },
    ],
  },
];

export const BATTLE_COUNTRIES: BattleCountryDef[] = [
  { code: 'IN', name: 'India', continent: 'Asia', accentHex: '#00E5FF' },
  { code: 'US', name: 'United States', continent: 'Americas', accentHex: '#00E5FF' },
  { code: 'GB', name: 'United Kingdom', continent: 'Europe', accentHex: '#A3FF12' },
  { code: 'CA', name: 'Canada', continent: 'Americas', accentHex: '#FF5263' },
  { code: 'DE', name: 'Germany', continent: 'Europe', accentHex: '#FFB547' },
  { code: 'FR', name: 'France', continent: 'Europe', accentHex: '#00E5FF' },
  { code: 'JP', name: 'Japan', continent: 'Asia', accentHex: '#FF3CAC' },
  { code: 'KR', name: 'South Korea', continent: 'Asia', accentHex: '#00E5FF' },
  { code: 'AU', name: 'Australia', continent: 'Oceania', accentHex: '#A3FF12' },
  { code: 'BR', name: 'Brazil', continent: 'Americas', accentHex: '#A3FF12' },
  { code: 'ES', name: 'Spain', continent: 'Europe', accentHex: '#FFB547' },
  { code: 'IT', name: 'Italy', continent: 'Europe', accentHex: '#A3FF12' },
  { code: 'NL', name: 'Netherlands', continent: 'Europe', accentHex: '#FFB547' },
  { code: 'SE', name: 'Sweden', continent: 'Europe', accentHex: '#00E5FF' },
  { code: 'SG', name: 'Singapore', continent: 'Asia', accentHex: '#FF5263' },
  { code: 'AE', name: 'United Arab Emirates', continent: 'Asia', accentHex: '#A3FF12' },
  { code: 'ZA', name: 'South Africa', continent: 'Africa', accentHex: '#FFB547' },
  { code: 'NG', name: 'Nigeria', continent: 'Africa', accentHex: '#A3FF12' },
  { code: 'EG', name: 'Egypt', continent: 'Africa', accentHex: '#FFB547' },
  { code: 'MX', name: 'Mexico', continent: 'Americas', accentHex: '#A3FF12' },
  { code: 'ID', name: 'Indonesia', continent: 'Asia', accentHex: '#FF5263' },
  { code: 'PH', name: 'Philippines', continent: 'Asia', accentHex: '#00E5FF' },
  { code: 'NZ', name: 'New Zealand', continent: 'Oceania', accentHex: '#00E5FF' },
  { code: 'PL', name: 'Poland', continent: 'Europe', accentHex: '#FF5263' },
];

export const BATTLE_COUNTRY_MAP = new Map<string, BattleCountryDef>(
  BATTLE_COUNTRIES.map(c => [c.code, c])
);

export function getCountryByCode(code?: string | null): BattleCountryDef | null {
  if (!code) return null;
  return BATTLE_COUNTRY_MAP.get(String(code).trim().toUpperCase()) ?? null;
}

export const ARENA_DIVISIONS: ArenaDivisionDef[] = [
  { division: 'Bronze', minRating: 0, maxRating: 999, accentHex: '#A3AFBF', protectionMatchesAfterPromo: 2 },
  { division: 'Silver', minRating: 1000, maxRating: 1199, accentHex: '#E2E8F0', protectionMatchesAfterPromo: 2 },
  { division: 'Gold', minRating: 1200, maxRating: 1499, accentHex: '#FFB547', protectionMatchesAfterPromo: 2 },
  { division: 'Platinum', minRating: 1500, maxRating: 1799, accentHex: '#00E5FF', protectionMatchesAfterPromo: 2 },
  { division: 'Diamond', minRating: 1800, maxRating: 2099, accentHex: '#38BDF8', protectionMatchesAfterPromo: 2 },
  { division: 'Master', minRating: 2100, maxRating: 2399, accentHex: '#FF3CAC', protectionMatchesAfterPromo: 2 },
  { division: 'Challenger', minRating: 2400, maxRating: null, accentHex: '#A3FF12', protectionMatchesAfterPromo: 3 },
];

export function resolveArenaDivision(rating: number): ArenaDivision {
  const safe = Math.max(0, Math.round(rating));
  for (let i = ARENA_DIVISIONS.length - 1; i >= 0; i--) {
    if (safe >= ARENA_DIVISIONS[i].minRating) {
      return ARENA_DIVISIONS[i].division;
    }
  }
  return 'Bronze';
}

export function getDivisionAccent(division: ArenaDivision): string {
  return ARENA_DIVISIONS.find(d => d.division === division)?.accentHex ?? '#00E5FF';
}

export const ARENA_MAX_MATCH_DURATION_SECONDS = 300; // strict 5-minute ceiling

export const ARENA_EXERCISE_TEMPLATES: ArenaExerciseTemplate[] = [
  {
    id: 'squat',
    name: 'Bodyweight Squats',
    targetReps: 25,
    pointsPerRep: 4,
    maxDurationSeconds: 180,
    description: 'Full crease depth squats verified frame-by-frame by live pose landmarks.',
  },
  {
    id: 'pushup',
    name: 'Standard Push-ups',
    targetReps: 20,
    pointsPerRep: 5,
    maxDurationSeconds: 180,
    description: 'Braced plank alignment, clean chest descent, and full elbow lockout.',
  },
  {
    id: 'jumping_jack',
    name: 'Velocity Jumping Jacks',
    targetReps: 40,
    pointsPerRep: 3,
    maxDurationSeconds: 180,
    description: 'Full overhead arm sweep and wide stance cadence tracked live.',
  },
  {
    id: 'lunge',
    name: 'Alternating Lunges',
    targetReps: 24,
    pointsPerRep: 4,
    maxDurationSeconds: 240,
    description: 'Controlled 90-degree split-stance knee bend with upright torso.',
  },
];

export const GUILD_WAR_FORMAT_PRESETS: Record<
  GuildWarFormat,
  {
    label: string;
    tagline: string;
    defaultRules: GuildWarRuleConfig;
  }
> = {
  open: {
    label: 'Open Guild War',
    tagline: 'Public bracket where any active guild can accept the clash.',
    defaultRules: {
      durationHours: 24,
      minEligibleMembers: 1,
      scoringMode: 'total_verified_points',
      victoryCondition: 'highest_points',
      targetPoints: null,
      rewardBattleCoins: 180,
      minPlayerLevel: 1,
    },
  },
  rival: {
    label: 'Guild Clash',
    tagline: 'Head-to-head challenge sent to a specific opposing guild.',
    defaultRules: {
      durationHours: 48,
      minEligibleMembers: 1,
      scoringMode: 'weighted_workouts',
      victoryCondition: 'highest_points',
      targetPoints: null,
      rewardBattleCoins: 260,
      minPlayerLevel: 1,
    },
  },
  territory: {
    label: 'Territory War',
    tagline: 'Contest a sector on the Cybernetic Sector Grid for guild dominance.',
    defaultRules: {
      durationHours: 72,
      minEligibleMembers: 2,
      scoringMode: 'territory_control',
      victoryCondition: 'most_territories',
      targetPoints: 500,
      rewardBattleCoins: 350,
      minPlayerLevel: 2,
    },
  },
  championship: {
    label: 'Seasonal Championship',
    tagline: 'High-stakes seasonal bracket across top-performing guilds.',
    defaultRules: {
      durationHours: 120,
      minEligibleMembers: 3,
      scoringMode: 'total_verified_points',
      victoryCondition: 'highest_points',
      targetPoints: null,
      rewardBattleCoins: 600,
      minPlayerLevel: 3,
    },
  },
};

export const BATTLE_REWARDS_CATALOG: BattleRewardItemDef[] = [
  {
    id: 'reward_cosmetic_neon_aura',
    category: 'character_cosmetic',
    name: 'Cyan Circuit Combat Suit',
    description: 'Futuristic carbon-mesh competition outfit strictly for visual prestige.',
    rarity: 'Rare',
    costBattleCoins: 120,
    unlockRequirementLabel: 'Earn 1 verified Arena victory',
    minArenaWins: 1,
    linkedCosmeticId: 'outfit_astral_warden',
    accentHex: '#00E5FF',
    statAdvantage: false,
  },
  {
    id: 'reward_victory_pulse_flare',
    category: 'victory_animation',
    name: 'Shockwave Victory Pulse',
    description: 'Post-match neon shockwave emote displayed on Arena podium screens.',
    rarity: 'Epic',
    costBattleCoins: 180,
    unlockRequirementLabel: 'Earn 3 verified Arena victories',
    minArenaWins: 3,
    accentHex: '#A3FF12',
    statAdvantage: false,
  },
  {
    id: 'reward_title_arena_vanguard',
    category: 'exclusive_title',
    name: 'Title: Neon Vanguard',
    description: 'Competitive nameplate badge rendered across Arena ladders and public profiles.',
    rarity: 'Epic',
    costBattleCoins: 150,
    unlockRequirementLabel: 'Reach Silver division or higher',
    minArenaDivision: 'Silver',
    linkedTitleId: 'title_champion_spark',
    accentHex: '#00E5FF',
    statAdvantage: false,
  },
  {
    id: 'reward_guild_banner_apex',
    category: 'guild_banner',
    name: 'Apex Carbon Guild Banner',
    description: 'Animated obsidian-and-lime guild war banner crest.',
    rarity: 'Epic',
    costBattleCoins: 220,
    unlockRequirementLabel: 'Contribute 100+ verified Guild War points',
    minGuildWarPoints: 100,
    linkedCosmeticId: 'banner_citadel_ember',
    accentHex: '#A3FF12',
    statAdvantage: false,
  },
  {
    id: 'reward_country_badge_champion',
    category: 'country_badge',
    name: 'National Vanguard Crest',
    description: 'Display your national tournament emblem on your competitive card.',
    rarity: 'Rare',
    costBattleCoins: 100,
    unlockRequirementLabel: 'Contribute 50+ verified Country Tournament points',
    minTournamentPoints: 50,
    accentHex: '#FFB547',
    statAdvantage: false,
  },
  {
    id: 'reward_arena_skin_cybergrid',
    category: 'arena_skin',
    name: 'Hypergrid Arena HUD Skin',
    description: 'Customizes your live Arena match HUD perimeter with neon magenta telemetry lines.',
    rarity: 'Legendary',
    costBattleCoins: 320,
    unlockRequirementLabel: 'Reach Gold division + 5 Arena wins',
    minArenaDivision: 'Gold',
    minArenaWins: 5,
    accentHex: '#FF3CAC',
    statAdvantage: false,
  },
  {
    id: 'reward_trophy_season_titan',
    category: 'seasonal_trophy',
    name: 'Season 1 Kinetic Monolith Trophy',
    description: 'Permanent Trophy Showcase sculpture proving Season 1 competitive mastery.',
    rarity: 'Mythic',
    costBattleCoins: 500,
    unlockRequirementLabel: 'Reach Platinum division & 10 Arena wins',
    minArenaDivision: 'Platinum',
    minArenaWins: 10,
    accentHex: '#FFB547',
    statAdvantage: false,
  },
];
