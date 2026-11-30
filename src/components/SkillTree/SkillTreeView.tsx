import React, { useMemo, useRef, useState } from 'react';
import { useGame } from '../../context/GameContext';
import {
  CONSTELLATION_BRANCHES,
  CONSTELLATION_NODES,
  CONSTELLATION_NODE_MAP,
  buildConstellationProgressSummary,
  evaluateConstellationNode,
} from '../../data/constellationSkillTree';
import {
  DAILY_ATTRIBUTE_XP_CAPS,
  MAX_SKILL_ATTRIBUTE_LEVEL,
  SKILL_LEVEL_XP_THRESHOLDS,
  SKILL_TREE_ATTRIBUTES,
  evaluateSkillNodeStatus,
  getSkillAttributeById,
} from '../../data/skillTreeData';
import type {
  ConstellationBranchId,
  ConstellationNodeDefinition,
  SkillAttributeId,
} from '../../types/game';
import { sound } from '../../utils/audio';
import { GoldenWorldTreeEmblem } from '../Brand/GoldenWorldTreeEmblem';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import {
  AnimatedCounter,
  AnimatedProgressBar,
  RpgModalWrapper,
} from '../Motion/RpgMotionPrimitives';
import { SkillConstellationMap } from './SkillConstellationMap';
import { SkillDetailPanel } from './SkillDetailPanel';
import { BRANCH_EMBLEM_IMAGE_PATHS } from './ConstellationGlyphs';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crown,
  Dumbbell,
  Flame,
  HeartPulse,
  Lock,
  RefreshCw,
  Shield,
  Sparkles,
  Stars,
  Target,
  X,
} from 'lucide-react';

const ATTRIBUTE_ICONS: Record<SkillAttributeId, React.ComponentType<{ className?: string }>> = {
  strength: Dumbbell,
  endurance: WindIcon,
  discipline: Target,
  focus: BookOpen,
  resilience: Flame,
  vitality: HeartPulse,
};

function WindIcon({ className }: { className?: string }) {
  return <Activity className={className} />;
}

