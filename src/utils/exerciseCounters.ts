import type {
  ExerciseCounterEntry,
  ExerciseType,
  FitnessSession,
} from '../types/game.ts';

export interface ExerciseCounterMeta {
  type: ExerciseType;
  label: string;
  unit: 'reps' | 'units' | 'mins';
  group: 'pushups' | 'reps' | 'other';
}

export const EXERCISE_COUNTER_CATALOG: ExerciseCounterMeta[] = [
  { type: 'pushup', label: 'Push-ups', unit: 'reps', group: 'pushups' },
  { type: 'squat', label: 'Squats', unit: 'reps', group: 'reps' },
  { type: 'lunge', label: 'Lunges', unit: 'reps', group: 'reps' },
  { type: 'jumping_jack', label: 'Jumping Jacks', unit: 'reps', group: 'reps' },
  { type: 'knee_raise', label: 'High Knees', unit: 'reps', group: 'reps' },
  { type: 'bicep_curl', label: 'Bicep Curls', unit: 'reps', group: 'reps' },
  { type: 'shoulder_press', label: 'Shoulder Presses', unit: 'reps', group: 'reps' },
  { type: 'plank', label: 'Planks', unit: 'units', group: 'other' },
  { type: 'walking', label: 'Walking', unit: 'mins', group: 'other' },
  { type: 'running', label: 'Running', unit: 'mins', group: 'other' },
  { type: 'cycling', label: 'Cycling', unit: 'mins', group: 'other' },
  { type: 'gym', label: 'Strength / Gym', unit: 'mins', group: 'other' },
  { type: 'yoga', label: 'Yoga & Mobility', unit: 'mins', group: 'other' },
];

const LABEL_MAP: Record<string, string> = Object.fromEntries(
  EXERCISE_COUNTER_CATALOG.map(entry => [entry.type, entry.label])
);

const VALID_TYPES = new Set<string>(EXERCISE_COUNTER_CATALOG.map(e => e.type));

export function normalizeExerciseType(rawType?: string, rawName?: string): ExerciseType {
  const candidate = String(rawType || '').trim().toLowerCase();
  if (VALID_TYPES.has(candidate)) {
    return candidate as ExerciseType;
  }

  const name = String(rawName || '').trim().toLowerCase();
  if (name.includes('push')) return 'pushup';
  if (name.includes('squat')) return 'squat';
  if (name.includes('lunge')) return 'lunge';
  if (name.includes('jumping') || name.includes('jack')) return 'jumping_jack';
  if (name.includes('plank')) return 'plank';
  if (name.includes('knee')) return 'knee_raise';
  if (name.includes('curl')) return 'bicep_curl';
  if (name.includes('press') || name.includes('shoulder')) return 'shoulder_press';
  if (name.includes('walk')) return 'walking';
  if (name.includes('run') || name.includes('jog')) return 'running';
  if (name.includes('cycl') || name.includes('bike')) return 'cycling';
  if (name.includes('yoga') || name.includes('stretch') || name.includes('mobility')) return 'yoga';
  if (name.includes('gym') || name.includes('strength') || name.includes('weight')) return 'gym';
  return 'gym';
}

export function getExerciseLabel(type: ExerciseType): string {
  return LABEL_MAP[type] || 'Other Exercise';
}

export function computeWorkoutRewardMetrics(params: {
  durationMinutes: number;
  repetitions: number;
  verifiedWithAetherVision: boolean;
}): {
  xpAwarded: number;
  goldAwarded: number;
  aetherPointsAwarded: number;
} {
  const durationMinutes = Math.min(180, Math.max(1, Math.round(Number(params.durationMinutes || 1))));
  const repetitions = Math.min(500, Math.max(0, Math.round(Number(params.repetitions || 0))));
  const verified = Boolean(params.verifiedWithAetherVision);

  if (verified) {
    const xpAwarded = Math.min(
      380,
      Math.round(60 + durationMinutes * 3 + Math.min(220, repetitions * 5))
    );
    const goldAwarded = Math.min(
      140,
      Math.round(35 + durationMinutes * 1.5 + Math.min(65, repetitions * 2))
    );
    const aetherPointsAwarded = Math.min(
      80,
      Math.round(20 + durationMinutes * 0.8 + Math.min(35, Math.floor(repetitions * 0.8)))
    );
    return { xpAwarded, goldAwarded, aetherPointsAwarded };
  }

  const xpAwarded = Math.min(
    160,
    Math.round(25 + durationMinutes * 2 + Math.min(40, Math.floor(repetitions * 0.8)))
  );
  const goldAwarded = Math.min(85, Math.round(15 + durationMinutes));
  const aetherPointsAwarded = Math.min(40, Math.round(10 + durationMinutes * 0.5));
  return { xpAwarded, goldAwarded, aetherPointsAwarded };
}

