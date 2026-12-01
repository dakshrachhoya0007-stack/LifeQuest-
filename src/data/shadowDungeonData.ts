import type {
  DungeonBossTierSummary,
  DungeonDifficultyTier,
  ShadowArmorDef,
  ShadowEnemyArchetype,
  ShadowWeaponDef,
} from '../types/game.ts';

export interface DungeonDifficultyConfig {
  tier: DungeonDifficultyTier;
  label: string;
  tagline: string;
  accentHex: string;
  enemyHpMult: number;
  enemyAtkMult: number;
  enemyDefMult: number;
  enemySpeedMult: number;
  aiReactionSpeedMult: number;
  windupTimeMult: number;
  recoveryTimeMult: number;
  aggression: number;
  comboChance: number;
  dodgeChanceMult: number;
  blockChanceMult: number;
  counterPunishChance: number;
  hazardsEnabled: boolean;
  hazardCooldownSec: number;
  ambushEnabled: boolean;
  bossMaxPhases: 2 | 3;
  playerHealBetweenRoomsPct: number;
  playerStaminaCostMult: number;
  rewardMult: number;
}

export const DUNGEON_DIFFICULTY_CONFIGS: Record<DungeonDifficultyTier, DungeonDifficultyConfig> = {
  normal: {
    tier: 'normal',
    label: 'NORMAL',
    tagline: 'Tactical action combat with 3-phase bosses, telegraphed openings, and real punishment for mashing.',
    accentHex: '#38D9F5',
    enemyHpMult: 1.0,
    enemyAtkMult: 1.0,
    enemyDefMult: 1.06,
    enemySpeedMult: 1.0,
    aiReactionSpeedMult: 1.0,
    windupTimeMult: 1.1,
    recoveryTimeMult: 1.1,
    aggression: 0.6,
    comboChance: 0.4,
    dodgeChanceMult: 1.0,
    blockChanceMult: 1.02,
    counterPunishChance: 0.48,
    hazardsEnabled: false,
    hazardCooldownSec: 6.5,
    ambushEnabled: false,
    bossMaxPhases: 3,
    playerHealBetweenRoomsPct: 0.35,
    playerStaminaCostMult: 1.0,
    rewardMult: 1.0,
  },
  hard: {
    tier: 'hard',
    label: 'HARD',
    tagline: 'Aggressive enemy squads, faster counters, arena hazards, and reinforced ambushes.',
    accentHex: '#F59E0B',
    enemyHpMult: 1.2,
    enemyAtkMult: 1.12,
    enemyDefMult: 1.15,
    enemySpeedMult: 1.1,
    aiReactionSpeedMult: 1.16,
    windupTimeMult: 0.95,
    recoveryTimeMult: 0.94,
    aggression: 0.76,
    comboChance: 0.56,
    dodgeChanceMult: 1.2,
    blockChanceMult: 1.2,
    counterPunishChance: 0.65,
    hazardsEnabled: true,
    hazardCooldownSec: 5.8,
    ambushEnabled: true,
    bossMaxPhases: 3,
    playerHealBetweenRoomsPct: 0.28,
    playerStaminaCostMult: 1.05,
    rewardMult: 1.3,
  },
  nightmare: {
    tier: 'nightmare',
    label: 'NIGHTMARE',
    tagline: 'Relentless multi-hit combos, flanked ambushes, and lethal 3-phase boss surges.',
    accentHex: '#A855F7',
    enemyHpMult: 1.88,
    enemyAtkMult: 1.72,
    enemyDefMult: 1.6,
    enemySpeedMult: 1.22,
    aiReactionSpeedMult: 1.5,
    windupTimeMult: 0.8,
    recoveryTimeMult: 0.78,
    aggression: 0.88,
    comboChance: 0.78,
    dodgeChanceMult: 1.48,
    blockChanceMult: 1.45,
    counterPunishChance: 0.82,
    hazardsEnabled: true,
    hazardCooldownSec: 4.1,
    ambushEnabled: true,
    bossMaxPhases: 3,
    playerHealBetweenRoomsPct: 0.08,
    playerStaminaCostMult: 1.14,
    rewardMult: 1.65,
  },
  hell: {
    tier: 'hell',
    label: 'HELL',
    tagline: 'Apex mastery trial: relentless counters, dense hazards, and punishing boss cataclysms.',
    accentHex: '#F43F5E',
    enemyHpMult: 2.38,
    enemyAtkMult: 2.15,
    enemyDefMult: 1.9,
    enemySpeedMult: 1.32,
    aiReactionSpeedMult: 1.8,
    windupTimeMult: 0.72,
    recoveryTimeMult: 0.7,
    aggression: 0.95,
    comboChance: 0.9,
    dodgeChanceMult: 1.7,
    blockChanceMult: 1.68,
    counterPunishChance: 0.92,
    hazardsEnabled: true,
    hazardCooldownSec: 3.3,
    ambushEnabled: true,
    bossMaxPhases: 3,
    playerHealBetweenRoomsPct: 0.0,
    playerStaminaCostMult: 1.22,
    rewardMult: 2.15,
  },
};

