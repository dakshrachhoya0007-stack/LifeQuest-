import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { COSMETICS_CATALOG } from '../../data/expansionData';
import {
  NITRO_AVATAR_FRAMES,
  sanitizeAnimatedMediaUrl,
} from '../../data/nitroProfileThemes';
import type {
  CharacterAppearance,
  CollectibleCardDef,
  NitroAvatarFrameId,
  PlayableHeroId,
  PresenceStatus,
} from '../../types/game';
import { PresenceBadge } from '../Brand/PresenceBadge';

const CLASS_ACCENTS: Record<string, { primary: string; secondary: string; glyph: string }> = {
  Warrior: { primary: '#00E5FF', secondary: '#A3FF12', glyph: 'WR' },
  Mage: { primary: '#FF3CAC', secondary: '#00E5FF', glyph: 'MG' },
  Ranger: { primary: '#A3FF12', secondary: '#FFB547', glyph: 'RN' },
  Guardian: { primary: '#FFB547', secondary: '#00E5FF', glyph: 'GD' },
};

const AthleteEmblemFallback: React.FC<{
  displayName?: string | null;
  characterClass?: string | null;
  accentHex?: string;
  className?: string;
}> = ({ displayName, characterClass, accentHex, className = 'w-full h-full' }) => {
  const preset = CLASS_ACCENTS[characterClass || 'Warrior'] || CLASS_ACCENTS.Warrior;
  const primary = accentHex || preset.primary;
  const trimmed = (displayName || '').trim();
  const initials = trimmed
    ? trimmed
        .split(/\s+/)
        .slice(0, 2)
        .map(w => w[0])
        .join('')
        .toUpperCase()
    : preset.glyph;

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-label={`Player emblem (${initials})`}
    >
      <defs>
        <radialGradient id={`emblem_${initials}`} cx="50%" cy="30%" r="70%">
          <stop offset="0%" stopColor={primary} stopOpacity="0.28" />
          <stop offset="65%" stopColor="#0B1018" />
          <stop offset="100%" stopColor="#050609" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#emblem_${initials})`} />
      <polygon
        points="50,14 82,32 82,68 50,86 18,68 18,32"
        fill="#0B1018"
        fillOpacity="0.88"
        stroke={primary}
        strokeWidth="2.2"
      />
      <polygon
        points="50,22 74,36 74,64 50,78 26,64 26,36"
        fill="none"
        stroke={preset.secondary}
        strokeOpacity="0.35"
        strokeWidth="1"
      />
      <text
        x="50"
        y="57"
        textAnchor="middle"
        fontFamily="Space Grotesk, sans-serif"
        fontWeight="700"
        fontSize="26"
        fill="#F5F7FA"
        letterSpacing="1"
      >
        {initials}
      </text>
    </svg>
  );
};

interface Character2DAvatarProps {
  heroId?: PlayableHeroId | string | null;
  characterClass?: string | null;
  displayName?: string | null;
  appearance?: CharacterAppearance | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  presenceStatus?: PresenceStatus;
  prestigeTier?: number;
  showBannerBackdrop?: boolean;
  showBanner?: boolean;
  showFrame?: boolean;
  showAura?: boolean;
  customAvatarUrl?: string | null;
  nitroFrameId?: NitroAvatarFrameId;
  className?: string;
}

const SIZE_MAP: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', { box: string; radius: string; badge: 'xs' | 'sm' | 'md' }> = {
  xs: { box: 'w-8 h-8', radius: 'rounded-lg', badge: 'xs' },
  sm: { box: 'w-12 h-12', radius: 'rounded-xl', badge: 'xs' },
  md: { box: 'w-20 h-20', radius: 'rounded-2xl', badge: 'sm' },
  lg: { box: 'w-28 h-28', radius: 'rounded-2xl', badge: 'md' },
  xl: { box: 'w-40 h-40', radius: 'rounded-3xl', badge: 'md' },
};

