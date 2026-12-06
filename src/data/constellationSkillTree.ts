import type {
  ConstellationBranchId,
  ConstellationBranchMeta,
  ConstellationBranchProgress,
  ConstellationConnection,
  ConstellationNodeDefinition,
  ConstellationProgressSummary,
  ConstellationVisualState,
  PlayerAttributeProgress,
  SkillAttributeId,
  SkillPointExchangePack,
  SkillPointTransaction,
} from '../types/game.ts';

/**
 * LIFEQUEST SKILL TREE 3.0 — THE LIVING CONSTELLATION
 * Pure catalog, map geometry (2600x1800 cosmic plane), skill point economy,
 * and deterministic prerequisite/visibility evaluation shared by client and server.
 */

export const CONSTELLATION_MAP_WIDTH = 2600;
export const CONSTELLATION_MAP_HEIGHT = 1800;
export const CONSTELLATION_NEXUS_CENTER = { x: 1300, y: 900 };
export const BASE_AWAKENING_SKILL_POINTS = 3;

export const SKILL_POINT_EXCHANGE_PACKS: SkillPointExchangePack[] = [
  { id: 'sp_1', label: 'Astral Spark', spAmount: 1, goldCost: 150, bonusTag: null },
  { id: 'sp_3', label: 'Constellation Trio', spAmount: 3, goldCost: 420, bonusTag: 'Save 30 Gold' },
  { id: 'sp_5', label: 'Sanctum Bundle', spAmount: 5, goldCost: 675, bonusTag: 'Save 75 Gold' },
];

export const CONSTELLATION_BRANCHES: ConstellationBranchMeta[] = [
  {
    id: 'strength',
    name: 'Strength',
    regionTitle: 'The Crimson Forge',
    subtitle: 'Physical Power · Iron Discipline',
    description:
      'Channel verified resistance workouts and bodyweight mastery into forged RPG combat might and ironclad form.',
    linkedAttributeIds: ['strength'],
    primaryHex: '#FB7185',
    secondaryHex: '#D6A84B',
    glowRgba: '251, 113, 133',
    anchorX: 730,
    anchorY: 500,
    focusZoom: 0.92,
  },
  {
    id: 'agility',
    name: 'Agility',
    regionTitle: 'The Tempest Astrolabe',
    subtitle: 'Speed · Mobility · Flow',
    description:
      'Transform verified cardio sessions, agility drills, and rhythmic movement into swift reflex abilities and precision timing.',
    linkedAttributeIds: ['endurance'],
    primaryHex: '#38BDF8',
    secondaryHex: '#CBD5E1',
    glowRgba: '56, 189, 248',
    anchorX: 1870,
    anchorY: 500,
    focusZoom: 0.92,
  },
  {
    id: 'vitality',
    name: 'Vitality',
    regionTitle: 'The Emerald Sanctuary',
    subtitle: 'Endurance · Recovery · Longevity',
    description:
      'Grow sustainable life force through restorative sleep, hydration goals, nourishing meals, and steady resilience comebacks.',
    linkedAttributeIds: ['vitality', 'resilience'],
    primaryHex: '#34D399',
    secondaryHex: '#D6A84B',
    glowRgba: '52, 211, 153',
    anchorX: 730,
    anchorY: 1300,
    focusZoom: 0.92,
  },
  {
    id: 'discipline',
    name: 'Discipline',
    regionTitle: 'The Violet Sanctum',
    subtitle: 'Consistency · Focus · Mastery',
    description:
      'Ascend through honored daily oaths, deep study sessions, and unbroken routine chains toward sovereign self-mastery.',
    linkedAttributeIds: ['discipline', 'focus'],
    primaryHex: '#8B5CF6',
    secondaryHex: '#D6A84B',
    glowRgba: '139, 92, 246',
    anchorX: 1870,
    anchorY: 1300,
    focusZoom: 0.92,
  },
];

export const CONSTELLATION_BRANCH_MAP: Record<ConstellationBranchId, ConstellationBranchMeta> = {
  strength: CONSTELLATION_BRANCHES[0],
  agility: CONSTELLATION_BRANCHES[1],
  vitality: CONSTELLATION_BRANCHES[2],
  discipline: CONSTELLATION_BRANCHES[3],
};