export function createEmptyExerciseCounter(type: ExerciseType): ExerciseCounterEntry {
  return {
    exerciseType: type,
    label: getExerciseLabel(type),
    reps: 0,
    sessions: 0,
    durationMinutes: 0,
    verifiedReps: 0,
    verifiedSessions: 0,
  };
}

export function incrementExerciseCounterMap(
  current: Record<string, ExerciseCounterEntry> | undefined,
  session: {
    exerciseType?: string;
    exerciseName?: string;
    repetitions?: number;
    durationMinutes?: number;
    verifiedWithAetherVision?: boolean;
    timestamp?: string;
  }
): Record<string, ExerciseCounterEntry> {
  const next: Record<string, ExerciseCounterEntry> = { ...(current || {}) };
  const type = normalizeExerciseType(session.exerciseType, session.exerciseName);
  const prev = next[type] || createEmptyExerciseCounter(type);
  const reps = Math.max(0, Math.round(Number(session.repetitions || 0)));
  const durationMinutes = Math.max(0, Math.round(Number(session.durationMinutes || 0)));
  const verified = Boolean(session.verifiedWithAetherVision);

  next[type] = {
    exerciseType: type,
    label: prev.label || getExerciseLabel(type),
    reps: prev.reps + reps,
    sessions: prev.sessions + 1,
    durationMinutes: prev.durationMinutes + durationMinutes,
    verifiedReps: prev.verifiedReps + (verified ? reps : 0),
    verifiedSessions: prev.verifiedSessions + (verified ? 1 : 0),
    lastUpdatedAt: session.timestamp || new Date().toISOString(),
  };
  return next;
}

export function deriveExerciseCountersFromSessions(
  sessions: Array<
    Pick<
      FitnessSession,
      'exerciseType' | 'exerciseName' | 'repetitions' | 'durationMinutes' | 'verifiedWithAetherVision' | 'timestamp'
    >
  >
): Record<string, ExerciseCounterEntry> {
  let acc: Record<string, ExerciseCounterEntry> = {};
  for (const session of sessions) {
    acc = incrementExerciseCounterMap(acc, session);
  }
  return acc;
}

export function reconcileExerciseCounters(
  stored: Record<string, ExerciseCounterEntry> | undefined,
  sessions: Array<
    Pick<
      FitnessSession,
      'exerciseType' | 'exerciseName' | 'repetitions' | 'durationMinutes' | 'verifiedWithAetherVision' | 'timestamp'
    >
  >
): Record<string, ExerciseCounterEntry> {
  const fromSessions = deriveExerciseCountersFromSessions(sessions);
  const merged: Record<string, ExerciseCounterEntry> = { ...(stored || {}) };

  for (const [key, entry] of Object.entries(fromSessions)) {
    const existing = merged[key];
    if (!existing) {
      merged[key] = entry;
    } else {
      merged[key] = {
        exerciseType: entry.exerciseType,
        label: existing.label || entry.label,
        reps: Math.max(existing.reps || 0, entry.reps),
        sessions: Math.max(existing.sessions || 0, entry.sessions),
        durationMinutes: Math.max(existing.durationMinutes || 0, entry.durationMinutes),
        verifiedReps: Math.max(existing.verifiedReps || 0, entry.verifiedReps),
        verifiedSessions: Math.max(existing.verifiedSessions || 0, entry.verifiedSessions),
        lastUpdatedAt: entry.lastUpdatedAt || existing.lastUpdatedAt,
      };
    }
  }
  return merged;
}

export function summarizeSeparateExerciseCounters(
  counters: Record<string, ExerciseCounterEntry> | undefined
): {
  pushupsCount: number;
  pushupsSessions: number;
  otherRepsTotal: number;
  repExercises: ExerciseCounterEntry[];
  otherSupportedExercises: ExerciseCounterEntry[];
} {
  const map = counters || {};
  const pushups = map.pushup || createEmptyExerciseCounter('pushup');

  const repTypes = EXERCISE_COUNTER_CATALOG.filter(c => c.group === 'reps').map(c => c.type);
  const repExercises = repTypes.map(t => map[t] || createEmptyExerciseCounter(t));
  const otherRepsTotal = repExercises.reduce((sum, entry) => sum + entry.reps, 0);

  const otherTypes = EXERCISE_COUNTER_CATALOG.filter(c => c.group === 'other').map(c => c.type);
  const otherSupportedExercises = otherTypes.map(t => map[t] || createEmptyExerciseCounter(t));

  return {
    pushupsCount: pushups.reps,
    pushupsSessions: pushups.sessions,
    otherRepsTotal,
    repExercises,
    otherSupportedExercises,
  };
}