export const normalizeDungeonDifficulty = (value?: unknown): DungeonDifficultyTier => {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : 'normal';
  if (raw === 'hard' || raw === 'nightmare' || raw === 'hell') return raw;
  return 'normal';
};

export const getDungeonDifficultyConfig = (
  tier?: DungeonDifficultyTier | string | null
): DungeonDifficultyConfig => DUNGEON_DIFFICULTY_CONFIGS[normalizeDungeonDifficulty(tier)];

export interface DungeonBossTierTemplate {
  tierIndex: number;
  bossId: string;
  bossName: string;
  bossTitle: string;
  realmName: string;
  artworkKey: 'void_stalker' | 'mountain_titan' | 'abyssal_hydra' | 'dune_sovereign' | 'void_sovereign';
  difficulty: 'Novice' | 'Challenging' | 'Heroic' | 'Nightmare' | 'Mythic';
  element: 'Shadow' | 'Earth' | 'Water' | 'Sand' | 'Void';
  baseHp: number;
  hpPerLevel: number;
  baseAtk: number;
  atkPerLevel: number;
  baseDef: number;
  defPerLevel: number;
  signatureName: string;
  signatureTelegraph: string;
  lore: string;
  accentHex: string;
  glowHex: string;
}

export const DUNGEON_BOSS_TIERS: DungeonBossTierTemplate[] = [
  {
    tierIndex: 0,
    bossId: 'dungeon-boss-1',
    bossName: 'Void Beast Mal’Drak',
    bossTitle: 'Scourge of the Ancient Roots',
    realmName: 'Forest of Discipline',
    artworkKey: 'void_stalker',
    difficulty: 'Novice',
    element: 'Shadow',
    baseHp: 640,
    hpPerLevel: 60,
    baseAtk: 21,
    atkPerLevel: 3,
    baseDef: 9,
    defPerLevel: 1,
    signatureName: 'Shadow Web Pounce',
    signatureTelegraph: 'Mal’Drak coils venomous shadow threads — Dodge or Block before the pounce!',
    lore: 'Rules Dungeon Levels 1–10. Born from neglected intentions beneath the Elder Grove.',
    accentHex: '#A855F7',
    glowHex: '#E879F9',
  },
  {
    tierIndex: 1,
    bossId: 'dungeon-boss-2',
    bossName: 'Titan Ignar-Golgoth',
    bossTitle: 'Colossus of the Shattered Crag',
    realmName: 'Mountain of Strength',
    artworkKey: 'mountain_titan',
    difficulty: 'Challenging',
    element: 'Earth',
    baseHp: 1050,
    hpPerLevel: 82,
    baseAtk: 34,
    atkPerLevel: 4,
    baseDef: 15,
    defPerLevel: 2,
    signatureName: 'Earthshatter Slam',
    signatureTelegraph: 'Ignar hoists molten basalt fists — Leap or Dodge the shockwave!',
    lore: 'Rules Dungeon Levels 11–20. An obsidian sentinel forged inside magma vents.',
    accentHex: '#F97316',
    glowHex: '#FBBF24',
  },
  {
    tierIndex: 2,
    bossId: 'dungeon-boss-3',
    bossName: 'Abyssal Hydra Thalassos',
    bossTitle: 'Blight of the Crystal Tide',
    realmName: 'Ocean of Balance',
    artworkKey: 'abyssal_hydra',
    difficulty: 'Heroic',
    element: 'Water',
    baseHp: 1760,
    hpPerLevel: 108,
    baseAtk: 56,
    atkPerLevel: 5,
    baseDef: 24,
    defPerLevel: 2,
    signatureName: 'Tsunami Triple Snap',
    signatureTelegraph: 'Tidal whirlpools surge around Thalassos — Evade or Raise Guard!',
    lore: 'Rules Dungeon Levels 21–30. Guards the Sunken Sanctum with relentless surges.',
    accentHex: '#06B6D4',
    glowHex: '#38D9F5',
  },
  {
    tierIndex: 3,
    bossId: 'dungeon-boss-4',
    bossName: 'Dune Sovereign Skar’Koth',
    bossTitle: 'Lord of Shifting Sands',
    realmName: 'Desert of Resilience',
    artworkKey: 'dune_sovereign',
    difficulty: 'Nightmare',
    element: 'Sand',
    baseHp: 2600,
    hpPerLevel: 135,
    baseAtk: 80,
    atkPerLevel: 6,
    baseDef: 36,
    defPerLevel: 3,
    signatureName: 'Sandstorm Ambush',
    signatureTelegraph: 'Skar’Koth conjures razor sand gusts — Dash through or Guard!',
    lore: 'Rules Dungeon Levels 31–40. An armored desert leviathan testing pure grit.',
    accentHex: '#F59E0B',
    glowHex: '#FDE047',
  },
  {
    tierIndex: 4,
    bossId: 'dungeon-boss-5',
    bossName: 'Void Sovereign Malakor',
    bossTitle: 'Heart of the Eclipse Rift',
    realmName: 'Citadel of Champions',
    artworkKey: 'void_sovereign',
    difficulty: 'Mythic',
    element: 'Void',
    baseHp: 3950,
    hpPerLevel: 170,
    baseAtk: 108,
    atkPerLevel: 8,
    baseDef: 48,
    defPerLevel: 3,
    signatureName: 'Eclipse Nova Cataclysm',
    signatureTelegraph: 'A dark cosmic singularity gathers above Malakor — Dodge the detonation!',
    lore: 'Rules Dungeon Levels 41–50. Supreme warden of the mid-citadel rift.',
    accentHex: '#8B5CF6',
    glowHex: '#F43F5E',
  },
  {
    tierIndex: 5,
    bossId: 'dungeon-boss-6',
    bossName: 'Umbral Stalker Nyx’Vael',
    bossTitle: 'Blade of the Endless Dusk',
    realmName: 'Obsidian Canopy',
    artworkKey: 'void_stalker',
    difficulty: 'Mythic',
    element: 'Shadow',
    baseHp: 5600,
    hpPerLevel: 210,
    baseAtk: 145,
    atkPerLevel: 10,
    baseDef: 64,
    defPerLevel: 4,
    signatureName: 'Phantom Lunge Flurry',
    signatureTelegraph: 'Nyx’Vael dissolves into twilight mist — Time your Dodge!',
    lore: 'Rules Dungeon Levels 51–60. A shadow duelist who punishes reckless swings.',
    accentHex: '#C084FC',
    glowHex: '#F43F5E',
  },
  {
    tierIndex: 6,
    bossId: 'dungeon-boss-7',
    bossName: 'Magma Warden Vaelgor',
    bossTitle: 'Anvil of the Deep Core',
    realmName: 'Caldera of Iron',
    artworkKey: 'mountain_titan',
    difficulty: 'Mythic',
    element: 'Earth',
    baseHp: 7750,
    hpPerLevel: 250,
    baseAtk: 190,
    atkPerLevel: 12,
    baseDef: 82,
    defPerLevel: 4,
    signatureName: 'Volcanic Meteor Crush',
    signatureTelegraph: 'Molten runes erupt across Vaelgor’s gauntlets — Evade the crush!',
    lore: 'Rules Dungeon Levels 61–70. Forged in the tectonic crucible beneath Aetheria.',
    accentHex: '#EF4444',
    glowHex: '#FB923C',
  },
  {
    tierIndex: 7,
    bossId: 'dungeon-boss-8',
    bossName: 'Maelstrom Leviathan Koryx',
    bossTitle: 'Tempest of the Trench',
    realmName: 'Abyssal Trench',
    artworkKey: 'abyssal_hydra',
    difficulty: 'Mythic',
    element: 'Water',
    baseHp: 10200,
    hpPerLevel: 295,
    baseAtk: 240,
    atkPerLevel: 14,
    baseDef: 102,
    defPerLevel: 5,
    signatureName: 'Riptide Vortex Fang',
    signatureTelegraph: 'A crushing whirlpool charges around Koryx — Step back or Dodge!',
    lore: 'Rules Dungeon Levels 71–80. Unrelenting sea sovereign of the sunken abyss.',
    accentHex: '#38BDF8',
    glowHex: '#A855F7',
  },
  {
    tierIndex: 8,
    bossId: 'dungeon-boss-9',
    bossName: 'Chrono-Scarab Aethel-Ra',
    bossTitle: 'Keeper of Obsidian Hourglasses',
    realmName: 'Sunken Sun Spire',
    artworkKey: 'dune_sovereign',
    difficulty: 'Mythic',
    element: 'Sand',
    baseHp: 13200,
    hpPerLevel: 345,
    baseAtk: 295,
    atkPerLevel: 16,
    baseDef: 124,
    defPerLevel: 5,
    signatureName: 'Sands of Entropy',
    signatureTelegraph: 'Golden temporal shards swirl around Aethel-Ra — Guard or Dodge!',
    lore: 'Rules Dungeon Levels 81–90. Guards the high spire where discipline meets eternity.',
    accentHex: '#FBBF24',
    glowHex: '#F43F5E',
  },
  {
    tierIndex: 9,
    bossId: 'dungeon-boss-10',
    bossName: 'Astral Overlord Vesperon',
    bossTitle: 'Apex Sovereign of Level 100',
    realmName: 'Throne of the Eclipse Zenith',
    artworkKey: 'void_sovereign',
    difficulty: 'Mythic',
    element: 'Void',
    baseHp: 16800,
    hpPerLevel: 440,
    baseAtk: 360,
    atkPerLevel: 20,
    baseDef: 150,
    defPerLevel: 6,
    signatureName: 'Singularity Judgment',
    signatureTelegraph: 'Vesperon ignites cosmic thunder across the Throne — Dodge through the rift!',
    lore: 'Rules Dungeon Levels 91–100. The ultimate 2D Shadow-Realm Trial.',
    accentHex: '#E879F9',
    glowHex: '#FBBF24',
  },
];

