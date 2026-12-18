import type {
  NameEffectId,
  NitroAvatarFrameId,
  NitroBannerPresetId,
  NitroProfileConfig,
  NitroProfileThemeId,
  ProfileBadgeId,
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
    name: 'Cyan Grid',
    subtitle: 'Obsidian black & neon cyan performance grid',
    rarity: 'Rare',
    primaryHex: '#00E5FF',
    secondaryHex: '#A3FF12',
    accentHex: '#00E5FF',
    surfaceBg: 'linear-gradient(155deg, rgba(11, 16, 24, 0.98) 0%, rgba(5, 6, 9, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #00E5FF, #1C2935, #A3FF12)',
    glowRgba: '0, 229, 255',
  },
  'nitro-synth': {
    id: 'nitro-synth',
    name: 'Magenta Pulse',
    subtitle: 'Neon magenta & cyber cyan overdrive',
    rarity: 'Epic',
    primaryHex: '#FF3CAC',
    secondaryHex: '#00E5FF',
    accentHex: '#FF3CAC',
    surfaceBg: 'linear-gradient(155deg, rgba(21, 14, 28, 0.97) 0%, rgba(5, 6, 9, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #FF3CAC, #00E5FF, #1C2935)',
    glowRgba: '255, 60, 172',
  },
  'crimson-overdrive': {
    id: 'crimson-overdrive',
    name: 'Crimson Reactor',
    subtitle: 'High-contrast combat red & neon amber',
    rarity: 'Epic',
    primaryHex: '#FF5263',
    secondaryHex: '#FFB547',
    accentHex: '#FF5263',
    surfaceBg: 'linear-gradient(155deg, rgba(26, 12, 18, 0.97) 0%, rgba(5, 6, 9, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #FF5263, #FFB547, #1C2935)',
    glowRgba: '255, 82, 99',
  },
  'emerald-matrix': {
    id: 'emerald-matrix',
    name: 'Lime Telemetry',
    subtitle: 'Electric lime & cyan sensor matrix',
    rarity: 'Rare',
    primaryHex: '#A3FF12',
    secondaryHex: '#00E5FF',
    accentHex: '#A3FF12',
    surfaceBg: 'linear-gradient(155deg, rgba(11, 22, 18, 0.97) 0%, rgba(5, 6, 9, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #A3FF12, #00E5FF, #1C2935)',
    glowRgba: '163, 255, 18',
  },
  'solar-sovereign': {
    id: 'solar-sovereign',
    name: 'Amber Apex',
    subtitle: 'Neon amber & dark titanium carbon',
    rarity: 'Legendary',
    primaryHex: '#FFB547',
    secondaryHex: '#00E5FF',
    accentHex: '#FFB547',
    surfaceBg: 'linear-gradient(155deg, rgba(24, 18, 10, 0.97) 0%, rgba(5, 6, 9, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #FFB547, #00E5FF, #1C2935)',
    glowRgba: '255, 181, 71',
  },
  'aether-prism': {
    id: 'aether-prism',
    name: 'Black Neon Prism',
    subtitle: 'Full-spectrum cyan, lime & magenta telemetry',
    rarity: 'Mythic',
    primaryHex: '#00E5FF',
    secondaryHex: '#FF3CAC',
    accentHex: '#A3FF12',
    surfaceBg: 'linear-gradient(155deg, rgba(17, 26, 36, 0.97) 0%, rgba(5, 6, 9, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #00E5FF, #A3FF12, #FF3CAC, #FFB547)',
    glowRgba: '0, 229, 255',
  },,
  'oceanic-drive': {
    id: 'oceanic-drive',
    name: 'Ocean Drive',
    subtitle: 'Deep ocean blue with crisp ice highlights',
    rarity: 'Rare',
    primaryHex: '#38BDF8',
    secondaryHex: '#2563EB',
    accentHex: '#7DD3FC',
    surfaceBg: 'linear-gradient(155deg, rgba(8, 30, 48, 0.98) 0%, rgba(5, 12, 22, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #38BDF8, #2563EB, #0B1726)',
    glowRgba: '56, 189, 248',
  },
  'jade-motion': {
    id: 'jade-motion',
    name: 'Jade Motion',
    subtitle: 'Rich jade green with fresh mint accents',
    rarity: 'Epic',
    primaryHex: '#10B981',
    secondaryHex: '#34D399',
    accentHex: '#6EE7B7',
    surfaceBg: 'linear-gradient(155deg, rgba(7, 38, 31, 0.98) 0%, rgba(5, 15, 15, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #10B981, #34D399, #064E3B)',
    glowRgba: '16, 185, 129',
  },
  'sunset-rush': {
    id: 'sunset-rush',
    name: 'Sunset Rush',
    subtitle: 'Warm orange, coral and golden-hour energy',
    rarity: 'Epic',
    primaryHex: '#F97316',
    secondaryHex: '#FB7185',
    accentHex: '#FDBA74',
    surfaceBg: 'linear-gradient(155deg, rgba(49, 23, 18, 0.98) 0%, rgba(18, 10, 12, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #F97316, #FB7185, #FBBF24)',
    glowRgba: '249, 115, 22',
  },
  'rose-gold': {
    id: 'rose-gold',
    name: 'Rose Gold',
    subtitle: 'Soft rose, champagne and premium warmth',
    rarity: 'Legendary',
    primaryHex: '#F472B6',
    secondaryHex: '#F59E0B',
    accentHex: '#FBCFE8',
    surfaceBg: 'linear-gradient(155deg, rgba(48, 20, 36, 0.98) 0%, rgba(17, 10, 17, 0.99) 100%)',
    borderGradient: 'linear-gradient(135deg, #F472B6, #F59E0B, #FBCFE8)',
    glowRgba: '244, 114, 182',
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
    name: 'Cyan Horizon',
    description: 'Stealth black & neon cyan atmospheric band',
    gradient: 'linear-gradient(120deg, #050609 0%, #0B1018 42%, #111A24 72%, #15202B 100%)',
    primaryColor: '#00E5FF',
    secondaryColor: '#A3FF12',
    accentColor: '#00E5FF',
  },
  'synth-grid': {
    id: 'synth-grid',
    name: 'Magenta Matrix',
    description: 'Deep carbon surface with neon magenta edge',
    gradient: 'linear-gradient(135deg, #050609 0%, #111A24 55%, #15202B 100%)',
    primaryColor: '#FF3CAC',
    secondaryColor: '#00E5FF',
    accentColor: '#FF3CAC',
  },
  'plasma-rift': {
    id: 'plasma-rift',
    name: 'Vector Pulse',
    description: 'High-contrast obsidian & cyan telemetry wave',
    gradient: 'linear-gradient(125deg, #050609 0%, #0B1018 48%, #15202B 100%)',
    primaryColor: '#00E5FF',
    secondaryColor: '#FF3CAC',
    accentColor: '#00E5FF',
  },
  'solar-flare': {
    id: 'solar-flare',
    name: 'Amber Overdrive',
    description: 'Obsidian carbon with amber peak telemetry',
    gradient: 'linear-gradient(125deg, #050609 0%, #151410 48%, #111A24 100%)',
    primaryColor: '#FFB547',
    secondaryColor: '#00E5FF',
    accentColor: '#FFB547',
  },
  'void-matrix': {
    id: 'void-matrix',
    name: 'Lime Circuit',
    description: 'Electric lime data streams on matte black',
    gradient: 'linear-gradient(125deg, #050609 0%, #0B1612 48%, #111A24 100%)',
    primaryColor: '#A3FF12',
    secondaryColor: '#00E5FF',
    accentColor: '#A3FF12',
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
    name: 'Cyan Pulse Ring',
    description: 'Neon cyan & lime telemetry circuit',
    ringGradient: 'conic-gradient(from 0deg, #00E5FF, #1C2935, #A3FF12, #00E5FF)',
    glowColor: 'rgba(0, 229, 255, 0.45)',
    accentHex: '#00E5FF',
  },
  'nitro-plasma': {
    id: 'nitro-plasma',
    name: 'Magenta Plasma Ring',
    description: 'Rotating neon magenta & cyan halo',
    ringGradient: 'conic-gradient(from 0deg, #FF3CAC, #00E5FF, #1C2935, #FF3CAC)',
    glowColor: 'rgba(255, 60, 172, 0.5)',
    accentHex: '#FF3CAC',
    isRare: true,
  },
  'crimson-reactor': {
    id: 'crimson-reactor',
    name: 'Crimson Reactor',
    description: 'High-output combat red & amber bezel',
    ringGradient: 'conic-gradient(from 0deg, #FF5263, #FFB547, #1C2935, #FF5263)',
    glowColor: 'rgba(255, 82, 99, 0.5)',
    accentHex: '#FF5263',
    isRare: true,
  },
  'legendary-aegis': {
    id: 'legendary-aegis',
    name: 'Apex Amber Ring',
    description: 'Neon amber & cyan performance ring',
    ringGradient: 'conic-gradient(from 0deg, #FFB547, #00E5FF, #1C2935, #FFB547)',
    glowColor: 'rgba(255, 181, 71, 0.5)',
    accentHex: '#FFB547',
    isRare: true,
  },
  'holo-prismatic': {
    id: 'holo-prismatic',
    name: 'Black Neon Prism',
    description: 'Multi-channel cyan, lime & magenta telemetry ring',
    ringGradient: 'conic-gradient(from 0deg, #00E5FF, #A3FF12, #FFB547, #FF3CAC, #00E5FF)',
    glowColor: 'rgba(0, 229, 255, 0.55)',
    accentHex: '#00E5FF',
    isRare: true,
  },
};