export const CONSTELLATION_NODES: ConstellationNodeDefinition[] = [
  // =========================================================================
  // BRANCH 1: STRENGTH — Northwest Quadrant (Center 1300,900 -> ~340,220)
  // =========================================================================
  {
    id: 'con-str-1',
    branchId: 'strength',
    linkedAttributeId: 'strength',
    name: 'Iron Foundation',
    subtitle: 'Root of Physical Might',
    description:
      'Ground your posture, joint alignment, and core bracing before channeling heavier force.',
    tier: 1,
    isMilestone: false,
    glyph: 'anvil_heart',
    x: 1090,
    y: 775,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: [],
    minAttributeLevel: 1,
    minVerifiedActivities: 0,
    benefitsPerLevel: [
      'Lv.1: +2 RPG Strike Power in Shadow Dungeon encounters.',
      'Lv.2: +4 RPG Strike Power & +2% Boss Armor Break.',
      'Lv.3: +6 RPG Strike Power & +3% Boss Armor Break.',
    ],
    unlockConditionText: 'Open from the Astral Nexus · 1 Skill Point',
    masteryTitle: 'Initiate of Iron',
  },
  {
    id: 'con-str-2',
    branchId: 'strength',
    linkedAttributeId: 'strength',
    name: 'Power Surge',
    subtitle: 'Explosive Kinetic Output',
    description:
      'Concentrate clean, controlled force through upper-body presses and compound squats.',
    tier: 2,
    isMilestone: false,
    glyph: 'crimson_surge',
    x: 910,
    y: 675,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-str-1'],
    minAttributeLevel: 1,
    minVerifiedActivities: 1,
    benefitsPerLevel: [
      'Lv.1: +3% Boss Raid Critical Strike Damage.',
      'Lv.2: +5% Boss Raid Critical Strike Damage.',
      'Lv.3: +8% Boss Raid Critical Strike Damage.',
    ],
    unlockConditionText: 'Requires Iron Foundation + 1 verified Strength activity',
    masteryTitle: 'Surge Striker',
  },
  {
    id: 'con-str-3',
    branchId: 'strength',
    linkedAttributeId: 'strength',
    name: 'Iron Grip',
    subtitle: 'Steadfast Tension Control',
    description:
      'Stabilize wrists, shoulders, and kinetic chain control through disciplined tempo.',
    tier: 2,
    isMilestone: false,
    glyph: 'iron_grip',
    x: 985,
    y: 540,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-str-1'],
    minAttributeLevel: 2,
    minVerifiedActivities: 1,
    benefitsPerLevel: [
      'Lv.1: +2% Dungeon Guard Counter Mitigation.',
      'Lv.2: +4% Dungeon Guard Counter Mitigation.',
      'Lv.3: +6% Dungeon Guard Counter Mitigation.',
    ],
    unlockConditionText: 'Requires Iron Foundation · Strength Lv.2',
    masteryTitle: 'Grip Sentinel',
  },
  {
    id: 'con-str-4',
    branchId: 'strength',
    linkedAttributeId: 'strength',
    name: 'Forged Strength',
    subtitle: 'Tempered Steel Frame',
    description:
      'Forge consistent weekly strength habits into unyielding frontline resilience.',
    tier: 3,
    isMilestone: false,
    glyph: 'forged_blade',
    x: 745,
    y: 585,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-str-2'],
    minAttributeLevel: 3,
    minVerifiedActivities: 3,
    benefitsPerLevel: [
      'Lv.1: +3 Base Combat Attack & Crimson Forge Aura.',
      'Lv.2: +6 Base Combat Attack & Crimson Forge Aura.',
      'Lv.3: +9 Base Combat Attack & +5% Quest Gold on workouts.',
    ],
    unlockConditionText: 'Requires Power Surge · Strength Lv.3 · 3 activities',
    masteryTitle: 'Forgemaster',
  },
  {
    id: 'con-str-5',
    branchId: 'strength',
    linkedAttributeId: 'strength',
    name: 'Momentum Cleave',
    subtitle: 'Full-Range Mastery',
    description:
      'Unite clean depth and balanced cadence so every verified set carries decisive weight.',
    tier: 3,
    isMilestone: false,
    glyph: 'momentum_cleave',
    x: 810,
    y: 410,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-str-2', 'con-str-3'],
    minAttributeLevel: 4,
    minVerifiedActivities: 4,
    benefitsPerLevel: [
      'Lv.1: +4% Heavy Attack Stagger in Dungeons.',
      'Lv.2: +8% Heavy Attack Stagger in Dungeons.',
      'Lv.3: +12% Heavy Attack Stagger & Weapon Spark.',
    ],
    unlockConditionText: 'Requires Power Surge & Iron Grip · Strength Lv.4',
    masteryTitle: 'Vanguard Cleaver',
  },
  {
    id: 'con-str-6',
    branchId: 'strength',
    linkedAttributeId: 'strength',
    name: "Titan's Resolve",
    subtitle: 'Unshakeable Colossus Guard',
    description:
      'Pair steady progressive overload with smart rest days to sustain iron momentum.',
    tier: 4,
    isMilestone: false,
    isHiddenFuture: true,
    glyph: 'titan_shield',
    x: 560,
    y: 475,
    maxLevel: 4,
    pointCostPerLevel: 1,
    prerequisites: ['con-str-4'],
    minAttributeLevel: 5,
    minVerifiedActivities: 5,
    benefitsPerLevel: [
      'Lv.1: +4 Body Guard & +2% Boss Raid Damage.',
      'Lv.2: +8 Body Guard & +4% Boss Raid Damage.',
      'Lv.3: +12 Body Guard & +6% Boss Raid Damage.',
      'Lv.4: +16 Body Guard & +8% Boss Raid Damage.',
    ],
    unlockConditionText: 'Requires Forged Strength · Strength Lv.5 · 5 activities',
    masteryTitle: 'Titan Bastion',
  },
  {
    id: 'con-str-7',
    branchId: 'strength',
    linkedAttributeId: 'strength',
    name: 'Colossus Core',
    subtitle: 'Balanced Gravitational Poise',
    description:
      'Anchor spine and hip power evenly across unilateral and full-body resistance training.',
    tier: 4,
    isMilestone: false,
    isHiddenFuture: true,
    glyph: 'colossus_core',
    x: 615,
    y: 300,
    maxLevel: 4,
    pointCostPerLevel: 1,
    prerequisites: ['con-str-5'],
    minAttributeLevel: 6,
    minVerifiedActivities: 6,
    benefitsPerLevel: [
      'Lv.1: +2% Counter-Strike Crit Chance.',
      'Lv.2: +4% Counter-Strike Crit Chance.',
      'Lv.3: +6% Counter-Strike Crit Chance.',
      'Lv.4: +8% Counter-Strike Crit Chance.',
    ],
    unlockConditionText: 'Requires Momentum Cleave · Strength Lv.6 · 6 activities',
    masteryTitle: 'Colossus Exemplar',
  },
  {
    id: 'con-str-8',
    branchId: 'strength',
    linkedAttributeId: 'strength',
    name: 'Unbreakable Force',
    subtitle: 'Keystone · Paragon of the Crimson Forge',
    description:
      'Crown the Strength Constellation with mythic mastery forged solely through consistent real-life dedication.',
    tier: 5,
    isMilestone: true,
    isHiddenFuture: true,
    glyph: 'unbreakable_crown',
    x: 365,
    y: 270,
    maxLevel: 5,
    pointCostPerLevel: 2,
    prerequisites: ['con-str-6', 'con-str-7'],
    minAttributeLevel: 7,
    minVerifiedActivities: 8,
    benefitsPerLevel: [
      'Lv.1: Unlocks Crimson Forge Keystone Crest & +6 Strike Power.',
      'Lv.2: +9 Strike Power & +3% Boss Raid Strike Bonus.',
      'Lv.3: +12 Strike Power & +5% Boss Raid Strike Bonus.',
      'Lv.4: +15 Strike Power & +7% Boss Raid Strike Bonus.',
      'Lv.5: Mythic Crimson Crown Aura · +18 Strike Power & Profile Honor.',
    ],
    unlockConditionText: "Requires Titan's Resolve & Colossus Core · Strength Lv.7 · 8 activities",
    masteryTitle: 'Sovereign of Unbreakable Force',
  },

  // =========================================================================
  // BRANCH 2: AGILITY — Northeast Quadrant (Center 1300,900 -> ~2260,220)
  // =========================================================================
  {
    id: 'con-agi-1',
    branchId: 'agility',
    linkedAttributeId: 'endurance',
    name: 'Swift Steps',
    subtitle: 'Root of Fluid Motion',
    description:
      'Unlock light, elastic footwork and relaxed cadence through brisk walks, runs, or jumping jacks.',
    tier: 1,
    isMilestone: false,
    glyph: 'swift_wing',
    x: 1510,
    y: 775,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: [],
    minAttributeLevel: 1,
    minVerifiedActivities: 0,
    benefitsPerLevel: [
      'Lv.1: +2% Dungeon Dodge Window & +2 Agility.',
      'Lv.2: +4% Dungeon Dodge Window & +4 Agility.',
      'Lv.3: +6% Dungeon Dodge Window & +6 Agility.',
    ],
    unlockConditionText: 'Open from the Astral Nexus · 1 Skill Point',
    masteryTitle: 'Windrunner Initiate',
  },
  {
    id: 'con-agi-2',
    branchId: 'agility',
    linkedAttributeId: 'endurance',
    name: 'Reflex Awakening',
    subtitle: 'Crisp Reaction & Cadence',
    description:
      'Sharpen neuromuscular responsiveness and posture transitions during dynamic drills.',
    tier: 2,
    isMilestone: false,
    glyph: 'reflex_eye',
    x: 1690,
    y: 675,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-agi-1'],
    minAttributeLevel: 1,
    minVerifiedActivities: 1,
    benefitsPerLevel: [
      'Lv.1: +1% Critical Strike Rate in Combat.',
      'Lv.2: +2% Critical Strike Rate in Combat.',
      'Lv.3: +3% Critical Strike Rate & Crisp Combo Step.',
    ],
    unlockConditionText: 'Requires Swift Steps + 1 verified Cardio/Agility activity',
    masteryTitle: 'Reflex Scout',
  },
  {
    id: 'con-agi-3',
    branchId: 'agility',
    linkedAttributeId: 'endurance',
    name: 'Wind Step',
    subtitle: 'Lightweight Mobility',
    description:
      'Expand hip and ankle mobility so strides and lateral footwork feel effortless.',
    tier: 2,
    isMilestone: false,
    glyph: 'wind_step',
    x: 1615,
    y: 540,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-agi-1'],
    minAttributeLevel: 2,
    minVerifiedActivities: 1,
    benefitsPerLevel: [
      'Lv.1: +3% Evasion Counter Window.',
      'Lv.2: +6% Evasion Counter Window.',
      'Lv.3: +9% Evasion Counter Window.',
    ],
    unlockConditionText: 'Requires Swift Steps · Endurance Lv.2',
    masteryTitle: 'Zephyr Strider',
  },
  {
    id: 'con-agi-4',
    branchId: 'agility',
    linkedAttributeId: 'endurance',
    name: 'Flow State',
    subtitle: 'Rhythmic Cardiovascular Rhythm',
    description:
      'Blend nasal breathing and rhythmic pacing into effortless aerobic movement.',
    tier: 3,
    isMilestone: false,
    glyph: 'flow_ribbon',
    x: 1855,
    y: 585,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-agi-2'],
    minAttributeLevel: 3,
    minVerifiedActivities: 3,
    benefitsPerLevel: [
      'Lv.1: +5% Stamina Recovery Rate in Side-Scroll Combat.',
      'Lv.2: +10% Stamina Recovery Rate in Side-Scroll Combat.',
      'Lv.3: +14% Stamina Recovery Rate & Tempest Ribbon Aura.',
    ],
    unlockConditionText: 'Requires Reflex Awakening · Endurance Lv.3 · 3 activities',
    masteryTitle: 'Flow Weaver',
  },
  {
    id: 'con-agi-5',
    branchId: 'agility',
    linkedAttributeId: 'endurance',
    name: 'Kinetic Orb',
    subtitle: 'Multidirectional Coordination',
    description:
      'Synchronize arm swing, core rotation, and foot speed across varied movement sessions.',
    tier: 3,
    isMilestone: false,
    glyph: 'kinetic_orb',
    x: 1790,
    y: 410,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-agi-2', 'con-agi-3'],
    minAttributeLevel: 4,
    minVerifiedActivities: 4,
    benefitsPerLevel: [
      'Lv.1: +3% Combo Speed Multiplier.',
      'Lv.2: +5% Combo Speed Multiplier.',
      'Lv.3: +8% Combo Speed Multiplier.',
    ],
    unlockConditionText: 'Requires Reflex Awakening & Wind Step · Endurance Lv.4',
    masteryTitle: 'Kinetic Dancer',
  },
  {
    id: 'con-agi-6',
    branchId: 'agility',
    linkedAttributeId: 'endurance',
    name: 'Lightning Movement',
    subtitle: 'Arc-Flash Acceleration',
    description:
      'Execute crisp, zero-wasted-motion transitions with electric cardiovascular efficiency.',
    tier: 4,
    isMilestone: false,
    isHiddenFuture: true,
    glyph: 'lightning_bolt',
    x: 2040,
    y: 475,
    maxLevel: 4,
    pointCostPerLevel: 1,
    prerequisites: ['con-agi-4'],
    minAttributeLevel: 5,
    minVerifiedActivities: 5,
    benefitsPerLevel: [
      'Lv.1: +4% Dash Attack Damage & Azure Trail.',
      'Lv.2: +8% Dash Attack Damage & Azure Trail.',
      'Lv.3: +11% Dash Attack Damage & +2% Crit.',
      'Lv.4: +14% Dash Attack Damage & +3% Crit.',
    ],
    unlockConditionText: 'Requires Flow State · Endurance Lv.5 · 5 activities',
    masteryTitle: 'Storm Courier',
  },
  {
    id: 'con-agi-7',
    branchId: 'agility',
    linkedAttributeId: 'endurance',
    name: 'Tempest Crest',
    subtitle: 'Untiring Horizon Stride',
    description:
      'Hold steady tempo across extended distances while keeping joints supple and protected.',
    tier: 4,
    isMilestone: false,
    isHiddenFuture: true,
    glyph: 'tempest_crest',
    x: 1985,
    y: 300,
    maxLevel: 4,
    pointCostPerLevel: 1,
    prerequisites: ['con-agi-5'],
    minAttributeLevel: 6,
    minVerifiedActivities: 6,
    benefitsPerLevel: [
      'Lv.1: +4% Cardio Boss Raid Strike Bonus.',
      'Lv.2: +7% Cardio Boss Raid Strike Bonus.',
      'Lv.3: +10% Cardio Boss Raid Strike Bonus.',
      'Lv.4: +12% Cardio Boss Raid Strike Bonus.',
    ],
    unlockConditionText: 'Requires Kinetic Orb · Endurance Lv.6 · 6 activities',
    masteryTitle: 'Tempest Warden',
  },
  {
    id: 'con-agi-8',
    branchId: 'agility',
    linkedAttributeId: 'endurance',
    name: 'Phantom Agility',
    subtitle: 'Keystone · Paragon of the Tempest Astrolabe',
    description:
      'Crown the Agility Constellation with transcendent coordination, balance, and swiftness.',
    tier: 5,
    isMilestone: true,
    isHiddenFuture: true,
    glyph: 'phantom_veil',
    x: 2235,
    y: 270,
    maxLevel: 5,
    pointCostPerLevel: 2,
    prerequisites: ['con-agi-6', 'con-agi-7'],
    minAttributeLevel: 7,
    minVerifiedActivities: 8,
    benefitsPerLevel: [
      'Lv.1: Unlocks Tempest Astrolabe Keystone Crest & +2% Crit.',
      'Lv.2: +3% Crit & +4% Dodge Efficiency.',
      'Lv.3: +4% Crit & +6% Dodge Efficiency.',
      'Lv.4: +5% Crit & +8% Dodge Efficiency.',
      'Lv.5: Mythic Silver-Cyan Veil Aura · +6% Crit & Profile Honor.',
    ],
    unlockConditionText:
      'Requires Lightning Movement & Tempest Crest · Endurance Lv.7 · 8 activities',
    masteryTitle: 'Phantom Wind Sovereign',
  },

  // =========================================================================
  // BRANCH 3: VITALITY — Southwest Quadrant (Center 1300,900 -> ~340,1580)
  // =========================================================================
  {
    id: 'con-vit-1',
    branchId: 'vitality',
    linkedAttributeId: 'vitality',
    name: 'Living Core',
    subtitle: 'Root of Restorative Energy',
    description:
      'Honor hydration, wholesome meals, and restorative sleep as foundational pillars of vitality.',
    tier: 1,
    isMilestone: false,
    glyph: 'living_seed',
    x: 1090,
    y: 1025,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: [],
    minAttributeLevel: 1,
    minVerifiedActivities: 0,
    benefitsPerLevel: [
      'Lv.1: +12 Max Hero Health in Dungeon Combat.',
      'Lv.2: +24 Max Hero Health in Dungeon Combat.',
      'Lv.3: +36 Max Hero Health & Verdant Spark.',
    ],
    unlockConditionText: 'Open from the Astral Nexus · 1 Skill Point',
    masteryTitle: 'Seed Keeper',
  },
  {
    id: 'con-vit-2',
    branchId: 'vitality',
    linkedAttributeId: 'vitality',
    name: 'Endurance Awakening',
    subtitle: 'Sustainable Daily Energy',
    description:
      'Build steady cellular vitality through hydration streaks and balanced nourishment.',
    tier: 2,
    isMilestone: false,
    glyph: 'endurance_pulse',
    x: 910,
    y: 1125,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-vit-1'],
    minAttributeLevel: 1,
    minVerifiedActivities: 1,
    benefitsPerLevel: [
      'Lv.1: +4% Hydration & Meal Quest Gold Bonus.',
      'Lv.2: +8% Hydration & Meal Quest Gold Bonus.',
      'Lv.3: +12% Hydration & Meal Quest Gold Bonus.',
    ],
    unlockConditionText: 'Requires Living Core + 1 verified Vitality/Recovery activity',
    masteryTitle: 'Pulse Steward',
  },
  {
    id: 'con-vit-3',
    branchId: 'vitality',
    linkedAttributeId: 'vitality',
    name: 'Spring Droplet',
    subtitle: 'Crystal Hydration Flow',
    description:
      'Keep energy clear from morning onward with consistent daily hydration goals.',
    tier: 2,
    isMilestone: false,
    glyph: 'spring_droplet',
    x: 985,
    y: 1260,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-vit-1'],
    minAttributeLevel: 2,
    minVerifiedActivities: 1,
    benefitsPerLevel: [
      'Lv.1: +6% Potion/Recovery Potency.',
      'Lv.2: +12% Potion/Recovery Potency.',
      'Lv.3: +18% Potion/Recovery Potency.',
    ],
    unlockConditionText: 'Requires Living Core · Vitality Lv.2',
    masteryTitle: 'Spring Warden',
  },
  {
    id: 'con-vit-4',
    branchId: 'vitality',
    linkedAttributeId: 'resilience',
    name: 'Resilient Body',
    subtitle: 'Adaptive Grit & Comeback',
    description:
      'Respect fatigue signals, adapt intensity wisely, and return calmly after missed days.',
    tier: 3,
    isMilestone: false,
    glyph: 'resilient_oak',
    x: 745,
    y: 1215,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-vit-2'],
    minAttributeLevel: 2,
    minVerifiedActivities: 2,
    benefitsPerLevel: [
      'Lv.1: +6% Comeback Quest XP Protection.',
      'Lv.2: +12% Comeback Quest XP Protection.',
      'Lv.3: +18% Comeback Quest XP Protection.',
    ],
    unlockConditionText: 'Requires Endurance Awakening · Resilience Lv.2 · 2 activities',
    masteryTitle: 'Oak Sentinel',
  },
  {
    id: 'con-vit-5',
    branchId: 'vitality',
    linkedAttributeId: 'vitality',
    name: 'Breath Spiral',
    subtitle: 'Active Mobility & Calm',
    description:
      'Pair yoga, mobility work, and deep breathing to restore nervous system equilibrium.',
    tier: 3,
    isMilestone: false,
    glyph: 'breath_spiral',
    x: 810,
    y: 1390,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-vit-2', 'con-vit-3'],
    minAttributeLevel: 4,
    minVerifiedActivities: 4,
    benefitsPerLevel: [
      'Lv.1: +4 Body Guard & Recovery Shield.',
      'Lv.2: +8 Body Guard & Recovery Shield.',
      'Lv.3: +12 Body Guard & Recovery Shield.',
    ],
    unlockConditionText: 'Requires Endurance Awakening & Spring Droplet · Vitality Lv.4',
    masteryTitle: 'Breath Weaver',
  },
  {
    id: 'con-vit-6',
    branchId: 'vitality',
    linkedAttributeId: 'vitality',
    name: 'Recovery Mastery',
    subtitle: 'Deep Restorative Cycles',
    description:
      'Treat quality sleep and recovery sessions as essential multipliers of long-term progress.',
    tier: 4,
    isMilestone: false,
    isHiddenFuture: true,
    glyph: 'recovery_chalice',
    x: 560,
    y: 1325,
    maxLevel: 4,
    pointCostPerLevel: 1,
    prerequisites: ['con-vit-4'],
    minAttributeLevel: 5,
    minVerifiedActivities: 5,
    benefitsPerLevel: [
      'Lv.1: Regenerates 1 HP/sec during combat pauses.',
      'Lv.2: Regenerates 2 HP/sec during combat pauses.',
      'Lv.3: Regenerates 3 HP/sec & +6% Rest Bonus.',
      'Lv.4: Regenerates 4 HP/sec & +10% Rest Bonus.',
    ],
    unlockConditionText: 'Requires Resilient Body · Vitality Lv.5 · 5 activities',
    masteryTitle: 'Chalice Healer',
  },
  {
    id: 'con-vit-7',
    branchId: 'vitality',
    linkedAttributeId: 'resilience',
    name: 'Phoenix Flame',
    subtitle: 'Gentle Renewal After Setbacks',
    description:
      'Never lose heart after imperfect weeks — transform every restart into lasting durability.',
    tier: 4,
    isMilestone: false,
    isHiddenFuture: true,
    glyph: 'phoenix_flame',
    x: 615,
    y: 1500,
    maxLevel: 4,
    pointCostPerLevel: 1,
    prerequisites: ['con-vit-5'],
    minAttributeLevel: 5,
    minVerifiedActivities: 5,
    benefitsPerLevel: [
      'Lv.1: Survives 1 lethal boss hit at 8% HP per floor.',
      'Lv.2: Survives 1 lethal boss hit at 12% HP per floor.',
      'Lv.3: Survives 1 lethal boss hit at 16% HP per floor.',
      'Lv.4: Phoenix Rebirth Shield · 20% HP + Brief Ward.',
    ],
    unlockConditionText: 'Requires Breath Spiral · Resilience Lv.5 · 5 activities',
    masteryTitle: 'Phoenix Warden',
  },
  {
    id: 'con-vit-8',
    branchId: 'vitality',
    linkedAttributeId: 'vitality',
    name: 'Eternal Vitality',
    subtitle: 'Keystone · Paragon of the Emerald Sanctuary',
    description:
      'Crown the Vitality Constellation with radiant health harmony, nourishing balance, and sustainable vigor.',
    tier: 5,
    isMilestone: true,
    isHiddenFuture: true,
    glyph: 'eternal_tree',
    x: 365,
    y: 1530,
    maxLevel: 5,
    pointCostPerLevel: 2,
    prerequisites: ['con-vit-6', 'con-vit-7'],
    minAttributeLevel: 7,
    minVerifiedActivities: 8,
    benefitsPerLevel: [
      'Lv.1: Unlocks Emerald Sanctuary Keystone Crest & +35 Max HP.',
      'Lv.2: +45 Max HP & Verdant Renewal Blessing.',
      'Lv.3: +55 Max HP & Verdant Renewal Blessing.',
      'Lv.4: +68 Max HP & Verdant Renewal Blessing.',
      'Lv.5: Mythic World-Tree Canopy Aura · +80 Max HP & Profile Honor.',
    ],
    unlockConditionText: 'Requires Recovery Mastery & Phoenix Flame · Vitality Lv.7 · 8 activities',
    masteryTitle: 'Guardian of Eternal Vitality',
  },

  // =========================================================================
  // BRANCH 4: DISCIPLINE — Southeast Quadrant (Center 1300,900 -> ~2260,1580)
  // =========================================================================
  {
    id: 'con-dis-1',
    branchId: 'discipline',
    linkedAttributeId: 'discipline',
    name: 'First Commitment',
    subtitle: 'Root of Kept Oaths',
    description:
      'Keep one meaningful promise each day without waiting for fleeting motivation.',
    tier: 1,
    isMilestone: false,
    glyph: 'oath_seal',
    x: 1510,
    y: 1025,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: [],
    minAttributeLevel: 1,
    minVerifiedActivities: 0,
    benefitsPerLevel: [
      'Lv.1: +4% Bonus Gold from Daily Quests.',
      'Lv.2: +8% Bonus Gold from Daily Quests.',
      'Lv.3: +12% Bonus Gold from Daily Quests.',
    ],
    unlockConditionText: 'Open from the Astral Nexus · 1 Skill Point',
    masteryTitle: 'Oath Initiate',
  },
  {
    id: 'con-dis-2',
    branchId: 'discipline',
    linkedAttributeId: 'discipline',
    name: 'Unbroken Will',
    subtitle: 'Routine Streak Integrity',
    description:
      'Lay another stone in your citadel wall each day through steady habit follow-through.',
    tier: 2,
    isMilestone: false,
    glyph: 'unbroken_chain',
    x: 1690,
    y: 1125,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-dis-1'],
    minAttributeLevel: 1,
    minVerifiedActivities: 1,
    benefitsPerLevel: [
      'Lv.1: +3 Body Guard & Streak Honor Aura.',
      'Lv.2: +6 Body Guard & Streak Honor Aura.',
      'Lv.3: +10 Body Guard & +5% Habit Gold.',
    ],
    unlockConditionText: 'Requires First Commitment + 1 verified Discipline activity',
    masteryTitle: 'Chainbearer',
  },
  {
    id: 'con-dis-3',
    branchId: 'discipline',
    linkedAttributeId: 'focus',
    name: 'Focus Awakening',
    subtitle: 'Single-Point Attention',
    description:
      'Clear mental static with dedicated study blocks and deliberate reflection sessions.',
    tier: 2,
    isMilestone: false,
    glyph: 'focus_prism',
    x: 1615,
    y: 1260,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-dis-1'],
    minAttributeLevel: 2,
    minVerifiedActivities: 1,
    benefitsPerLevel: [
      'Lv.1: +5% Aether Rank Points on Verified Study.',
      'Lv.2: +10% Aether Rank Points on Verified Study.',
      'Lv.3: +15% Aether Rank Points on Verified Study.',
    ],
    unlockConditionText: 'Requires First Commitment · Focus Lv.2',
    masteryTitle: 'Prism Seeker',
  },
  {
    id: 'con-dis-4',
    branchId: 'discipline',
    linkedAttributeId: 'discipline',
    name: 'Citadel Key',
    subtitle: 'Structured Freedom',
    description:
      'Establish calm morning and evening anchors that run reliably even on busy weekdays.',
    tier: 3,
    isMilestone: false,
    glyph: 'citadel_key',
    x: 1855,
    y: 1215,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-dis-2'],
    minAttributeLevel: 3,
    minVerifiedActivities: 3,
    benefitsPerLevel: [
      'Lv.1: +4% Weekly Boss Contribution Bonus.',
      'Lv.2: +8% Weekly Boss Contribution Bonus.',
      'Lv.3: +12% Weekly Boss Contribution Bonus.',
    ],
    unlockConditionText: 'Requires Unbroken Will · Discipline Lv.3 · 3 activities',
    masteryTitle: 'Steward of Order',
  },
  {
    id: 'con-dis-5',
    branchId: 'discipline',
    linkedAttributeId: 'focus',
    name: 'Scholar Tome',
    subtitle: 'Synthesis & Deep Craft',
    description:
      'Transform focused learning blocks into durable mastery through active recall.',
    tier: 3,
    isMilestone: false,
    glyph: 'scholar_tome',
    x: 1790,
    y: 1390,
    maxLevel: 3,
    pointCostPerLevel: 1,
    prerequisites: ['con-dis-2', 'con-dis-3'],
    minAttributeLevel: 4,
    minVerifiedActivities: 4,
    benefitsPerLevel: [
      'Lv.1: +4% Skill Cooldown Precision.',
      'Lv.2: +8% Skill Cooldown Precision.',
      'Lv.3: +12% Skill Cooldown Precision.',
    ],
    unlockConditionText: 'Requires Unbroken Will & Focus Awakening · Focus Lv.4',
    masteryTitle: 'Archival Scholar',
  },
  {
    id: 'con-dis-6',
    branchId: 'discipline',
    linkedAttributeId: 'discipline',
    name: 'Relentless Discipline',
    subtitle: 'Execution Over Friction',
    description:
      'Begin essential tasks promptly and honor commitments with calm precision across seasons.',
    tier: 4,
    isMilestone: false,
    isHiddenFuture: true,
    glyph: 'relentless_hourglass',
    x: 2040,
    y: 1325,
    maxLevel: 4,
    pointCostPerLevel: 1,
    prerequisites: ['con-dis-4'],
    minAttributeLevel: 5,
    minVerifiedActivities: 5,
    benefitsPerLevel: [
      'Lv.1: +5% Battle Pass Mission Gold.',
      'Lv.2: +9% Battle Pass Mission Gold.',
      'Lv.3: +13% Battle Pass Mission Gold.',
      'Lv.4: +18% Battle Pass Mission Gold.',
    ],
    unlockConditionText: 'Requires Citadel Key · Discipline Lv.5 · 5 activities',
    masteryTitle: 'Grand Executioner of Goals',
  },
  {
    id: 'con-dis-7',
    branchId: 'discipline',
    linkedAttributeId: 'focus',
    name: 'Cosmic Compass',
    subtitle: 'Strategic Clarity Under Complexity',
    description:
      'Keep your long-horizon compass aligned despite daily noise and competing priorities.',
    tier: 4,
    isMilestone: false,
    isHiddenFuture: true,
    glyph: 'cosmic_compass',
    x: 1985,
    y: 1500,
    maxLevel: 4,
    pointCostPerLevel: 1,
    prerequisites: ['con-dis-5'],
    minAttributeLevel: 6,
    minVerifiedActivities: 6,
    benefitsPerLevel: [
      'Lv.1: +4% Arcane Ability Potency in Dungeons.',
      'Lv.2: +8% Arcane Ability Potency in Dungeons.',
      'Lv.3: +12% Arcane Ability Potency in Dungeons.',
      'Lv.4: +15% Arcane Ability Potency in Dungeons.',
    ],
    unlockConditionText: 'Requires Scholar Tome · Focus Lv.6 · 6 activities',
    masteryTitle: 'Astrolabe Strategist',
  },
  {
    id: 'con-dis-8',
    branchId: 'discipline',
    linkedAttributeId: 'discipline',
    name: 'Ascended Mind',
    subtitle: 'Keystone · Paragon of the Violet Sanctum',
    description:
      'Crown the Discipline Constellation with luminous clarity, steadfast purpose, and sovereign follow-through.',
    tier: 5,
    isMilestone: true,
    isHiddenFuture: true,
    glyph: 'ascended_halo',
    x: 2235,
    y: 1530,
    maxLevel: 5,
    pointCostPerLevel: 2,
    prerequisites: ['con-dis-6', 'con-dis-7'],
    minAttributeLevel: 7,
    minVerifiedActivities: 8,
    benefitsPerLevel: [
      'Lv.1: Unlocks Violet Sanctum Keystone Crest & +6 Guard.',
      'Lv.2: +10 Guard & Sovereign Focus Aura.',
      'Lv.3: +14 Guard & Sovereign Focus Aura.',
      'Lv.4: +18 Guard & Sovereign Focus Aura.',
      'Lv.5: Mythic Royal Violet Crown · +24 Guard & Profile Honor.',
    ],
    unlockConditionText:
      'Requires Relentless Discipline & Cosmic Compass · Discipline Lv.7 · 8 activities',
    masteryTitle: 'Sovereign of Ascended Mind',
  },
];