export const Character2DAvatar: React.FC<Character2DAvatarProps> = ({
  characterClass,
  displayName,
  appearance,
  size = 'lg',
  presenceStatus,
  showBannerBackdrop = false,
  showBanner,
  showFrame = true,
  showAura = true,
  customAvatarUrl,
  nitroFrameId,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const safeCustom = sanitizeAnimatedMediaUrl(customAvatarUrl);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [safeCustom]);

  const nitroFrame = nitroFrameId ? NITRO_AVATAR_FRAMES[nitroFrameId] : null;
  const frameItem = appearance?.frameId
    ? COSMETICS_CATALOG.find(c => c.id === appearance.frameId)
    : COSMETICS_CATALOG.find(c => c.id === 'frame_bronze_crest');
  const auraItem =
    showAura && appearance?.auraId
      ? COSMETICS_CATALOG.find(c => c.id === appearance.auraId)
      : null;
  const bannerItem = appearance?.bannerId
    ? COSMETICS_CATALOG.find(c => c.id === appearance.bannerId)
    : null;
  const colorItem = appearance?.colorId
    ? COSMETICS_CATALOG.find(c => c.id === appearance.colorId)
    : null;

  const dims = SIZE_MAP[size];
  const frameColor = nitroFrame?.accentHex || frameItem?.accentHex || '#00E5FF';
  const frameSecondary = frameItem?.primaryHex || '#0B1018';
  const auraColor = nitroFrame?.accentHex || auraItem?.primaryHex || '#00E5FF';
  const bannerEnabled = showBanner ?? showBannerBackdrop;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      {nitroFrame && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1 ${dims.radius} opacity-90 overflow-hidden`}
          style={{
            boxShadow: `0 0 24px -4px ${nitroFrame.glowColor}`,
          }}
        >
          <div
            className={`w-full h-full ${
              prefersReduced ? '' : nitroFrame.isRare ? 'nitro-plasma-ring' : 'nitro-plasma-ring-slow'
            }`}
            style={{ background: nitroFrame.ringGradient }}
          />
        </div>
      )}
      {bannerEnabled && bannerItem && (
        <div
          aria-hidden="true"
          className="absolute -inset-3 rounded-3xl opacity-85 border border-[#F5F7FA]/10"
          style={{
            background: `radial-gradient(circle at 30% 20%, ${bannerItem.accentHex}30, transparent 58%), linear-gradient(135deg, ${bannerItem.primaryHex}, ${bannerItem.secondaryHex})`,
          }}
        />
      )}

      {auraItem && (
        <motion.svg
          viewBox="0 0 120 120"
          aria-hidden="true"
          animate={prefersReduced ? undefined : { rotate: 360 }}
          transition={prefersReduced ? undefined : { duration: 28, repeat: Infinity, ease: 'linear' }}
          className="absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] pointer-events-none"
        >
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke={auraColor}
            strokeWidth="1.5"
            strokeDasharray="6 4"
            opacity="0.7"
          />
          <circle
            cx="60"
            cy="60"
            r="51"
            fill="none"
            stroke={auraItem.accentHex}
            strokeWidth="0.9"
            opacity="0.45"
          />
        </motion.svg>
      )}

      <div
        className={`relative overflow-hidden ${dims.box} ${dims.radius} bg-[#050609] shadow-xl`}
        style={{
          border: showFrame ? `2px solid ${frameColor}` : '1px solid #1C2935',
          boxShadow: `0 0 0 1px ${frameSecondary}, 0 10px 25px -8px ${auraItem ? `${auraColor}55` : 'rgba(2,8,20,0.85)'}`,
        }}
      >
        {colorItem && (
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-20 mix-blend-screen pointer-events-none z-10"
            style={{
              background: `linear-gradient(160deg, ${colorItem.secondaryHex}44, transparent 65%, ${colorItem.accentHex}38)`,
            }}
          />
        )}

        {safeCustom && !imgFailed ? (
          <img
            src={safeCustom}
            alt={displayName ? `${displayName} profile picture` : 'Player profile picture'}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <AthleteEmblemFallback
            displayName={displayName}
            characterClass={characterClass}
            accentHex={frameColor}
            className="w-full h-full"
          />
        )}

        {showFrame && (
          <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
          >
            <path d="M5 16 V5 H16" fill="none" stroke={frameColor} strokeWidth="2" opacity="0.8" />
            <path d="M84 5 H95 V16" fill="none" stroke={frameColor} strokeWidth="2" opacity="0.8" />
            <path d="M5 84 V95 H16" fill="none" stroke={frameColor} strokeWidth="2" opacity="0.8" />
            <path d="M84 95 H95 V84" fill="none" stroke={frameColor} strokeWidth="2" opacity="0.8" />
          </svg>
        )}
      </div>

      {presenceStatus && (
        <PresenceBadge
          status={presenceStatus}
          size={dims.badge}
          className="absolute -bottom-1 -right-1 z-20"
        />
      )}
    </div>
  );
};

interface CollectibleCardArtworkProps {
  card: CollectibleCardDef;
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
  className?: string;
}

export const CollectibleCardArtwork: React.FC<CollectibleCardArtworkProps> = ({
  card,
  size = 'md',
  compact = false,
  className = '',
}) => {
  const effectiveSize = compact ? 'sm' : size;
  const h = effectiveSize === 'sm' ? 'h-20' : effectiveSize === 'lg' ? 'h-44' : 'h-32';
  const renderMotif = () => {
    switch (card.motif) {
      case 'crown':
        return (
          <path
            d="M26 68 L32 34 L48 50 L60 26 L72 50 L88 34 L94 68 Z M26 74 H94"
            fill="none"
            stroke={card.accentHex}
            strokeWidth="3"
            strokeLinejoin="round"
          />
        );
      case 'fist':
        return (
          <g stroke={card.accentHex} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <rect x="40" y="34" width="40" height="32" rx="8" />
            <path d="M50 34 V48 M60 34 V48 M70 34 V48 M46 66 V78 H74 V66" />
          </g>
        );
      case 'stride':
        return (
          <g stroke={card.accentHex} strokeWidth="3" strokeLinecap="round" fill="none">
            <path d="M30 70 Q52 28 90 36" />
            <path d="M36 80 Q58 50 88 58" />
            <circle cx="88" cy="36" r="4" fill={card.accentHex} />
          </g>
        );
      case 'flame':
        return (
          <path
            d="M60 20 C74 36 82 50 76 66 C71 78 60 84 60 84 C60 84 44 76 44 58 C44 45 53 34 60 20 Z"
            fill="none"
            stroke={card.accentHex}
            strokeWidth="3"
          />
        );
      case 'canopy':
        return (
          <g stroke={card.accentHex} strokeWidth="2.8" fill="none" strokeLinecap="round">
            <path d="M60 82 V40" />
            <circle cx="60" cy="36" r="18" />
            <path d="M46 60 Q60 50 74 60" />
            <path d="M46 82 H74" />
          </g>
        );
      case 'wave':
        return (
          <g stroke={card.accentHex} strokeWidth="3" fill="none" strokeLinecap="round">
            <path d="M24 44 Q42 30 60 44 T96 44" />
            <path d="M24 62 Q42 48 60 62 T96 62" />
          </g>
        );
      case 'titan':
        return (
          <g stroke={card.accentHex} strokeWidth="3" fill="none">
            <polygon points="60,18 88,42 78,80 42,80 32,42" />
            <path d="M44 46 L56 52 M76 46 L64 52 M48 66 H72" />
          </g>
        );
      case 'star':
      default:
        return (
          <polygon
            points="60,18 68,42 94,42 73,57 81,82 60,67 39,82 47,57 26,42 52,42"
            fill="none"
            stroke={card.accentHex}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
        );
    }
  };

  return (
    <div
      className={`relative w-full ${h} rounded-xl overflow-hidden flex items-center justify-center border ${className}`.trim()}
      style={{
        borderColor: `${card.accentHex}55`,
        background: `radial-gradient(circle at 50% 35%, ${card.accentHex}26, transparent 62%), linear-gradient(160deg, ${card.primaryHex}, ${card.secondaryHex})`,
      }}
    >
      <svg viewBox="0 0 120 100" className="w-full h-full max-w-[140px]" aria-hidden="true">
        <circle cx="60" cy="50" r="38" fill="none" stroke={card.accentHex} strokeOpacity="0.2" strokeWidth="1" />
        <circle cx="60" cy="50" r="44" fill="none" stroke={card.accentHex} strokeOpacity="0.12" strokeDasharray="4 4" strokeWidth="1" />
        {renderMotif()}
      </svg>
    </div>
  );
};
