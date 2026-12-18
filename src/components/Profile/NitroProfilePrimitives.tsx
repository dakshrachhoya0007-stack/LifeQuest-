import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import {
  Check,
  Crown,
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  NameEffectId,
  NitroAvatarFrameId,
  NitroBannerPresetId,
  NitroProfileConfig,
  NitroProfileThemeId,
  PresenceStatus,
  ProfileBadgeId,
} from '../../types/game';
import {
  DEFAULT_NITRO_PROFILE,
  getNameEffectClass,
  isAnimatedImageUrl,
  NAME_EFFECT_PRESETS,
  NITRO_AVATAR_FRAMES,
  NITRO_BANNER_PRESETS,
  NITRO_PROFILE_THEMES,
  normalizeNitroProfile,
  PROFILE_BADGE_PRESETS,
  ProfileRarityTier,
  sanitizeAnimatedMediaUrl,
} from '../../data/nitroProfileThemes';
import { PresenceBadge } from '../Brand/PresenceBadge';
import { RpgModalWrapper } from '../Motion/RpgMotionPrimitives';
import { pushCyberToast } from '../../utils/cyberToastBus';

interface NitroAnimatedBannerProps {
  bannerPresetId?: NitroBannerPresetId;
  customBannerUrl?: string | null;
  rarityTier?: ProfileRarityTier;
  heightClassName?: string;
  className?: string;
  children?: React.ReactNode;
}

export const NitroAnimatedBanner: React.FC<NitroAnimatedBannerProps> = ({
  bannerPresetId = 'cyber-aurora',
  customBannerUrl,
  rarityTier = 'rare',
  heightClassName = 'h-32',
  className = '',
  children,
}) => {
  const prefersReduced = useReducedMotion();
  const safeCustomBanner = sanitizeAnimatedMediaUrl(customBannerUrl);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [safeCustomBanner]);

  const preset = NITRO_BANNER_PRESETS[bannerPresetId] || NITRO_BANNER_PRESETS['cyber-aurora'];
  const showCustomImg = Boolean(safeCustomBanner && !imgFailed);
  const isHighTier = rarityTier === 'epic' || rarityTier === 'legendary';

  return (
    <div
      className={`relative overflow-hidden ${heightClassName} ${className}`}
      style={{
        background: preset.gradient,
      }}
    >
      {/* Custom Animated GIF / WebP / Image Banner */}
      {showCustomImg && safeCustomBanner && (
        <img
          src={safeCustomBanner}
          alt="Animated profile banner"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      )}

      {/* Animated Cyber Aurora / Grid Overlay when using Preset (or subtle tint over custom) */}
      {!showCustomImg && (
        <>
          <div
            aria-hidden="true"
            className={`absolute inset-0 ${prefersReduced ? '' : 'nitro-banner-aura'}`}
            style={{
              background: `radial-gradient(circle at 20% 25%, ${preset.primaryColor}55, transparent 52%), radial-gradient(circle at 82% 70%, ${preset.secondaryColor}50, transparent 55%), radial-gradient(circle at 50% 10%, ${preset.accentColor}30, transparent 48%)`,
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 cyber-grid-backdrop opacity-35"
          />
        </>
      )}

      {/* Subtle Darkening Scrim for Legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#0B1018] via-[#0B1018]/25 to-transparent"
      />

      {/* Legendary / Epic Floating Neon Sparks */}
      {isHighTier && !prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-75"
        >
          <span
            className="absolute top-4 left-[14%] w-1.5 h-1.5 rounded-full animate-ping"
            style={{ backgroundColor: preset.accentColor, animationDuration: '3.2s' }}
          />
          <span
            className="absolute top-8 right-[22%] w-1.5 h-1.5 rounded-full animate-ping"
            style={{ backgroundColor: preset.primaryColor, animationDuration: '4.1s' }}
          />
          <span
            className="absolute bottom-6 left-[58%] w-1 h-1 rounded-full animate-ping"
            style={{ backgroundColor: preset.secondaryColor, animationDuration: '3.6s' }}
          />
        </div>
      )}

      {/* Optional Animated GIF/WebP Pill Indicator */}
      {showCustomImg && safeCustomBanner && isAnimatedImageUrl(safeCustomBanner) && (
        <span className="absolute top-2.5 right-2.5 z-20 px-2 py-0.5 rounded-md bg-[#050609]/80 border border-[#00E5FF]/50 text-[9px] font-mono font-bold uppercase tracking-wider text-[#00E5FF] backdrop-blur-sm">
          ANIMATED
        </span>
      )}

      {children}
    </div>
  );
};

