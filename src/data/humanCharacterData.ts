import type {
  CharacterAppearance,
  HumanAvatarConfig,
  HumanBodyProportions,
  HumanFacePresetId,
  HumanGenderPresentation,
  HumanHairStyleId,
  HumanSkinToneId,
  HumanStarterPreset,
  ModernClothingCategory,
  ModernEquipmentItemDef,
  PlayableHeroId,
} from '../types/game';

export const HUMAN_PROPORTION_LIMITS = {
  heightScale: { min: 0.9, max: 1.12, default: 1.0 },
  buildScale: { min: 0.88, max: 1.16, default: 1.0 },
  athleticismScale: { min: 0.85, max: 1.18, default: 1.0 },
} as const;

export const clampHumanProportions = (
  input?: Partial<HumanBodyProportions> | null
): HumanBodyProportions => {
  const clamp = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
  };
  return {
    heightScale: clamp(
      input?.heightScale,
      HUMAN_PROPORTION_LIMITS.heightScale.min,
      HUMAN_PROPORTION_LIMITS.heightScale.max,
      HUMAN_PROPORTION_LIMITS.heightScale.default
    ),
    buildScale: clamp(
      input?.buildScale,
      HUMAN_PROPORTION_LIMITS.buildScale.min,
      HUMAN_PROPORTION_LIMITS.buildScale.max,
      HUMAN_PROPORTION_LIMITS.buildScale.default
    ),
    athleticismScale: clamp(
      input?.athleticismScale,
      HUMAN_PROPORTION_LIMITS.athleticismScale.min,
      HUMAN_PROPORTION_LIMITS.athleticismScale.max,
      HUMAN_PROPORTION_LIMITS.athleticismScale.default
    ),
  };
};

export interface SkinToneSwatch {
  id: HumanSkinToneId;
  label: string;
  baseHex: string;
  shadowHex: string;
  lipHex: string;
}

export const HUMAN_SKIN_TONES: SkinToneSwatch[] = [
  { id: 'porcelain', label: 'Porcelain', baseHex: '#F3D2C1', shadowHex: '#D8A790', lipHex: '#C78079' },
  { id: 'ivory', label: 'Ivory Warm', baseHex: '#E9C1A7', shadowHex: '#CA9679', lipHex: '#BD756D' },
  { id: 'warm_sand', label: 'Warm Sand', baseHex: '#DBA986', shadowHex: '#B67D58', lipHex: '#AD6962' },
  { id: 'olive', label: 'Olive Tan', baseHex: '#C9966E', shadowHex: '#A26B45', lipHex: '#9C5C54' },
  { id: 'caramel', label: 'Caramel', baseHex: '#B57B52', shadowHex: '#8E5431', lipHex: '#8E4F49' },
  { id: 'bronze', label: 'Bronze', baseHex: '#9C623E', shadowHex: '#774223', lipHex: '#7E433E' },
  { id: 'umber', label: 'Deep Umber', baseHex: '#7A492C', shadowHex: '#593019', lipHex: '#693734' },
  { id: 'espresso', label: 'Espresso', baseHex: '#54311E', shadowHex: '#3A1E10', lipHex: '#4F2826' },
];

export interface FacePresetMeta {
  id: HumanFacePresetId;
  label: string;
  description: string;
  jawWidth: number;
  cheekProminence: number;
  browStrength: number;
  eyeScale: number;
  lipFullness: number;
}

export const HUMAN_FACE_PRESETS: FacePresetMeta[] = [
  {
    id: 'athletic_balanced',
    label: 'Balanced Athletic',
    description: 'Clean symmetry with medium jawline and relaxed brow.',
    jawWidth: 1.0,
    cheekProminence: 1.0,
    browStrength: 1.0,
    eyeScale: 1.0,
    lipFullness: 1.0,
  },
  {
    id: 'sharp_jaw',
    label: 'Defined Jawline',
    description: 'Angular lower jaw and sculpted cheekbones.',
    jawWidth: 1.07,
    cheekProminence: 1.05,
    browStrength: 1.06,
    eyeScale: 0.96,
    lipFullness: 0.96,
  },
  {
    id: 'soft_oval',
    label: 'Soft Oval',
    description: 'Gentle chin taper with balanced natural contours.',
    jawWidth: 0.92,
    cheekProminence: 1.0,
    browStrength: 0.9,
    eyeScale: 1.05,
    lipFullness: 1.05,
  },
  {
    id: 'sculpted_cheek',
    label: 'Sculpted Cheek',
    description: 'High cheekbones and streamlined athletic profile.',
    jawWidth: 0.96,
    cheekProminence: 1.1,
    browStrength: 0.98,
    eyeScale: 1.04,
    lipFullness: 1.04,
  },
  {
    id: 'strong_brow',
    label: 'Strong Brow',
    description: 'Broad bridge, steady gaze, and grounded chin.',
    jawWidth: 1.09,
    cheekProminence: 0.98,
    browStrength: 1.12,
    eyeScale: 0.95,
    lipFullness: 0.98,
  },
  {
    id: 'bright_eyes',
    label: 'Expressive Focus',
    description: 'Open gaze with warm cheekbones and lively poise.',
    jawWidth: 0.95,
    cheekProminence: 1.04,
    browStrength: 0.92,
    eyeScale: 1.09,
    lipFullness: 1.06,
  },
];