export const SHADOW_WEAPONS: ShadowWeaponDef[] = [
  {
    id: 'shadow_gauntlets',
    name: 'Obsidian Knuckles',
    style: 'gauntlets',
    rarity: 'Common',
    description: 'Weighted shadow-iron wraps built for crisp 3-hit martial chains and rapid stamina flow.',
    specialName: 'Shockwave Palm',
    specialDesc: 'Drives a concussive kinetic blast forward that breaks enemy guard.',
    unlockMinLevel: 1,
    unlockRequirementText: 'Starter Shadow Gear',
    damageMult: 1.0,
    speedMult: 1.08,
    reachPx: 68,
    critBonus: 4,
    comboMax: 3,
    specialMultiplier: 2.15,
    accentHex: '#38D9F5',
  },
  {
    id: 'dusk_katana',
    name: 'Duskfang Odachi',
    style: 'sword',
    rarity: 'Rare',
    description: 'Curved midnight steel with sweeping slash arcs, balanced reach, and crisp parry timing.',
    specialName: 'Crescent Draw',
    specialDesc: 'Dashes through foes in a violet slash arc with high critical precision.',
    unlockMinLevel: 2,
    unlockRequirementText: 'Clear Dungeon Lv.1 (or Reach Floor 2)',
    damageMult: 1.14,
    speedMult: 1.04,
    reachPx: 92,
    critBonus: 9,
    comboMax: 3,
    specialMultiplier: 2.35,
    accentHex: '#A855F7',
  },
  {
    id: 'twin_nightblades',
    name: 'Twin Eclipse Daggers',
    style: 'dual_blades',
    rarity: 'Epic',
    description: 'Dual curved shadow-fangs enabling blistering 4-hit combos and lethal critical bursts.',
    specialName: 'Phantom Flurry',
    specialDesc: 'Unleashes rapid multi-slash crimson-violet incisions across close quarters.',
    unlockMinLevel: 4,
    unlockRequirementText: 'Clear Dungeon Lv.3',
    damageMult: 1.12,
    speedMult: 1.24,
    reachPx: 76,
    critBonus: 16,
    comboMax: 4,
    specialMultiplier: 2.45,
    accentHex: '#F43F5E',
  },
  {
    id: 'citadel_greatsword',
    name: 'Oathbreaker Greatsword',
    style: 'greatsword',
    rarity: 'Legendary',
    description: 'Massive obsidian broadblade that cleaves wide arcs and shatters Guardian shields effortlessly.',
    specialName: 'Tectonic Skyfall',
    specialDesc: 'Overhead golden-amber cleave causing massive stagger and guard crush.',
    unlockMinLevel: 8,
    unlockRequirementText: 'Clear Dungeon Lv.7',
    damageMult: 1.38,
    speedMult: 0.86,
    reachPx: 114,
    critBonus: 8,
    comboMax: 3,
    specialMultiplier: 2.75,
    accentHex: '#F59E0B',
  },
  {
    id: 'aether_spear',
    name: 'Runic Void Halberd',
    style: 'spear',
    rarity: 'Mythic',
    description: 'Elongated shadow polearm commanding unmatched horizontal spacing and piercing lunges.',
    specialName: 'Astral Lance',
    specialDesc: 'Pierces an entire corridor of shadow enemies in one cyan-violet surge.',
    unlockMinLevel: 12,
    unlockRequirementText: 'Clear Dungeon Lv.11',
    damageMult: 1.32,
    speedMult: 1.0,
    reachPx: 128,
    critBonus: 12,
    comboMax: 3,
    specialMultiplier: 2.65,
    accentHex: '#00D9FF',
  },
  {
    id: 'arcane_staff',
    name: 'Sovereign Conduit Staff',
    style: 'staff',
    rarity: 'Eternal',
    description: 'Channels aether shockwaves on heavy blows and unleashes wide arcane novas.',
    specialName: 'Eclipse Nova',
    specialDesc: 'Detonates an expanding cosmic shockwave around your fighter.',
    unlockMinLevel: 18,
    unlockRequirementText: 'Clear Dungeon Lv.17',
    damageMult: 1.44,
    speedMult: 1.06,
    reachPx: 118,
    critBonus: 15,
    comboMax: 4,
    specialMultiplier: 2.95,
    accentHex: '#E879F9',
  },
];

