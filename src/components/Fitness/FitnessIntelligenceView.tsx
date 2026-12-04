import React, { useEffect, useMemo, useState } from 'react';
import { useGame } from '../../context/GameContext';
import {
  FITNESS_CATEGORY_LABELS,
  FITNESS_EQUIPMENT_LABELS,
  FITNESS_EXERCISE_CATALOG,
  FITNESS_GOAL_LABELS,
  FITNESS_MUSCLE_LABELS,
  getCatalogExerciseById,
  isExerciseAvailableForEquipment,
} from '../../data/fitnessExerciseCatalog';
import {
  formatDistanceForUnit,
  formatDurationSeconds,
  formatWeightForUnit,
  KG_TO_LBS,
  KM_TO_MI,
} from '../../utils/fitnessAnalyticsEngine';
import type {
  ExperienceLevel,
  FitnessEquipmentTag,
  FitnessExerciseCategory,
  FitnessGoalType,
  FitnessPrMetricType,
  FitnessRecoveryPreference,
  FitnessTimeframeFilter,
  StructuredWorkoutEntry,
  StructuredWorkoutSet,
  StructuredWorkoutStatus,
  WorkoutAuditLogEntry,
} from '../../types/game';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import { RpgModalWrapper } from '../Motion/RpgMotionPrimitives';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Dumbbell,
  Edit3,
  History,
  Plus,
  RefreshCw,
  ShieldAlert,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';

type SubTab = 'analytics' | 'workouts' | 'planner' | 'records' | 'profile';

const SUB_TABS: Array<{ id: SubTab; label: string }> = [
  { id: 'analytics', label: 'Analytics Overview' },
  { id: 'workouts', label: 'Workouts & Sets' },
  { id: 'planner', label: 'Training Planner' },
  { id: 'records', label: 'Personal Records' },
  { id: 'profile', label: 'Fitness Profile' },
];

const METRIC_LABELS: Record<FitnessPrMetricType, string> = {
  max_weight: 'Max Weight',
  best_volume: 'Best Volume',
  max_reps: 'Max Reps',
  longest_duration: 'Longest Duration',
  longest_distance: 'Longest Distance',
  consistency_streak: 'Streak Milestone',
};

