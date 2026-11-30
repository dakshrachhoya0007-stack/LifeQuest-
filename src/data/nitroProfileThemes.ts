import type {
  NitroAvatarFrameId,
  NitroBannerPresetId,
  NitroProfileConfig,
  NitroProfileThemeId,
} from '../types/game';

export interface NitroThemeMeta {
  id: NitroProfileThemeId;
  name: string;
  subtitle: string;
  rarity: 'Standard' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic';
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  surfaceBg: string;
  borderGradient: string;
  glowRgba: string;
}

export const NITRO_PROFILE_THEMES: Record<NitroProfileThemeId, NitroThemeMeta> = {
  'cyber-night': {
    id: 'cyber-night',
    name: 'Cyberpunk Nightfall',
    subtitle: 'Neon purple & electric cyan cyber-grid',
    rarity: 'Rare',
    primaryHex: '#A855F7',
    secondaryHex: '#00D9FF',
    accentHex: '#38D9F5',
    surfaceBg: 'linear-gradient(155deg, rgba(18, 12, 42, 0.96) 0%, rgba(8, 14, 34, 0.98) 100%)',
    borderGradient: 'linear-gradient(135deg, #A855F7, #1677FF, #00D9FF)',
    glowRgba: '168, 85, 247',
  },
  'nitro-synth': {
    id: 'nitro-synth',
    name: 'Nitro Synthwave',
    subtitle: 'Hyper-violet plasma & neon cobalt aura',
    rarity: 'Epic',
    primaryHex: '#C026D3',
    secondaryHex: '#3B82F6',
    accentHex: '#E879F9',
    surfaceBg: 'linear-gradient(155deg, rgba(28, 10, 48, 0.96) 0%, rgba(10, 14, 38, 0.98) 100%)',
    borderGradient: 'linear-gradient(135deg, #EC4899, #8B5CF6, #00D9FF)',
    glowRgba: '217, 70, 239',
  },
  'crimson-overdrive': {
    id: 'crimson-overdrive',
    name: 'Crimson Overdrive',
    subtitle: 'High-voltage crimson & cyber amber',
    rarity: 'Epic',
    primaryHex: '#F43F5E',
    secondaryHex: '#F59E0B',
    accentHex: '#FB7185',
    surfaceBg: 'linear-gradient(155deg, rgba(36, 10, 24, 0.96) 0%, rgba(10, 14, 32, 0.98) 100%)',
    borderGradient: 'linear-gradient(135deg, #F43F5E, #A855F7, #F59E0B)',
    glowRgba: '244, 63, 94',
  },
  'emerald-matrix': {
    id: 'emerald-matrix',
    name: 'Emerald Netrunner',
    subtitle: 'Bio-digital emerald & neon teal circuit',
    rarity: 'Rare',
    primaryHex: '#10B981',
    secondaryHex: '#00D9FF',
    accentHex: '#34D399',
    surfaceBg: 'linear-gradient(155deg, rgba(7, 29, 28, 0.96) 0%, rgba(7, 16, 32, 0.98) 100%)',
    borderGradient: 'linear-gradient(135deg, #10B981, #00D9FF, #1677FF)',
    glowRgba: '16, 185, 129',
  },
  'solar-sovereign': {
    id: 'solar-sovereign',
    name: 'Solar Sovereign',
    subtitle: 'Gilded metallic gold & royal amethyst',
    rarity: 'Legendary',
    primaryHex: '#FBBF24',
    secondaryHex: '#A855F7',
    accentHex: '#FFD978',
    surfaceBg: 'linear-gradient(155deg, rgba(34, 22, 10, 0.96) 0%, rgba(16, 11, 34, 0.98) 100%)',
    borderGradient: 'linear-gradient(135deg, #FFD978, #F59E0B, #A855F7)',
    glowRgba: '251, 191, 36',
  },
  'aether-prism': {
    id: 'aether-prism',
    name: 'Prismatic Aether',
    subtitle: 'Holographic Nitro spectrum with rare aura sparks',
    rarity: 'Mythic',
    primaryHex: '#00D9FF',
    secondaryHex: '#A855F7',
    accentHex: '#FFD978',
    surfaceBg: 'linear-gradient(155deg, rgba(16, 16, 46, 0.96) 0%, rgba(9, 20, 42, 0.98) 100%)',
    borderGradient: 'linear-gradient(135deg, #00D9FF, #A855F7, #EC4899, #FFD978)',
    glowRgba: '0, 217, 255',
  },
};

