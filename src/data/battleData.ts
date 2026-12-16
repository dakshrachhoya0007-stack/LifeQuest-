import type {
  ArenaDivision,
  ArenaDivisionDef,
  ArenaExerciseTemplate,
  BattleCountryDef,
  BattleRewardItemDef,
  GuildWarFormat,
  GuildWarRuleConfig,
} from '../types/game';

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
