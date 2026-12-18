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
  Camera,
  Check,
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
  X,
  Zap,
  ArrowUpRight,
  Award,
} from 'lucide-react';
import { LegendTitleBadge } from '../Social/LegendTitleBadge';
import { Character2DAvatar } from './Character2DAvatar';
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
  getNameEffectClass,
  NITRO_PROFILE_THEMES,
  normalizeNitroProfile,
  PROFILE_BADGE_PRESETS,
  resolveProfileRarityTier,
  resolveUserCustomAvatarUrl,
} from '../../data/nitroProfileThemes';
import { getHeroArtwork } from '../../assets/images';
import { MANUAL_PRESENCE_OPTIONS, PRESENCE_STATUS_META } from '../../utils/presence';
import { PresenceBadge } from '../Brand/PresenceBadge';
import { fetchRankedHistoryServer } from '../../services/battleService';
import type { BattleSeasonHistoryEntry, RankedOverviewResponse } from '../../types/game';
import { RankTierBadge } from '../Battle/RankTierBadge';
import { Swords } from 'lucide-react';

export const CharacterView: React.FC = () => {
  const {
    user,
    stats,
    selectedHeroId,
    rpgAttributes,
    setActiveTab,
    characterSubTab,
    setCharacterSubTab,
    cosmeticsState,
    marketplaceState,
    hallOfLegends,
    equippedLegendMap,
    equipGlobalLegendTitle,
    identityState,
    museumData,
    achievements,
    guilds,
    fitnessSessions,
    updateUser,
    myManualPresence,
    myEffectivePresence,
    setManualPresenceStatus,
    animationEffectsState,
    triggerAnimationFx,
    equipAnimationEffect,
  } = useGame();

  const prefersReduced = useReducedMotion();
  const [showNitroStudio, setShowNitroStudio] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [showExerciseBreakdown, setShowExerciseBreakdown] = useState(false);
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(user?.bio || '');
  const [savingBio, setSavingBio] = useState(false);
  const [stagePlayKey, setStagePlayKey] = useState(0);
  const heroStageCardRef = useRef<HTMLDivElement | null>(null);
  const [rankedData, setRankedData] = useState<{
    seasonNumber: number;
    seasonName: string;
    currentStandings: RankedOverviewResponse['standings'];
    history: BattleSeasonHistoryEntry[];
  } | null>(null);

  useEffect(() => {
    setBioDraft(user?.bio || '');
  }, [user?.bio]);

  useEffect(() => {
    if (!user?.id) {
      setRankedData(null);
      return;
    }
    let active = true;
    fetchRankedHistoryServer(user.id)
      .then(res => {
        if (active) setRankedData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  const nitro = normalizeNitroProfile(user?.nitroProfile);
  const nitroTheme = NITRO_PROFILE_THEMES[nitro.themeId];
  const customAvatarUrl = resolveUserCustomAvatarUrl(user);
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
  const activeBadge =
    nitro.profileBadgeId !== 'none' ? PROFILE_BADGE_PRESETS[nitro.profileBadgeId] : null;
  const displayName = user?.characterName || user?.username || 'Player';

  const handleSaveBio = async () => {
    if (savingBio) return;
    setSavingBio(true);
    await updateUser({ bio: bioDraft.trim().slice(0, 180) });
    setSavingBio(false);
    setEditingBio(false);
  };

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
            {/* 1. PLAYER PROFILE CARD: Uploaded Photo + Display Name + Level/XP + Status + Bio + Themes */}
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
                heightClassName="h-36 sm:h-44"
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

                <div className="relative z-20 h-full px-6 py-4 flex items-start justify-between gap-3">
                  <span
                    className="px-2.5 py-1 rounded-lg bg-[#050609]/85 border text-[10px] font-mono font-bold uppercase tracking-wider backdrop-blur-sm"
                    style={{
                      color: nitroTheme.accentHex,
                      borderColor: `${nitroTheme.primaryHex}65`,
                    }}
                  >
                    {profileRarity.toUpperCase()} · {stats.aetherRank}
                  </span>

                  <div className="flex items-center gap-2">
                    {stageOverlayFx && (
                      <button
                        type="button"
                        onClick={() => {
                          setStagePlayKey(k => k + 1);
                          triggerAnimationFx(stageOverlayFx.slot, stageOverlayFx.name);
                        }}
                        className="cyber-btn px-3 py-1.5 rounded-xl bg-[#050609]/85 border border-[#00E5FF]/55 hover:border-[#A3FF12] text-xs font-semibold text-[#00E5FF] inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3 h-3" />
                        Replay FX
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowNitroStudio(true)}
                      className="cyber-btn px-3 py-1.5 rounded-xl bg-[#050609]/85 border border-[#FF3CAC]/65 hover:border-[#00E5FF] text-xs font-bold text-[#F5F7FA] inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#FF3CAC]" />
                      Banner, Theme &amp; Name FX
                    </button>
                  </div>
                </div>
              </NitroAnimatedBanner>

              <div className="relative z-10 px-6 sm:px-8 pb-7 -mt-14 sm:-mt-16 flex flex-col lg:flex-row items-center lg:items-start gap-6 lg:gap-8">
                {/* Avatar & Photo Upload */}
                <div className="relative flex flex-col items-center shrink-0">
                  <div className="relative">
                    <Character2DAvatar
                      heroId={selectedHeroId}
                      characterClass={user?.characterClass}
                      appearance={cosmeticsState?.appearance}
                      customAvatarUrl={customAvatarUrl}
                      displayName={displayName}
                      nitroFrameId={nitro.frameId}
                      presenceStatus={myEffectivePresence}
                      size="xl"
                    />
                    <div
                      className="mt-2.5 px-3 py-1 rounded-xl bg-[#050609]/95 border flex items-center justify-center gap-2 whitespace-nowrap"
                      style={{ borderColor: `${nitroTheme.secondaryHex}75` }}
                    >
                      <span className="text-[10px] font-mono uppercase tracking-widest text-[#00E5FF]">
                        LV
                      </span>
                      <span className="font-['Space_Grotesk'] font-black text-base text-[#F5F7FA] tabular-nums leading-none">
                        <AnimatedCounter value={stats.level} />
                      </span>
                      <span className="text-[#1C2935]" aria-hidden="true">|</span>
                      <span className="text-[11px] font-semibold text-[#A3AFBF]">
                        {user?.characterClass || 'Athlete'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAvatarModal(true)}
                    className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D111A] border border-[#3B82F6]/55 hover:border-[#60A5FA] text-xs font-semibold text-[#60A5FA] hover:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {customAvatarUrl ? 'Change / Replace Photo' : 'Upload Photo'}
                  </button>
                </div>

                {/* Identity, Presence, Bio, XP Bar */}
                <div className="flex-1 min-w-0 w-full flex flex-col justify-between gap-5 pt-2 lg:pt-16">
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1 text-center sm:text-left">
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                          <h2
                            className={`text-2xl sm:text-3xl font-black font-['Space_Grotesk'] tracking-wide truncate ${getNameEffectClass(
                              nitro.nameEffectId
                            )}`}
                          >
                            {displayName}
                          </h2>
                          {activeBadge && (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#050609]/90 border text-[11px] font-bold"
                              style={{
                                color: activeBadge.accentHex,
                                borderColor: `${activeBadge.accentHex}55`,
                              }}
                            >
                              {activeBadge.name}
                            </span>
                          )}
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
                          <span>{heroDef.archetype}</span>
                          <span className="mx-1.5 text-[#687586]" aria-hidden="true">·</span>
                          <span className="text-[#FFB547] font-mono font-semibold">
                            {stats.gold.toLocaleString()} Gold
                          </span>
                        </p>
                      </div>

                      {/* Online / Away / Busy / Offline Presence Toggle */}
                      <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 bg-[#050609]/90 border border-[#1C2935] rounded-xl p-1 shrink-0">
                        {MANUAL_PRESENCE_OPTIONS.map(opt => {
                          const meta = PRESENCE_STATUS_META[opt];
                          const active = myManualPresence === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => void setManualPresenceStatus(opt)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                                active
                                  ? 'bg-[#15202B] text-[#F5F7FA] border border-[#00E5FF]/55'
                                  : 'text-[#A3AFBF] hover:text-[#F5F7FA] border border-transparent'
                              }`}
                              title={meta.description}
                            >
                              <PresenceBadge status={opt} size="xs" />
                              <span>{meta.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Player Bio */}
                    <div className="rounded-xl bg-[#050609]/85 border border-[#1C2935] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-[#687586] font-bold">
                          Player Bio
                        </span>
                        {!editingBio ? (
                          <button
                            type="button"
                            onClick={() => setEditingBio(true)}
                            className="text-[11px] font-semibold text-[#00E5FF] hover:text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit className="w-3 h-3" />
                            Edit Bio
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setBioDraft(user?.bio || '');
                                setEditingBio(false);
                              }}
                              className="text-[11px] text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={savingBio}
                              onClick={() => void handleSaveBio()}
                              className="text-[11px] font-bold text-[#A3FF12] hover:text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              {savingBio ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        )}
                      </div>

                      {editingBio ? (
                        <textarea
                          rows={2}
                          maxLength={180}
                          value={bioDraft}
                          onChange={e => setBioDraft(e.target.value)}
                          placeholder="Share your training goals, focus, or motto (max 180 chars)..."
                          className="lq-input w-full px-3 py-2 text-xs resize-none"
                        />
                      ) : (
                        <p className="text-xs text-[#A3AFBF] leading-relaxed">
                          {user?.bio?.trim()
                            ? user.bio
                            : 'No bio added yet. Add a short intro, training focus, or personal motto.'}
                        </p>
                      )}
                    </div>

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

                  {/* Level & XP Bar + Store/Customize Actions */}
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
                        onClick={() => setShowNitroStudio(true)}
                        className="cyber-btn bg-[#00E5FF] text-[#050609] hover:brightness-110 px-4 py-2 text-xs font-bold font-['Space_Grotesk'] rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Palette className="w-3.5 h-3.5 text-[#050609]" />
                        Customize Profile Theme
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('store')}
                        className="cyber-btn lq-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-[#FF3CAC]" />
                        Effects &amp; Cosmetics Store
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
              heroName={displayName}
              heroTitle={`${heroDef.archetype} · ${stats.aetherRank}`}
              heroArtwork={customAvatarUrl || getHeroArtwork(selectedHeroId, user?.characterClass)}
              level={stats.level}
              presenceStatus={myEffectivePresence}
              onSave={config => updateUser({ nitroProfile: config })}
            />

            {/* 2. PROFILE COSMETICS & ANIMATION EFFECTS */}
            <RpgScrollReveal>
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#1C2935]">
                  <div>
                    <h3 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#FF3CAC]" />
                      Profile Cosmetics &amp; Animation Effects
                    </h3>
                    <p className="text-xs text-[#A3AFBF] mt-0.5">
                      Profile frames, backgrounds, name effects, badges, and cosmetic animation FX across all 7 slots.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('store')}
                    className="text-xs font-semibold text-[#00E5FF] hover:text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer"
                  >
                    Browse Store
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Equipped Profile Cosmetics Summary */}
                <div className="lq-surface rounded-2xl p-4 border border-[#1C2935] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-semibold text-[#F5F7FA]">Profile Look:</span>
                    <span className="px-2 py-0.5 rounded bg-[#050609] border border-[#1C2935] text-[#00E5FF]">
                      Theme: {nitroTheme.name}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#050609] border border-[#1C2935] text-[#A3AFBF]">
                      Frame: {nitro.frameId.replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#050609] border border-[#1C2935] text-[#FF3CAC]">
                      Name FX: {nitro.nameEffectId.replace(/-/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#050609] border border-[#1C2935] text-[#A3FF12] tabular-nums">
                      {(marketplaceState?.ownedItemIds?.length || 0) + (cosmeticsState?.unlockedIds?.length || 0)} Store Items Owned
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNitroStudio(true)}
                    className="text-xs font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                  >
                    Customize Look →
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

            {/* 4. COMPETITIVE BATTLE RANKS & SEASON HISTORY */}
            {rankedData && (
              <RpgScrollReveal>
                <section className="lq-surface rounded-2xl p-5 border border-[#EF4444]/30 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F8FAFC] flex items-center gap-2">
                        <Swords className="w-4 h-4 text-[#EF4444]" />
                        Competitive Battle Ranks · {rankedData.seasonName}
                      </h3>
                      <p className="text-xs text-[#CBD5E1] mt-0.5">
                        Match-earned Free Fire–style ranks across isolated Solo, Team, and Guild ladders.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('battle')}
                      className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      Open Battle
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      { label: 'Solo Ranked (1v1)', standing: rankedData.currentStandings.solo_1v1 },
                      { label: 'Team Ranked (2v2)', standing: rankedData.currentStandings.team_2v2 },
                      { label: 'Team Ranked (4v4)', standing: rankedData.currentStandings.team_4v4 },
                    ].map(item => (
                      <div
                        key={item.label}
                        className="p-3.5 rounded-xl bg-[#0D111A] border border-[#222B3B] space-y-2"
                      >
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#F97316] block">
                          {item.label}
                        </span>
                        <RankTierBadge
                          rankTier={item.standing.rankTier}
                          battlePoints={item.standing.battlePoints}
                          size="sm"
                        />
                        <p className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                          {item.standing.wins}W-{item.standing.losses}L · {item.standing.winRate}% WR · Peak {item.standing.peakRankTier}
                        </p>
                      </div>
                    ))}

                    <div className="p-3.5 rounded-xl bg-[#0D111A] border border-[#222B3B] space-y-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#F97316] block">
                        Guild Ranked
                      </span>
                      {rankedData.currentStandings.guild ? (
                        <>
                          <RankTierBadge
                            rankTier={rankedData.currentStandings.guild.rankTier}
                            battlePoints={rankedData.currentStandings.guild.battlePoints}
                            size="sm"
                          />
                          <p className="text-[11px] font-mono text-[#94A3B8] tabular-nums truncate">
                            [{rankedData.currentStandings.guild.guildTag}] · {rankedData.currentStandings.guild.wins}W-{rankedData.currentStandings.guild.losses}L
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-[#94A3B8]">No guild standing yet.</p>
                      )}
                    </div>
                  </div>

                  {rankedData.history.length > 0 && (
                    <div className="pt-3 border-t border-[#222B3B] space-y-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#FBBF24] block">
                        Previous Season Rank Badges ({rankedData.history.length})
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {rankedData.history.slice(0, 6).map(h => (
                          <div
                            key={h.id}
                            className="p-2.5 rounded-xl bg-[#0D111A] border border-[#222B3B] flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-[#F8FAFC] block truncate">
                                {h.seasonName} · {h.category.replace('_', ' ')}
                              </span>
                              <span className="text-[10px] font-mono text-[#94A3B8] tabular-nums">
                                Peak {h.peakRankTier} · {h.wins}W-{h.losses}L
                              </span>
                            </div>
                            <RankTierBadge
                              rankTier={h.finalRankTier}
                              battlePoints={h.finalBattlePoints}
                              size="xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </RpgScrollReveal>
            )}

            {/* 5. ACHIEVEMENTS & TITLES */}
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