export interface NameEffectMeta {
  id: NameEffectId;
  name: string;
  previewGradient: string;
  textClassName: string;
  accentHex: string;
}

export const NAME_EFFECT_PRESETS: Record<NameEffectId, NameEffectMeta> = {
  none: {
    id: 'none',
    name: 'Standard crisp white',
    previewGradient: 'linear-gradient(90deg, #F5F7FA, #A3AFBF)',
    textClassName: 'text-[#F5F7FA]',
    accentHex: '#F5F7FA',
  },
  'neon-cyan': {
    id: 'neon-cyan',
    name: 'Cyan Velocity',
    previewGradient: 'linear-gradient(90deg, #00E5FF, #F5F7FA)',
    textClassName: 'bg-gradient-to-r from-[#00E5FF] via-[#F5F7FA] to-[#00E5FF] bg-clip-text text-transparent drop-shadow-[0_0_12px_rgba(0,229,255,0.45)]',
    accentHex: '#00E5FF',
  },
  'electric-lime': {
    id: 'electric-lime',
    name: 'Lime Kinetic',
    previewGradient: 'linear-gradient(90deg, #A3FF12, #00E5FF)',
    textClassName: 'bg-gradient-to-r from-[#A3FF12] to-[#00E5FF] bg-clip-text text-transparent drop-shadow-[0_0_12px_rgba(163,255,18,0.38)]',
    accentHex: '#A3FF12',
  },
  'magenta-pulse': {
    id: 'magenta-pulse',
    name: 'Magenta Surge',
    previewGradient: 'linear-gradient(90deg, #FF3CAC, #00E5FF)',
    textClassName: 'bg-gradient-to-r from-[#FF3CAC] via-[#F5F7FA] to-[#00E5FF] bg-clip-text text-transparent drop-shadow-[0_0_12px_rgba(255,60,172,0.42)]',
    accentHex: '#FF3CAC',
  },
  'solar-amber': {
    id: 'solar-amber',
    name: 'Amber Apex',
    previewGradient: 'linear-gradient(90deg, #FFB547, #FF5263)',
    textClassName: 'bg-gradient-to-r from-[#FFB547] via-[#F5F7FA] to-[#FFB547] bg-clip-text text-transparent drop-shadow-[0_0_12px_rgba(255,181,71,0.42)]',
    accentHex: '#FFB547',
  },
  prismatic: {
    id: 'prismatic',
    name: 'Prism Overdrive',
    previewGradient: 'linear-gradient(90deg, #00E5FF, #A3FF12, #FF3CAC, #FFB547)',
    textClassName: 'bg-gradient-to-r from-[#00E5FF] via-[#A3FF12] to-[#FF3CAC] bg-clip-text text-transparent drop-shadow-[0_0_14px_rgba(0,229,255,0.4)]',
    accentHex: '#00E5FF',
  },
};