export const CONSTELLATION_NODE_MAP: Record<string, ConstellationNodeDefinition> =
  Object.fromEntries(CONSTELLATION_NODES.map(n => [n.id, n]));

export const getConstellationNodeById = (
  nodeId: string
): ConstellationNodeDefinition | undefined => CONSTELLATION_NODE_MAP[nodeId];

export const CONSTELLATION_CONNECTIONS: ConstellationConnection[] = (() => {
  const conns: ConstellationConnection[] = [];
  for (const node of CONSTELLATION_NODES) {
    if (node.prerequisites.length === 0) {
      conns.push({
        id: `nexus->${node.id}`,
        fromId: 'NEXUS',
        toId: node.id,
        branchId: node.branchId,
      });
    } else {
      for (const prereqId of node.prerequisites) {
        conns.push({
          id: `${prereqId}->${node.id}`,
          fromId: prereqId,
          toId: node.id,
          branchId: node.branchId,
        });
      }
    }
  }
  // Subtle harmonic cross-branch convergence bridges between outer stars
  conns.push(
    {
      id: 'conv-str-agi',
      fromId: 'con-str-3',
      toId: 'con-agi-3',
      branchId: 'agility',
      isConvergence: true,
    },
    {
      id: 'conv-str-vit',
      fromId: 'con-str-2',
      toId: 'con-vit-2',
      branchId: 'vitality',
      isConvergence: true,
    },
    {
      id: 'conv-agi-dis',
      fromId: 'con-agi-2',
      toId: 'con-dis-2',
      branchId: 'discipline',
      isConvergence: true,
    },
    {
      id: 'conv-vit-dis',
      fromId: 'con-vit-3',
      toId: 'con-dis-3',
      branchId: 'discipline',
      isConvergence: true,
    }
  );
  return conns;
})();

