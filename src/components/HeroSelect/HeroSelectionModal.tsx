import React, { useEffect, useMemo, useState } from 'react';
import { PlayableHeroDefinition, PlayableHeroId } from '../../types/game';
import { PLAYABLE_HEROES, RPG_ATTRIBUTE_META } from '../../data/heroesData';
import { getStarterPresetForHero } from '../../data/humanCharacterData';
import { useGame } from '../../context/GameContext';
import { Character3DViewer } from '../world3d/Character3DViewer';
import { Character2DAvatar } from '../Character/Character2DAvatar';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Crown,
  Dumbbell,
  Footprints,
  Hand,
  Lock,
  Palette,
  Sparkles,
  X,
} from 'lucide-react';

interface HeroSelectionModalProps {
  isOpen: boolean;
  initialHeroId: PlayableHeroId;
  heroLocked?: boolean;
  canClose?: boolean;
  onConfirm: (heroId: PlayableHeroId) => Promise<{ success: boolean; error?: string } | void>;
  onClose?: () => void;
}

export const HeroSelectionModal: React.FC<HeroSelectionModalProps> = ({
  isOpen,
  initialHeroId,
  heroLocked = false,
  canClose = false,
  onConfirm,
  onClose,
}) => {
  const { heroEntitlement, setShowPremiumPreRegModal } = useGame();
  const [focusedHeroId, setFocusedHeroId] = useState<PlayableHeroId>(initialHeroId);
  const [confirmingChoice, setConfirmingChoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const focusedHero = useMemo(
    () => PLAYABLE_HEROES.find(h => h.id === focusedHeroId) || PLAYABLE_HEROES[0],
    [focusedHeroId]
  );

  const focusedPreset = useMemo(
    () => getStarterPresetForHero(focusedHero.id, focusedHero.mappedClass),
    [focusedHero.id, focusedHero.mappedClass]
  );

  const isHeroUnlocked = (hero: PlayableHeroDefinition): boolean => {
    if (!hero.isPremiumExclusive) return true;
    if (heroEntitlement?.isPremium) return true;
    if (heroEntitlement?.unlockedHeroIds?.includes(hero.id)) return true;
    if (heroEntitlement?.grandfatheredHeroIds?.includes(hero.id)) return true;
    if (heroLocked && initialHeroId === hero.id) return true;
    return false;
  };

  const isHeroGrandfathered = (hero: PlayableHeroDefinition): boolean => {
    if (!hero.isPremiumExclusive) return false;
    if (heroEntitlement?.isPremium) return false;
    return Boolean(
      heroEntitlement?.grandfatheredHeroIds?.includes(hero.id) ||
        (heroLocked && initialHeroId === hero.id)
    );
  };

  const focusedUnlocked = isHeroUnlocked(focusedHero);
  const focusedGrandfathered = isHeroGrandfathered(focusedHero);

  useEffect(() => {
    if (isOpen) {
      setFocusedHeroId(initialHeroId);
      setConfirmingChoice(false);
      setErrorMsg(null);
    }
  }, [isOpen, initialHeroId]);

  useEffect(() => {
    if (!isOpen || !canClose || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, canClose, onClose]);

  if (!isOpen) return null;

  const handleFinalConfirm = async () => {
    if (saving) return;
    if (!focusedUnlocked) {
      setErrorMsg('This character is Premium exclusive. Upgrade or pick a free starter preset.');
      setConfirmingChoice(false);
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await onConfirm(focusedHeroId);
      if (res && res.success === false) {
        setErrorMsg(res.error || 'Could not confirm your starting template right now.');
        setConfirmingChoice(false);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save your selection.');
      setConfirmingChoice(false);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenUpgrade = () => {
    onClose?.();
    setShowPremiumPreRegModal(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050609] text-[#F5F7FA] flex flex-col overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Choose Your Starting Athlete"
    >
      {/* Top Bar */}
      <header className="px-5 py-3.5 border-b border-[#1C2935] bg-[#0B1018] flex items-center justify-between gap-4 shrink-0">
        <div>
          <span className="text-[11px] font-['Space_Grotesk'] uppercase tracking-widest text-[#00E5FF] block">
            3D Human Athlete · 2 Free · 3 Premium Exclusive
          </span>
          <h2 className="text-lg sm:text-xl font-bold font-['Space_Grotesk'] text-[#F5F7FA]">
            {heroLocked ? 'Switch Starter Character' : 'Choose Your Starting Character'}
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-[#A3FF12] font-medium">
            <Palette className="w-3.5 h-3.5" />
            <span>Preview all 5 in 3D · Customize anytime</span>
          </span>
          {(canClose || heroLocked) && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="lq-btn lq-btn-secondary p-2 cursor-pointer"
              aria-label="Close starter selection"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left / Center: Live 3D Human Showcase */}
        <div className="lg:col-span-6 relative min-h-[420px] sm:min-h-[520px] bg-[#050609] border-b lg:border-b-0 lg:border-r border-[#1C2935] flex flex-col justify-between overflow-hidden">
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
            <div className="w-full max-w-[440px] relative">
              <Character3DViewer
                config={focusedPreset.config}
                heroId={focusedHero.id}
                characterClass={focusedHero.mappedClass}
                initialPreset="three_quarter"
                enableZoom
                showCameraPresets
                showAnimationBar
                heightClassName="h-[360px] sm:h-[430px]"
                accentHex={focusedHero.accentHex}
              />
              {!focusedUnlocked && (
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#050609]/90 border border-[#FFB547]/60 text-[10px] font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#FFB547] flex items-center gap-1.5 shadow-[0_0_16px_rgba(255,181,71,0.2)]">
                  <Lock className="w-3 h-3" />
                  Premium Preview
                </div>
              )}
            </div>
            <div className="mt-3 text-center">
              <div className="flex items-center justify-center gap-2">
                <span
                  className="text-[10px] font-mono uppercase tracking-widest font-bold"
                  style={{ color: focusedHero.accentHex }}
                >
                  {focusedHero.mappedClass} Focus · {focusedHero.archetype}
                </span>
                {focusedHero.isPremiumExclusive ? (
                  <span
                    className={`text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded border ${
                      focusedGrandfathered
                        ? 'border-[#A3FF12]/50 bg-[#A3FF12]/10 text-[#A3FF12]'
                        : focusedUnlocked
                        ? 'border-[#FFB547]/60 bg-[#FFB547]/15 text-[#FFB547]'
                        : 'border-[#FF3CAC]/50 bg-[#FF3CAC]/10 text-[#FF3CAC]'
                    }`}
                  >
                    {focusedGrandfathered
                      ? 'Grandfathered'
                      : focusedUnlocked
                      ? 'Premium Unlocked'
                      : 'Premium Locked'}
                  </span>
                ) : (
                  <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded border border-[#A3FF12]/45 bg-[#A3FF12]/10 text-[#A3FF12]">
                    Free
                  </span>
                )}
              </div>
              <h3 className="font-['Space_Grotesk'] font-bold text-xl text-[#F5F7FA] mt-1">
                {focusedPreset.name}
              </h3>
            </div>
          </div>

          {/* 5 Human Preset Thumb Strip */}
          <div className="relative z-10 px-4 py-3 bg-[#0B1018]/95 border-t border-[#1C2935] flex items-center justify-center gap-2.5 overflow-x-auto">
            {PLAYABLE_HEROES.map(hero => {
              const active = hero.id === focusedHeroId;
              const unlocked = isHeroUnlocked(hero);
              const preset = getStarterPresetForHero(hero.id, hero.mappedClass);
              return (
                <button
                  key={hero.id}
                  type="button"
                  onClick={() => {
                    setFocusedHeroId(hero.id);
                    setConfirmingChoice(false);
                    setErrorMsg(null);
                  }}
                  className={`group flex items-center gap-2 px-2.5 py-1.5 rounded-xl border transition-all shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#111A24] border-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.22)]'
                      : 'bg-[#050609] border-[#1C2935] hover:border-[#00E5FF]/50 opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="relative">
                    <Character2DAvatar
                      humanConfig={preset.config}
                      size="sm"
                      showBanner={false}
                      className="scale-90"
                    />
                    {!unlocked && (
                      <span
                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#050609] border border-[#FFB547] flex items-center justify-center"
                        title="Premium Exclusive"
                      >
                        <Lock className="w-2.5 h-2.5 text-[#FFB547]" />
                      </span>
                    )}
                  </div>
                  <div className="text-left hidden sm:block">
                    <span className="text-[11px] font-['Space_Grotesk'] font-bold text-[#F5F7FA] block leading-tight">
                      {preset.name}
                    </span>
                    <span
                      className={`text-[9px] block leading-tight ${
                        unlocked ? 'text-[#00E5FF]' : 'text-[#FFB547]'
                      }`}
                    >
                      {hero.isPremiumExclusive ? (unlocked ? 'Premium' : 'Locked · Premium') : 'Free'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Athlete Profile, Focus & Confirmation */}
        <div className="lg:col-span-6 p-5 sm:p-6 lg:p-8 bg-[#0B1018] flex flex-col justify-between gap-5 overflow-y-auto">
          <div className="space-y-5">
            <div>
              <span className="text-[11px] uppercase tracking-widest text-[#00E5FF] font-semibold block mb-2">
                Preview All 5 Starter Athletes (2 Free · 3 Premium)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {PLAYABLE_HEROES.map(hero => {
                  const selected = hero.id === focusedHeroId;
                  const unlocked = isHeroUnlocked(hero);
                  const grandfathered = isHeroGrandfathered(hero);
                  const preset = getStarterPresetForHero(hero.id, hero.mappedClass);
                  return (
                    <button
                      key={hero.id}
                      type="button"
                      onClick={() => {
                        setFocusedHeroId(hero.id);
                        setConfirmingChoice(false);
                        setErrorMsg(null);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? unlocked
                            ? 'bg-[#111A24] border-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.2)]'
                            : 'bg-[#111A24] border-[#FFB547] shadow-[0_0_16px_rgba(255,181,71,0.18)]'
                          : 'bg-[#050609] border-[#1C2935] hover:border-[#00E5FF]/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-['Space_Grotesk'] font-bold text-[#F5F7FA] truncate">
                            {preset.name}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-semibold block truncate mt-0.5 ${
                            !hero.isPremiumExclusive
                              ? 'text-[#A3FF12]'
                              : grandfathered
                              ? 'text-[#A3FF12]'
                              : unlocked
                              ? 'text-[#FFB547]'
                              : 'text-[#FFB547]'
                          }`}
                        >
                          {!hero.isPremiumExclusive
                            ? 'FREE STARTER'
                            : grandfathered
                            ? 'GRANDFATHERED'
                            : unlocked
                            ? 'PREMIUM UNLOCKED'
                            : 'PREMIUM EXCLUSIVE'}
                        </span>
                      </div>
                      {!unlocked ? (
                        <Lock className="w-4 h-4 text-[#FFB547] shrink-0" />
                      ) : selected ? (
                        <Check className="w-4 h-4 text-[#00E5FF] shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#FF5263]/12 border border-[#FF5263]/45 text-xs text-[#F5F7FA] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#FF5263] shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="p-5 rounded-2xl bg-[#050609] border border-[#1C2935] space-y-4">
              <div className="flex items-start justify-between gap-2 flex-wrap border-b border-[#1C2935] pb-3">
                <div>
                  <h3 className="font-['Space_Grotesk'] font-bold text-xl text-[#F5F7FA]">
                    {focusedPreset.name}
                  </h3>
                  <p className="text-xs text-[#00E5FF] font-medium mt-0.5">{focusedPreset.tagline}</p>
                </div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF] font-bold">
                  {focusedHero.mappedClass} Focus
                </span>
              </div>

              <p className="text-xs text-[#F5F7FA]/90 leading-relaxed">{focusedPreset.bio}</p>

              {/* Signature Techniques */}
              <div className="space-y-2 pt-1">
                <span className="text-[10px] uppercase tracking-wider text-[#00E5FF] font-bold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Training Perks
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {focusedHero.abilities.map(ab => (
                    <div
                      key={ab.name}
                      className="p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-1"
                    >
                      <span className="text-xs font-['Space_Grotesk'] font-bold text-[#F5F7FA] block">
                        {ab.name}
                      </span>
                      <p className="text-[11px] text-[#A3AFBF] leading-snug">{ab.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bodyweight Conditioning & Attribute Focus */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-[#00E5FF] font-bold flex items-center gap-1">
                    <Dumbbell className="w-3 h-3" /> Movement Profile
                  </span>
                  <ul className="space-y-1">
                    <li className="text-[11px] text-[#F5F7FA]/90 flex items-center gap-1.5">
                      <Hand className="w-2.5 h-2.5 text-[#00E5FF] shrink-0" />
                      <span>Upper: {focusedHero.bodyweightDisciplines.handsFocus}</span>
                    </li>
                    <li className="text-[11px] text-[#F5F7FA]/90 flex items-center gap-1.5">
                      <Footprints className="w-2.5 h-2.5 text-[#00E5FF] shrink-0" />
                      <span>Lower: {focusedHero.bodyweightDisciplines.legsFocus}</span>
                    </li>
                  </ul>
                </div>

                <div className="p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-[#00E5FF] font-bold flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Attribute Focus
                  </span>
                  <div className="space-y-1">
                    {focusedHero.attributeFocus.map(attrKey => {
                      const meta = RPG_ATTRIBUTE_META.find(m => m.key === attrKey);
                      return (
                        <div key={attrKey} className="text-[11px] flex items-center justify-between">
                          <span className="text-[#F5F7FA]/90 font-medium">
                            {meta?.label || attrKey}
                          </span>
                          <span className="font-mono text-[10px] text-[#00E5FF]">
                            {meta?.shortLabel} Focus
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Confirm Selection or Premium Unlock Prompt */}
          <div className="pt-2 space-y-3">
            {!focusedUnlocked ? (
              <div className="p-4 rounded-2xl bg-[#050609] border border-[#FFB547]/60 space-y-3 shadow-[0_0_24px_rgba(255,181,71,0.12)]">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FFB547]/15 border border-[#FFB547]/40 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4 text-[#FFB547]" />
                  </div>
                  <div>
                    <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      {focusedPreset.name} is a Premium Character
                    </h4>
                    <p className="text-xs text-[#A3AFBF] mt-0.5 leading-relaxed">
                      Marcus Vance and Aria Chen are unlocked free for all players. Reserve Founding Member Premium to unlock Kenji Sato, Zara Okafor, and Lucas Silva.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={handleOpenUpgrade}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#FFB547] hover:brightness-110 text-[#050609] text-xs font-['Space_Grotesk'] font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    Pre-Register / Unlock Premium
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedHeroId('fallen_knight');
                      setErrorMsg(null);
                    }}
                    className="lq-btn lq-btn-secondary py-3 px-4 text-xs cursor-pointer"
                  >
                    Switch to Free Starter
                  </button>
                </div>
              </div>
            ) : !confirmingChoice ? (
              <>
                <div className="p-3 rounded-xl bg-[#050609] border border-[#1C2935] flex items-start gap-2.5 text-xs text-[#A3AFBF]">
                  <Palette className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#00E5FF]">Customizable Anytime:</strong> Choose your
                    athlete preset here — customize hair, face, skin tone, clothing, and gear in the 3D Studio anytime.
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setConfirmingChoice(true)}
                  className="lq-btn lq-btn-primary w-full py-3.5 px-6 text-sm font-['Space_Grotesk'] font-bold tracking-wider cursor-pointer"
                >
                  {heroLocked ? `Switch to ${focusedPreset.name}` : `Start with ${focusedPreset.name}`}
                </button>
              </>
            ) : (
              <div className="p-4 rounded-2xl bg-[#050609] border-2 border-[#00E5FF] space-y-3 shadow-[0_0_24px_rgba(0,229,255,0.2)]">
                <div>
                  <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                    Confirm Athlete Preset: {focusedPreset.name}?
                  </h4>
                  <p className="text-xs text-[#A3AFBF] mt-1 leading-relaxed">
                    Your 3D profile will use <strong className="text-[#00E5FF]">{focusedPreset.name}</strong> ({focusedHero.mappedClass} focus). You can customize your appearance whenever you want.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmingChoice(false)}
                    className="lq-btn lq-btn-secondary sm:w-1/2 py-3 px-4 text-xs cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Preview Others</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleFinalConfirm}
                    className="lq-btn lq-btn-primary font-bold sm:w-1/2 py-3 px-4 text-xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-[#050609]" />
                    <span>{saving ? 'Saving...' : 'Confirm & Continue'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

