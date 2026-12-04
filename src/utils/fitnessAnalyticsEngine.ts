import {
  FITNESS_MUSCLE_LABELS,
  resolveExerciseMeta,
} from '../data/fitnessExerciseCatalog.ts';
import type {
  ExerciseCatalogItem,
  FitnessAnalyticsSummary,
  FitnessMuscleGroup,
  FitnessPeriodSummary,
  FitnessPersonalRecord,
  FitnessPrTimelineEvent,
  FitnessProfile,
  FitnessSmartInsight,
  FitnessTimeframeFilter,
  StructuredWorkoutEntry,
  StructuredWorkoutSet,
} from '../types/game.ts';

export const KG_TO_LBS = 2.20462262;
export const KM_TO_MI = 0.621371;

export function getDateKeyInTimezone(dateInput: Date | string, timezone?: string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const tz = typeof timezone === 'string' && timezone.trim() ? timezone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    const d = parts.find(p => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback to UTC
  }
  return date.toISOString().slice(0, 10);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function formatWeightForUnit(weightKg: number, unit: 'kg' | 'lbs'): string {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return `0 ${unit}`;
  if (unit === 'lbs') {
    const lbs = Math.round(weightKg * KG_TO_LBS * 10) / 10;
    return `${lbs} lbs`;
  }
  const kg = Math.round(weightKg * 10) / 10;
  return `${kg} kg`;
}

export function formatDistanceForUnit(distanceKm: number, unit: 'km' | 'mi'): string {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return `0 ${unit}`;
  if (unit === 'mi') {
    const mi = Math.round(distanceKm * KM_TO_MI * 100) / 100;
    return `${mi} mi`;
  }
  const km = Math.round(distanceKm * 100) / 100;
  return `${km} km`;
}

export function formatDurationSeconds(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  }
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

/**
 * Computes authoritative normalized workout metrics from exercise capability & set rows.
 * CRITICAL SAFETY RULE:
 * Never computes `sets * reps * weight` for exercises where weight does not apply
 * (bodyweight, plank holds, running, walking, cycling, yoga/mobility).
 */
export function computeStructuredWorkoutMetrics(params: {
  meta: ExerciseCatalogItem;
  sets: StructuredWorkoutSet[];
  durationSeconds?: number;
  distanceKm?: number;
}): {
  sets: StructuredWorkoutSet[];
  setsCount: number;
  totalReps: number;
  maxWeightKg: number;
  volumeKg: number;
  volumeApplicable: boolean;
  durationSeconds: number;
  distanceKm: number;
} {
  const { meta } = params;
  const volumeApplicable = meta.supportsWeight === true;

  const cleanSets: StructuredWorkoutSet[] = (Array.isArray(params.sets) ? params.sets : [])
    .slice(0, 50)
    .map((raw, idx) => {
      const reps = meta.supportsReps
        ? Math.min(500, Math.max(0, Math.round(Number(raw?.reps || 0))))
        : 0;
      const weightKg = volumeApplicable
        ? Math.min(1000, Math.max(0, Math.round(Number(raw?.weightKg || 0) * 100) / 100))
        : 0;
      const setDurationSec = meta.supportsDuration
        ? Math.min(43200, Math.max(0, Math.round(Number(raw?.durationSeconds || 0))))
        : 0;
      const setDistanceKm = meta.supportsDistance
        ? Math.min(500, Math.max(0, Math.round(Number(raw?.distanceKm || 0) * 1000) / 1000))
        : 0;
      const restSeconds = Math.min(1800, Math.max(0, Math.round(Number(raw?.restSeconds ?? 60))));
      const rpeRaw = Number(raw?.rpe);
      const rpe =
        Number.isFinite(rpeRaw) && rpeRaw >= 1 && rpeRaw <= 10
          ? Math.round(rpeRaw * 10) / 10
          : undefined;
      return {
        setNumber: idx + 1,
        ...(meta.supportsReps ? { reps } : {}),
        ...(volumeApplicable ? { weightKg } : {}),
        ...(setDurationSec > 0 ? { durationSeconds: setDurationSec } : {}),
        ...(setDistanceKm > 0 ? { distanceKm: setDistanceKm } : {}),
        restSeconds,
        ...(rpe !== undefined ? { rpe } : {}),
        completed: raw?.completed !== false,
      };
    });

  const totalReps = meta.supportsReps
    ? cleanSets.reduce((sum, s) => sum + Math.max(0, Number(s.reps || 0)), 0)
    : 0;

  const maxWeightKg = volumeApplicable
    ? cleanSets.reduce((max, s) => Math.max(max, Number(s.weightKg || 0)), 0)
    : 0;

  const volumeKg = volumeApplicable
    ? Math.round(
        cleanSets.reduce((sum, s) => {
          const r = Math.max(0, Number(s.reps || 0));
          const w = Math.max(0, Number(s.weightKg || 0));
          return w > 0 && r > 0 ? sum + r * w : sum;
        }, 0) * 100
      ) / 100
    : 0;

  const setDurationTotal = cleanSets.reduce(
    (sum, s) => sum + Math.max(0, Number(s.durationSeconds || 0)),
    0
  );
  const explicitDuration = Math.min(43200, Math.max(0, Math.round(Number(params.durationSeconds || 0))));
  const durationSeconds =
    explicitDuration > 0
      ? explicitDuration
      : setDurationTotal > 0
      ? setDurationTotal
      : meta.supportsReps && cleanSets.length > 0
      ? Math.max(60, cleanSets.length * 90)
      : 0;

  const setDistanceTotal = cleanSets.reduce(
    (sum, s) => sum + Math.max(0, Number(s.distanceKm || 0)),
    0
  );
  const explicitDistance = meta.supportsDistance
    ? Math.min(500, Math.max(0, Math.round(Number(params.distanceKm || 0) * 1000) / 1000))
    : 0;
  const distanceKm = meta.supportsDistance ? Math.max(explicitDistance, setDistanceTotal) : 0;

  return {
    sets: cleanSets,
    setsCount: cleanSets.length || (durationSeconds > 0 || distanceKm > 0 ? 1 : 0),
    totalReps,
    maxWeightKg,
    volumeKg,
    volumeApplicable: volumeApplicable && volumeKg > 0,
    durationSeconds,
    distanceKm,
  };
}

export function computeStreaksFromDateKeys(
  activeDateKeys: Set<string>,
  todayKey: string
): { currentStreakDays: number; longestStreakDays: number } {
  if (activeDateKeys.size === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0 };
  }
  const sortedKeys = Array.from(activeDateKeys).sort();

  // Longest streak over full recorded history
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sortedKeys.length; i += 1) {
    if (addDaysToDateKey(sortedKeys[i - 1], 1) === sortedKeys[i]) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  // Current streak ending today or yesterday
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  let cursor = activeDateKeys.has(todayKey)
    ? todayKey
    : activeDateKeys.has(yesterdayKey)
    ? yesterdayKey
    : '';
  let current = 0;
  while (cursor && activeDateKeys.has(cursor)) {
    current += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  return { currentStreakDays: current, longestStreakDays: longest };
}

/**
 * Recomputes EVERY Personal Record and historical PR progression timeline from active workouts.
 * When a workout is edited or deleted, stale/inflated PRs disappear automatically and
 * accurate PRs are restored cleanly!
 * Strictly segregates metrics so incompatible exercises/units are NEVER compared.
 */
export function recomputePersonalRecordsFromWorkouts(params: {
  userId: string;
  workouts: StructuredWorkoutEntry[];
  profile?: Partial<FitnessProfile>;
  timezone?: string;
  now?: Date;
}): {
  records: FitnessPersonalRecord[];
  timeline: FitnessPrTimelineEvent[];
} {
  const { userId } = params;
  const weightUnit = params.profile?.preferredWeightUnit === 'lbs' ? 'lbs' : 'kg';
  const distanceUnit = params.profile?.preferredDistanceUnit === 'mi' ? 'mi' : 'km';
  const tz = params.timezone || 'UTC';
  const todayKey = getDateKeyInTimezone(params.now || new Date(), tz);

  const activeCompleted = params.workouts
    .filter(w => !w.isDeleted && w.status !== 'skipped')
    .slice()
    .sort((a, b) => Date.parse(a.performedAt) - Date.parse(b.performedAt));

  const bestMap = new Map<string, FitnessPersonalRecord>();
  const timeline: FitnessPrTimelineEvent[] = [];

  const maybeUpdatePR = (candidate: {
    recordKey: string;
    exerciseId: string;
    exerciseName: string;
    metricType: FitnessPersonalRecord['metricType'];
    numericValue: number;
    displayValue: string;
    unit: string;
    workoutId: string;
    achievedAt: string;
  }) => {
    if (!Number.isFinite(candidate.numericValue) || candidate.numericValue <= 0) return;
    const prev = bestMap.get(candidate.recordKey);
    if (!prev || candidate.numericValue > prev.numericValue) {
      const previousValue = prev ? prev.numericValue : null;
      const nextRec: FitnessPersonalRecord = {
        recordKey: candidate.recordKey,
        userId,
        exerciseId: candidate.exerciseId,
        exerciseName: candidate.exerciseName,
        metricType: candidate.metricType,
        numericValue: candidate.numericValue,
        displayValue: candidate.displayValue,
        unit: candidate.unit,
        workoutId: candidate.workoutId,
        achievedAt: candidate.achievedAt,
        previousValue,
      };
      bestMap.set(candidate.recordKey, nextRec);
      timeline.push({
        id: `prt-${candidate.recordKey}-${candidate.workoutId}`,
        recordKey: candidate.recordKey,
        exerciseId: candidate.exerciseId,
        exerciseName: candidate.exerciseName,
        metricType: candidate.metricType,
        numericValue: candidate.numericValue,
        previousValue,
        displayValue: candidate.displayValue,
        unit: candidate.unit,
        workoutId: candidate.workoutId,
        achievedAt: candidate.achievedAt,
      });
    }
  };

  const activeDayKeys = new Set<string>();

  for (const w of activeCompleted) {
    const meta = resolveExerciseMeta(w.exerciseId, w.exerciseName, w.category);
    activeDayKeys.add(getDateKeyInTimezone(w.performedAt, tz || w.timezone));

    if (meta.supportsWeight && w.maxWeightKg > 0) {
      maybeUpdatePR({
        recordKey: `max_weight:${meta.id}`,
        exerciseId: meta.id,
        exerciseName: meta.name,
        metricType: 'max_weight',
        numericValue: w.maxWeightKg,
        displayValue: formatWeightForUnit(w.maxWeightKg, weightUnit),
        unit: weightUnit,
        workoutId: w.id,
        achievedAt: w.performedAt,
      });
    }

    if (meta.supportsWeight && w.volumeKg > 0) {
      maybeUpdatePR({
        recordKey: `best_volume:${meta.id}`,
        exerciseId: meta.id,
        exerciseName: meta.name,
        metricType: 'best_volume',
        numericValue: w.volumeKg,
        displayValue: `${formatWeightForUnit(w.volumeKg, weightUnit)} vol`,
        unit: `${weightUnit} vol`,
        workoutId: w.id,
        achievedAt: w.performedAt,
      });
    }

    if (meta.supportsReps && w.totalReps > 0) {
      maybeUpdatePR({
        recordKey: `max_reps:${meta.id}`,
        exerciseId: meta.id,
        exerciseName: meta.name,
        metricType: 'max_reps',
        numericValue: w.totalReps,
        displayValue: `${w.totalReps} reps`,
        unit: 'reps',
        workoutId: w.id,
        achievedAt: w.performedAt,
      });
    }

    if (meta.supportsDuration && w.durationSeconds > 0) {
      maybeUpdatePR({
        recordKey: `longest_duration:${meta.id}`,
        exerciseId: meta.id,
        exerciseName: meta.name,
        metricType: 'longest_duration',
        numericValue: w.durationSeconds,
        displayValue: formatDurationSeconds(w.durationSeconds),
        unit: 'sec',
        workoutId: w.id,
        achievedAt: w.performedAt,
      });
    }

    if (meta.supportsDistance && w.distanceKm > 0) {
      maybeUpdatePR({
        recordKey: `longest_distance:${meta.id}`,
        exerciseId: meta.id,
        exerciseName: meta.name,
        metricType: 'longest_distance',
        numericValue: w.distanceKm,
        displayValue: formatDistanceForUnit(w.distanceKm, distanceUnit),
        unit: distanceUnit,
        workoutId: w.id,
        achievedAt: w.performedAt,
      });
    }
  }

  const streaks = computeStreaksFromDateKeys(activeDayKeys, todayKey);
  if (streaks.longestStreakDays >= 2) {
    const latestWorkout = activeCompleted[activeCompleted.length - 1];
    bestMap.set('consistency_streak:global', {
      recordKey: 'consistency_streak:global',
      userId,
      exerciseId: 'consistency_streak',
      exerciseName: 'Training Streak Milestone',
      metricType: 'consistency_streak',
      numericValue: streaks.longestStreakDays,
      displayValue: `${streaks.longestStreakDays} days`,
      unit: 'days',
      workoutId: latestWorkout?.id || null,
      achievedAt: latestWorkout?.performedAt || new Date().toISOString(),
      previousValue: null,
    });
  }

  const records = Array.from(bestMap.values()).sort(
    (a, b) => Date.parse(b.achievedAt) - Date.parse(a.achievedAt)
  );
  timeline.sort((a, b) => Date.parse(b.achievedAt) - Date.parse(a.achievedAt));

  return { records, timeline };
}

function summarizePeriod(params: {
  label: string;
  startDateKey: string;
  endDateKey: string;
  workouts: StructuredWorkoutEntry[];
  timezone: string;
}): FitnessPeriodSummary {
  const { label, startDateKey, endDateKey, workouts, timezone } = params;
  const activeDays = new Set<string>();
  let totalDurationSec = 0;
  let totalReps = 0;
  let totalVolumeKg = 0;
  let totalDistanceKm = 0;
  let weightedSessionCount = 0;
  let bodyweightSessionCount = 0;
  let cardioEnduranceSessionCount = 0;

  const matching = workouts.filter(w => {
    const dk = getDateKeyInTimezone(w.performedAt, timezone || w.timezone);
    return dk >= startDateKey && dk <= endDateKey;
  });

  for (const w of matching) {
    const dk = getDateKeyInTimezone(w.performedAt, timezone || w.timezone);
    activeDays.add(dk);
    totalDurationSec += Math.max(0, Number(w.durationSeconds || 0));
    totalReps += Math.max(0, Number(w.totalReps || 0));
    if (w.volumeApplicable && w.volumeKg > 0) {
      totalVolumeKg += Number(w.volumeKg);
    }
    totalDistanceKm += Math.max(0, Number(w.distanceKm || 0));
    if (w.category === 'strength_weighted') weightedSessionCount += 1;
    else if (w.category === 'bodyweight') bodyweightSessionCount += 1;
    else if (w.category === 'cardio' || w.category === 'endurance') cardioEnduranceSessionCount += 1;
  }

  return {
    label,
    startDateKey,
    endDateKey,
    workoutCount: matching.length,
    activeDaysCount: activeDays.size,
    totalDurationMinutes: Math.round(totalDurationSec / 60),
    totalReps,
    totalWeightedVolumeKg: Math.round(totalVolumeKg * 100) / 100,
    totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
    weightedSessionCount,
    bodyweightSessionCount,
    cardioEnduranceSessionCount,
  };
}

/**
 * Builds the authoritative Fitness Analytics Dashboard payload strictly from logged workouts.
 * Zero fabricated historical data for brand-new users.
 */
export function computeFitnessAnalyticsSnapshot(params: {
  userId: string;
  workouts: StructuredWorkoutEntry[];
  profile: FitnessProfile;
  timeframe: FitnessTimeframeFilter;
  timezone?: string;
  now?: Date;
}): FitnessAnalyticsSummary {
  const now = params.now || new Date();
  const tz = params.timezone || 'UTC';
  const todayKey = getDateKeyInTimezone(now, tz);
  const weightUnit = params.profile.preferredWeightUnit || 'kg';
  const distanceUnit = params.profile.preferredDistanceUnit || 'km';

  const activeWorkouts = params.workouts
    .filter(w => !w.isDeleted && w.status !== 'skipped')
    .slice()
    .sort((a, b) => Date.parse(a.performedAt) - Date.parse(b.performedAt));

  // Window keys (inclusive)
  const wStart = addDaysToDateKey(todayKey, -6);
  const prevWStart = addDaysToDateKey(todayKey, -13);
  const prevWEnd = addDaysToDateKey(todayKey, -7);

  const mStart = addDaysToDateKey(todayKey, -29);
  const prevMStart = addDaysToDateKey(todayKey, -59);
  const prevMEnd = addDaysToDateKey(todayKey, -30);

  const weeklySummary = summarizePeriod({
    label: 'Last 7 Days',
    startDateKey: wStart,
    endDateKey: todayKey,
    workouts: activeWorkouts,
    timezone: tz,
  });
  const previousWeeklySummary = summarizePeriod({
    label: 'Previous 7 Days',
    startDateKey: prevWStart,
    endDateKey: prevWEnd,
    workouts: activeWorkouts,
    timezone: tz,
  });
  const monthlySummary = summarizePeriod({
    label: 'Last 30 Days',
    startDateKey: mStart,
    endDateKey: todayKey,
    workouts: activeWorkouts,
    timezone: tz,
  });
  const previousMonthlySummary = summarizePeriod({
    label: 'Previous 30 Days',
    startDateKey: prevMStart,
    endDateKey: prevMEnd,
    workouts: activeWorkouts,
    timezone: tz,
  });

  const earliestDateKey =
    activeWorkouts.length > 0
      ? getDateKeyInTimezone(activeWorkouts[0].performedAt, tz || activeWorkouts[0].timezone)
      : todayKey;

  const filterStartKey =
    params.timeframe === '7d'
      ? wStart
      : params.timeframe === '30d'
      ? mStart
      : params.timeframe === '90d'
      ? addDaysToDateKey(todayKey, -89)
      : earliestDateKey;

  const timeframeSummary = summarizePeriod({
    label:
      params.timeframe === '7d'
        ? '7-Day Window'
        : params.timeframe === '30d'
        ? '30-Day Window'
        : params.timeframe === '90d'
        ? '90-Day Window'
        : 'All-Time History',
    startDateKey: filterStartKey,
    endDateKey: todayKey,
    workouts: activeWorkouts,
    timezone: tz,
  });

  const filteredWorkouts = activeWorkouts.filter(w => {
    const dk = getDateKeyInTimezone(w.performedAt, tz || w.timezone);
    return dk >= filterStartKey && dk <= todayKey;
  });

  // Daily series over filtered window (bounded cleanly for chart rendering)
  const dayCountForChart =
    params.timeframe === '7d'
      ? 7
      : params.timeframe === '30d'
      ? 30
      : params.timeframe === '90d'
      ? 90
      : Math.min(90, Math.max(7, activeWorkouts.length > 0 ? 30 : 7));
  const chartStartKey =
    params.timeframe === 'all' && activeWorkouts.length > 0
      ? earliestDateKey > addDaysToDateKey(todayKey, -89)
        ? earliestDateKey
        : addDaysToDateKey(todayKey, -89)
      : addDaysToDateKey(todayKey, -(dayCountForChart - 1));

  const byDayMap = new Map<
    string,
    { workoutCount: number; durationSec: number; volumeKg: number; reps: number; distanceKm: number }
  >();
  const allDaySet = new Set<string>();
  const allDayDurationMap = new Map<string, { count: number; durationMin: number }>();

  for (const w of activeWorkouts) {
    const dk = getDateKeyInTimezone(w.performedAt, tz || w.timezone);
    allDaySet.add(dk);
    const curAll = allDayDurationMap.get(dk) || { count: 0, durationMin: 0 };
    curAll.count += 1;
    curAll.durationMin += Math.round((w.durationSeconds || 0) / 60);
    allDayDurationMap.set(dk, curAll);

    if (dk >= chartStartKey && dk <= todayKey) {
      const cur = byDayMap.get(dk) || {
        workoutCount: 0,
        durationSec: 0,
        volumeKg: 0,
        reps: 0,
        distanceKm: 0,
      };
      cur.workoutCount += 1;
      cur.durationSec += Math.max(0, Number(w.durationSeconds || 0));
      cur.volumeKg += w.volumeApplicable ? Math.max(0, Number(w.volumeKg || 0)) : 0;
      cur.reps += Math.max(0, Number(w.totalReps || 0));
      cur.distanceKm += Math.max(0, Number(w.distanceKm || 0));
      byDayMap.set(dk, cur);
    }
  }

  const dailySeries: FitnessAnalyticsSummary['dailySeries'] = [];
  if (activeWorkouts.length > 0) {
    let cursor = chartStartKey;
    let safety = 0;
    while (cursor <= todayKey && safety < 120) {
      const agg = byDayMap.get(cursor);
      dailySeries.push({
        dateKey: cursor,
        label: cursor.slice(5),
        workoutCount: agg?.workoutCount || 0,
        durationMinutes: agg ? Math.round(agg.durationSec / 60) : 0,
        weightedVolumeKg: agg ? Math.round(agg.volumeKg * 100) / 100 : 0,
        reps: agg?.reps || 0,
        distanceKm: agg ? Math.round(agg.distanceKm * 100) / 100 : 0,
      });
      cursor = addDaysToDateKey(cursor, 1);
      safety += 1;
    }
  }

  // 12-week (84-day) Consistency Heatmap Calendar
  const consistencyCalendar: FitnessAnalyticsSummary['consistencyCalendar'] = [];
  for (let offset = 83; offset >= 0; offset -= 1) {
    const dk = addDaysToDateKey(todayKey, -offset);
    const info = allDayDurationMap.get(dk);
    const count = info?.count || 0;
    const mins = info?.durationMin || 0;
    const intensityLevel: 0 | 1 | 2 | 3 =
      count === 0 ? 0 : mins >= 45 || count >= 2 ? 3 : mins >= 20 ? 2 : 1;
    consistencyCalendar.push({
      dateKey: dk,
      workoutCount: count,
      durationMinutes: mins,
      intensityLevel,
    });
  }

  const streaks = computeStreaksFromDateKeys(allDaySet, todayKey);

  // Muscle-group distribution from filtered workouts
  const muscleAgg = new Map<FitnessMuscleGroup, { sessions: number; sets: number }>();
  for (const w of filteredWorkouts) {
    const meta = resolveExerciseMeta(w.exerciseId, w.exerciseName, w.category);
    const muscles = w.muscleGroups.length > 0 ? w.muscleGroups : meta.primaryMuscles;
    const seenForWorkout = new Set<FitnessMuscleGroup>();
    for (const m of muscles) {
      if (seenForWorkout.has(m)) continue;
      seenForWorkout.add(m);
      const cur = muscleAgg.get(m) || { sessions: 0, sets: 0 };
      cur.sessions += 1;
      cur.sets += Math.max(1, w.setsCount || 1);
      muscleAgg.set(m, cur);
    }
  }
  const totalMuscleHits = Array.from(muscleAgg.values()).reduce((s, v) => s + v.sessions, 0);
  const muscleDistribution: FitnessAnalyticsSummary['muscleDistribution'] = Array.from(
    muscleAgg.entries()
  )
    .map(([muscle, val]) => ({
      muscle,
      label: FITNESS_MUSCLE_LABELS[muscle] || muscle,
      sessionCount: val.sessions,
      totalSets: val.sets,
      sharePercent:
        totalMuscleHits > 0 ? Math.round((val.sessions / totalMuscleHits) * 100) : 0,
    }))
    .sort((a, b) => b.sessionCount - a.sessionCount || b.totalSets - a.totalSets);

  // Per-exercise history & progression trends
  const exMap = new Map<string, StructuredWorkoutEntry[]>();
  for (const w of filteredWorkouts) {
    const meta = resolveExerciseMeta(w.exerciseId, w.exerciseName, w.category);
    const list = exMap.get(meta.id) || [];
    list.push(w);
    exMap.set(meta.id, list);
  }

  const exerciseHistories: FitnessAnalyticsSummary['exerciseHistories'] = Array.from(
    exMap.entries()
  )
    .map(([exId, list]) => {
      const sorted = list.slice().sort((a, b) => Date.parse(a.performedAt) - Date.parse(b.performedAt));
      const latest = sorted[sorted.length - 1];
      const previous = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
      const meta = resolveExerciseMeta(exId, latest.exerciseName, latest.category);

      let latestSummary = '';
      if (meta.supportsWeight && latest.maxWeightKg > 0) {
        latestSummary = `${latest.setsCount}x sets · top ${formatWeightForUnit(latest.maxWeightKg, weightUnit)} · ${latest.totalReps} reps`;
      } else if (meta.supportsReps && latest.totalReps > 0) {
        latestSummary = `${latest.setsCount} sets · ${latest.totalReps} reps`;
      } else if (meta.supportsDistance && latest.distanceKm > 0) {
        latestSummary = `${formatDistanceForUnit(latest.distanceKm, distanceUnit)} · ${formatDurationSeconds(latest.durationSeconds)}`;
      } else {
        latestSummary = `${formatDurationSeconds(latest.durationSeconds)}`;
      }

      let trendDeltaLabel: string | null = null;
      if (previous) {
        if (meta.supportsWeight && latest.maxWeightKg > 0 && previous.maxWeightKg > 0) {
          const diff = Math.round((latest.maxWeightKg - previous.maxWeightKg) * 10) / 10;
          trendDeltaLabel =
            diff === 0
              ? 'Matched prior top weight'
              : diff > 0
              ? `+${formatWeightForUnit(diff, weightUnit)} vs previous session`
              : `${formatWeightForUnit(Math.abs(diff), weightUnit)} lighter than previous`;
        } else if (meta.supportsReps && latest.totalReps > 0 && previous.totalReps > 0) {
          const diff = latest.totalReps - previous.totalReps;
          trendDeltaLabel =
            diff === 0
              ? 'Matched prior reps'
              : diff > 0
              ? `+${diff} reps vs previous session`
              : `${diff} reps vs previous session`;
        } else if (meta.supportsDistance && latest.distanceKm > 0 && previous.distanceKm > 0) {
          const diff = Math.round((latest.distanceKm - previous.distanceKm) * 100) / 100;
          trendDeltaLabel =
            diff === 0
              ? 'Matched prior distance'
              : diff > 0
              ? `+${formatDistanceForUnit(diff, distanceUnit)} vs previous`
              : `-${formatDistanceForUnit(Math.abs(diff), distanceUnit)} vs previous`;
        } else if (latest.durationSeconds > 0 && previous.durationSeconds > 0) {
          const diff = latest.durationSeconds - previous.durationSeconds;
          trendDeltaLabel =
            diff === 0
              ? 'Matched prior duration'
              : diff > 0
              ? `+${formatDurationSeconds(diff)} vs previous`
              : `-${formatDurationSeconds(Math.abs(diff))} vs previous`;
        }
      }

      return {
        exerciseId: meta.id,
        exerciseName: meta.name,
        category: meta.category,
        sessionCount: sorted.length,
        lastPerformedAt: latest.performedAt,
        latestSummary,
        bestWeightKg: sorted.reduce((m, s) => Math.max(m, s.maxWeightKg || 0), 0),
        bestReps: sorted.reduce((m, s) => Math.max(m, s.totalReps || 0), 0),
        bestVolumeKg: sorted.reduce((m, s) => Math.max(m, s.volumeApplicable ? s.volumeKg : 0), 0),
        bestDurationSeconds: sorted.reduce((m, s) => Math.max(m, s.durationSeconds || 0), 0),
        bestDistanceKm: sorted.reduce((m, s) => Math.max(m, s.distanceKm || 0), 0),
        trendDeltaLabel,
        historyPoints: sorted.map(s => ({
          workoutId: s.id,
          dateKey: getDateKeyInTimezone(s.performedAt, s.timezone || tz),
          performedAt: s.performedAt,
          maxWeightKg: s.maxWeightKg,
          totalReps: s.totalReps,
          volumeKg: s.volumeApplicable ? s.volumeKg : 0,
          durationSeconds: s.durationSeconds,
          distanceKm: s.distanceKm,
        })),
      };
    })
    .sort((a, b) => Date.parse(b.lastPerformedAt) - Date.parse(a.lastPerformedAt));

  // Separate Strength Progression vs Endurance Progression
  const strengthByDay = new Map<string, { volumeKg: number; maxWeightKg: number; reps: number }>();
  const enduranceByDay = new Map<string, { durationMinutes: number; distanceKm: number }>();

  for (const w of filteredWorkouts) {
    const dk = getDateKeyInTimezone(w.performedAt, w.timezone || tz);
    if (w.category === 'strength_weighted' || w.category === 'bodyweight') {
      const cur = strengthByDay.get(dk) || { volumeKg: 0, maxWeightKg: 0, reps: 0 };
      cur.volumeKg += w.volumeApplicable ? w.volumeKg : 0;
      cur.maxWeightKg = Math.max(cur.maxWeightKg, w.maxWeightKg || 0);
      cur.reps += w.totalReps || 0;
      strengthByDay.set(dk, cur);
    } else if (w.category === 'cardio' || w.category === 'endurance') {
      const cur = enduranceByDay.get(dk) || { durationMinutes: 0, distanceKm: 0 };
      cur.durationMinutes += Math.round((w.durationSeconds || 0) / 60);
      cur.distanceKm += w.distanceKm || 0;
      enduranceByDay.set(dk, cur);
    }
  }

  const strengthProgression = Array.from(strengthByDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, v]) => ({
      dateKey,
      volumeKg: Math.round(v.volumeKg * 100) / 100,
      maxWeightKg: v.maxWeightKg,
      reps: v.reps,
    }));

  const enduranceProgression = Array.from(enduranceByDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, v]) => ({
      dateKey,
      durationMinutes: v.durationMinutes,
      distanceKm: Math.round(v.distanceKm * 100) / 100,
    }));

  const freqTarget = Math.max(1, params.profile.targetWeeklyFrequency || 3);
  const durTarget = freqTarget * Math.max(10, params.profile.targetSessionMinutes || 30);
  const goalCompletion = {
    weeklyFrequencyTarget: freqTarget,
    weeklyFrequencyActual: weeklySummary.workoutCount,
    weeklyFrequencyPercent: Math.min(100, Math.round((weeklySummary.workoutCount / freqTarget) * 100)),
    weeklyDurationTargetMinutes: durTarget,
    weeklyDurationActualMinutes: weeklySummary.totalDurationMinutes,
    weeklyDurationPercent: Math.min(100, Math.round((weeklySummary.totalDurationMinutes / durTarget) * 100)),
  };

  // Phase 7: Smart Fitness Insights strictly grounded in real logged comparison data
  const insights = buildSmartFitnessInsights({
    activeWorkouts,
    weeklySummary,
    previousWeeklySummary,
    monthlySummary,
    previousMonthlySummary,
    exerciseHistories,
    muscleDistribution,
    streaks,
    profile: params.profile,
    timezone: tz,
    todayKey,
  });

  return {
    timeframe: params.timeframe,
    timezone: tz,
    totalWorkouts: activeWorkouts.length,
    isEmpty: activeWorkouts.length === 0,
    weeklySummary,
    previousWeeklySummary,
    monthlySummary,
    previousMonthlySummary,
    timeframeSummary,
    dailySeries,
    consistencyCalendar,
    currentStreakDays: streaks.currentStreakDays,
    longestStreakDays: streaks.longestStreakDays,
    muscleDistribution,
    exerciseHistories,
    strengthProgression,
    enduranceProgression,
    goalCompletion,
    insights,
  };
}

