import React, { useEffect, useMemo, useState } from 'react';
import { useGame } from '../../context/GameContext';
import {
  AdaptiveDifficultyTier,
  DynamicDailyQuest,
  DynamicQuestCategory,
  QuestType,
} from '../../types/game';
import {
  getPeriodKeyForFrequency,
  getResetCountdowns,
  getUserTimezone,
} from '../../services/unifiedBackendService';
import { AchievementsView } from '../Achievements/AchievementsView';
import { FeatureTabBar } from '../Theme/FeatureThemePrimitives';
import {
  AnimatedProgressBar,
  RpgStaggerGrid,
  RpgStaggerItem,
  RpgSubTabTransition,
} from '../Motion/RpgMotionPrimitives';
import {
  Scroll,
  CheckCircle2,
  Clock,
  Sparkles,
  History,
  Dumbbell,
  BookOpen,
  Shield,
  TrendingUp,
  Users,
  Crown,
  Coins,
  AlertCircle,
  SlidersHorizontal,
  PenLine,
  ArrowRight,
  RefreshCw,
  Award,
  Compass,
  Layers,
} from 'lucide-react';

const CATEGORY_META: Record<
  DynamicQuestCategory,
  { label: string; color: string; icon: React.ComponentType<{ className?: string }> }
> = {
  physical: { label: 'Physical', color: 'text-[#34D399]', icon: Dumbbell },
  intellectual: { label: 'Intellectual', color: 'text-[#22D3EE]', icon: BookOpen },
  discipline: { label: 'Discipline', color: 'text-[#60A5FA]', icon: Shield },
  personal_growth: { label: 'Personal Growth', color: 'text-[#FBBF24]', icon: TrendingUp },
  social: { label: 'Social', color: 'text-[#C084FC]', icon: Users },
};

const TIER_LABELS: Record<AdaptiveDifficultyTier, { label: string; note: string }> = {
  gentle_comeback: {
    label: 'Gentle Comeback',
    note: 'Short, low-friction wins tailored to rebuild momentum safely.',
  },
  supportive: {
    label: 'Supportive Pace',
    note: 'Achievable objectives matched to today’s energy and current habits.',
  },
  balanced: {
    label: 'Balanced Progression',
    note: 'Steady multi-pillar growth across body, mind, discipline, and fellowship.',
  },
  escalating: {
    label: 'Escalating Mastery',
    note: 'Ambitious stretch objectives unlocked by your strong recent streak.',
  },
};