/**
 * Computes legacy Skill Points earned under the pre-rebalance progression formula
 * for one-time grandfathering so existing accounts never lose previously earned/spent points.
 */
export const computeLegacySkillPointSnapshot = (params: {
  attributes: Record<SkillAttributeId, PlayerAttributeProgress>;
  claimedMilestonesCount: number;
  verifiedExternalBonusCount?: number;
  spentSkillPoints?: number;
}): number => {
  const attrValues = Object.values(params.attributes || {});
  const attributeLevels = attrValues.reduce(
    (sum, a) => sum + Math.max(0, (a?.level || 1) - 1),
    0
  );
  const totalActivities = attrValues.reduce(
    (sum, a) => sum + Math.max(0, a?.totalActivities || 0),
    0
  );
  const verifiedActivities = Math.min(120, Math.floor(totalActivities / 2));
  const milestonesAndQuests =
    Math.max(0, params.claimedMilestonesCount || 0) +
    Math.min(40, Math.max(0, params.verifiedExternalBonusCount || 0));

  const legacyExtra = attributeLevels + verifiedActivities + milestonesAndQuests;
  const minNeededForSpent = Math.max(
    0,
    Math.floor(params.spentSkillPoints || 0) - BASE_AWAKENING_SKILL_POINTS
  );
  return Math.max(legacyExtra, minNeededForSpent);
};