export interface NitroBannerPresetMeta {
  id: NitroBannerPresetId;
  name: string;
  description: string;
  gradient: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export const NITRO_BANNER_PRESETS: Record<NitroBannerPresetId, NitroBannerPresetMeta> = {
  'cyber-aurora': {
    id: 'cyber-aurora',
    name: 'Cyber Aurora',
    description: 'Flowing purple & cyan plasma ribbons',
    gradient: 'linear-gradient(120deg, #09061E 0%, #2B1055 38%, #0E2B5C 72%, #061830 100%)',
    primaryColor: '#A855F7',
    secondaryColor: '#00D9FF',
    accentColor: '#38D9F5',
  },
  'synth-grid': {
    id: 'synth-grid',
    name: 'Synth Horizon Grid',
    description: 'Perspective neon cyber-grid & twilight horizon',
    gradient: 'linear-gradient(135deg, #160930 0%, #3B0764 45%, #1E1B4B 100%)',
    primaryColor: '#EC4899',
    secondaryColor: '#6366F1',
    accentColor: '#00D9FF',
  },
  'plasma-rift': {
    id: 'plasma-rift',
    name: 'Plasma Rift',
    description: 'High-contrast electric blue & violet warp pulse',
    gradient: 'linear-gradient(125deg, #040B24 0%, #0E2B6B 45%, #4C1D95 100%)',
    primaryColor: '#1677FF',
    secondaryColor: '#A855F7',
    accentColor: '#22D3EE',
  },
  'solar-flare': {
    id: 'solar-flare',
    name: 'Sovereign Solar Flare',
    description: 'Molten gold & royal obsidian eclipse wave',
    gradient: 'linear-gradient(125deg, #1A0F05 0%, #4A2508 42%, #24103B 100%)',
    primaryColor: '#F59E0B',
    secondaryColor: '#A855F7',
    accentColor: '#FFD978',
  },
  'void-matrix': {
    id: 'void-matrix',
    name: 'Netrunner Matrix',
    description: 'Emerald data streams & cyber-cyan scanlines',
    gradient: 'linear-gradient(125deg, #041418 0%, #064E3B 48%, #0C254A 100%)',
    primaryColor: '#10B981',
    secondaryColor: '#00D9FF',
    accentColor: '#34D399',
  },
};

export interface NitroAvatarFrameMeta {
  id: NitroAvatarFrameId;
  name: string;
  description: string;
  ringGradient: string;
  glowColor: string;
  accentHex: string;
  isRare?: boolean;
}

export const NITRO_AVATAR_FRAMES: Record<NitroAvatarFrameId, NitroAvatarFrameMeta> = {
  'cyber-pulse': {
    id: 'cyber-pulse',
    name: 'Cyber Pulse Ring',
    description: 'Electric cyan & cobalt pulse circuit',
    ringGradient: 'conic-gradient(from 0deg, #00D9FF, #1677FF, #A855F7, #00D9FF)',
    glowColor: 'rgba(0, 217, 255, 0.55)',
    accentHex: '#00D9FF',
  },
  'nitro-plasma': {
    id: 'nitro-plasma',
    name: 'Nitro Plasma Halo',
    description: 'Discord Nitro-style rotating neon violet plasma',
    ringGradient: 'conic-gradient(from 0deg, #EC4899, #A855F7, #3B82F6, #00D9FF, #EC4899)',
    glowColor: 'rgba(168, 85, 247, 0.65)',
    accentHex: '#C084FC',
    isRare: true,
  },
  'crimson-reactor': {
    id: 'crimson-reactor',
    name: 'Crimson Reactor',
    description: 'Overcharged ruby & amber combat bezel',
    ringGradient: 'conic-gradient(from 0deg, #F43F5E, #FB7185, #F59E0B, #A855F7, #F43F5E)',
    glowColor: 'rgba(244, 63, 94, 0.6)',
    accentHex: '#FB7185',
    isRare: true,
  },
  'legendary-aegis': {
    id: 'legendary-aegis',
    name: 'Legendary Sovereign Aegis',
    description: 'Gilded metallic gold & royal violet halo',
    ringGradient: 'conic-gradient(from 0deg, #FFD978, #F59E0B, #A855F7, #FFD978)',
    glowColor: 'rgba(251, 191, 36, 0.65)',
    accentHex: '#FBBF24',
    isRare: true,
  },
  'holo-prismatic': {
    id: 'holo-prismatic',
    name: 'Holographic Prism',
    description: 'Iridescent Mythic spectrum ring with luminous glint',
    ringGradient: 'conic-gradient(from 0deg, #00D9FF, #10B981, #FFD978, #EC4899, #A855F7, #00D9FF)',
    glowColor: 'rgba(0, 217, 255, 0.72)',
    accentHex: '#38D9F5',
    isRare: true,
  },
};

export const DEFAULT_NITRO_PROFILE: NitroProfileConfig = {
  themeId: 'cyber-night',
  bannerPresetId: 'cyber-aurora',
  frameId: 'cyber-pulse',
  customAvatarUrl: null,
  customBannerUrl: null,
};

export function normalizeNitroProfile(raw?: Partial<NitroProfileConfig> | null): NitroProfileConfig {
  const themeId: NitroProfileThemeId =
    raw?.themeId && raw.themeId in NITRO_PROFILE_THEMES ? raw.themeId : DEFAULT_NITRO_PROFILE.themeId;
  const bannerPresetId: NitroBannerPresetId =
    raw?.bannerPresetId && raw.bannerPresetId in NITRO_BANNER_PRESETS
      ? raw.bannerPresetId
      : DEFAULT_NITRO_PROFILE.bannerPresetId;
  const frameId: NitroAvatarFrameId =
    raw?.frameId && raw.frameId in NITRO_AVATAR_FRAMES ? raw.frameId : DEFAULT_NITRO_PROFILE.frameId;

  return {
    themeId,
    bannerPresetId,
    frameId,
    customAvatarUrl: sanitizeAnimatedMediaUrl(raw?.customAvatarUrl),
    customBannerUrl: sanitizeAnimatedMediaUrl(raw?.customBannerUrl),
  };
}

/**
 * Strictly validates custom avatar/banner URLs & uploaded GIF/WebP/PNG/JPG data URIs.
 * Blocks javascript:, data:text/html, SVG scripts, and malformed schemes.
 */
export function sanitizeAnimatedMediaUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2_800_000) return null;

  if (trimmed.startsWith('data:')) {
    const allowedDataRe = /^data:image\/(gif|webp|png|jpeg|jpg|avif);base64,[A-Za-z0-9+/=]+$/i;
    return allowedDataRe.test(trimmed) ? trimmed : null;
  }

  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function isAnimatedImageUrl(url?: string | null): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.startsWith('data:image/gif') ||
    lower.startsWith('data:image/webp') ||
    /\.gif(\?.*)?$/.test(lower) ||
    /\.webp(\?.*)?$/.test(lower)
  );
}

export type ProfileRarityTier = 'standard' | 'rare' | 'epic' | 'legendary';

export function resolveProfileRarityTier(params: {
  level?: number;
  prestigeTier?: number;
  hasLegendTitle?: boolean;
  nitroThemeId?: NitroProfileThemeId;
}): ProfileRarityTier {
  const { level = 1, prestigeTier = 0, hasLegendTitle = false, nitroThemeId } = params;
  if (
    hasLegendTitle ||
    prestigeTier >= 2 ||
    level >= 20 ||
    nitroThemeId === 'solar-sovereign' ||
    nitroThemeId === 'aether-prism'
  ) {
    return 'legendary';
  }
  if (prestigeTier >= 1 || level >= 10 || nitroThemeId === 'nitro-synth' || nitroThemeId === 'crimson-overdrive') {
    return 'epic';
  }
  if (level >= 4 || nitroThemeId === 'cyber-night' || nitroThemeId === 'emerald-matrix') {
    return 'rare';
  }
  return 'standard';
}
