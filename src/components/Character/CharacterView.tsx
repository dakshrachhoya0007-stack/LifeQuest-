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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E3A63] pb-4">
        <div>
          <span className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-[0.22em] text-[#00D9FF]">
            Champion Dossier · Aetheria
          </span>
          <h1 className="text-2xl sm:text-3xl font-black font-['Cinzel'] text-[#F2F7FF] tracking-wide mt-0.5">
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
                    className="px-2.5 py-1 rounded-lg bg-[#050816]/80 border text-[10px] font-mono font-bold uppercase tracking-wider backdrop-blur-sm"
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
                      className="cyber-btn px-3 py-1.5 rounded-xl bg-[#050816]/85 border border-[#E7B94F]/55 hover:border-[#FFD978] text-xs font-bold text-[#FFD978] inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
                    >
                      <LifeBuoy className="w-3.5 h-3.5" />
                      Feedback Centre
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNitroStudio(true)}
                      className="cyber-btn px-3.5 py-1.5 rounded-xl bg-[#050816]/85 border border-[#A855F7]/65 hover:border-[#00D9FF] text-xs font-bold text-[#F2F7FF] inline-flex items-center gap-1.5 backdrop-blur-md shadow-[0_0_20px_rgba(168,85,247,0.35)] cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#E879F9]" />
                      Customize Nitro Profile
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
                        : 'bg-[#070B1E]/90'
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
                      className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-xl bg-[#050816] border shadow-[0_6px_18px_rgba(2,8,20,0.9)] flex items-center gap-2 whitespace-nowrap z-20"
                      style={{ borderColor: `${nitroTheme.secondaryHex}95` }}
                    >
                      <span className="text-[10px] font-mono uppercase tracking-widest text-[#38D9F5]">
                        LV
                      </span>
                      <span className="font-['Cinzel'] font-black text-base text-[#F2F7FF] tabular-nums leading-none">
                        <AnimatedCounter value={stats.level} />
                      </span>
                      <span className="text-[#1E3A63]" aria-hidden="true">|</span>
                      <span className="text-[11px] font-semibold text-[#94A8C7]">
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
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#94A8C7]">
                          <Lock className="w-3 h-3 text-[#38D9F5]" />
                          Permanent Oath
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
                      <h2 className="text-2xl sm:text-4xl font-black font-['Cinzel'] text-[#F2F7FF] tracking-wide">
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
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-2.5 gap-y-1 text-xs text-[#94A8C7]">
                      <span className="text-[#38D9F5] font-semibold">{heroDef.name}</span>
                      <span className="text-[#647A9E]" aria-hidden="true">·</span>
                      <span>{heroDef.title}</span>
                      <span className="text-[#647A9E]" aria-hidden="true">·</span>
                      <span className="text-[#F2F7FF] font-medium">
                        Aether Rank: <span className="text-[#00D9FF]">{stats.aetherRank}</span>
                      </span>
                      {validJoinedAt && (
                        <>
                          <span className="text-[#647A9E]" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-[#38D9F5]" />
                            Joined {validJoinedAt}
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-[#94A8C7] leading-relaxed max-w-2xl mx-auto lg:mx-0">
                      {heroDef.greatFallOrigin}
                    </p>

                    {/* Earned Worldwide Legend Title Quick Switcher (only shown if earned) */}
                    {ownedLegends.length > 0 && (
                      <div className="pt-1 flex flex-wrap items-center justify-center lg:justify-start gap-2">
                        <span className="text-[11px] font-['Cinzel'] uppercase tracking-wider text-[#FBBF24] flex items-center gap-1">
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
                                  ? 'ring-1 ring-[#00D9FF] bg-[#102440]'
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
                          className="text-[11px] text-[#38D9F5] hover:text-[#F2F7FF] underline ml-1 cursor-pointer whitespace-nowrap"
                        >
                          Hall of Legends
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Dual Progression Rails & Hero Actions */}
                  <div className="pt-4 border-t border-[#1E3A63] flex flex-col xl:flex-row xl:items-end justify-between gap-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 max-w-2xl mx-auto lg:mx-0 w-full">
                      {/* Level XP Beam */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="text-[#94A8C7] uppercase tracking-wider text-[10px]">
                            Level {stats.level} XP ({xpPercent}%)
                          </span>
                          <span className="font-bold text-[#00D9FF]">
                            {stats.playerXP.toLocaleString()} / {stats.playerXPNextLevel.toLocaleString()}
                          </span>
                        </div>
                        <AnimatedProgressBar
                          percentage={xpPercent}
                          className="w-full h-2.5 rounded-full bg-[#061225] border border-[#1E3A63] overflow-hidden p-0.5"
                          barClassName="bg-gradient-to-r from-[#1677FF] via-[#0099FF] to-[#00D9FF]"
                        />
                        <p className="text-[10px] font-mono text-[#647A9E] tabular-nums">
                          {xpRemaining.toLocaleString()} XP to Level {stats.level + 1}
                        </p>
                      </div>

                      {/* Aether Rank Progress */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="text-[#94A8C7] uppercase tracking-wider text-[10px]">
                            Aether Rank · {stats.aetherRank}
                          </span>
                          <span className="font-bold text-[#38D9F5]">
                            {stats.aetherPoints.toLocaleString()} / {stats.aetherPointsNextRank.toLocaleString()} AP
                          </span>
                        </div>
                        <AnimatedProgressBar
                          percentage={rankPercent}
                          className="w-full h-2.5 rounded-full bg-[#061225] border border-[#1E3A63] overflow-hidden p-0.5"
                          barClassName="bg-gradient-to-r from-[#0099FF] to-[#10B981]"
                          shimmer={false}
                        />
                        <p className="text-[10px] font-mono text-[#647A9E] tabular-nums">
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
                          className="cyber-btn lq-btn-gold px-4 py-2 text-xs font-bold font-['Cinzel'] rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Choose Champion
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowNitroStudio(true)}
                        className="cyber-btn px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#140E33] border border-[#A855F7]/60 text-[#E879F9] hover:border-[#00D9FF] hover:text-[#F2F7FF] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Palette className="w-3.5 h-3.5" />
                        Nitro Studio
                      </button>
                      <button
                        type="button"
                        onClick={() => setCharacterSubTab('trophies')}
                        className="cyber-btn lq-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Trophy className="w-3.5 h-3.5 text-[#FBBF24]" />
                        Trophy Vault
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className="cyber-btn px-4 py-2 text-xs font-semibold rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#1677FF] to-[#00D9FF] border border-[#00D9FF]/50 text-[#F2F7FF] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Edit className="w-3.5 h-3.5" />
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
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1E3A63]">
                  <h3 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF] flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#00D9FF]" />
                    Combat Readiness
                  </h3>
                  <span className="text-[11px] font-mono text-[#94A8C7]">
                    Unarmed Bodyweight Discipline
                  </span>
                </div>

                {/* Unified 3-Metric Hairline Strip */}
                <div className="lq-surface rounded-2xl grid grid-cols-3 divide-x divide-[#1E3A63] font-mono overflow-hidden">
                  <div className="p-4 sm:p-5 text-center bg-gradient-to-b from-[#1677FF]/[0.08] to-transparent">
                    <span className="text-[10px] text-[#94A8C7] uppercase tracking-wider block mb-1">
                      Strike Power
                    </span>
                    <span className="text-2xl sm:text-3xl font-black text-[#F2F7FF] tabular-nums">
                      +<AnimatedCounter value={totalAttack} />
                    </span>
                    {atkBuff ? (
                      <span className="text-[10px] text-[#00D9FF] block mt-0.5 tabular-nums">
                        +{atkBuff.effectValue}% Aura
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#647A9E] block mt-0.5">STR + AGI</span>
                    )}
                  </div>
                  <div className="p-4 sm:p-5 text-center bg-gradient-to-b from-[#00D9FF]/[0.07] to-transparent">
                    <span className="text-[10px] text-[#94A8C7] uppercase tracking-wider block mb-1">
                      Body Guard
                    </span>
                    <span className="text-2xl sm:text-3xl font-black text-[#38D9F5] tabular-nums">
                      +<AnimatedCounter value={totalDefense} />
                    </span>
                    {defBuff ? (
                      <span className="text-[10px] text-[#00D9FF] block mt-0.5 tabular-nums">
                        +{defBuff.effectValue}% Aura
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#647A9E] block mt-0.5">RES + DIS</span>
                    )}
                  </div>
                  <div className="p-4 sm:p-5 text-center bg-gradient-to-b from-[#10B981]/[0.07] to-transparent">
                    <span className="text-[10px] text-[#94A8C7] uppercase tracking-wider block mb-1">
                      Crit Rate
                    </span>
                    <span className="text-2xl sm:text-3xl font-black text-[#10B981] tabular-nums">
                      <AnimatedCounter value={critPercent} />%
                    </span>
                    {critBuff ? (
                      <span className="text-[10px] text-[#34D399] block mt-0.5 tabular-nums">
                        +{critBuff.effectValue}% Aura
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#647A9E] block mt-0.5">Tempo Edge</span>
                    )}
                  </div>
                </div>

                {/* Discipline Summary + Direct Training Links */}
                <div className="space-y-4 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-wider text-[#00D9FF] font-semibold">
                        {heroDef.bodyweightDisciplines.conditioningStyle}
                      </p>
                      <p className="text-xs text-[#94A8C7] mt-0.5">
                        Hands &amp; legs bodyweight conditioning builds strike power and tactical resilience.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab('vision-training')}
                        className="lq-btn lq-btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Dumbbell className="w-3.5 h-3.5 text-[#00D9FF]" />
                        Vision Training
                      </button>
                    </div>
                  </div>

                  {/* Unboxed Hairline Conditioning Rows */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#1E3A63] text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Hand className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-[#94A8C7] block">
                          Hands Technique
                        </span>
                        <span className="text-xs font-semibold text-[#F2F7FF] block truncate">
                          {heroDef.bodyweightDisciplines.handsFocus}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Footprints className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-[#94A8C7] block">
                          Legs Technique
                        </span>
                        <span className="text-xs font-semibold text-[#F2F7FF] block truncate">
                          {heroDef.bodyweightDisciplines.legsFocus}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Signature Hero Techniques */}
                  <div className="pt-3 border-t border-[#1E3A63] space-y-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#647A9E] block">
                      {activeBuffs.length > 0 ? 'Active Aura Blessings' : 'Signature Combat Forms'}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      {activeBuffs.length > 0
                        ? activeBuffs.slice(0, 2).map(buff => (
                            <div key={buff.id} className="flex items-start gap-2 min-w-0">
                              <Sparkles className="w-3.5 h-3.5 text-[#FBBF24] shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <p className="font-semibold text-[#F2F7FF] truncate">{buff.name}</p>
                                <p className="text-[11px] text-[#38D9F5] font-mono">
                                  +{buff.effectValue}% {buff.effectType} · {buff.usesRemaining} uses
                                </p>
                              </div>
                            </div>
                          ))
                        : heroDef.abilities.slice(0, 2).map(ab => (
                            <div key={ab.name} className="flex items-start gap-2 min-w-0">
                              <Target className="w-3.5 h-3.5 text-[#38D9F5] shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <p className="font-semibold text-[#F2F7FF] truncate">{ab.name}</p>
                                <p className="text-[11px] text-[#94A8C7] line-clamp-2">{ab.description}</p>
                              </div>
                            </div>
                          ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Lifetime Heroic Record — Clean Ledger Rows */}
              <section className="lg:col-span-6 space-y-5">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1E3A63]">
                  <h3 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#00D9FF]" />
                    Lifetime Heroic Record
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('museum')}
                    className="text-xs font-semibold text-[#38D9F5] hover:text-[#F2F7FF] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    Inspect {authoritativePrCount} Personal Bests
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="lq-surface rounded-2xl divide-y divide-[#1E3A63]/75 text-xs overflow-hidden">
                  {[
                    {
                      label: 'Current Habit Streak',
                      value: `${stats.currentStreak}d`,
                      sub: `Best ${Math.max(stats.currentStreak, lifetime?.longestStreak ?? 0)}d`,
                      accent: 'text-[#FBBF24]',
                      icon: Flame,
                    },
                    {
                      label: 'Verified Workouts',
                      value: `${Math.max(stats.totalWorkoutsCompleted, lifetime?.totalWorkouts ?? 0)}`,
                      sub: 'Sessions',
                      accent: 'text-[#38D9F5]',
                    },
                    {
                      label: 'Vision Training Reps',
                      value: `${Math.max(stats.totalVerifiedReps, lifetime?.totalVerifiedReps ?? 0)}`,
                      sub: 'Tracked',
                      accent: 'text-[#10B981]',
                    },
                    {
                      label: 'Bosses Defeated',
                      value: `${Math.max(stats.totalBossesDefeated, lifetime?.totalBossesDefeated ?? 0)}`,
                      sub: `${(lifetime?.totalBossDamage ?? 0).toLocaleString()} Boss DMG`,
                      accent: 'text-[#FB7185]',
                    },
                    {
                      label: 'Skill Nodes & Rivalries',
                      value: `${unlockedSkillNodesCount} Nodes`,
                      sub: `${authoritativeRivalWins} Rival Wins · ${authoritativePrCount} PRs`,
                      accent: 'text-[#F2F7FF]',
                    },
                  ].map(row => (
                    <div
                      key={row.label}
                      className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#102440]/45 transition-colors"
                    >
                      <span className="text-[#94A8C7] font-medium">{row.label}</span>
                      <div className="text-right font-mono tabular-nums">
                        <span className={`font-bold text-sm ${row.accent}`}>{row.value}</span>
                        <span className="text-[11px] text-[#647A9E] ml-2">{row.sub}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-[#94A8C7]">
                  Wellness Profile:{' '}
                  <strong className="text-[#F2F7FF] capitalize">{user?.activityLevel || 'Moderate'}</strong>
                  <span className="mx-1.5 text-[#647A9E]" aria-hidden="true">·</span>
                  <strong className="text-[#F2F7FF] capitalize">{user?.dietaryPreference || 'Balanced'}</strong>
                  <span className="mx-1.5 text-[#647A9E]" aria-hidden="true">·</span>
                  <span className="uppercase">{user?.preferredUnits || 'Metric'} Units</span>
                </p>
              </section>
            </RpgScrollReveal>

            {/* 2B. SEPARATE EXERCISE COUNTERS — Independent Push-up, Rep & Modality Tracking */}
            <RpgScrollReveal>
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#1E3A63]">
                  <div>
                    <h3 className="font-['Cinzel'] font-bold text-base sm:text-lg text-[#F2F7FF] flex items-center gap-2">
                      <Dumbbell className="w-4 h-4 text-[#00D9FF]" />
                      Separate Exercise Counters
                    </h3>
                    <p className="text-xs text-[#94A8C7] mt-0.5">
                      Each exercise maintains its own independent record synchronized with your workouts.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('vision-training')}
                    className="text-xs font-semibold text-[#38D9F5] hover:text-[#F2F7FF] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    Open Vision Training
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="lq-surface rounded-2xl p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                  {/* Push-ups */}
                  <div className="space-y-2 md:border-r md:border-[#1E3A63] md:pr-5">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#00D9FF] font-bold block">
                      Push-ups
                    </span>
                    <div className="flex items-baseline justify-between gap-2 py-2 border-b border-white/10">
                      <span className="text-[#F2F7FF] font-semibold">Push-ups Logged</span>
                      <span className="font-mono text-2xl font-black text-[#10B981] tabular-nums">
                        <AnimatedCounter value={separateCounterSummary.pushupsCount} />
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A8C7] tabular-nums">
                      {separateCounterSummary.pushupsSessions} session
                      {separateCounterSummary.pushupsSessions === 1 ? '' : 's'} · tracked separately
                    </p>
                  </div>

                  {/* Repetitions (Squats, Lunges, etc.) */}
                  <div className="space-y-2 md:border-r md:border-[#1E3A63] md:pr-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#38D9F5] font-bold">
                        Repetitions (Reps)
                      </span>
                      <span className="font-mono text-[11px] text-[#94A8C7] tabular-nums">
                        {separateCounterSummary.otherRepsTotal} total
                      </span>
                    </div>
                    <div className="divide-y divide-white/10">
                      {separateCounterSummary.repExercises.map(entry => (
                        <div
                          key={entry.exerciseType}
                          className="py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="text-[#94A8C7]">{entry.label}</span>
                          <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                            {entry.reps} reps
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Other Supported Exercises */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#10B981] font-bold block">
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
                            <span className="text-[#94A8C7]">{entry.label}</span>
                            <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                              {statLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            </RpgScrollReveal>

            {/* 3. SIX INDEPENDENT HERO ATTRIBUTES — Sleek Open Mastery Matrix */}
            <RpgScrollReveal>
              <section data-tutorial-id="character-attributes" className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#1E3A63]">
                  <div>
                    <h3 className="font-['Cinzel'] font-bold text-base sm:text-lg text-[#F2F7FF] flex items-center gap-2">
                      <Zap className="w-4 h-4 text-[#00D9FF]" />
                      Six Independent Hero Attributes
                    </h3>
                    <p className="text-xs text-[#94A8C7] mt-0.5">
                      Affinity:{' '}
                      <span className="text-[#38D9F5] font-mono">
                        {heroDef.attributeFocus.map(k => k.toUpperCase()).join(' · ')}
                      </span>{' '}
                      — Built strictly from verified real-life effort.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('skill-tree')}
                    className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-['Cinzel'] font-bold tracking-wider uppercase whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    Open Skill Tree
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#00D9FF]" />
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
                        className="space-y-2 pb-4 border-b border-[#1E3A63]/75"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <span className="font-mono text-[11px] font-bold text-[#38D9F5]">
                              {attr.shortLabel}
                            </span>
                            <span className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF]">
                              {attr.label}
                            </span>
                            {isAffinity && (
                              <span className="text-[10px] font-mono uppercase tracking-wider text-[#00D9FF] font-semibold">
                                Hero Focus
                              </span>
                            )}
                          </div>
                          <span
                            className="font-mono text-xl font-black tabular-nums shrink-0"
                            style={{ color: isAffinity ? '#00D9FF' : '#F2F7FF' }}
                          >
                            <AnimatedCounter value={val} />
                          </span>
                        </div>

                        <AnimatedProgressBar
                          percentage={pct}
                          className="w-full h-2 rounded-full bg-[#061225] border border-[#1E3A63] overflow-hidden"
                          barClassName={
                            isAffinity
                              ? 'bg-gradient-to-r from-[#1677FF] to-[#00D9FF]'
                              : 'bg-[#38D9F5]'
                          }
                          barStyle={isAffinity ? undefined : { backgroundColor: attr.accentHex }}
                          shimmer={isAffinity}
                        />

                        <p className="text-xs text-[#94A8C7] leading-snug">{attr.description}</p>
                        <p className="text-[11px] text-[#38D9F5]/85">Source: {attr.realLifeSource}</p>
                      </div>
                    );
                  })}
                </div>
              </section>
            </RpgScrollReveal>

            {/* 4. LIVING CONSTELLATION MASTERY — Active Constellation Skills & Keystones */}
            <RpgScrollReveal>
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2D2448]">
                  <div>
                    <h3 className="font-['Cinzel'] font-bold text-base sm:text-lg text-[#F2F7FF] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#D6A84B]" />
                      Living Constellation Mastery
                    </h3>
                    <p className="text-xs text-[#94A8C7] mt-0.5 tabular-nums">
                      {constellationSummary.unlockedNodeCount} / {constellationSummary.totalNodeCount} Stars Awakened
                      <span className="mx-1.5 text-[#647A9E]" aria-hidden="true">·</span>
                      {constellationSummary.totalRanksEarned} / {constellationSummary.totalPossibleRanks} Ranks
                      <span className="mx-1.5 text-[#647A9E]" aria-hidden="true">·</span>
                      <span className="text-[#D6A84B] font-semibold">
                        {constellationSummary.availableSkillPoints} Skill Points Available
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('skill-tree')}
                    className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-['Cinzel'] font-bold tracking-wider uppercase whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    Explore Constellation
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#D6A84B]" />
                  </button>
                </div>

                {/* 4 Branch Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {CONSTELLATION_BRANCHES.map(branch => {
                    const bp = constellationSummary.branchProgress[branch.id];
                    return (
                      <div
                        key={branch.id}
                        className="lq-surface rounded-2xl p-4 border border-[#251F3E] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className="font-['Cinzel'] font-bold uppercase tracking-wider"
                            style={{ color: branch.primaryHex }}
                          >
                            {branch.name}
                          </span>
                          <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                            {bp.unlockedCount}/{bp.totalCount}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#090812] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${bp.completionPercent}%`,
                              backgroundColor: branch.primaryHex,
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#94A8C7] tabular-nums">
                          <span>{bp.earnedRanks}/{bp.maxRanks} Ranks</span>
                          <span style={{ color: bp.milestoneUnlocked ? '#D6A84B' : '#94A8C7' }}>
                            {bp.milestoneUnlocked ? 'Keystone Complete' : `${bp.completionPercent}%`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Unlocked Constellation Abilities */}
                {unlockedConstellationNodes.length === 0 ? (
                  <div className="lq-surface rounded-2xl p-5 border border-[#251F3E] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-xs text-[#94A8C7]">
                      You have <strong className="text-[#D6A84B]">{constellationSummary.availableSkillPoints} Skill Points</strong> ready to invest in your Living Constellation. Awaken your first star to unlock passive RPG benefits and Mastery Titles.
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('skill-tree')}
                      className="lq-btn lq-btn-gold px-4 py-2 text-xs font-['Cinzel'] font-bold uppercase tracking-wider shrink-0 cursor-pointer"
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
                          className="lq-surface rounded-2xl p-4 border border-[#251F3E] flex items-start gap-3"
                        >
                          <div
                            className="w-10 h-10 rounded-xl shrink-0 bg-[#090812] border flex items-center justify-center"
                            style={{
                              borderColor: `${branch.primaryHex}66`,
                              color: level >= node.maxLevel ? '#D6A84B' : branch.primaryHex,
                            }}
                          >
                            <ConstellationGlyphIcon glyph={node.glyph} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                              <span style={{ color: branch.primaryHex }}>{branch.name}</span>
                              <span className="text-[#D6A84B] font-bold tabular-nums">
                                Lv.{level}/{node.maxLevel}
                              </span>
                            </div>
                            <div className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF] truncate mt-0.5">
                              {node.name}
                            </div>
                            <div className="text-[11px] text-[#34D399] font-medium mt-0.5">
                              {activeEffect}
                            </div>
                            {node.isMilestone && (
                              <div className="text-[10px] text-[#D6A84B] font-semibold mt-1 inline-flex items-center gap-1">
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
              <section className="lq-surface rounded-2xl p-5 sm:p-6 border border-[#F59E0B]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-['Cinzel'] font-bold uppercase tracking-wider">
                    <span className="text-[#FBBF24] flex items-center gap-1.5">
                      <Crown className="w-4 h-4 text-[#F59E0B]" />
                      LIFEQUEST Premium Membership
                    </span>
                    <span className="text-[#647A9E]" aria-hidden="true">·</span>
                    {myPremiumPreReg &&
                    (myPremiumPreReg.status === 'registered' ||
                      myPremiumPreReg.status === 'converted_to_paid') ? (
                      <span className="text-[#10B981] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Pre-Registered
                      </span>
                    ) : (
                      <span className="text-[#C084FC]">Free Pre-Registration Open</span>
                    )}
                  </div>
                  <p className="text-xs text-[#94A8C7] tabular-nums">
                    {myPremiumPreReg &&
                    (myPremiumPreReg.status === 'registered' ||
                      myPremiumPreReg.status === 'converted_to_paid')
                      ? `${myPremiumPreReg.countryName} · ${formatCurrencyFromMinor({
                          amountMinor: myPremiumPreReg.displayedAmountMinor,
                          currencyCode: myPremiumPreReg.displayCurrency,
                          minorUnitMultiplier: myPremiumPreReg.minorUnitMultiplier,
                        })}/month (${
                          myPremiumPreReg.priceGuaranteeMode === 'launch_locked'
                            ? 'launch-locked tier'
                            : 'indicative tier'
                        }) · Registered ${new Date(myPremiumPreReg.registeredAt).toLocaleDateString()}`
                      : `Reserve your spot free before launch (${
                          premiumCampaign?.selectedPricing
                            ? `${formatCurrencyFromMinor({
                                amountMinor: premiumCampaign.selectedPricing.monthlyAmountMinor,
                                currencyCode: premiumCampaign.selectedPricing.currencyCode,
                                currencySymbol: premiumCampaign.selectedPricing.currencySymbol,
                                minorUnitMultiplier:
                                  premiumCampaign.selectedPricing.minorUnitMultiplier,
                              })}/month in ${premiumCampaign.selectedPricing.countryName}`
                            : '₹150/month India base'
                        }).`}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('premium')}
                    className="lq-btn lq-btn-secondary px-4 py-2 rounded-xl text-xs font-['Cinzel'] font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer"
                  >
                    Open Premium Hub
                  </button>
                  {!(
                    myPremiumPreReg &&
                    (myPremiumPreReg.status === 'registered' ||
                      myPremiumPreReg.status === 'converted_to_paid')
                  ) && (
                    <button
                      type="button"
                      onClick={() =>
                        requestPreRegisterFlow(premiumCampaign?.selectedPricing?.countryCode)
                      }
                      className="lq-btn lq-btn-gold px-4 py-2 rounded-xl text-xs font-['Cinzel'] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer"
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
