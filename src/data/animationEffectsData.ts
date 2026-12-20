import type {
  AnimationEffectDef,
  AnimationEffectRarity,
  AnimationEffectSlot,
} from '../types/game';

export const ANIMATION_EFFECT_SLOTS: Array<{
  id: AnimationEffectSlot;
  label: string;
  shortLabel: string;
  triggerHint: string;
}> = [
  {
    id: 'character_entrance',
    label: 'Profile & Match Entrance',
    shortLabel: 'Entrance',
    triggerHint: 'Profile & match entry',
  },
  {
    id: 'victory',
    label: 'Victory Pose FX',
    shortLabel: 'Victory',
    triggerHint: 'Workouts, quests & clears',
  },
  {
    id: 'level_up',
    label: 'Level-Up Surge',
    shortLabel: 'Level Up',
    triggerHint: 'On level up',
  },
  {
    id: 'profile_showcase',
    label: 'Profile Showcase',
    shortLabel: 'Showcase',
    triggerHint: 'Profile card frame',
  },
  {
    id: 'match_victory',
    label: 'Match Victory Finisher',
    shortLabel: 'Match Win',
    triggerHint: 'Arena & war wins',
  },
  {
    id: 'xp_gain',
    label: 'XP Gain Particle',
    shortLabel: 'XP Gain',
    triggerHint: 'On XP earned',
  },
  {
    id: 'defeat_effect',
    label: 'Elimination / Reset FX',
    shortLabel: 'Defeat FX',
    triggerHint: 'On match defeat',
  },
];