/**
 * Computes deterministic, server-authoritative total Skill Points.
 * Repeatable workouts/habits/attributes earn XP, Attribute Levels (node gates), and Gold,
 * NOT infinite Skill Points. Skill Points come from Awakening (3), one-time grandfathered
 * legacy balance, and the Gold-backed Skill Point Exchange.
 */
export const computeAuthoritativeSkillPointSources = (params: {
  attributes: Record<SkillAttributeId, PlayerAttributeProgress>;
  claimedMilestonesCount?: number;
  verifiedExternalBonusCount?: number;
  legacyPreservedSkillPoints?: number;
  purchasedSkillPoints?: number;
}): {
  earnedSkillPoints: number;
  breakdown: ConstellationProgressSummary['pointSourcesBreakdown'];
} => {
  const legacyEarned = Math.max(0, Math.floor(params.legacyPreservedSkillPoints || 0));
  const purchasedWithGold = Math.max(0, Math.floor(params.purchasedSkillPoints || 0));

  const earnedSkillPoints =
    BASE_AWAKENING_SKILL_POINTS + legacyEarned + purchasedWithGold;

  return {
    earnedSkillPoints,
    breakdown: {
      baseAwakening: BASE_AWAKENING_SKILL_POINTS,
      attributeLevels: 0,
      verifiedActivities: 0,
      activityMastery: 0,
      milestonesAndQuests: 0,
      milestones: 0,
      legacyEarned,
      purchasedWithGold,
    },
  };
};