export const SkillTreeView: React.FC = () => {
  const {
    skillTreeState,
    skillTreeLoading,
    lastSkillAwardBanner,
    dismissSkillAwardBanner,
    upgradeConstellationNode,
    unlockSkillNode,
    claimSkillMilestone,
    logVerifiedStudySession,
    reconcileSkillTree,
    setActiveTab,
  } = useGame();

  // Primary view toggle: Living Constellation Map vs Real-Life Attribute Ledger & Analytics
  const [viewMode, setViewMode] = useState<'constellation' | 'ledger'>('constellation');

  // Constellation selection & feedback state
  const [selectedConstellationNodeId, setSelectedConstellationNodeId] = useState<string | null>(
    'con-str-1'
  );
  const [justActivatedNodeId, setJustActivatedNodeId] = useState<string | null>(null);
  const [constellationFeedback, setConstellationFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [constellationBanner, setConstellationBanner] = useState<{
    title: string;
    detail: string;
  } | null>(null);
  const [showSourcesDrawer, setShowSourcesDrawer] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => sound.getMuted());
  const focusTargetRef = useRef<((nodeId: string) => void) | null>(null);

  // Attribute Ledger & Analytics state
  const [selectedAttributeId, setSelectedAttributeId] = useState<SkillAttributeId>('strength');
  const [selectedLegacyNodeId, setSelectedLegacyNodeId] = useState<string>('str-1a');
  const [chartWindow, setChartWindow] = useState<'7d' | '30d'>('7d');
  const [reconciling, setReconciling] = useState(false);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);
  const [legacyFeedback, setLegacyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isMutating, setIsMutating] = useState<boolean>(false);

  // Verified Study Session Form State
  const [showStudyModal, setShowStudyModal] = useState<boolean>(false);
  const [studyTopic, setStudyTopic] = useState<string>('');
  const [studyMinutes, setStudyMinutes] = useState<number>(30);
  const [studyReflection, setStudyReflection] = useState<string>('');
  const [studyStatusMsg, setStudyStatusMsg] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isSubmittingStudy, setIsSubmittingStudy] = useState<boolean>(false);

  // Authoritative constellation summary (hydrated from backend or deterministically computed fallback)
  const constellation = useMemo(() => {
    if (skillTreeState.constellation) {
      return skillTreeState.constellation;
    }
    return buildConstellationProgressSummary({
      attributes: skillTreeState.attributes,
      claimedMilestoneIds: skillTreeState.claimedMilestoneIds,
      nodeLevels: {},
      spentSkillPoints: 0,
      recentTransactions: [],
    });
  }, [skillTreeState]);

  const selectedConstellationNode = useMemo(() => {
    if (!selectedConstellationNodeId) return null;
    return CONSTELLATION_NODE_MAP[selectedConstellationNodeId] || null;
  }, [selectedConstellationNodeId]);

  const totalConstellationAvailable = useMemo(() => {
    return CONSTELLATION_NODES.filter(n => {
      const ev = evaluateConstellationNode(
        n,
        constellation.nodeLevels,
        skillTreeState.attributes,
        constellation.availableSkillPoints
      );
      return ev.visualState === 'available';
    }).length;
  }, [constellation.nodeLevels, constellation.availableSkillPoints, skillTreeState.attributes]);

  const handleToggleSound = () => {
    const next = !soundMuted;
    sound.setMuted(next);
    setSoundMuted(next);
  };

  const handleSelectConstellationNode = (nodeId: string) => {
    setSelectedConstellationNodeId(nodeId);
    setConstellationFeedback(null);
    sound.playConstellationSelect();
  };

  const handleInspectPrerequisite = (prereqId: string) => {
    setSelectedConstellationNodeId(prereqId);
    setConstellationFeedback(null);
    sound.playConstellationInspect();
    focusTargetRef.current?.(prereqId);
  };

  const handleFocusBranchFrontier = (branchId: ConstellationBranchId) => {
    const branchNodes = CONSTELLATION_NODES.filter(n => n.branchId === branchId).sort(
      (a, b) => a.tier - b.tier
    );
    const available = branchNodes.find(
      n =>
        evaluateConstellationNode(
          n,
          constellation.nodeLevels,
          skillTreeState.attributes,
          constellation.availableSkillPoints
        ).visualState === 'available'
    );
    const highestUnlocked = [...branchNodes]
      .reverse()
      .find(n => (constellation.nodeLevels[n.id] || 0) >= 1);
    const target = available || highestUnlocked || branchNodes[0];
    if (target) {
      setSelectedConstellationNodeId(target.id);
      setConstellationFeedback(null);
      sound.playConstellationInspect();
      focusTargetRef.current?.(target.id);
    }
  };

  const handleUpgradeConstellation = async (node: ConstellationNodeDefinition) => {
    if (isMutating) return;
    setIsMutating(true);
    setConstellationFeedback(null);
    try {
      const res = await upgradeConstellationNode(node.id);
      if (res.success) {
        setJustActivatedNodeId(node.id);
        window.setTimeout(() => {
          setJustActivatedNodeId(prev => (prev === node.id ? null : prev));
        }, 1800);

        if (res.milestoneCompleted) {
          sound.playConstellationMilestone();
          setConstellationBanner({
            title: `Keystone Completed · ${node.name}`,
            detail: `Mastery Title "${node.masteryTitle}" engraved onto your Champion Profile.`,
          });
        } else if (res.branchActivated) {
          sound.playConstellationBranchComplete();
          setConstellationBanner({
            title: `Constellation Awakened · ${node.name}`,
            detail: `${node.branchId.toUpperCase()} starlight now flows across the map.`,
          });
        } else {
          sound.playConstellationUnlock();
        }

        setConstellationFeedback({
          type: 'success',
          message:
            res.action === 'upgrade'
              ? `${node.name} ascended to Rank ${res.newLevel}/${node.maxLevel}.`
              : `${node.name} unlocked! Active title: ${node.masteryTitle}.`,
        });
      } else {
        setConstellationFeedback({
          type: 'error',
          message: res.error || 'Requirements not yet met for this star.',
        });
      }
    } finally {
      setIsMutating(false);
    }
  };

  // Legacy Attribute Ledger calculations
  const activeAttrDef = useMemo(
    () => getSkillAttributeById(selectedAttributeId),
    [selectedAttributeId]
  );
  const activeAttrProgress = skillTreeState.attributes[selectedAttributeId];

  const handleSelectAttribute = (attrId: SkillAttributeId) => {
    const def = getSkillAttributeById(attrId);
    setSelectedAttributeId(attrId);
    setSelectedLegacyNodeId(def.nodes[0]?.id || 'str-1a');
    setLegacyFeedback(null);
  };

  const selectedLegacyNode = useMemo(() => {
    return (
      activeAttrDef.nodes.find(n => n.id === selectedLegacyNodeId) ||
      activeAttrDef.nodes[0]
    );
  }, [activeAttrDef, selectedLegacyNodeId]);

  const selectedLegacyEval = useMemo(
    () =>
      evaluateSkillNodeStatus(
        selectedLegacyNode,
        activeAttrProgress,
        skillTreeState.unlockedNodeIds
      ),
    [selectedLegacyNode, activeAttrProgress, skillTreeState.unlockedNodeIds]
  );

  const handleUnlockLegacyNode = async (nodeId: string, name: string, masteryTitle: string) => {
    if (isMutating) return;
    setIsMutating(true);
    setLegacyFeedback(null);
    try {
      const res = await unlockSkillNode(nodeId);
      if (res.success) {
        sound.playConstellationUnlock();
        setLegacyFeedback({
          type: 'success',
          message: `Unlocked "${name}" — Mastery Title earned: ${masteryTitle}.`,
        });
      } else {
        setLegacyFeedback({
          type: 'error',
          message: res.error || 'Requirements not yet met to unlock this skill.',
        });
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleClaimMilestone = async (milestoneId: string, title: string) => {
    if (isMutating) return;
    setIsMutating(true);
    setLegacyFeedback(null);
    try {
      const res = await claimSkillMilestone(milestoneId);
      if (res.success) {
        sound.playConstellationMilestone();
        setLegacyFeedback({
          type: 'success',
          message: `Claimed Milestone Seal: "${title}" (+1 Skill Point earned).`,
        });
      } else {
        setLegacyFeedback({
          type: 'error',
          message: res.error || 'Milestone requirements not yet met.',
        });
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleSubmitStudySession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingStudy) return;
    setIsSubmittingStudy(true);
    setStudyStatusMsg(null);
    try {
      const res = await logVerifiedStudySession({
        topic: studyTopic,
        durationMinutes: studyMinutes,
        reflection: studyReflection,
      });
      if (res.success) {
        sound.playConstellationUnlock();
        setStudyStatusMsg({
          type: 'success',
          message: res.safetyCapped
            ? `Study session recorded (+${res.xpAwarded} Focus XP — daily healthy cap reached).`
            : `Study session verified (+${res.xpAwarded} Focus XP awarded).`,
        });
        setStudyTopic('');
        setStudyReflection('');
        setSelectedAttributeId('focus');
      } else {
        setStudyStatusMsg({
          type: 'error',
          message: res.error || 'Could not verify study session.',
        });
      }
    } finally {
      setIsSubmittingStudy(false);
    }
  };

  const handleSyncHistory = async () => {
    if (reconciling) return;
    setReconciling(true);
    setReconcileNotice(null);
    try {
      const res = await reconcileSkillTree();
      if (res.ok) {
        setReconcileNotice(
          res.reconciledCount && res.reconciledCount > 0
            ? `Synced ${res.reconciledCount} newly reconciled activities into your Skill Constellation.`
            : 'All verified workouts, meals, habits, and reflections are 100% synced.'
        );
      } else {
        setReconcileNotice('Could not complete skill tree synchronization right now.');
      }
    } finally {
      setReconciling(false);
    }
  };

  const computedTotalXp = useMemo(
    () =>
      SKILL_TREE_ATTRIBUTES.reduce(
        (sum, attr) => sum + (skillTreeState.attributes[attr.id]?.xp || 0),
        0
      ),
    [skillTreeState.attributes]
  );
  const computedTotalActivities = useMemo(
    () =>
      SKILL_TREE_ATTRIBUTES.reduce(
        (sum, attr) => sum + (skillTreeState.attributes[attr.id]?.totalActivities || 0),
        0
      ),
    [skillTreeState.attributes]
  );

  const totalXpDisplay = skillTreeState.analytics?.totalSkillXp ?? computedTotalXp;
  const totalActivitiesDisplay =
    skillTreeState.analytics?.totalActivities ?? computedTotalActivities;

  const dailySeries = useMemo(() => {
    const raw =
      chartWindow === '7d'
        ? skillTreeState.analytics?.dailySeries7d
        : skillTreeState.analytics?.dailySeries30d;
    return raw && raw.length > 0 ? raw : [];
  }, [chartWindow, skillTreeState.analytics]);

  const attrUnlockedCount = activeAttrDef.nodes.filter(n =>
    skillTreeState.unlockedNodeIds.includes(n.id)
  ).length;
  const dailyCap = DAILY_ATTRIBUTE_XP_CAPS[selectedAttributeId];
  const nextLevelThreshold =
    activeAttrProgress.level >= MAX_SKILL_ATTRIBUTE_LEVEL
      ? SKILL_LEVEL_XP_THRESHOLDS[MAX_SKILL_ATTRIBUTE_LEVEL - 1]
      : SKILL_LEVEL_XP_THRESHOLDS[activeAttrProgress.level];

  return (
    <div className="space-y-5 pb-12">
      {/* AAA Royal Purple & Antique Gold Constellation Command Banner */}
      <FeatureBanner themeId="skill-tree">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0D0A1A] border border-[#D6A84B]/55 flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(139,92,246,0.3)]">
              <GoldenWorldTreeEmblem className="w-11 h-11" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#BDB7DC]">
                <span className="font-['Cinzel'] font-bold uppercase tracking-widest text-[#D6A84B]">
                  The Living Constellation
                </span>
                <span className="text-[#5C5482]" aria-hidden="true">·</span>
                <span className="tabular-nums font-mono text-[#F8F7FC]">
                  {constellation.unlockedNodeCount} / {constellation.totalNodeCount} Stars
                </span>
                <span className="text-[#5C5482]" aria-hidden="true">·</span>
                <span className="tabular-nums font-mono">
                  {constellation.totalRanksEarned} / {constellation.totalPossibleRanks} Ranks
                </span>
                <span className="text-[#5C5482]" aria-hidden="true">·</span>
                <span className="tabular-nums text-[#34D399] font-semibold">
                  {totalConstellationAvailable} Ready
                </span>
                <span className="text-[#5C5482]" aria-hidden="true">·</span>
                <span className="tabular-nums font-mono">
                  <AnimatedCounter value={totalXpDisplay} /> Attribute XP
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-black font-['Cinzel'] tracking-wide text-[#F8F7FC] mt-1">
                CELESTIAL SKILL CONSTELLATION
              </h1>
              <p className="text-xs sm:text-sm text-[#B7B1D6] max-w-2xl mt-1 leading-relaxed">
                Explore four living star constellations across Strength, Agility, Vitality, and Discipline. Earn Skill Points strictly through verified workouts, habits, milestones, and focus study.
              </p>
            </div>
          </div>

          {/* Right: Skill Points Wallet + Primary View & Activity Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowSourcesDrawer(v => !v)}
              aria-expanded={showSourcesDrawer}
              className="px-4 py-2.5 rounded-xl bg-[#0D0A1A]/95 border border-[#D6A84B]/55 hover:border-[#FBBF24] transition-colors flex items-center justify-between gap-3 cursor-pointer text-left shadow-[0_0_24px_rgba(214,168,75,0.18)]"
            >
              <div>
                <div className="text-[10px] font-['Cinzel'] uppercase tracking-widest text-[#D6A84B] font-bold">
                  Skill Points
                </div>
                <div className="font-mono text-lg font-black text-[#F8F7FC] tabular-nums leading-tight">
                  {constellation.availableSkillPoints}{' '}
                  <span className="text-xs font-normal text-[#A6A0C4]">
                    SP · {constellation.earnedSkillPoints} Earned
                  </span>
                </div>
              </div>
              {showSourcesDrawer ? (
                <ChevronUp className="w-4 h-4 text-[#D6A84B] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#D6A84B] shrink-0" />
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Skill Tree View Mode"
                className="flex items-center p-1 rounded-xl bg-[#0D0A1A] border border-[#2C2545]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'constellation'}
                  onClick={() => setViewMode('constellation')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    viewMode === 'constellation'
                      ? 'bg-[#6D28D9] text-white'
                      : 'text-[#BDB7DC] hover:text-white'
                  }`}
                >
                  <Stars className="w-3.5 h-3.5" />
                  Constellation
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'ledger'}
                  onClick={() => setViewMode('ledger')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    viewMode === 'ledger'
                      ? 'bg-[#6D28D9] text-white'
                      : 'text-[#BDB7DC] hover:text-white'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Analytics
                </button>
              </div>

              <button
                type="button"
                disabled={reconciling || skillTreeLoading}
                onClick={() => void handleSyncHistory()}
                className="lq-btn lq-btn-secondary px-3 py-2 text-xs whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#34D399] ${reconciling ? 'animate-spin' : ''}`}
                />
                {reconciling ? 'Syncing...' : 'Sync History'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStudyStatusMsg(null);
                  setShowStudyModal(true);
                }}
                className="lq-btn lq-btn-secondary px-3 py-2 text-xs whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#38BDF8]" />
                Log Study
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('vision-training')}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#8B5CF6] to-[#D6A84B] text-white text-xs font-['Cinzel'] font-bold tracking-wider uppercase inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition-all whitespace-nowrap shrink-0"
              >
                <Compass className="w-3.5 h-3.5" />
                Verify Training
              </button>
            </div>
          </div>
        </div>

        {/* Expandable Skill Point Sources & Recent Ledger */}
        {showSourcesDrawer && (
          <div className="mt-4 pt-4 border-t border-[#2D2448] grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 space-y-2">
              <div className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-wider text-[#D6A84B]">
                Skill Point Sources (Server-Verified)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                <div className="p-2.5 rounded-xl bg-[#0D0A1A] border border-[#2C2545]">
                  <div className="text-[10px] text-[#9D96BD] uppercase">Awakening</div>
                  <div className="text-sm font-bold text-[#F8F7FC] mt-0.5">
                    +{constellation.pointSourcesBreakdown.baseAwakening} SP
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#0D0A1A] border border-[#2C2545]">
                  <div className="text-[10px] text-[#9D96BD] uppercase">Attr Levels</div>
                  <div className="text-sm font-bold text-[#38BDF8] mt-0.5">
                    +{constellation.pointSourcesBreakdown.attributeLevels} SP
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#0D0A1A] border border-[#2C2545]">
                  <div className="text-[10px] text-[#9D96BD] uppercase">Verified Reps</div>
                  <div className="text-sm font-bold text-[#34D399] mt-0.5">
                    +{constellation.pointSourcesBreakdown.activityMastery} SP
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#0D0A1A] border border-[#2C2545]">
                  <div className="text-[10px] text-[#9D96BD] uppercase">Milestones</div>
                  <div className="text-sm font-bold text-[#D6A84B] mt-0.5">
                    +{constellation.pointSourcesBreakdown.milestones} SP
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-['Cinzel'] font-bold uppercase tracking-wider text-[#D6A84B]">
                <span>Recent Skill Point Ledger</span>
                <span className="font-mono text-[#A6A0C4] tabular-nums">
                  {constellation.spentSkillPoints} SP Invested
                </span>
              </div>
              {constellation.recentTransactions.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#0D0A1A] border border-[#2C2545] text-xs text-[#9D96BD]">
                  No skill points spent yet. Select any golden glowing star on the constellation map to awaken it.
                </div>
              ) : (
                <div className="max-h-28 overflow-y-auto divide-y divide-[#241E3B] rounded-xl bg-[#0D0A1A] border border-[#2C2545] px-3">
                  {constellation.recentTransactions.slice(0, 6).map(tx => (
                    <div
                      key={tx.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-[#E6E2F6] truncate">{tx.description}</span>
                      <span className="font-mono tabular-nums text-[#D6A84B] shrink-0">
                        {tx.delta > 0 ? `+${tx.delta}` : tx.delta} SP · Bal {tx.balanceAfter}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {reconcileNotice && (
          <div className="mt-4 pt-3 border-t border-[#2D2448] text-xs text-[#34D399] flex items-center justify-between gap-2">
            <span>{reconcileNotice}</span>
            <button
              type="button"
              onClick={() => setReconcileNotice(null)}
              className="text-[#34D399]/75 hover:text-white cursor-pointer"
              aria-label="Dismiss sync notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </FeatureBanner>

      {/* Live Verified XP Award Toast / Celebration Banner */}
      {lastSkillAwardBanner && !lastSkillAwardBanner.duplicate && (
        <div className="rounded-xl bg-[#131024] border border-[#8B5CF6]/55 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Sparkles className="w-4 h-4 text-[#D6A84B] shrink-0" />
            <p className="text-xs sm:text-sm text-[#F8F7FC]">
              <strong className="font-['Cinzel'] text-[#D6A84B] uppercase tracking-wider">
                +{lastSkillAwardBanner.xpAwarded} {lastSkillAwardBanner.attributeId} XP
              </strong>
              {lastSkillAwardBanner.leveledUp && (
                <span className="ml-2 text-[#34D399] font-semibold">
                  · Level Up! Now Level {lastSkillAwardBanner.newLevel} (+1 Skill Point)
                </span>
              )}
              {lastSkillAwardBanner.safetyCapped && (
                <span className="ml-2 text-[#A6A0C4] text-xs">
                  · Healthy daily safety cap applied
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={dismissSkillAwardBanner}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg text-[#A6A0C4] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {constellationBanner && (
        <div className="rounded-xl bg-gradient-to-r from-[#1A132F] via-[#131024] to-[#1A1510] border border-[#D6A84B]/65 px-4 py-3 flex items-center justify-between gap-3 shadow-[0_8px_32px_rgba(214,168,75,0.2)]">
          <div className="flex items-center gap-3 min-w-0">
            <Crown className="w-5 h-5 text-[#D6A84B] shrink-0" />
            <div className="min-w-0">
              <div className="font-['Cinzel'] font-bold text-xs sm:text-sm text-[#FDE68A] truncate">
                {constellationBanner.title}
              </div>
              <div className="text-xs text-[#D5CFF0] truncate">
                {constellationBanner.detail}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConstellationBanner(null)}
            aria-label="Dismiss celebration"
            className="p-1 rounded-lg text-[#A6A0C4] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {viewMode === 'constellation' ? (
        <div className="space-y-4">
          {/* 4 Branch Mastery Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {CONSTELLATION_BRANCHES.map(branch => {
              const bp = constellation.branchProgress[branch.id];
              const isSelectedBranch = selectedConstellationNode?.branchId === branch.id;
              return (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => handleFocusBranchFrontier(branch.id)}
                  className={`relative overflow-hidden text-left p-3.5 rounded-2xl border transition-all cursor-pointer group ${
                    isSelectedBranch
                      ? 'bg-[#151226] border-[#D6A84B]/70 shadow-[0_0_24px_rgba(139,92,246,0.25)]'
                      : 'bg-[#0F0D1B] border-[#251F3E] hover:border-[#8B5CF6]/60'
                  }`}
                >
                  <img
                    src={BRANCH_EMBLEM_IMAGE_PATHS[branch.id]}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute -right-3 -bottom-3 w-20 h-20 object-cover rounded-full opacity-20 group-hover:opacity-35 transition-opacity"
                  />
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-['Cinzel'] font-bold uppercase tracking-widest"
                      style={{ color: branch.primaryHex }}
                    >
                      {branch.name}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#F8F7FC] tabular-nums">
                      {bp.unlockedCount}/{bp.totalCount}
                    </span>
                  </div>
                  <div className="relative z-10 font-['Cinzel'] font-bold text-sm text-[#F8F7FC] mt-0.5 truncate">
                    {branch.regionTitle}
                  </div>
                  <div className="relative z-10 w-full h-1.5 rounded-full bg-[#19152D] overflow-hidden mt-2.5">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${bp.completionPercent}%`,
                        backgroundColor: branch.primaryHex,
                      }}
                    />
                  </div>
                  <div className="relative z-10 flex items-center justify-between text-[10px] font-mono text-[#A6A0C4] mt-1.5 tabular-nums">
                    <span>
                      {bp.earnedRanks}/{bp.maxRanks} Ranks
                    </span>
                    <span style={{ color: bp.milestoneUnlocked ? '#D6A84B' : '#A6A0C4' }}>
                      {bp.milestoneUnlocked ? 'Keystone Complete' : `${bp.completionPercent}%`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Constellation Map + Responsive Skill Inspection Drawer */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <div
              className={`${
                selectedConstellationNode ? 'xl:col-span-8' : 'xl:col-span-12'
              } h-[520px] sm:h-[600px] xl:h-[680px]`}
            >
              <SkillConstellationMap
                constellation={constellation}
                attributes={skillTreeState.attributes}
                selectedNodeId={selectedConstellationNodeId}
                justActivatedNodeId={justActivatedNodeId}
                soundMuted={soundMuted}
                onToggleSound={handleToggleSound}
                onSelectNode={handleSelectConstellationNode}
                focusTargetRef={focusTargetRef}
              />
            </div>

            {/* Desktop Docked Inspection Panel */}
            {selectedConstellationNode && (
              <div className="hidden xl:block xl:col-span-4 h-[680px]">
                <SkillDetailPanel
                  node={selectedConstellationNode}
                  constellation={constellation}
                  attributes={skillTreeState.attributes}
                  isMutating={isMutating || skillTreeLoading}
                  feedback={constellationFeedback}
                  onUpgradeOrUnlock={node => void handleUpgradeConstellation(node)}
                  onSelectPrerequisite={handleInspectPrerequisite}
                  onClose={() => {
                    setSelectedConstellationNodeId(null);
                    setConstellationFeedback(null);
                  }}
                />
              </div>
            )}
          </div>

          {/* Mobile / Tablet Slide-Up Inspection Drawer */}
          {selectedConstellationNode && (
            <div className="xl:hidden">
              <div className="max-h-[76vh]">
                <SkillDetailPanel
                  node={selectedConstellationNode}
                  constellation={constellation}
                  attributes={skillTreeState.attributes}
                  isMutating={isMutating || skillTreeLoading}
                  feedback={constellationFeedback}
                  onUpgradeOrUnlock={node => void handleUpgradeConstellation(node)}
                  onSelectPrerequisite={handleInspectPrerequisite}
                  onClose={() => {
                    setSelectedConstellationNodeId(null);
                    setConstellationFeedback(null);
                  }}
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Preserved Real-Life Attribute Ledger, Charts, Radar, and Attribute Milestones */
        <div className="space-y-6">
          {/* Synchronized Skill Tree Analytics (Daily Activity + 6-Attribute Balance) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl bg-[#100D1D] border border-[#282144] shadow-[0_14px_34px_-14px_rgba(3,10,24,0.85)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-['Cinzel'] font-bold text-sm uppercase tracking-wider text-[#F8F7FC] flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#34D399]" />
                    Verified Attribute XP History
                  </h2>
                  <p className="text-[11px] text-[#A6A0C4] mt-0.5 tabular-nums">
                    1:1 Ledger Output · {totalXpDisplay.toLocaleString()} Total XP across{' '}
                    {totalActivitiesDisplay} verified activities
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#090812] rounded-lg border border-[#282144]">
                  {(['7d', '30d'] as const).map(win => (
                    <button
                      key={win}
                      type="button"
                      onClick={() => setChartWindow(win)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold uppercase transition-colors cursor-pointer ${
                        chartWindow === win
                          ? 'bg-[#6D28D9] text-white'
                          : 'text-[#A6A0C4] hover:text-white'
                      }`}
                    >
                      {win}
                    </button>
                  ))}
                </div>
              </div>

              {dailySeries.length === 0 ? (
                <div className="h-36 flex items-center justify-center text-xs text-[#A6A0C4]">
                  Complete workouts, habits, hydration, or verified study to plot daily progression.
                </div>
              ) : (
                (() => {
                  const maxDayXp = Math.max(10, ...dailySeries.map(d => d.totalXp));
                  return (
                    <div className="space-y-2">
                      <div className="h-36 flex items-end gap-1 pt-2">
                        {dailySeries.map(pt => {
                          const heightPct = Math.max(
                            4,
                            Math.round((pt.totalXp / maxDayXp) * 100)
                          );
                          return (
                            <div
                              key={pt.date}
                              className="flex-1 flex flex-col items-center justify-end h-full group relative"
                              title={`${pt.date}: ${pt.totalXp} XP (${pt.activitiesCount} activities)`}
                            >
                              <div
                                className={`w-full rounded-t transition-all ${
                                  pt.totalXp > 0
                                    ? 'bg-gradient-to-t from-[#6D28D9] via-[#8B5CF6] to-[#D6A84B] group-hover:brightness-110'
                                    : 'bg-[#19152D]'
                                }`}
                                style={{ height: `${pt.totalXp > 0 ? heightPct : 3}%` }}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#A6A0C4] tabular-nums">
                        <span>{dailySeries[0]?.date.slice(5)}</span>
                        <span>
                          Period Total:{' '}
                          {dailySeries.reduce((s, d) => s + d.totalXp, 0).toLocaleString()} XP ·{' '}
                          {dailySeries.reduce((s, d) => s + d.activitiesCount, 0)} Activities
                        </span>
                        <span>{dailySeries[dailySeries.length - 1]?.date.slice(5)}</span>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>

            {/* 6-Attribute SVG Balance Radar */}
            <div className="lg:col-span-5 rounded-2xl bg-[#100D1D] border border-[#282144] shadow-[0_14px_34px_-14px_rgba(3,10,24,0.85)] p-5 flex flex-col justify-between gap-3">
              <div>
                <h2 className="font-['Cinzel'] font-bold text-sm uppercase tracking-wider text-[#F8F7FC]">
                  Virtue Balance Radar
                </h2>
                <p className="text-[11px] text-[#A6A0C4] mt-0.5">
                  Proportional attribute levels (1–10 scale) synchronized directly from verified state.
                </p>
              </div>

              <div className="flex items-center gap-4">
                {(() => {
                  const cx = 85;
                  const cy = 85;
                  const radius = 60;
                  const attrs = SKILL_TREE_ATTRIBUTES;
                  const pointsForLevel = (valRatio: number, idx: number) => {
                    const angle = (Math.PI * 2 * idx) / attrs.length - Math.PI / 2;
                    return {
                      x: cx + Math.cos(angle) * radius * valRatio,
                      y: cy + Math.sin(angle) * radius * valRatio,
                    };
                  };
                  const polygonPoints = attrs
                    .map((attr, idx) => {
                      const prog = skillTreeState.attributes[attr.id];
                      const ratio = Math.max(
                        0.15,
                        Math.min(1, prog.level / MAX_SKILL_ATTRIBUTE_LEVEL)
                      );
                      const pt = pointsForLevel(ratio, idx);
                      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                    })
                    .join(' ');

                  return (
                    <svg
                      viewBox="0 0 170 170"
                      className="w-36 h-36 shrink-0"
                      aria-label="Six attributes radar chart"
                    >
                      {[0.33, 0.66, 1].map(ring => (
                        <polygon
                          key={ring}
                          points={attrs
                            .map((_, idx) => {
                              const pt = pointsForLevel(ring, idx);
                              return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                            })
                            .join(' ')}
                          fill="none"
                          stroke="rgba(139, 92, 246, 0.35)"
                          strokeWidth="1"
                        />
                      ))}
                      {attrs.map((_, idx) => {
                        const pt = pointsForLevel(1, idx);
                        return (
                          <line
                            key={idx}
                            x1={cx}
                            y1={cy}
                            x2={pt.x}
                            y2={pt.y}
                            stroke="rgba(166, 160, 196, 0.22)"
                            strokeWidth="1"
                          />
                        );
                      })}
                      <polygon
                        points={polygonPoints}
                        fill="rgba(139, 92, 246, 0.32)"
                        stroke="#D6A84B"
                        strokeWidth="1.8"
                      />
                    </svg>
                  );
                })()}

                <div className="flex-1 space-y-1.5 text-xs">
                  {SKILL_TREE_ATTRIBUTES.map(attr => {
                    const prog = skillTreeState.attributes[attr.id];
                    const share =
                      skillTreeState.analytics?.attributeDistribution?.[attr.id]?.percent ??
                      (computedTotalXp > 0 ? Math.round((prog.xp / computedTotalXp) * 100) : 0);
                    return (
                      <div
                        key={attr.id}
                        className="flex items-center justify-between gap-2 tabular-nums"
                      >
                        <span className="font-semibold truncate" style={{ color: attr.accentHex }}>
                          {attr.name}
                        </span>
                        <span className="font-mono text-[#F8F7FC]">
                          Lv.{prog.level} · {prog.xp} XP ({share}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 6 Core Attributes Selector Grid */}
          <div
            role="tablist"
            aria-label="Six Core Attributes"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
          >
            {SKILL_TREE_ATTRIBUTES.map(attr => {
              const Icon = ATTRIBUTE_ICONS[attr.id];
              const prog = skillTreeState.attributes[attr.id];
              const isSelected = attr.id === selectedAttributeId;
              const unlockedInAttr = attr.nodes.filter(n =>
                skillTreeState.unlockedNodeIds.includes(n.id)
              ).length;

              return (
                <button
                  key={attr.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectAttribute(attr.id)}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#19142F] border-[#D6A84B]/70 shadow-[0_0_20px_rgba(139,92,246,0.25)]'
                      : 'bg-[#100D1D] border-[#282144] hover:border-[#8B5CF6]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#090812] border border-[#282144]"
                      style={{ color: attr.accentHex }}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="font-mono text-xs font-bold text-[#F8F7FC] tabular-nums">
                      Lv.{prog.level}/10
                    </span>
                  </div>

                  <div className="font-['Cinzel'] font-bold text-xs sm:text-sm text-[#F8F7FC] truncate">
                    {attr.name}
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-[#090812] overflow-hidden mt-2 mb-1.5">
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${prog.progressPercent}%`,
                        backgroundColor: attr.accentHex,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-[#A6A0C4] tabular-nums">
                    <span>{unlockedInAttr}/9 Seals</span>
                    <span>{prog.xp} XP</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Attribute Progress + Milestones + Recent Ledger */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-8 space-y-5">
              {/* Active Attribute Header */}
              <div className="rounded-2xl bg-[#100D1D] border border-[#282144] p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#A6A0C4]">
                      <span
                        className="font-['Cinzel'] font-bold uppercase tracking-wider"
                        style={{ color: activeAttrDef.accentHex }}
                      >
                        {activeAttrDef.name} Mastery
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {activeAttrProgress.totalActivities} Verified Activities
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-['Cinzel'] font-bold text-[#F8F7FC] mt-0.5">
                      {activeAttrDef.subtitle}
                    </h2>
                    <p className="text-xs text-[#A6A0C4] mt-1 max-w-2xl">
                      {activeAttrDef.description}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <div className="font-mono text-2xl font-black text-[#F8F7FC] tabular-nums">
                      Level {activeAttrProgress.level}{' '}
                      <span className="text-sm font-normal text-[#7B7499]">/ 10</span>
                    </div>
                    <div className="text-[11px] font-mono text-[#D6A84B] tabular-nums">
                      {activeAttrProgress.level >= MAX_SKILL_ATTRIBUTE_LEVEL
                        ? `${activeAttrProgress.xp} XP · Max Level Reached`
                        : `${activeAttrProgress.xpIntoCurrentLevel} / ${activeAttrProgress.xpForNextLevel} XP to Lv.${
                            activeAttrProgress.level + 1
                          } (${nextLevelThreshold} total)`}
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  <AnimatedProgressBar
                    percentage={activeAttrProgress.progressPercent}
                    className="w-full h-2.5 rounded-full bg-[#090812] border border-[#282144] overflow-hidden"
                    barClassName="bg-[#8B5CF6]"
                    barStyle={{ backgroundColor: activeAttrDef.accentHex }}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px] text-[#A6A0C4] tabular-nums">
                    <span>Verified Sources: {activeAttrDef.verifiedSources.join(' · ')}</span>
                    <span>
                      Daily Healthy Cap: {activeAttrProgress.dailyXpEarned} / {dailyCap} XP
                    </span>
                  </div>
                </div>
              </div>

              {/* Attribute Milestones Track (Awards Bonus Skill Points) */}
              <div className="rounded-2xl bg-[#100D1D] border border-[#282144] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-['Cinzel'] font-bold text-sm uppercase tracking-wider text-[#F8F7FC] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#D6A84B]" />
                    {activeAttrDef.name} Milestones (+1 SP Each)
                  </h3>
                  <span className="text-[11px] text-[#A6A0C4]">
                    Earned strictly through verified attribute mastery
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeAttrDef.milestones.map(ms => {
                    const isClaimed = skillTreeState.claimedMilestoneIds.includes(ms.id);
                    const levelMet = activeAttrProgress.level >= ms.requiredLevel;
                    const nodesMet =
                      !ms.requiredNodesUnlocked || attrUnlockedCount >= ms.requiredNodesUnlocked;
                    const canClaim = !isClaimed && levelMet && nodesMet;

                    return (
                      <div
                        key={ms.id}
                        className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                          isClaimed
                            ? 'bg-[#34D399]/10 border-[#34D399]/45'
                            : canClaim
                            ? 'bg-[#19142F] border-[#D6A84B]/70 shadow-[0_0_16px_rgba(214,168,75,0.2)]'
                            : 'bg-[#090812] border-[#282144]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="text-[#34D399] font-bold">
                              Lv.{ms.requiredLevel}
                              {ms.requiredNodesUnlocked
                                ? ` · ${ms.requiredNodesUnlocked} Seals`
                                : ''}
                            </span>
                            <span className="text-[#D6A84B]">{ms.honorSeal}</span>
                          </div>
                          <h4 className="font-['Cinzel'] font-bold text-sm text-[#F8F7FC] mt-1">
                            {ms.title}
                          </h4>
                          <p className="text-xs text-[#A6A0C4] mt-0.5">{ms.description}</p>
                        </div>

                        <div>
                          {isClaimed ? (
                            <div className="text-[11px] font-semibold text-[#34D399] flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Seal Claimed (+1 SP)
                            </div>
                          ) : canClaim ? (
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => void handleClaimMilestone(ms.id, ms.title)}
                              className="lq-btn lq-btn-gold w-full py-1.5 px-3 font-['Cinzel'] font-bold text-xs tracking-wider uppercase"
                            >
                              Claim Seal (+1 SP)
                            </button>
                          ) : (
                            <div className="text-[11px] text-[#7B7499] flex items-center gap-1.5">
                              <Lock className="w-3 h-3" />
                              Locked · Reach Lv.{ms.requiredLevel}
                              {ms.requiredNodesUnlocked
                                ? ` & ${ms.requiredNodesUnlocked} seals`
                                : ''}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Legacy Attribute Virtues Seals */}
              <div className="rounded-2xl bg-[#100D1D] border border-[#282144] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-['Cinzel'] font-bold text-sm uppercase tracking-wider text-[#F8F7FC]">
                    {activeAttrDef.name} Virtue Seals
                  </h3>
                  <span className="text-xs font-mono text-[#A6A0C4] tabular-nums">
                    {attrUnlockedCount} / {activeAttrDef.nodes.length} Active
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {activeAttrDef.nodes.map(node => {
                    const ev = evaluateSkillNodeStatus(
                      node,
                      activeAttrProgress,
                      skillTreeState.unlockedNodeIds
                    );
                    const isSelected = selectedLegacyNode.id === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => {
                          setSelectedLegacyNodeId(node.id);
                          setLegacyFeedback(null);
                        }}
                        className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                          ev.status === 'unlocked'
                            ? 'bg-[#34D399]/10 border-[#34D399]/45 text-[#F8F7FC]'
                            : ev.status === 'available'
                            ? 'bg-[#19142F] border-[#D6A84B]/65 text-[#F8F7FC]'
                            : 'bg-[#090812] border-[#282144] text-[#A6A0C4]'
                        } ${isSelected ? 'ring-2 ring-[#8B5CF6]' : ''}`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono uppercase">
                          <span>Tier {node.tier}</span>
                          <span>{ev.status}</span>
                        </div>
                        <div className="font-['Cinzel'] font-bold text-xs mt-1 truncate text-[#F8F7FC]">
                          {node.name}
                        </div>
                        <div className="text-[11px] text-[#A6A0C4] truncate mt-0.5">
                          {node.tagline}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Virtue Seal Inspector + Recent Verified Ledger */}
            <div className="xl:col-span-4 space-y-5">
              <div className="rounded-2xl bg-[#100D1D] border border-[#282144] p-5 space-y-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#D6A84B]">
                    {selectedLegacyNode.branchName} · Tier {selectedLegacyNode.tier}
                  </div>
                  <h3 className="font-['Cinzel'] font-bold text-lg text-[#F8F7FC] mt-0.5">
                    {selectedLegacyNode.name}
                  </h3>
                  <p className="text-xs text-[#A6A0C4] mt-1">{selectedLegacyNode.description}</p>
                </div>

                <ul className="space-y-1.5 text-xs text-[#D5CFF0]">
                  <li className="flex items-center gap-2">
                    {activeAttrProgress.level >= selectedLegacyNode.requirements.minAttributeLevel ? (
                      <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#7B7499] shrink-0" />
                    )}
                    <span className="tabular-nums">
                      {activeAttrDef.name} Lv.{selectedLegacyNode.requirements.minAttributeLevel}{' '}
                      (You: Lv.{activeAttrProgress.level})
                    </span>
                  </li>
                  {selectedLegacyNode.requirements.prerequisiteNodeIds.map(pid => {
                    const met = skillTreeState.unlockedNodeIds.includes(pid);
                    const prereq = activeAttrDef.nodes.find(n => n.id === pid);
                    return (
                      <li key={pid} className="flex items-center gap-2">
                        {met ? (
                          <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-[#7B7499] shrink-0" />
                        )}
                        <span>Prerequisite: {prereq?.name || pid}</span>
                      </li>
                    );
                  })}
                </ul>

                {legacyFeedback && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl border text-xs ${
                      legacyFeedback.type === 'success'
                        ? 'bg-[#34D399]/10 border-[#34D399]/45 text-[#34D399]'
                        : 'bg-[#FB7185]/10 border-[#FB7185]/45 text-[#FB7185]'
                    }`}
                  >
                    {legacyFeedback.message}
                  </div>
                )}

                {selectedLegacyEval.status === 'unlocked' ? (
                  <div className="p-3 rounded-xl bg-[#090812] border border-[#34D399]/45 text-xs text-[#34D399] flex items-center gap-2 font-semibold">
                    <Shield className="w-4 h-4 shrink-0 text-[#D6A84B]" />
                    Seal Active: {selectedLegacyNode.masteryTitle}
                  </div>
                ) : selectedLegacyEval.status === 'available' ? (
                  <button
                    type="button"
                    disabled={isMutating || skillTreeLoading}
                    onClick={() =>
                      void handleUnlockLegacyNode(
                        selectedLegacyNode.id,
                        selectedLegacyNode.name,
                        selectedLegacyNode.masteryTitle
                      )
                    }
                    className="lq-btn lq-btn-gold w-full py-2.5 px-4 font-['Cinzel'] font-black text-xs tracking-wider uppercase"
                  >
                    {isMutating ? 'Verifying Mastery...' : `Attune "${selectedLegacyNode.name}"`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 px-4 rounded-xl bg-[#090812] border border-[#282144] text-[#7B7499] font-['Cinzel'] font-bold text-xs tracking-wider uppercase cursor-not-allowed"
                  >
                    Locked · Meet Requirements Above
                  </button>
                )}
              </div>

              {/* Recent Verified Skill XP Ledger */}
              <div className="rounded-2xl bg-[#100D1D] border border-[#282144] p-5 space-y-3">
                <h4 className="font-['Cinzel'] font-bold text-xs uppercase tracking-widest text-[#D6A84B]">
                  Recent Verified Attribute XP
                </h4>
                {skillTreeState.recentEvents.length === 0 ? (
                  <div className="text-xs text-[#A6A0C4] py-4 text-center space-y-2">
                    <p>No skill XP events recorded yet.</p>
                    <p className="text-[11px] text-[#7B7499]">
                      Complete a workout, daily habit, meal log, hydration goal, or verified study session to advance your Skill Constellation.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#241E3B] max-h-72 overflow-y-auto pr-1">
                    {skillTreeState.recentEvents.slice(0, 12).map(evt => (
                      <div
                        key={evt.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#F8F7FC] capitalize truncate">
                            {evt.attributeId} · {evt.activityType.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[10px] text-[#7B7499] truncate">
                            {new Date(evt.createdAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                            {evt.safetyCapped ? ' · Daily Cap Reached' : ''}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-[#34D399] shrink-0 tabular-nums">
                          +{evt.xpAwarded} XP
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Verified Study / Focus Session Modal */}
      <RpgModalWrapper
        isOpen={showStudyModal}
        onClose={() => setShowStudyModal(false)}
        panelClassName="w-full max-w-md"
      >
        <div
          className="w-full rounded-2xl bg-[#100D1D] border border-[#8B5CF6]/65 p-6 shadow-[0_24px_60px_rgba(3,3,10,0.92)] space-y-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="verified-study-title"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-['Cinzel'] font-bold uppercase tracking-widest text-[#D6A84B]">
                Discipline &amp; Focus Training
              </span>
              <h3
                id="verified-study-title"
                className="font-['Cinzel'] font-bold text-lg text-[#F8F7FC]"
              >
                Log Verified Study Session
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowStudyModal(false)}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-[#A6A0C4] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmitStudySession} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#BDB7DC] mb-1">
                Subject or Skill Studied
              </label>
              <input
                type="text"
                required
                value={studyTopic}
                onChange={e => setStudyTopic(e.target.value)}
                placeholder="e.g. Algorithms, Spanish Reading, Anatomy"
                className="lq-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#BDB7DC] mb-1">
                Focused Duration (Minutes · 10–240)
              </label>
              <input
                type="number"
                min={10}
                max={240}
                required
                value={studyMinutes}
                onChange={e => setStudyMinutes(Number(e.target.value))}
                className="lq-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#BDB7DC] mb-1">
                Key Takeaway / Verification Reflection (min 12 chars)
              </label>
              <textarea
                rows={3}
                required
                value={studyReflection}
                onChange={e => setStudyReflection(e.target.value)}
                placeholder="Summarize one concept you practiced or solved..."
                className="lq-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            {studyStatusMsg && (
              <div
                className={`p-3 rounded-xl border text-xs ${
                  studyStatusMsg.type === 'success'
                    ? 'bg-[#34D399]/10 border-[#34D399]/45 text-[#34D399]'
                    : 'bg-[#FB7185]/10 border-[#FB7185]/45 text-[#FB7185]'
                }`}
              >
                {studyStatusMsg.message}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowStudyModal(false)}
                className="lq-btn lq-btn-secondary px-4 py-2 text-xs"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={isSubmittingStudy}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#D6A84B] text-white font-['Cinzel'] font-bold text-xs tracking-wider uppercase cursor-pointer hover:brightness-110"
              >
                {isSubmittingStudy ? 'Verifying...' : 'Verify & Award Focus XP'}
              </button>
            </div>
          </form>
        </div>
      </RpgModalWrapper>
    </div>
  );
};