export interface HairStyleMeta {
  id: HumanHairStyleId;
  label: string;
  description: string;
}

export const HUMAN_HAIRSTYLES: HairStyleMeta[] = [
  { id: 'fade_short', label: 'Tapered Crop Fade', description: 'Clean gym-ready short fade with textured top.' },
  { id: 'textured_quiff', label: 'Textured Quiff', description: 'Modern swept volume with sharp temple taper.' },
  { id: 'buzz_clean', label: 'Clean Buzz Cut', description: 'Low-profile precision crop built for high-output movement.' },
  { id: 'sleek_bob', label: 'Sleek Athletic Bob', description: 'Clean-parted mid cut framing the jawline.' },
  { id: 'high_ponytail', label: 'High Performance Ponytail', description: 'Secured top tie with natural dynamic swing.' },
  { id: 'athletic_bun', label: 'Top Knot Bun', description: 'Secured high bun built for training and mobility.' },
  { id: 'wavy_medium', label: 'Layered Waves', description: 'Natural medium-length volume with swept front.' },
  { id: 'braided_locs', label: 'Braided Locs', description: 'Structured multi-strand locs styled back for motion.' },
];

export const HUMAN_HAIR_COLORS: Array<{ id: string; label: string; hex: string }> = [
  { id: 'obsidian', label: 'Jet Black', hex: '#17191F' },
  { id: 'espresso', label: 'Dark Espresso', hex: '#2B201B' },
  { id: 'chestnut', label: 'Chestnut Brown', hex: '#4B3224' },
  { id: 'auburn', label: 'Auburn', hex: '#763B29' },
  { id: 'honey', label: 'Warm Blonde', hex: '#B98D54' },
  { id: 'platinum', label: 'Platinum Silver', hex: '#CFD6DF' },
  { id: 'cyan_streak', label: 'Cyber Cyan', hex: '#00C8E6' },
  { id: 'magenta_tint', label: 'Neon Magenta', hex: '#D93B8F' },
];

export const HUMAN_EYE_COLORS: Array<{ id: string; label: string; hex: string }> = [
  { id: 'dark_brown', label: 'Dark Brown', hex: '#38251A' },
  { id: 'hazel', label: 'Hazel', hex: '#6F5832' },
  { id: 'amber', label: 'Warm Amber', hex: '#9A6B2F' },
  { id: 'steel_blue', label: 'Steel Blue', hex: '#3C7BA6' },
  { id: 'emerald', label: 'Forest Green', hex: '#367A5B' },
  { id: 'ice_cyan', label: 'Electric Cyan', hex: '#00C9E0' },
];