export interface CappedConstellationCombatBonuses {
  attackPowerBonus: number;
  critChanceBonus: number;
  defenseMitigationBonus: number;
  maxHpBonus: number;
  staminaRegenMultBonus: number;
}

/**
 * Update 06:
 * Computes strictly capped combat modifiers from unlocked Constellation nodes
 * so Skill Tree nodes contribute meaningful tactical depth without runaway power creep.
 */
export const computeCappedConstellationCombatBonuses = (
  constellation?: Pick<ConstellationProgressSummary, 'nodeLevels'> | null
): CappedConstellationCombatBonuses => {
  const levels = constellation?.nodeLevels || {};
  const lv = (id: string) => Math.max(0, Math.floor(Number(levels[id] || 0)));

  const rawAtkBonus =
    Math.min(3, lv('con-str-1')) * 2 +
    Math.min(3, lv('con-str-4')) * 3 +
    (lv('con-str-8') > 0 ? 3 + Math.min(5, lv('con-str-8')) * 3 : 0);
  const rawCritBonus =
    Math.min(3, lv('con-agi-2')) * 0.01 +
    Math.min(4, lv('con-str-7')) * 0.01 +
    Math.min(5, lv('con-agi-8')) * 0.012;
  const rawDefenseBonus =
    Math.min(3, lv('con-str-3')) * 0.015 +
    Math.min(3, lv('con-vit-5')) * 0.01 +
    Math.min(5, lv('con-dis-8')) * 0.01;
  const rawMaxHpBonus =
    Math.min(3, lv('con-vit-1')) * 12 +
    (lv('con-vit-8') > 0 ? 25 + Math.min(5, lv('con-vit-8')) * 11 : 0);
  const rawStaminaRegen = Math.min(3, lv('con-agi-4')) * 0.045;

  return {
    attackPowerBonus: Math.min(16, rawAtkBonus),
    critChanceBonus: Math.min(0.06, Math.round(rawCritBonus * 1000) / 1000),
    defenseMitigationBonus: Math.min(0.06, Math.round(rawDefenseBonus * 1000) / 1000),
    maxHpBonus: Math.min(80, rawMaxHpBonus),
    staminaRegenMultBonus: Math.min(0.14, Math.round(rawStaminaRegen * 1000) / 1000),
  };
};