export const SHADOW_ARMORS: ShadowArmorDef[] = [
  {
    id: 'initiate_shroud',
    name: 'Initiate Shadow Wrap',
    style: 'light_shroud',
    rarity: 'Common',
    description: 'Light woven mantle keeping footwork agile and dodge recovery crisp.',
    unlockMinLevel: 1,
    unlockRequirementText: 'Starter Shadow Mantle',
    defenseBonusPct: 4,
    staminaRegenBonusPct: 8,
    dodgeDistanceMult: 1.05,
    poiseBonus: 0,
    accentHex: '#38D9F5',
  },
  {
    id: 'vanguard_plate',
    name: 'Citadel Shadow Plate',
    style: 'citadel_plate',
    rarity: 'Rare',
    description: 'Spiked obsidian pauldrons and horned helm silhouette reducing heavy impact stagger.',
    unlockMinLevel: 3,
    unlockRequirementText: 'Clear Dungeon Lv.2',
    defenseBonusPct: 12,
    staminaRegenBonusPct: 6,
    dodgeDistanceMult: 1.0,
    poiseBonus: 25,
    accentHex: '#60A5FA',
  },
  {
    id: 'nightstalker_cloak',
    name: 'Umbral Gale Cloak',
    style: 'umbral_cloak',
    rarity: 'Epic',
    description: 'Tattered twilight shroud accelerating stamina regeneration and ghost-step dashes.',
    unlockMinLevel: 7,
    unlockRequirementText: 'Clear Dungeon Lv.6',
    defenseBonusPct: 10,
    staminaRegenBonusPct: 22,
    dodgeDistanceMult: 1.18,
    poiseBonus: 15,
    accentHex: '#A855F7',
  },
  {
    id: 'eclipse_sovereign',
    name: 'Sovereign Eclipse Mail',
    style: 'sovereign_mail',
    rarity: 'Legendary',
    description: 'Crowned dark-gold armor glowing with arcane runes for supreme dungeon resilience.',
    unlockMinLevel: 15,
    unlockRequirementText: 'Clear Dungeon Lv.14',
    defenseBonusPct: 20,
    staminaRegenBonusPct: 18,
    dodgeDistanceMult: 1.12,
    poiseBonus: 40,
    accentHex: '#FBBF24',
  },
];

