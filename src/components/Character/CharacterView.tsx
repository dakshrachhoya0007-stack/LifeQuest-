import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { useGame } from '../../context/GameContext';
import { getHeroById, RPG_ATTRIBUTE_META } from '../../data/heroesData';
import { getHeroArtwork } from '../../assets/images';
import {
  CONSTELLATION_BRANCHES,
  CONSTELLATION_NODES,
  buildConstellationProgressSummary,
} from '../../data/constellationSkillTree';
import { ConstellationGlyphIcon } from '../SkillTree/ConstellationGlyphs';
import {
  EXERCISE_COUNTER_CATALOG,
  reconcileExerciseCounters,
  summarizeSeparateExerciseCounters,
} from '../../utils/exerciseCounters';
import {
  Dumbbell,
  Flame,
  Footprints,
  Hand,
  Award,
  Edit,
  Users,
  Lock,
  Crown,
  Calendar,
  Trophy,
  User,
  ArrowUpRight,
  Shield,
  Zap,
  Sparkles,
  Target,
  Palette,
  LifeBuoy,
  CheckCircle2,
} from 'lucide-react';
import { formatCurrencyFromMinor } from '../../data/premiumPricingData';
import { LegendTitleBadge } from '../Social/LegendTitleBadge';
import { Character2DAvatar } from './Character2DAvatar';
import { computeCharacterDisplayStats } from '../../utils/combatDamageScaling';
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
import {
  NITRO_PROFILE_THEMES,
  normalizeNitroProfile,
  resolveProfileRarityTier,
} from '../../data/nitroProfileThemes';