interface NitroAnimatedAvatarFrameProps {
  src: string;
  fallbackSrc?: string;
  alt: string;
  frameId?: NitroAvatarFrameId;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  presenceStatus?: PresenceStatus | string | null;
  rarityTier?: ProfileRarityTier;
  className?: string;
}

const AVATAR_SIZE_MAP: Record<
  'xs' | 'sm' | 'md' | 'lg' | 'xl',
  { outer: string; radius: string; innerRadius: string; badge: 'xs' | 'sm' | 'md'; pad: string }
> = {
  xs: { outer: 'w-9 h-9', radius: 'rounded-xl', innerRadius: 'rounded-[10px]', badge: 'xs', pad: 'p-[2px]' },
  sm: { outer: 'w-12 h-12', radius: 'rounded-2xl', innerRadius: 'rounded-[13px]', badge: 'xs', pad: 'p-[2.5px]' },
  md: { outer: 'w-20 h-20', radius: 'rounded-2xl', innerRadius: 'rounded-[14px]', badge: 'sm', pad: 'p-[3px]' },
  lg: { outer: 'w-24 h-24', radius: 'rounded-3xl', innerRadius: 'rounded-[21px]', badge: 'md', pad: 'p-[3px]' },
  xl: { outer: 'w-32 h-32', radius: 'rounded-3xl', innerRadius: 'rounded-[21px]', badge: 'md', pad: 'p-[3.5px]' },
};

export const NitroAnimatedAvatarFrame: React.FC<NitroAnimatedAvatarFrameProps> = ({
  src,
  fallbackSrc,
  alt,
  frameId = 'cyber-pulse',
  size = 'md',
  presenceStatus,
  rarityTier = 'rare',
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const normalizedFallback =
    fallbackSrc && fallbackSrc.trim().length > 0 ? fallbackSrc.trim() : null;
  const normalizedRawSrc = src && src.trim().length > 0 ? src.trim() : null;
  const safeSrc: string | null =
    sanitizeAnimatedMediaUrl(src) || normalizedFallback || normalizedRawSrc;
  const [activeSrc, setActiveSrc] = useState<string | null>(safeSrc);

  useEffect(() => {
    setActiveSrc(safeSrc);
  }, [safeSrc]);

  const frame = NITRO_AVATAR_FRAMES[frameId] || NITRO_AVATAR_FRAMES['cyber-pulse'];
  const dims = AVATAR_SIZE_MAP[size];
  const isAnimated = Boolean(activeSrc && isAnimatedImageUrl(activeSrc));

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      {/* Outer Ambient Neon Glow for Rare/Epic/Legendary */}
      {!prefersReduced && (rarityTier !== 'standard' || frame.isRare) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 blur-md opacity-60 rounded-3xl nitro-rarity-pulse"
          style={{
            background: frame.ringGradient,
          }}
        />
      )}

      {/* Animated Rotating Gradient Frame Container */}
      <div
        className={`relative ${dims.outer} ${dims.radius} ${dims.pad} overflow-hidden shadow-2xl`}
        style={{
          boxShadow: `0 0 24px -4px ${frame.glowColor}`,
        }}
      >
        <div
          aria-hidden="true"
          className={`absolute -inset-6 ${
            prefersReduced ? '' : frame.isRare ? 'nitro-plasma-ring' : 'nitro-plasma-ring-slow'
          }`}
          style={{
            background: frame.ringGradient,
          }}
        />

        <div
          className={`relative w-full h-full ${dims.innerRadius} overflow-hidden bg-[#050609] border border-white/10`}
        >
          {activeSrc ? (
            <img
              src={activeSrc}
              alt={alt}
              referrerPolicy="no-referrer"
              onError={() => {
                if (normalizedFallback && activeSrc !== normalizedFallback) {
                  setActiveSrc(normalizedFallback);
                } else {
                  setActiveSrc(null);
                }
              }}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#0B1018] font-['Space_Grotesk'] font-bold text-sm text-[#00E5FF]">
              {(alt || 'LQ').slice(0, 2).toUpperCase()}
            </div>
          )}
          {isAnimated && size !== 'xs' && (
            <span
              className="absolute bottom-1 left-1 px-1 py-0.2 rounded bg-[#050609]/85 border border-[#00E5FF]/50 text-[8px] font-mono font-bold text-[#00E5FF] leading-tight"
              title="Animated GIF/WebP Avatar"
            >
              GIF
            </span>
          )}
        </div>
      </div>

      {presenceStatus && (
        <PresenceBadge
          status={presenceStatus}
          size={dims.badge}
          className="absolute -bottom-0.5 -right-0.5 z-20 ring-2 ring-[#050609]"
        />
      )}
    </div>
  );
};