export const FitnessIntelligenceView: React.FC = () => {
  const {
    user,
    fitnessIntelState,
    fitnessIntelLoading,
    fitnessTimeframe,
    refreshFitnessIntelligence,
    saveFitnessProfile,
    logStructuredWorkout,
    editStructuredWorkout,
    deleteStructuredWorkout,
    fetchWorkoutAuditTrail,
    generateFitnessTrainingPlan,
    updatePlannedWorkoutSession,
    setActiveTab,
  } = useGame();

  const [subTab, setSubTab] = useState<SubTab>('analytics');
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [dailyMetricView, setDailyMetricView] = useState<'duration' | 'volume' | 'reps'>('duration');
  const [selectedExerciseHistoryId, setSelectedExerciseHistoryId] = useState<string>('');
  const [recordFilter, setRecordFilter] = useState<FitnessPrMetricType | 'all'>('all');

  // --- Logger Modal State ---
  const [loggerOpen, setLoggerOpen] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<StructuredWorkoutEntry | null>(null);
  const [editReason, setEditReason] = useState('');
  const [exSearch, setExSearch] = useState('');
  const [selectedExId, setSelectedExId] = useState<string>('bench_press');
  const [customExName, setCustomExName] = useState('');
  const [formSets, setFormSets] = useState<
    Array<{ reps: string; weight: string; restSeconds: string; rpe: string }>
  >([
    { reps: '8', weight: '60', restSeconds: '90', rpe: '7.5' },
    { reps: '8', weight: '60', restSeconds: '90', rpe: '8' },
    { reps: '8', weight: '60', restSeconds: '90', rpe: '8' },
  ]);
  const [durationMinutesInput, setDurationMinutesInput] = useState('20');
  const [durationSecondsExtra, setDurationSecondsExtra] = useState('0');
  const [distanceInput, setDistanceInput] = useState('0');
  const [overallRpe, setOverallRpe] = useState('7.5');
  const [notesInput, setNotesInput] = useState('');
  const [statusInput, setStatusInput] = useState<StructuredWorkoutStatus>('completed');
  const [performedDateInput, setPerformedDateInput] = useState('');
  const [submittingWorkout, setSubmittingWorkout] = useState(false);

  // --- Audit Trail Drawer/Modal State ---
  const [auditModalWorkout, setAuditModalWorkout] = useState<StructuredWorkoutEntry | null>(null);
  const [auditLogs, setAuditLogs] = useState<WorkoutAuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // --- Planner UI State ---
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [replacingSlot, setReplacingSlot] = useState<{
    planId: string;
    sessionId: string;
    slotId: string;
    currentExerciseId: string;
  } | null>(null);

  // --- Fitness Profile Draft State ---
  const [profileSaving, setProfileSaving] = useState(false);
  const profile = fitnessIntelState?.profile;
  const [expDraft, setExpDraft] = useState<ExperienceLevel>('beginner');
  const [goalsDraft, setGoalsDraft] = useState<FitnessGoalType[]>(['general_fitness']);
  const [catsDraft, setCatsDraft] = useState<FitnessExerciseCategory[]>(['bodyweight', 'cardio']);
  const [equipDraft, setEquipDraft] = useState<FitnessEquipmentTag[]>(['none']);
  const [freqDraft, setFreqDraft] = useState<number>(3);
  const [durDraft, setDurDraft] = useState<number>(30);
  const [weightUnitDraft, setWeightUnitDraft] = useState<'kg' | 'lbs'>('kg');
  const [distUnitDraft, setDistUnitDraft] = useState<'km' | 'mi'>('km');
  const [recPrefDraft, setRecPrefDraft] = useState<FitnessRecoveryPreference>('balanced');
  const [injuriesDraft, setInjuriesDraft] = useState<string>('');

  useEffect(() => {
    if (user?.id && !fitnessIntelState && !fitnessIntelLoading) {
      void refreshFitnessIntelligence('30d');
    }
  }, [user?.id]);

  useEffect(() => {
    if (profile) {
      setExpDraft(profile.experienceLevel);
      setGoalsDraft(profile.trainingGoals);
      setCatsDraft(profile.preferredExerciseTypes);
      setEquipDraft(profile.availableEquipment);
      setFreqDraft(profile.targetWeeklyFrequency);
      setDurDraft(profile.targetSessionMinutes);
      setWeightUnitDraft(profile.preferredWeightUnit);
      setDistUnitDraft(profile.preferredDistanceUnit);
      setRecPrefDraft(profile.recoveryPreference);
      setInjuriesDraft(profile.injuriesOrLimitations || '');
    }
  }, [profile?.updatedAt]);

  const weightUnit = profile?.preferredWeightUnit || 'kg';
  const distanceUnit = profile?.preferredDistanceUnit || 'km';
  const analytics = fitnessIntelState?.analytics;
  const workouts = fitnessIntelState?.workouts || [];
  const personalRecords = fitnessIntelState?.personalRecords || [];
  const prTimeline = fitnessIntelState?.prTimeline || [];
  const activePlan = fitnessIntelState?.activePlan || null;

  const activeExMeta = useMemo(
    () => getCatalogExerciseById(selectedExId) || FITNESS_EXERCISE_CATALOG[0],
    [selectedExId]
  );

  const filteredCatalog = useMemo(() => {
    const q = exSearch.trim().toLowerCase();
    if (!q) return FITNESS_EXERCISE_CATALOG;
    return FITNESS_EXERCISE_CATALOG.filter(
      e =>
        e.name.toLowerCase().includes(q) ||
        FITNESS_CATEGORY_LABELS[e.category].toLowerCase().includes(q) ||
        e.primaryMuscles.some(m => FITNESS_MUSCLE_LABELS[m].toLowerCase().includes(q))
    );
  }, [exSearch]);

  const showToastNotice = (type: 'success' | 'error', text: string) => {
    setBannerMsg({ type, text });
    setTimeout(() => setBannerMsg(prev => (prev?.text === text ? null : prev)), 4800);
  };

  const openNewWorkoutModal = (presetExId?: string) => {
    const exId = presetExId || 'bench_press';
    const meta = getCatalogExerciseById(exId) || FITNESS_EXERCISE_CATALOG[0];
    setEditingWorkout(null);
    setEditReason('');
    setSelectedExId(meta.id);
    setCustomExName('');
    setExSearch('');
    setFormSets(
      meta.supportsReps
        ? [
            { reps: '10', weight: meta.supportsWeight ? '40' : '0', restSeconds: '60', rpe: '7.5' },
            { reps: '10', weight: meta.supportsWeight ? '40' : '0', restSeconds: '60', rpe: '8' },
            { reps: '10', weight: meta.supportsWeight ? '40' : '0', restSeconds: '60', rpe: '8' },
          ]
        : []
    );
    setDurationMinutesInput(meta.id === 'plank' ? '1' : '25');
    setDurationSecondsExtra(meta.id === 'plank' ? '0' : '0');
    setDistanceInput(meta.supportsDistance ? '3' : '0');
    setOverallRpe('7.5');
    setNotesInput('');
    setStatusInput('completed');
    setPerformedDateInput(new Date().toISOString().slice(0, 16));
    setLoggerOpen(true);
  };

  const openEditWorkoutModal = (w: StructuredWorkoutEntry) => {
    setEditingWorkout(w);
    setEditReason('');
    setSelectedExId(getCatalogExerciseById(w.exerciseId)?.id || 'squat');
    setCustomExName(w.exerciseName);
    setExSearch('');
    const displaySets =
      w.sets.length > 0
        ? w.sets.map(s => ({
            reps: String(s.reps ?? 0),
            weight:
              weightUnit === 'lbs' && s.weightKg
                ? String(Math.round(s.weightKg * KG_TO_LBS * 10) / 10)
                : String(s.weightKg ?? 0),
            restSeconds: String(s.restSeconds ?? 60),
            rpe: String(s.rpe ?? 7.5),
          }))
        : [{ reps: '10', weight: '0', restSeconds: '60', rpe: '7.5' }];
    setFormSets(displaySets);
    const mins = Math.floor((w.durationSeconds || 0) / 60);
    const secs = (w.durationSeconds || 0) % 60;
    setDurationMinutesInput(String(mins));
    setDurationSecondsExtra(String(secs));
    const distDisp =
      distanceUnit === 'mi' && w.distanceKm
        ? Math.round(w.distanceKm * KM_TO_MI * 100) / 100
        : w.distanceKm || 0;
    setDistanceInput(String(distDisp));
    setOverallRpe(w.rpe ? String(w.rpe) : '7.5');
    setNotesInput(w.notes || '');
    setStatusInput(w.status);
    setPerformedDateInput(new Date(w.performedAt).toISOString().slice(0, 16));
    setLoggerOpen(true);
  };

  const handleSubmitWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingWorkout) return;
    setSubmittingWorkout(true);
    try {
      const setsPayload: StructuredWorkoutSet[] = activeExMeta.supportsReps
        ? formSets.map((row, idx) => {
            const rawWeight = Number(row.weight || 0);
            const weightKg =
              activeExMeta.supportsWeight && rawWeight > 0
                ? weightUnit === 'lbs'
                  ? Math.round((rawWeight / KG_TO_LBS) * 100) / 100
                  : rawWeight
                : 0;
            const rpeVal = Number(row.rpe);
            return {
              setNumber: idx + 1,
              reps: Math.max(0, Math.round(Number(row.reps || 0))),
              ...(activeExMeta.supportsWeight ? { weightKg } : {}),
              restSeconds: Math.max(0, Math.round(Number(row.restSeconds || 60))),
              ...(Number.isFinite(rpeVal) && rpeVal >= 1 && rpeVal <= 10 ? { rpe: rpeVal } : {}),
              completed: true,
            };
          })
        : [];

      const durTotalSec =
        Math.max(0, Math.round(Number(durationMinutesInput || 0))) * 60 +
        Math.max(0, Math.round(Number(durationSecondsExtra || 0)));

      const rawDist = Math.max(0, Number(distanceInput || 0));
      const distanceKm = activeExMeta.supportsDistance
        ? distanceUnit === 'mi'
          ? Math.round((rawDist / KM_TO_MI) * 1000) / 1000
          : rawDist
        : 0;

      const parsedRpe = Number(overallRpe);
      const rpeFinal =
        Number.isFinite(parsedRpe) && parsedRpe >= 1 && parsedRpe <= 10 ? parsedRpe : null;
      const performedIso = performedDateInput
        ? new Date(performedDateInput).toISOString()
        : new Date().toISOString();

      if (editingWorkout) {
        const res = await editStructuredWorkout(editingWorkout.id, {
          exerciseId: activeExMeta.id,
          exerciseName: customExName.trim() || activeExMeta.name,
          sets: setsPayload,
          durationSeconds: durTotalSec,
          distanceKm,
          rpe: rpeFinal,
          notes: notesInput,
          status: statusInput,
          performedAt: performedIso,
          editReason: editReason.trim() || 'Updated session details',
        });
        if (res.success) {
          setLoggerOpen(false);
          showToastNotice(
            'success',
            'Workout entry updated. Dependent analytics, personal records, and audit trail recalculated.'
          );
        } else {
          showToastNotice('error', res.error || 'Could not update workout entry.');
        }
      } else {
        const res = await logStructuredWorkout({
          exerciseId: activeExMeta.id,
          exerciseName: customExName.trim() || activeExMeta.name,
          sets: setsPayload,
          durationSeconds: durTotalSec,
          distanceKm,
          rpe: rpeFinal,
          notes: notesInput,
          status: statusInput,
          performedAt: performedIso,
        });
        if (res.success) {
          setLoggerOpen(false);
          if (res.deduplicated) {
            showToastNotice('success', 'Duplicate submission prevented; existing logged entry preserved.');
          } else if (res.newlyBrokenPrs && res.newlyBrokenPrs.length > 0) {
            showToastNotice(
              'success',
              `Workout saved! New Personal Record: ${res.newlyBrokenPrs
                .map(p => `${p.exerciseName} (${p.displayValue})`)
                .join(', ')}.`
            );
          } else {
            showToastNotice('success', 'Structured workout saved to Analytics & Personal Records.');
          }
        } else {
          showToastNotice('error', res.error || 'Could not save workout entry.');
        }
      }
    } finally {
      setSubmittingWorkout(false);
    }
  };

  const handleOpenAuditTrail = async (w: StructuredWorkoutEntry) => {
    setAuditModalWorkout(w);
    setAuditLoading(true);
    try {
      const res = await fetchWorkoutAuditTrail(w.id);
      if (res.ok && res.logs) {
        setAuditLogs(res.logs);
      } else {
        setAuditLogs([]);
      }
    } finally {
      setAuditLoading(false);
    }
  };

  const handleDeleteWorkout = async (w: StructuredWorkoutEntry) => {
    const res = await deleteStructuredWorkout(w.id, 'Deleted from workout log');
    if (res.success) {
      showToastNotice('success', `Removed "${w.exerciseName}" and recalculated analytics/PRs.`);
    } else {
      showToastNotice('error', res.error || 'Could not remove workout.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileSaving) return;
    setProfileSaving(true);
    try {
      const res = await saveFitnessProfile({
        experienceLevel: expDraft,
        trainingGoals: goalsDraft.length > 0 ? goalsDraft : ['general_fitness'],
        preferredExerciseTypes: catsDraft.length > 0 ? catsDraft : ['bodyweight'],
        availableEquipment: equipDraft.length > 0 ? equipDraft : ['none'],
        targetWeeklyFrequency: freqDraft,
        targetSessionMinutes: durDraft,
        preferredWeightUnit: weightUnitDraft,
        preferredDistanceUnit: distUnitDraft,
        recoveryPreference: recPrefDraft,
        injuriesOrLimitations: injuriesDraft,
      });
      if (res.success) {
        showToastNotice(
          'success',
          'Fitness Profile saved. AI Mentor, Training Planner, and display units updated.'
        );
      } else {
        showToastNotice('error', res.error || 'Could not save fitness profile.');
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handleGeneratePlan = async () => {
    if (generatingPlan) return;
    setGeneratingPlan(true);
    try {
      const res = await generateFitnessTrainingPlan();
      if (res.success && res.plan) {
        showToastNotice(
          'success',
          res.plan.generatedBy === 'gemini_ai'
            ? 'Personalized 7-day plan generated by Gemini AI.'
            : 'Adaptive 7-day plan generated via deterministic sports-science rules (AI unavailable).'
        );
      } else {
        showToastNotice('error', res.error || 'Could not generate training plan.');
      }
    } finally {
      setGeneratingPlan(false);
    }
  };

  const selectedHistory = useMemo(() => {
    if (!analytics?.exerciseHistories || analytics.exerciseHistories.length === 0) return null;
    return (
      analytics.exerciseHistories.find(ex => ex.exerciseId === selectedExerciseHistoryId) ||
      analytics.exerciseHistories[0]
    );
  }, [analytics?.exerciseHistories, selectedExerciseHistoryId]);

  const filteredRecords = useMemo(() => {
    if (recordFilter === 'all') return personalRecords;
    return personalRecords.filter(r => r.metricType === recordFilter);
  }, [personalRecords, recordFilter]);

  const dailyMaxValue = useMemo(() => {
    if (!analytics?.dailySeries) return 1;
    return Math.max(
      1,
      ...analytics.dailySeries.map(d =>
        dailyMetricView === 'volume'
          ? d.weightedVolumeKg
          : dailyMetricView === 'reps'
          ? d.reps
          : d.durationMinutes
      )
    );
  }, [analytics?.dailySeries, dailyMetricView]);

  const toggleGoal = (goal: FitnessGoalType) => {
    setGoalsDraft(prev =>
      prev.includes(goal)
        ? prev.length > 1
          ? prev.filter(g => g !== goal)
          : prev
        : [...prev, goal]
    );
  };

  const toggleCategory = (cat: FitnessExerciseCategory) => {
    setCatsDraft(prev =>
      prev.includes(cat)
        ? prev.length > 1
          ? prev.filter(c => c !== cat)
          : prev
        : [...prev, cat]
    );
  };

  const toggleEquipment = (eq: FitnessEquipmentTag) => {
    setEquipDraft(prev =>
      prev.includes(eq) ? (prev.length > 1 ? prev.filter(x => x !== eq) : prev) : [...prev, eq]
    );
  };

  return (
    <div className="space-y-6 pb-14 max-w-[1360px] mx-auto">
      {/* Header Banner */}
      <FeatureBanner themeId="fitness">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#070B1E] border border-[#A855F7]/50 flex items-center justify-center shrink-0">
              <BarChart3 className="w-6 h-6 text-[#00D9FF]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#38D9F5] font-semibold uppercase tracking-widest">
                <span className="font-['Cinzel']">Training Telemetry</span>
                <span className="text-[#647A9E]" aria-hidden="true">·</span>
                <span className="text-[#94A8C7] normal-case tracking-normal font-medium font-mono tabular-nums">
                  {analytics?.totalWorkouts || 0} logged sessions · {analytics?.currentStreakDays || 0}d streak
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-['Cinzel'] text-[#F2F7FF] mt-0.5">
                Fitness Intelligence Hub
              </h1>
              <p className="text-xs sm:text-sm text-[#94A8C7] max-w-2xl mt-1 leading-relaxed">
                Structured workout telemetry, clean volume analytics, adaptive 7-day planning, and recalculated personal records.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openNewWorkoutModal()}
              className="lq-btn lq-btn-primary min-h-[44px] px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log Workout</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vision-training')}
              className="lq-btn lq-btn-secondary min-h-[44px] px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-[#00D9FF]" />
              <span>Aether Vision (Earn XP)</span>
            </button>
          </div>
        </div>

        {/* Sub-tab Strip */}
        <div className="mt-5 pt-4 border-t border-[#1E3A63] flex items-center gap-2 overflow-x-auto pb-1">
          {SUB_TABS.map(tab => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#8B5CF6]/30 via-[#1677FF]/25 to-[#00D9FF]/20 border border-[#A855F7]/65 text-[#F2F7FF]'
                    : 'bg-[#070B1E]/60 border border-[#1E3A63] text-[#94A8C7] hover:text-[#F2F7FF]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </FeatureBanner>

      {bannerMsg && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs border flex items-center justify-between gap-3 ${
            bannerMsg.type === 'error'
              ? 'bg-[#F43F5E]/12 border-[#F43F5E]/45 text-[#FB7185]'
              : 'bg-[#10B981]/12 border-[#10B981]/45 text-[#34D399]'
          }`}
        >
          <span className="flex items-center gap-2">
            {bannerMsg.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{bannerMsg.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== TAB 1: ANALYTICS OVERVIEW ==================== */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          {/* Timeframe Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 bg-[#070B1E] border border-[#1E3A63] p-1 rounded-xl">
              {(['7d', '30d', '90d', 'all'] as FitnessTimeframeFilter[]).map(tf => (
                <button
                  key={tf}
                  type="button"
                  disabled={fitnessIntelLoading}
                  onClick={() => void refreshFitnessIntelligence(tf)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-mono uppercase font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    fitnessTimeframe === tf
                      ? 'bg-[#1677FF] text-[#F2F7FF]'
                      : 'text-[#94A8C7] hover:text-[#F2F7FF]'
                  }`}
                >
                  {tf === 'all' ? 'ALL' : tf.toUpperCase()}
                </button>
              ))}
            </div>

            {profile && !profile.configuredByUser && (
              <button
                type="button"
                onClick={() => setSubTab('profile')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/45 text-xs text-[#FBBF24] hover:bg-[#F59E0B]/20 cursor-pointer flex items-center gap-2"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Personalize your Fitness Profile goals &amp; equipment →</span>
              </button>
            )}
          </div>

          {/* Honest Brand-New User Empty State */}
          {!analytics || analytics.isEmpty ? (
            <div className="lq-card rounded-2xl p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#070B1E] border border-[#1E3A63] flex items-center justify-center">
                <Activity className="w-7 h-7 text-[#38D9F5]" />
              </div>
              <div className="max-w-lg mx-auto space-y-2">
                <h2 className="text-lg font-['Cinzel'] font-bold text-[#F2F7FF]">
                  No Workouts Recorded Yet
                </h2>
                <p className="text-xs sm:text-sm text-[#94A8C7] leading-relaxed">
                  Fitness Intelligence never fabricates baseline charts, personal records, or training streaks. Log your first structured workout or verified Aether Vision session to populate real-time analytics.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => openNewWorkoutModal()}
                  className="lq-btn lq-btn-primary min-h-[44px] px-5 py-2.5 text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Log First Workout</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('planner')}
                  className="lq-btn lq-btn-secondary min-h-[44px] px-5 py-2.5 text-xs cursor-pointer"
                >
                  <Calendar className="w-4 h-4 text-[#C084FC]" />
                  <span>Build Starter Plan</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Weekly & Monthly KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="lq-card rounded-xl p-4 space-y-1">
                  <p className="text-[11px] text-[#94A8C7]">Last 7 Days</p>
                  <p className="text-2xl font-black font-mono text-[#F2F7FF] tabular-nums">
                    {analytics.weeklySummary.workoutCount}
                  </p>
                  <p className="text-[11px] text-[#38D9F5] tabular-nums">
                    {analytics.weeklySummary.activeDaysCount} active days
                  </p>
                </div>
                <div className="lq-card rounded-xl p-4 space-y-1">
                  <p className="text-[11px] text-[#94A8C7]">7d Active Time</p>
                  <p className="text-2xl font-black font-mono text-[#F2F7FF] tabular-nums">
                    {analytics.weeklySummary.totalDurationMinutes}m
                  </p>
                  <p className="text-[11px] text-[#94A8C7] tabular-nums">
                    Goal {analytics.goalCompletion.weeklyDurationTargetMinutes}m
                  </p>
                </div>
                <div className="lq-card rounded-xl p-4 space-y-1">
                  <p className="text-[11px] text-[#94A8C7]">30d Workouts</p>
                  <p className="text-2xl font-black font-mono text-[#F2F7FF] tabular-nums">
                    {analytics.monthlySummary.workoutCount}
                  </p>
                  <p className="text-[11px] text-[#94A8C7] tabular-nums">
                    {analytics.monthlySummary.totalDurationMinutes} min total
                  </p>
                </div>
                <div className="lq-card rounded-xl p-4 space-y-1">
                  <p className="text-[11px] text-[#94A8C7]">30d Weighted Vol</p>
                  <p className="text-2xl font-black font-mono text-[#C084FC] tabular-nums">
                    {analytics.monthlySummary.totalWeightedVolumeKg > 0
                      ? formatWeightForUnit(analytics.monthlySummary.totalWeightedVolumeKg, weightUnit)
                      : '—'}
                  </p>
                  <p className="text-[11px] text-[#94A8C7] tabular-nums">
                    {analytics.monthlySummary.totalReps} total reps
                  </p>
                </div>
                <div className="lq-card rounded-xl p-4 space-y-1">
                  <p className="text-[11px] text-[#94A8C7]">30d Distance</p>
                  <p className="text-2xl font-black font-mono text-[#38D9F5] tabular-nums">
                    {analytics.monthlySummary.totalDistanceKm > 0
                      ? formatDistanceForUnit(analytics.monthlySummary.totalDistanceKm, distanceUnit)
                      : '—'}
                  </p>
                  <p className="text-[11px] text-[#94A8C7]">Cardio &amp; endurance</p>
                </div>
                <div className="lq-card rounded-xl p-4 space-y-1">
                  <p className="text-[11px] text-[#94A8C7]">Streak</p>
                  <p className="text-2xl font-black font-mono text-[#FBBF24] tabular-nums">
                    {analytics.currentStreakDays}d
                  </p>
                  <p className="text-[11px] text-[#94A8C7] tabular-nums">
                    Best {analytics.longestStreakDays}d
                  </p>
                </div>
              </div>

              {/* Goal Progress + Smart Insights */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 lq-card rounded-2xl p-5 space-y-4">
                  <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF] flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#10B981]" />
                    <span>Weekly Goal Completion</span>
                  </h2>
                  <div className="space-y-3.5 text-xs">
                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-[#94A8C7]">Session Frequency</span>
                        <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                          {analytics.goalCompletion.weeklyFrequencyActual} /{' '}
                          {analytics.goalCompletion.weeklyFrequencyTarget} sessions (
                          {analytics.goalCompletion.weeklyFrequencyPercent}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#061225] overflow-hidden border border-[#1E3A63]">
                        <div
                          className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#00D9FF] transition-all"
                          style={{ width: `${analytics.goalCompletion.weeklyFrequencyPercent}%` }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-[#94A8C7]">Active Training Duration</span>
                        <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                          {analytics.goalCompletion.weeklyDurationActualMinutes} /{' '}
                          {analytics.goalCompletion.weeklyDurationTargetMinutes} min (
                          {analytics.goalCompletion.weeklyDurationPercent}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#061225] overflow-hidden border border-[#1E3A63]">
                        <div
                          className="h-full bg-gradient-to-r from-[#10B981] to-[#38D9F5] transition-all"
                          style={{ width: `${analytics.goalCompletion.weeklyDurationPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 lq-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#FBBF24]" />
                    <span>Smart Fitness Insights</span>
                  </h2>
                  <div className="divide-y divide-[#1E3A63]">
                    {analytics.insights.map(ins => (
                      <div key={ins.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#F2F7FF]">{ins.title}</span>
                          {ins.deltaLabel && (
                            <span
                              className={`text-[11px] font-mono font-bold tabular-nums ${
                                ins.trendDirection === 'up'
                                  ? 'text-[#34D399]'
                                  : ins.trendDirection === 'down'
                                  ? 'text-[#FB7185]'
                                  : 'text-[#38D9F5]'
                              }`}
                            >
                              {ins.deltaLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#94A8C7] leading-relaxed">{ins.message}</p>
                        <p className="text-[10px] font-mono text-[#647A9E]">
                          Window: {ins.comparisonPeriod}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Daily Training Bar Chart */}
              {analytics.dailySeries.length > 0 && (
                <div className="lq-card rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                        Daily Training Output ({analytics.timeframeSummary.label})
                      </h2>
                      <p className="text-[11px] text-[#94A8C7]">
                        Segmented cleanly by selected metric · Timezone {analytics.timezone}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 bg-[#061225] p-1 rounded-xl border border-[#1E3A63]">
                      {(
                        [
                          { id: 'duration', label: 'Minutes' },
                          { id: 'volume', label: `Volume (${weightUnit})` },
                          { id: 'reps', label: 'Reps' },
                        ] as const
                      ).map(m => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setDailyMetricView(m.id)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            dailyMetricView === m.id
                              ? 'bg-[#8B5CF6] text-[#F2F7FF]'
                              : 'text-[#94A8C7] hover:text-[#F2F7FF]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${Math.max(560, analytics.dailySeries.length * 18)} 150`}
                      className="w-full h-40 min-w-[460px]"
                      role="img"
                      aria-label="Daily training bar chart"
                    >
                      {analytics.dailySeries.map((pt, i) => {
                        const rawVal =
                          dailyMetricView === 'volume'
                            ? pt.weightedVolumeKg
                            : dailyMetricView === 'reps'
                            ? pt.reps
                            : pt.durationMinutes;
                        const barH = Math.round((rawVal / dailyMaxValue) * 105);
                        const colW = Math.max(
                          6,
                          Math.floor(Math.max(560, analytics.dailySeries.length * 18) / analytics.dailySeries.length) - 4
                        );
                        const x =
                          i *
                          (Math.max(560, analytics.dailySeries.length * 18) /
                            analytics.dailySeries.length);
                        return (
                          <g key={pt.dateKey}>
                            <rect
                              x={x + 2}
                              y={120 - barH}
                              width={colW}
                              height={Math.max(barH, rawVal > 0 ? 4 : 2)}
                              rx={3}
                              fill={rawVal > 0 ? '#00D9FF' : '#1E3A63'}
                              opacity={rawVal > 0 ? 0.9 : 0.45}
                            >
                              <title>
                                {pt.dateKey}: {pt.workoutCount} workouts · {pt.durationMinutes} min ·{' '}
                                {pt.weightedVolumeKg} kg vol · {pt.reps} reps
                              </title>
                            </rect>
                            {(i === 0 ||
                              i === analytics.dailySeries.length - 1 ||
                              i % Math.max(1, Math.floor(analytics.dailySeries.length / 6)) === 0) && (
                              <text
                                x={x + colW / 2}
                                y={140}
                                textAnchor="middle"
                                fontSize="9"
                                fill="#94A8C7"
                              >
                                {pt.label}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              )}

              {/* Segregated Strength vs Endurance Progressions */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="lq-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                    Strength &amp; Bodyweight Trend
                  </h2>
                  {analytics.strengthProgression.length === 0 ? (
                    <p className="text-xs text-[#94A8C7] py-4">
                      No strength or bodyweight sessions in this timeframe.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {analytics.strengthProgression.slice(-6).map(row => (
                        <div
                          key={row.dateKey}
                          className="flex items-center justify-between border-b border-[#1E3A63]/70 pb-1.5"
                        >
                          <span className="font-mono text-[#94A8C7]">{row.dateKey}</span>
                          <span className="font-mono font-semibold text-[#F2F7FF] tabular-nums">
                            {row.volumeKg > 0
                              ? `${formatWeightForUnit(row.volumeKg, weightUnit)} vol · top ${formatWeightForUnit(row.maxWeightKg, weightUnit)}`
                              : `${row.reps} bodyweight reps`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lq-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                    Cardio &amp; Endurance Trend
                  </h2>
                  {analytics.enduranceProgression.length === 0 ? (
                    <p className="text-xs text-[#94A8C7] py-4">
                      No cardio or endurance sessions in this timeframe.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {analytics.enduranceProgression.slice(-6).map(row => (
                        <div
                          key={row.dateKey}
                          className="flex items-center justify-between border-b border-[#1E3A63]/70 pb-1.5"
                        >
                          <span className="font-mono text-[#94A8C7]">{row.dateKey}</span>
                          <span className="font-mono font-semibold text-[#38D9F5] tabular-nums">
                            {row.durationMinutes} min
                            {row.distanceKm > 0
                              ? ` · ${formatDistanceForUnit(row.distanceKm, distanceUnit)}`
                              : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Muscle Distribution & 12-Week Consistency Heatmap */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 lq-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                    Muscle-Group Distribution
                  </h2>
                  {analytics.muscleDistribution.length === 0 ? (
                    <p className="text-xs text-[#94A8C7]">No muscle groups recorded yet.</p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {analytics.muscleDistribution.slice(0, 7).map(m => (
                        <div key={m.muscle} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="text-[#F2F7FF] font-medium">{m.label}</span>
                            <span className="font-mono text-[#94A8C7] tabular-nums">
                              {m.sessionCount} sessions · {m.totalSets} sets ({m.sharePercent}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#061225] overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#A855F7] to-[#38D9F5]"
                              style={{ width: `${m.sharePercent}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 lq-card rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                      12-Week Consistency Calendar
                    </h2>
                    <span className="text-[11px] text-[#94A8C7] font-mono">84 days</span>
                  </div>
                  <div className="grid grid-cols-12 gap-1.5">
                    {analytics.consistencyCalendar.map(day => {
                      const bg =
                        day.intensityLevel === 3
                          ? 'bg-[#00D9FF] border-[#38D9F5]'
                          : day.intensityLevel === 2
                          ? 'bg-[#1677FF]/80 border-[#1677FF]'
                          : day.intensityLevel === 1
                          ? 'bg-[#8B5CF6]/55 border-[#8B5CF6]/70'
                          : 'bg-[#061225] border-[#1E3A63]/60';
                      return (
                        <div
                          key={day.dateKey}
                          title={`${day.dateKey}: ${day.workoutCount} workouts (${day.durationMinutes} min)`}
                          className={`aspect-square rounded border ${bg}`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#647A9E] pt-1">
                    <span>{analytics.consistencyCalendar[0]?.dateKey}</span>
                    <span>
                      Current {analytics.currentStreakDays}d · Longest {analytics.longestStreakDays}d
                    </span>
                    <span>
                      {analytics.consistencyCalendar[analytics.consistencyCalendar.length - 1]?.dateKey}
                    </span>
                  </div>
                </div>
              </div>

              {/* Exercise Performance History Selector */}
              {analytics.exerciseHistories.length > 0 && selectedHistory && (
                <div className="lq-card rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                        Exercise Progression Inspector
                      </h2>
                      <p className="text-[11px] text-[#94A8C7]">
                        {selectedHistory.sessionCount} sessions ·{' '}
                        {selectedHistory.trendDeltaLabel || 'Baseline session logged'}
                      </p>
                    </div>
                    <select
                      aria-label="Select exercise history"
                      value={selectedHistory.exerciseId}
                      onChange={e => setSelectedExerciseHistoryId(e.target.value)}
                      className="lq-input px-3 py-2 text-xs min-w-[220px]"
                    >
                      {analytics.exerciseHistories.map(ex => (
                        <option key={ex.exerciseId} value={ex.exerciseId}>
                          {ex.exerciseName} ({ex.sessionCount})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#1E3A63] text-[#647A9E] text-[11px]">
                          <th className="py-2 pr-4">Date</th>
                          <th className="py-2 pr-4">Top Load</th>
                          <th className="py-2 pr-4">Reps</th>
                          <th className="py-2 pr-4">Volume</th>
                          <th className="py-2 pr-4">Duration</th>
                          <th className="py-2">Distance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E3A63]/50 font-mono tabular-nums">
                        {selectedHistory.historyPoints
                          .slice()
                          .reverse()
                          .slice(0, 8)
                          .map(pt => (
                            <tr key={pt.workoutId} className="text-[#F2F7FF]">
                              <td className="py-2 pr-4 text-[#94A8C7]">{pt.dateKey}</td>
                              <td className="py-2 pr-4">
                                {pt.maxWeightKg > 0 ? formatWeightForUnit(pt.maxWeightKg, weightUnit) : '—'}
                              </td>
                              <td className="py-2 pr-4">{pt.totalReps > 0 ? pt.totalReps : '—'}</td>
                              <td className="py-2 pr-4">
                                {pt.volumeKg > 0 ? formatWeightForUnit(pt.volumeKg, weightUnit) : '—'}
                              </td>
                              <td className="py-2 pr-4">
                                {pt.durationSeconds > 0 ? formatDurationSeconds(pt.durationSeconds) : '—'}
                              </td>
                              <td className="py-2">
                                {pt.distanceKm > 0
                                  ? formatDistanceForUnit(pt.distanceKm, distanceUnit)
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 2: WORKOUTS & SETS ==================== */}
      {subTab === 'workouts' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-['Cinzel'] font-bold text-[#F2F7FF]">
                Structured Workout Log ({workouts.length})
              </h2>
              <p className="text-xs text-[#94A8C7]">
                Every edit records an immutable audit snapshot and automatically recalculates your analytics and Personal Records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewWorkoutModal()}
              className="lq-btn lq-btn-primary min-h-[44px] px-4 py-2 text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log New Session</span>
            </button>
          </div>

          {workouts.length === 0 ? (
            <div className="lq-card rounded-2xl p-8 text-center space-y-3">
              <ClipboardList className="w-8 h-8 text-[#38D9F5] mx-auto" />
              <p className="text-sm font-bold text-[#F2F7FF]">No structured workouts logged yet</p>
              <p className="text-xs text-[#94A8C7]">
                Track weighted lifts, bodyweight sets, cardio distances, or mobility durations cleanly.
              </p>
            </div>
          ) : (
            <div className="lq-card rounded-2xl divide-y divide-[#1E3A63]">
              {workouts.map(w => (
                <div
                  key={w.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#F2F7FF]">{w.exerciseName}</span>
                      <span className="text-[11px] text-[#38D9F5] font-medium">
                        · {FITNESS_CATEGORY_LABELS[w.category]}
                      </span>
                      {w.source === 'aether_vision_sync' && (
                        <span className="text-[11px] text-[#10B981]">· Aether Vision Verified</span>
                      )}
                      {w.editCount > 0 && (
                        <span className="text-[11px] text-[#FBBF24] font-mono">
                          · Edited {w.editCount}x
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[#94A8C7] tabular-nums">
                      <span>{new Date(w.performedAt).toLocaleString()}</span>
                      {w.setsCount > 0 && <span>{w.setsCount} sets</span>}
                      {w.totalReps > 0 && <span>{w.totalReps} reps</span>}
                      {w.maxWeightKg > 0 && (
                        <span className="text-[#C084FC]">
                          Top {formatWeightForUnit(w.maxWeightKg, weightUnit)}
                        </span>
                      )}
                      {w.volumeApplicable && w.volumeKg > 0 && (
                        <span className="text-[#38D9F5]">
                          Vol {formatWeightForUnit(w.volumeKg, weightUnit)}
                        </span>
                      )}
                      {w.durationSeconds > 0 && (
                        <span>{formatDurationSeconds(w.durationSeconds)}</span>
                      )}
                      {w.distanceKm > 0 && (
                        <span>{formatDistanceForUnit(w.distanceKm, distanceUnit)}</span>
                      )}
                      {w.rpe && <span>RPE {w.rpe}</span>}
                    </div>

                    {w.notes && <p className="text-xs text-[#94A8C7] italic">{w.notes}</p>}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditWorkoutModal(w)}
                      className="lq-btn lq-btn-secondary min-h-[40px] px-3 py-1.5 text-xs cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOpenAuditTrail(w)}
                      className="lq-btn lq-btn-secondary min-h-[40px] px-3 py-1.5 text-xs cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 text-[#38D9F5]" />
                      <span>Audit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteWorkout(w)}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-[#F43F5E]/35 text-[#FB7185] hover:bg-[#F43F5E]/15 text-xs cursor-pointer"
                      aria-label={`Delete ${w.exerciseName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: INTELLIGENT TRAINING PLANNER ==================== */}
      {subTab === 'planner' && (
        <div className="space-y-5">
          <div className="lq-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-['Cinzel'] font-bold text-[#F2F7FF]">
                {activePlan ? activePlan.title : 'Adaptive 7-Day Training Planner'}
              </h2>
              <p className="text-xs text-[#94A8C7] max-w-2xl leading-relaxed">
                {activePlan
                  ? activePlan.rationale
                  : 'Builds a realistic weekly routine from your experience level, equipment, weekly cadence, and muscle balance.'}
              </p>
              {activePlan && (
                <p className="text-[11px] font-mono text-[#38D9F5]">
                  Source:{' '}
                  {activePlan.generatedBy === 'gemini_ai'
                    ? 'Gemini AI Personalized Coach'
                    : 'Rule-Based Deterministic Sports Engine'}
                  {activePlan.aiNotice ? ` · ${activePlan.aiNotice}` : ''}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={generatingPlan}
              onClick={() => void handleGeneratePlan()}
              className="lq-btn lq-btn-gold min-h-[44px] px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${generatingPlan ? 'animate-spin' : ''}`} />
              <span>{generatingPlan ? 'Building Plan...' : activePlan ? 'Regenerate Plan' : 'Generate 7-Day Plan'}</span>
            </button>
          </div>

          <div className="rounded-xl bg-[#070B1E] border border-[#1E3A63] px-4 py-3 text-xs text-[#94A8C7] flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
            <span>
              {activePlan?.safetyDisclaimer ||
                'Train with controlled form and stop immediately if you feel sharp pain, dizziness, or joint discomfort. Never train through pain.'}
            </span>
          </div>

          {!activePlan ? (
            <div className="lq-card rounded-2xl p-8 text-center space-y-3">
              <Calendar className="w-8 h-8 text-[#C084FC] mx-auto" />
              <p className="text-sm font-bold text-[#F2F7FF]">No active weekly training plan yet</p>
              <p className="text-xs text-[#94A8C7] max-w-md mx-auto">
                Click &ldquo;Generate 7-Day Plan&rdquo; above to create an equipment-matched weekly split with rest days and swap options.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activePlan.sessions.map(session => (
                <div
                  key={session.id}
                  className={`lq-card rounded-2xl p-5 space-y-3 border ${
                    session.status === 'completed'
                      ? 'border-[#10B981]/50'
                      : session.status === 'accepted'
                      ? 'border-[#38D9F5]/50'
                      : 'border-[#1E3A63]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono text-[#38D9F5] uppercase">
                        {session.dayLabel} · {session.dateKey} ·{' '}
                        {session.sessionType === 'rest'
                          ? 'Rest Day'
                          : session.sessionType === 'active_recovery'
                          ? 'Active Recovery'
                          : `${session.estimatedMinutes} min`}
                      </p>
                      <h3 className="text-sm font-bold text-[#F2F7FF] mt-0.5">{session.title}</h3>
                    </div>
                    <span
                      className={`text-[11px] font-mono uppercase font-bold ${
                        session.status === 'completed'
                          ? 'text-[#34D399]'
                          : session.status === 'accepted'
                          ? 'text-[#38D9F5]'
                          : session.status === 'skipped'
                          ? 'text-[#647A9E]'
                          : 'text-[#FBBF24]'
                      }`}
                    >
                      {session.status}
                    </span>
                  </div>

                  <p className="text-xs text-[#94A8C7]">{session.rationale}</p>

                  {session.exercises.length > 0 && (
                    <div className="divide-y divide-[#1E3A63]/70 border-t border-b border-[#1E3A63]/70">
                      {session.exercises.map(ex => (
                        <div key={ex.slotId} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-semibold text-[#F2F7FF]">{ex.exerciseName}</p>
                            <p className="font-mono text-[11px] text-[#94A8C7] tabular-nums">
                              {ex.targetSets} sets
                              {ex.targetReps ? ` · ${ex.targetReps} reps` : ''}
                              {ex.targetDurationSeconds
                                ? ` · ${formatDurationSeconds(ex.targetDurationSeconds)}`
                                : ''}{' '}
                              · Rest {ex.restSeconds}s
                            </p>
                            <p className="text-[11px] text-[#647A9E]">{ex.progressionNote}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setReplacingSlot({
                                planId: activePlan.id,
                                sessionId: session.id,
                                slotId: ex.slotId,
                                currentExerciseId: ex.exerciseId,
                              })
                            }
                            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#1E3A63] text-[11px] text-[#38D9F5] hover:bg-[#102440] shrink-0 cursor-pointer"
                          >
                            Replace
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Interactive Session Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {session.status !== 'completed' && session.sessionType !== 'rest' && (
                      <>
                        {session.status !== 'accepted' && (
                          <button
                            type="button"
                            onClick={() =>
                              void updatePlannedWorkoutSession({
                                planId: activePlan.id,
                                sessionId: session.id,
                                action: 'accept',
                              })
                            }
                            className="lq-btn lq-btn-secondary min-h-[38px] px-3 py-1.5 text-[11px] cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5 text-[#38D9F5]" />
                            <span>Accept</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await updatePlannedWorkoutSession({
                              planId: activePlan.id,
                              sessionId: session.id,
                              action: 'complete',
                            });
                            if (session.exercises[0]) {
                              openNewWorkoutModal(session.exercises[0].exerciseId);
                            }
                          }}
                          className="lq-btn lq-btn-primary min-h-[38px] px-3 py-1.5 text-[11px] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Complete &amp; Log</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updatePlannedWorkoutSession({
                              planId: activePlan.id,
                              sessionId: session.id,
                              action: 'skip',
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#1E3A63] text-[11px] text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer flex items-center gap-1"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                          <span>Skip</span>
                        </button>
                      </>
                    )}
                    <select
                      aria-label={`Move ${session.dayLabel} session`}
                      value={session.dayIndex}
                      onChange={e =>
                        void updatePlannedWorkoutSession({
                          planId: activePlan.id,
                          sessionId: session.id,
                          action: 'reschedule',
                          newDayIndex: Number(e.target.value),
                        })
                      }
                      className="lq-input px-2.5 py-1.5 text-[11px] ml-auto"
                    >
                      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, idx) => (
                        <option key={d} value={idx}>
                          Day: {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: PERSONAL RECORDS ENGINE ==================== */}
      {subTab === 'records' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                'all',
                'max_weight',
                'best_volume',
                'max_reps',
                'longest_duration',
                'longest_distance',
                'consistency_streak',
              ] as const
            ).map(metric => (
              <button
                key={metric}
                type="button"
                onClick={() => setRecordFilter(metric)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  recordFilter === metric
                    ? 'bg-[#F59E0B] text-[#061225] font-bold'
                    : 'bg-[#070B1E] border border-[#1E3A63] text-[#94A8C7] hover:text-[#F2F7FF]'
                }`}
              >
                {metric === 'all' ? `All (${personalRecords.length})` : METRIC_LABELS[metric]}
              </button>
            ))}
          </div>

          {filteredRecords.length === 0 ? (
            <div className="lq-card rounded-2xl p-8 text-center space-y-2">
              <Award className="w-8 h-8 text-[#FBBF24] mx-auto" />
              <p className="text-sm font-bold text-[#F2F7FF]">No personal records in this category yet</p>
              <p className="text-xs text-[#94A8C7]">
                Personal records are derived strictly from verified active workout telemetry without cross-metric mixing.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredRecords.map(pr => (
                <div key={pr.recordKey} className="lq-card-gold rounded-2xl p-5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono uppercase">
                    <span className="text-[#FBBF24] font-bold">{METRIC_LABELS[pr.metricType]}</span>
                    <span className="text-[#94A8C7]">
                      {new Date(pr.achievedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#F2F7FF]">{pr.exerciseName}</p>
                  <p className="text-2xl font-black font-mono text-[#FBBF24] tabular-nums">
                    {pr.displayValue}
                  </p>
                  {pr.previousValue !== null && pr.previousValue > 0 && (
                    <p className="text-[11px] text-[#34D399] font-mono tabular-nums">
                      Prior best: {pr.previousValue} {pr.unit}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {prTimeline.length > 0 && (
            <div className="lq-card rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#38D9F5]" />
                <span>Personal Record Breakthrough Timeline</span>
              </h3>
              <div className="divide-y divide-[#1E3A63] text-xs">
                {prTimeline.slice(0, 12).map(ev => (
                  <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#F2F7FF]">{ev.exerciseName}</span>
                      <span className="text-[#94A8C7]"> · {METRIC_LABELS[ev.metricType]}</span>
                    </div>
                    <div className="font-mono tabular-nums flex items-center gap-3">
                      <span className="text-[#FBBF24] font-bold">{ev.displayValue}</span>
                      <span className="text-[#647A9E] text-[11px]">
                        {new Date(ev.achievedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: INTELLIGENT FITNESS PROFILE ==================== */}
      {subTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="lq-card rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E3A63] pb-4">
            <div>
              <h2 className="text-base font-['Cinzel'] font-bold text-[#F2F7FF]">
                Intelligent Fitness Profile
              </h2>
              <p className="text-xs text-[#94A8C7] mt-0.5">
                LIFEQUEST adapts analytics units, Training Planner workouts, and AI Mentor coaching to these verified preferences.
              </p>
            </div>
            <button
              type="submit"
              disabled={profileSaving}
              className="lq-btn lq-btn-primary min-h-[44px] px-5 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileSaving ? 'Saving...' : 'Save Fitness Profile'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1.5 text-xs">
              <span className="text-[#94A8C7] font-semibold">Experience Level</span>
              <select
                value={expDraft}
                onChange={e => setExpDraft(e.target.value as ExperienceLevel)}
                className="lq-input w-full px-3 py-2.5"
              >
                <option value="beginner">Beginner (0–6 months)</option>
                <option value="intermediate">Intermediate (6–24 months)</option>
                <option value="experienced">Experienced (2+ years)</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="text-[#94A8C7] font-semibold">Target Workouts / Week</span>
              <input
                type="number"
                min={1}
                max={7}
                value={freqDraft}
                onChange={e => setFreqDraft(Math.min(7, Math.max(1, Number(e.target.value || 1))))}
                className="lq-input w-full px-3 py-2.5 font-mono"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="text-[#94A8C7] font-semibold">Target Session Duration (min)</span>
              <input
                type="number"
                min={10}
                max={180}
                value={durDraft}
                onChange={e => setDurDraft(Math.min(180, Math.max(10, Number(e.target.value || 10))))}
                className="lq-input w-full px-3 py-2.5 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1.5 text-xs">
              <span className="text-[#94A8C7] font-semibold">Weight Display Unit</span>
              <select
                value={weightUnitDraft}
                onChange={e => setWeightUnitDraft(e.target.value as 'kg' | 'lbs')}
                className="lq-input w-full px-3 py-2.5"
              >
                <option value="kg">Kilograms (kg)</option>
                <option value="lbs">Pounds (lbs)</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="text-[#94A8C7] font-semibold">Distance Display Unit</span>
              <select
                value={distUnitDraft}
                onChange={e => setDistUnitDraft(e.target.value as 'km' | 'mi')}
                className="lq-input w-full px-3 py-2.5"
              >
                <option value="km">Kilometers (km)</option>
                <option value="mi">Miles (mi)</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="text-[#94A8C7] font-semibold">Recovery Preference</span>
              <select
                value={recPrefDraft}
                onChange={e => setRecPrefDraft(e.target.value as FitnessRecoveryPreference)}
                className="lq-input w-full px-3 py-2.5"
              >
                <option value="gentle">Gentle (extra recovery spacing)</option>
                <option value="balanced">Balanced (standard progression)</option>
                <option value="high_readiness">High Readiness (higher frequency)</option>
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#94A8C7]">Training Goals (Multi-select)</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FITNESS_GOAL_LABELS) as FitnessGoalType[]).map(g => {
                const active = goalsDraft.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => toggleGoal(g)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer border ${
                      active
                        ? 'bg-[#8B5CF6]/25 border-[#A855F7] text-[#F2F7FF]'
                        : 'bg-[#061225] border-[#1E3A63] text-[#94A8C7]'
                    }`}
                  >
                    {FITNESS_GOAL_LABELS[g]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#94A8C7]">Preferred Exercise Modalities</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FITNESS_CATEGORY_LABELS) as FitnessExerciseCategory[]).map(c => {
                const active = catsDraft.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCategory(c)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer border ${
                      active
                        ? 'bg-[#1677FF]/25 border-[#38D9F5] text-[#F2F7FF]'
                        : 'bg-[#061225] border-[#1E3A63] text-[#94A8C7]'
                    }`}
                  >
                    {FITNESS_CATEGORY_LABELS[c]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#94A8C7]">Available Equipment</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FITNESS_EQUIPMENT_LABELS) as FitnessEquipmentTag[]).map(eq => {
                const active = equipDraft.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquipment(eq)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer border ${
                      active
                        ? 'bg-[#10B981]/20 border-[#10B981] text-[#34D399]'
                        : 'bg-[#061225] border-[#1E3A63] text-[#94A8C7]'
                    }`}
                  >
                    {FITNESS_EQUIPMENT_LABELS[eq]}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1.5 text-xs">
            <span className="text-[#94A8C7] font-semibold">
              Injuries, Soreness, or Movement Limitations (Optional)
            </span>
            <textarea
              rows={2}
              value={injuriesDraft}
              onChange={e => setInjuriesDraft(e.target.value)}
              placeholder="e.g., Avoid heavy overhead presses due to left shoulder sensitivity"
              className="lq-input w-full px-3 py-2.5"
            />
          </label>
        </form>
      )}

      {/* ==================== MODAL: LOG OR EDIT WORKOUT ==================== */}
      <RpgModalWrapper
        isOpen={loggerOpen}
        onClose={() => setLoggerOpen(false)}
        panelClassName="w-full max-w-2xl"
      >
        <form
          onSubmit={handleSubmitWorkout}
          className="lq-card rounded-2xl p-6 space-y-4 max-h-[88vh] overflow-y-auto"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#1E3A63] pb-3">
            <div>
              <h3 className="text-lg font-['Cinzel'] font-bold text-[#F2F7FF]">
                {editingWorkout ? 'Edit Structured Workout' : 'Log Structured Workout'}
              </h3>
              <p className="text-[11px] text-[#94A8C7]">
                Tracks analytics, sets, weights, and personal records. (XP &amp; Gold remain earned strictly through Aether Vision.)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLoggerOpen(false)}
              className="p-2 rounded-lg text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer"
              aria-label="Close workout modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[#94A8C7] font-semibold">Filter Exercise Catalog</span>
              <input
                type="text"
                value={exSearch}
                onChange={e => setExSearch(e.target.value)}
                placeholder="Search bench, squat, plank, running..."
                className="lq-input w-full px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#94A8C7] font-semibold">Exercise</span>
              <select
                value={selectedExId}
                onChange={e => {
                  const nextId = e.target.value;
                  setSelectedExId(nextId);
                  const meta = getCatalogExerciseById(nextId);
                  if (meta && !editingWorkout) {
                    setFormSets(
                      meta.supportsReps
                        ? [
                            { reps: '10', weight: meta.supportsWeight ? '40' : '0', restSeconds: '60', rpe: '7.5' },
                            { reps: '10', weight: meta.supportsWeight ? '40' : '0', restSeconds: '60', rpe: '8' },
                          ]
                        : []
                    );
                  }
                }}
                className="lq-input w-full px-3 py-2"
              >
                {filteredCatalog.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({FITNESS_CATEGORY_LABELS[item.category]})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#94A8C7] font-semibold">Custom Title (Optional)</span>
              <input
                type="text"
                value={customExName}
                onChange={e => setCustomExName(e.target.value)}
                placeholder={activeExMeta.name}
                className="lq-input w-full px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#94A8C7] font-semibold">Performed Date &amp; Time</span>
              <input
                type="datetime-local"
                value={performedDateInput}
                onChange={e => setPerformedDateInput(e.target.value)}
                className="lq-input w-full px-3 py-2 font-mono"
              />
            </label>
          </div>

          {!activeExMeta.supportsWeight && activeExMeta.supportsReps && (
            <p className="text-[11px] text-[#38D9F5] bg-[#070B1E] border border-[#1E3A63] rounded-lg px-3 py-2">
              Bodyweight exercise — tracked by sets &amp; reps without fabricated weight volume.
            </p>
          )}

          {/* Set Rows for Strength / Bodyweight */}
          {activeExMeta.supportsReps && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F2F7FF]">
                  Sets ({formSets.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFormSets(prev => [
                      ...prev,
                      prev[prev.length - 1] || { reps: '10', weight: '0', restSeconds: '60', rpe: '8' },
                    ])
                  }
                  className="text-xs font-bold text-[#38D9F5] hover:underline cursor-pointer"
                >
                  + Add Set
                </button>
              </div>
              <div className="space-y-2">
                {formSets.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-[#061225] border border-[#1E3A63] rounded-xl p-2 text-xs"
                  >
                    <span className="col-span-2 font-mono text-[#94A8C7] pl-1">#{idx + 1}</span>
                    <label className="col-span-3">
                      <span className="block text-[10px] text-[#647A9E]">Reps</span>
                      <input
                        type="number"
                        min={0}
                        value={row.reps}
                        onChange={e =>
                          setFormSets(prev =>
                            prev.map((r, i) => (i === idx ? { ...r, reps: e.target.value } : r))
                          )
                        }
                        className="lq-input w-full px-2 py-1 font-mono"
                      />
                    </label>
                    {activeExMeta.supportsWeight && (
                      <label className="col-span-3">
                        <span className="block text-[10px] text-[#647A9E]">Weight ({weightUnit})</span>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={row.weight}
                          onChange={e =>
                            setFormSets(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, weight: e.target.value } : r))
                            )
                          }
                          className="lq-input w-full px-2 py-1 font-mono"
                        />
                      </label>
                    )}
                    <label className={activeExMeta.supportsWeight ? 'col-span-3' : 'col-span-5'}>
                      <span className="block text-[10px] text-[#647A9E]">Rest (s)</span>
                      <input
                        type="number"
                        min={0}
                        value={row.restSeconds}
                        onChange={e =>
                          setFormSets(prev =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, restSeconds: e.target.value } : r
                            )
                          )
                        }
                        className="lq-input w-full px-2 py-1 font-mono"
                      />
                    </label>
                    {formSets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setFormSets(prev => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-[#FB7185] hover:text-[#F43F5E] cursor-pointer text-center"
                        aria-label={`Remove set ${idx + 1}`}
                      >
                        <X className="w-3.5 h-3.5 mx-auto" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Duration & Distance */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#94A8C7] font-semibold">Duration (min)</span>
              <input
                type="number"
                min={0}
                value={durationMinutesInput}
                onChange={e => setDurationMinutesInput(e.target.value)}
                className="lq-input w-full px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#94A8C7] font-semibold">Extra Seconds</span>
              <input
                type="number"
                min={0}
                max={59}
                value={durationSecondsExtra}
                onChange={e => setDurationSecondsExtra(e.target.value)}
                className="lq-input w-full px-3 py-2 font-mono"
              />
            </label>
            {activeExMeta.supportsDistance && (
              <label className="space-y-1">
                <span className="text-[#94A8C7] font-semibold">Distance ({distanceUnit})</span>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={distanceInput}
                  onChange={e => setDistanceInput(e.target.value)}
                  className="lq-input w-full px-3 py-2 font-mono"
                />
              </label>
            )}
            <label className="space-y-1">
              <span className="text-[#94A8C7] font-semibold">Session RPE (1-10)</span>
              <input
                type="number"
                min={1}
                max={10}
                step="0.5"
                value={overallRpe}
                onChange={e => setOverallRpe(e.target.value)}
                className="lq-input w-full px-3 py-2 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#94A8C7] font-semibold">Completion Status</span>
              <select
                value={statusInput}
                onChange={e => setStatusInput(e.target.value as StructuredWorkoutStatus)}
                className="lq-input w-full px-3 py-2"
              >
                <option value="completed">Completed</option>
                <option value="partial">Partial Session</option>
                <option value="skipped">Skipped</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[#94A8C7] font-semibold">Session Notes</span>
              <input
                type="text"
                value={notesInput}
                onChange={e => setNotesInput(e.target.value)}
                placeholder="Form cues, energy level, equipment notes..."
                className="lq-input w-full px-3 py-2"
              />
            </label>
          </div>

          {editingWorkout && (
            <label className="block space-y-1 text-xs">
              <span className="text-[#FBBF24] font-semibold">
                Reason for Edit (Recorded in Immutable Audit Trail)
              </span>
              <input
                type="text"
                value={editReason}
                onChange={e => setEditReason(e.target.value)}
                placeholder="e.g., Corrected weight typo from 500 to 80 kg"
                className="lq-input w-full px-3 py-2"
              />
            </label>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-[#1E3A63]">
            <button
              type="button"
              onClick={() => setLoggerOpen(false)}
              className="lq-btn lq-btn-secondary min-h-[42px] px-4 py-2 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingWorkout}
              className="lq-btn lq-btn-primary min-h-[42px] px-5 py-2 text-xs cursor-pointer disabled:opacity-50"
            >
              <Dumbbell className="w-4 h-4" />
              <span>
                {submittingWorkout
                  ? 'Saving...'
                  : editingWorkout
                  ? 'Save Edit & Recalculate'
                  : 'Save Workout'}
              </span>
            </button>
          </div>
        </form>
      </RpgModalWrapper>

      {/* ==================== MODAL: WORKOUT AUDIT TRAIL ==================== */}
      <RpgModalWrapper
        isOpen={Boolean(auditModalWorkout)}
        onClose={() => setAuditModalWorkout(null)}
        panelClassName="w-full max-w-xl"
      >
        {auditModalWorkout && (
          <div className="lq-card rounded-2xl p-6 space-y-4 max-h-[82vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#1E3A63] pb-3">
              <div>
                <h3 className="text-base font-['Cinzel'] font-bold text-[#F2F7FF]">
                  Immutable Audit Trail · {auditModalWorkout.exerciseName}
                </h3>
                <p className="text-[11px] font-mono text-[#94A8C7]">
                  Workout ID: {auditModalWorkout.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuditModalWorkout(null)}
                className="p-1.5 text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {auditLoading ? (
              <p className="text-xs text-[#94A8C7] py-4">Loading audit trail...</p>
            ) : auditLogs.length === 0 ? (
              <p className="text-xs text-[#94A8C7] py-4">No audit events recorded.</p>
            ) : (
              <div className="divide-y divide-[#1E3A63] text-xs">
                {auditLogs.map(log => (
                  <div key={log.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between font-mono">
                      <span className="uppercase font-bold text-[#38D9F5]">{log.action}</span>
                      <span className="text-[#647A9E]">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-[#F2F7FF]">{log.editReason}</p>
                    {log.previousSnapshot && log.newSnapshot && (
                      <p className="text-[11px] font-mono text-[#94A8C7] tabular-nums">
                        {log.previousSnapshot.maxWeightKg || 0}kg / {log.previousSnapshot.totalReps || 0} reps →{' '}
                        {log.newSnapshot.maxWeightKg || 0}kg / {log.newSnapshot.totalReps || 0} reps
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </RpgModalWrapper>

      {/* ==================== MODAL: REPLACE PLANNED EXERCISE ==================== */}
      <RpgModalWrapper
        isOpen={Boolean(replacingSlot)}
        onClose={() => setReplacingSlot(null)}
        panelClassName="w-full max-w-md"
      >
        {replacingSlot && (
          <div className="lq-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-['Cinzel'] font-bold text-[#F2F7FF]">
                Swap Exercise
              </h3>
              <button
                type="button"
                onClick={() => setReplacingSlot(null)}
                className="p-1.5 text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#94A8C7]">
              Filtered to exercises compatible with your configured equipment.
            </p>
            <div className="space-y-1.5 max-h-72 overflow-y-auto divide-y divide-[#1E3A63]/50">
              {FITNESS_EXERCISE_CATALOG.filter(
                ex =>
                  ex.id !== replacingSlot.currentExerciseId &&
                  isExerciseAvailableForEquipment(ex, equipDraft)
              ).map(ex => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={async () => {
                    await updatePlannedWorkoutSession({
                      planId: replacingSlot.planId,
                      sessionId: replacingSlot.sessionId,
                      action: 'replace_exercise',
                      slotId: replacingSlot.slotId,
                      newExerciseId: ex.id,
                    });
                    setReplacingSlot(null);
                  }}
                  className="w-full text-left py-2.5 px-2 hover:bg-[#102440] rounded-lg flex items-center justify-between text-xs cursor-pointer"
                >
                  <span className="font-semibold text-[#F2F7FF]">{ex.name}</span>
                  <span className="text-[11px] text-[#38D9F5]">
                    {FITNESS_CATEGORY_LABELS[ex.category]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </RpgModalWrapper>
    </div>
  );
};