export const MODERN_EQUIPMENT_CATALOG: ModernEquipmentItemDef[] = [
  // TOPS
  {
    id: 'top_perf_tee',
    category: 'top',
    name: 'Apex Performance Tee',
    description: 'Breathable athletic knit crew tee with subtle cyan seam trim.',
    rarity: 'Common',
    primaryHex: '#15202B',
    secondaryHex: '#0B1018',
    accentHex: '#00E5FF',
    meshStyle: 'tee',
    starter: true,
  },
  {
    id: 'top_compression_cyan',
    category: 'top',
    name: 'Pulse Compression Top',
    description: 'Second-skin training top with ergonomic shoulder paneling.',
    rarity: 'Common',
    primaryHex: '#0E1520',
    secondaryHex: '#1C2935',
    accentHex: '#00E5FF',
    meshStyle: 'compression',
    starter: true,
  },
  {
    id: 'top_pullover_hoodie',
    category: 'top',
    name: 'Nightline Tech Hoodie',
    description: 'Lightweight performance fleece pullover with structured collar.',
    rarity: 'Common',
    primaryHex: '#1B2430',
    secondaryHex: '#0D1219',
    accentHex: '#A3AFBF',
    meshStyle: 'hoodie',
    starter: true,
  },
  {
    id: 'top_lime_mesh',
    category: 'top',
    name: 'Velocity Mesh Tank',
    description: 'Sleeveless ventilated training top built for tempo and sprint sets.',
    rarity: 'Common',
    primaryHex: '#101822',
    secondaryHex: '#1B2836',
    accentHex: '#A3FF12',
    meshStyle: 'tank',
    starter: true,
  },
  {
    id: 'top_obsidian_pro',
    category: 'top',
    name: 'Carbon Pro Seamless Jersey',
    description: 'Matte carbon compression jersey with luminous magenta chest vector.',
    rarity: 'Rare',
    primaryHex: '#0B0F17',
    secondaryHex: '#192434',
    accentHex: '#FF3CAC',
    meshStyle: 'compression',
    starter: false,
    priceGold: 120,
  },
  {
    id: 'top_neon_tank',
    category: 'top',
    name: 'Solar Stride Singlet',
    description: 'Ultra-light marathon singlet accented in gold amber and slate.',
    rarity: 'Epic',
    primaryHex: '#131C27',
    secondaryHex: '#080B10',
    accentHex: '#FFB547',
    meshStyle: 'tank',
    starter: false,
    priceGold: 180,
  },

  // JACKETS
  {
    id: 'jacket_none',
    category: 'jacket',
    name: 'No Outer Layer',
    description: 'Show your primary training top cleanly.',
    rarity: 'Common',
    primaryHex: '#0B1018',
    secondaryHex: '#050609',
    accentHex: '#A3AFBF',
    meshStyle: 'none',
    starter: true,
  },
  {
    id: 'jacket_track_shell',
    category: 'jacket',
    name: 'Strider Track Jacket',
    description: 'Tailored open-zip track shell with reflective cyan collar piping.',
    rarity: 'Common',
    primaryHex: '#111A24',
    secondaryHex: '#0A1017',
    accentHex: '#00E5FF',
    meshStyle: 'track',
    starter: true,
  },
  {
    id: 'jacket_tech_bomber',
    category: 'jacket',
    name: 'Vanguard Tech Bomber',
    description: 'Structured matte-slate athletic bomber with articulated sleeves.',
    rarity: 'Rare',
    primaryHex: '#17212E',
    secondaryHex: '#0B1018',
    accentHex: '#FFB547',
    meshStyle: 'bomber',
    starter: false,
    priceGold: 160,
  },
  {
    id: 'jacket_apex_windbreaker',
    category: 'jacket',
    name: 'Neon Cyber Windbreaker',
    description: 'Weather-sealed street performance shell with dual neon piping.',
    rarity: 'Epic',
    primaryHex: '#0D131D',
    secondaryHex: '#1D2B3D',
    accentHex: '#FF3CAC',
    meshStyle: 'windbreaker',
    starter: false,
    priceGold: 240,
  },

  // BOTTOMS
  {
    id: 'bottom_joggers_slate',
    category: 'bottom',
    name: 'Tapered Studio Joggers',
    description: 'Fitted athletic fleece joggers with ribbed ankle cuffs.',
    rarity: 'Common',
    primaryHex: '#11161F',
    secondaryHex: '#090C12',
    accentHex: '#00E5FF',
    meshStyle: 'joggers',
    starter: true,
  },
  {
    id: 'bottom_shorts_sprint',
    category: 'bottom',
    name: 'Aero Sprint Shorts',
    description: 'Split-hem running shorts engineered for unrestricted stride.',
    rarity: 'Common',
    primaryHex: '#141B26',
    secondaryHex: '#090D14',
    accentHex: '#A3FF12',
    meshStyle: 'shorts',
    starter: true,
  },
  {
    id: 'bottom_leggings_pro',
    category: 'bottom',
    name: 'Kinetic Compression Tights',
    description: 'Full-length high-compression performance tights.',
    rarity: 'Common',
    primaryHex: '#0E131B',
    secondaryHex: '#182230',
    accentHex: '#FF3CAC',
    meshStyle: 'leggings',
    starter: true,
  },
  {
    id: 'bottom_track_pants',
    category: 'bottom',
    name: 'Apex Side-Stripe Track Pants',
    description: 'Crisp athletic track pants with luminous side vector tape.',
    rarity: 'Rare',
    primaryHex: '#101823',
    secondaryHex: '#080C13',
    accentHex: '#00E5FF',
    meshStyle: 'track_pants',
    starter: false,
    priceGold: 130,
  },

  // SHOES
  {
    id: 'shoes_carbon_runner',
    category: 'shoes',
    name: 'Carbon Knit Runners',
    description: 'Responsive foam-midsole running shoes in matte obsidian and cyan.',
    rarity: 'Common',
    primaryHex: '#161E29',
    secondaryHex: '#E8EDF5',
    accentHex: '#00E5FF',
    meshStyle: 'runner',
    starter: true,
  },
  {
    id: 'shoes_neon_sprint',
    category: 'shoes',
    name: 'Volt Tempo Trainers',
    description: 'Lightweight sprint trainers with electric-lime heel counters.',
    rarity: 'Common',
    primaryHex: '#121821',
    secondaryHex: '#DCE5EC',
    accentHex: '#A3FF12',
    meshStyle: 'runner',
    starter: true,
  },
  {
    id: 'shoes_hightop_trainer',
    category: 'shoes',
    name: 'Studio High-Top Trainers',
    description: 'Supportive ankle-lock training shoes built for heavy lifts.',
    rarity: 'Rare',
    primaryHex: '#1B222D',
    secondaryHex: '#EAEFF6',
    accentHex: '#FFB547',
    meshStyle: 'hightop',
    starter: false,
    priceGold: 140,
  },
  {
    id: 'shoes_stealth_knit',
    category: 'shoes',
    name: 'Stealth Magenta Racers',
    description: 'Aerodynamic knit road racers with magenta energy return pods.',
    rarity: 'Epic',
    primaryHex: '#0B0F17',
    secondaryHex: '#CBD4E1',
    accentHex: '#FF3CAC',
    meshStyle: 'runner',
    starter: false,
    priceGold: 210,
  },

  // GLOVES
  {
    id: 'gloves_none',
    category: 'gloves',
    name: 'Bare Hands',
    description: 'Natural bare hand posture with zero wraps.',
    rarity: 'Common',
    primaryHex: '#111A24',
    secondaryHex: '#050609',
    accentHex: '#A3AFBF',
    meshStyle: 'none',
    starter: true,
  },
  {
    id: 'gloves_fingerless_lift',
    category: 'gloves',
    name: 'Grip Lifting Gloves',
    description: 'Padded fingerless gym gloves with wrist lock strap.',
    rarity: 'Common',
    primaryHex: '#141B24',
    secondaryHex: '#0A0E14',
    accentHex: '#00E5FF',
    meshStyle: 'fingerless',
    starter: true,
  },
  {
    id: 'gloves_hand_wraps',
    category: 'gloves',
    name: 'Shadowbox Hand Wraps',
    description: 'Wrapped training knuckles built for bag work and conditioning.',
    rarity: 'Rare',
    primaryHex: '#18212C',
    secondaryHex: '#0C1118',
    accentHex: '#FF3CAC',
    meshStyle: 'wraps',
    starter: false,
    priceGold: 110,
  },
  {
    id: 'gloves_aero_grip',
    category: 'gloves',
    name: 'Aero Thermal Gloves',
    description: 'Full-finger breathable cold-weather running gloves.',
    rarity: 'Rare',
    primaryHex: '#111923',
    secondaryHex: '#0B1018',
    accentHex: '#A3FF12',
    meshStyle: 'full',
    starter: false,
    priceGold: 135,
  },

  // ACCESSORIES
  {
    id: 'acc_smartwatch_cyan',
    category: 'accessory',
    name: 'Pulse Biometric Watch',
    description: 'Sleek fitness smartwatch displaying real-time cyan telemetry.',
    rarity: 'Common',
    primaryHex: '#0E141C',
    secondaryHex: '#1C2935',
    accentHex: '#00E5FF',
    meshStyle: 'smartwatch',
    starter: true,
  },
  {
    id: 'acc_wristband_neon',
    category: 'accessory',
    name: 'Performance Wristband',
    description: 'Knit athletic wrist sweatband accented in electric lime.',
    rarity: 'Common',
    primaryHex: '#15202B',
    secondaryHex: '#0B1018',
    accentHex: '#A3FF12',
    meshStyle: 'wristband',
    starter: true,
  },
  {
    id: 'acc_headphones_studio',
    category: 'accessory',
    name: 'Aero Over-Ear Headphones',
    description: 'Wireless noise-canceling studio headphones with soft ear cushions.',
    rarity: 'Common',
    primaryHex: '#161D28',
    secondaryHex: '#273344',
    accentHex: '#00E5FF',
    meshStyle: 'headphones',
    starter: true,
  },
  {
    id: 'acc_visor_shades',
    category: 'accessory',
    name: 'Velocity Sport Sunglasses',
    description: 'Wraparound tinted running shades with anti-glare frame.',
    rarity: 'Rare',
    primaryHex: '#0E141E',
    secondaryHex: '#1C2935',
    accentHex: '#00E5FF',
    meshStyle: 'glasses',
    starter: false,
    priceGold: 145,
  },
  {
    id: 'acc_headband_pro',
    category: 'accessory',
    name: 'Stealth Training Headband',
    description: 'Low-profile moisture-wicking athletic headband.',
    rarity: 'Rare',
    primaryHex: '#131B26',
    secondaryHex: '#0B1018',
    accentHex: '#FFB547',
    meshStyle: 'headband',
    starter: false,
    priceGold: 95,
  },
];

