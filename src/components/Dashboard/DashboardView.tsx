import React, { useMemo, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { HeroCommandStage } from './HeroCommandStage';
import { FitnessCommandCenter } from './FitnessCommandCenter';
import { PLAYER_TITLES_CATALOG } from '../../data/polish2Data';
import { SKILL_TREE_ATTRIBUTES, evaluateSkillNodeStatus } from '../../data/skillTreeData';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Award,
  ChevronDown,
  ChevronUp,
  Coins,
  Dumbbell,
  Flame,
  GitBranch,
  Landmark,
  Scroll,
  Sparkles,
  Swords,
} from 'lucide-react';
import { RpgScrollReveal } from '../Motion/RpgMotionPrimitives';
import { PremiumCounterBanner } from '../Premium/PremiumCounterBanner';
import { ActivityFeedItem } from '../UI/DesignSystem';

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
    setProgressionSubTab,
    identityState,
    unreadNotificationsCount,
    achievements,
    quests,
    dynamicDailyQuests,
    skillTreeState,
    museumData,
    fitnessSessions,
    transactions,
    friends,
    premiumCampaign,
    premiumLoading,
    myPremiumPreReg,
    refreshPremiumCampaign,
    requestPreRegisterFlow,
    setShowPremiumPreRegModal,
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

  // Count real claimable quests & unlockable skill nodes
  const claimableQuestsCount =
    quests.filter(q => q.completed && !q.claimed).length +
    dynamicDailyQuests.filter(q => q.completed && !q.claimed).length;

  const readySkillNodesCount = useMemo(() => {
    let count = 0;
    for (const attr of SKILL_TREE_ATTRIBUTES) {
      const prog = skillTreeState.attributes[attr.id];
      for (const node of attr.nodes) {
        if (evaluateSkillNodeStatus(node, prog, skillTreeState.unlockedNodeIds).status === 'available') {
          count += 1;
        }
      }
    }
    return count;
  }, [skillTreeState]);

  const [showActivityFeed, setShowActivityFeed] = useState(false);

  // Smart single Recommended Next Action grounded strictly in real state
  const recommendedAction = useMemo(() => {
    if (claimableQuestsCount > 0) {
      return {
        kicker: 'Reward Ready',
        title: `Claim ${claimableQuestsCount} ${claimableQuestsCount === 1 ? 'Quest' : 'Quests'}`,
        detail: 'Collect XP & Gold.',
        cta: 'Claim Rewards',
        icon: Scroll,
        tone: 'gold' as const,
        onClick: () => {
          setProgressionSubTab('quests');
          setActiveTab('progression');
        },
      };
    }
    if (readySkillNodesCount > 0) {
      return {
        kicker: 'Skill Ready',
        title: `Unlock ${readySkillNodesCount} Skill ${readySkillNodesCount === 1 ? 'Node' : 'Nodes'}`,
        detail: 'Spend earned Skill Points.',
        cta: 'Open Skill Tree',
        icon: GitBranch,
        tone: 'purple' as const,
        onClick: () => {
          setProgressionSubTab('skill-tree');
          setActiveTab('progression');
        },
      };
    }
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const hasTrainedToday = fitnessSessions.some(s => s.timestamp.startsWith(todayPrefix));
    if (!hasTrainedToday) {
      return {
        kicker: 'Daily Priority',
        title: 'Start Today’s Workout',
        detail: 'Keep your streak alive & earn XP.',
        cta: 'Start Training',
        icon: Dumbbell,
        tone: 'green' as const,
        onClick: () => setActiveTab('fitness-intelligence'),
      };
    }
    return {
      kicker: 'Ready for Combat',
      title: 'Challenge Dungeon Boss',
      detail: 'Test your strength in the trials.',
      cta: 'Enter Dungeons',
      icon: Swords,
      tone: 'blue' as const,
      onClick: () => setActiveTab('boss-battles'),
    };
  }, [
    claimableQuestsCount,
    readySkillNodesCount,
    fitnessSessions,
    setActiveTab,
    setProgressionSubTab,
  ]);

  // Real Recent Activity feed from sessions & transactions
  const recentActivity = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      subtitle: string;
      timestamp: string;
      sortTs: number;
      xp?: number;
      gold?: number;
      kind: 'workout' | 'reward';
    }> = [];

    for (const s of fitnessSessions.slice(0, 4)) {
      const ts = Date.parse(s.timestamp) || 0;
      items.push({
        id: `sess-${s.id}`,
        title: s.exerciseName,
        subtitle: `${s.durationMinutes} min${s.repetitions ? ` · ${s.repetitions} reps` : ''}${
          s.verifiedWithAetherVision ? ' · Vision Verified' : ''
        }`,
        timestamp: ts
          ? new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
          : 'Recent',
        sortTs: ts,
        xp: s.playerXpEarned,
        gold: s.goldEarned,
        kind: 'workout',
      });
    }

    for (const tx of transactions.slice(0, 4)) {
      const ts = Date.parse(tx.timestamp) || 0;
      items.push({
        id: `tx-${tx.id}`,
        title: tx.source,
        subtitle:
          tx.type === 'PLAYER_XP'
            ? 'XP Reward'
            : tx.type === 'GOLD'
              ? 'Gold Ledger'
              : 'Aether Points',
        timestamp: ts
          ? new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
          : 'Recent',
        sortTs: ts,
        xp: tx.type === 'PLAYER_XP' ? tx.amount : undefined,
        gold: tx.type === 'GOLD' ? tx.amount : undefined,
        kind: 'reward',
      });
    }

    return items.sort((a, b) => b.sortTs - a.sortTs).slice(0, 5);
  }, [fitnessSessions, transactions]);

  const acceptedFriendsCount = friends.filter(f => f.status === 'accepted').length;
  const RecommendedIcon = recommendedAction.icon;

  return (
    <div className="lq-dashboard-view space-y-6 pb-14 max-w-[1360px] mx-auto">
      {/* 1. HERO & PLAYER PROGRESSION STAGE */}
      <HeroCommandStage
        user={user}
        stats={stats}
        selectedHeroId={selectedHeroId}
        heroLocked={heroLocked}
        rpgAttributes={rpgAttributes}
        activeBuffs={activeBuffs}
        onNavigate={setActiveTab}
        equippedIdentityTitle={equippedIdentityTitle}
        equippedSecondaryTitle={equippedSecondaryTitle}
        unreadNotificationsCount={unreadNotificationsCount}
      />

      {/* 2. RECOMMENDED NEXT ACTION (Single Primary Callout) */}
      <RpgScrollReveal>
        <section
          aria-label="Recommended Next Action"
          className="lq-dashboard-action relative overflow-hidden rounded-2xl bg-[#111A24] border border-[#1C2935] p-5 sm:px-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <img src="/animations/lifequest-energy-loop.gif" alt="" aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-full w-56 object-cover opacity-35 mix-blend-screen" />
          <div className="relative z-10 flex items-start gap-4 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#15202B] border border-[#1C2935] flex items-center justify-center shrink-0 text-[#00E5FF]">
              <RecommendedIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00E5FF]">
                {recommendedAction.kicker}
              </span>
              <h2 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[#F5F7FA] mt-0.5 truncate">
                {recommendedAction.title}
              </h2>
              <p className="text-xs text-[#A3AFBF] mt-0.5">{recommendedAction.detail}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={recommendedAction.onClick}
            className={`lq-btn relative z-10 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              recommendedAction.tone === 'gold'
                ? 'lq-btn-gold'
                : recommendedAction.tone === 'green'
                  ? 'lq-btn-lime'
                  : 'lq-btn-primary'
            }`}
          >
            <span>{recommendedAction.cta}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      </RpgScrollReveal>

      {/* 3. FITNESS OVERVIEW & TODAY'S OBJECTIVES */}
      <RpgScrollReveal delay={0.03}>
        <FitnessCommandCenter />
      </RpgScrollReveal>

      {/* 4. COMPACT SNAPSHOT & MILESTONES */}
      <RpgScrollReveal delay={0.05}>
        <section
          aria-label="Milestones and Quick Snapshot"
          className="lq-dashboard-stats bg-[#111A24] border border-[#1C2935] rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-[#1C2935]"
        >
          <div className="p-4 flex flex-col justify-between gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FFB547] flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5" />
              Gold
            </span>
            <p className="font-mono font-bold text-base text-[#FFB547] tabular-nums">
              {stats.gold.toLocaleString()}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setProgressionSubTab('skill-tree');
              setActiveTab('progression');
            }}
            className="p-4 text-left hover:bg-[#15202B] transition-colors flex flex-col justify-between gap-1 cursor-pointer"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00E5FF] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5" />
              Skills
            </span>
            <p className="font-mono font-bold text-base text-[#F5F7FA] tabular-nums">
              {skillTreeState.unlockedNodeIds.length} unlocked
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('social')}
            className="p-4 text-left hover:bg-[#15202B] transition-colors flex flex-col justify-between gap-1 cursor-pointer"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00E5FF]">
              Friends
            </span>
            <p className="font-mono font-bold text-base text-[#F5F7FA] tabular-nums">
              {acceptedFriendsCount} active
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('fitness-intelligence')}
            className="p-4 text-left hover:bg-[#15202B] transition-colors flex flex-col justify-between gap-1 group cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A3FF12] flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" />
                Streak
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#687586] group-hover:text-[#A3FF12]" />
            </div>
            <p className="text-xs font-semibold text-[#F5F7FA] tabular-nums truncate">
              {stats.currentStreak}d · Best {bestStreak}d
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab(topPersonalRecord ? 'museum' : 'fitness-intelligence')}
            className="p-4 text-left hover:bg-[#15202B] transition-colors flex flex-col justify-between gap-1 group cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00E5FF] flex items-center gap-1">
                <Landmark className="w-3.5 h-3.5" />
                Top PR
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#687586] group-hover:text-[#00E5FF]" />
            </div>
            <p className="text-xs font-semibold text-[#F5F7FA] truncate">
              {topPersonalRecord ? topPersonalRecord.displayValue : activeGoalLabel}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('achievements')}
            className="p-4 text-left hover:bg-[#15202B] transition-colors flex flex-col justify-between gap-1 group cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FF3CAC] flex items-center gap-1">
                <Award className="w-3.5 h-3.5" />
                Honors
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#687586] group-hover:text-[#FF3CAC]" />
            </div>
            <p className="font-mono text-xs font-semibold text-[#F5F7FA] tabular-nums">
              {unlockedAchievements.length}/{achievements.length}
            </p>
          </button>
        </section>
      </RpgScrollReveal>

      {/* 5. COLLAPSIBLE RECENT ACTIVITY */}
      <RpgScrollReveal delay={0.07}>
        <section
          aria-label="Recent Activity"
          className="lq-dashboard-activity rounded-2xl bg-[#111A24] border border-[#1C2935] overflow-hidden"
        >
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowActivityFeed(v => !v)}
              className="flex items-center gap-2 text-sm font-['Space_Grotesk'] font-bold text-[#F5F7FA] hover:text-[#00E5FF] transition-colors cursor-pointer"
            >
              <Activity className="w-4 h-4 text-[#A3FF12]" />
              <span>Recent Activity ({recentActivity.length})</span>
              {showActivityFeed ? (
                <ChevronUp className="w-4 h-4 text-[#A3AFBF]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#A3AFBF]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('fitness-intelligence')}
              className="text-xs font-medium text-[#00E5FF] hover:underline whitespace-nowrap cursor-pointer"
            >
              Full History →
            </button>
          </div>

          {showActivityFeed && (
            <div className="px-5 pb-4 border-t border-[#1C2935]">
              {recentActivity.length === 0 ? (
                <p className="py-4 text-xs text-[#A3AFBF]">
                  No activity recorded yet. Complete your first workout or quest.
                </p>
              ) : (
                <div className="divide-y divide-[#1C2935]/60">
                  {recentActivity.map(item => (
                    <ActivityFeedItem
                      key={item.id}
                      title={item.title}
                      subtitle={item.subtitle}
                      timestamp={item.timestamp}
                      icon={
                        item.kind === 'workout' ? (
                          <Dumbbell className="w-4 h-4 text-[#A3FF12]" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-[#00E5FF]" />
                        )
                      }
                      reward={
                        (item.xp || item.gold) && (
                          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                            {item.xp ? <span className="text-[#00E5FF]">+{item.xp} XP</span> : null}
                            {item.gold ? (
                              <span className="text-[#FFB547]">+{item.gold} Gold</span>
                            ) : null}
                          </div>
                        )
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </RpgScrollReveal>

      {/* 6. FOUNDING MEMBER PRE-REGISTRATION CAMPAIGN */}
      <RpgScrollReveal delay={0.09}>
        <PremiumCounterBanner
          compact
          campaign={premiumCampaign}
          myRegistration={myPremiumPreReg}
          loading={premiumLoading}
          onPreRegisterClick={() =>
            requestPreRegisterFlow(premiumCampaign?.selectedPricing?.countryCode)
          }
          onViewDetailsClick={() => setShowPremiumPreRegModal(true)}
          onRefreshClick={() => void refreshPremiumCampaign()}
        />
      </RpgScrollReveal>
    </div>
  );
};
