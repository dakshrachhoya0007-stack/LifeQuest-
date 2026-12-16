import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { COSMETICS_CATALOG } from '../../data/expansionData';
import {
  getFacePresetMeta,
  getModernEquipmentById,
  getSkinToneSwatch,
  resolveHumanAvatarConfig,
} from '../../data/humanCharacterData';
import {
  NITRO_AVATAR_FRAMES,
  sanitizeAnimatedMediaUrl,
} from '../../data/nitroProfileThemes';
import type {
  CharacterAppearance,
  CollectibleCardDef,
  HumanAvatarConfig,
  NitroAvatarFrameId,
  PlayableHeroId,
  PresenceStatus,
} from '../../types/game';
import { PresenceBadge } from '../Brand/PresenceBadge';

interface HumanAvatarPortraitProps {
  config: HumanAvatarConfig;
  className?: string;
}

export const HumanAvatarPortrait: React.FC<HumanAvatarPortraitProps> = ({
  config,
  className = 'w-full h-full',
}) => {
  const skin = getSkinToneSwatch(config.skinToneId);
  const face = getFacePresetMeta(config.facePresetId);
  const topItem = getModernEquipmentById(config.topId, 'top');
  const jacketItem =
    config.jacketId && config.jacketId !== 'jacket_none'
      ? getModernEquipmentById(config.jacketId, 'jacket')
      : undefined;

  const hairColor = config.hairColorHex || '#17191F';
  const eyeColor = config.eyeColorHex || '#38251A';
  const accent = jacketItem?.accentHex || topItem?.accentHex || config.accentHex || '#00E5FF';
  const topColor = jacketItem?.primaryHex || topItem?.primaryHex || '#15202B';
  const innerTopColor = topItem?.primaryHex || '#0E1520';

  const isFem = config.genderPresentation === 'feminine';
  const jawW = isFem ? 19 * face.jawWidth : 22 * face.jawWidth;
  const shoulderHalf = isFem ? 33 : 37;
  const hasHeadphones = config.accessoryIds.includes('acc_headphones_studio');
  const hasGlasses = config.accessoryIds.includes('acc_visor_shades');
  const hasHeadband = config.accessoryIds.includes('acc_headband_pro');

  const uid = useMemo(
    () => `hap_${config.presetId}_${config.skinToneId}_${config.hairStyleId}`,
    [config.presetId, config.skinToneId, config.hairStyleId]
  );

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-label={`Human athlete avatar (${config.presetId})`}
    >
      <defs>
        <radialGradient id={`${uid}_bg`} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
          <stop offset="62%" stopColor="#0B1018" stopOpacity="1" />
          <stop offset="100%" stopColor="#050609" stopOpacity="1" />
        </radialGradient>
        <linearGradient id={`${uid}_skin`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={skin.baseHex} />
          <stop offset="78%" stopColor={skin.baseHex} />
          <stop offset="100%" stopColor={skin.shadowHex} />
        </linearGradient>
      </defs>

      {/* Studio backdrop */}
      <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}_bg)`} />

      {/* Back Hair Layer for long hairstyles */}
      {config.hairStyleId === 'high_ponytail' && (
        <path
          d="M58 24 C74 22 80 42 75 68 C68 62 64 46 60 36 Z"
          fill={hairColor}
        />
      )}
      {config.hairStyleId === 'sleek_bob' && (
        <path
          d="M27 36 C24 52 25 68 32 74 L68 74 C75 68 76 52 73 36 Z"
          fill={hairColor}
        />
      )}
      {config.hairStyleId === 'wavy_medium' && (
        <path
          d="M26 32 C22 50 24 66 32 72 L68 72 C76 66 78 50 74 32 Z"
          fill={hairColor}
        />
      )}
      {config.hairStyleId === 'braided_locs' && (
        <g fill={hairColor} stroke="#050609" strokeWidth="0.6" strokeOpacity="0.45">
          <rect x="24" y="34" width="6" height="40" rx="3" />
          <rect x="30" y="36" width="5.5" height="40" rx="2.7" />
          <rect x="64.5" y="36" width="5.5" height="40" rx="2.7" />
          <rect x="70" y="34" width="6" height="40" rx="3" />
        </g>
      )}

      {/* Shoulders & Modern Athletic Top / Jacket */}
      <path
        d={`M${50 - shoulderHalf} 100 C${50 - shoulderHalf + 2} 80 ${50 - 16} 76 50 76 C${50 + 16} 76 ${50 + shoulderHalf - 2} 80 ${50 + shoulderHalf} 100 Z`}
        fill={topColor}
      />
      {jacketItem && (
        <>
          <path
            d="M40 77 L50 96 L60 77 Z"
            fill={innerTopColor}
          />
          <line x1="50" y1="81" x2="50" y2="100" stroke={accent} strokeWidth="1.4" />
        </>
      )}
      {topItem?.meshStyle === 'hoodie' && !jacketItem && (
        <path
          d="M35 79 Q50 88 65 79"
          fill="none"
          stroke={skin.shadowHex}
          strokeOpacity="0.35"
          strokeWidth="2.5"
        />
      )}
      {/* Subtle athletic collar trim */}
      <path
        d="M38 78 Q50 85 62 78"
        fill="none"
        stroke={accent}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.85"
      />

      {/* Neck & Collarbone Shadow */}
      <path
        d="M42 63 L42 78 Q50 83 58 78 L58 63 Z"
        fill={skin.shadowHex}
      />
      <rect x="43.5" y="61" width="13" height="14" rx="4" fill={skin.baseHex} />

      {/* Ears */}
      <ellipse cx="29" cy="48" rx="3.2" ry="5.5" fill={skin.shadowHex} />
      <ellipse cx="71" cy="48" rx="3.2" ry="5.5" fill={skin.shadowHex} />

      {/* Head / Sculpted Jaw & Cheekbones */}
      <path
        d={`M${50 - 20} 42 C${50 - 20} 23 ${50 + 20} 23 ${50 + 20} 42 C${50 + 20} 54 ${50 + jawW * 0.72} 65 50 68 C${50 - jawW * 0.72} 65 ${50 - 20} 54 ${50 - 20} 42 Z`}
        fill={`url(#${uid}_skin)`}
      />

      {/* Eyebrows */}
      <path
        d={`M35 41 Q40 ${39.2 - (face.browStrength - 1) * 2} 45 41.2`}
        fill="none"
        stroke={hairColor}
        strokeWidth={1.9 * face.browStrength}
        strokeLinecap="round"
      />
      <path
        d={`M55 41.2 Q60 ${39.2 - (face.browStrength - 1) * 2} 65 41`}
        fill="none"
        stroke={hairColor}
        strokeWidth={1.9 * face.browStrength}
        strokeLinecap="round"
      />

      {/* Eyes */}
      {[40, 60].map((cx, i) => (
        <g key={i}>
          <ellipse cx={cx} cy="45.8" rx={4.2 * face.eyeScale} ry={2.7 * face.eyeScale} fill="#F4F6F9" />
          <circle cx={cx} cy="45.8" r={2.2 * face.eyeScale} fill={eyeColor} />
          <circle cx={cx} cy="45.8" r={1.05 * face.eyeScale} fill="#080A0F" />
          <circle cx={cx - 0.8} cy="45.0" r="0.65" fill="#FFFFFF" opacity="0.9" />
          <path
            d={`M${cx - 4.3} 45.2 Q${cx} 42.6 ${cx + 4.3} 45.2`}
            fill="none"
            stroke="#161922"
            strokeWidth="0.9"
            strokeOpacity="0.65"
          />
        </g>
      ))}

      {/* Nose */}
      <path
        d="M50 45 L49.4 53.2 Q50 54.4 51.6 53.3"
        fill="none"
        stroke={skin.shadowHex}
        strokeWidth="1.25"
        strokeLinecap="round"
      />

      {/* Lips */}
      <path
        d="M44.5 59 Q50 57.6 55.5 59 Q50 62.2 44.5 59 Z"
        fill={skin.lipHex}
      />

      {/* Front Hair Styles */}
      {config.hairStyleId === 'buzz_clean' && (
        <path
          d="M30.5 39 C30.5 22 69.5 22 69.5 39 C64 31 36 31 30.5 39 Z"
          fill={hairColor}
        />
      )}
      {config.hairStyleId === 'fade_short' && (
        <path
          d="M29.5 40 C29 21 71 21 70.5 40 C66 32 60 28 50 29 C40 28 34 32 29.5 40 Z"
          fill={hairColor}
        />
      )}
      {config.hairStyleId === 'textured_quiff' && (
        <path
          d="M29 41 C28 20 56 14 71 26 C73 31 71 38 70 41 C63 32 45 30 33 36 Z"
          fill={hairColor}
        />
      )}
      {config.hairStyleId === 'sleek_bob' && (
        <path
          d="M28.5 43 C29 20 71 20 71.5 43 C65 30 56 27 50 31 C44 27 35 30 28.5 43 Z"
          fill={hairColor}
        />
      )}
      {config.hairStyleId === 'high_ponytail' && (
        <>
          <circle cx="57" cy="24" r="4" fill={accent} />
          <path
            d="M29.5 40 C30 21 70 21 70.5 40 C64 30 36 30 29.5 40 Z"
            fill={hairColor}
          />
        </>
      )}
      {config.hairStyleId === 'athletic_bun' && (
        <>
          <circle cx="50" cy="18" r="8.5" fill={hairColor} />
          <rect x="44" y="23.5" width="12" height="2" rx="1" fill={accent} />
          <path
            d="M29.5 40 C30 22 70 22 70.5 40 C64 31 36 31 29.5 40 Z"
            fill={hairColor}
          />
        </>
      )}
      {config.hairStyleId === 'wavy_medium' && (
        <path
          d="M28 43 C27 20 73 20 72 43 C65 34 57 32 50 35 C42 30 33 34 28 43 Z"
          fill={hairColor}
        />
      )}
      {config.hairStyleId === 'braided_locs' && (
        <path
          d="M29 40 C30 21 70 21 71 40 C64 32 56 30 50 32 C44 30 36 32 29 40 Z"
          fill={hairColor}
        />
      )}

      {/* Accessories */}
      {hasHeadband && (
        <path
          d="M29.5 34.5 Q50 31 70.5 34.5 L70.5 38 Q50 34.5 29.5 38 Z"
          fill="#FFB547"
        />
      )}
      {hasGlasses && (
        <g>
          <rect x="33.5" y="42.2" width="14" height="7" rx="2.5" fill="#061520" fillOpacity="0.86" stroke={accent} strokeWidth="1" />
          <rect x="52.5" y="42.2" width="14" height="7" rx="2.5" fill="#061520" fillOpacity="0.86" stroke={accent} strokeWidth="1" />
          <line x1="47.5" y1="45" x2="52.5" y2="45" stroke={accent} strokeWidth="1.2" />
        </g>
      )}
      {hasHeadphones && (
        <g>
          <path
            d="M25.5 46 C25.5 18 74.5 18 74.5 46"
            fill="none"
            stroke="#1C2935"
            strokeWidth="3.2"
          />
          <rect x="22" y="41" width="5.5" height="13" rx="2.5" fill="#141B24" stroke={accent} strokeWidth="0.9" />
          <rect x="72.5" y="41" width="5.5" height="13" rx="2.5" fill="#141B24" stroke={accent} strokeWidth="0.9" />
        </g>
      )}
    </svg>
  );
};

interface Character2DAvatarProps {
  heroId?: PlayableHeroId | string | null;
  characterClass?: string | null;
  appearance?: CharacterAppearance | null;
  humanConfig?: HumanAvatarConfig | null;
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
  heroId,
  characterClass,
  appearance,
  humanConfig,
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

  const resolvedHuman = useMemo(
    () => humanConfig || resolveHumanAvatarConfig(appearance, heroId, characterClass),
    [humanConfig, appearance, heroId, characterClass]
  );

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
            alt="Player portrait"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <HumanAvatarPortrait config={resolvedHuman} className="w-full h-full" />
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