export const HUMAN_STARTER_PRESETS: HumanStarterPreset[] = [
  {
    id: 'marcus_vance',
    mappedHeroId: 'fallen_knight',
    name: 'Marcus Vance',
    tagline: 'Strength & Conditioning Specialist',
    focusLabel: 'Strength',
    bio: 'Grounded functional athlete focused on progressive strength sets, posture control, and daily discipline.',
    config: {
      presetId: 'marcus_vance',
      genderPresentation: 'masculine',
      skinToneId: 'bronze',
      facePresetId: 'strong_brow',
      hairStyleId: 'fade_short',
      hairColorHex: '#17191F',
      eyeColorHex: '#38251A',
      proportions: { heightScale: 1.03, buildScale: 1.06, athleticismScale: 1.08 },
      topId: 'top_compression_cyan',
      bottomId: 'bottom_joggers_slate',
      shoesId: 'shoes_carbon_runner',
      jacketId: 'jacket_none',
      glovesId: 'gloves_fingerless_lift',
      accessoryIds: ['acc_smartwatch_cyan'],
      accentHex: '#00E5FF',
    },
  },
  {
    id: 'aria_chen',
    mappedHeroId: 'shadowblade',
    name: 'Aria Chen',
    tagline: 'Speed & HIIT Performer',
    focusLabel: 'Agility',
    bio: 'Explosive interval sprinter balancing high-tempo conditioning, core stability, and active recovery.',
    config: {
      presetId: 'aria_chen',
      genderPresentation: 'feminine',
      skinToneId: 'warm_sand',
      facePresetId: 'sculpted_cheek',
      hairStyleId: 'high_ponytail',
      hairColorHex: '#17191F',
      eyeColorHex: '#38251A',
      proportions: { heightScale: 0.97, buildScale: 0.94, athleticismScale: 1.04 },
      topId: 'top_perf_tee',
      bottomId: 'bottom_leggings_pro',
      shoesId: 'shoes_neon_sprint',
      jacketId: 'jacket_track_shell',
      glovesId: 'gloves_none',
      accessoryIds: ['acc_headphones_studio', 'acc_smartwatch_cyan'],
      accentHex: '#FF3CAC',
    },
  },
  {
    id: 'kenji_sato',
    mappedHeroId: 'arcane_mage',
    name: 'Kenji Sato',
    tagline: 'Focus, Mobility & Mindfulness',
    focusLabel: 'Focus',
    bio: 'Precision movement practitioner combining mobility flows, hydration routines, and calm consistency.',
    config: {
      presetId: 'kenji_sato',
      genderPresentation: 'masculine',
      skinToneId: 'ivory',
      facePresetId: 'athletic_balanced',
      hairStyleId: 'textured_quiff',
      hairColorHex: '#17191F',
      eyeColorHex: '#38251A',
      proportions: { heightScale: 1.0, buildScale: 0.98, athleticismScale: 1.0 },
      topId: 'top_pullover_hoodie',
      bottomId: 'bottom_joggers_slate',
      shoesId: 'shoes_carbon_runner',
      jacketId: 'jacket_none',
      glovesId: 'gloves_none',
      accessoryIds: ['acc_smartwatch_cyan'],
      accentHex: '#00E5FF',
    },
  },
  {
    id: 'zara_okafor',
    mappedHeroId: 'ranger',
    name: 'Zara Okafor',
    tagline: 'Endurance & Outdoor Runner',
    focusLabel: 'Endurance',
    bio: 'Long-distance runner thriving on outdoor mileage, steady pacing, and relentless daily energy.',
    config: {
      presetId: 'zara_okafor',
      genderPresentation: 'feminine',
      skinToneId: 'umber',
      facePresetId: 'bright_eyes',
      hairStyleId: 'braided_locs',
      hairColorHex: '#17191F',
      eyeColorHex: '#38251A',
      proportions: { heightScale: 1.0, buildScale: 0.96, athleticismScale: 1.05 },
      topId: 'top_lime_mesh',
      bottomId: 'bottom_shorts_sprint',
      shoesId: 'shoes_neon_sprint',
      jacketId: 'jacket_none',
      glovesId: 'gloves_none',
      accessoryIds: ['acc_smartwatch_cyan', 'acc_wristband_neon'],
      accentHex: '#A3FF12',
    },
  },
  {
    id: 'lucas_silva',
    mappedHeroId: 'paladin',
    name: 'Lucas Silva',
    tagline: 'All-Round Athlete & Recovery',
    focusLabel: 'Vitality',
    bio: 'Balanced calisthenics athlete pairing steady strength work with sleep hygiene and whole-food nutrition.',
    config: {
      presetId: 'lucas_silva',
      genderPresentation: 'masculine',
      skinToneId: 'olive',
      facePresetId: 'sharp_jaw',
      hairStyleId: 'wavy_medium',
      hairColorHex: '#2B201B',
      eyeColorHex: '#6F5832',
      proportions: { heightScale: 1.02, buildScale: 1.03, athleticismScale: 1.04 },
      topId: 'top_perf_tee',
      bottomId: 'bottom_joggers_slate',
      shoesId: 'shoes_carbon_runner',
      jacketId: 'jacket_track_shell',
      glovesId: 'gloves_none',
      accessoryIds: ['acc_wristband_neon'],
      accentHex: '#FFB547',
    },
  },
];