export const ENEMY_ARCHETYPE_META: Record<
  ShadowEnemyArchetype,
  {
    label: string;
    roleTag: string;
    rimHex: string;
    eyeHex: string;
    weaponStyle: ShadowWeaponDef['style'];
    speedBase: number;
    scale: number;
    canBlock: boolean;
    canDodge: boolean;
    ranged: boolean;
  }
> = {
  basic_warrior: {
    label: 'Shadow Vanguard',
    roleTag: 'Melee Striker',
    rimHex: '#F43F5E',
    eyeHex: '#FB7185',
    weaponStyle: 'sword',
    speedBase: 195,
    scale: 1.0,
    canBlock: false,
    canDodge: false,
    ranged: false,
  },
  fast_assassin: {
    label: 'Umbral Assassin',
    roleTag: 'Agile Flanker',
    rimHex: '#C084FC',
    eyeHex: '#E879F9',
    weaponStyle: 'dual_blades',
    speedBase: 285,
    scale: 0.94,
    canBlock: false,
    canDodge: true,
    ranged: false,
  },
  heavy_brute: {
    label: 'Obsidian Brute',
    roleTag: 'Heavy Crusher',
    rimHex: '#F97316',
    eyeHex: '#FBBF24',
    weaponStyle: 'greatsword',
    speedBase: 145,
    scale: 1.24,
    canBlock: false,
    canDodge: false,
    ranged: false,
  },
  defensive_guardian: {
    label: 'Bastion Warden',
    roleTag: 'Shield Guard',
    rimHex: '#38BDF8',
    eyeHex: '#7DD3FC',
    weaponStyle: 'spear',
    speedBase: 165,
    scale: 1.08,
    canBlock: true,
    canDodge: false,
    ranged: false,
  },
  ranged_shadow: {
    label: 'Rift Channeler',
    roleTag: 'Ranged Caster',
    rimHex: '#A855F7',
    eyeHex: '#38D9F5',
    weaponStyle: 'staff',
    speedBase: 175,
    scale: 0.98,
    canBlock: false,
    canDodge: true,
    ranged: true,
  },
  elite_shadow: {
    label: 'Eclipse Enforcer',
    roleTag: 'Elite Duelist',
    rimHex: '#FBBF24',
    eyeHex: '#F43F5E',
    weaponStyle: 'sword',
    speedBase: 240,
    scale: 1.1,
    canBlock: true,
    canDodge: true,
    ranged: false,
  },
  dungeon_boss: {
    label: 'Floor Sovereign',
    roleTag: 'Boss',
    rimHex: '#F43F5E',
    eyeHex: '#FBBF24',
    weaponStyle: 'greatsword',
    speedBase: 215,
    scale: 1.32,
    canBlock: true,
    canDodge: true,
    ranged: true,
  },
};

