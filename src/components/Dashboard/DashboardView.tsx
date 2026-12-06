import React from 'react';
import { useGame } from '../../context/GameContext';
import { HeroCommandStage } from './HeroCommandStage';
import { FitnessCommandCenter } from './FitnessCommandCenter';
import { PLAYER_TITLES_CATALOG } from '../../data/polish2Data';
import { Award, Flame, Landmark, ArrowUpRight } from 'lucide-react';
import { RpgScrollReveal } from '../Motion/RpgMotionPrimitives';
import { PremiumCounterBanner } from '../Premium/PremiumCounterBanner';

export const DashboardView: React.FC = () => {
  const {
    user,
    stats,
    selectedHeroId,
    heroLocked,
    setShowHeroSelectModal,
    rpgAttributes,
    activeBuffs,
    setActiveTab,
    identityState,
    unreadNotificationsCount,
    achievements,
    museumData,
    fitnessSessions,
    premiumCampaign,
    premiumLoading,
    myPremiumPreReg,
    setPremiumCountryCode,
    refreshPremiumCampaign,
    requestPreRegisterFlow,
  } = useGame();

  const equippedIdentityTitle = identityState?.equippedTitleId
    ? PLAYER_TITLES_CATALOG.find(t => t.id === identityState.equippedTitleId) || null
    : null;
  const equippedSecondaryTitle = identityState?.equippedSecondaryTitleId
    ? PLAYER_TITLES_CATALOG.find(t => t.id === identityState.equippedSecondaryTitleId) || null
    : null;

  const bestStreak = Math.max(stats.currentStreak, identityState?.lifetimeStats?.longestStreak ?? 0);
  const unlockedAchievements = achievements.filter(a => a.unlocked);
  const topPersonalRecord = museumData?.personalBests?.[0] || null;
  const activeGoalLabel =
    user?.personalGoals && user.personalGoals.length > 0
      ? user.personalGoals[0]
      : `${(user?.activityLevel || 'moderate').replace('_', ' ')} training consistency`;

  return (
    <div className="space-y-8 pb-14 max-w-[1360px] mx-auto">
      {/* 1. CHARACTER COMMAND STAGE: Visual Hero Centerpiece, Progression & Attributes */}
      <HeroCommandStage
        user={user}
        stats={stats}
        selectedHeroId={selectedHeroId}
        heroLocked={heroLocked}
        rpgAttributes={rpgAttributes}
        activeBuffs={activeBuffs}
        onNavigate={setActiveTab}
        onOpenHeroSelect={() => setShowHeroSelectModal(true)}
        equippedIdentityTitle={equippedIdentityTitle}
        equippedSecondaryTitle={equippedSecondaryTitle}
        unreadNotificationsCount={unreadNotificationsCount}
      />

      {/* 2. FITNESS COMMAND CENTER: Integrated Activity, 7-Day Consistency & Physical Quests */}
      <RpgScrollReveal>
        <FitnessCommandCenter />
      </RpgScrollReveal>

      {/* 3. MILESTONES & PERSONAL RECORDS BAND: Single Unified Strip (No Repetitive Box Clutter) */}
      <RpgScrollReveal delay={0.05}>
        <section
          aria-label="Milestones and Personal Records"
          className="cyber-card-hover bg-[#070B1E]/92 backdrop-blur-md border border-[#A855F7]/30 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#1E3A63]/80 shadow-[0_18px_40px_-14px_rgba(2,8,20,0.9)]"
        >
          {/* Active Goal & Volume */}
          <button
            type="button"
            onClick={() => setActiveTab('vision-training')}
            className="p-5 text-left hover:bg-[#10183A]/75 transition-all duration-200 flex flex-col justify-between gap-2 group cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-wider text-[#10B981] flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" />
                Active Focus &amp; Streak
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#647A9E] group-hover:text-[#10B981] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#F2F7FF] capitalize truncate">{activeGoalLabel}</p>
              <p className="text-xs text-[#94A8C7] tabular-nums mt-0.5">
                {stats.currentStreak}d active streak · best {bestStreak}d · {fitnessSessions.length} sessions
              </p>
            </div>
          </button>

          {/* Personal Record Spotlight */}
          <button
            type="button"
            onClick={() => setActiveTab(topPersonalRecord ? 'museum' : 'vision-training')}
            className="p-5 text-left hover:bg-[#10183A]/75 transition-all duration-200 flex flex-col justify-between gap-2 group cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-wider text-[#38D9F5] flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-[#00D9FF]" />
                Personal Record Milestone
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#647A9E] group-hover:text-[#00D9FF] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#F2F7FF] truncate">
                {topPersonalRecord ? topPersonalRecord.title : 'Record Your First Milestone'}
              </p>
              <p className="text-xs text-[#94A8C7] truncate tabular-nums mt-0.5">
                {topPersonalRecord
                  ? `${topPersonalRecord.displayValue} · Records Museum`
                  : 'Log a workout to enshrine a personal best'}
              </p>
            </div>
          </button>

          {/* Heroic Honors */}
          <button
            type="button"
            onClick={() => setActiveTab('progression')}
            className="p-5 text-left hover:bg-[#10183A]/75 transition-all duration-200 flex flex-col justify-between gap-2 group cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-wider text-[#FBBF24] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#F59E0B]" />
                Honors &amp; Achievements
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#647A9E] group-hover:text-[#FBBF24] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#F2F7FF] truncate">
                {unlockedAchievements[0]?.name || 'No honors unlocked yet'}
              </p>
              <p className="text-xs text-[#94A8C7] tabular-nums mt-0.5">
                {unlockedAchievements.length} of {achievements.length} achievements unlocked
              </p>
            </div>
          </button>
        </section>
      </RpgScrollReveal>

      {/* 4. GLOBAL PREMIUM PRE-REGISTRATION CAMPAIGN */}
      <RpgScrollReveal delay={0.08}>
        <PremiumCounterBanner
          compact
          campaign={premiumCampaign}
          myRegistration={myPremiumPreReg}
          loading={premiumLoading}
          onSelectCountry={code => void setPremiumCountryCode(code)}
          onPreRegisterClick={() =>
            requestPreRegisterFlow(premiumCampaign?.selectedPricing?.countryCode)
          }
          onViewDetailsClick={() => setActiveTab('premium')}
          onRefreshClick={() => void refreshPremiumCampaign()}
        />
      </RpgScrollReveal>
    </div>
  );
};