function buildSmartFitnessInsights(params: {
  activeWorkouts: StructuredWorkoutEntry[];
  weeklySummary: FitnessPeriodSummary;
  previousWeeklySummary: FitnessPeriodSummary;
  monthlySummary: FitnessPeriodSummary;
  previousMonthlySummary: FitnessPeriodSummary;
  exerciseHistories: FitnessAnalyticsSummary['exerciseHistories'];
  muscleDistribution: FitnessAnalyticsSummary['muscleDistribution'];
  streaks: { currentStreakDays: number; longestStreakDays: number };
  profile: FitnessProfile;
  timezone: string;
  todayKey: string;
}): FitnessSmartInsight[] {
  const {
    activeWorkouts,
    weeklySummary,
    previousWeeklySummary,
    exerciseHistories,
    streaks,
    profile,
    timezone,
    todayKey,
  } = params;

  if (activeWorkouts.length === 0) {
    return [
      {
        id: 'insight-empty',
        kind: 'empty_state',
        title: 'No Training Telemetry Recorded Yet',
        message:
          'Log your first structured workout or verified Aether Vision session to unlock trend comparisons, muscle balance alerts, and personal records.',
        comparisonPeriod: 'Baseline awaiting first session',
        trendDirection: 'neutral',
      },
    ];
  }

  const insights: FitnessSmartInsight[] = [];

  // 1. Weekly frequency comparison vs prior 7 days
  const curW = weeklySummary.workoutCount;
  const prevW = previousWeeklySummary.workoutCount;
  if (prevW > 0) {
    const pct = Math.round(((curW - prevW) / prevW) * 100);
    insights.push({
      id: 'insight-freq-delta',
      kind: 'frequency',
      title:
        pct > 0
          ? 'Weekly Workout Frequency Rising'
          : pct < 0
          ? 'Weekly Frequency Below Prior Week'
          : 'Steady Weekly Cadence',
      message: `You logged ${curW} session${curW === 1 ? '' : 's'} in the last 7 days (${weeklySummary.startDateKey} to ${weeklySummary.endDateKey}) compared to ${prevW} in the prior 7 days (${previousWeeklySummary.startDateKey} to ${previousWeeklySummary.endDateKey}).`,
      comparisonPeriod: `${weeklySummary.startDateKey}..${weeklySummary.endDateKey} vs ${previousWeeklySummary.startDateKey}..${previousWeeklySummary.endDateKey}`,
      trendDirection: pct > 0 ? 'up' : pct < 0 ? 'down' : 'neutral',
      deltaLabel: `${pct >= 0 ? '+' : ''}${pct}% (${curW} vs ${prevW})`,
    });
  } else {
    insights.push({
      id: 'insight-freq-baseline',
      kind: 'frequency',
      title: 'Building Your 7-Day Baseline',
      message: `${curW} session${curW === 1 ? '' : 's'} logged this week against your target of ${profile.targetWeeklyFrequency} sessions/week. Prior 7 days had 0 logged sessions.`,
      comparisonPeriod: `${weeklySummary.startDateKey}..${weeklySummary.endDateKey} vs prior 7d (0 sessions)`,
      trendDirection: curW >= profile.targetWeeklyFrequency ? 'up' : 'neutral',
      deltaLabel: `${curW}/${profile.targetWeeklyFrequency} goal`,
    });
  }

  // 2. Top progressing exercise
  const exWithTrend = exerciseHistories.find(ex => ex.trendDeltaLabel !== null);
  if (exWithTrend) {
    insights.push({
      id: `insight-ex-${exWithTrend.exerciseId}`,
      kind: exWithTrend.category === 'cardio' || exWithTrend.category === 'endurance' ? 'endurance' : 'strength',
      title: `${exWithTrend.exerciseName} Session Trend`,
      message: `Across ${exWithTrend.sessionCount} logged sessions, your latest ${exWithTrend.exerciseName} performance shows: ${exWithTrend.trendDeltaLabel}.`,
      comparisonPeriod: `Latest session vs previous ${exWithTrend.exerciseName} entry`,
      trendDirection: exWithTrend.trendDeltaLabel?.startsWith('+') ? 'up' : 'neutral',
      deltaLabel: exWithTrend.trendDeltaLabel || undefined,
    });
  }

  // 3. Muscle-group balance check (past 14 days)
  const fourteenDaysAgo = addDaysToDateKey(todayKey, -13);
  const recent14 = activeWorkouts.filter(
    w => getDateKeyInTimezone(w.performedAt, w.timezone || timezone) >= fourteenDaysAgo
  );
  if (recent14.length >= 3) {
    const trainedMuscles = new Set<FitnessMuscleGroup>();
    for (const w of recent14) {
      for (const m of w.muscleGroups) trainedMuscles.add(m);
    }
    const coreMovementGroups: FitnessMuscleGroup[] = ['chest', 'back', 'quads', 'hamstrings', 'core'];
    const untrained = coreMovementGroups.filter(m => !trainedMuscles.has(m));
    if (untrained.length > 0 && untrained.length < coreMovementGroups.length) {
      insights.push({
        id: 'insight-muscle-balance',
        kind: 'muscle_balance',
        title: 'Muscle Group Balance Opportunity',
        message: `Over the last 14 days (${fourteenDaysAgo} to ${todayKey}), ${untrained.map(m => FITNESS_MUSCLE_LABELS[m]).join(', ')} received 0 targeted sets while other groups progressed. Adding a balanced movement helps symmetry and injury resilience.`,
        comparisonPeriod: `Last 14 days (${recent14.length} sessions)`,
        trendDirection: 'attention',
      });
    }
  }

  // 4. Consistency streak insight
  if (streaks.currentStreakDays >= 2) {
    insights.push({
      id: 'insight-streak',
      kind: 'consistency',
      title: 'Active Training Streak',
      message: `You have maintained a ${streaks.currentStreakDays}-day consecutive training rhythm (all-time best: ${streaks.longestStreakDays} days). Schedule planned recovery days to sustain momentum safely.`,
      comparisonPeriod: `Consecutive days ending ${todayKey}`,
      trendDirection: 'up',
      deltaLabel: `${streaks.currentStreakDays}d streak`,
    });
  }

  return insights;
}