interface NitroProfileCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentConfig?: NitroProfileConfig | null;
  heroName: string;
  heroTitle: string;
  heroArtwork: string;
  level: number;
  presenceStatus?: PresenceStatus;
  onSave: (config: NitroProfileConfig) => Promise<{ success: boolean; error?: string }>;
}

export const NitroProfileCustomizerModal: React.FC<NitroProfileCustomizerModalProps> = ({
  isOpen,
  onClose,
  currentConfig,
  heroName,
  heroTitle,
  heroArtwork,
  level,
  presenceStatus = 'online',
  onSave,
}) => {
  const prefersReduced = useReducedMotion();
  const [draft, setDraft] = useState<NitroProfileConfig>(() =>
    normalizeNitroProfile(currentConfig)
  );
  const [avatarUrlInput, setAvatarUrlInput] = useState<string>(
    currentConfig?.customAvatarUrl || ''
  );
  const [bannerUrlInput, setBannerUrlInput] = useState<string>(
    currentConfig?.customBannerUrl || ''
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const previewCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const norm = normalizeNitroProfile(currentConfig);
    setDraft(norm);
    setAvatarUrlInput(norm.customAvatarUrl || '');
    setBannerUrlInput(norm.customBannerUrl || '');
    setErrorMsg(null);
  }, [isOpen, currentConfig]);

  useEffect(() => {
    if (!isOpen || prefersReduced || !previewCardRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        previewCardRef.current,
        { y: 10, opacity: 0.7 },
        { y: 0, opacity: 1, duration: 0.32, ease: 'power2.out' }
      );
    }, previewCardRef);
    return () => ctx.revert();
  }, [isOpen, draft.themeId, draft.frameId, draft.bannerPresetId, prefersReduced]);

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      setErrorMsg('Please choose a GIF, WebP, PNG, or JPG file under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const safe = sanitizeAnimatedMediaUrl(result);
      if (!safe) {
        setErrorMsg('Unsupported image format. Use GIF, WebP, PNG, or JPG.');
        return;
      }
      setErrorMsg(null);
      if (target === 'avatar') {
        setAvatarUrlInput(safe);
        setDraft(prev => ({ ...prev, customAvatarUrl: safe }));
      } else {
        setBannerUrlInput(safe);
        setDraft(prev => ({ ...prev, customBannerUrl: safe }));
      }
    };
    reader.readAsDataURL(file);
  };

  const applyUrlInput = (val: string, target: 'avatar' | 'banner') => {
    if (target === 'avatar') setAvatarUrlInput(val);
    else setBannerUrlInput(val);

    if (!val.trim()) {
      setErrorMsg(null);
      setDraft(prev => ({
        ...prev,
        [target === 'avatar' ? 'customAvatarUrl' : 'customBannerUrl']: null,
      }));
      return;
    }
    const safe = sanitizeAnimatedMediaUrl(val);
    if (!safe) {
      setErrorMsg('URL must start with https://, http://, or be a valid image upload.');
      return;
    }
    setErrorMsg(null);
    setDraft(prev => ({
      ...prev,
      [target === 'avatar' ? 'customAvatarUrl' : 'customBannerUrl']: safe,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const normalized = normalizeNitroProfile(draft);
      const res = await onSave(normalized);
      if (!res.success) {
        setErrorMsg(res.error || 'Could not save Nitro profile settings.');
        return;
      }
      pushCyberToast({
        title: 'Nitro Profile Updated',
        message: `${NITRO_PROFILE_THEMES[normalized.themeId].name} is now active across your card and profile.`,
        rarity:
          normalized.themeId === 'solar-sovereign' || normalized.themeId === 'aether-prism'
            ? 'legendary'
            : 'rare',
        badgeText: 'Nitro Style Equipped',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const activeTheme = NITRO_PROFILE_THEMES[draft.themeId];
  const previewAvatar = draft.customAvatarUrl || heroArtwork;

  return (
    <RpgModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      panelClassName="w-full max-w-4xl"
    >
      <div className="rounded-3xl border border-[#1C2935] bg-[#0B1018]/98 shadow-[0_24px_70px_-14px_rgba(0,229,255,0.18)] overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#1C2935] bg-[#111A24] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/50 flex items-center justify-center text-[#00E5FF]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-['Space_Grotesk'] font-black text-lg text-[#F5F7FA] tracking-wide">
                Profile &amp; Frame Studio
              </h2>
              <p className="text-xs text-[#A3AFBF]">
                Customize animated GIF/WebP avatars, plasma rings, banners, and themes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile studio"
            className="p-2 rounded-xl text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 max-h-[82vh] overflow-y-auto">
          {/* LEFT: Live Preview Card */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF] font-bold">
                Live Preview
              </span>
              <span
                className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border"
                style={{
                  color: activeTheme.accentHex,
                  borderColor: `${activeTheme.primaryHex}65`,
                  backgroundColor: `${activeTheme.primaryHex}18`,
                }}
              >
                {activeTheme.rarity}
              </span>
            </div>

            <div
              ref={previewCardRef}
              className="rounded-2xl overflow-hidden border-2 transition-all duration-300"
              style={{
                background: activeTheme.surfaceBg,
                borderColor: `${activeTheme.primaryHex}85`,
                boxShadow: `0 18px 46px -12px rgba(${activeTheme.glowRgba}, 0.55)`,
              }}
            >
              <NitroAnimatedBanner
                bannerPresetId={draft.bannerPresetId}
                customBannerUrl={draft.customBannerUrl}
                rarityTier={
                  activeTheme.rarity === 'Legendary' || activeTheme.rarity === 'Mythic'
                    ? 'legendary'
                    : activeTheme.rarity === 'Epic'
                    ? 'epic'
                    : 'rare'
                }
                heightClassName="h-28"
              />

              <div className="px-5 pb-5 -mt-11 relative z-10">
                <div className="flex items-end justify-between gap-3">
                  <NitroAnimatedAvatarFrame
                    src={previewAvatar}
                    fallbackSrc={heroArtwork}
                    alt={heroName}
                    frameId={draft.frameId}
                    size="md"
                    presenceStatus={presenceStatus}
                    rarityTier={
                      activeTheme.rarity === 'Legendary' || activeTheme.rarity === 'Mythic'
                        ? 'legendary'
                        : 'epic'
                    }
                  />
                  <span className="px-2.5 py-1 rounded-lg bg-[#050609]/90 border border-[#FFB547]/50 text-[#FFB547] font-mono font-bold text-xs inline-flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5" />
                    LVL {level}
                  </span>
                </div>

                <div className="mt-3">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h3 className={`font-['Space_Grotesk'] font-black text-base truncate ${getNameEffectClass(draft.nameEffectId)}`}>
                      {heroName}
                    </h3>
                    {draft.profileBadgeId &&
                      draft.profileBadgeId !== 'none' &&
                      PROFILE_BADGE_PRESETS[draft.profileBadgeId as ProfileBadgeId] && (
                        <span
                          className="text-sm shrink-0"
                          title={PROFILE_BADGE_PRESETS[draft.profileBadgeId as ProfileBadgeId].name}
                        >
                          {PROFILE_BADGE_PRESETS[draft.profileBadgeId as ProfileBadgeId].symbol}
                        </span>
                      )}
                  </div>
                  <p className="text-xs font-medium mt-0.5" style={{ color: activeTheme.accentHex }}>
                    {heroTitle}
                  </p>
                  <p className="text-[11px] text-[#A3AFBF] mt-2 leading-relaxed">
                    {activeTheme.name} · {NITRO_AVATAR_FRAMES[draft.frameId].name}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDraft(DEFAULT_NITRO_PROFILE);
                setAvatarUrlInput('');
                setBannerUrlInput('');
                setErrorMsg(null);
              }}
              className="w-full py-2 rounded-xl border border-[#1C2935] bg-[#050609]/80 hover:border-[#00E5FF]/50 text-xs font-semibold text-[#A3AFBF] hover:text-[#F5F7FA] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Default
            </button>
          </div>

          {/* RIGHT: Customization Controls */}
          <div className="lg:col-span-7 space-y-5">
            {errorMsg && (
              <div className="p-3 rounded-xl border border-[#FF5263]/60 bg-[#FF5263]/10 text-xs text-[#FF5263]">
                {errorMsg}
              </div>
            )}

            {/* 1. Profile Theme */}
            <div>
              <h3 className="text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#F5F7FA] mb-2.5 flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[#FF3CAC]" />
                Profile Theme
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(NITRO_PROFILE_THEMES) as NitroProfileThemeId[]).map(tid => {
                  const t = NITRO_PROFILE_THEMES[tid];
                  const selected = draft.themeId === tid;
                  return (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => setDraft(prev => ({ ...prev, themeId: tid }))}
                      className="p-2.5 rounded-xl border text-left transition-all duration-200 cursor-pointer hover:-translate-y-0.5"
                      style={{
                        borderColor: selected ? t.primaryHex : 'rgba(28, 41, 53, 0.9)',
                        background: selected ? `linear-gradient(145deg, ${t.primaryHex}20, rgba(5, 6, 9, 0.88))` : 'rgba(5, 6, 9, 0.7)',
                        boxShadow: selected ? `0 0 18px ${t.primaryHex}30` : 'none',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="w-5 h-5 rounded-full border border-white/25 shrink-0"
                          style={{ background: t.borderGradient }}
                        />
                        {selected && <Check className="w-3.5 h-3.5 text-[#00E5FF]" />}
                      </div>
                      <p className="text-xs font-bold text-[#F5F7FA] mt-1.5 truncate">{t.name}</p>
                      <p className="text-[10px] text-[#A3AFBF] truncate">{t.rarity}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Animated Avatar Frame */}
            <div>
              <h3 className="text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#F5F7FA] mb-2.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#00E5FF]" />
                Animated Avatar Frame
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(NITRO_AVATAR_FRAMES) as NitroAvatarFrameId[]).map(fid => {
                  const f = NITRO_AVATAR_FRAMES[fid];
                  const selected = draft.frameId === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setDraft(prev => ({ ...prev, frameId: fid }))}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#00E5FF] bg-[#15202B] shadow-[0_0_16px_rgba(0,229,255,0.22)]'
                          : 'border-[#1C2935] bg-[#050609]/70 hover:border-[#00E5FF]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="w-5 h-5 rounded-full p-[2px]"
                          style={{ background: f.ringGradient }}
                        >
                          <span className="block w-full h-full rounded-full bg-[#050609]" />
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-[#00E5FF]" />}
                      </div>
                      <p className="text-xs font-bold text-[#F5F7FA] mt-1.5 truncate">{f.name}</p>
                      <p className="text-[10px] text-[#A3AFBF] truncate">
                        {f.isRare ? 'Rare Plasma' : 'Standard Pulse'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Animated Banner Preset */}
            <div>
              <h3 className="text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#F5F7FA] mb-2.5 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#00E5FF]" />
                Animated Banner Preset
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(NITRO_BANNER_PRESETS) as NitroBannerPresetId[]).map(bid => {
                  const b = NITRO_BANNER_PRESETS[bid];
                  const selected = draft.bannerPresetId === bid && !draft.customBannerUrl;
                  return (
                    <button
                      key={bid}
                      type="button"
                      onClick={() => {
                        setBannerUrlInput('');
                        setDraft(prev => ({
                          ...prev,
                          bannerPresetId: bid,
                          customBannerUrl: null,
                        }));
                      }}
                      className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#00E5FF] bg-[#111A24]'
                          : 'border-[#1C2935] bg-[#050609]/70 hover:border-[#00E5FF]/50'
                      }`}
                    >
                      <div
                        className="h-7 w-full rounded-lg border border-white/10"
                        style={{ background: b.gradient }}
                      />
                      <p className="text-[11px] font-bold text-[#F5F7FA] mt-1.5 truncate">
                        {b.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3B. Name Effects & Profile Badges */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <h3 className="text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#F5F7FA] mb-2">
                  Name Effect
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(NAME_EFFECT_PRESETS) as NameEffectId[]).map(nid => {
                    const meta = NAME_EFFECT_PRESETS[nid];
                    const selected = (draft.nameEffectId || 'none') === nid;
                    return (
                      <button
                        key={nid}
                        type="button"
                        onClick={() => setDraft(prev => ({ ...prev, nameEffectId: nid }))}
                        className={`px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-[#00E5FF] bg-[#111A24]'
                            : 'border-[#1C2935] bg-[#050609]/70 hover:border-[#00E5FF]/50'
                        }`}
                      >
                        <span
                          className="block h-1.5 w-8 rounded-full mb-1"
                          style={{ background: meta.previewGradient }}
                        />
                        <span className="block text-[11px] font-semibold text-[#F5F7FA] truncate">
                          {meta.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#F5F7FA] mb-2">
                  Profile Badge
                </h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {(Object.keys(PROFILE_BADGE_PRESETS) as ProfileBadgeId[]).map(bid => {
                    const meta = PROFILE_BADGE_PRESETS[bid];
                    const selected = (draft.profileBadgeId || 'none') === bid;
                    return (
                      <button
                        key={bid}
                        type="button"
                        onClick={() => setDraft(prev => ({ ...prev, profileBadgeId: bid }))}
                        className={`px-2 py-2 rounded-xl border text-center transition-all cursor-pointer ${
                          selected
                            ? 'border-[#00E5FF] bg-[#111A24]'
                            : 'border-[#1C2935] bg-[#050609]/70 hover:border-[#00E5FF]/50'
                        }`}
                      >
                        <span className="block text-sm leading-none mb-1">{meta.symbol}</span>
                        <span className="block text-[10px] font-medium text-[#A3AFBF] truncate">
                          {meta.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 4. Custom Animated GIF / WebP Avatar & Banner */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#1C2935]">
              <div className="p-3 rounded-2xl border border-[#1C2935] bg-[#050609]/75 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#F5F7FA]">
                    Animated Avatar (GIF / WebP)
                  </span>
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FF3CAC]/15 border border-[#FF3CAC]/50 text-[10px] font-bold text-[#FF3CAC] hover:bg-[#FF3CAC]/25 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    Upload
                    <input
                      type="file"
                      accept="image/gif,image/webp,image/png,image/jpeg"
                      onChange={e => handleFileUpload(e, 'avatar')}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="url"
                  value={avatarUrlInput.startsWith('data:') ? '' : avatarUrlInput}
                  onChange={e => applyUrlInput(e.target.value, 'avatar')}
                  placeholder={
                    avatarUrlInput.startsWith('data:')
                      ? 'Uploaded GIF/WebP active'
                      : 'https://.../avatar.gif or .webp'
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#050609] border border-[#1C2935] focus:border-[#00E5FF] outline-none text-xs text-[#F5F7FA] placeholder:text-[#687586]"
                />
                {draft.customAvatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarUrlInput('');
                      setDraft(prev => ({ ...prev, customAvatarUrl: null }));
                    }}
                    className="text-[11px] text-[#A3AFBF] hover:text-[#FF5263] transition-colors cursor-pointer"
                  >
                    Use Default Emblem Instead
                  </button>
                )}
              </div>

              <div className="p-3 rounded-2xl border border-[#1C2935] bg-[#050609]/75 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#F5F7FA]">
                    Animated Banner (GIF / WebP)
                  </span>
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/50 text-[10px] font-bold text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    Upload
                    <input
                      type="file"
                      accept="image/gif,image/webp,image/png,image/jpeg"
                      onChange={e => handleFileUpload(e, 'banner')}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="url"
                  value={bannerUrlInput.startsWith('data:') ? '' : bannerUrlInput}
                  onChange={e => applyUrlInput(e.target.value, 'banner')}
                  placeholder={
                    bannerUrlInput.startsWith('data:')
                      ? 'Uploaded GIF/WebP banner active'
                      : 'https://.../banner.gif or .webp'
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#050609] border border-[#1C2935] focus:border-[#00E5FF] outline-none text-xs text-[#F5F7FA] placeholder:text-[#687586]"
                />
                {draft.customBannerUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setBannerUrlInput('');
                      setDraft(prev => ({ ...prev, customBannerUrl: null }));
                    }}
                    className="text-[11px] text-[#A3AFBF] hover:text-[#FF5263] transition-colors cursor-pointer"
                  >
                    Use Preset Animated Banner
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#1C2935] bg-[#050609]/90 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#1C2935] text-xs font-semibold text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-white/5 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="lq-btn lq-btn-primary px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Applying Style...' : 'Save Profile'}
          </button>
        </div>
      </div>
    </RpgModalWrapper>
  );
};