export const getStarterPresetById = (presetId?: string | null): HumanStarterPreset => {
  const byId = HUMAN_STARTER_PRESETS.find(p => p.id === presetId || p.mappedHeroId === presetId);
  return byId || HUMAN_STARTER_PRESETS[0];
};

export const getStarterPresetForHero = (
  heroId?: PlayableHeroId | string | null,
  characterClass?: string | null
): HumanStarterPreset => {
  if (heroId) {
    const matched = HUMAN_STARTER_PRESETS.find(
      p => p.mappedHeroId === heroId || p.id === heroId
    );
    if (matched) return matched;
  }
  switch (characterClass) {
    case 'Mage':
      return HUMAN_STARTER_PRESETS[2];
    case 'Ranger':
      return HUMAN_STARTER_PRESETS[3];
    case 'Guardian':
      return HUMAN_STARTER_PRESETS[4];
    case 'Warrior':
    default:
      return HUMAN_STARTER_PRESETS[0];
  }
};

export const getModernEquipmentById = (
  id: string | null | undefined,
  category?: ModernClothingCategory
): ModernEquipmentItemDef | undefined => {
  if (!id) return undefined;
  return MODERN_EQUIPMENT_CATALOG.find(
    item => item.id === id && (!category || item.category === category)
  );
};