export const getShadowWeaponById = (id?: string | null): ShadowWeaponDef =>
  SHADOW_WEAPONS.find(w => w.id === id) || SHADOW_WEAPONS[0];

export const getShadowArmorById = (id?: string | null): ShadowArmorDef =>
  SHADOW_ARMORS.find(a => a.id === id) || SHADOW_ARMORS[0];

export const isWeaponUnlockedForProgress = (weaponId: string, highestClearedLevel: number): boolean => {
  const w = getShadowWeaponById(weaponId);
  return highestClearedLevel + 1 >= w.unlockMinLevel;
};

export const isArmorUnlockedForProgress = (armorId: string, highestClearedLevel: number): boolean => {
  const a = getShadowArmorById(armorId);
  return highestClearedLevel + 1 >= a.unlockMinLevel;
};

export const DUNGEON_BOSS_BASE_HP = 100;
export const DUNGEON_BOSS_HP_MULTIPLIER = 8.36;
export const MAX_DAILY_DUNGEON_COMPLETIONS = 2;

/**
 * Deterministic progressive Strength requirement per floor.
 * Floor 1 requires 0 STR (new hero baseline), scaling strictly upward every floor.
 */
export const getRequiredStrengthForFloor = (level: number): number => {
  const safeLevel = Math.max(1, Math.min(100, Math.floor(level || 1)));
  if (safeLevel === 1) return 0;
  return Math.round((safeLevel - 1) * 5 + Math.floor((safeLevel - 1) / 5) * 4);
};