export const QuestsView: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const {
    user,
    quests,
    claimQuest,
    achievements,
    transactions,
    dynamicDailyQuests,
    dynamicQuestHistory,
    aiMentorMemory,
    isGeneratingDailyQuests,
    questGenerationError,
    mentorGreeting,
    generateTodaysAiQuests,
    submitDynamicQuestEvidence,
    claimDynamicQuest,
    questHubSubTab,
    setQuestHubSubTab,
    setActiveTab,
    setVisionSubTab,
  } = useGame();

  type UnifiedBoardSection = 'daily_challenges' | 'other_quests' | 'achievements' | 'all';
  const [boardSection, setBoardSection] = useState<UnifiedBoardSection>(
    questHubSubTab === 'achievements' ? 'achievements' : 'all'
  );
  const [selectedType, setSelectedType] = useState<QuestType | 'all'>('all');
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [availableMinutes, setAvailableMinutes] = useState(45);
  const [energyLevel, setEnergyLevel] = useState<'low' | 'medium' | 'high'>('medium');
  const [focusNote, setFocusNote] = useState('');

  const [activeEvidenceQuestId, setActiveEvidenceQuestId] = useState<string | null>(null);
  const [evidenceInput, setEvidenceInput] = useState('');
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [claimingQuestId, setClaimingQuestId] = useState<string | null>(null);

  useEffect(() => {
    if (questHubSubTab === 'achievements') {
      setBoardSection('achievements');
    } else if (boardSection === 'achievements') {
      setBoardSection('all');
    }
  }, [questHubSubTab]);

  const handleSelectBoardSection = (section: UnifiedBoardSection) => {
    setBoardSection(section);
    setQuestHubSubTab(section === 'achievements' ? 'achievements' : 'board');
  };

  const [countdowns, setCountdowns] = useState(() => getResetCountdowns());
  useEffect(() => {
    const id = setInterval(() => setCountdowns(getResetCountdowns()), 1000);
    return () => clearInterval(id);
  }, []);

  const todayPeriodKey = getPeriodKeyForFrequency('daily', user?.timezone || getUserTimezone());
  const todaysAiQuests = useMemo(
    () => dynamicDailyQuests.filter(q => q.periodKey === todayPeriodKey),
    [dynamicDailyQuests, todayPeriodKey]
  );

  const specialChallenge = todaysAiQuests.find(q => q.isSpecialChallenge) || null;
  const standardAiQuests = todaysAiQuests.filter(q => !q.isSpecialChallenge);

  const filteredQuests = quests.filter(q =>
    selectedType === 'all' ? true : q.type === selectedType
  );

  const handleGenerate = async () => {
    setActionMessage(null);
    const res = await generateTodaysAiQuests({
      availableMinutes,
      energyLevel,
      focusNote: focusNote.trim() || undefined,
    });
    if (!res.success && res.error) {
      setActionMessage(res.error);
    } else {
      setShowCheckIn(false);
    }
  };

  const handleSubmitReflection = async (questId: string) => {
    setEvidenceError(null);
    const res = await submitDynamicQuestEvidence(questId, evidenceInput);
    if (!res.success) {
      setEvidenceError(res.error || 'Please describe what you accomplished.');
      return;
    }
    setActiveEvidenceQuestId(null);
    setEvidenceInput('');
  };

  const handleClaimAiQuest = async (questId: string) => {
    setActionMessage(null);
    setClaimingQuestId(questId);
    try {
      const res = await claimDynamicQuest(questId);
      if (!res.success && res.error) {
        setActionMessage(res.error);
      }
    } finally {
      setClaimingQuestId(null);
    }
  };

  const handleClaimClassicQuest = async (questId: string) => {
    setActionMessage(null);
    setClaimingQuestId(questId);
    try {
      const res = await claimQuest(questId);
      if (!res.success && res.error) {
        setActionMessage(res.error);
      }
    } finally {
      setClaimingQuestId(null);
    }
  };

  const isReflectionQuest = (q: DynamicDailyQuest) =>
    q.evidenceType === 'study_or_skill_reflection' ||
    q.evidenceType === 'personal_reflection';

  const getAutoTrackRoute = (
    q: DynamicDailyQuest
  ): {
    label: string;
    tab: string;
    visionTab?: 'workout_media' | 'live_camera' | 'food_photo';
  } | null => {
    switch (q.evidenceType) {
      case 'workout_minutes':
      case 'workout_sessions':
        return { label: 'Verify in Vision Training', tab: 'vision-training', visionTab: 'workout_media' };
      case 'vision_reps':
        return { label: 'Track in Vision Training', tab: 'vision-training', visionTab: 'live_camera' };
      case 'habit_completions':
        return { label: 'Complete in Dashboard', tab: 'dashboard' };
      case 'meal_logs':
      case 'water_glasses':
        return { label: 'Log in Nutrition', tab: 'nutrition' };
      case 'friend_interaction':
        return { label: 'Open Social Chat / Friends', tab: 'social' };
      default:
        return null;
    }
  };

  const renderDynamicQuestCard = (q: DynamicDailyQuest, spotlight = false) => {
    const catMeta = CATEGORY_META[q.category] || CATEGORY_META.discipline;
    const CatIcon = catMeta.icon;
    const pct = Math.min(100, Math.round((q.progress / q.maxProgress) * 100));
    const needsReflection = isReflectionQuest(q);
    const autoRoute = getAutoTrackRoute(q);
    const isEditingEvidence = activeEvidenceQuestId === q.id;

    return (
      <div
        key={q.id}
        className={`rounded-2xl border p-5 flex flex-col justify-between transition-all ${
          spotlight
            ? 'bg-gradient-to-br from-[#15202B] via-[#111A24] to-[#0B1018] border-[#FFB547]/65 shadow-[0_14px_34px_-12px_rgba(255,181,71,0.18)]'
            : q.claimed
            ? 'bg-[#0B1018]/80 border-[#1C2935] opacity-85'
            : q.completed
            ? 'bg-[#111A24] border-[#A3FF12]/60 shadow-[0_12px_30px_-14px_rgba(163,255,18,0.2)]'
            : 'bg-[#0B1018] border-[#1C2935] hover:border-[#00E5FF]/60 shadow-[0_12px_28px_-14px_rgba(5,6,9,0.8)]'
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold">
              <CatIcon className={`w-3.5 h-3.5 ${catMeta.color}`} />
              <span className={catMeta.color}>{catMeta.label}</span>
              <span className="text-[#687586]" aria-hidden="true">·</span>
              <span className={`uppercase tracking-wider font-mono ${spotlight ? 'text-[#FFB547]' : 'text-[#00E5FF]'}`}>
                {spotlight ? 'Special Daily Challenge' : q.difficulty}
              </span>
            </div>
            <span className="text-[#A3AFBF] font-mono flex items-center gap-1 tabular-nums">
              <Clock className="w-3 h-3 text-[#687586]" />
              ~{q.estimatedMinutes}m
            </span>
          </div>

          <h3 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] leading-snug">
            {q.title}
          </h3>

          <p className="text-xs text-[#A3AFBF] leading-relaxed mt-1">
            {q.description}
          </p>
        </div>

        <div className="space-y-3 pt-4 mt-4 border-t border-[#1C2935]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="text-[#00E5FF] font-semibold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />+{q.playerXpReward} XP
            </span>
            <span className="text-[#FFB547] font-semibold flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-[#FFB547]" />+{q.goldReward} Gold
            </span>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-[#A3AFBF] mb-1 font-mono tabular-nums">
              <span className="truncate pr-2">{q.objectiveLabel}</span>
              <span className="shrink-0">
                {q.progress}/{q.maxProgress} {q.unitLabel}
              </span>
            </div>
            <AnimatedProgressBar
              percentage={pct}
              className="w-full bg-[#050609] h-2 rounded-full overflow-hidden border border-[#1C2935]"
              barClassName={
                q.completed
                  ? 'bg-[#A3FF12]'
                  : spotlight
                  ? 'bg-gradient-to-r from-[#FFB547] to-[#FF3CAC]'
                  : 'bg-[#00E5FF]'
              }
            />
          </div>

          {isEditingEvidence && !q.completed && (
            <div className="rounded-xl bg-[#050609] border border-[#00E5FF]/45 p-3 space-y-2">
              <label className="block text-[11px] font-semibold text-[#00E5FF]">
                Record Genuine Reflection (min 12 chars)
              </label>
              <textarea
                rows={2}
                value={evidenceInput}
                onChange={e => setEvidenceInput(e.target.value)}
                placeholder="Briefly describe what you practiced, learned, or completed..."
                className="lq-input w-full p-2 text-xs"
              />
              {evidenceError && <p className="text-[11px] text-[#FF5263]">{evidenceError}</p>}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveEvidenceQuestId(null);
                    setEvidenceError(null);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmitReflection(q.id)}
                  className="cyber-btn lq-btn lq-btn-gold px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
                >
                  Confirm Completion
                </button>
              </div>
            </div>
          )}

          {q.claimed ? (
            <div className="text-center py-2 text-xs font-semibold text-[#A3FF12] flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>Claimed</span>
            </div>
          ) : q.completed || q.progress >= q.maxProgress ? (
            <button
              type="button"
              disabled={claimingQuestId === q.id}
              onClick={() => handleClaimAiQuest(q.id)}
              className="cyber-btn lq-btn w-full py-2.5 rounded-xl font-['Space_Grotesk'] font-bold text-xs tracking-wider bg-[#A3FF12] hover:brightness-110 disabled:opacity-60 text-[#050609] shadow-[0_8px_22px_rgba(163,255,18,0.28)] cursor-pointer"
            >
              {claimingQuestId === q.id ? 'CLAIMING...' : 'CLAIM REWARD'}
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {autoRoute && (
                <button
                  type="button"
                  onClick={() => {
                    if (autoRoute.visionTab) setVisionSubTab(autoRoute.visionTab);
                    setActiveTab(autoRoute.tab);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00E5FF] hover:text-[#F5F7FA] transition-colors cursor-pointer"
                >
                  <span>{autoRoute.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              {(needsReflection || q.evidenceType === 'friend_interaction') && !isEditingEvidence && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveEvidenceQuestId(q.id);
                    setEvidenceInput('');
                    setEvidenceError(null);
                  }}
                  className="lq-btn lq-btn-secondary ml-auto px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
                >
                  <PenLine className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <span>
                    {q.evidenceType === 'friend_interaction'
                      ? 'Log Outreach'
                      : 'Log Reflection'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const activeTierMeta = TIER_LABELS[aiMentorMemory.lastAdaptiveTier] || TIER_LABELS.balanced;
  const claimableDailyCount = todaysAiQuests.filter(
    q => (q.completed || q.progress >= q.maxProgress) && !q.claimed
  ).length;
  const claimableClassicCount = quests.filter(
    q => (q.completed || q.progress >= q.maxProgress) && !q.claimed
  ).length;
  const claimableAchievementsCount = achievements.filter(
    a => (a.unlocked || a.progress >= a.maxProgress) && !a.claimed
  ).length;
  const totalClaimableCount =
    claimableDailyCount + claimableClassicCount + claimableAchievementsCount;

  const hubSubTabs: Array<{
    id: UnifiedBoardSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'all', label: 'All', icon: Layers, badge: totalClaimableCount },
    { id: 'daily_challenges', label: 'Daily Challenges', icon: Sparkles, badge: claimableDailyCount },
    { id: 'other_quests', label: 'Other Available Quests', icon: Scroll, badge: claimableClassicCount },
    { id: 'achievements', label: 'Achievements', icon: Award, badge: claimableAchievementsCount },
  ];

  const showDailySection = boardSection === 'all' || boardSection === 'daily_challenges';
  const showOtherQuestsSection = boardSection === 'all' || boardSection === 'other_quests';
  const showAchievementsSection = boardSection === 'all' || boardSection === 'achievements';

  return (
    <div className={`lq-quests-view space-y-6 ${embedded ? '' : 'pb-12'}`}>
      {/* Unified Quest & Achievement Sub-Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl bg-[#0D111A] border border-[#222B3B] p-3 sm:px-4">
        <FeatureTabBar
          themeId="quests"
          tabs={hubSubTabs}
          activeId={boardSection}
          onSelect={handleSelectBoardSection}
          ariaLabel="Unified Quest Board sections"
          layoutId="quest-hub-subtab"
        />

        <div className="flex items-center gap-2 text-xs text-[#CBD5E1] font-mono tabular-nums px-1 shrink-0">
          <Clock className="w-3.5 h-3.5 text-[#34D399]" />
          <span>Daily Reset: {countdowns.dailyLabel}</span>
        </div>
      </div>

      <RpgSubTabTransition tabKey={boardSection}>
        <div className="space-y-8 pb-8">
          {showDailySection && (
            <div className="space-y-6">
            {/* Adaptive Daily Quests Section */}
            <section
              data-tutorial-id="quest-board"
              className="rounded-2xl border border-[#222B3B] bg-[#0D111A] p-5 sm:p-6 shadow-[0_14px_34px_-14px_rgba(7,9,15,0.85)] space-y-5"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                    <span className="font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#34D399] flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5" />
                      Adaptive Cadence
                    </span>
                    <span className="text-[#64748B]" aria-hidden="true">·</span>
                    <span className="text-[#F8FAFC] font-semibold">{activeTierMeta.label}</span>
                    <span className="text-[#64748B]" aria-hidden="true">·</span>
                    <span className="text-[#CBD5E1] font-mono tabular-nums">
                      Daily Reset in {countdowns.dailyLabel}
                    </span>
                  </div>
                  <h2 className="font-['Space_Grotesk'] font-black text-xl sm:text-2xl text-[#F8FAFC] tracking-wide">
                    DAILY QUESTS
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {todaysAiQuests.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setShowCheckIn(prev => !prev)}
                      className="lq-btn lq-btn-secondary px-3.5 py-2.5 text-xs whitespace-nowrap shrink-0"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#00E5FF]" />
                      <span>Energy &amp; Time Check-In</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isGeneratingDailyQuests || todaysAiQuests.length > 0}
                    onClick={handleGenerate}
                    className={`lq-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-['Space_Grotesk'] font-bold text-xs tracking-wider whitespace-nowrap shrink-0 ${
                      todaysAiQuests.length > 0
                        ? 'bg-[#A3FF12]/12 border border-[#A3FF12]/45 text-[#A3FF12] cursor-default'
                        : 'lq-btn-gold'
                    }`}
                  >
                    {isGeneratingDailyQuests ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Generating Quests...</span>
                      </>
                    ) : todaysAiQuests.length > 0 ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Today&apos;s Slate Active ({todaysAiQuests.filter(q => q.claimed).length}/{todaysAiQuests.length})</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>GENERATE TODAY&apos;S QUESTS</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Optional Check-In Drawer */}
              {showCheckIn && todaysAiQuests.length === 0 && (
                <div className="rounded-xl bg-[#050609] border border-[#1C2935] p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#A3AFBF] mb-1.5">
                      Available Time Today: <span className="text-[#00E5FF] font-mono">{availableMinutes} min</span>
                    </label>
                    <input
                      type="range"
                      min={15}
                      max={120}
                      step={15}
                      value={availableMinutes}
                      onChange={e => setAvailableMinutes(Number(e.target.value))}
                      className="w-full accent-[#00E5FF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#A3AFBF] mb-1.5">
                      Self-Reported Energy Level
                    </label>
                    <div className="flex gap-1.5">
                      {(['low', 'medium', 'high'] as const).map(lvl => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setEnergyLevel(lvl)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-colors cursor-pointer ${
                            energyLevel === lvl
                              ? 'bg-[#00E5FF] border-[#00E5FF] text-[#050609] font-bold'
                              : 'bg-[#0B1018] border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#A3AFBF] mb-1.5">
                      Optional Focus Note
                    </label>
                    <input
                      type="text"
                      value={focusNote}
                      onChange={e => setFocusNote(e.target.value)}
                      placeholder="e.g., exam study, light walk, clean evening routine"
                      className="lq-input w-full px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Mentor Greeting */}
              {mentorGreeting && todaysAiQuests.length > 0 && (
                <div className="rounded-xl bg-[#111A24]/80 border border-[#00E5FF]/35 px-4 py-3 text-xs text-[#A3AFBF] italic">
                  &ldquo;{mentorGreeting}&rdquo;
                </div>
              )}

              {/* Errors */}
              {(questGenerationError || actionMessage) && (
                <div className="rounded-xl border border-[#FF5263]/45 bg-[#FF5263]/10 p-3.5 flex items-center justify-between gap-3 text-xs text-[#F5F7FA]">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-[#FF5263] shrink-0" />
                    <span>{questGenerationError || actionMessage}</span>
                  </div>
                  {questGenerationError && todaysAiQuests.length === 0 && (
                    <button
                      type="button"
                      onClick={handleGenerate}
                      className="px-3 py-1 rounded-lg bg-[#FF5263] hover:brightness-110 text-[#F5F7FA] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              {/* Generating Loading State */}
              {isGeneratingDailyQuests && (
                <div className="rounded-2xl border border-[#00E5FF]/35 bg-[#050609] p-8 text-center space-y-3">
                  <div className="w-11 h-11 mx-auto rounded-full border-2 border-[#00E5FF] border-t-transparent animate-spin" />
                  <p className="font-['Space_Grotesk'] font-bold text-sm text-[#00E5FF]">
                    Generating Personalized Daily Objectives...
                  </p>
                  <p className="text-xs text-[#A3AFBF]">
                    Balancing Physical, Intellectual, Discipline, Personal Growth, and Social objectives.
                  </p>
                </div>
              )}

              {/* Active AI Quests Slate */}
              {!isGeneratingDailyQuests && todaysAiQuests.length > 0 && (
                <div className="space-y-4">
                  {specialChallenge && (
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#FFB547] mb-2">
                        <Crown className="w-3.5 h-3.5" />
                        <span>Special Daily Challenge Spotlight</span>
                      </div>
                      {renderDynamicQuestCard(specialChallenge, true)}
                    </div>
                  )}

                  <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {standardAiQuests.map(q => (
                      <RpgStaggerItem key={q.id}>
                        {renderDynamicQuestCard(q, false)}
                      </RpgStaggerItem>
                    ))}
                  </RpgStaggerGrid>
                </div>
              )}

              {/* Empty State CTA */}
              {!isGeneratingDailyQuests && todaysAiQuests.length === 0 && (
                <div className="rounded-xl border border-[#1C2935] bg-[#050609]/80 p-5 text-center">
                  <p className="text-xs sm:text-sm text-[#A3AFBF]">
                    Tap <strong className="text-[#00E5FF]">GENERATE TODAY&apos;S QUESTS</strong> to create 5 daily goals.
                  </p>
                </div>
              )}
            </section>
            </div>
          )}

          {showOtherQuestsSection && (
            <div className="space-y-6">
              {/* Classic Bounties Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0B1018] border border-[#1C2935] rounded-2xl p-4 shadow-[0_12px_30px_-14px_rgba(5,6,9,0.85)]">
                <div>
                  <h2 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
                    <Scroll className="w-4 h-4 text-[#00E5FF]" />
                    <span>Other Available Quests</span>
                  </h2>
                  <p className="text-xs text-[#A3AFBF] mt-0.5 font-mono tabular-nums">
                    Weekly reset in {countdowns.weeklyLabel}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#050609] rounded-xl border border-[#1C2935]">
                  {(['all', 'daily', 'weekly', 'special'] as const).map(type => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSelectedType(type)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedType === type
                          ? 'bg-[#00E5FF] text-[#050609] font-bold shadow-[0_4px_14px_rgba(0,229,255,0.28)]'
                          : 'text-[#A3AFBF] hover:text-[#F5F7FA]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              {actionMessage && !showDailySection && (
                <div className="rounded-xl border border-[#FF5263]/45 bg-[#FF5263]/10 p-3.5 flex items-center gap-2 text-xs text-[#F5F7FA]">
                  <AlertCircle className="w-4 h-4 text-[#FF5263] shrink-0" />
                  <span>{actionMessage}</span>
                </div>
              )}

              {/* Classic Quests List */}
              <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredQuests.map(q => {
                  const isCompleted = q.completed || q.progress >= q.maxProgress;
                  const isClaimed = q.claimed;

                  return (
                    <RpgStaggerItem key={q.id}>
                      <div
                        className={`cyber-card-hover h-full p-5 rounded-2xl border flex flex-col justify-between transition-all ${
                          isClaimed
                            ? 'bg-[#0B1018]/80 border-[#1C2935] text-[#A3AFBF]'
                            : isCompleted
                            ? 'nitro-holo-card bg-gradient-to-b from-[#111A24] to-[#0B1018] border-[#A3FF12]/65 shadow-[0_12px_28px_-14px_rgba(163,255,18,0.22)]'
                            : 'bg-[#0B1018] border-[#1C2935] hover:border-[#00E5FF]/55 shadow-[0_12px_28px_-14px_rgba(5,6,9,0.8)]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2 text-[11px]">
                            <span className="uppercase font-bold text-[#00E5FF] tracking-wider">
                              {q.type} Quest
                            </span>
                            {q.expiresIn && (
                              <span className="text-[#A3AFBF] flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[#687586]" />
                                {q.expiresIn}
                              </span>
                            )}
                          </div>

                          <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] mb-1">
                            {q.title}
                          </h3>
                          <p className="text-xs text-[#A3AFBF] leading-relaxed mb-4">
                            {q.description}
                          </p>
                        </div>

                        <div className="space-y-3 pt-3 border-t border-[#1C2935]">
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                            <span className="text-[#00E5FF] font-semibold flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />
                              +{q.playerXpReward} Player XP
                            </span>
                          </div>

                          <div>
                            <div className="flex justify-between text-[11px] text-[#A3AFBF] mb-1 font-mono tabular-nums">
                              <span>Progress</span>
                              <span>
                                {q.progress} / {q.maxProgress}
                              </span>
                            </div>
                            <AnimatedProgressBar
                              percentage={Math.min(100, (q.progress / q.maxProgress) * 100)}
                              className="w-full bg-[#050609] h-2 rounded-full overflow-hidden border border-[#1C2935]"
                              barClassName={
                                isCompleted
                                  ? 'bg-[#A3FF12]'
                                  : 'bg-[#00E5FF]'
                              }
                            />
                          </div>

                          {isCompleted && !isClaimed ? (
                            <button
                              type="button"
                              disabled={claimingQuestId === q.id}
                              onClick={() => handleClaimClassicQuest(q.id)}
                              className="cyber-btn lq-btn w-full py-2.5 rounded-xl font-['Space_Grotesk'] font-bold text-xs tracking-wider bg-[#A3FF12] hover:brightness-110 disabled:opacity-60 text-[#050609] shadow-[0_8px_22px_rgba(163,255,18,0.28)] cursor-pointer"
                            >
                              {claimingQuestId === q.id ? 'CLAIMING...' : 'CLAIM REWARD'}
                            </button>
                          ) : isClaimed ? (
                            <div className="text-center py-2 text-xs font-semibold text-[#A3FF12] flex items-center justify-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Reward Claimed</span>
                            </div>
                          ) : (
                            <div className="text-center py-2 text-xs text-[#687586] font-medium">
                              In Progress
                            </div>
                          )}
                        </div>
                      </div>
                    </RpgStaggerItem>
                  );
                })}
              </RpgStaggerGrid>

              {/* Completed Daily Quests & Reward History (Collapsible) */}
              {(dynamicQuestHistory.length > 0 || transactions.length > 0) && (
                <div className="bg-[#0B1018] border border-[#1C2935] rounded-2xl p-4 shadow-[0_14px_34px_-14px_rgba(5,6,9,0.85)]">
                  <button
                    type="button"
                    onClick={() => setShowHistory(v => !v)}
                    aria-expanded={showHistory}
                    className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <span className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
                      <History className="w-4 h-4 text-[#00E5FF]" />
                      <span>Quest &amp; Reward History</span>
                      <span className="text-xs font-mono text-[#687586] tabular-nums">
                        ({dynamicQuestHistory.length + transactions.length})
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-[#00E5FF]">
                      {showHistory ? 'Hide' : 'Show'}
                    </span>
                  </button>

                  {showHistory && (
                    <div className="mt-4 pt-4 border-t border-[#1C2935] space-y-5">
                      {dynamicQuestHistory.length > 0 && (
                        <div>
                          <h3 className="font-['Space_Grotesk'] font-bold text-xs uppercase tracking-wider text-[#A3FF12] flex items-center gap-2 mb-2.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#A3FF12]" />
                            <span>Completed Daily Quests</span>
                          </h3>
                          <div className="divide-y divide-[#1C2935] max-h-44 overflow-y-auto">
                            {dynamicQuestHistory.slice(0, 12).map(h => (
                              <div
                                key={h.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 text-xs"
                              >
                                <div>
                                  <span className="font-semibold text-[#F5F7FA]">{h.title}</span>
                                  <span className="text-[11px] text-[#687586] ml-2 font-mono">{h.periodKey}</span>
                                  {h.evidenceNote && (
                                    <p className="text-[11px] text-[#A3AFBF] mt-0.5 italic">
                                      &ldquo;{h.evidenceNote}&rdquo;
                                    </p>
                                  )}
                                </div>
                                <span className="font-mono font-bold text-[#A3FF12] whitespace-nowrap shrink-0 tabular-nums">
                                  +{h.playerXpReward} XP · +{h.goldReward}g
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {transactions.length > 0 && (
                        <div>
                          <h3 className="font-['Space_Grotesk'] font-bold text-xs uppercase tracking-wider text-[#00E5FF] flex items-center gap-2 mb-2.5">
                            <History className="w-3.5 h-3.5 text-[#00E5FF]" />
                            <span>Recent XP &amp; Gold Log</span>
                          </h3>
                          <div className="divide-y divide-[#1C2935] max-h-56 overflow-y-auto">
                            {transactions.map(tx => (
                              <div
                                key={tx.id}
                                className="flex items-center justify-between py-2 text-xs"
                              >
                                <div>
                                  <span className="font-semibold text-[#F5F7FA]">{tx.source}</span>
                                  <span className="text-[10px] text-[#687586] ml-2 font-mono">{tx.timestamp}</span>
                                </div>
                                <span
                                  className={`font-mono font-bold tabular-nums ${
                                    tx.type === 'GOLD' ? 'text-[#FFB547]' : 'text-[#00E5FF]'
                                  }`}
                                >
                                  {tx.amount > 0 ? `+${tx.amount}` : tx.amount}{' '}
                                  {tx.type === 'GOLD' ? 'Gold' : 'XP'}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {showAchievementsSection && <AchievementsView embedded />}
        </div>
      </RpgSubTabTransition>
    </div>
  );
};