export const getSkinToneSwatch = (id?: string | null): SkinToneSwatch =>
  HUMAN_SKIN_TONES.find(s => s.id === id) || HUMAN_SKIN_TONES[2];

export const getFacePresetMeta = (id?: string | null): FacePresetMeta =>
  HUMAN_FACE_PRESETS.find(f => f.id === id) || HUMAN_FACE_PRESETS[0];

const LEGACY_HAIR_MAP: Record<string, HumanHairStyleId> = {
  hair_warden_crest: 'fade_short',
  hair_gale_braids: 'braided_locs',
  hair_sovereign_plume: 'wavy_medium',
  hair_astral_crown: 'high_ponytail',
};

const LEGACY_OUTFIT_MAP: Record<string, { topId?: string; jacketId?: string | null }> = {
  outfit_novice_tunic: { topId: 'top_perf_tee', jacketId: 'jacket_none' },
  outfit_vanguard_brigandine: { topId: 'top_compression_cyan', jacketId: 'jacket_tech_bomber' },
  outfit_arcane_vestments: { topId: 'top_pullover_hoodie', jacketId: 'jacket_none' },
  outfit_sun_citadel_plate: { topId: 'top_compression_cyan', jacketId: 'jacket_track_shell' },
  outfit_celestial_paragon: { topId: 'top_obsidian_pro', jacketId: 'jacket_apex_windbreaker' },
  outfit_emerald_strider: { topId: 'top_lime_mesh', jacketId: 'jacket_none' },
  outfit_astral_warden: { topId: 'top_perf_tee', jacketId: 'jacket_track_shell' },
};