export const evaluateConstellationNode = (
  node: ConstellationNodeDefinition,
  nodeLevels: Record<string, number>,
  attributes: Record<SkillAttributeId, PlayerAttributeProgress>,
  availableSkillPoints: number
): {
  currentLevel: number;
  visualState: ConstellationVisualState;
  isHiddenMystery: boolean;
  canAfford: boolean;
  requirementsMet: boolean;
  unmetReasons: string[];
  nextCost: number;
} => {
  const currentLevel = Math.max(0, Math.min(node.maxLevel, nodeLevels[node.id] || 0));
  const attr = attributes[node.linkedAttributeId] || {
    attributeId: node.linkedAttributeId,
    xp: 0,
    level: 1,
    totalActivities: 0,
  };

  const unmetReasons: string[] = [];

  for (const prereqId of node.prerequisites) {
    if ((nodeLevels[prereqId] || 0) < 1) {
      const prereq = getConstellationNodeById(prereqId);
      unmetReasons.push(`Unlock prerequisite: ${prereq?.name || prereqId}`);
    }
  }

  if (attr.level < node.minAttributeLevel) {
    unmetReasons.push(
      `Requires ${node.linkedAttributeId.charAt(0).toUpperCase() + node.linkedAttributeId.slice(1)} Lv.${node.minAttributeLevel} (You: Lv.${attr.level})`
    );
  }

  if (node.minVerifiedActivities > 0 && attr.totalActivities < node.minVerifiedActivities) {
    unmetReasons.push(
      `Requires ${node.minVerifiedActivities} verified ${node.linkedAttributeId} activities (${attr.totalActivities}/${node.minVerifiedActivities})`
    );
  }

  const nextCost = node.pointCostPerLevel;
  const canAfford = availableSkillPoints >= nextCost;
  const requirementsMet = unmetReasons.length === 0;

  // Gradual discovery: Tier 4 & 5 nodes marked hidden stay shrouded until at least one prerequisite is unlocked
  const anyPrereqUnlocked =
    node.prerequisites.length === 0 ||
    node.prerequisites.some(pid => (nodeLevels[pid] || 0) >= 1);
  const isHiddenMystery = Boolean(node.isHiddenFuture && currentLevel === 0 && !anyPrereqUnlocked);

  let visualState: ConstellationVisualState;
  if (currentLevel >= node.maxLevel) {
    visualState = 'maxed';
  } else if (currentLevel >= 1) {
    visualState = 'unlocked';
  } else if (requirementsMet && canAfford) {
    visualState = 'available';
  } else if (anyPrereqUnlocked) {
    visualState = 'discovered';
  } else {
    visualState = 'locked';
  }

  return {
    currentLevel,
    visualState,
    isHiddenMystery,
    canAfford,
    requirementsMet,
    unmetReasons,
    nextCost,
  };
};

