import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { useGame } from '../../context/GameContext';
import { getHeroById, RPG_ATTRIBUTE_META } from '../../data/heroesData';
import { getCountryByCode } from '../../data/battleData';
import {
  ANIMATION_EFFECT_SLOTS,
  getAnimationEffectById,
} from '../../data/animationEffectsData';
import {
  EXERCISE_COUNTER_CATALOG,
  reconcileExerciseCounters,
  summarizeSeparateExerciseCounters,
} from '../../utils/exerciseCounters';
import {
  ArrowUpRight,
  Award,
  Camera,
  Crown,
  Dumbbell,
  Edit,
  Flag,
  Flame,
  Globe,
  Palette,
  Play,
  ShoppingBag,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { LegendTitleBadge } from '../Social/LegendTitleBadge';
import { Character2DAvatar } from './Character2DAvatar';
import { Character3DViewer } from '../world3d/Character3DViewer';
import { TrophyShowcasePanel } from './TrophyShowcasePanel';
import { FeatureTabBar } from '../Theme/FeatureThemePrimitives';
import {
  AnimatedCounter,
  AnimatedProgressBar,
  RpgScrollReveal,
  RpgSubTabTransition,
} from '../Motion/RpgMotionPrimitives';
import {
  NitroAnimatedBanner,
  NitroProfileCustomizerModal,
} from '../Profile/NitroProfilePrimitives';
import { AvatarCropUploadModal } from '../Profile/AvatarCropUploadModal';
import { AnimationEffectPreviewer } from '../Store/AnimationEffectPreviewer';
import {
  extractCustomAvatarUrl,
  NITRO_PROFILE_THEMES,
  normalizeNitroProfile,
  resolveProfileRarityTier,
} from '../../data/nitroProfileThemes';
import { getHeroArtwork } from '../../assets/images';
import { resolveHumanAvatarConfig } from '../../data/humanCharacterData';

export const CharacterView: React.FC = () => {
  const {
    user,
    stats,
    selectedHeroId,
    setShowHeroSelectModal,
    rpgAttributes,
    setActiveTab,
    characterSubTab,
    setCharacterSubTab,
    cosmeticsState,
    hallOfLegends,
    equippedLegendMap,
    equipGlobalLegendTitle,
    identityState,
    museumData,
    achievements,
    guilds,
    fitnessSessions,
    updateUser,
    myEffectivePresence,
    animationEffectsState,
    triggerAnimationFx,
    equipAnimationEffect,
  } = useGame();

  const prefersReduced = useReducedMotion();
  const [showNitroStudio, setShowNitroStudio] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [showExerciseBreakdown, setShowExerciseBreakdown] = useState(false);
  const [stagePlayKey, setStagePlayKey] = useState(0);
  const heroStageCardRef = useRef<HTMLDivElement | null>(null);

  const nitro = normalizeNitroProfile(user?.nitroProfile);
  const nitroTheme = NITRO_PROFILE_THEMES[nitro.themeId];
  const customAvatarUrl = extractCustomAvatarUrl(nitro.customAvatarUrl || user?.googleAvatar);
  const profileRarity = resolveProfileRarityTier({
    level: stats.level,
    hasLegendTitle: Boolean(user?.legendTitle),
    nitroThemeId: nitro.themeId,
  });

  useEffect(() => {
    if (prefersReduced || !heroStageCardRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from(heroStageCardRef.current, {
        y: 16,
        opacity: 0,
        scale: 0.985,
        duration: 0.45,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, heroStageCardRef);
    return () => ctx.revert();
  }, [prefersReduced]);

  const separateCounterSummary = useMemo(() => {
    const reconciled = reconcileExerciseCounters(stats.exerciseCounters, fitnessSessions);
    return summarizeSeparateExerciseCounters(reconciled);
  }, [stats.exerciseCounters, fitnessSessions]);

  const authoritativePrCount =
    museumData?.personalBestCount ??
    museumData?.personalBests.length ??
    identityState?.lifetimeStats.totalPersonalRecords ??
    0;

  const lifetime = identityState?.lifetimeStats;
  const heroDef = getHeroById(selectedHeroId);
  const humanConfig = useMemo(
    () => resolveHumanAvatarConfig(cosmeticsState?.appearance, selectedHeroId, user?.characterClass),
    [cosmeticsState?.appearance, selectedHeroId, user?.characterClass]
  );

  const xpPercent = Math.min(
    100,
    Math.round((stats.playerXP / Math.max(1, stats.playerXPNextLevel)) * 100)
  );
  const xpRemaining = Math.max(0, stats.playerXPNextLevel - stats.playerXP);

  const equippedLegend = user
    ? user.legendTitle
      ? {
          achievementId:
            hallOfLegends.find(h => h.ownedByCurrentUser && h.titleTag === user.legendTitle)?.id || '',
          titleTag: user.legendTitle,
          titleStyle: user.legendTitleStyle || ('gold' as const),
          emblemIcon: user.legendEmblem || 'Crown',
        }
      : equippedLegendMap[user.id]
    : undefined;
  const ownedLegends = hallOfLegends.filter(h => h.ownedByCurrentUser);
  const unlockedAchievementsCount = achievements.filter(a => a.unlocked).length;

  const myCountry = useMemo(() => getCountryByCode(user?.countryCode), [user?.countryCode]);
  const myGuild = useMemo(() => guilds.find(g => g.isMember) || null, [guilds]);

  const showcaseFx = getAnimationEffectById(
    animationEffectsState?.equippedBySlot?.profile_showcase
  );
  const entranceFx = getAnimationEffectById(
    animationEffectsState?.equippedBySlot?.character_entrance
  );
  const stageOverlayFx = showcaseFx || entranceFx || null;

  const ownedEffectsBySlot = useMemo(() => {
    const map: Record<string, number> = {};
    for (const id of animationEffectsState?.ownedEffectIds || []) {
      const def = getAnimationEffectById(id);
      if (def) map[def.slot] = (map[def.slot] || 0) + 1;
    }
    return map;
  }, [animationEffectsState?.ownedEffectIds]);

  const activeSubTab = characterSubTab === 'trophies' ? 'trophies' : 'overview';

  return (
    <div className="space-y-8 pb-14 max-w-[1360px] mx-auto">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1C2935] pb-4">
        <div>
          <span className="text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-[0.22em] text-[#00E5FF]">
            Athlete Profile
          </span>
          <h1 className="text-2xl sm:text-3xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tracking-tight mt-0.5">
            {user?.characterName || user?.username || heroDef.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-['Space_Grotesk'] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Edit className="w-3.5 h-3.5 text-[#00E5FF]" />
            Edit in Settings
          </button>

          <FeatureTabBar
            themeId="character"
            layoutId="character-subtab-pill"
            ariaLabel="Profile sections"
            activeId={activeSubTab}
            onSelect={id => setCharacterSubTab(id)}
            tabs={[
              { id: 'overview', label: 'Overview', icon: User },
              { id: 'trophies', label: 'Trophies', icon: Trophy },
            ]}
          />
        </div>
      </div>

      <RpgSubTabTransition tabKey={activeSubTab}>
        {activeSubTab === 'trophies' ? (
          <TrophyShowcasePanel />
        ) : (
          <div className="space-y-8">
            {/* 1. HERO PROFILE STAGE: Picture + Username + Level/XP + Country + Guild + 3D Character & FX */}
            <div
              ref={heroStageCardRef}
              className="relative rounded-3xl overflow-hidden border-2 transition-all duration-300"
              style={{
                background: nitroTheme.surfaceBg,
                borderColor: `${nitroTheme.primaryHex}80`,
                boxShadow: `0 22px 60px -14px rgba(${nitroTheme.glowRgba}, 0.42)`,
              }}
            >
              <NitroAnimatedBanner
                bannerPresetId={nitro.bannerPresetId}
                customBannerUrl={nitro.customBannerUrl}
                rarityTier={profileRarity}
                heightClassName="h-32 sm:h-40"
              >
                <div className="relative z-10 h-full px-6 py-4 flex items-start justify-between gap-3">
                  <span
                    className="px-2.5 py-1 rounded-lg bg-[#050609]/80 border text-[10px] font-mono font-bold uppercase tracking-wider backdrop-blur-sm"
                    style={{
                      color: nitroTheme.accentHex,
                      borderColor: `${nitroTheme.primaryHex}65`,
                    }}
                  >
                    {profileRarity.toUpperCase()} · {stats.aetherRank}
                  </span>

                  <button
                    type="button"
                    onClick={() => setShowNitroStudio(true)}
                    className="cyber-btn px-3 py-1.5 rounded-xl bg-[#050609]/85 border border-[#FF3CAC]/65 hover:border-[#00E5FF] text-xs font-bold text-[#F5F7FA] inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
                  >
                    <Palette className="w-3.5 h-3.5 text-[#FF3CAC]" />
                    Banner &amp; Frame
                  </button>
                </div>
              </NitroAnimatedBanner>

              <div className="relative z-10 px-6 sm:px-8 pb-7 -mt-14 sm:-mt-16 flex flex-col lg:flex-row items-center lg:items-stretch gap-7 lg:gap-9">
                {/* Selected 3D Character + Showcase/Entrance Animation FX */}
                <div className="relative flex flex-col items-center justify-center shrink-0 w-full max-w-[300px]">
                  <div
                    className={`relative w-full p-2 rounded-3xl border shadow-2xl overflow-hidden ${
                      profileRarity === 'legendary' || profileRarity === 'epic'
                        ? 'nitro-holo-card'
                        : 'bg-[#0B1018]/95'
                    }`}
                    style={{
                      borderColor: `${nitroTheme.primaryHex}70`,
                      boxShadow: `0 0 34px rgba(${nitroTheme.glowRgba}, 0.28)`,
                    }}
                  >
                    {stageOverlayFx && (
                      <div className="absolute inset-0 z-10 pointer-events-none opacity-85">
                        <AnimationEffectPreviewer
                          effect={stageOverlayFx}
                          playKey={stagePlayKey}
                          overlayOnly
                        />
                      </div>
                    )}

                    <Character3DViewer
                      appearance={cosmeticsState?.appearance}
                      heroId={selectedHeroId}
                      characterClass={user?.characterClass}
                      initialPreset="three_quarter"
                      showCameraPresets={false}
                      showAnimationBar={false}
                      heightClassName="h-[260px] sm:h-[290px]"
                      accentHex={nitroTheme.primaryHex}
                    />

                    <div
                      className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-xl bg-[#050609]/95 border shadow-[0_6px_18px_rgba(2,8,20,0.9)] flex items-center gap-2 whitespace-nowrap z-20"
                      style={{ borderColor: `${nitroTheme.secondaryHex}95` }}
                    >
                      <span className="text-[10px] font-mono uppercase tracking-widest text-[#00E5FF]">
                        LV
                      </span>
                      <span className="font-['Space_Grotesk'] font-black text-base text-[#F5F7FA] tabular-nums leading-none">
                        <AnimatedCounter value={stats.level} />
                      </span>
                      <span className="text-[#1C2935]" aria-hidden="true">|</span>
                      <span className="text-[11px] font-semibold text-[#A3AFBF]">
                        {heroDef.name}
                      </span>
                    </div>
                  </div>

                  {entranceFx && (
                    <button
                      type="button"
                      onClick={() => {
                        setStagePlayKey(k => k + 1);
                        triggerAnimationFx('character_entrance', entranceFx.name);
                      }}
                      className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#050609] border border-[#00E5FF]/40 text-[11px] font-semibold text-[#00E5FF] hover:text-[#F5F7FA] cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      Replay {entranceFx.name}
                    </button>
                  )}
                </div>

                {/* Right: Profile Picture + Username + Level/XP + Country + Guild */}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-6 pt-2 lg:pt-14">
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row items-center lg:items-start gap-4 text-center sm:text-left">
                      {/* Profile Picture + Crop/Upload Trigger */}
                      <div className="relative shrink-0">
                        <Character2DAvatar
                          heroId={selectedHeroId}
                          characterClass={user?.characterClass}
                          appearance={cosmeticsState?.appearance}
                          customAvatarUrl={customAvatarUrl}
                          nitroFrameId={nitro.frameId}
                          presenceStatus={myEffectivePresence}
                          size="lg"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAvatarModal(true)}
                          className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#050609] border border-[#00E5FF]/50 hover:border-[#A3FF12] text-[11px] font-semibold text-[#00E5FF] hover:text-[#A3FF12] transition-colors cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          {customAvatarUrl ? 'Edit Photo' : 'Upload Photo'}
                        </button>
                      </div>

                      {/* Username, Rank, Country & Guild */}
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                          <h2 className="text-2xl sm:text-3xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tracking-wide truncate">
                            {user?.characterName || user?.username || heroDef.name}
                          </h2>
                          {equippedLegend && (
                            <LegendTitleBadge
                              title={equippedLegend.titleTag}
                              style={equippedLegend.titleStyle}
                              emblemIcon={equippedLegend.emblemIcon}
                              size="md"
                            />
                          )}
                        </div>

                        <p className="text-xs text-[#A3AFBF]">
                          <span className="text-[#00E5FF] font-semibold">@{user?.username}</span>
                          <span className="mx-1.5 text-[#687586]" aria-hidden="true">·</span>
                          <span>{heroDef.name} ({heroDef.title})</span>
                        </p>

                        {/* Country & Guild Badges */}
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                          {myCountry ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#050609] border border-[#1C2935] text-xs text-[#F5F7FA]">
                              <Globe className="w-3.5 h-3.5 text-[#00E5FF]" />
                              <span className="font-mono font-bold text-[#00E5FF]">{myCountry.code}</span>
                              <span>{myCountry.name}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveTab('settings')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#050609] border border-[#1C2935] hover:border-[#00E5FF]/50 text-xs text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                            >
                              <Globe className="w-3.5 h-3.5 text-[#687586]" />
                              Set Country in Settings
                            </button>
                          )}

                          {myGuild ? (
                            <button
                              type="button"
                              onClick={() => setActiveTab('guilds')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#050609] border border-[#A3FF12]/40 hover:border-[#A3FF12] text-xs text-[#F5F7FA] cursor-pointer"
                            >
                              <Flag className="w-3.5 h-3.5 text-[#A3FF12]" />
                              <span className="font-mono font-bold text-[#A3FF12]">[{myGuild.tag}]</span>
                              <span>{myGuild.name}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveTab('guilds')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#050609] border border-[#1C2935] hover:border-[#00E5FF]/50 text-xs text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                            >
                              <Flag className="w-3.5 h-3.5 text-[#687586]" />
                              Join a Guild
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Level & XP Bar + Primary Profile Actions */}
                  <div className="pt-4 border-t border-[#1C2935] space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-[#A3AFBF] uppercase tracking-wider text-[10px]">
                          Level {stats.level} Progress ({xpPercent}%)
                        </span>
                        <span className="font-bold text-[#00E5FF]">
                          {stats.playerXP.toLocaleString()} / {stats.playerXPNextLevel.toLocaleString()} XP
                        </span>
                      </div>
                      <AnimatedProgressBar
                        percentage={xpPercent}
                        className="w-full h-2.5 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden p-0.5"
                        barClassName="bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]"
                      />
                      <p className="text-[10px] font-mono text-[#687586] tabular-nums">
                        {xpRemaining.toLocaleString()} XP to Level {stats.level + 1}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => setActiveTab('customization')}
                        className="cyber-btn bg-[#00E5FF] text-[#050609] hover:brightness-110 px-4 py-2 text-xs font-bold font-['Space_Grotesk'] rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Palette className="w-3.5 h-3.5 text-[#050609]" />
                        Customize 3D Character
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowHeroSelectModal(true)}
                        className="cyber-btn bg-[#FFB547] text-[#050609] hover:brightness-105 px-4 py-2 text-xs font-bold font-['Space_Grotesk'] rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Users className="w-3.5 h-3.5 text-[#050609]" />
                        Switch Starter Preset
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('store')}
                        className="cyber-btn lq-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-[#FF3CAC]" />
                        Effects Store
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <AvatarCropUploadModal
              isOpen={showAvatarModal}
              onClose={() => setShowAvatarModal(false)}
            />

            <NitroProfileCustomizerModal
              isOpen={showNitroStudio}
              onClose={() => setShowNitroStudio(false)}
              currentConfig={user?.nitroProfile}
              heroName={user?.characterName || user?.username || heroDef.name}
              heroTitle={`${heroDef.name} · ${stats.aetherRank}`}
              heroArtwork={customAvatarUrl || getHeroArtwork(selectedHeroId, user?.characterClass)}
              level={stats.level}
              presenceStatus={myEffectivePresence}
              onSave={config => updateUser({ nitroProfile: config })}
            />

            {/* 2. EQUIPPED COSMETICS & ANIMATION EFFECTS */}
            <RpgScrollReveal>
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#1C2935]">
                  <div>
                    <h3 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#FF3CAC]" />
                      Equipped Cosmetics &amp; Animation Effects
                    </h3>
                    <p className="text-xs text-[#A3AFBF] mt-0.5">
                      Appearance loadout plus cosmetic Store FX across all 7 slots.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('store')}
                    className="text-xs font-semibold text-[#00E5FF] hover:text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer"
                  >
                    Browse Store Effects
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Active 3D Cosmetics Summary */}
                <div className="lq-surface rounded-2xl p-4 border border-[#1C2935] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-semibold text-[#F5F7FA]">3D Loadout:</span>
                    <span className="px-2 py-0.5 rounded bg-[#050609] border border-[#1C2935] text-[#00E5FF]">
                      Top: {humanConfig.topId.replace(/^top_/, '').replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#050609] border border-[#1C2935] text-[#A3AFBF]">
                      Hair: {humanConfig.hairStyleId.replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#050609] border border-[#1C2935] text-[#A3AFBF]">
                      Build: {Math.round((humanConfig.proportions?.buildScale ?? 1) * 100)}%
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#050609] border border-[#1C2935] text-[#A3FF12] tabular-nums">
                      {cosmeticsState?.unlockedIds?.length || 0} Cosmetics Owned
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('customization')}
                    className="text-xs font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                  >
                    Edit 3D Gear →
                  </button>
                </div>

                {/* 7 Animation Effect Slots */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {ANIMATION_EFFECT_SLOTS.map(slot => {
                    const equippedId = animationEffectsState?.equippedBySlot?.[slot.id] || null;
                    const effect = getAnimationEffectById(equippedId);
                    const ownedCount = ownedEffectsBySlot[slot.id] || 0;
                    return (
                      <div
                        key={slot.id}
                        className="lq-surface rounded-2xl p-3.5 border border-[#1C2935] flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-[#687586] block">
                              {slot.label}
                            </span>
                            <p className="text-xs font-['Space_Grotesk'] font-bold text-[#F5F7FA] truncate mt-0.5">
                              {effect ? effect.name : 'No Effect Equipped'}
                            </p>
                          </div>
                          {effect && (
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                              style={{ backgroundColor: effect.accentHex }}
                            />
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-[#1C2935]/70">
                          {effect ? (
                            <>
                              <button
                                type="button"
                                onClick={() => triggerAnimationFx(slot.id, effect.name)}
                                className="text-[#00E5FF] hover:text-[#F5F7FA] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Play className="w-3 h-3" />
                                Preview
                              </button>
                              <button
                                type="button"
                                onClick={() => void equipAnimationEffect(slot.id, null)}
                                className="text-[#A3AFBF] hover:text-[#FF5263] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                                Unequip
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="text-[#687586] tabular-nums">
                                {ownedCount > 0 ? `${ownedCount} owned` : 'None owned'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setActiveTab('store')}
                                className="text-[#FF3CAC] hover:text-[#F5F7FA] font-semibold cursor-pointer"
                              >
                                {ownedCount > 0 ? 'Equip →' : 'Unlock →'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </RpgScrollReveal>

            {/* 3. FITNESS STATS & ATTRIBUTES */}
            <RpgScrollReveal className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#1C2935]">
                <h3 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] flex items-center gap-2">
                  <Dumbbell className="w-4 h-4 text-[#00E5FF]" />
                  Fitness Stats &amp; Attributes
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('skill-tree')}
                  className="text-xs font-semibold text-[#00E5FF] hover:text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer"
                >
                  Open Skill Tree
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 4 Key Fitness KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Current Streak',
                    value: `${stats.currentStreak}d`,
                    sub: `Best ${Math.max(stats.currentStreak, lifetime?.longestStreak ?? 0)}d`,
                    color: 'text-[#FFB547]',
                    icon: Flame,
                  },
                  {
                    label: 'Workouts Completed',
                    value: `${Math.max(stats.totalWorkoutsCompleted, lifetime?.totalWorkouts ?? 0)}`,
                    sub: 'Logged sessions',
                    color: 'text-[#00E5FF]',
                    icon: Dumbbell,
                  },
                  {
                    label: 'Vision Reps',
                    value: `${Math.max(stats.totalVerifiedReps, lifetime?.totalVerifiedReps ?? 0)}`,
                    sub: 'Camera tracked',
                    color: 'text-[#A3FF12]',
                    icon: Zap,
                  },
                  {
                    label: 'Bosses Defeated',
                    value: `${Math.max(stats.totalBossesDefeated, lifetime?.totalBossesDefeated ?? 0)}`,
                    sub: `${authoritativePrCount} Personal Bests`,
                    color: 'text-[#FF3CAC]',
                    icon: Trophy,
                  },
                ].map(kpi => {
                  const Icon = kpi.icon;
                  return (
                    <div
                      key={kpi.label}
                      className="lq-surface rounded-2xl p-4 border border-[#1C2935] space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#A3AFBF]">
                        <span>{kpi.label}</span>
                        <Icon className={`w-3.5 h-3.5 ${kpi.color}`} />
                      </div>
                      <div className={`text-2xl font-mono font-black tabular-nums ${kpi.color}`}>
                        {kpi.value}
                      </div>
                      <div className="text-[11px] text-[#687586]">{kpi.sub}</div>
                    </div>
                  );
                })}
              </div>

              {/* Six Hero Attributes */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5 pt-2">
                {RPG_ATTRIBUTE_META.map(attr => {
                  const val = rpgAttributes[attr.key];
                  const pct = Math.min(100, Math.round((val / 40) * 100));
                  const isAffinity = heroDef.attributeFocus.includes(attr.key);
                  return (
                    <div key={attr.key} className="space-y-1.5 pb-3 border-b border-[#1C2935]/75">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span className="font-mono text-[11px] font-bold text-[#00E5FF]">
                            {attr.shortLabel}
                          </span>
                          <span className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                            {attr.label}
                          </span>
                        </div>
                        <span
                          className="font-mono text-lg font-black tabular-nums shrink-0"
                          style={{ color: isAffinity ? '#00E5FF' : '#F5F7FA' }}
                        >
                          <AnimatedCounter value={val} />
                        </span>
                      </div>
                      <AnimatedProgressBar
                        percentage={pct}
                        className="w-full h-2 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden"
                        barClassName={
                          isAffinity
                            ? 'bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]'
                            : 'bg-[#00E5FF]'
                        }
                        barStyle={isAffinity ? undefined : { backgroundColor: attr.accentHex }}
                        shimmer={isAffinity}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Collapsible Exercise Breakdown */}
              <div className="lq-surface rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setShowExerciseBreakdown(v => !v)}
                    aria-expanded={showExerciseBreakdown}
                    className="flex items-center gap-2 text-left cursor-pointer"
                  >
                    <Dumbbell className="w-4 h-4 text-[#00E5FF]" />
                    <span className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      Exercise Breakdown
                    </span>
                    <span className="text-xs font-semibold text-[#00E5FF] ml-1">
                      {showExerciseBreakdown ? 'Hide' : 'Show'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('vision-training')}
                    className="text-xs font-semibold text-[#00E5FF] hover:text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer"
                  >
                    Vision Training
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {showExerciseBreakdown && (
                  <div className="mt-4 pt-4 border-t border-[#1C2935] grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                    <div className="space-y-2 md:border-r md:border-[#1C2935] md:pr-5">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF] font-bold block">
                        Push-ups
                      </span>
                      <div className="flex items-baseline justify-between gap-2 py-2 border-b border-white/10">
                        <span className="text-[#F5F7FA] font-semibold">Push-ups Logged</span>
                        <span className="font-mono text-2xl font-black text-[#A3FF12] tabular-nums">
                          <AnimatedCounter value={separateCounterSummary.pushupsCount} />
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A3AFBF] tabular-nums">
                        {separateCounterSummary.pushupsSessions} session
                        {separateCounterSummary.pushupsSessions === 1 ? '' : 's'}
                      </p>
                    </div>

                    <div className="space-y-2 md:border-r md:border-[#1C2935] md:pr-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF] font-bold">
                          Repetitions (Reps)
                        </span>
                        <span className="font-mono text-[11px] text-[#A3AFBF] tabular-nums">
                          {separateCounterSummary.otherRepsTotal} total
                        </span>
                      </div>
                      <div className="divide-y divide-white/10">
                        {separateCounterSummary.repExercises.map(entry => (
                          <div
                            key={entry.exerciseType}
                            className="py-1.5 flex items-center justify-between gap-2"
                          >
                            <span className="text-[#A3AFBF]">{entry.label}</span>
                            <span className="font-mono font-bold text-[#F5F7FA] tabular-nums">
                              {entry.reps} reps
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#A3FF12] font-bold block">
                        Other Supported Exercises
                      </span>
                      <div className="divide-y divide-white/10">
                        {separateCounterSummary.otherSupportedExercises.map(entry => {
                          const meta = EXERCISE_COUNTER_CATALOG.find(
                            c => c.type === entry.exerciseType
                          );
                          const statLabel =
                            meta?.unit === 'units' && entry.reps > 0
                              ? `${entry.reps} holds · ${entry.durationMinutes}m`
                              : `${entry.sessions}x · ${entry.durationMinutes}m`;
                          return (
                            <div
                              key={entry.exerciseType}
                              className="py-1.5 flex items-center justify-between gap-2"
                            >
                              <span className="text-[#A3AFBF]">{entry.label}</span>
                              <span className="font-mono font-bold text-[#F5F7FA] tabular-nums">
                                {statLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </RpgScrollReveal>

            {/* 4. ACHIEVEMENTS & TITLES */}
            <RpgScrollReveal>
              <section className="lq-surface rounded-2xl p-5 border border-[#1C2935] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#FFB547]" />
                      Achievements &amp; Titles
                    </h3>
                    <p className="text-xs text-[#A3AFBF] mt-0.5 tabular-nums">
                      {unlockedAchievementsCount} / {achievements.length} Achievements Unlocked ·{' '}
                      {authoritativePrCount} Personal Bests · {ownedLegends.length} Legend Titles
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('hall-of-legends')}
                      className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Hall of Legends
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('museum')}
                      className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Records Vault
                    </button>
                  </div>
                </div>

                {ownedLegends.length > 0 && (
                  <div className="pt-3 border-t border-[#1C2935] flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-['Space_Grotesk'] uppercase tracking-wider text-[#FFB547] flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5" />
                      Equip Title:
                    </span>
                    {ownedLegends.map(entry => {
                      const isEquipped = equippedLegend?.titleTag === entry.titleTag;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => void equipGlobalLegendTitle(isEquipped ? null : entry.id)}
                          title={
                            isEquipped
                              ? 'Click to unequip title'
                              : `Equip [${entry.titleTag}]`
                          }
                          className={`inline-flex items-center gap-1 rounded-lg p-0.5 transition-all cursor-pointer ${
                            isEquipped
                              ? 'ring-1 ring-[#00E5FF] bg-[#111A24]'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          <LegendTitleBadge
                            title={entry.titleTag}
                            style={entry.titleStyle}
                            emblemIcon={entry.emblemIcon}
                            size="xs"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </RpgScrollReveal>
          </div>
        )}
      </RpgSubTabTransition>
    </div>
  );
};