export interface ProfileBadgeMeta {
  id: ProfileBadgeId;
  name: string;
  symbol: string;
  accentHex: string;
}

export const PROFILE_BADGE_PRESETS: Record<ProfileBadgeId, ProfileBadgeMeta> = {
  none: { id: 'none', name: 'No Badge', symbol: '—', accentHex: '#687586' },
  'apex-bolt': { id: 'apex-bolt', name: 'Kinetic Bolt', symbol: '⚡', accentHex: '#00E5FF' },
  'cyber-shield': { id: 'cyber-shield', name: 'Iron Shield', symbol: '🛡️', accentHex: '#A3FF12' },
  'stellar-crest': { id: 'stellar-crest', name: 'Vanguard Star', symbol: '✦', accentHex: '#FFB547' },
  'flame-core': { id: 'flame-core', name: 'Streak Flame', symbol: '🔥', accentHex: '#FF5263' },
  'prism-crown': { id: 'prism-crown', name: 'Apex Crown', symbol: '👑', accentHex: '#FF3CAC' },
};

export function getNameEffectClass(effectId?: NameEffectId | string | null): string {
  if (effectId && effectId in NAME_EFFECT_PRESETS) {
    return NAME_EFFECT_PRESETS[effectId as NameEffectId].textClassName;
  }
  return NAME_EFFECT_PRESETS.none.textClassName;
}

