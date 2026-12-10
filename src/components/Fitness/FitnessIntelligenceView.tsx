import React, { useEffect, useMemo, useState } from 'react';
import { useGame } from '../../context/GameContext';
import {
  FITNESS_CATEGORY_LABELS,
  FITNESS_EQUIPMENT_LABELS,
  FITNESS_EXERCISE_CATALOG,
  FITNESS_GOAL_LABELS,
  FITNESS_MUSCLE_LABELS,
  getCatalogExerciseById,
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
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Edit3,
  Flame,
  History,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Wind,
  X,
} from 'lucide-react';

type FitnessMainTab = 'today' | 'progress' | 'coach';

const FITNESS_TABS: Array<{
  id: FitnessMainTab;
  label: string;
  subtitle: string;
}> = [
  { id: 'today', label: "Today's Training", subtitle: 'Daily workout & 1-click log' },
  { id: 'progress', label: 'My Progress', subtitle: 'Attributes, gains & history' },
  { id: 'coach', label: 'AI Coach', subtitle: 'Personalized Gemini guidance' },
];

const METRIC_LABELS: Record<FitnessPrMetricType, string> = {
  max_weight: 'Max Weight',
  best_volume: 'Best Volume',
  max_reps: 'Max Reps',
  longest_duration: 'Longest Duration',
  longest_distance: 'Longest Distance',
  consistency_streak: 'Streak Milestone',
};

const QUICK_COACH_PROMPTS = [
  'Explain today’s recommended exercises step by step for proper form.',
  'Analyze my weekly strength, endurance, and consistency progress.',
  'Give me a beginner-friendly 20-minute alternative for low-energy days.',
  'How should I pace my recovery based on my recent workouts?',
];