export const ANIMATION_EFFECTS_CATALOG: AnimationEffectDef[] = [
  // 1. Character Entrance
  {
    id: 'anim_ent_warp_drop',
    name: 'Neon Warp Drop',
    slot: 'character_entrance',
    slotLabel: 'Character Entrance',
    description: 'Cyan rings and light beams on entry.',
    rarity: 'Rare',
    priceGold: 180,
    accentHex: '#00E5FF',
    secondaryHex: '#A3FF12',
    visualPreset: 'warp_drop',
    statAdvantage: false,
  },
  {
    id: 'anim_ent_kinetic_shock',
    name: 'Kinetic Shockwave',
    slot: 'character_entrance',
    slotLabel: 'Character Entrance',
    description: 'Electric lime impact ring on entry.',
    rarity: 'Epic',
    priceGold: 340,
    accentHex: '#A3FF12',
    secondaryHex: '#00E5FF',
    visualPreset: 'kinetic_shock',
    statAdvantage: false,
  },

  // 2. Victory
  {
    id: 'anim_vic_solar_flourish',
    name: 'Solar Zenith Flourish',
    slot: 'victory',
    slotLabel: 'Victory Pose FX',
    description: 'Gold flares on victory.',
    rarity: 'Rare',
    priceGold: 220,
    accentHex: '#FFB547',
    secondaryHex: '#00E5FF',
    visualPreset: 'solar_flourish',
    statAdvantage: false,
  },
  {
    id: 'anim_vic_apex_salute',
    name: 'Apex Champion Crest',
    slot: 'victory',
    slotLabel: 'Victory Pose FX',
    description: 'Neon crest and rotating chevrons.',
    rarity: 'Legendary',
    priceGold: 620,
    accentHex: '#00E5FF',
    secondaryHex: '#FF3CAC',
    visualPreset: 'apex_salute',
    statAdvantage: false,
  },

  // 3. Level-Up
  {
    id: 'anim_lvl_cyan_surge',
    name: 'Cyan Ion Surge',
    slot: 'level_up',
    slotLabel: 'Level-Up Surge',
    description: 'Vertical plasma arcs on level up.',
    rarity: 'Common',
    priceGold: 140,
    accentHex: '#00E5FF',
    secondaryHex: '#F5F7FA',
    visualPreset: 'cyan_surge',
    statAdvantage: false,
  },
  {
    id: 'anim_lvl_ascension_pulse',
    name: 'Apex Ascension Pulse',
    slot: 'level_up',
    slotLabel: 'Level-Up Surge',
    description: 'Shockwaves on every level up.',
    rarity: 'Epic',
    priceGold: 410,
    accentHex: '#A3FF12',
    secondaryHex: '#FFB547',
    visualPreset: 'ascension_pulse',
    statAdvantage: false,
  },

  // 4. Profile Showcase
  {
    id: 'anim_show_holo_orbit',
    name: 'Holo Matrix Orbit',
    slot: 'profile_showcase',
    slotLabel: 'Profile Showcase',
    description: 'Orbital rings around your profile.',
    rarity: 'Rare',
    priceGold: 260,
    accentHex: '#00E5FF',
    secondaryHex: '#A3FF12',
    visualPreset: 'holo_orbit',
    statAdvantage: false,
  },
  {
    id: 'anim_show_quantum_prism',
    name: 'Quantum Prism Field',
    slot: 'profile_showcase',
    slotLabel: 'Profile Showcase',
    description: 'Seasonal prism field for your profile.',
    rarity: 'Mythic',
    priceGold: 980,
    seasonalLimited: true,
    seasonTag: 'Season 1 Limited',
    accentHex: '#FF3CAC',
    secondaryHex: '#00E5FF',
    visualPreset: 'quantum_prism',
    statAdvantage: false,
  },

  // 5. Match Victory
  {
    id: 'anim_mv_emerald_crest',
    name: 'Velocity Finish Crest',
    slot: 'match_victory',
    slotLabel: 'Match Victory Finisher',
    description: 'Lime banner sweep on match wins.',
    rarity: 'Rare',
    priceGold: 290,
    accentHex: '#A3FF12',
    secondaryHex: '#00E5FF',
    visualPreset: 'emerald_crest',
    statAdvantage: false,
  },
  {
    id: 'anim_mv_nova_finisher',
    name: 'Prism Nova Finisher',
    slot: 'match_victory',
    slotLabel: 'Match Victory Finisher',
    description: 'Seasonal prism burst on match win.',
    rarity: 'Legendary',
    priceGold: 740,
    seasonalLimited: true,
    seasonTag: 'Season 1 Limited',
    accentHex: '#FF3CAC',
    secondaryHex: '#FFB547',
    visualPreset: 'nova_finisher',
    statAdvantage: false,
  },

  // 6. XP Gain
  {
    id: 'anim_xp_flux_stream',
    name: 'Flux Particle Stream',
    slot: 'xp_gain',
    slotLabel: 'XP Gain Particle',
    description: 'Neon particles on XP gain.',
    rarity: 'Common',
    priceGold: 120,
    accentHex: '#00E5FF',
    secondaryHex: '#A3FF12',
    visualPreset: 'flux_stream',
    statAdvantage: false,
  },
  {
    id: 'anim_xp_data_cascade',
    name: 'Hyper Data Cascade',
    slot: 'xp_gain',
    slotLabel: 'XP Gain Particle',
    description: 'Seasonal multi-vector XP stream.',
    rarity: 'Epic',
    priceGold: 450,
    seasonalLimited: true,
    seasonTag: 'Season 1 Limited',
    accentHex: '#FFB547',
    secondaryHex: '#00E5FF',
    visualPreset: 'data_cascade',
    statAdvantage: false,
  },

  // 7. Elimination / Defeat Effect
  {
    id: 'anim_def_pixel_dissolve',
    name: 'Digital Pixel Dissolve',
    slot: 'defeat_effect',
    slotLabel: 'Elimination / Reset FX',
    description: 'Pixel grid fade on defeat.',
    rarity: 'Common',
    priceGold: 130,
    accentHex: '#FF3CAC',
    secondaryHex: '#00E5FF',
    visualPreset: 'pixel_dissolve',
    statAdvantage: false,
  },
  {
    id: 'anim_def_circuit_overload',
    name: 'Circuit Overload Glitch',
    slot: 'defeat_effect',
    slotLabel: 'Elimination / Reset FX',
    description: 'Glitch scanline burst on defeat.',
    rarity: 'Epic',
    priceGold: 390,
    accentHex: '#FF5263',
    secondaryHex: '#00E5FF',
    visualPreset: 'circuit_overload',
    statAdvantage: false,
  },
];

export const ANIMATION_RARITIES: AnimationEffectRarity[] = [
  'Common',
  'Rare',
  'Epic',
  'Legendary',
  'Mythic',
];

export const getAnimationEffectById = (id?: string | null): AnimationEffectDef | undefined => {
  if (!id) return undefined;
  return ANIMATION_EFFECTS_CATALOG.find(item => item.id === id);
};

export const createEmptyEquippedAnimations = (): Record<AnimationEffectSlot, string | null> => ({
  character_entrance: null,
  victory: null,
  level_up: null,
  profile_showcase: null,
  match_victory: null,
  xp_gain: null,
  defeat_effect: null,
});