export const DEFAULT_NITRO_PROFILE: NitroProfileConfig = {
  themeId: 'cyber-night',
  bannerPresetId: 'cyber-aurora',
  frameId: 'cyber-pulse',
  nameEffectId: 'none',
  profileBadgeId: 'none',
  customAvatarUrl: null,
  customBannerUrl: null,
};

export function normalizeNitroProfile(
  raw?: Partial<NitroProfileConfig> | null
): NitroProfileConfig & { nameEffectId: NameEffectId; profileBadgeId: ProfileBadgeId } {
  const themeId: NitroProfileThemeId =
    raw?.themeId && raw.themeId in NITRO_PROFILE_THEMES ? raw.themeId : DEFAULT_NITRO_PROFILE.themeId;
  const bannerPresetId: NitroBannerPresetId =
    raw?.bannerPresetId && raw.bannerPresetId in NITRO_BANNER_PRESETS
      ? raw.bannerPresetId
      : DEFAULT_NITRO_PROFILE.bannerPresetId;
  const frameId: NitroAvatarFrameId =
    raw?.frameId && raw.frameId in NITRO_AVATAR_FRAMES ? raw.frameId : DEFAULT_NITRO_PROFILE.frameId;
  const nameEffectId: NameEffectId =
    raw?.nameEffectId && raw.nameEffectId in NAME_EFFECT_PRESETS
      ? raw.nameEffectId
      : 'none';
  const profileBadgeId: ProfileBadgeId =
    raw?.profileBadgeId && raw.profileBadgeId in PROFILE_BADGE_PRESETS
      ? (raw.profileBadgeId as ProfileBadgeId)
      : 'none';

  return {
    themeId,
    bannerPresetId,
    frameId,
    nameEffectId,
    profileBadgeId,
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

  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    /^\/api\/uploads\/avatars\/[a-zA-Z0-9._-]+$/.test(trimmed)
  ) {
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

export function extractCustomAvatarUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Ignore auto-generated SVG data URIs or bundled fallback assets
  if (trimmed.startsWith('data:image/svg+xml') || trimmed.startsWith('/assets/') || trimmed.startsWith('/src/assets/')) {
    return null;
  }
  return sanitizeAnimatedMediaUrl(trimmed);
}

export function resolveUserCustomAvatarUrl(
  user?: {
    avatar?: string | null;
    googleAvatar?: string | null;
    nitroProfile?: Partial<NitroProfileConfig> | null;
  } | null
): string | null {
  if (!user) return null;
  return (
    extractCustomAvatarUrl(user.nitroProfile?.customAvatarUrl) ||
    extractCustomAvatarUrl(user.avatar) ||
    extractCustomAvatarUrl(user.googleAvatar) ||
    null
  );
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
    nitroThemeId === 'aether-prism' ||
    nitroThemeId === 'rose-gold'
  ) {
    return 'legendary';
  }
  if (
    prestigeTier >= 1 ||
    level >= 10 ||
    nitroThemeId === 'nitro-synth' ||
    nitroThemeId === 'crimson-overdrive' ||
    nitroThemeId === 'jade-motion' ||
    nitroThemeId === 'sunset-rush'
  ) {
    return 'epic';
  }
  if (level >= 4 || nitroThemeId === 'cyber-night' || nitroThemeId === 'emerald-matrix') {
    return 'rare';
  }
  return 'standard';
}