/**
 * Deterministic exponential boss HP formula:
 * Floor 1 = 100 HP, Floor N = Floor (N-1) * 8.36 (scaled cleanly by difficulty tier).
 * Calculated purely from stable constants so reloading never double-multiplies HP.
 */
export const computeDungeonBossMaxHp = (
  level: number,
  difficulty?: DungeonDifficultyTier | string | null
): number => {
  const safeLevel = Math.max(1, Math.min(100, Math.floor(level || 1)));
  const diffCfg = getDungeonDifficultyConfig(difficulty);
  const raw = DUNGEON_BOSS_BASE_HP * Math.pow(DUNGEON_BOSS_HP_MULTIPLIER, safeLevel - 1) * diffCfg.enemyHpMult;
  if (!Number.isFinite(raw)) return Number.MAX_VALUE;
  if (raw < 1e12) {
    return Math.round(raw * 100) / 100;
  }
  return raw;
};

export const getBossSpecForDungeonLevel = (
  level: number,
  difficulty?: DungeonDifficultyTier | string | null
) => {
  const safeLevel = Math.max(1, Math.min(100, Math.floor(level)));
  const difficultyTier = normalizeDungeonDifficulty(difficulty);
  const diffCfg = getDungeonDifficultyConfig(difficultyTier);
  const rawTierIndex = Math.min(DUNGEON_BOSS_TIERS.length - 1, Math.floor((safeLevel - 1) / 10));
  const template = DUNGEON_BOSS_TIERS[rawTierIndex];
  const levelInTier = ((safeLevel - 1) % 10) + 1;
  const tierStart = rawTierIndex * 10 + 1;
  const tierEnd = tierStart + 9;

  const baseAtkRaw = template.baseAtk + (levelInTier - 1) * template.atkPerLevel;
  const baseDefRaw = template.baseDef + (levelInTier - 1) * template.defPerLevel;

  const bossMaxHp = computeDungeonBossMaxHp(safeLevel, difficultyTier);
  const bossAtk = Math.round(baseAtkRaw * diffCfg.enemyAtkMult);
  const bossDef = Math.round(baseDefRaw * diffCfg.enemyDefMult);
  const requiredStrength = getRequiredStrengthForFloor(safeLevel);

  // Keep dungeon rewards intentionally very low compared to fitness training
  const lowRewardMult = Math.min(1.4, Math.max(1.0, 1 + (diffCfg.rewardMult - 1) * 0.35));
  const rewardXp = Math.min(70, Math.round((10 + (safeLevel - 1) * 0.35) * lowRewardMult));
  const rewardGold = Math.min(50, Math.round((6 + (safeLevel - 1) * 0.25) * lowRewardMult));

  return {
    level: safeLevel,
    tierNumber: rawTierIndex + 1,
    levelInTier,
    tierStart,
    tierEnd,
    tierRangeLabel: `Lv.${tierStart}–${tierEnd}`,
    levelsRemainingInTier: 10 - levelInTier,
    template,
    difficultyTier,
    difficultyLabel: diffCfg.label,
    rewardMult: diffCfg.rewardMult,
    bossMaxHp,
    bossAtk,
    bossDef,
    requiredStrength,
    rewardXp,
    rewardGold,
  };
};

export const getBossTierSummaries = (): DungeonBossTierSummary[] =>
  DUNGEON_BOSS_TIERS.map((t, idx) => ({
    tierNumber: idx + 1,
    levelStart: idx * 10 + 1,
    levelEnd: (idx + 1) * 10,
    bossName: t.bossName,
    bossTitle: t.bossTitle,
    realmName: t.realmName,
    artworkKey: t.artworkKey,
    difficulty: t.difficulty,
  }));
