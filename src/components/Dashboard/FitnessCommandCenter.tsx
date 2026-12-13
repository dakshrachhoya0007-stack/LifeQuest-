import React, { useMemo, useState } from 'react';
import {
  Activity,
  Camera,
  CheckCircle2,
  Circle,
  Droplets,
  Flame,
  Footprints,
  Target,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../../context/GameContext';
import { ExerciseType, FitnessSession } from '../../types/game';
import { getPeriodKeyForFrequency } from '../../services/unifiedBackendService';
import {
  AnimatedCounter,
  AnimatedProgressBar,
  LQ_EASE,
} from '../Motion/RpgMotionPrimitives';

const DAILY_TARGET_MINUTES_BY_LEVEL: Record<string, number> = {
  sedentary: 15,
  light: 25,
  moderate: 35,
  very_active: 50,
};

const KCAL_PER_MIN_BY_TYPE: Record<ExerciseType, number> = {
  walking: 4.0,
  yoga: 3.2,
  plank: 4.2,
  bicep_curl: 4.8,
  shoulder_press: 5.2,
  squat: 6.5,
  pushup: 6.8,
  lunge: 6.5,
  knee_raise: 7.5,
  jumping_jack: 8.0,
  gym: 7.0,
  cycling: 8.2,
  running: 9.8,
};

const getLocalDateKey = (dateInput: Date | string, timeZone?: string): string => {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || undefined,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().split('T')[0];
  }
};

const getShortDayLabel = (dateInput: Date, timeZone?: string): string => {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || undefined,
      weekday: 'short',
    }).format(dateInput);
  } catch {
    return dateInput.toLocaleDateString('en-US', { weekday: 'short' });
  }
};

const estimateCaloriesFromSessions = (sessions: FitnessSession[]): number => {
  return Math.round(
    sessions.reduce((sum, s) => {
      const rate = KCAL_PER_MIN_BY_TYPE[s.exerciseType] || 6.0;
      const mins = Math.max(0, s.durationMinutes || 0);
      return sum + mins * rate;
    }, 0)
  );
};

