import { ItemRarity } from '../types/game';

export interface RarityVisualStyle {
  tierIndex: number;
  label: string;
  shortTag: string;
  isBeyondMythic: boolean;
  border: string;
  ringClass: string;
  badge: string;
  text: string;
  accentHex: string;
  secondaryHex: string;
  cardGlow: string;
  pipActive: string;
  orb: string;
  frameAnimationClass: string;
  unlockTierHint: string;
}

export const RARITY_ORDER: ItemRarity[] = [
  'Common',
  'Uncommon',
  'Rare',
  'Epic',
  'Legendary',
  'Mythic',
  'Ascendant',
  'Divine',
  'Celestial',
  'Eternal',
];

export const RARITY_STYLE_MAP: Record<ItemRarity, RarityVisualStyle> = {
  Common: {
    tierIndex: 1,
    label: 'Common',
    shortTag: 'I',
    isBeyondMythic: false,
    border: 'border-[#687586]/50',
    ringClass: '',
    badge: 'bg-[#0B1018] text-[#A3AFBF] border border-[#1C2935]',
    text: 'text-[#A3AFBF]',
    accentHex: '#A3AFBF',
    secondaryHex: '#687586',
    cardGlow: 'shadow-black/75',
    pipActive: 'bg-[#A3AFBF] border-[#F5F7FA] text-[#050609]',
    orb: 'bg-[#A3AFBF]/20',
    frameAnimationClass: '',
    unlockTierHint: 'Starter / Base Gear',
  },
  Uncommon: {
    tierIndex: 2,
    label: 'Uncommon',
    shortTag: 'II',
    isBeyondMythic: false,
    border: 'border-[#A3FF12]/65',
    ringClass: '',
    badge: 'bg-[#0B1018] text-[#A3FF12] border border-[#A3FF12]/55',
    text: 'text-[#A3FF12]',
    accentHex: '#A3FF12',
    secondaryHex: '#00E5FF',
    cardGlow: 'shadow-[#A3FF12]/15',
    pipActive: 'bg-[#A3FF12] border-[#A3FF12] text-[#050609]',
    orb: 'bg-[#A3FF12]/25',
    frameAnimationClass: '',
    unlockTierHint: 'Standard Missions & Training',
  },
  Rare: {
    tierIndex: 3,
    label: 'Rare',
    shortTag: 'III',
    isBeyondMythic: false,
    border: 'border-[#00E5FF]/70',
    ringClass: 'ring-1 ring-[#00E5FF]/30',
    badge: 'bg-[#0B1018] text-[#00E5FF] border border-[#00E5FF]/60',
    text: 'text-[#00E5FF]',
    accentHex: '#00E5FF',
    secondaryHex: '#A3FF12',
    cardGlow: 'shadow-[#00E5FF]/20',
    pipActive: 'bg-[#00E5FF] border-[#00E5FF] text-[#050609]',
    orb: 'bg-[#00E5FF]/25',
    frameAnimationClass: '',
    unlockTierHint: 'Performance Trials',
  },
  Epic: {
    tierIndex: 4,
    label: 'Epic',
    shortTag: 'IV',
    isBeyondMythic: false,
    border: 'border-[#00E5FF]/90',
    ringClass: 'ring-1 ring-[#00E5FF]/45',
    badge: 'bg-[#111A24] text-[#00E5FF] border border-[#00E5FF]/75',
    text: 'text-[#00E5FF]',
    accentHex: '#00E5FF',
    secondaryHex: '#FF3CAC',
    cardGlow: 'shadow-[#00E5FF]/28',
    pipActive: 'bg-[#00E5FF] border-[#F5F7FA] text-[#050609]',
    orb: 'bg-[#00E5FF]/30',
    frameAnimationClass: '',
    unlockTierHint: 'High-Tier Progression',
  },
  Legendary: {
    tierIndex: 5,
    label: 'Legendary',
    shortTag: 'V',
    isBeyondMythic: false,
    border: 'border-[#FFB547]/90',
    ringClass: 'ring-1 ring-[#FFB547]/45 shadow-[0_0_20px_rgba(255,181,71,0.22)]',
    badge: 'bg-[#111A24] text-[#FFB547] border border-[#FFB547]/80',
    text: 'text-[#FFB547]',
    accentHex: '#FFB547',
    secondaryHex: '#00E5FF',
    cardGlow: 'shadow-[#FFB547]/25',
    pipActive: 'bg-[#FFB547] border-[#FFB547] text-[#050609]',
    orb: 'bg-[#FFB547]/30',
    frameAnimationClass: '',
    unlockTierHint: 'Elite Directives & High Mastery',
  },
  Mythic: {
    tierIndex: 6,
    label: 'Mythic',
    shortTag: 'VI',
    isBeyondMythic: false,
    border: 'border-[#FF5263]/90',
    ringClass: 'ring-2 ring-[#FF5263]/40 shadow-[0_0_22px_rgba(255,82,99,0.24)]',
    badge: 'bg-[#111A24] text-[#FF5263] border border-[#FF5263]/80',
    text: 'text-[#FF5263]',
    accentHex: '#FF5263',
    secondaryHex: '#FFB547',
    cardGlow: 'shadow-[#FF5263]/30',
    pipActive: 'bg-[#FF5263] border-[#FF5263] text-[#050609]',
    orb: 'bg-[#FF5263]/30',
    frameAnimationClass: '',
    unlockTierHint: 'Apex Trials & Evolution',
  },
  Ascendant: {
    tierIndex: 7,
    label: 'Ascendant',
    shortTag: 'VII · SYNC',
    isBeyondMythic: true,
    border: 'border-[#00E5FF]',
    ringClass: 'ring-2 ring-[#00E5FF]/50 shadow-[0_0_22px_rgba(0,229,255,0.28)]',
    badge: 'bg-[#111A24] text-[#00E5FF] border border-[#00E5FF]/90',
    text: 'text-[#00E5FF]',
    accentHex: '#00E5FF',
    secondaryHex: '#A3FF12',
    cardGlow: 'shadow-[#00E5FF]/30',
    pipActive: 'bg-[#00E5FF] border-[#F5F7FA] text-[#050609]',
    orb: 'bg-[#00E5FF]/35',
    frameAnimationClass: 'animate-ascendant-pulse',
    unlockTierHint: 'System Evolution Only',
  },
  Divine: {
    tierIndex: 8,
    label: 'Divine',
    shortTag: 'VIII · OVERDRIVE',
    isBeyondMythic: true,
    border: 'border-[#FFB547]',
    ringClass: 'ring-2 ring-[#FFB547]/55 shadow-[0_0_24px_rgba(255,181,71,0.3)]',
    badge: 'bg-[#111A24] text-[#FFB547] border border-[#FFB547]',
    text: 'text-[#FFB547]',
    accentHex: '#FFB547',
    secondaryHex: '#FF3CAC',
    cardGlow: 'shadow-[#FFB547]/35',
    pipActive: 'bg-[#FFB547] border-[#F5F7FA] text-[#050609]',
    orb: 'bg-[#FFB547]/35',
    frameAnimationClass: '',
    unlockTierHint: 'Boss Trials & Peak Ascension',
  },
  Celestial: {
    tierIndex: 9,
    label: 'Celestial',
    shortTag: 'IX · HYPER',
    isBeyondMythic: true,
    border: 'border-[#FF3CAC]',
    ringClass: 'ring-2 ring-[#FF3CAC]/55 shadow-[0_0_24px_rgba(255,60,172,0.32)]',
    badge: 'bg-[#111A24] text-[#FF3CAC] border border-[#FF3CAC]/90',
    text: 'text-[#FF3CAC]',
    accentHex: '#FF3CAC',
    secondaryHex: '#00E5FF',
    cardGlow: 'shadow-[#FF3CAC]/35',
    pipActive: 'bg-[#FF3CAC] border-[#F5F7FA] text-[#050609]',
    orb: 'bg-[#FF3CAC]/35',
    frameAnimationClass: 'animate-celestial-drift',
    unlockTierHint: 'Apex Conquest & Hyper Ascension',
  },
  Eternal: {
    tierIndex: 10,
    label: 'Eternal',
    shortTag: 'X · SINGULARITY',
    isBeyondMythic: true,
    border: 'border-[#FF3CAC]',
    ringClass: 'ring-2 ring-[#00E5FF]/65 shadow-[0_0_28px_rgba(0,229,255,0.38)]',
    badge: 'bg-[#111A24] text-[#FF3CAC] border border-[#FF3CAC]',
    text: 'text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-[#A3FF12] to-[#FF3CAC]',
    accentHex: '#FF3CAC',
    secondaryHex: '#00E5FF',
    cardGlow: 'shadow-[#00E5FF]/40',
    pipActive: 'bg-gradient-to-r from-[#00E5FF] via-[#A3FF12] to-[#FF3CAC] border-[#F5F7FA] text-[#050609]',
    orb: 'bg-[#00E5FF]/35',
    frameAnimationClass: 'animate-eternal-shift',
    unlockTierHint: 'Apex LIFEQUEST Mastery',
  },
};

export const getRarityStyle = (rarity?: string): RarityVisualStyle => {
  if (!rarity) return RARITY_STYLE_MAP.Common;
  if (rarity === 'Mythical') return RARITY_STYLE_MAP.Mythic;
  return RARITY_STYLE_MAP[rarity as ItemRarity] || RARITY_STYLE_MAP.Common;
};

export const isBeyondMythicRarity = (rarity?: string): boolean => {
  return getRarityStyle(rarity).isBeyondMythic;
};

export const getRarityTierIndex = (rarity?: string): number => {
  return getRarityStyle(rarity).tierIndex;
};