export const CharacterView: React.FC = () => {
  const {
    user,
    stats,
    selectedHeroId,
    heroLocked,
    setShowHeroSelectModal,
    rpgAttributes,
    activeBuffs,
    setActiveTab,
    characterSubTab,
    setCharacterSubTab,
    cosmeticsState,
    hallOfLegends,
    equippedLegendMap,
    equipGlobalLegendTitle,
    identityState,
    museumData,
    rivalsState,
    skillTreeState,
    fitnessSessions,
    updateUser,
    myEffectivePresence,
    myPremiumPreReg,
    premiumCampaign,
    requestPreRegisterFlow,
  } = useGame();

  const prefersReduced = useReducedMotion();
  const [showNitroStudio, setShowNitroStudio] = useState(false);
  const [showHeroLore, setShowHeroLore] = useState(false);
  const [showExerciseBreakdown, setShowExerciseBreakdown] = useState(false);
  const heroStageCardRef = useRef<HTMLDivElement | null>(null);

  const nitro = normalizeNitroProfile(user?.nitroProfile);
  const nitroTheme = NITRO_PROFILE_THEMES[nitro.themeId];
  const heroArtwork = getHeroArtwork(selectedHeroId, user?.characterClass);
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

  const separateCounterSummary = React.useMemo(() => {
    const reconciled = reconcileExerciseCounters(stats.exerciseCounters, fitnessSessions);
    return summarizeSeparateExerciseCounters(reconciled);
  }, [stats.exerciseCounters, fitnessSessions]);

  const authoritativePrCount =
    museumData?.personalBestCount ??
    museumData?.personalBests.length ??
    identityState?.lifetimeStats.totalPersonalRecords ??
    0;
  const authoritativeRivalWins =
    rivalsState?.stats?.wins ??
    identityState?.lifetimeStats.rivalryWins ??
    0;

  const lifetime = identityState?.lifetimeStats;
  const validJoinedAt =
    lifetime?.joinedAt && !Number.isNaN(new Date(lifetime.joinedAt).getTime())
      ? new Date(lifetime.joinedAt).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : null;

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

  const heroDef = getHeroById(selectedHeroId);
  const xpPercent = Math.min(
    100,
    Math.round((stats.playerXP / Math.max(1, stats.playerXPNextLevel)) * 100)
  );
  const xpRemaining = Math.max(0, stats.playerXPNextLevel - stats.playerXP);
  const rankPercent = Math.min(
    100,
    Math.round((stats.aetherPoints / Math.max(1, stats.aetherPointsNextRank)) * 100)
  );

  const { totalAttack, totalDefense, critPercent } = computeCharacterDisplayStats({
    rpgAttributes,
    activeBuffs,
  });
  const atkBuff = activeBuffs.find(b => b.effectType === 'attack');
  const defBuff = activeBuffs.find(b => b.effectType === 'defense');
  const critBuff = activeBuffs.find(b => b.effectType === 'crit');

  const constellationSummary = React.useMemo(() => {
    if (skillTreeState?.constellation) return skillTreeState.constellation;
    return buildConstellationProgressSummary({
      attributes: skillTreeState.attributes,
      claimedMilestoneIds: skillTreeState.claimedMilestoneIds,
      nodeLevels: {},
      spentSkillPoints: 0,
      recentTransactions: [],
    });
  }, [skillTreeState]);

  const unlockedConstellationNodes = React.useMemo(
    () =>
      CONSTELLATION_NODES.filter(n => (constellationSummary.nodeLevels[n.id] || 0) >= 1).map(n => ({
        node: n,
        level: constellationSummary.nodeLevels[n.id] || 1,
      })),
    [constellationSummary.nodeLevels]
  );

  const unlockedSkillNodesCount = Math.max(
    constellationSummary.unlockedNodeCount + (skillTreeState?.unlockedNodeIds?.length || 0),
    lifetime?.skillNodesUnlocked ?? 0
  );

  const activeSubTab = characterSubTab === 'trophies' ? 'trophies' : 'overview';

  return (
    <div className="space-y-8 pb-14 max-w-[1360px] mx-auto">
      {/* Open Architectural Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1C2935] pb-4">
        <div>
          <span className="text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-[0.22em] text-[#00E5FF]">
            Champion Dossier · Aetheria
          </span>
          <h1 className="text-2xl sm:text-3xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tracking-wide mt-0.5">
            Character Profile
          </h1>
        </div>

        <FeatureTabBar
          themeId="character"
          layoutId="character-subtab-pill"
          ariaLabel="Character Profile sections"
          activeId={activeSubTab}
          onSelect={id => setCharacterSubTab(id)}
          tabs={[
            { id: 'overview', label: 'Hero Overview', icon: User },
            { id: 'trophies', label: 'Trophy Vault', icon: Trophy },
          ]}
        />
      </div>

      <RpgSubTabTransition tabKey={activeSubTab}>
        {activeSubTab === 'trophies' ? (
          <TrophyShowcasePanel />
        ) : (
          <div className="space-y-9">
            {/* 1. HERO COMMAND STAGE — Discord Nitro + Cyberpunk RPG Profile */}
            <div
              ref={heroStageCardRef}
              className="relative rounded-3xl overflow-hidden border-2 transition-all duration-300"
              style={{
                background: nitroTheme.surfaceBg,
                borderColor: `${nitroTheme.primaryHex}80`,
                boxShadow: `0 22px 60px -14px rgba(${nitroTheme.glowRgba}, 0.48)`,
              }}
            >
              {/* Animated Nitro Profile Banner */}
              <NitroAnimatedBanner
                bannerPresetId={nitro.bannerPresetId}
                customBannerUrl={nitro.customBannerUrl}
                rarityTier={profileRarity}
                heightClassName="h-36 sm:h-44"
              >
                <div className="relative z-10 h-full px-6 py-4 flex items-start justify-between gap-3">
                  <span
                    className="px-2.5 py-1 rounded-lg bg-[#050609]/80 border text-[10px] font-mono font-bold uppercase tracking-wider backdrop-blur-sm"
                    style={{
                      color: nitroTheme.accentHex,
                      borderColor: `${nitroTheme.primaryHex}65`,
                    }}
                  >
                    {profileRarity.toUpperCase()} · {nitroTheme.name}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('feedback')}
                      className="cyber-btn px-3 py-1.5 rounded-xl bg-[#050609]/85 border border-[#FFB547]/55 hover:border-[#FFB547] text-xs font-bold text-[#FFB547] inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
                    >
                      <LifeBuoy className="w-3.5 h-3.5" />
                      Feedback Centre
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNitroStudio(true)}
                      className="cyber-btn px-3.5 py-1.5 rounded-xl bg-[#050609]/85 border border-[#FF3CAC]/65 hover:border-[#00E5FF] text-xs font-bold text-[#F5F7FA] inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#FF3CAC]" />
                      Customize Profile
                    </button>
                  </div>
                </div>
              </NitroAnimatedBanner>

              <div className="relative z-10 px-6 sm:px-8 pb-7 -mt-16 sm:-mt-20 flex flex-col lg:flex-row items-center lg:items-stretch gap-7 lg:gap-9">
                {/* Left Portrait Stage + Animated Frame + Level Crest */}
                <div className="relative flex flex-col items-center justify-center shrink-0">
                  <div
                    className={`relative p-2 rounded-3xl border shadow-2xl ${
                      profileRarity === 'legendary' || profileRarity === 'epic'
                        ? 'nitro-holo-card'
                        : 'bg-[#0B1018]/90'
                    }`}
                    style={{
                      borderColor: `${nitroTheme.primaryHex}70`,
                      boxShadow: `0 0 34px rgba(${nitroTheme.glowRgba}, 0.32)`,
                    }}
                  >
                    <Character2DAvatar
                      heroId={selectedHeroId}
                      characterClass={user?.characterClass}
                      appearance={cosmeticsState?.appearance}
                      customAvatarUrl={nitro.customAvatarUrl}
                      nitroFrameId={nitro.frameId}
                      presenceStatus={myEffectivePresence}
                      size="xl"
                      showBannerBackdrop
                    />
                    {/* Level Shield Emblem Overlay */}
                    <div
                      className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-xl bg-[#050609] border shadow-[0_6px_18px_rgba(2,8,20,0.9)] flex items-center gap-2 whitespace-nowrap z-20"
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
                        {user?.characterClass || heroDef.mappedClass}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Core Identity & Dual XP / Rank Rails */}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-6 text-center lg:text-left pt-4 lg:pt-14">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
                      <span
                        className="text-[11px] font-mono uppercase tracking-[0.2em] font-bold"
                        style={{ color: nitroTheme.accentHex }}
                      >
                        {heroDef.archetype}
                      </span>
                      {heroLocked && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#A3AFBF]">
                          <Lock className="w-3 h-3 text-[#00E5FF]" />
                          Permanent Oath
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
                      <h2 className="text-2xl sm:text-4xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tracking-wide">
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

                    {/* Clean Unboxed Identity Strip */}
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-2.5 gap-y-1 text-xs text-[#A3AFBF]">
                      <span className="text-[#00E5FF] font-semibold">{heroDef.name}</span>
                      <span className="text-[#687586]" aria-hidden="true">·</span>
                      <span>{heroDef.title}</span>
                      <span className="text-[#687586]" aria-hidden="true">·</span>
                      <span className="text-[#F5F7FA] font-medium">
                        Aether Rank: <span className="text-[#00E5FF]">{stats.aetherRank}</span>
                      </span>
                      {validJoinedAt && (
                        <>
                          <span className="text-[#687586]" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-[#00E5FF]" />
                            Joined {validJoinedAt}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                      <button
                        type="button"
                        onClick={() => setShowHeroLore(v => !v)}
                        aria-expanded={showHeroLore}
                        className="text-[11px] font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                      >
                        {showHeroLore ? 'Hide Origin Lore' : 'Read Origin Lore'}
                      </button>
                    </div>
                    {showHeroLore && (
                      <p className="text-xs sm:text-sm text-[#A3AFBF] leading-relaxed max-w-2xl mx-auto lg:mx-0">
                        {heroDef.greatFallOrigin}
                      </p>
                    )}

                    {/* Earned Worldwide Legend Title Quick Switcher (only shown if earned) */}
                    {ownedLegends.length > 0 && (
                      <div className="pt-1 flex flex-wrap items-center justify-center lg:justify-start gap-2">
                        <span className="text-[11px] font-['Space_Grotesk'] uppercase tracking-wider text-[#FFB547] flex items-center gap-1">
                          <Crown className="w-3.5 h-3.5" />
                          Global Titles:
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
                                  : `Equip [${entry.titleTag}] across the realm`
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
                        <button
                          type="button"
                          onClick={() => setActiveTab('hall-of-legends')}
                          className="text-[11px] text-[#00E5FF] hover:text-[#F5F7FA] underline ml-1 cursor-pointer whitespace-nowrap"
                        >
                          Hall of Legends
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Dual Progression Rails & Hero Actions */}
                  <div className="pt-4 border-t border-[#1C2935] flex flex-col xl:flex-row xl:items-end justify-between gap-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 max-w-2xl mx-auto lg:mx-0 w-full">
                      {/* Level XP Beam */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="text-[#A3AFBF] uppercase tracking-wider text-[10px]">
                            Level {stats.level} XP ({xpPercent}%)
                          </span>
                          <span className="font-bold text-[#00E5FF]">
                            {stats.playerXP.toLocaleString()} / {stats.playerXPNextLevel.toLocaleString()}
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

                      {/* Aether Rank Progress */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="text-[#A3AFBF] uppercase tracking-wider text-[10px]">
                            Aether Rank · {stats.aetherRank}
                          </span>
                          <span className="font-bold text-[#00E5FF]">
                            {stats.aetherPoints.toLocaleString()} / {stats.aetherPointsNextRank.toLocaleString()} AP
                          </span>
                        </div>
                        <AnimatedProgressBar
                          percentage={rankPercent}
                          className="w-full h-2.5 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden p-0.5"
                          barClassName="bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]"
                          shimmer={false}
                        />
                        <p className="text-[10px] font-mono text-[#687586] tabular-nums">
                          {rankPercent}% toward next Aether promotion
                        </p>
                      </div>
                    </div>

                    {/* Primary Hero Actions */}
                    <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5 shrink-0">
                      {!heroLocked && (
                        <button
                          type="button"
                          onClick={() => setShowHeroSelectModal(true)}
                          className="cyber-btn bg-[#FFB547] text-[#050609] hover:brightness-105 px-4 py-2 text-xs font-bold font-['Space_Grotesk'] rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Users className="w-3.5 h-3.5 text-[#050609]" />
                          Choose Champion
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowNitroStudio(true)}
                        className="cyber-btn px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#15202B] border border-[#FF3CAC]/55 text-[#FF3CAC] hover:border-[#00E5FF] hover:text-[#F5F7FA] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Palette className="w-3.5 h-3.5" />
                        Profile Studio
                      </button>
                      <button
                        type="button"
                        onClick={() => setCharacterSubTab('trophies')}
                        className="cyber-btn lq-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Trophy className="w-3.5 h-3.5 text-[#FFB547]" />
                        Trophy Vault
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className="cyber-btn lq-btn-primary px-4 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Edit className="w-3.5 h-3.5 text-[#050609]" />
                        Edit Profile
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <NitroProfileCustomizerModal
              isOpen={showNitroStudio}
              onClose={() => setShowNitroStudio(false)}
              currentConfig={user?.nitroProfile}
              heroName={user?.characterName || user?.username || heroDef.name}
              heroTitle={`${heroDef.name} · ${stats.aetherRank}`}
              heroArtwork={heroArtwork}
              level={stats.level}
              presenceStatus={myEffectivePresence}
              onSave={config => updateUser({ nitroProfile: config })}
            />

            {/* 2. LAYERED TELEMETRY SPLIT: Combat Readiness (Left) + Lifetime Heroic Record (Right) */}
            <RpgScrollReveal className="grid grid-cols-1 lg:grid-cols-12 gap-9 items-start">
              {/* Combat Readiness & Bodyweight Discipline */}
              <section className="lg:col-span-6 space-y-5">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1C2935]">
                  <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#00E5FF]" />
                    Combat Readiness
                  </h3>
                  <span className="text-[11px] font-mono text-[#A3AFBF]">
                    Unarmed Bodyweight Discipline
                  </span>
                </div>

                {/* Unified 3-Metric Hairline Strip */}
                <div className="lq-surface rounded-2xl grid grid-cols-3 divide-x divide-[#1C2935] font-mono overflow-hidden">
                  <div className="p-4 sm:p-5 text-center bg-gradient-to-b from-[#FF3CAC]/[0.08] to-transparent">
                    <span className="text-[10px] text-[#A3AFBF] uppercase tracking-wider block mb-1">
                      Strike Power
                    </span>
                    <span className="text-2xl sm:text-3xl font-black text-[#F5F7FA] tabular-nums">
                      +<AnimatedCounter value={totalAttack} />
                    </span>
                    {atkBuff ? (
                      <span className="text-[10px] text-[#00E5FF] block mt-0.5 tabular-nums">
                        +{atkBuff.effectValue}% Aura
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#687586] block mt-0.5">STR + AGI</span>
                    )}
                  </div>
                  <div className="p-4 sm:p-5 text-center bg-gradient-to-b from-[#00E5FF]/[0.07] to-transparent">
                    <span className="text-[10px] text-[#A3AFBF] uppercase tracking-wider block mb-1">
                      Body Guard
                    </span>
                    <span className="text-2xl sm:text-3xl font-black text-[#00E5FF] tabular-nums">
                      +<AnimatedCounter value={totalDefense} />
                    </span>
                    {defBuff ? (
                      <span className="text-[10px] text-[#00E5FF] block mt-0.5 tabular-nums">
                        +{defBuff.effectValue}% Aura
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#687586] block mt-0.5">RES + DIS</span>
                    )}
                  </div>
                  <div className="p-4 sm:p-5 text-center bg-gradient-to-b from-[#A3FF12]/[0.07] to-transparent">
                    <span className="text-[10px] text-[#A3AFBF] uppercase tracking-wider block mb-1">
                      Crit Rate
                    </span>
                    <span className="text-2xl sm:text-3xl font-black text-[#A3FF12] tabular-nums">
                      <AnimatedCounter value={critPercent} />%
                    </span>
                    {critBuff ? (
                      <span className="text-[10px] text-[#A3FF12] block mt-0.5 tabular-nums">
                        +{critBuff.effectValue}% Aura
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#687586] block mt-0.5">Tempo Edge</span>
                    )}
                  </div>
                </div>

                {/* Discipline Summary + Direct Training Links */}
                <div className="space-y-4 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF] font-semibold">
                        {heroDef.bodyweightDisciplines.conditioningStyle}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab('vision-training')}
                        className="lq-btn lq-btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Dumbbell className="w-3.5 h-3.5 text-[#050609]" />
                        Vision Training
                      </button>
                    </div>
                  </div>

                  {/* Unboxed Hairline Conditioning Rows */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#1C2935] text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Hand className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-[#A3AFBF] block">
                          Hands Technique
                        </span>
                        <span className="text-xs font-semibold text-[#F5F7FA] block truncate">
                          {heroDef.bodyweightDisciplines.handsFocus}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Footprints className="w-4 h-4 text-[#A3FF12] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-[#A3AFBF] block">
                          Legs Technique
                        </span>
                        <span className="text-xs font-semibold text-[#F5F7FA] block truncate">
                          {heroDef.bodyweightDisciplines.legsFocus}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Signature Hero Techniques */}
                  <div className="pt-3 border-t border-[#1C2935] space-y-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#687586] block">
                      {activeBuffs.length > 0 ? 'Active Aura Blessings' : 'Signature Combat Forms'}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      {activeBuffs.length > 0
                        ? activeBuffs.slice(0, 2).map(buff => (
                            <div key={buff.id} className="flex items-start gap-2 min-w-0">
                              <Sparkles className="w-3.5 h-3.5 text-[#FFB547] shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <p className="font-semibold text-[#F5F7FA] truncate">{buff.name}</p>
                                <p className="text-[11px] text-[#00E5FF] font-mono">
                                  +{buff.effectValue}% {buff.effectType} · {buff.usesRemaining} uses
                                </p>
                              </div>
                            </div>
                          ))
                        : heroDef.abilities.slice(0, 2).map(ab => (
                            <div key={ab.name} className="flex items-start gap-2 min-w-0">
                              <Target className="w-3.5 h-3.5 text-[#00E5FF] shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <p className="font-semibold text-[#F5F7FA] truncate">{ab.name}</p>
                                <p className="text-[11px] text-[#A3AFBF] line-clamp-2">{ab.description}</p>
                              </div>
                            </div>
                          ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Lifetime Heroic Record — Clean Ledger Rows */}
              <section className="lg:col-span-6 space-y-5">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1C2935]">
                  <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#00E5FF]" />
                    Lifetime Heroic Record
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('museum')}
                    className="text-xs font-semibold text-[#00E5FF] hover:text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    Inspect {authoritativePrCount} Personal Bests
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="lq-surface rounded-2xl divide-y divide-[#1C2935]/75 text-xs overflow-hidden">
                  {[
                    {
                      label: 'Current Habit Streak',
                      value: `${stats.currentStreak}d`,
                      sub: `Best ${Math.max(stats.currentStreak, lifetime?.longestStreak ?? 0)}d`,
                      accent: 'text-[#FFB547]',
                      icon: Flame,
                    },
                    {
                      label: 'Verified Workouts',
                      value: `${Math.max(stats.totalWorkoutsCompleted, lifetime?.totalWorkouts ?? 0)}`,
                      sub: 'Sessions',
                      accent: 'text-[#00E5FF]',
                    },
                    {
                      label: 'Vision Training Reps',
                      value: `${Math.max(stats.totalVerifiedReps, lifetime?.totalVerifiedReps ?? 0)}`,
                      sub: 'Tracked',
                      accent: 'text-[#A3FF12]',
                    },
                    {
                      label: 'Bosses Defeated',
                      value: `${Math.max(stats.totalBossesDefeated, lifetime?.totalBossesDefeated ?? 0)}`,
                      sub: `${(lifetime?.totalBossDamage ?? 0).toLocaleString()} Boss DMG`,
                      accent: 'text-[#FF5263]',
                    },
                    {
                      label: 'Skill Nodes & Rivalries',
                      value: `${unlockedSkillNodesCount} Nodes`,
                      sub: `${authoritativeRivalWins} Rival Wins · ${authoritativePrCount} PRs`,
                      accent: 'text-[#F5F7FA]',
                    },
                  ].map(row => (
                    <div
                      key={row.label}
                      className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#111A24]/45 transition-colors"
                    >
                      <span className="text-[#A3AFBF] font-medium">{row.label}</span>
                      <div className="text-right font-mono tabular-nums">
                        <span className={`font-bold text-sm ${row.accent}`}>{row.value}</span>
                        <span className="text-[11px] text-[#687586] ml-2">{row.sub}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-[#A3AFBF]">
                  Wellness Profile:{' '}
                  <strong className="text-[#F5F7FA] capitalize">{user?.activityLevel || 'Moderate'}</strong>
                  <span className="mx-1.5 text-[#687586]" aria-hidden="true">·</span>
                  <strong className="text-[#F5F7FA] capitalize">{user?.dietaryPreference || 'Balanced'}</strong>
                  <span className="mx-1.5 text-[#687586]" aria-hidden="true">·</span>
                  <span className="uppercase">{user?.preferredUnits || 'Metric'} Units</span>
                </p>
              </section>
            </RpgScrollReveal>

            {/* 2B. SEPARATE EXERCISE COUNTERS (Collapsible Breakdown) */}
            <RpgScrollReveal>
              <section className="lq-surface rounded-2xl p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setShowExerciseBreakdown(v => !v)}
                    aria-expanded={showExerciseBreakdown}
                    className="flex items-center gap-2 text-left cursor-pointer"
                  >
                    <Dumbbell className="w-4 h-4 text-[#00E5FF]" />
                    <span className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[#F5F7FA]">
                      Detailed Exercise Breakdown
                    </span>
                    <span className="text-xs font-semibold text-[#00E5FF] ml-1">
                      {showExerciseBreakdown ? 'Hide' : 'Show'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('vision-training')}
                    className="text-xs font-semibold text-[#00E5FF] hover:text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    Vision Training
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {showExerciseBreakdown && (
                  <div className="mt-4 pt-4 border-t border-[#1C2935] grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                    {/* Push-ups */}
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

                    {/* Repetitions (Squats, Lunges, etc.) */}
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

                    {/* Other Supported Exercises */}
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
              </section>
            </RpgScrollReveal>

            {/* 3. SIX INDEPENDENT HERO ATTRIBUTES — Sleek Open Mastery Matrix */}
            <RpgScrollReveal>
              <section data-tutorial-id="character-attributes" className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#1C2935]">
                  <div>
                    <h3 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] flex items-center gap-2">
                      <Zap className="w-4 h-4 text-[#00E5FF]" />
                      Six Independent Hero Attributes
                    </h3>
                    <p className="text-xs text-[#A3AFBF] mt-0.5">
                      Affinity:{' '}
                      <span className="text-[#00E5FF] font-mono">
                        {heroDef.attributeFocus.map(k => k.toUpperCase()).join(' · ')}
                      </span>{' '}
                      — Built from verified real-life effort.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('skill-tree')}
                    className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-['Space_Grotesk'] font-bold tracking-wider uppercase whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    Open Skill Tree
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#00E5FF]" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
                  {RPG_ATTRIBUTE_META.map(attr => {
                    const val = rpgAttributes[attr.key];
                    const pct = Math.min(100, Math.round((val / 40) * 100));
                    const isAffinity = heroDef.attributeFocus.includes(attr.key);
                    return (
                      <div
                        key={attr.key}
                        className="space-y-2 pb-4 border-b border-[#1C2935]/75"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <span className="font-mono text-[11px] font-bold text-[#00E5FF]">
                              {attr.shortLabel}
                            </span>
                            <span className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                              {attr.label}
                            </span>
                            {isAffinity && (
                              <span className="text-[10px] font-mono uppercase tracking-wider text-[#00E5FF] font-semibold">
                                Hero Focus
                              </span>
                            )}
                          </div>
                          <span
                            className="font-mono text-xl font-black tabular-nums shrink-0"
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

                        <p className="text-[11px] text-[#00E5FF]/85">{attr.realLifeSource}</p>
                      </div>
                    );
                  })}
                </div>
              </section>
            </RpgScrollReveal>

            {/* 4. LIVING CONSTELLATION MASTERY — Active Constellation Skills & Keystones */}
            <RpgScrollReveal>
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#1C2935]">
                  <div>
                    <h3 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#FFB547]" />
                      Living Constellation Mastery
                    </h3>
                    <p className="text-xs text-[#A3AFBF] mt-0.5 tabular-nums">
                      {constellationSummary.unlockedNodeCount} / {constellationSummary.totalNodeCount} Stars Awakened
                      <span className="mx-1.5 text-[#687586]" aria-hidden="true">·</span>
                      {constellationSummary.totalRanksEarned} / {constellationSummary.totalPossibleRanks} Ranks
                      <span className="mx-1.5 text-[#687586]" aria-hidden="true">·</span>
                      <span className="text-[#FFB547] font-semibold">
                        {constellationSummary.availableSkillPoints} Skill Points Available
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('skill-tree')}
                    className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-['Space_Grotesk'] font-bold tracking-wider uppercase whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    Explore Constellation
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#FFB547]" />
                  </button>
                </div>

                {/* 4 Branch Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {CONSTELLATION_BRANCHES.map(branch => {
                    const bp = constellationSummary.branchProgress[branch.id];
                    return (
                      <div
                        key={branch.id}
                        className="lq-surface rounded-2xl p-4 border border-[#1C2935] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className="font-['Space_Grotesk'] font-bold uppercase tracking-wider"
                            style={{ color: branch.primaryHex }}
                          >
                            {branch.name}
                          </span>
                          <span className="font-mono font-bold text-[#F5F7FA] tabular-nums">
                            {bp.unlockedCount}/{bp.totalCount}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#0B1018] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${bp.completionPercent}%`,
                              backgroundColor: branch.primaryHex,
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#A3AFBF] tabular-nums">
                          <span>{bp.earnedRanks}/{bp.maxRanks} Ranks</span>
                          <span style={{ color: bp.milestoneUnlocked ? '#FFB547' : '#A3AFBF' }}>
                            {bp.milestoneUnlocked ? 'Keystone Complete' : `${bp.completionPercent}%`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Unlocked Constellation Abilities */}
                {unlockedConstellationNodes.length === 0 ? (
                  <div className="lq-surface rounded-2xl p-5 border border-[#1C2935] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-xs text-[#A3AFBF]">
                      You have <strong className="text-[#FFB547]">{constellationSummary.availableSkillPoints} Skill Points</strong> ready to invest in your Living Constellation.
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('skill-tree')}
                      className="lq-btn lq-btn-primary px-4 py-2 text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider shrink-0 cursor-pointer"
                    >
                      Awaken First Star
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {unlockedConstellationNodes.map(({ node, level }) => {
                      const branch = CONSTELLATION_BRANCHES.find(b => b.id === node.branchId)!;
                      const activeEffect =
                        node.benefitsPerLevel[Math.min(node.benefitsPerLevel.length - 1, level - 1)] ||
                        node.benefitsPerLevel[0];
                      return (
                        <div
                          key={node.id}
                          className="lq-surface rounded-2xl p-4 border border-[#1C2935] flex items-start gap-3"
                        >
                          <div
                            className="w-10 h-10 rounded-xl shrink-0 bg-[#0B1018] border flex items-center justify-center"
                            style={{
                              borderColor: `${branch.primaryHex}66`,
                              color: level >= node.maxLevel ? '#FFB547' : branch.primaryHex,
                            }}
                          >
                            <ConstellationGlyphIcon glyph={node.glyph} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                              <span style={{ color: branch.primaryHex }}>{branch.name}</span>
                              <span className="text-[#FFB547] font-bold tabular-nums">
                                Lv.{level}/{node.maxLevel}
                              </span>
                            </div>
                            <div className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] truncate mt-0.5">
                              {node.name}
                            </div>
                            <div className="text-[11px] text-[#A3FF12] font-medium mt-0.5">
                              {activeEffect}
                            </div>
                            {node.isMilestone && (
                              <div className="text-[10px] text-[#FFB547] font-semibold mt-1 inline-flex items-center gap-1">
                                <Crown className="w-3 h-3" />
                                Keystone · {node.masteryTitle}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </RpgScrollReveal>

            {/* 5. LIFEQUEST PREMIUM PRE-REGISTRATION STATUS */}
            <RpgScrollReveal>
              <section className="lq-surface rounded-2xl p-5 sm:p-6 border border-[#FFB547]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-wider">
                    <span className="text-[#FFB547] flex items-center gap-1.5">
                      <Crown className="w-4 h-4 text-[#FFB547]" />
                      LIFEQUEST — Founding Member
                    </span>
                    <span className="text-[#687586]" aria-hidden="true">·</span>
                    {myPremiumPreReg &&
                    (myPremiumPreReg.status === 'registered' ||
                      myPremiumPreReg.status === 'converted_to_paid') ? (
                      <span className="text-[#A3FF12] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Founding Member Reserved
                      </span>
                    ) : (
                      <span className="text-[#FF3CAC]">Free Pre-Registration Open</span>
                    )}
                  </div>
                  <p className="text-xs text-[#A3AFBF] tabular-nums">
                    {myPremiumPreReg &&
                    (myPremiumPreReg.status === 'registered' ||
                      myPremiumPreReg.status === 'converted_to_paid')
                      ? `${myPremiumPreReg.countryName} · ${formatCurrencyFromMinor({
                          amountMinor: myPremiumPreReg.displayedAmountMinor,
                          currencyCode: myPremiumPreReg.displayCurrency,
                          minorUnitMultiplier: myPremiumPreReg.minorUnitMultiplier,
                        })} · Registered ${new Date(myPremiumPreReg.registeredAt).toLocaleDateString()}`
                      : 'Reserve your LIFEQUEST — Founding Member spot free before launch (₹99 · Pre-registration, ₹0 charged today).'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('premium')}
                    className="lq-btn lq-btn-secondary px-4 py-2 rounded-xl text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer"
                  >
                    Open Founding Hub
                  </button>
                  {!(
                    myPremiumPreReg &&
                    (myPremiumPreReg.status === 'registered' ||
                      myPremiumPreReg.status === 'converted_to_paid')
                  ) && (
                    <button
                      type="button"
                      onClick={() => requestPreRegisterFlow('IN')}
                      className="lq-btn bg-[#FFB547] text-[#050609] hover:brightness-105 px-4 py-2 rounded-xl text-xs font-['Space_Grotesk'] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer"
                    >
                      PRE-REGISTER
                    </button>
                  )}
                </div>
              </section>
            </RpgScrollReveal>
          </div>
        )}
      </RpgSubTabTransition>
    </div>
  );
};