export const buildConstellationProgressSummary = (params: {
  attributes: Record<SkillAttributeId, PlayerAttributeProgress>;
  claimedMilestonesCount?: number;
  claimedMilestoneIds?: string[];
  verifiedExternalBonusCount?: number;
  legacyPreservedSkillPoints?: number;
  purchasedSkillPoints?: number;
  nodeLevels: Record<string, number>;
  spentSkillPoints: number;
  recentPointTransactions?: SkillPointTransaction[];
  recentTransactions?: SkillPointTransaction[];
}): ConstellationProgressSummary => {
  const milestonesCount =
    typeof params.claimedMilestonesCount === 'number'
      ? params.claimedMilestonesCount
      : Array.isArray(params.claimedMilestoneIds)
      ? params.claimedMilestoneIds.length
      : 0;

  const { earnedSkillPoints, breakdown } = computeAuthoritativeSkillPointSources({
    attributes: params.attributes,
    claimedMilestonesCount: milestonesCount,
    verifiedExternalBonusCount: params.verifiedExternalBonusCount,
    legacyPreservedSkillPoints: params.legacyPreservedSkillPoints,
    purchasedSkillPoints: params.purchasedSkillPoints,
  });

  const safeSpent = Math.max(0, Math.floor(params.spentSkillPoints || 0));
  const availableSkillPoints = Math.max(0, earnedSkillPoints - safeSpent);

  const sanitizedNodeLevels: Record<string, number> = {};
  for (const node of CONSTELLATION_NODES) {
    const lv = Math.max(0, Math.min(node.maxLevel, Math.floor(params.nodeLevels[node.id] || 0)));
    if (lv > 0) sanitizedNodeLevels[node.id] = lv;
  }

  let unlockedNodeCount = 0;
  let totalRanksEarned = 0;
  let totalPossibleRanks = 0;

  const branchProgress = {} as Record<ConstellationBranchId, ConstellationBranchProgress>;
  for (const branch of CONSTELLATION_BRANCHES) {
    const nodes = CONSTELLATION_NODES.filter(n => n.branchId === branch.id);
    const unlockedCount = nodes.filter(n => (sanitizedNodeLevels[n.id] || 0) >= 1).length;
    const currentRanks = nodes.reduce((s, n) => s + (sanitizedNodeLevels[n.id] || 0), 0);
    const maxRanks = nodes.reduce((s, n) => s + n.maxLevel, 0);
    const milestoneNode = nodes.find(n => n.isMilestone);
    const milestoneCompleted = milestoneNode
      ? (sanitizedNodeLevels[milestoneNode.id] || 0) >= 1
      : false;

    unlockedNodeCount += unlockedCount;
    totalRanksEarned += currentRanks;
    totalPossibleRanks += maxRanks;

    branchProgress[branch.id] = {
      unlockedCount,
      totalCount: nodes.length,
      currentRanks,
      earnedRanks: currentRanks,
      maxRanks,
      completionPercent: maxRanks > 0 ? Math.round((currentRanks / maxRanks) * 100) : 0,
      milestoneCompleted,
      milestoneUnlocked: milestoneCompleted,
    };
  }

  const txs = (params.recentPointTransactions || params.recentTransactions || []).slice(0, 30);

  return {
    earnedSkillPoints,
    spentSkillPoints: safeSpent,
    availableSkillPoints,
    unlockedNodeCount,
    totalNodeCount: CONSTELLATION_NODES.length,
    totalRanksEarned,
    totalPossibleRanks,
    pointSourcesBreakdown: breakdown,
    nodeLevels: sanitizedNodeLevels,
    branchProgress,
    recentPointTransactions: txs,
    recentTransactions: txs,
  };
};