export const FitnessIntelligenceView: React.FC = () => {
  const {
    user,
    stats,
    skillTreeState,
    fitnessIntelState,
    fitnessIntelLoading,
    fitnessTimeframe,
    refreshFitnessIntelligence,
    refreshSkillTreeState,
    saveFitnessProfile,
    logStructuredWorkout,
    editStructuredWorkout,
    deleteStructuredWorkout,
    fetchWorkoutAuditTrail,
    generateFitnessTrainingPlan,
    updatePlannedWorkoutSession,
    mentorMessages,
    mentorQuests,
    mentorWorkoutRec,
    mentorProgressAnalysis,
    mentorDailyGuidance,
    mentorLoading,
    mentorError,
    refreshAiMentorState,
    sendAiMentorMessage,
    requestMentorWorkoutRecommendation,
    requestMentorProgressAnalysis,
    requestMentorDailyGuidance,
    acceptMentorQuest,
    setActiveTab,
  } = useGame();

  const [activeSubTab, setActiveSubTab] = useState<FitnessMainTab>('today');
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [showPreferences, setShowPreferences] = useState(false);
  const [completingToday, setCompletingToday] = useState(false);
  const [todayCompletedIds, setTodayCompletedIds] = useState<Record<string, boolean>>({});
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [dailyMetricView, setDailyMetricView] = useState<'duration' | 'volume' | 'reps'>('duration');
  const [coachInput, setCoachInput] = useState('');
  const [questFeedback, setQuestFeedback] = useState<string | null>(null);

  // --- Logger Modal State ---
  const [loggerOpen, setLoggerOpen] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<StructuredWorkoutEntry | null>(null);
  const [editReason, setEditReason] = useState('');
  const [exSearch, setExSearch] = useState('');
  const [selectedExId, setSelectedExId] = useState<string>('pushup');
  const [customExName, setCustomExName] = useState('');
  const [formSets, setFormSets] = useState<
    Array<{ reps: string; weight: string; restSeconds: string; rpe: string }>
  >([
    { reps: '10', weight: '0', restSeconds: '60', rpe: '7.5' },
    { reps: '10', weight: '0', restSeconds: '60', rpe: '8' },
    { reps: '10', weight: '0', restSeconds: '60', rpe: '8' },
  ]);
  const [durationMinutesInput, setDurationMinutesInput] = useState('20');
  const [durationSecondsExtra, setDurationSecondsExtra] = useState('0');
  const [distanceInput, setDistanceInput] = useState('0');
  const [overallRpe, setOverallRpe] = useState('7.5');
  const [notesInput, setNotesInput] = useState('');
  const [statusInput, setStatusInput] = useState<StructuredWorkoutStatus>('completed');
  const [performedDateInput, setPerformedDateInput] = useState('');
  const [submittingWorkout, setSubmittingWorkout] = useState(false);

  // --- Audit Trail Modal State ---
  const [auditModalWorkout, setAuditModalWorkout] = useState<StructuredWorkoutEntry | null>(null);
  const [auditLogs, setAuditLogs] = useState<WorkoutAuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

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
    if (user?.id) {
      if (!fitnessIntelState && !fitnessIntelLoading) {
        void refreshFitnessIntelligence('30d');
      }
      if (!mentorWorkoutRec && !mentorLoading) {
        void requestMentorWorkoutRecommendation();
      }
      void refreshSkillTreeState();
    }
  }, [user?.id]);

  useEffect(() => {
    if (activeSubTab === 'coach' && user?.id) {
      void refreshAiMentorState();
    }
  }, [activeSubTab, user?.id]);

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
  const activePlan = fitnessIntelState?.activePlan || null;
  const unified = skillTreeState.unifiedAttributes;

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
    setTimeout(() => setBannerMsg(prev => (prev?.text === text ? null : prev)), 5000);
  };

  // Pick today's planned session if user has an active weekly plan
  const todayPlanSession = useMemo(() => {
    if (!activePlan?.sessions?.length) return null;
    const jsDay = new Date().getDay(); // 0=Sun..6=Sat -> map to 0=Mon..6=Sun
    const dayIdx = jsDay === 0 ? 6 : jsDay - 1;
    return (
      activePlan.sessions.find(s => s.dayIndex === dayIdx) ||
      activePlan.sessions.find(s => s.sessionType === 'training' && s.status !== 'completed') ||
      activePlan.sessions[0]
    );
  }, [activePlan]);

  // Unified beginner-friendly exercise list for Today's Training
  const todayExercises = useMemo(() => {
    if (mentorWorkoutRec?.exercises?.length) {
      return mentorWorkoutRec.exercises.map(ex => {
        const meta = getCatalogExerciseById(ex.exerciseId);
        return {
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName || meta?.name || 'Recommended Exercise',
          sets: ex.sets || 3,
          repsLabel: ex.repsOrDuration || '10 reps',
          restSeconds: ex.restSeconds || 60,
          cue: ex.whyChosen,
          howTo: meta?.description || ex.suggestedLoadNote,
          supportsReps: meta?.supportsReps ?? true,
          supportsWeight: meta?.supportsWeight ?? false,
          supportsDuration: meta?.supportsDuration ?? false,
        };
      });
    }
    if (todayPlanSession?.exercises?.length) {
      return todayPlanSession.exercises.map(ex => {
        const meta = getCatalogExerciseById(ex.exerciseId);
        return {
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          sets: ex.targetSets || 3,
          repsLabel: ex.targetReps
            ? `${ex.targetReps} reps`
            : ex.targetDurationSeconds
            ? formatDurationSeconds(ex.targetDurationSeconds)
            : '10 reps',
          restSeconds: ex.restSeconds || 60,
          cue: ex.progressionNote,
          howTo: meta?.description || 'Perform each repetition slowly with steady breathing.',
          supportsReps: meta?.supportsReps ?? true,
          supportsWeight: meta?.supportsWeight ?? false,
          supportsDuration: meta?.supportsDuration ?? false,
        };
      });
    }
    return [
      {
        exerciseId: 'squat',
        exerciseName: 'Bodyweight Squat',
        sets: 3,
        repsLabel: '12 reps',
        restSeconds: 60,
        cue: 'Builds lower-body Strength & Endurance with zero equipment.',
        howTo:
          'Stand shoulder-width apart, keep your chest tall, sit back until thighs are comfortable, and drive smoothly through your heels.',
        supportsReps: true,
        supportsWeight: false,
        supportsDuration: false,
      },
      {
        exerciseId: 'pushup',
        exerciseName: 'Controlled Push-up (or Knee Push-up)',
        sets: 3,
        repsLabel: '8-12 reps',
        restSeconds: 60,
        cue: 'Strengthens chest, shoulders, and core bracing.',
        howTo:
          'Keep a straight line from shoulders to heels (or knees for beginners), lower slowly for 2 seconds, and press back up evenly.',
        supportsReps: true,
        supportsWeight: false,
        supportsDuration: false,
      },
      {
        exerciseId: 'plank',
        exerciseName: 'Forearm Plank',
        sets: 3,
        repsLabel: '30-45 sec hold',
        restSeconds: 45,
        cue: 'Trains posture, core stability, and Discipline.',
        howTo:
          'Rest on forearms directly beneath your shoulders, squeeze glutes and abs gently, and breathe steadily without sagging your hips.',
        supportsReps: false,
        supportsWeight: false,
        supportsDuration: true,
      },
    ];
  }, [mentorWorkoutRec, todayPlanSession]);

  const handleCompleteSingleRecommendedExercise = async (ex: (typeof todayExercises)[number]) => {
    if (completingToday) return;
    setCompletingToday(true);
    try {
      const parsedReps = Number.parseInt(ex.repsLabel, 10);
      const repsNum = Number.isFinite(parsedReps) && parsedReps > 0 ? parsedReps : 10;
      const setsPayload: StructuredWorkoutSet[] = ex.supportsReps
        ? Array.from({ length: Math.max(1, ex.sets) }, (_, i) => ({
            setNumber: i + 1,
            reps: repsNum,
            weightKg: 0,
            restSeconds: ex.restSeconds,
            completed: true,
          }))
        : [];
      const res = await logStructuredWorkout({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        sets: setsPayload,
        durationSeconds: ex.supportsDuration ? Math.max(60, ex.sets * 45) : Math.max(180, ex.sets * 90),
        restSeconds: ex.restSeconds,
        rpe: 7,
        notes: "Completed from Today's Training",
        status: 'completed',
      });
      if (res.success) {
        setTodayCompletedIds(prev => ({ ...prev, [ex.exerciseId]: true }));
        await refreshSkillTreeState();
        showToastNotice(
          'success',
          `Logged "${ex.exerciseName}"! Your Strength, Endurance, and Progress stats have updated.`
        );
      } else {
        showToastNotice('error', res.error || 'Could not log exercise right now.');
      }
    } finally {
      setCompletingToday(false);
    }
  };

  const handleCompleteFullTodayWorkout = async () => {
    if (completingToday || todayExercises.length === 0) return;
    setCompletingToday(true);
    try {
      let loggedCount = 0;
      for (const ex of todayExercises) {
        if (todayCompletedIds[ex.exerciseId]) continue;
        const parsedReps = Number.parseInt(ex.repsLabel, 10);
        const repsNum = Number.isFinite(parsedReps) && parsedReps > 0 ? parsedReps : 10;
        const setsPayload: StructuredWorkoutSet[] = ex.supportsReps
          ? Array.from({ length: Math.max(1, ex.sets) }, (_, i) => ({
              setNumber: i + 1,
              reps: repsNum,
              weightKg: 0,
              restSeconds: ex.restSeconds,
              completed: true,
            }))
          : [];
        const res = await logStructuredWorkout({
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          sets: setsPayload,
          durationSeconds: ex.supportsDuration ? Math.max(60, ex.sets * 45) : Math.max(240, ex.sets * 120),
          restSeconds: ex.restSeconds,
          rpe: 7.5,
          notes: "Completed full Today's Training session",
          status: 'completed',
        });
        if (res.success) {
          loggedCount += 1;
          setTodayCompletedIds(prev => ({ ...prev, [ex.exerciseId]: true }));
        }
      }

      if (activePlan && todayPlanSession && todayPlanSession.status !== 'completed') {
        await updatePlannedWorkoutSession({
          planId: activePlan.id,
          sessionId: todayPlanSession.id,
          action: 'complete',
        });
      }

      await Promise.all([refreshSkillTreeState(), refreshFitnessIntelligence(fitnessTimeframe)]);
      showToastNotice(
        'success',
        loggedCount > 0
          ? `Session complete! Logged ${loggedCount} exercise${loggedCount === 1 ? '' : 's'} and synced attributes.`
          : 'Today’s exercises are already logged!'
      );
    } finally {
      setCompletingToday(false);
    }
  };

  const openNewWorkoutModal = (presetExId?: string) => {
    const exId = presetExId || 'pushup';
    const meta = getCatalogExerciseById(exId) || FITNESS_EXERCISE_CATALOG[0];
    setEditingWorkout(null);
    setEditReason('');
    setSelectedExId(meta.id);
    setCustomExName('');
    setExSearch('');
    setFormSets(
      meta.supportsReps
        ? [
            { reps: '10', weight: meta.supportsWeight ? '20' : '0', restSeconds: '60', rpe: '7.5' },
            { reps: '10', weight: meta.supportsWeight ? '20' : '0', restSeconds: '60', rpe: '8' },
            { reps: '10', weight: meta.supportsWeight ? '20' : '0', restSeconds: '60', rpe: '8' },
          ]
        : []
    );
    setDurationMinutesInput(meta.id === 'plank' ? '2' : '20');
    setDurationSecondsExtra('0');
    setDistanceInput(meta.supportsDistance ? '2.5' : '0');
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
            'Workout updated and your analytics, personal records, and audit log have recalculated.'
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
            showToastNotice('success', 'Workout saved and attribute XP synchronized.');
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
      setAuditLogs(res.ok && res.logs ? res.logs : []);
    } finally {
      setAuditLoading(false);
    }
  };

  const handleDeleteWorkout = async (w: StructuredWorkoutEntry) => {
    const res = await deleteStructuredWorkout(w.id, 'Deleted from workout log');
    if (res.success) {
      showToastNotice('success', `Removed "${w.exerciseName}" and updated analytics.`);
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
        setShowPreferences(false);
        showToastNotice('success', 'Training preferences saved! Updating today’s recommendation.');
        void requestMentorWorkoutRecommendation();
      } else {
        showToastNotice('error', res.error || 'Could not save preferences.');
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handleGenerateWeeklyPlan = async () => {
    if (generatingPlan) return;
    setGeneratingPlan(true);
    try {
      const res = await generateFitnessTrainingPlan();
      if (res.success && res.plan) {
        showToastNotice('success', 'Weekly schedule updated to match your goals and equipment.');
      } else {
        showToastNotice('error', res.error || 'Could not build weekly schedule.');
      }
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleSendCoachPrompt = async (promptText?: string) => {
    const clean = (promptText ?? coachInput).trim();
    if (!clean || mentorLoading) return;
    if (!promptText) setCoachInput('');
    await sendAiMentorMessage(clean);
  };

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

  const strengthXp = unified?.strength ?? skillTreeState.attributes.strength.xp ?? 0;
  const enduranceXp = unified?.endurance ?? skillTreeState.attributes.endurance.xp ?? 0;
  const disciplineXp = unified?.discipline ?? skillTreeState.attributes.discipline.xp ?? 0;
  const consistencyPct =
    unified?.consistencyScorePct ??
    Math.min(100, Math.round(((analytics?.weeklySummary.activeDaysCount || 0) / Math.max(1, profile?.targetWeeklyFrequency || 3)) * 100));

  const coreAttributeCards = [
    {
      id: 'strength',
      label: 'Strength',
      valueText: `${strengthXp} XP`,
      levelLabel: `Lv.${unified?.strengthLevel ?? skillTreeState.attributes.strength.level ?? 1}`,
      pct: skillTreeState.attributes.strength.progressPercent,
      subtitle: 'Weighted lifts, bodyweight squats, push-ups & resistance training',
      accent: 'from-[#F59E0B] to-[#D97706]',
      textAccent: 'text-[#FBBF24]',
      icon: Dumbbell,
    },
    {
      id: 'endurance',
      label: 'Endurance',
      valueText: `${enduranceXp} XP`,
      levelLabel: `Lv.${unified?.enduranceLevel ?? skillTreeState.attributes.endurance.level ?? 1}`,
      pct: skillTreeState.attributes.endurance.progressPercent,
      subtitle: 'Cardio pace, stamina intervals, distance & sustained conditioning',
      accent: 'from-[#38D9F5] to-[#1677FF]',
      textAccent: 'text-[#38D9F5]',
      icon: Wind,
    },
    {
      id: 'discipline',
      label: 'Discipline',
      valueText: `${disciplineXp} XP`,
      levelLabel: `Lv.${unified?.disciplineLevel ?? skillTreeState.attributes.discipline.level ?? 1}`,
      pct: skillTreeState.attributes.discipline.progressPercent,
      subtitle: 'Completed daily habits, quests & structured follow-through',
      accent: 'from-[#A855F7] to-[#7C3AED]',
      textAccent: 'text-[#C084FC]',
      icon: Target,
    },
    {
      id: 'consistency',
      label: 'Consistency',
      valueText: `${consistencyPct}%`,
      levelLabel: `${Math.max(stats.currentStreak, analytics?.currentStreakDays || 0)}d streak`,
      pct: consistencyPct,
      subtitle: 'Active training days over the past 30 days & unbroken streaks',
      accent: 'from-[#10B981] to-[#059669]',
      textAccent: 'text-[#34D399]',
      icon: Flame,
    },
  ];

  const weeklySessionDelta =
    (analytics?.weeklySummary.workoutCount || 0) -
    (analytics?.previousWeeklySummary?.workoutCount || 0);

  return (
    <div className="space-y-6 pb-14 max-w-[1320px] mx-auto">
      {/* Header Banner */}
      <FeatureBanner themeId="fitness">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#070B1E] border border-[#A855F7]/50 flex items-center justify-center shrink-0">
              <Activity className="w-6 h-6 text-[#FBBF24]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#FBBF24] font-semibold uppercase tracking-widest">
                <span className="font-['Cinzel']">Fitness Intelligence</span>
                <span className="text-[#647A9E]" aria-hidden="true">·</span>
                <span className="text-[#94A8C7] normal-case tracking-normal font-medium font-mono tabular-nums">
                  {analytics?.totalWorkouts || workouts.length} workouts · {Math.max(stats.currentStreak, analytics?.currentStreakDays || 0)}d streak
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-['Cinzel'] text-[#F2F7FF] mt-0.5">
                Your Daily Fitness Companion
              </h1>
              <p className="text-xs sm:text-sm text-[#94A8C7] max-w-2xl mt-1 leading-relaxed">
                Clear guidance for today, honest progress across Strength, Endurance, Discipline, and Consistency, plus on-demand AI coaching.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openNewWorkoutModal()}
              className="lq-btn lq-btn-gold min-h-[44px] px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log Custom Workout</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vision-training')}
              className="lq-btn lq-btn-secondary min-h-[44px] px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-[#C084FC]" />
              <span>Camera Tracking</span>
            </button>
          </div>
        </div>

        {/* Clean 3-Tab Switcher */}
        <div className="mt-5 pt-4 border-t border-[#A855F7]/25 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {FITNESS_TABS.map(tab => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`min-h-[54px] px-4 py-2.5 rounded-xl text-left transition-all cursor-pointer border ${
                  active
                    ? 'bg-gradient-to-r from-[#7C3AED]/30 via-[#A855F7]/20 to-[#F59E0B]/15 border-[#F59E0B]/65 text-[#F2F7FF] shadow-[0_8px_24px_-10px_rgba(245,158,11,0.45)]'
                    : 'bg-[#070B1E]/65 border-[#1E3A63] text-[#94A8C7] hover:text-[#F2F7FF] hover:border-[#A855F7]/45'
                }`}
              >
                <div className="text-xs sm:text-sm font-['Cinzel'] font-bold flex items-center justify-between gap-2">
                  <span>{tab.label}</span>
                  {active && <span className="w-2 h-2 rounded-full bg-[#FBBF24]" />}
                </div>
                <p className="text-[11px] text-[#94A8C7] mt-0.5 truncate">{tab.subtitle}</p>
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

      {/* ==================== TAB 1: TODAY'S TRAINING ==================== */}
      {activeSubTab === 'today' && (
        <div className="space-y-6">
          {/* Today's Action Card */}
          <div className="lq-card rounded-2xl p-6 space-y-5 border border-[#A855F7]/35">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1E3A63] pb-4">
              <div className="space-y-1">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#FBBF24] font-bold">
                  Recommended For You Today ·{' '}
                  {mentorWorkoutRec?.estimatedMinutes || profile?.targetSessionMinutes || 25} min
                </span>
                <h2 className="text-xl font-['Cinzel'] font-bold text-[#F2F7FF]">
                  {mentorWorkoutRec?.title ||
                    todayPlanSession?.title ||
                    'Balanced Starter Strength & Core Session'}
                </h2>
                <p className="text-xs sm:text-sm text-[#94A8C7] max-w-2xl leading-relaxed">
                  {mentorWorkoutRec?.rationale ||
                    todayPlanSession?.rationale ||
                    'Designed for steady progress without joint strain. Complete the exercises below at your own pace.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={mentorLoading}
                  onClick={() => void requestMentorWorkoutRecommendation()}
                  className="lq-btn lq-btn-secondary min-h-[42px] px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${mentorLoading ? 'animate-spin' : ''}`} />
                  <span>{mentorLoading ? 'Refreshing...' : 'Refresh Plan'}</span>
                </button>
                <button
                  type="button"
                  disabled={completingToday}
                  onClick={() => void handleCompleteFullTodayWorkout()}
                  className="lq-btn lq-btn-gold min-h-[42px] px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{completingToday ? 'Saving...' : "Complete Today's Workout"}</span>
                </button>
              </div>
            </div>

            {/* Warmup & Form Reminder */}
            <div className="rounded-xl bg-[#070B1E] border border-[#1E3A63] px-4 py-3 text-xs text-[#94A8C7] flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-[#F2F7FF] font-semibold">Quick Beginner Warm-up (3 minutes)</p>
                <p>
                  {mentorWorkoutRec?.warmup?.length
                    ? mentorWorkoutRec.warmup.join(' · ')
                    : 'Roll shoulders backward 10 times, march in place for 60 seconds, and take 3 slow deep breaths before your first set.'}
                </p>
              </div>
            </div>

            {/* Step-by-Step Exercises */}
            <div className="space-y-3">
              {todayExercises.map((ex, idx) => {
                const done = Boolean(todayCompletedIds[ex.exerciseId]);
                return (
                  <div
                    key={`${ex.exerciseId}-${idx}`}
                    className={`rounded-xl p-4 border transition-colors ${
                      done
                        ? 'bg-[#10B981]/10 border-[#10B981]/45'
                        : 'bg-[#061225]/90 border-[#1E3A63]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#FBBF24]">
                            0{idx + 1}
                          </span>
                          <h3 className="text-sm sm:text-base font-bold text-[#F2F7FF]">
                            {ex.exerciseName}
                          </h3>
                          <span className="font-mono text-xs text-[#38D9F5] tabular-nums">
                            {ex.sets} sets × {ex.repsLabel} · Rest {ex.restSeconds}s
                          </span>
                        </div>
                        <p className="text-xs text-[#E2E8F0] leading-relaxed">{ex.howTo}</p>
                        <p className="text-[11px] text-[#94A8C7]">Why it helps: {ex.cue}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openNewWorkoutModal(ex.exerciseId)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#1E3A63] text-xs text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer"
                        >
                          Customize
                        </button>
                        <button
                          type="button"
                          disabled={completingToday || done}
                          onClick={() => void handleCompleteSingleRecommendedExercise(ex)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1.5 ${
                            done
                              ? 'bg-[#10B981]/20 border border-[#10B981]/50 text-[#34D399] cursor-default'
                              : 'lq-btn lq-btn-primary'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{done ? 'Logged' : 'Mark Done'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Cooldown + Weekly Schedule Action */}
            <div className="pt-2 border-t border-[#1E3A63] flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A8C7]">
              <span>
                {mentorWorkoutRec?.cooldown?.length
                  ? `Cooldown: ${mentorWorkoutRec.cooldown.join(' · ')}`
                  : 'Cooldown: Take 2 minutes to stretch calves, chest, and breathe slowly.'}
              </span>
              <button
                type="button"
                disabled={generatingPlan}
                onClick={() => void handleGenerateWeeklyPlan()}
                className="text-[#C084FC] hover:text-[#F2F7FF] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{generatingPlan ? 'Updating Weekly Plan...' : 'Build 7-Day Weekly Plan'}</span>
              </button>
            </div>
          </div>

          {/* Collapsible Training Preferences */}
          <div className="lq-card rounded-2xl overflow-hidden border border-[#1E3A63]">
            <button
              type="button"
              onClick={() => setShowPreferences(s => !s)}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#10183A]/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <SlidersHorizontal className="w-4 h-4 text-[#FBBF24]" />
                <div>
                  <p className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                    Training Preferences &amp; Equipment
                  </p>
                  <p className="text-[11px] text-[#94A8C7] capitalize">
                    {expDraft} level · {freqDraft} days/week · {durDraft} min/session ·{' '}
                    {equipDraft.map(e => FITNESS_EQUIPMENT_LABELS[e]).slice(0, 2).join(', ')}
                  </p>
                </div>
              </div>
              {showPreferences ? (
                <ChevronUp className="w-4 h-4 text-[#94A8C7]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#94A8C7]" />
              )}
            </button>

            {showPreferences && (
              <form
                onSubmit={handleSaveProfile}
                className="px-5 pb-6 pt-4 border-t border-[#1E3A63] space-y-5"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <label className="space-y-1.5">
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

                  <label className="space-y-1.5">
                    <span className="text-[#94A8C7] font-semibold">Workouts / Week</span>
                    <input
                      type="number"
                      min={1}
                      max={7}
                      value={freqDraft}
                      onChange={e =>
                        setFreqDraft(Math.min(7, Math.max(1, Number(e.target.value || 1))))
                      }
                      className="lq-input w-full px-3 py-2.5 font-mono"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="text-[#94A8C7] font-semibold">Minutes / Session</span>
                    <input
                      type="number"
                      min={10}
                      max={180}
                      value={durDraft}
                      onChange={e =>
                        setDurDraft(Math.min(180, Math.max(10, Number(e.target.value || 10))))
                      }
                      className="lq-input w-full px-3 py-2.5 font-mono"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <label className="space-y-1.5">
                    <span className="text-[#94A8C7] font-semibold">Weight Unit</span>
                    <select
                      value={weightUnitDraft}
                      onChange={e => setWeightUnitDraft(e.target.value as 'kg' | 'lbs')}
                      className="lq-input w-full px-3 py-2.5"
                    >
                      <option value="kg">Kilograms (kg)</option>
                      <option value="lbs">Pounds (lbs)</option>
                    </select>
                  </label>

                  <label className="space-y-1.5">
                    <span className="text-[#94A8C7] font-semibold">Distance Unit</span>
                    <select
                      value={distUnitDraft}
                      onChange={e => setDistUnitDraft(e.target.value as 'km' | 'mi')}
                      className="lq-input w-full px-3 py-2.5"
                    >
                      <option value="km">Kilometers (km)</option>
                      <option value="mi">Miles (mi)</option>
                    </select>
                  </label>

                  <label className="space-y-1.5">
                    <span className="text-[#94A8C7] font-semibold">Recovery Pace</span>
                    <select
                      value={recPrefDraft}
                      onChange={e => setRecPrefDraft(e.target.value as FitnessRecoveryPreference)}
                      className="lq-input w-full px-3 py-2.5"
                    >
                      <option value="gentle">Gentle (extra rest days)</option>
                      <option value="balanced">Balanced (steady build)</option>
                      <option value="high_readiness">High Readiness (higher volume)</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#94A8C7]">Your Primary Goals</p>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(FITNESS_GOAL_LABELS) as FitnessGoalType[]).map(g => {
                      const active = goalsDraft.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => toggleGoal(g)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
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
                  <p className="text-xs font-semibold text-[#94A8C7]">Preferred Training Types</p>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(FITNESS_CATEGORY_LABELS) as FitnessExerciseCategory[]).map(c => {
                      const active = catsDraft.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => toggleCategory(c)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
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
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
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
                    Injuries or Limitations (Optional)
                  </span>
                  <input
                    type="text"
                    value={injuriesDraft}
                    onChange={e => setInjuriesDraft(e.target.value)}
                    placeholder="e.g., Sensitive knees—prefer low-impact squats"
                    className="lq-input w-full px-3 py-2.5"
                  />
                </label>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="lq-btn lq-btn-gold min-h-[42px] px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {profileSaving ? 'Saving...' : 'Save Preferences & Refresh Plan'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MY PROGRESS ==================== */}
      {activeSubTab === 'progress' && (
        <div className="space-y-6">
          {/* Core 4 Unified Fitness Attributes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {coreAttributeCards.map(card => {
              const Icon = card.icon;
              return (
                <div key={card.id} className="lq-card rounded-2xl p-5 space-y-3 border border-[#1E3A63]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#F2F7FF] flex items-center gap-2">
                      <Icon className={`w-4 h-4 ${card.textAccent}`} />
                      {card.label}
                    </span>
                    <span className={`font-mono text-xs font-bold ${card.textAccent}`}>
                      {card.levelLabel}
                    </span>
                  </div>
                  <p className={`text-2xl font-black font-mono tabular-nums ${card.textAccent}`}>
                    {card.valueText}
                  </p>
                  <div className="h-2 rounded-full bg-[#061225] border border-[#1E3A63] overflow-hidden">
                    <div
                      className={`h-full bg-gradient-to-r ${card.accent} transition-all`}
                      style={{ width: `${Math.max(4, Math.min(100, card.pct))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#94A8C7] leading-snug">{card.subtitle}</p>
                </div>
              );
            })}
          </div>

          {/* Secondary RPG Attributes Strip synced with Skill Tree */}
          <div className="lq-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 border border-[#1E3A63]">
            <div>
              <p className="text-xs font-['Cinzel'] font-bold text-[#F2F7FF]">
                Additional Skill Tree Attributes &amp; Player XP
              </p>
              <p className="text-[11px] text-[#94A8C7]">
                Player Level {stats.level} ({stats.playerXP.toLocaleString()} /{' '}
                {stats.playerXPNextLevel.toLocaleString()} XP) · Synced across Skill Tree &amp; Profile
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-mono text-xs tabular-nums">
              <div>
                <span className="text-[#94A8C7] block text-[10px]">AGILITY</span>
                <span className="text-[#F2F7FF] font-bold">{unified?.agility ?? 0} XP</span>
              </div>
              <div>
                <span className="text-[#94A8C7] block text-[10px]">FOCUS / INT</span>
                <span className="text-[#F2F7FF] font-bold">
                  {unified?.intelligence ?? skillTreeState.attributes.focus.xp} XP
                </span>
              </div>
              <div>
                <span className="text-[#94A8C7] block text-[10px]">VITALITY</span>
                <span className="text-[#F2F7FF] font-bold">
                  {unified?.vitality ?? skillTreeState.attributes.vitality.xp} XP
                </span>
              </div>
              <div>
                <span className="text-[#94A8C7] block text-[10px]">RESILIENCE</span>
                <span className="text-[#F2F7FF] font-bold">
                  {unified?.resilience ?? skillTreeState.attributes.resilience.xp} XP
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('skill-tree')}
                className="text-xs font-sans font-semibold text-[#C084FC] hover:text-[#F2F7FF] cursor-pointer"
              >
                Open Skill Tree →
              </button>
            </div>
          </div>

          {/* Weekly vs Monthly Summary + Timeframe Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 lq-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#34D399]" />
                  <span>Weekly &amp; Monthly Gains</span>
                </h2>
                <div className="flex items-center gap-1 bg-[#061225] border border-[#1E3A63] p-1 rounded-lg">
                  {(['7d', '30d', '90d'] as FitnessTimeframeFilter[]).map(tf => (
                    <button
                      key={tf}
                      type="button"
                      disabled={fitnessIntelLoading}
                      onClick={() => void refreshFitnessIntelligence(tf)}
                      className={`px-2 py-1 rounded text-[10px] font-mono uppercase font-bold cursor-pointer ${
                        fitnessTimeframe === tf
                          ? 'bg-[#7C3AED] text-[#F2F7FF]'
                          : 'text-[#94A8C7] hover:text-[#F2F7FF]'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#070B1E] border border-[#1E3A63] p-3.5 space-y-1">
                  <span className="text-[#94A8C7]">This Week</span>
                  <p className="text-xl font-black font-mono text-[#F2F7FF] tabular-nums">
                    {analytics?.weeklySummary.workoutCount || 0} sessions
                  </p>
                  <p
                    className={`text-[11px] font-mono tabular-nums ${
                      weeklySessionDelta >= 0 ? 'text-[#34D399]' : 'text-[#FBBF24]'
                    }`}
                  >
                    {weeklySessionDelta >= 0 ? `+${weeklySessionDelta}` : weeklySessionDelta} vs
                    prior week
                  </p>
                </div>
                <div className="rounded-xl bg-[#070B1E] border border-[#1E3A63] p-3.5 space-y-1">
                  <span className="text-[#94A8C7]">Last 30 Days</span>
                  <p className="text-xl font-black font-mono text-[#F2F7FF] tabular-nums">
                    {analytics?.monthlySummary.workoutCount || 0} sessions
                  </p>
                  <p className="text-[11px] font-mono text-[#38D9F5] tabular-nums">
                    {analytics?.monthlySummary.totalDurationMinutes || 0} min ·{' '}
                    {analytics?.monthlySummary.totalReps || 0} reps
                  </p>
                </div>
              </div>

              {/* Weekly Goal Progress */}
              {analytics && (
                <div className="space-y-2.5 pt-1 text-xs">
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-[#94A8C7]">Weekly Session Goal</span>
                      <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                        {analytics.goalCompletion.weeklyFrequencyActual} /{' '}
                        {analytics.goalCompletion.weeklyFrequencyTarget} (
                        {analytics.goalCompletion.weeklyFrequencyPercent}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#061225] border border-[#1E3A63] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#F59E0B]"
                        style={{ width: `${analytics.goalCompletion.weeklyFrequencyPercent}%` }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-[#94A8C7]">Weekly Active Time</span>
                      <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                        {analytics.goalCompletion.weeklyDurationActualMinutes} /{' '}
                        {analytics.goalCompletion.weeklyDurationTargetMinutes} min
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#061225] border border-[#1E3A63] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#10B981] to-[#38D9F5]"
                        style={{ width: `${analytics.goalCompletion.weeklyDurationPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Daily Training Visualization */}
            <div className="lg:col-span-7 lq-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                    Training Activity Over Time
                  </h2>
                  <p className="text-[11px] text-[#94A8C7]">
                    Simple visual timeline of your logged workouts
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-[#061225] p-1 rounded-lg border border-[#1E3A63]">
                  {(
                    [
                      { id: 'duration', label: 'Minutes' },
                      { id: 'volume', label: `Load (${weightUnit})` },
                      { id: 'reps', label: 'Reps' },
                    ] as const
                  ).map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDailyMetricView(m.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        dailyMetricView === m.id
                          ? 'bg-[#7C3AED] text-[#F2F7FF]'
                          : 'text-[#94A8C7] hover:text-[#F2F7FF]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {!analytics || analytics.isEmpty ? (
                <div className="py-10 text-center space-y-3">
                  <Activity className="w-7 h-7 text-[#C084FC] mx-auto" />
                  <p className="text-xs text-[#94A8C7] max-w-md mx-auto">
                    Complete your first workout from Today&apos;s Training or Log Custom Workout to see your real timeline chart.
                  </p>
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${Math.max(520, analytics.dailySeries.length * 18)} 145`}
                    className="w-full h-36 min-w-[420px]"
                    role="img"
                    aria-label="Training activity chart"
                  >
                    {analytics.dailySeries.map((pt, i) => {
                      const rawVal =
                        dailyMetricView === 'volume'
                          ? pt.weightedVolumeKg
                          : dailyMetricView === 'reps'
                          ? pt.reps
                          : pt.durationMinutes;
                      const barH = Math.round((rawVal / dailyMaxValue) * 100);
                      const colW = Math.max(
                        6,
                        Math.floor(
                          Math.max(520, analytics.dailySeries.length * 18) /
                            analytics.dailySeries.length
                        ) - 4
                      );
                      const x =
                        i *
                        (Math.max(520, analytics.dailySeries.length * 18) /
                          analytics.dailySeries.length);
                      return (
                        <g key={pt.dateKey}>
                          <rect
                            x={x + 2}
                            y={116 - barH}
                            width={colW}
                            height={Math.max(barH, rawVal > 0 ? 4 : 2)}
                            rx={3}
                            fill={rawVal > 0 ? '#FBBF24' : '#1E3A63'}
                            opacity={rawVal > 0 ? 0.92 : 0.45}
                          >
                            <title>
                              {pt.dateKey}: {pt.workoutCount} workouts · {pt.durationMinutes} min ·{' '}
                              {pt.reps} reps
                            </title>
                          </rect>
                          {(i === 0 ||
                            i === analytics.dailySeries.length - 1 ||
                            i % Math.max(1, Math.floor(analytics.dailySeries.length / 5)) === 0) && (
                            <text
                              x={x + colW / 2}
                              y={136}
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
              )}
            </div>
          </div>

          {/* Personal Records Highlights */}
          <div className="lq-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF] flex items-center gap-2">
                <Award className="w-4 h-4 text-[#FBBF24]" />
                <span>Personal Records ({personalRecords.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('museum')}
                className="text-xs font-semibold text-[#FBBF24] hover:underline cursor-pointer"
              >
                Records Museum →
              </button>
            </div>
            {personalRecords.length === 0 ? (
              <p className="text-xs text-[#94A8C7]">
                Your best lifts, rep counts, durations, and streaks will automatically appear here as you log workouts.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {personalRecords.slice(0, 6).map(pr => (
                  <div
                    key={pr.recordKey}
                    className="rounded-xl bg-[#070B1E] border border-[#F59E0B]/30 p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase">
                      <span className="text-[#FBBF24] font-bold">
                        {METRIC_LABELS[pr.metricType]}
                      </span>
                      <span className="text-[#94A8C7]">
                        {new Date(pr.achievedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#F2F7FF]">{pr.exerciseName}</p>
                    <p className="text-lg font-black font-mono text-[#FBBF24] tabular-nums">
                      {pr.displayValue}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Workout History + Edit / Audit / Delete */}
          <div className="lq-card rounded-2xl overflow-hidden border border-[#1E3A63]">
            <div className="px-5 py-4 border-b border-[#1E3A63] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                  Workout History ({workouts.length})
                </h2>
                <p className="text-[11px] text-[#94A8C7]">
                  Edit any workout to recalculate records &amp; preserve an immutable audit trail.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openNewWorkoutModal()}
                className="lq-btn lq-btn-primary min-h-[38px] px-3.5 py-1.5 text-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Entry</span>
              </button>
            </div>

            {workouts.length === 0 ? (
              <p className="p-6 text-xs text-[#94A8C7] text-center">
                No workouts logged yet. Complete a session in Today&apos;s Training to begin!
              </p>
            ) : (
              <div className="divide-y divide-[#1E3A63]">
                {workouts.slice(0, 20).map(w => (
                  <div
                    key={w.id}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#F2F7FF]">{w.exerciseName}</span>
                        <span className="text-[11px] text-[#C084FC]">
                          · {FITNESS_CATEGORY_LABELS[w.category]}
                        </span>
                        {w.editCount > 0 && (
                          <span className="text-[11px] font-mono text-[#FBBF24]">
                            · Edited {w.editCount}x
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[#94A8C7] tabular-nums">
                        <span>{new Date(w.performedAt).toLocaleString()}</span>
                        {w.setsCount > 0 && <span>{w.setsCount} sets</span>}
                        {w.totalReps > 0 && <span>{w.totalReps} reps</span>}
                        {w.maxWeightKg > 0 && (
                          <span className="text-[#FBBF24]">
                            {formatWeightForUnit(w.maxWeightKg, weightUnit)}
                          </span>
                        )}
                        {w.durationSeconds > 0 && (
                          <span>{formatDurationSeconds(w.durationSeconds)}</span>
                        )}
                        {w.distanceKm > 0 && (
                          <span>{formatDistanceForUnit(w.distanceKm, distanceUnit)}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditWorkoutModal(w)}
                        className="lq-btn lq-btn-secondary min-h-[36px] px-3 py-1.5 text-xs cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleOpenAuditTrail(w)}
                        className="lq-btn lq-btn-secondary min-h-[36px] px-3 py-1.5 text-xs cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5 text-[#38D9F5]" />
                        <span>Audit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteWorkout(w)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#F43F5E]/35 text-[#FB7185] hover:bg-[#F43F5E]/15 text-xs cursor-pointer"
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
        </div>
      )}

      {/* ==================== TAB 3: AI COACH ==================== */}
      {activeSubTab === 'coach' && (
        <div className="space-y-6">
          {/* Quick Insight Generators */}
          <div className="lq-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#A855F7]/35">
            <div className="space-y-1">
              <h2 className="text-base font-['Cinzel'] font-bold text-[#F2F7FF] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FBBF24]" />
                <span>Master Eldric · Personal AI Coach</span>
              </h2>
              <p className="text-xs text-[#94A8C7]">
                Grounded strictly in your {workouts.length} logged workouts, {expDraft} profile level, and recovery preferences.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={mentorLoading}
                onClick={() => void requestMentorDailyGuidance()}
                className="lq-btn lq-btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs cursor-pointer disabled:opacity-50"
              >
                Daily Check-in
              </button>
              <button
                type="button"
                disabled={mentorLoading}
                onClick={() => void requestMentorProgressAnalysis()}
                className="lq-btn lq-btn-gold min-h-[40px] px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Analyze My Progress
              </button>
            </div>
          </div>

          {mentorError && (
            <div className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/45 px-4 py-3 text-xs text-[#FB7185] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{mentorError}</p>
                <p className="text-[11px] text-[#94A8C7] mt-0.5">
                  AI chat responses require a configured server Gemini API key. Workout logging, progress tracking, and deterministic guidance continue working normally.
                </p>
              </div>
            </div>
          )}

          {(mentorDailyGuidance || mentorProgressAnalysis) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {mentorDailyGuidance && (
                <div className="lq-card rounded-2xl p-5 space-y-2 border border-[#1E3A63]">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#38D9F5] font-bold uppercase">Daily Check-in</span>
                    <span
                      className={
                        mentorDailyGuidance.aiMeta.aiAvailable ? 'text-[#34D399]' : 'text-[#FBBF24]'
                      }
                    >
                      {mentorDailyGuidance.aiMeta.aiAvailable ? 'Gemini AI' : 'Smart Summary'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#F2F7FF]">
                    {mentorDailyGuidance.guidanceTitle}
                  </h3>
                  <p className="text-xs text-[#94A8C7] leading-relaxed">
                    {mentorDailyGuidance.message}
                  </p>
                  <p className="text-xs text-[#34D399]">
                    Next Step: {mentorDailyGuidance.recommendedAction}
                  </p>
                  <p className="text-xs text-[#FBBF24]">
                    Light Alternative: {mentorDailyGuidance.alternativeOption}
                  </p>
                </div>
              )}

              {mentorProgressAnalysis && (
                <div className="lq-card rounded-2xl p-5 space-y-2 border border-[#1E3A63]">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#C084FC] font-bold uppercase">Progress Insights</span>
                    <span
                      className={
                        mentorProgressAnalysis.aiMeta.aiAvailable
                          ? 'text-[#34D399]'
                          : 'text-[#FBBF24]'
                      }
                    >
                      {mentorProgressAnalysis.aiMeta.aiAvailable ? 'Gemini AI' : 'Smart Summary'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#F2F7FF]">
                    {mentorProgressAnalysis.headline}
                  </h3>
                  <p className="text-xs text-[#94A8C7] leading-relaxed">
                    {mentorProgressAnalysis.summary}
                  </p>
                  {mentorProgressAnalysis.nextStepRecommendations.length > 0 && (
                    <ul className="list-disc pl-4 text-xs text-[#38D9F5] space-y-1">
                      {mentorProgressAnalysis.nextStepRecommendations.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {questFeedback && (
            <div className="rounded-xl bg-[#10B981]/12 border border-[#10B981]/45 px-4 py-3 text-xs text-[#34D399] flex items-center justify-between">
              <span>{questFeedback}</span>
              <button
                type="button"
                onClick={() => setActiveTab('quests')}
                className="font-semibold text-[#FBBF24] hover:underline cursor-pointer"
              >
                Open Quests →
              </button>
            </div>
          )}

          {/* Interactive Chat Area */}
          <div className="lq-card rounded-2xl overflow-hidden border border-[#1E3A63] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#1E3A63] bg-[#061225] flex items-center justify-between text-xs">
              <span className="font-['Cinzel'] font-bold text-[#F2F7FF] flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#C084FC]" />
                Coaching Conversation ({mentorMessages.length})
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('mentor')}
                className="text-[#94A8C7] hover:text-[#FBBF24] cursor-pointer"
              >
                Full Mentor Sanctuary →
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[420px] overflow-y-auto">
              {mentorMessages.length === 0 ? (
                <div className="py-6 text-center space-y-4">
                  <p className="text-sm font-semibold text-[#F2F7FF]">
                    Ask anything about workouts, exercise form, recovery, or weekly planning.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-2xl mx-auto">
                    {QUICK_COACH_PROMPTS.map(prompt => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={mentorLoading}
                        onClick={() => void handleSendCoachPrompt(prompt)}
                        className="text-left p-3 rounded-xl bg-[#070B1E] hover:bg-[#102440] border border-[#1E3A63] hover:border-[#F59E0B]/55 text-xs text-[#F2F7FF] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                mentorMessages.map(msg => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs sm:text-sm space-y-2 ${
                        msg.role === 'user'
                          ? 'bg-[#7C3AED]/25 border border-[#A855F7]/50 text-[#F2F7FF]'
                          : 'bg-[#061225] border border-[#1E3A63] text-[#E2E8F0]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      {msg.role === 'mentor' && msg.recommendedQuest && (() => {
                        const syncedQuest =
                          mentorQuests.find(q => q.id === msg.recommendedQuest?.id) ||
                          msg.recommendedQuest;
                        return (
                          <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs">
                            <p className="font-bold text-[#FBBF24]">
                              Suggested Quest: {syncedQuest.title}
                            </p>
                            <button
                              type="button"
                              disabled={syncedQuest.accepted}
                              onClick={async () => {
                                const res = await acceptMentorQuest(syncedQuest.id);
                                if (res.success) {
                                  setQuestFeedback('Quest added to your Quest Board!');
                                }
                              }}
                              className="lq-btn lq-btn-primary px-3 py-1.5 text-[11px] cursor-pointer disabled:opacity-50"
                            >
                              {syncedQuest.accepted ? 'Added to Quests' : 'Accept Quest'}
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                ))
              )}
              {mentorLoading && (
                <p className="text-xs font-mono text-[#C084FC]">Thinking through your training data...</p>
              )}
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                void handleSendCoachPrompt();
              }}
              className="p-4 border-t border-[#1E3A63] bg-[#061225] flex items-center gap-2.5"
            >
              <input
                type="text"
                value={coachInput}
                onChange={e => setCoachInput(e.target.value)}
                placeholder="Ask your AI Coach a question..."
                className="lq-input flex-1 px-3.5 py-2.5 text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={mentorLoading || !coachInput.trim()}
                className="lq-btn lq-btn-gold min-h-[42px] px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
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
                {editingWorkout ? 'Edit Workout Entry' : 'Log Custom Workout'}
              </h3>
              <p className="text-[11px] text-[#94A8C7]">
                Automatically updates your Strength, Endurance, Personal Records, and Skill Tree attributes.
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
              <span className="text-[#94A8C7] font-semibold">Search Exercise</span>
              <input
                type="text"
                value={exSearch}
                onChange={e => setExSearch(e.target.value)}
                placeholder="Search push-up, squat, plank, running..."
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
                            { reps: '10', weight: meta.supportsWeight ? '20' : '0', restSeconds: '60', rpe: '7.5' },
                            { reps: '10', weight: meta.supportsWeight ? '20' : '0', restSeconds: '60', rpe: '8' },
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
              <span className="text-[#94A8C7] font-semibold">Date &amp; Time</span>
              <input
                type="datetime-local"
                value={performedDateInput}
                onChange={e => setPerformedDateInput(e.target.value)}
                className="lq-input w-full px-3 py-2 font-mono"
              />
            </label>
          </div>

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
                  className="text-xs font-bold text-[#FBBF24] hover:underline cursor-pointer"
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
              <span className="text-[#94A8C7] font-semibold">Extra Sec</span>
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
              <span className="text-[#94A8C7] font-semibold">Effort (1-10)</span>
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
              <span className="text-[#94A8C7] font-semibold">Status</span>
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
              <span className="text-[#94A8C7] font-semibold">Notes</span>
              <input
                type="text"
                value={notesInput}
                onChange={e => setNotesInput(e.target.value)}
                placeholder="How did the session feel?"
                className="lq-input w-full px-3 py-2"
              />
            </label>
          </div>

          {editingWorkout && (
            <label className="block space-y-1 text-xs">
              <span className="text-[#FBBF24] font-semibold">Reason for Edit</span>
              <input
                type="text"
                value={editReason}
                onChange={e => setEditReason(e.target.value)}
                placeholder="e.g., Adjusted reps or weight"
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
              className="lq-btn lq-btn-gold min-h-[42px] px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Dumbbell className="w-4 h-4" />
              <span>
                {submittingWorkout
                  ? 'Saving...'
                  : editingWorkout
                  ? 'Save Changes'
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
                  Workout Audit Log · {auditModalWorkout.exerciseName}
                </h3>
                <p className="text-[11px] font-mono text-[#94A8C7]">
                  ID: {auditModalWorkout.id}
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
    </div>
  );
};