const sanitizeHexColor = (val: unknown, fallback: string): string => {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim().toUpperCase();
  }
  return fallback;
};

/**
 * Resolves any stored CharacterAppearance (including legacy medieval cosmetics or missing human payload)
 * into a complete, valid HumanAvatarConfig with zero broken defaults.
 */
export const resolveHumanAvatarConfig = (
  appearance?: CharacterAppearance | null,
  heroId?: PlayableHeroId | string | null,
  characterClass?: string | null
): HumanAvatarConfig => {
  const preset = getStarterPresetForHero(
    appearance?.human?.presetId || heroId,
    characterClass
  );
  const base = preset.config;
  const raw = appearance?.human;

  const genderPresentation: HumanGenderPresentation =
    raw?.genderPresentation === 'masculine' ||
    raw?.genderPresentation === 'feminine' ||
    raw?.genderPresentation === 'neutral'
      ? raw.genderPresentation
      : base.genderPresentation;

  const skinToneId: HumanSkinToneId = HUMAN_SKIN_TONES.some(s => s.id === raw?.skinToneId)
    ? (raw!.skinToneId as HumanSkinToneId)
    : base.skinToneId;

  const facePresetId: HumanFacePresetId = HUMAN_FACE_PRESETS.some(f => f.id === raw?.facePresetId)
    ? (raw!.facePresetId as HumanFacePresetId)
    : base.facePresetId;

  const legacyHair = appearance?.hairstyleId ? LEGACY_HAIR_MAP[appearance.hairstyleId] : undefined;
  const hairStyleId: HumanHairStyleId = HUMAN_HAIRSTYLES.some(h => h.id === raw?.hairStyleId)
    ? (raw!.hairStyleId as HumanHairStyleId)
    : legacyHair || base.hairStyleId;

  const legacyOutfit = appearance?.outfitId ? LEGACY_OUTFIT_MAP[appearance.outfitId] : undefined;

  const topId = getModernEquipmentById(raw?.topId, 'top')?.id || legacyOutfit?.topId || base.topId;
  const bottomId = getModernEquipmentById(raw?.bottomId, 'bottom')?.id || base.bottomId;
  const shoesId = getModernEquipmentById(raw?.shoesId, 'shoes')?.id || base.shoesId;
  const jacketId =
    raw?.jacketId === null
      ? 'jacket_none'
      : getModernEquipmentById(raw?.jacketId, 'jacket')?.id ||
        legacyOutfit?.jacketId ||
        base.jacketId ||
        'jacket_none';
  const glovesId =
    raw?.glovesId === null
      ? 'gloves_none'
      : getModernEquipmentById(raw?.glovesId, 'gloves')?.id || base.glovesId || 'gloves_none';

  const accessoryIds = Array.isArray(raw?.accessoryIds)
    ? Array.from(
        new Set(
          raw!.accessoryIds.filter(id => Boolean(getModernEquipmentById(id, 'accessory')))
        )
      )
    : [...base.accessoryIds];

  return {
    presetId: preset.id,
    genderPresentation,
    skinToneId,
    facePresetId,
    hairStyleId,
    hairColorHex: sanitizeHexColor(raw?.hairColorHex, base.hairColorHex),
    eyeColorHex: sanitizeHexColor(raw?.eyeColorHex, base.eyeColorHex),
    proportions: clampHumanProportions(raw?.proportions || base.proportions),
    topId,
    bottomId,
    shoesId,
    jacketId,
    glovesId,
    accessoryIds,
    accentHex: sanitizeHexColor(raw?.accentHex, base.accentHex || '#00E5FF'),
  };
};