export const FitnessCommandCenter: React.FC = () => {
  const {
    user,
    stats,
    fitnessSessions,
    habits,
    toggleHabitComplete,
    isHabitClaimedForCurrentPeriod,
    quests,
    claimQuest,
    dynamicDailyQuests,
    claimDynamicQuest,
    waterGlasses,
    addWaterGlass,
    setActiveTab,
    setProgressionSubTab,
  } = useGame();

  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(6);
  const [claimingHabitId, setClaimingHabitId] = useState<string | null>(null);
  const [claimingQuestId, setClaimingQuestId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const tz = user?.timezone;
  const isImperial = user?.preferredUnits === 'imperial';
  const dailyGoalMinutes =
    DAILY_TARGET_MINUTES_BY_LEVEL[user?.activityLevel || 'moderate'] || 35;

  const todayKey = useMemo(() => getPeriodKeyForFrequency('daily', tz), [tz]);

  const todaySessions = useMemo(
    () => fitnessSessions.filter(s => getLocalDateKey(s.timestamp, tz) === todayKey),
    [fitnessSessions, tz, todayKey]
  );

  const todayMinutes = useMemo(
    () => todaySessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0),
    [todaySessions]
  );
  const todayReps = useMemo(
    () => todaySessions.reduce((sum, s) => sum + (s.repetitions || 0), 0),
    [todaySessions]
  );
  const todayDistanceKm = useMemo(
    () => todaySessions.reduce((sum, s) => sum + (s.distanceKm || 0), 0),
    [todaySessions]
  );
  const todayWalkRunDistanceKm = useMemo(
    () =>
      todaySessions
        .filter(s => s.exerciseType === 'walking' || s.exerciseType === 'running')
        .reduce((sum, s) => sum + (s.distanceKm || 0), 0),
    [todaySessions]
  );
  const todayEstimatedSteps =
    todayWalkRunDistanceKm > 0 ? Math.round(todayWalkRunDistanceKm * 1312) : null;
  const todayCaloriesBurned = estimateCaloriesFromSessions(todaySessions);
  const todayVerifiedCount = todaySessions.filter(s => s.verifiedWithAetherVision).length;

  const dailyGoalPercent = Math.min(
    100,
    Math.round((todayMinutes / Math.max(1, dailyGoalMinutes)) * 100)
  );

  const weeklyDays = useMemo(() => {
    const days: Array<{
      dateKey: string;
      label: string;
      minutes: number;
      sessions: FitnessSession[];
    }> = [];
    const now = new Date();
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getTime() - offset * 86400000);
      const key = getLocalDateKey(d, tz);
      const daySessions = fitnessSessions.filter(s => getLocalDateKey(s.timestamp, tz) === key);
      const mins = daySessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
      days.push({
        dateKey: key,
        label: offset === 0 ? 'Today' : getShortDayLabel(d, tz),
        minutes: mins,
        sessions: daySessions,
      });
    }
    return days;
  }, [fitnessSessions, tz]);

  const maxWeeklyMinutes = Math.max(dailyGoalMinutes, ...weeklyDays.map(d => d.minutes));
  const weeklyTotalMinutes = weeklyDays.reduce((sum, d) => sum + d.minutes, 0);
  const weeklyActiveDays = weeklyDays.filter(d => d.minutes > 0 || d.sessions.length > 0).length;

  const fitnessHabits = useMemo(
    () => habits.filter(h => h.category === 'fitness').slice(0, 4),
    [habits]
  );

  const fitnessQuests = useMemo(() => {
    const aiPhysical = dynamicDailyQuests
      .filter(q => q.category === 'physical')
      .map(q => ({
        id: q.id,
        kind: 'dynamic' as const,
        title: q.title,
        progress: q.progress,
        maxProgress: q.maxProgress,
        completed: q.completed,
        claimed: q.claimed,
        rewardLabel: `+${q.playerXpReward} XP`,
      }));
    const classicFitness = quests
      .filter(q => q.category === 'fitness')
      .map(q => ({
        id: q.id,
        kind: 'classic' as const,
        title: q.title,
        progress: q.progress,
        maxProgress: q.maxProgress,
        completed: q.completed,
        claimed: q.claimed,
        rewardLabel: `+${q.playerXpReward} XP`,
      }));
    return [...aiPhysical, ...classicFitness].slice(0, 3);
  }, [dynamicDailyQuests, quests]);

  const handleClaimPhysicalQuest = async (q: {
    id: string;
    kind: 'dynamic' | 'classic';
    title: string;
    rewardLabel: string;
  }) => {
    if (claimingQuestId) return;
    setClaimingQuestId(q.id);
    try {
      const res =
        q.kind === 'dynamic' ? await claimDynamicQuest(q.id) : await claimQuest(q.id);
      if (res.success) {
        setNotice({
          type: 'success',
          text: `Claimed "${q.title}" (${q.rewardLabel}).`,
        });
      } else {
        setNotice({
          type: 'error',
          text: res.error || 'Could not claim quest reward right now.',
        });
      }
      setTimeout(() => setNotice(null), 3500);
    } finally {
      setClaimingQuestId(null);
    }
  };

  const handleToggleFitnessHabit = async (habitId: string) => {
    if (claimingHabitId) return;
    setClaimingHabitId(habitId);
    const res = await toggleHabitComplete(habitId);
    setClaimingHabitId(null);
    if (!res.success && res.error) {
      setNotice({ type: 'error', text: res.error });
    } else if (res.success) {
      setNotice({ type: 'success', text: 'Fitness habit logged for this period.' });
    }
    setTimeout(() => setNotice(null), 3200);
  };

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - dailyGoalPercent / 100);
  const selectedDay = weeklyDays[selectedDayIndex] || weeklyDays[weeklyDays.length - 1];

  return (
    <section
      aria-label="Fitness Overview and Today's Objectives"
      className="bg-[#111A24] border border-[#1C2935] rounded-2xl overflow-hidden"
    >
      {/* Header Bar */}
      <div className="px-5 sm:px-7 py-4 border-b border-[#1C2935] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0B1018]">
        <h2 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#A3FF12]" />
          Today&apos;s Training &amp; Quests
        </h2>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('fitness-intelligence')}
            className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-[#00E5FF]" />
            Workouts
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vision-training')}
            className="lq-btn lq-btn-primary px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            Camera Verify
          </button>
        </div>
      </div>

      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: LQ_EASE }}
            className={`mx-5 sm:mx-7 mt-4 p-3 rounded-xl border text-xs ${
              notice.type === 'error'
                ? 'bg-[#FF5263]/12 border-[#FF5263]/45 text-[#F5F7FA]'
                : 'bg-[#A3FF12]/12 border-[#A3FF12]/45 text-[#F5F7FA]'
            }`}
          >
            {notice.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main 3-Zone Integrated Band */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#1C2935]">
        {/* ZONE 1 (4 cols): Daily Activity Ring */}
        <div className="lg:col-span-4 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-['Space_Grotesk'] font-semibold text-xs tracking-wider uppercase text-[#F5F7FA] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#A3FF12]" />
              Daily Activity
            </h3>
            <span className="text-[11px] font-mono text-[#A3AFBF] tabular-nums">
              Goal {dailyGoalMinutes}m
            </span>
          </div>

          <div className="flex items-center gap-5">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 132 132">
                <defs>
                  <linearGradient id="fitnessRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#00E5FF" />
                    <stop offset="100%" stopColor="#A3FF12" />
                  </linearGradient>
                </defs>
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="#050609"
                  strokeWidth="9"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#fitnessRingGrad)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <AnimatedCounter
                  value={todayMinutes}
                  className="font-mono font-bold text-2xl text-[#F5F7FA] leading-none"
                />
                <span className="text-[10px] text-[#A3FF12] uppercase tracking-wider mt-1">
                  of {dailyGoalMinutes} min
                </span>
                <span className="text-[10px] font-mono text-[#A3AFBF] tabular-nums mt-0.5">
                  {dailyGoalPercent}%
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-2.5 text-xs">
              <div>
                <span className="text-[11px] text-[#687586] block">Sessions</span>
                <span className="font-mono font-semibold text-sm text-[#F5F7FA] tabular-nums">
                  {todaySessions.length}
                  {todayVerifiedCount > 0 && (
                    <span className="text-[11px] text-[#A3FF12] font-normal ml-1.5">
                      ({todayVerifiedCount} Vision)
                    </span>
                  )}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-[#687586] block">Reps &amp; Distance</span>
                <span className="font-mono font-semibold text-[#F5F7FA] tabular-nums">
                  {todayReps} reps
                  {todayDistanceKm > 0 && (
                    <>
                      {' · '}
                      {isImperial
                        ? `${(todayDistanceKm / 1.60934).toFixed(1)} mi`
                        : `${todayDistanceKm.toFixed(1)} km`}
                    </>
                  )}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-[#687586] block">Burn (Est.)</span>
                <span className="font-mono font-semibold text-[#00E5FF] tabular-nums">
                  {todayCaloriesBurned.toLocaleString()} kcal
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#1C2935] space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#A3AFBF] flex items-center gap-1.5">
                <Footprints className="w-3.5 h-3.5 text-[#A3FF12]" />
                Steps
              </span>
              <span className="font-mono text-[#F5F7FA] tabular-nums text-right">
                {todayEstimatedSteps !== null ? `~${todayEstimatedSteps.toLocaleString()}` : '0'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#A3AFBF] flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[#00E5FF]" />
                Water
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-[#00E5FF] tabular-nums">
                  {waterGlasses} / 8
                </span>
                <button
                  type="button"
                  onClick={addWaterGlass}
                  className="lq-btn-secondary px-2 py-0.5 rounded text-[11px] font-semibold text-[#00E5FF] cursor-pointer"
                  title="Add 1 glass"
                >
                  +1
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ZONE 2 (5 cols): 7-Day Consistency Chart & Habits */}
        <div className="lg:col-span-5 p-5 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-['Space_Grotesk'] font-semibold text-xs tracking-wider uppercase text-[#F5F7FA] flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#FFB547]" />
                7-Day Activity
              </h3>
              <span className="font-mono text-xs font-semibold text-[#A3FF12] tabular-nums">
                {weeklyTotalMinutes}m · {weeklyActiveDays}/7d
              </span>
            </div>

            <div className="pt-1">
              <div className="h-32 flex items-end justify-between gap-2 sm:gap-3">
                {weeklyDays.map((day, idx) => {
                  const barHeightPct =
                    day.minutes > 0
                      ? Math.max(12, Math.round((day.minutes / maxWeeklyMinutes) * 100))
                      : 5;
                  const isSelected = idx === selectedDayIndex;
                  const hasActivity = day.minutes > 0 || day.sessions.length > 0;

                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      onClick={() => setSelectedDayIndex(idx)}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group focus:outline-none cursor-pointer"
                      title={`${day.label}: ${day.minutes} mins (${day.sessions.length} sessions)`}
                    >
                      <span
                        className={`text-[10px] font-mono tabular-nums transition-opacity ${
                          isSelected || day.minutes > 0
                            ? 'text-[#F5F7FA] opacity-100'
                            : 'text-[#687586] opacity-70 group-hover:opacity-100'
                        }`}
                      >
                        {day.minutes > 0 ? `${day.minutes}m` : '0'}
                      </span>
                      <div className="w-full max-w-[34px] flex-1 bg-[#050609] rounded-t-md flex items-end overflow-hidden border border-[#1C2935] group-hover:border-[#00E5FF]/60 transition-colors">
                        <div
                          className={`w-full rounded-t-md transition-all duration-500 ${
                            hasActivity
                              ? isSelected
                                ? 'bg-gradient-to-t from-[#00E5FF] to-[#A3FF12]'
                                : 'bg-[#00E5FF]/75 group-hover:bg-[#00E5FF]'
                              : 'bg-[#15202B]'
                          }`}
                          style={{ height: `${barHeightPct}%` }}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-medium whitespace-nowrap ${
                          isSelected ? 'text-[#F5F7FA] font-semibold' : 'text-[#A3AFBF]'
                        }`}
                      >
                        {day.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#1C2935] flex items-center justify-between text-[11px] text-[#A3AFBF] tabular-nums">
                <span>
                  <strong className="text-[#F5F7FA]">{selectedDay.label}</strong>
                  {' · '}
                  {selectedDay.sessions.length} {selectedDay.sessions.length === 1 ? 'session' : 'sessions'}
                </span>
                <span className="truncate max-w-[220px] text-[#A3FF12]">
                  {selectedDay.sessions.length > 0
                    ? selectedDay.sessions.map(s => s.exerciseName).join(', ')
                    : 'Rest day'}
                </span>
              </div>
            </div>
          </div>

          {/* Inline Consistency Metrics & Habits */}
          <div className="space-y-3 pt-3 border-t border-[#1C2935]">
            <div className="grid grid-cols-3 divide-x divide-[#1C2935] py-2.5 rounded-xl bg-[#0B1018] border border-[#1C2935] text-center font-mono">
              <div>
                <span className="text-[10px] text-[#687586] uppercase block">Streak</span>
                <span className="text-sm font-bold text-[#FFB547] tabular-nums">
                  <AnimatedCounter value={stats.currentStreak} />d
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#687586] uppercase block">Workouts</span>
                <span className="text-sm font-bold text-[#F5F7FA] tabular-nums">
                  <AnimatedCounter value={stats.totalWorkoutsCompleted} />
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#687586] uppercase block">Vision Reps</span>
                <span className="text-sm font-bold text-[#A3FF12] tabular-nums">
                  <AnimatedCounter value={stats.totalVerifiedReps} />
                </span>
              </div>
            </div>

            {fitnessHabits.length > 0 && (
              <div data-tutorial-id="habits-panel" className="space-y-1.5 pt-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A3AFBF] block">
                  Daily Habits
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {fitnessHabits.map(habit => {
                    const claimed = isHabitClaimedForCurrentPeriod(habit);
                    const busy = claimingHabitId === habit.id;
                    return (
                      <button
                        key={habit.id}
                        type="button"
                        disabled={claimed || busy}
                        onClick={() => handleToggleFitnessHabit(habit.id)}
                        className={`px-2.5 py-2 rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                          claimed
                            ? 'bg-[#0B1018] border-[#A3FF12]/35 text-[#687586] cursor-default'
                            : 'bg-[#15202B] hover:bg-[#15202B]/90 border-[#1C2935] hover:border-[#00E5FF] text-[#F5F7FA] cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          {claimed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-[#00E5FF] shrink-0" />
                          )}
                          <span className={`truncate ${claimed ? 'line-through' : ''}`}>
                            {habit.name}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-[#00E5FF] shrink-0 tabular-nums">
                          {habit.streak}d
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ZONE 3 (3 cols): Goals & Today's Daily Quests */}
        <div className="lg:col-span-3 p-5 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-['Space_Grotesk'] font-semibold text-xs tracking-wider uppercase text-[#F5F7FA] flex items-center gap-2">
                <Target className="w-4 h-4 text-[#A3FF12]" />
                Focus
              </h3>
              <span className="text-[11px] font-mono text-[#A3FF12] capitalize">
                {(user?.activityLevel || 'moderate').replace('_', ' ')}
              </span>
            </div>
            {user?.personalGoals && user.personalGoals.length > 0 ? (
              <ul className="space-y-1 pt-1">
                {user.personalGoals.slice(0, 3).map(goal => (
                  <li
                    key={goal}
                    className="text-xs text-[#A3AFBF] py-1 border-b border-[#1C2935] last:border-b-0 truncate"
                  >
                    {goal}
                  </li>
                ))}
              </ul>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="text-xs text-[#00E5FF] hover:underline cursor-pointer"
              >
                + Set fitness goals
              </button>
            )}
          </div>

          <div className="space-y-3 pt-4 border-t border-[#1C2935]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-['Space_Grotesk'] font-semibold text-xs tracking-wider uppercase text-[#F5F7FA] flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#00E5FF]" />
                Daily Quests
              </h4>
              <button
                type="button"
                onClick={() => {
                  setProgressionSubTab('quests');
                  setActiveTab('progression');
                }}
                className="text-[11px] text-[#00E5FF] hover:text-[#F5F7FA] font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                All →
              </button>
            </div>

            {fitnessQuests.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  setProgressionSubTab('quests');
                  setActiveTab('progression');
                }}
                className="text-xs text-[#00E5FF] hover:underline font-medium cursor-pointer"
              >
                Open Quest Board →
              </button>
            ) : (
              <div className="space-y-3">
                {fitnessQuests.map(q => {
                  const pct = Math.min(
                    100,
                    Math.round((q.progress / Math.max(1, q.maxProgress)) * 100)
                  );
                  return (
                    <div key={q.id} className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#F5F7FA] line-clamp-1">
                          {q.title}
                        </span>
                        <span className="font-mono text-[11px] text-[#00E5FF] shrink-0 tabular-nums">
                          {q.progress}/{q.maxProgress}
                        </span>
                      </div>
                      <AnimatedProgressBar
                        percentage={pct}
                        className="w-full h-1.5 rounded-full bg-[#050609] overflow-hidden border border-[#1C2935]"
                        barClassName="bg-[#00E5FF]"
                        shimmer={false}
                      />
                      {q.completed && !q.claimed ? (
                        <button
                          type="button"
                          disabled={claimingQuestId === q.id}
                          onClick={() => handleClaimPhysicalQuest(q)}
                          className="lq-btn lq-btn-lime w-full py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {claimingQuestId === q.id ? 'Claiming...' : `Claim ${q.rewardLabel}`}
                        </button>
                      ) : (
                        <p className="text-[10px] text-[#687586] font-mono">
                          {q.claimed ? 'Claimed' : q.rewardLabel}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
