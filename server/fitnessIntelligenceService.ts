import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { resolveVerifiedCaller } from './authGuard.ts';
import {
  FITNESS_EQUIPMENT_LABELS,
  FITNESS_EXERCISE_CATALOG,
  FITNESS_GOAL_LABELS,
  FITNESS_MUSCLE_LABELS,
  getCatalogExerciseById,
  isExerciseAvailableForEquipment,
  mapLegacyExerciseTypeToCatalogId,
  resolveExerciseMeta,
} from '../src/data/fitnessExerciseCatalog.ts';
import {
  addDaysToDateKey,
  computeFitnessAnalyticsSnapshot,
  computeStructuredWorkoutMetrics,
  formatDurationSeconds,
  formatWeightForUnit,
  getDateKeyInTimezone,
  recomputePersonalRecordsFromWorkouts,
} from '../src/utils/fitnessAnalyticsEngine.ts';
import type {
  ExperienceLevel,
  FitnessAiStatusMeta,
  FitnessEquipmentTag,
  FitnessExerciseCategory,
  FitnessGoalType,
  FitnessMuscleGroup,
  FitnessPersonalRecord,
  FitnessPlannedExercise,
  FitnessPlannedSession,
  FitnessProfile,
  FitnessPrTimelineEvent,
  FitnessRecoveryPreference,
  FitnessSession,
  FitnessTimeframeFilter,
  FitnessTrainingPlan,
  MentorDailyGuidancePayload,
  MentorProgressAnalysisPayload,
  MentorWorkoutRecommendationPayload,
  StructuredWorkoutEntry,
  StructuredWorkoutSet,
  StructuredWorkoutStatus,
  WorkoutAuditLogEntry,
} from '../src/types/game.ts';

interface UserFitnessIntelStore {
  profile: FitnessProfile;
  workouts: StructuredWorkoutEntry[];
  auditLogs: WorkoutAuditLogEntry[];
  personalRecords: FitnessPersonalRecord[];
  prTimeline: FitnessPrTimelineEvent[];
  trainingPlans: FitnessTrainingPlan[];
  aiRequestTimestamps: number[];
}

interface FitnessIntelLedgerFile {
  users: Record<string, UserFitnessIntelStore>;
}

const VALID_EXPERIENCE_LEVELS = new Set<ExperienceLevel>([
  'beginner',
  'intermediate',
  'experienced',
]);
const VALID_GOALS = new Set<FitnessGoalType>([
  'muscle_building',
  'strength',
  'endurance',
  'general_fitness',
  'weight_management',
  'flexibility_mobility',
  'bodyweight',
]);
const VALID_CATEGORIES = new Set<FitnessExerciseCategory>([
  'strength_weighted',
  'bodyweight',
  'cardio',
  'endurance',
  'mobility',
]);
const VALID_EQUIPMENT = new Set<FitnessEquipmentTag>([
  'none',
  'dumbbells',
  'barbell',
  'kettlebell',
  'pullup_bar',
  'bench',
  'resistance_bands',
  'machines',
  'cardio_machine',
  'yoga_mat',
]);
const VALID_RECOVERY_PREFS = new Set<FitnessRecoveryPreference>([
  'gentle',
  'balanced',
  'high_readiness',
]);
const VALID_TIMEFRAMES = new Set<FitnessTimeframeFilter>(['7d', '30d', '90d', 'all']);
const VALID_STATUSES = new Set<StructuredWorkoutStatus>(['completed', 'partial', 'skipped']);

const AI_TIMEOUT_MS = 25_000;
const AI_CACHE_TTL_MS = 10 * 60_000;
const AI_RATE_WINDOW_MS = 60_000;
const AI_RATE_MAX_REQUESTS = 15;
const RAPID_DUPLICATE_WINDOW_MS = 20_000;

const SAFETY_DISCLAIMER =
  'Train with controlled form and stop immediately if you feel sharp pain, dizziness, or joint discomfort. Never train through pain; consult a qualified healthcare or fitness professional when recovering from injury.';

const DAY_LABELS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

async function withAiTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`ETIMEDOUT: ${label} timed out after ${AI_TIMEOUT_MS}ms.`)),
          AI_TIMEOUT_MS
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createDefaultFitnessProfile(userId: string): FitnessProfile {
  return {
    userId,
    experienceLevel: 'beginner',
    trainingGoals: ['general_fitness'],
    preferredExerciseTypes: ['bodyweight', 'cardio'],
    availableEquipment: ['none'],
    targetWeeklyFrequency: 3,
    targetSessionMinutes: 30,
    preferredWeightUnit: 'kg',
    preferredDistanceUnit: 'km',
    injuriesOrLimitations: '',
    recoveryPreference: 'balanced',
    configuredByUser: false,
    updatedAt: new Date().toISOString(),
  };
}

function buildRapidSignature(params: {
  exerciseId: string;
  sets: StructuredWorkoutSet[];
  durationSeconds: number;
  distanceKm: number;
}): string {
  const setsSig = params.sets
    .map(s => `${s.reps || 0}x${s.weightKg || 0}x${s.durationSeconds || 0}`)
    .join(',');
  return `${params.exerciseId}|${setsSig}|d:${params.durationSeconds}|dist:${params.distanceKm}`;
}

export function createFitnessIntelligenceService(
  rootDir: string,
  opts?: {
    geminiModel?: string;
    getGeminiClient?: () => GoogleGenAI;
    parseGeminiJson?: <T>(text: string | undefined) => T;
    extractErrorStatus?: (err: any) => { status: number; message: string };
    onRecordsUpdated?: (params: {
      userId: string;
      records: FitnessPersonalRecord[];
    }) => Promise<void> | void;
    onWorkoutCompleted?: (params: {
      userId: string;
      workout: StructuredWorkoutEntry;
      timezone: string;
    }) => Promise<{ attributeId?: string; xpAwarded?: number; duplicate?: boolean; newLevel?: number } | void> | void;
  }
) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_fitness_intelligence.json');
  let queue: Promise<void> = Promise.resolve();

  // TTL cache & single-flight deduplication for AI Mentor / Planner calls (Zero-Budget Optimization)
  const aiResponseCache = new Map<string, { expiresAt: number; payload: any }>();
  const aiInFlight = new Map<string, Promise<any>>();

  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = queue;
    queue = new Promise<void>(resolve => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const readLedger = (): FitnessIntelLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.users && typeof parsed.users === 'object') {
          return { users: parsed.users };
        }
      }
    } catch {
      // ignore corrupted read
    }
    return { users: {} };
  };

  const writeLedger = (data: FitnessIntelLedgerFile) => {
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(data, null, 2), 'utf8');
  };

  const ensureUserStore = (ledger: FitnessIntelLedgerFile, userId: string): UserFitnessIntelStore => {
    if (!ledger.users[userId]) {
      ledger.users[userId] = {
        profile: createDefaultFitnessProfile(userId),
        workouts: [],
        auditLogs: [],
        personalRecords: [],
        prTimeline: [],
        trainingPlans: [],
        aiRequestTimestamps: [],
      };
    }
    const store = ledger.users[userId];
    if (!store.profile) store.profile = createDefaultFitnessProfile(userId);
    if (!Array.isArray(store.workouts)) store.workouts = [];
    if (!Array.isArray(store.auditLogs)) store.auditLogs = [];
    if (!Array.isArray(store.personalRecords)) store.personalRecords = [];
    if (!Array.isArray(store.prTimeline)) store.prTimeline = [];
    if (!Array.isArray(store.trainingPlans)) store.trainingPlans = [];
    if (!Array.isArray(store.aiRequestTimestamps)) store.aiRequestTimestamps = [];
    return store;
  };

  const clearAiCacheForUser = (userId: string) => {
    const prefix = `${userId}:`;
    for (const key of aiResponseCache.keys()) {
      if (key.startsWith(prefix)) aiResponseCache.delete(key);
    }
  };

  const recomputeUserDerivedState = (
    store: UserFitnessIntelStore,
    userId: string,
    timezone = 'UTC'
  ) => {
    const prResult = recomputePersonalRecordsFromWorkouts({
      userId,
      workouts: store.workouts,
      profile: store.profile,
      timezone,
    });
    store.personalRecords = prResult.records;
    store.prTimeline = prResult.timeline;
  };

  const buildStateResponseForStore = (
    store: UserFitnessIntelStore,
    userId: string,
    timeframe: FitnessTimeframeFilter,
    timezone: string
  ) => {
    const analytics = computeFitnessAnalyticsSnapshot({
      userId,
      workouts: store.workouts,
      profile: store.profile,
      timeframe,
      timezone,
    });
    const activeWorkouts = store.workouts
      .filter(w => !w.isDeleted)
      .slice()
      .sort((a, b) => Date.parse(b.performedAt) - Date.parse(a.performedAt));

    return {
      profile: store.profile,
      workouts: activeWorkouts,
      analytics,
      personalRecords: store.personalRecords,
      prTimeline: store.prTimeline.slice(0, 80),
      activePlan: store.trainingPlans[0] || null,
      recentAuditLogs: store.auditLogs.slice(0, 40),
    };
  };

  // Optional non-blocking Supabase RLS-scoped mirror sync when a real user JWT is present
  const extractBearer = (req?: Request): string => {
    if (!req) return '';
    const authHeader = String(req.headers['authorization'] || '').trim();
    return authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  };

  const syncToSupabasePostgrest = async (
    bearer: string,
    table: string,
    method: 'POST' | 'PATCH',
    body: Record<string, any>,
    querySuffix = ''
  ) => {
    if (!bearer) return;
    const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
    const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl || !anonKey) return;
    try {
      await fetch(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/${table}${querySuffix}`, {
        method,
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/json',
          Prefer: method === 'POST' ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal',
        },
        body: JSON.stringify(body),
      });
    } catch {
      // Non-fatal mirror sync; local authoritative server ledger remains intact
    }
  };

  const getFullStateForUser = async (
    userId: string,
    opts?: { timeframe?: FitnessTimeframeFilter; timezone?: string }
  ) => {
    const tf: FitnessTimeframeFilter =
      opts?.timeframe && VALID_TIMEFRAMES.has(opts.timeframe) ? opts.timeframe : '30d';
    const tz = opts?.timezone && opts.timezone.trim() ? opts.timezone.trim() : 'UTC';
    return withLock(() => {
      const ledger = readLedger();
      const store = ensureUserStore(ledger, userId);
      recomputeUserDerivedState(store, userId, tz);
      return buildStateResponseForStore(store, userId, tf, tz);
    });
  };

  const upsertProfileForUser = async (
    userId: string,
    updates: Partial<FitnessProfile>,
    bearer = ''
  ) => {
    const result = await withLock(() => {
      const ledger = readLedger();
      const store = ensureUserStore(ledger, userId);
      const cur = store.profile;

      const experienceLevel: ExperienceLevel =
        updates.experienceLevel && VALID_EXPERIENCE_LEVELS.has(updates.experienceLevel)
          ? updates.experienceLevel
          : cur.experienceLevel;

      const trainingGoals = Array.isArray(updates.trainingGoals)
        ? updates.trainingGoals.filter(g => VALID_GOALS.has(g)).slice(0, 5)
        : cur.trainingGoals;
      const safeGoals: FitnessGoalType[] =
        trainingGoals.length > 0 ? trainingGoals : ['general_fitness'];

      const preferredExerciseTypes = Array.isArray(updates.preferredExerciseTypes)
        ? updates.preferredExerciseTypes.filter(c => VALID_CATEGORIES.has(c)).slice(0, 5)
        : cur.preferredExerciseTypes;
      const safeCategories: FitnessExerciseCategory[] =
        preferredExerciseTypes.length > 0 ? preferredExerciseTypes : ['bodyweight'];

      const availableEquipment = Array.isArray(updates.availableEquipment)
        ? updates.availableEquipment.filter(e => VALID_EQUIPMENT.has(e)).slice(0, 10)
        : cur.availableEquipment;
      const safeEquipment: FitnessEquipmentTag[] = availableEquipment.includes('none')
        ? availableEquipment
        : ['none', ...availableEquipment];

      const targetWeeklyFrequency =
        updates.targetWeeklyFrequency !== undefined
          ? Math.min(7, Math.max(1, Math.round(Number(updates.targetWeeklyFrequency))))
          : cur.targetWeeklyFrequency;

      const targetSessionMinutes =
        updates.targetSessionMinutes !== undefined
          ? Math.min(180, Math.max(10, Math.round(Number(updates.targetSessionMinutes))))
          : cur.targetSessionMinutes;

      const preferredWeightUnit: 'kg' | 'lbs' =
        updates.preferredWeightUnit === 'lbs'
          ? 'lbs'
          : updates.preferredWeightUnit === 'kg'
          ? 'kg'
          : cur.preferredWeightUnit;

      const preferredDistanceUnit: 'km' | 'mi' =
        updates.preferredDistanceUnit === 'mi'
          ? 'mi'
          : updates.preferredDistanceUnit === 'km'
          ? 'km'
          : cur.preferredDistanceUnit;

      const recoveryPreference: FitnessRecoveryPreference =
        updates.recoveryPreference && VALID_RECOVERY_PREFS.has(updates.recoveryPreference)
          ? updates.recoveryPreference
          : cur.recoveryPreference;

      const injuriesOrLimitations =
        typeof updates.injuriesOrLimitations === 'string'
          ? updates.injuriesOrLimitations.trim().slice(0, 500)
          : cur.injuriesOrLimitations;

      const nextProfile: FitnessProfile = {
        userId,
        experienceLevel,
        trainingGoals: safeGoals,
        preferredExerciseTypes: safeCategories,
        availableEquipment: safeEquipment,
        targetWeeklyFrequency,
        targetSessionMinutes,
        preferredWeightUnit,
        preferredDistanceUnit,
        injuriesOrLimitations,
        recoveryPreference,
        configuredByUser: true,
        updatedAt: new Date().toISOString(),
      };

      store.profile = nextProfile;
      recomputeUserDerivedState(store, userId, 'UTC');
      clearAiCacheForUser(userId);
      writeLedger(ledger);
      return buildStateResponseForStore(store, userId, '30d', 'UTC');
    });

    if (bearer) {
      await syncToSupabasePostgrest(bearer, 'fitness_profiles', 'POST', {
        user_id: userId,
        experience_level: result.profile.experienceLevel,
        training_goals: result.profile.trainingGoals,
        preferred_exercise_types: result.profile.preferredExerciseTypes,
        available_equipment: result.profile.availableEquipment,
        target_weekly_frequency: result.profile.targetWeeklyFrequency,
        target_session_minutes: result.profile.targetSessionMinutes,
        preferred_weight_unit: result.profile.preferredWeightUnit,
        preferred_distance_unit: result.profile.preferredDistanceUnit,
        injuries_or_limitations: result.profile.injuriesOrLimitations,
        recovery_preference: result.profile.recoveryPreference,
        configured_by_user: true,
        updated_at: result.profile.updatedAt,
      });
    }

    return result;
  };

  const logWorkoutForUser = async (
    userId: string,
    input: {
      exerciseId?: string;
      exerciseName?: string;
      category?: FitnessExerciseCategory;
      sets?: StructuredWorkoutSet[];
      durationSeconds?: number;
      distanceKm?: number;
      restSeconds?: number;
      rpe?: number | null;
      notes?: string;
      status?: StructuredWorkoutStatus;
      source?: StructuredWorkoutEntry['source'];
      linkedVisionSessionId?: string | null;
      performedAt?: string;
      timezone?: string;
      idempotencyKey?: string | null;
    },
    bearer = ''
  ) => {
    const outcome = await withLock(() => {
      const ledger = readLedger();
      const store = ensureUserStore(ledger, userId);

      const tz =
        typeof input.timezone === 'string' && input.timezone.trim()
          ? input.timezone.trim().slice(0, 64)
          : 'UTC';
      const idempotencyKey =
        typeof input.idempotencyKey === 'string' && input.idempotencyKey.trim()
          ? input.idempotencyKey.trim().slice(0, 140)
          : null;

      if (idempotencyKey) {
        const existingIdem = store.workouts.find(
          w => !w.isDeleted && w.idempotencyKey === idempotencyKey
        );
        if (existingIdem) {
          return {
            status: 200 as const,
            workout: existingIdem,
            deduplicated: true,
            newlyBrokenPrs: [] as FitnessPersonalRecord[],
            state: buildStateResponseForStore(store, userId, '30d', tz),
          };
        }
      }

      const meta = resolveExerciseMeta(
        String(input.exerciseId || ''),
        input.exerciseName,
        input.category
      );

      const rawSets = Array.isArray(input.sets) ? input.sets : [];
      const computed = computeStructuredWorkoutMetrics({
        meta,
        sets: rawSets,
        durationSeconds: input.durationSeconds,
        distanceKm: input.distanceKm,
      });

      const hasAnyEvidence =
        computed.totalReps > 0 || computed.durationSeconds > 0 || computed.distanceKm > 0;
      if (!hasAnyEvidence && input.status !== 'skipped') {
        return {
          status: 400 as const,
          error: 'Please record repetitions, duration, or distance for your workout entry.',
        };
      }

      const performedAt =
        typeof input.performedAt === 'string' && !Number.isNaN(Date.parse(input.performedAt))
          ? new Date(input.performedAt).toISOString()
          : new Date().toISOString();

      // Rapid duplicate submission protection (<20s identical workout signature)
      const sig = buildRapidSignature({
        exerciseId: meta.id,
        sets: computed.sets,
        durationSeconds: computed.durationSeconds,
        distanceKm: computed.distanceKm,
      });
      const nowMs = Date.now();
      const rapidDup = store.workouts.find(w => {
        if (w.isDeleted) return false;
        const ageMs = Math.abs(nowMs - Date.parse(w.createdAt));
        if (ageMs > RAPID_DUPLICATE_WINDOW_MS) return false;
        const wSig = buildRapidSignature({
          exerciseId: w.exerciseId,
          sets: w.sets,
          durationSeconds: w.durationSeconds,
          distanceKm: w.distanceKm,
        });
        return wSig === sig;
      });
      if (rapidDup) {
        return {
          status: 200 as const,
          workout: rapidDup,
          deduplicated: true,
          newlyBrokenPrs: [] as FitnessPersonalRecord[],
          state: buildStateResponseForStore(store, userId, '30d', tz),
        };
      }

      const prevPrMap = new Map<string, number>(
        store.personalRecords.map(pr => [pr.recordKey, pr.numericValue])
      );

      const nowIso = new Date().toISOString();
      const rpeNum =
        input.rpe !== undefined && input.rpe !== null && Number.isFinite(Number(input.rpe))
          ? Math.min(10, Math.max(1, Math.round(Number(input.rpe) * 10) / 10))
          : null;

      const avgRest =
        computed.sets.length > 0
          ? Math.round(
              computed.sets.reduce((sum, s) => sum + (s.restSeconds ?? 60), 0) /
                computed.sets.length
            )
          : Math.min(1800, Math.max(0, Math.round(Number(input.restSeconds ?? 60))));

      const entry: StructuredWorkoutEntry = {
        id: `fw-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId,
        exerciseId: meta.id,
        exerciseName:
          typeof input.exerciseName === 'string' && input.exerciseName.trim()
            ? input.exerciseName.trim().slice(0, 80)
            : meta.name,
        category: meta.category,
        muscleGroups: Array.from(new Set([...meta.primaryMuscles, ...meta.secondaryMuscles])),
        equipmentUsed: meta.equipmentRequired,
        sets: computed.sets,
        setsCount: computed.setsCount,
        totalReps: computed.totalReps,
        maxWeightKg: computed.maxWeightKg,
        volumeKg: computed.volumeKg,
        volumeApplicable: computed.volumeApplicable,
        durationSeconds: computed.durationSeconds,
        distanceKm: computed.distanceKm,
        restSeconds: avgRest,
        rpe: rpeNum,
        notes: typeof input.notes === 'string' ? input.notes.trim().slice(0, 600) : '',
        status: input.status && VALID_STATUSES.has(input.status) ? input.status : 'completed',
        source: input.source || 'structured_log',
        linkedVisionSessionId: input.linkedVisionSessionId || null,
        performedAt,
        timezone: tz,
        idempotencyKey,
        editCount: 0,
        isDeleted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.workouts.unshift(entry);

      const auditEntry: WorkoutAuditLogEntry = {
        id: `fwa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        workoutId: entry.id,
        userId,
        action: 'create',
        editReason: 'Initial logged workout',
        previousSnapshot: null,
        newSnapshot: {
          exerciseId: entry.exerciseId,
          exerciseName: entry.exerciseName,
          setsCount: entry.setsCount,
          totalReps: entry.totalReps,
          maxWeightKg: entry.maxWeightKg,
          volumeKg: entry.volumeKg,
          durationSeconds: entry.durationSeconds,
          distanceKm: entry.distanceKm,
          status: entry.status,
          performedAt: entry.performedAt,
        },
        createdAt: nowIso,
      };
      store.auditLogs.unshift(auditEntry);
      if (store.auditLogs.length > 500) store.auditLogs = store.auditLogs.slice(0, 500);

      recomputeUserDerivedState(store, userId, tz);
      const newlyBrokenPrs = store.personalRecords.filter(pr => {
        const oldVal = prevPrMap.get(pr.recordKey) ?? 0;
        return pr.workoutId === entry.id && pr.numericValue > oldVal;
      });

      clearAiCacheForUser(userId);
      writeLedger(ledger);

      return {
        status: 201 as const,
        workout: entry,
        auditEntry,
        deduplicated: false,
        newlyBrokenPrs,
        state: buildStateResponseForStore(store, userId, '30d', tz),
      };
    });

    if ('error' in outcome) return outcome;

    if (bearer && !outcome.deduplicated) {
      const w = outcome.workout;
      await syncToSupabasePostgrest(bearer, 'fitness_workouts', 'POST', {
        id: w.id,
        user_id: userId,
        exercise_id: w.exerciseId,
        exercise_name: w.exerciseName,
        category: w.category,
        muscle_groups: w.muscleGroups,
        equipment_used: w.equipmentUsed,
        sets_data: w.sets,
        sets_count: w.setsCount,
        total_reps: w.totalReps,
        max_weight_kg: w.maxWeightKg,
        volume_kg: w.volumeKg,
        volume_applicable: w.volumeApplicable,
        duration_seconds: w.durationSeconds,
        distance_km: w.distanceKm,
        rest_seconds: w.restSeconds,
        rpe: w.rpe,
        notes: w.notes,
        status: w.status,
        source: w.source,
        linked_vision_session_id: w.linkedVisionSessionId,
        performed_at: w.performedAt,
        timezone: w.timezone,
        idempotency_key: w.idempotencyKey,
        edit_count: w.editCount,
        is_deleted: false,
        created_at: w.createdAt,
        updated_at: w.updatedAt,
      });
      if ('auditEntry' in outcome && outcome.auditEntry) {
        await syncToSupabasePostgrest(bearer, 'fitness_workout_audit_logs', 'POST', {
          id: outcome.auditEntry.id,
          workout_id: w.id,
          user_id: userId,
          action: 'create',
          edit_reason: outcome.auditEntry.editReason,
          previous_snapshot: null,
          new_snapshot: outcome.auditEntry.newSnapshot,
          created_at: outcome.auditEntry.createdAt,
        });
      }
    }

    if (opts?.onRecordsUpdated && !outcome.deduplicated) {
      await opts.onRecordsUpdated({ userId, records: outcome.state.personalRecords });
    }

    let attributeAward:
      | { attributeId?: string; xpAwarded?: number; duplicate?: boolean; newLevel?: number }
      | undefined;
    if (
      opts?.onWorkoutCompleted &&
      !outcome.deduplicated &&
      outcome.workout.status !== 'skipped'
    ) {
      const awardRes = await opts.onWorkoutCompleted({
        userId,
        workout: outcome.workout,
        timezone: outcome.workout.timezone || 'UTC',
      });
      if (awardRes && typeof awardRes === 'object') {
        attributeAward = awardRes;
      }
    }

    return {
      ...outcome,
      ...(attributeAward ? { attributeAward } : {}),
    };
  };

  const editWorkoutForUser = async (
    userId: string,
    workoutId: string,
    patch: {
      exerciseId?: string;
      exerciseName?: string;
      sets?: StructuredWorkoutSet[];
      durationSeconds?: number;
      distanceKm?: number;
      restSeconds?: number;
      rpe?: number | null;
      notes?: string;
      status?: StructuredWorkoutStatus;
      performedAt?: string;
      timezone?: string;
      editReason?: string;
    },
    bearer = ''
  ) => {
    const outcome = await withLock(() => {
      const ledger = readLedger();

      // Ownership check across ledger so IDOR attempts get explicit 403
      let ownerUid: string | null = null;
      let targetIdx = -1;
      for (const [uid, uStore] of Object.entries(ledger.users)) {
        const idx = uStore.workouts.findIndex(w => w.id === workoutId);
        if (idx !== -1) {
          ownerUid = uid;
          targetIdx = idx;
          break;
        }
      }

      if (!ownerUid || targetIdx === -1) {
        return { status: 404 as const, error: 'Workout entry not found.' };
      }
      if (ownerUid !== userId) {
        return { status: 403 as const, error: 'Forbidden: cannot edit another player workout.' };
      }

      const store = ensureUserStore(ledger, userId);
      const existing = store.workouts[targetIdx];
      if (!existing || existing.isDeleted) {
        return { status: 404 as const, error: 'Workout entry not found or already deleted.' };
      }

      const previousSnapshot: Partial<StructuredWorkoutEntry> = {
        exerciseId: existing.exerciseId,
        exerciseName: existing.exerciseName,
        sets: existing.sets,
        setsCount: existing.setsCount,
        totalReps: existing.totalReps,
        maxWeightKg: existing.maxWeightKg,
        volumeKg: existing.volumeKg,
        durationSeconds: existing.durationSeconds,
        distanceKm: existing.distanceKm,
        rpe: existing.rpe,
        notes: existing.notes,
        status: existing.status,
        performedAt: existing.performedAt,
      };

      const meta = resolveExerciseMeta(
        patch.exerciseId ?? existing.exerciseId,
        patch.exerciseName ?? existing.exerciseName,
        existing.category
      );

      const nextSetsInput = Array.isArray(patch.sets) ? patch.sets : existing.sets;
      const computed = computeStructuredWorkoutMetrics({
        meta,
        sets: nextSetsInput,
        durationSeconds:
          patch.durationSeconds !== undefined ? patch.durationSeconds : existing.durationSeconds,
        distanceKm: patch.distanceKm !== undefined ? patch.distanceKm : existing.distanceKm,
      });

      const nextStatus =
        patch.status && VALID_STATUSES.has(patch.status) ? patch.status : existing.status;

      const hasEvidence =
        computed.totalReps > 0 || computed.durationSeconds > 0 || computed.distanceKm > 0;
      if (!hasEvidence && nextStatus !== 'skipped') {
        return {
          status: 400 as const,
          error: 'Edited workout must contain repetitions, duration, or distance.',
        };
      }

      const nowIso = new Date().toISOString();
      const tz =
        typeof patch.timezone === 'string' && patch.timezone.trim()
          ? patch.timezone.trim().slice(0, 64)
          : existing.timezone;
      const performedAt =
        typeof patch.performedAt === 'string' && !Number.isNaN(Date.parse(patch.performedAt))
          ? new Date(patch.performedAt).toISOString()
          : existing.performedAt;

      const updated: StructuredWorkoutEntry = {
        ...existing,
        exerciseId: meta.id,
        exerciseName:
          typeof patch.exerciseName === 'string' && patch.exerciseName.trim()
            ? patch.exerciseName.trim().slice(0, 80)
            : patch.exerciseId
            ? meta.name
            : existing.exerciseName,
        category: meta.category,
        muscleGroups: Array.from(new Set([...meta.primaryMuscles, ...meta.secondaryMuscles])),
        equipmentUsed: meta.equipmentRequired,
        sets: computed.sets,
        setsCount: computed.setsCount,
        totalReps: computed.totalReps,
        maxWeightKg: computed.maxWeightKg,
        volumeKg: computed.volumeKg,
        volumeApplicable: computed.volumeApplicable,
        durationSeconds: computed.durationSeconds,
        distanceKm: computed.distanceKm,
        restSeconds:
          patch.restSeconds !== undefined
            ? Math.min(1800, Math.max(0, Math.round(Number(patch.restSeconds))))
            : existing.restSeconds,
        rpe:
          patch.rpe !== undefined
            ? patch.rpe === null
              ? null
              : Math.min(10, Math.max(1, Math.round(Number(patch.rpe) * 10) / 10))
            : existing.rpe,
        notes:
          typeof patch.notes === 'string' ? patch.notes.trim().slice(0, 600) : existing.notes,
        status: nextStatus,
        performedAt,
        timezone: tz,
        editCount: existing.editCount + 1,
        updatedAt: nowIso,
      };

      store.workouts[targetIdx] = updated;

      const newSnapshot: Partial<StructuredWorkoutEntry> = {
        exerciseId: updated.exerciseId,
        exerciseName: updated.exerciseName,
        sets: updated.sets,
        setsCount: updated.setsCount,
        totalReps: updated.totalReps,
        maxWeightKg: updated.maxWeightKg,
        volumeKg: updated.volumeKg,
        durationSeconds: updated.durationSeconds,
        distanceKm: updated.distanceKm,
        rpe: updated.rpe,
        notes: updated.notes,
        status: updated.status,
        performedAt: updated.performedAt,
      };

      const auditEntry: WorkoutAuditLogEntry = {
        id: `fwa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        workoutId: updated.id,
        userId,
        action: 'edit',
        editReason:
          typeof patch.editReason === 'string' && patch.editReason.trim()
            ? patch.editReason.trim().slice(0, 240)
            : 'User updated workout metrics',
        previousSnapshot,
        newSnapshot,
        createdAt: nowIso,
      };
      store.auditLogs.unshift(auditEntry);
      if (store.auditLogs.length > 500) store.auditLogs = store.auditLogs.slice(0, 500);

      // Recompute ALL PRs & analytics cleanly from active workouts
      recomputeUserDerivedState(store, userId, tz);
      clearAiCacheForUser(userId);
      writeLedger(ledger);

      return {
        status: 200 as const,
        workout: updated,
        auditEntry,
        state: buildStateResponseForStore(store, userId, '30d', tz),
      };
    });

    if ('error' in outcome) return outcome;

    if (bearer) {
      const w = outcome.workout;
      await syncToSupabasePostgrest(
        bearer,
        'fitness_workouts',
        'PATCH',
        {
          exercise_id: w.exerciseId,
          exercise_name: w.exerciseName,
          category: w.category,
          muscle_groups: w.muscleGroups,
          sets_data: w.sets,
          sets_count: w.setsCount,
          total_reps: w.totalReps,
          max_weight_kg: w.maxWeightKg,
          volume_kg: w.volumeKg,
          volume_applicable: w.volumeApplicable,
          duration_seconds: w.durationSeconds,
          distance_km: w.distanceKm,
          rest_seconds: w.restSeconds,
          rpe: w.rpe,
          notes: w.notes,
          status: w.status,
          performed_at: w.performedAt,
          timezone: w.timezone,
          edit_count: w.editCount,
          updated_at: w.updatedAt,
        },
        `?id=eq.${encodeURIComponent(w.id)}&user_id=eq.${encodeURIComponent(userId)}`
      );
      await syncToSupabasePostgrest(bearer, 'fitness_workout_audit_logs', 'POST', {
        id: outcome.auditEntry.id,
        workout_id: w.id,
        user_id: userId,
        action: 'edit',
        edit_reason: outcome.auditEntry.editReason,
        previous_snapshot: outcome.auditEntry.previousSnapshot,
        new_snapshot: outcome.auditEntry.newSnapshot,
        created_at: outcome.auditEntry.createdAt,
      });
    }

    if (opts?.onRecordsUpdated) {
      await opts.onRecordsUpdated({ userId, records: outcome.state.personalRecords });
    }

    return outcome;
  };

  const deleteWorkoutForUser = async (
    userId: string,
    workoutId: string,
    reason = 'Removed by player',
    bearer = ''
  ) => {
    const outcome = await withLock(() => {
      const ledger = readLedger();
      let ownerUid: string | null = null;
      let targetIdx = -1;
      for (const [uid, uStore] of Object.entries(ledger.users)) {
        const idx = uStore.workouts.findIndex(w => w.id === workoutId);
        if (idx !== -1) {
          ownerUid = uid;
          targetIdx = idx;
          break;
        }
      }
      if (!ownerUid || targetIdx === -1) {
        return { status: 404 as const, error: 'Workout entry not found.' };
      }
      if (ownerUid !== userId) {
        return { status: 403 as const, error: 'Forbidden: cannot delete another player workout.' };
      }

      const store = ensureUserStore(ledger, userId);
      const existing = store.workouts[targetIdx];
      if (existing.isDeleted) {
        return { status: 404 as const, error: 'Workout already deleted.' };
      }

      const nowIso = new Date().toISOString();
      store.workouts[targetIdx] = {
        ...existing,
        isDeleted: true,
        updatedAt: nowIso,
      };

      const auditEntry: WorkoutAuditLogEntry = {
        id: `fwa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        workoutId: existing.id,
        userId,
        action: 'delete',
        editReason: String(reason || 'Removed by player').slice(0, 240),
        previousSnapshot: {
          exerciseId: existing.exerciseId,
          exerciseName: existing.exerciseName,
          setsCount: existing.setsCount,
          totalReps: existing.totalReps,
          maxWeightKg: existing.maxWeightKg,
          volumeKg: existing.volumeKg,
          durationSeconds: existing.durationSeconds,
          distanceKm: existing.distanceKm,
        },
        newSnapshot: null,
        createdAt: nowIso,
      };
      store.auditLogs.unshift(auditEntry);

      recomputeUserDerivedState(store, userId, existing.timezone || 'UTC');
      clearAiCacheForUser(userId);
      writeLedger(ledger);

      return {
        status: 200 as const,
        auditEntry,
        state: buildStateResponseForStore(store, userId, '30d', existing.timezone || 'UTC'),
      };
    });

    if ('error' in outcome) return outcome;

    if (bearer) {
      await syncToSupabasePostgrest(
        bearer,
        'fitness_workouts',
        'PATCH',
        { is_deleted: true, updated_at: outcome.auditEntry.createdAt },
        `?id=eq.${encodeURIComponent(workoutId)}&user_id=eq.${encodeURIComponent(userId)}`
      );
      await syncToSupabasePostgrest(bearer, 'fitness_workout_audit_logs', 'POST', {
        id: outcome.auditEntry.id,
        workout_id: workoutId,
        user_id: userId,
        action: 'delete',
        edit_reason: outcome.auditEntry.editReason,
        previous_snapshot: outcome.auditEntry.previousSnapshot,
        new_snapshot: null,
        created_at: outcome.auditEntry.createdAt,
      });
    }

    if (opts?.onRecordsUpdated) {
      await opts.onRecordsUpdated({ userId, records: outcome.state.personalRecords });
    }

    return outcome;
  };

  const getWorkoutAuditLogsForUser = async (userId: string, workoutId: string) => {
    return withLock(() => {
      const ledger = readLedger();
      let ownerUid: string | null = null;
      for (const [uid, uStore] of Object.entries(ledger.users)) {
        if (uStore.workouts.some(w => w.id === workoutId)) {
          ownerUid = uid;
          break;
        }
      }
      if (!ownerUid) {
        return { status: 404 as const, error: 'Workout not found.' };
      }
      if (ownerUid !== userId) {
        return { status: 403 as const, error: 'Forbidden: cannot read another player audit log.' };
      }

      const store = ensureUserStore(ledger, userId);
      const logs = store.auditLogs
        .filter(a => a.workoutId === workoutId)
        .slice()
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return { status: 200 as const, logs };
    });
  };

  /**
   * Idempotently syncs verified Aether Vision workout sessions into structured fitness workouts.
   * Never mints XP, Gold, or Dungeon Strength.
   */
  const syncVerifiedVisionWorkoutsForUser = async (
    userId: string,
    sessions: FitnessSession[],
    timezone = 'UTC'
  ) => {
    const clean = Array.isArray(sessions) ? sessions.slice(0, 100) : [];
    if (clean.length === 0) {
      return getFullStateForUser(userId, { timeframe: '30d', timezone });
    }

    let importedCount = 0;
    let latestState: Awaited<ReturnType<typeof getFullStateForUser>> | null = null;
    for (const s of clean) {
      if (!s || !s.id) continue;
      const catId = mapLegacyExerciseTypeToCatalogId(s.exerciseType, s.exerciseName);
      const meta = resolveExerciseMeta(catId, s.exerciseName);
      const reps = Math.max(0, Math.round(Number(s.repetitions || 0)));
      const durationSec = Math.max(60, Math.round(Number(s.durationMinutes || 1) * 60));
      const res = await logWorkoutForUser(userId, {
        exerciseId: meta.id,
        exerciseName: s.exerciseName || meta.name,
        category: meta.category,
        sets: reps > 0 ? [{ setNumber: 1, reps, restSeconds: 60, completed: true }] : [],
        durationSeconds: durationSec,
        distanceKm: s.distanceKm ? Number(s.distanceKm) : 0,
        notes: s.verifiedWithAetherVision
          ? 'Synced from verified Aether Vision telemetry'
          : 'Synced from Aether Vision',
        status: 'completed',
        source: 'aether_vision_sync',
        linkedVisionSessionId: s.id,
        performedAt: s.timestamp,
        timezone,
        idempotencyKey: `vision_sync:${s.id}`,
      });
      if ('state' in res && res.state) {
        latestState = res.state;
        if (!res.deduplicated) importedCount += 1;
      }
    }

    if (!latestState) {
      latestState = await getFullStateForUser(userId, { timeframe: '30d', timezone });
    }
    return { ...latestState, importedCount };
  };

  /**
   * Compact, prompt-efficient snapshot grounded strictly in caller's own server-side fitness store.
   * Used both by new Fitness Intelligence Mentor/Planner endpoints AND server-side merged into legacy AI Mentor.
   */
  const getCompactContextForUser = async (userId: string, timezone = 'UTC') => {
    return withLock(() => {
      const ledger = readLedger();
      const store = ensureUserStore(ledger, userId);
      recomputeUserDerivedState(store, userId, timezone);
      const analytics = computeFitnessAnalyticsSnapshot({
        userId,
        workouts: store.workouts,
        profile: store.profile,
        timeframe: '30d',
        timezone,
      });
      const recentWorkouts = store.workouts
        .filter(w => !w.isDeleted && w.status !== 'skipped')
        .slice()
        .sort((a, b) => Date.parse(b.performedAt) - Date.parse(a.performedAt))
        .slice(0, 6)
        .map(w => ({
          id: w.id,
          exerciseId: w.exerciseId,
          exerciseName: w.exerciseName,
          category: w.category,
          muscleGroups: w.muscleGroups,
          setsCount: w.setsCount,
          totalReps: w.totalReps,
          maxWeightKg: w.maxWeightKg,
          volumeKg: w.volumeKg,
          durationMinutes: Math.round(w.durationSeconds / 60),
          distanceKm: w.distanceKm,
          performedAt: w.performedAt,
        }));

      return {
        profile: {
          experienceLevel: store.profile.experienceLevel,
          trainingGoals: store.profile.trainingGoals,
          preferredExerciseTypes: store.profile.preferredExerciseTypes,
          availableEquipment: store.profile.availableEquipment,
          targetWeeklyFrequency: store.profile.targetWeeklyFrequency,
          targetSessionMinutes: store.profile.targetSessionMinutes,
          preferredWeightUnit: store.profile.preferredWeightUnit,
          preferredDistanceUnit: store.profile.preferredDistanceUnit,
          injuriesOrLimitations: store.profile.injuriesOrLimitations,
          recoveryPreference: store.profile.recoveryPreference,
          configuredByUser: store.profile.configuredByUser,
        },
        totalWorkouts: analytics.totalWorkouts,
        weeklySummary: analytics.weeklySummary,
        previousWeeklySummary: analytics.previousWeeklySummary,
        monthlySummary: analytics.monthlySummary,
        currentStreakDays: analytics.currentStreakDays,
        longestStreakDays: analytics.longestStreakDays,
        muscleDistribution: analytics.muscleDistribution.slice(0, 6),
        personalRecords: store.personalRecords.slice(0, 8).map(pr => ({
          title: `${pr.exerciseName} (${pr.metricType.replace(/_/g, ' ')})`,
          exerciseId: pr.exerciseId,
          metricType: pr.metricType,
          displayValue: pr.displayValue,
          achievedAt: pr.achievedAt,
        })),
        recentWorkouts,
        insights: analytics.insights,
      };
    });
  };

  // --- DETERMINISTIC RULE-BASED ENGINES (Honest fallback when Gemini is unavailable) ---

  const pickCompatibleExercises = (
    profile: FitnessProfile,
    optsPick?: { excludeIds?: Set<string>; preferredMuscles?: FitnessMuscleGroup[]; limit?: number }
  ) => {
    const exclude = optsPick?.excludeIds || new Set<string>();
    const desiredCats = new Set(profile.preferredExerciseTypes);
    const pool = FITNESS_EXERCISE_CATALOG.filter(
      ex =>
        isExerciseAvailableForEquipment(ex, profile.availableEquipment) &&
        !exclude.has(ex.id)
    );
    const scored = pool.map(ex => {
      let score = 0;
      if (desiredCats.has(ex.category)) score += 3;
      if (optsPick?.preferredMuscles?.some(m => ex.primaryMuscles.includes(m))) score += 4;
      if (profile.trainingGoals.includes('endurance') && (ex.category === 'cardio' || ex.category === 'endurance')) score += 2;
      if (
        (profile.trainingGoals.includes('strength') || profile.trainingGoals.includes('muscle_building')) &&
        (ex.category === 'strength_weighted' || ex.category === 'bodyweight')
      ) {
        score += 2;
      }
      if (profile.trainingGoals.includes('flexibility_mobility') && ex.category === 'mobility') score += 3;
      if (profile.injuriesOrLimitations) {
        const inj = profile.injuriesOrLimitations.toLowerCase();
        if (inj.includes('knee') && ex.primaryMuscles.includes('quads') && ex.id === 'running') score -= 4;
        if (inj.includes('shoulder') && ex.id === 'shoulder_press') score -= 4;
        if ((inj.includes('back') || inj.includes('spine')) && ex.id === 'deadlift') score -= 4;
      }
      return { ex, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, optsPick?.limit || 4).map(s => s.ex);
  };

  const buildRuleBasedWorkoutPlan = (params: {
    userId: string;
    profile: FitnessProfile;
    recentWorkouts: Array<{ exerciseId: string; muscleGroups: FitnessMuscleGroup[] }>;
    weekStartKey: string;
    aiError?: string | null;
  }): FitnessTrainingPlan => {
    const { userId, profile, recentWorkouts, weekStartKey, aiError } = params;
    const freq = Math.min(6, Math.max(1, profile.targetWeeklyFrequency || 3));
    const daySlotsByFreq: Record<number, number[]> = {
      1: [2],
      2: [1, 4],
      3: [0, 2, 4],
      4: [0, 1, 3, 4],
      5: [0, 1, 2, 4, 5],
      6: [0, 1, 2, 3, 4, 5],
    };
    const activeDays = new Set(daySlotsByFreq[freq] || [0, 2, 4]);
    const lastExerciseIds = new Set(recentWorkouts.slice(0, 2).map(w => w.exerciseId));

    const focusCycle: Array<{ title: string; muscles: FitnessMuscleGroup[] }> = [
      { title: 'Upper Push & Core Stability', muscles: ['chest', 'shoulders', 'triceps', 'core'] },
      { title: 'Lower Body Power & Hinge', muscles: ['quads', 'glutes', 'hamstrings'] },
      { title: 'Back Pull & Conditioning', muscles: ['back', 'biceps', 'cardiorespiratory'] },
      { title: 'Full-Body Athletic Flow', muscles: ['full_body', 'core', 'cardiorespiratory'] },
    ];

    const setsBase =
      profile.experienceLevel === 'experienced' ? 4 : profile.experienceLevel === 'intermediate' ? 3 : 2;
    let trainingCount = 0;

    const sessions: FitnessPlannedSession[] = DAY_LABELS.map((dayLabel, dayIndex) => {
      const dateKey = addDaysToDateKey(weekStartKey, dayIndex);
      if (!activeDays.has(dayIndex)) {
        const isActiveRec = dayIndex === 6 || (profile.recoveryPreference !== 'gentle' && dayIndex === 3);
        return {
          id: `plan-day-${dayIndex}`,
          dayIndex,
          dayLabel,
          dateKey,
          sessionType: isActiveRec ? 'active_recovery' : 'rest',
          title: isActiveRec ? 'Active Recovery & Mobility' : 'Full Rest Day',
          focusMuscles: isActiveRec ? ['full_body', 'core'] : [],
          estimatedMinutes: isActiveRec ? 15 : 0,
          status: 'planned',
          rationale:
            profile.injuriesOrLimitations
              ? `Planned recovery day protecting against overload (${profile.injuriesOrLimitations}).`
              : 'Scheduled recovery supports neuromuscular adaptation and prevents overtraining.',
          exercises: isActiveRec
            ? [
                {
                  slotId: `slot-${dayIndex}-1`,
                  exerciseId: 'mobility_flow',
                  exerciseName: 'Dynamic Mobility & Stretch',
                  category: 'mobility',
                  targetSets: 1,
                  targetDurationSeconds: 900,
                  restSeconds: 30,
                  progressionNote: 'Easy conversational breathing; zero joint strain.',
                  substitutions: [
                    { exerciseId: 'yoga', exerciseName: 'Yoga & Mobility Flow' },
                    { exerciseId: 'walking', exerciseName: 'Brisk Walking' },
                  ],
                },
              ]
            : [],
        };
      }

      const cycle = focusCycle[trainingCount % focusCycle.length];
      trainingCount += 1;
      const chosen = pickCompatibleExercises(profile, {
        excludeIds: trainingCount === 1 ? lastExerciseIds : undefined,
        preferredMuscles: cycle.muscles,
        limit: profile.targetSessionMinutes >= 40 ? 4 : 3,
      });

      const exercises: FitnessPlannedExercise[] = chosen.map((ex, idx) => {
        const subs = ex.substitutions
          .map(sid => getCatalogExerciseById(sid))
          .filter((sub): sub is NonNullable<typeof sub> =>
            Boolean(sub && isExerciseAvailableForEquipment(sub, profile.availableEquipment))
          )
          .map(sub => ({ exerciseId: sub.id, exerciseName: sub.name }));

        return {
          slotId: `slot-${dayIndex}-${idx + 1}`,
          exerciseId: ex.id,
          exerciseName: ex.name,
          category: ex.category,
          targetSets: ex.category === 'cardio' || ex.category === 'endurance' ? 1 : setsBase,
          ...(ex.supportsReps ? { targetReps: profile.experienceLevel === 'beginner' ? 8 : 10 } : {}),
          ...(ex.supportsDuration && !ex.supportsReps
            ? {
                targetDurationSeconds:
                  ex.id === 'plank'
                    ? 45
                    : Math.max(600, Math.round((profile.targetSessionMinutes * 60) / 2)),
              }
            : {}),
          restSeconds: ex.category === 'strength_weighted' ? 90 : 60,
          progressionNote:
            'Add 1-2 controlled reps or slight load only once all sets feel clean at RPE 7-8.',
          substitutions: subs,
        };
      });

      return {
        id: `plan-day-${dayIndex}`,
        dayIndex,
        dayLabel,
        dateKey,
        sessionType: 'training',
        title: cycle.title,
        focusMuscles: cycle.muscles.slice(0, 3),
        estimatedMinutes: profile.targetSessionMinutes || 30,
        status: 'planned',
        rationale: `Aligned with ${profile.experienceLevel} capacity, ${profile.trainingGoals
          .map(g => FITNESS_GOAL_LABELS[g])
          .join(' & ')}, and your configured equipment.`,
        exercises,
      };
    });

    const nowIso = new Date().toISOString();
    return {
      id: `fplan-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      userId,
      weekStartKey,
      title: `${freq}-Day Adaptive ${FITNESS_GOAL_LABELS[profile.trainingGoals[0] || 'general_fitness']} Plan`,
      rationale: `Built deterministically from your ${profile.experienceLevel} level, ${profile.targetWeeklyFrequency}x/week cadence, ~${profile.targetSessionMinutes} min sessions, and recent 14-day muscle history.`,
      safetyDisclaimer: SAFETY_DISCLAIMER,
      generatedBy: 'rule_based_fallback',
      aiNotice: aiError || 'Generated with deterministic sports-science rules while AI service is unavailable.',
      sessions,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  };

  const buildRuleBasedRecommendation = (
    ctx: Awaited<ReturnType<typeof getCompactContextForUser>>,
    focusHint?: string,
    aiError?: string | null
  ): MentorWorkoutRecommendationPayload => {
    const profile = {
      ...ctx.profile,
      userId: 'ctx',
      updatedAt: new Date().toISOString(),
    };
    const lastIds = new Set(ctx.recentWorkouts.slice(0, 2).map(w => w.exerciseId));
    const goal = profile.trainingGoals[0] || 'general_fitness';
    const preferredMuscles: FitnessMuscleGroup[] =
      focusHint?.toLowerCase().includes('leg') || focusHint?.toLowerCase().includes('lower')
        ? ['quads', 'hamstrings', 'glutes']
        : focusHint?.toLowerCase().includes('cardio')
        ? ['cardiorespiratory', 'core']
        : ['chest', 'back', 'core'];

    const chosen = pickCompatibleExercises(profile, {
      excludeIds: lastIds,
      preferredMuscles,
      limit: 3,
    });
    const sets = profile.experienceLevel === 'experienced' ? 4 : profile.experienceLevel === 'intermediate' ? 3 : 2;
    const recList = chosen.map(ex => ({
      exerciseId: ex.id,
      exerciseName: ex.name,
      sets: ex.category === 'cardio' || ex.category === 'endurance' ? 1 : sets,
      repsOrDuration: ex.supportsReps
        ? `${profile.experienceLevel === 'beginner' ? '8-10' : '10-12'} reps`
        : formatDurationSeconds(ex.id === 'plank' ? 40 : 1200),
      suggestedLoadNote: ex.supportsWeight
        ? `Moderate controlled load (${profile.preferredWeightUnit}), leaving 2 reps in reserve`
        : 'Smooth controlled tempo with full range of motion',
      restSeconds: ex.category === 'strength_weighted' ? 90 : 60,
      whyChosen: `Fits your available equipment (${ex.equipmentRequired.map(e => FITNESS_EQUIPMENT_LABELS[e] || e).join(', ')}) and avoids repeating your most recent session (${ctx.recentWorkouts[0]?.exerciseName || 'baseline'}).`,
    }));

    return {
      title: focusHint ? `Adaptive Session: ${focusHint}` : `Tailored ${FITNESS_GOAL_LABELS[goal]} Session`,
      focusLabel: preferredMuscles.map(m => FITNESS_MUSCLE_LABELS[m]).join(' · '),
      estimatedMinutes: profile.targetSessionMinutes,
      rationale:
        ctx.totalWorkouts === 0
          ? `Designed as a safe, confidence-building baseline session matched to your ${profile.experienceLevel} profile and equipment.`
          : `Adapts to your ${ctx.weeklySummary.workoutCount}/${profile.targetWeeklyFrequency} sessions this week while varying stimulus from ${ctx.recentWorkouts[0]?.exerciseName || 'prior training'}.`,
      adaptationNote:
        lastIds.size > 0
          ? `Deliberately rotated away from repeating ${ctx.recentWorkouts[0]?.exerciseName} back-to-back and avoided sharp load spikes.`
          : 'Starter volume calibrated safely for clean technique acquisition.',
      safetyNote: profile.injuriesOrLimitations
        ? `${SAFETY_DISCLAIMER} Profile note respected: ${profile.injuriesOrLimitations}.`
        : SAFETY_DISCLAIMER,
      exercises: recList,
      warmup: ['3 min brisk marching or easy mobility', '10 controlled arm circles & hip hinges'],
      cooldown: ['3 min relaxed breathing', 'Gentle chest, hip flexor, and hamstring stretches'],
      aiMeta: {
        generatedBy: 'rule_based_fallback',
        cached: false,
        aiAvailable: false,
        aiError: aiError || 'Gemini AI unavailable; deterministic rule-based coaching provided.',
        generatedAt: new Date().toISOString(),
      },
    };
  };

  const buildRuleBasedProgressAnalysis = (
    ctx: Awaited<ReturnType<typeof getCompactContextForUser>>,
    aiError?: string | null
  ): MentorProgressAnalysisPayload => {
    const w = ctx.weeklySummary;
    const pw = ctx.previousWeeklySummary;
    const empty = ctx.totalWorkouts === 0;
    const freqDelta = w.workoutCount - pw.workoutCount;

    return {
      headline: empty
        ? 'Baseline Awaiting Your First Logged Session'
        : `Weekly Summary: ${w.workoutCount} Session${w.workoutCount === 1 ? '' : 's'} Logged`,
      summary: empty
        ? 'You have 0 logged workouts so far. Complete one short session matched to your profile so real trend comparisons can begin.'
        : `Across ${w.startDateKey} to ${w.endDateKey}, you logged ${w.workoutCount} workout${w.workoutCount === 1 ? '' : 's'} (${w.totalDurationMinutes} active min) vs ${pw.workoutCount} in the prior 7 days (${pw.startDateKey} to ${pw.endDateKey}).`,
      comparisonWindow: `${w.startDateKey}..${w.endDateKey} vs ${pw.startDateKey}..${pw.endDateKey}`,
      strengths: empty
        ? ['Profile configured honestly without fabricated baseline metrics.']
        : [
            `Completed ${w.workoutCount}/${ctx.profile.targetWeeklyFrequency} weekly session target.`,
            ...(ctx.currentStreakDays >= 2
              ? [`Active ${ctx.currentStreakDays}-day training rhythm (best ${ctx.longestStreakDays} days).`]
              : [`Recorded ${ctx.personalRecords.length} active personal best milestone${ctx.personalRecords.length === 1 ? '' : 's'}.`]),
          ],
      gapsAndAttention: empty
        ? ['Log at least 2 sessions across different days to establish weekly progression deltas.']
        : [
            ...(freqDelta < 0
              ? [`Session count dipped by ${Math.abs(freqDelta)} compared to prior 7 days.`]
              : []),
            ...ctx.insights
              .filter(i => i.kind === 'muscle_balance')
              .map(i => i.message),
          ],
      volumeAndLoadAssessment: empty
        ? 'No weighted volume or endurance load logged yet.'
        : w.weightedSessionCount > 0
        ? `Weighted work totaled ${formatWeightForUnit(w.totalWeightedVolumeKg, ctx.profile.preferredWeightUnit)} across ${w.weightedSessionCount} weighted session${w.weightedSessionCount === 1 ? '' : 's'}. Keep weekly load jumps <= 10-15%.`
        : `Logged ${w.bodyweightSessionCount} bodyweight and ${w.cardioEnduranceSessionCount} cardio/endurance sessions (${w.totalDurationMinutes} min total, no fabricated weight volume).`,
      nextStepRecommendations: empty
        ? [`Start with a ${Math.min(20, ctx.profile.targetSessionMinutes)}-minute starter session from Training Planner.`]
        : [
            `Aim for ${ctx.profile.targetWeeklyFrequency} balanced sessions over the next 7 days.`,
            'Focus on controlled form and adding 1-2 reps before increasing resistance.',
          ],
      recoveryCheck:
        ctx.profile.recoveryPreference === 'gentle'
          ? 'Keep 48h between intense muscle-group sessions and prioritize 7-9h sleep.'
          : 'Balance higher-output training days with low-impact walking or mobility recovery.',
      aiMeta: {
        generatedBy: 'rule_based_fallback',
        cached: false,
        aiAvailable: false,
        aiError: aiError || 'Gemini AI unavailable; analysis generated from verified telemetry.',
        generatedAt: new Date().toISOString(),
      },
    };
  };

  const buildRuleBasedDailyGuidance = (
    ctx: Awaited<ReturnType<typeof getCompactContextForUser>>,
    timezone: string,
    aiError?: string | null
  ): MentorDailyGuidancePayload => {
    const todayKey = getDateKeyInTimezone(new Date(), timezone);
    const workedOutToday = ctx.recentWorkouts.some(
      w => getDateKeyInTimezone(w.performedAt, timezone) === todayKey
    );
    const weeklyRemaining = Math.max(
      0,
      ctx.profile.targetWeeklyFrequency - ctx.weeklySummary.workoutCount
    );

    return {
      dateKey: todayKey,
      readinessLabel: workedOutToday
        ? 'Session Complete · Focus on Recovery'
        : weeklyRemaining === 0
        ? 'Weekly Goal Met · Optional Active Mobility'
        : `Ready for Training (${ctx.weeklySummary.workoutCount}/${ctx.profile.targetWeeklyFrequency} this week)`,
      guidanceTitle: workedOutToday
        ? 'Consolidate Today’s Training Gains'
        : `Today’s ${ctx.profile.targetSessionMinutes}-Min Momentum Step`,
      message: workedOutToday
        ? `You already logged training on ${todayKey}. Prioritize hydration, protein-rich nourishment, and gentle stretching so muscles adapt cleanly.`
        : ctx.totalWorkouts === 0
        ? `Begin cleanly with a short ${Math.min(20, ctx.profile.targetSessionMinutes)}-minute movement block tailored to your ${ctx.profile.experienceLevel} level.`
        : `You have ${weeklyRemaining} session${weeklyRemaining === 1 ? '' : 's'} left to hit your ${ctx.profile.targetWeeklyFrequency}x weekly cadence.`,
      recommendedAction: workedOutToday
        ? 'Take a 10-minute relaxed walk or mobility flow.'
        : `Complete a ${ctx.profile.targetSessionMinutes}-minute session targeting complementary muscles.`,
      recoveryTip:
        ctx.profile.injuriesOrLimitations
          ? `Respect limitation note ("${ctx.profile.injuriesOrLimitations}") and stop immediately at any discomfort.`
          : 'Keep warm-up sets light for 3-5 minutes before working sets.',
      alternativeOption: 'Low energy today? Swap for 15 minutes of Brisk Walking or Yoga & Mobility Flow.',
      safetyNote: SAFETY_DISCLAIMER,
      aiMeta: {
        generatedBy: 'rule_based_fallback',
        cached: false,
        aiAvailable: false,
        aiError: aiError || 'Gemini AI unavailable; deterministic daily guidance provided.',
        generatedAt: new Date().toISOString(),
      },
    };
  };

  // --- SHARED ZERO-BUDGET AI EXECUTION HELPER ---

  const checkAiRateLimit = async (userId: string): Promise<boolean> => {
    return withLock(() => {
      const ledger = readLedger();
      const store = ensureUserStore(ledger, userId);
      const now = Date.now();
      store.aiRequestTimestamps = store.aiRequestTimestamps.filter(
        ts => now - ts < AI_RATE_WINDOW_MS
      );
      if (store.aiRequestTimestamps.length >= AI_RATE_MAX_REQUESTS) {
        writeLedger(ledger);
        return false;
      }
      store.aiRequestTimestamps.push(now);
      writeLedger(ledger);
      return true;
    });
  };

  const executeCachedAiOperation = async <T extends { aiMeta?: FitnessAiStatusMeta }>(params: {
    userId: string;
    op: string;
    contextObj: any;
    runAi: () => Promise<Omit<T, 'aiMeta'>>;
    runFallback: (aiError: string) => T;
    skipCache?: boolean;
  }): Promise<T> => {
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(params.contextObj))
      .digest('hex')
      .slice(0, 16);
    const cacheKey = `${params.userId}:${params.op}:${hash}`;

    if (!params.skipCache) {
      const cached = aiResponseCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        const cloned = JSON.parse(JSON.stringify(cached.payload)) as T;
        if (cloned.aiMeta) cloned.aiMeta.cached = true;
        return cloned;
      }
    }

    const inFlight = aiInFlight.get(cacheKey);
    if (inFlight) {
      return (await inFlight) as T;
    }

    const workPromise = (async (): Promise<T> => {
      if (!opts?.getGeminiClient || !opts?.parseGeminiJson || !opts?.geminiModel) {
        return params.runFallback('AI client is not configured on this server.');
      }

      const allowed = await checkAiRateLimit(params.userId);
      if (!allowed) {
        return params.runFallback('Per-user AI rate limit reached temporarily; using rule-based guidance.');
      }

      try {
        const aiPayload = await withAiTimeout(params.runAi(), `Fitness AI (${params.op})`);
        const fullResult = {
          ...aiPayload,
          aiMeta: {
            generatedBy: 'gemini_ai',
            cached: false,
            aiAvailable: true,
            aiError: null,
            generatedAt: new Date().toISOString(),
          },
        } as T;

        if (aiResponseCache.size > 250) {
          const firstKey = aiResponseCache.keys().next().value;
          if (firstKey) aiResponseCache.delete(firstKey);
        }
        aiResponseCache.set(cacheKey, {
          expiresAt: Date.now() + AI_CACHE_TTL_MS,
          payload: JSON.parse(JSON.stringify(fullResult)),
        });
        return fullResult;
      } catch (err: any) {
        const extracted =
          typeof opts?.extractErrorStatus === 'function'
            ? opts.extractErrorStatus(err)
            : { status: 503, message: String(err?.message || 'AI request unavailable.') };
        return params.runFallback(extracted.message);
      }
    })();

    aiInFlight.set(cacheKey, workPromise);
    try {
      return await workPromise;
    } finally {
      aiInFlight.delete(cacheKey);
    }
  };

  // --- AI & FALLBACK TRAINING PLAN + MENTOR ENDPOINTS ---

  const generateWeeklyTrainingPlan = async (
    userId: string,
    optsPlan?: { timezone?: string; bearer?: string }
  ): Promise<FitnessTrainingPlan & { aiMeta: FitnessAiStatusMeta }> => {
    const tz = optsPlan?.timezone || 'UTC';
    const ctx = await getCompactContextForUser(userId, tz);
    const todayKey = getDateKeyInTimezone(new Date(), tz);
    const todayDow = new Date(`${todayKey}T12:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = todayDow === 0 ? -6 : 1 - todayDow;
    const weekStartKey = addDaysToDateKey(todayKey, mondayOffset);

    const allowedCatalogSummary = FITNESS_EXERCISE_CATALOG.filter(ex =>
      isExerciseAvailableForEquipment(ex, ctx.profile.availableEquipment)
    ).map(ex => ({
      id: ex.id,
      name: ex.name,
      category: ex.category,
      muscles: ex.primaryMuscles,
    }));

    const fullProfile: FitnessProfile = {
      userId,
      ...ctx.profile,
      updatedAt: new Date().toISOString(),
    };

    const result = await executeCachedAiOperation<
      FitnessTrainingPlan & { aiMeta: FitnessAiStatusMeta }
    >({
      userId,
      op: 'weekly_plan',
      skipCache: true, // generating a plan creates & persists a fresh plan revision
      contextObj: { ctx, weekStartKey },
      runAi: async () => {
        const ai = opts!.getGeminiClient!();
        const parseJson = opts!.parseGeminiJson!;
        const response = await ai.models.generateContent({
          model: opts!.geminiModel!,
          contents: {
            parts: [
              {
                text: JSON.stringify({
                  weekStartKey,
                  profile: ctx.profile,
                  weeklySummary: ctx.weeklySummary,
                  muscleDistribution: ctx.muscleDistribution,
                  recentWorkouts: ctx.recentWorkouts.slice(0, 4),
                  availableCatalog: allowedCatalogSummary,
                }),
              },
            ],
          },
          config: {
            systemInstruction: [
              'You are a world-class strength & conditioning coach creating an adaptive 7-day plan for LIFEQUEST.',
              'STRICT RULES:',
              `1. ONLY choose exercises from availableCatalog IDs (${allowedCatalogSummary.map(e => e.id).join(', ')}).`,
              '2. Match targetWeeklyFrequency training days and make remaining days "rest" or "active_recovery".',
              '3. Never schedule two consecutive heavy sessions for the exact same primary muscle group.',
              '4. Respect injuriesOrLimitations strictly.',
              '5. Keep progressive overload realistic (avoid >15% sudden jumps).',
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                rationale: { type: Type.STRING },
                sessions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      dayIndex: { type: Type.INTEGER },
                      sessionType: { type: Type.STRING },
                      title: { type: Type.STRING },
                      estimatedMinutes: { type: Type.INTEGER },
                      rationale: { type: Type.STRING },
                      exercises: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            exerciseId: { type: Type.STRING },
                            targetSets: { type: Type.INTEGER },
                            targetReps: { type: Type.INTEGER },
                            targetDurationSeconds: { type: Type.INTEGER },
                            restSeconds: { type: Type.INTEGER },
                            progressionNote: { type: Type.STRING },
                          },
                          required: ['exerciseId', 'targetSets', 'restSeconds', 'progressionNote'],
                        },
                      },
                    },
                    required: ['dayIndex', 'sessionType', 'title', 'estimatedMinutes', 'rationale', 'exercises'],
                  },
                },
              },
              required: ['title', 'rationale', 'sessions'],
            },
          },
        });

        const parsed = parseJson<any>(response.text);
        const rawSessions = Array.isArray(parsed?.sessions) ? parsed.sessions : [];
        if (rawSessions.length === 0) {
          throw new Error('Gemini returned empty training plan sessions.');
        }

        const nowIso = new Date().toISOString();
        const sessionsByDay = new Map<number, any>();
        for (const s of rawSessions) {
          const di = Math.max(0, Math.min(6, Math.round(Number(s.dayIndex ?? 0))));
          if (!sessionsByDay.has(di)) sessionsByDay.set(di, s);
        }

        const validatedSessions: FitnessPlannedSession[] = DAY_LABELS.map((dayLabel, dayIndex) => {
          const raw = sessionsByDay.get(dayIndex);
          const dateKey = addDaysToDateKey(weekStartKey, dayIndex);
          if (!raw) {
            return {
              id: `plan-day-${dayIndex}`,
              dayIndex,
              dayLabel,
              dateKey,
              sessionType: 'rest',
              title: 'Recovery & Rest Day',
              focusMuscles: [],
              estimatedMinutes: 0,
              status: 'planned',
              rationale: 'Recovery day supporting balanced weekly volume.',
              exercises: [],
            };
          }

          const sType: FitnessPlannedSession['sessionType'] =
            raw.sessionType === 'active_recovery'
              ? 'active_recovery'
              : raw.sessionType === 'rest'
              ? 'rest'
              : 'training';

          const rawEx = Array.isArray(raw.exercises) ? raw.exercises.slice(0, 6) : [];
          const cleanExercises: FitnessPlannedExercise[] = [];
          const focusMusclesSet = new Set<FitnessMuscleGroup>();

          rawEx.forEach((exItem: any, idx: number) => {
            let meta = resolveExerciseMeta(String(exItem.exerciseId || ''));
            if (!isExerciseAvailableForEquipment(meta, fullProfile.availableEquipment)) {
              const replacement = pickCompatibleExercises(fullProfile, {
                preferredMuscles: meta.primaryMuscles,
                limit: 1,
              })[0];
              if (replacement) meta = replacement;
            }
            for (const m of meta.primaryMuscles) focusMusclesSet.add(m);
            const subs = meta.substitutions
              .map(sid => getCatalogExerciseById(sid))
              .filter((sub): sub is NonNullable<typeof sub> =>
                Boolean(sub && isExerciseAvailableForEquipment(sub, fullProfile.availableEquipment))
              )
              .map(sub => ({ exerciseId: sub.id, exerciseName: sub.name }));

            cleanExercises.push({
              slotId: `slot-${dayIndex}-${idx + 1}`,
              exerciseId: meta.id,
              exerciseName: meta.name,
              category: meta.category,
              targetSets: Math.min(6, Math.max(1, Math.round(Number(exItem.targetSets || 3)))),
              ...(meta.supportsReps
                ? { targetReps: Math.min(60, Math.max(3, Math.round(Number(exItem.targetReps || 10)))) }
                : {}),
              ...(meta.supportsDuration && !meta.supportsReps
                ? {
                    targetDurationSeconds: Math.min(
                      7200,
                      Math.max(20, Math.round(Number(exItem.targetDurationSeconds || 900)))
                    ),
                  }
                : {}),
              restSeconds: Math.min(300, Math.max(15, Math.round(Number(exItem.restSeconds || 60)))),
              progressionNote: String(exItem.progressionNote || 'Focus on controlled form.').slice(0, 200),
              substitutions: subs,
            });
          });

          return {
            id: `plan-day-${dayIndex}`,
            dayIndex,
            dayLabel,
            dateKey,
            sessionType: sType,
            title: String(raw.title || `${dayLabel} Session`).slice(0, 90),
            focusMuscles: Array.from(focusMusclesSet).slice(0, 4),
            estimatedMinutes:
              sType === 'rest'
                ? 0
                : Math.min(180, Math.max(10, Math.round(Number(raw.estimatedMinutes || fullProfile.targetSessionMinutes)))),
            status: 'planned',
            rationale: String(raw.rationale || '').slice(0, 240),
            exercises: sType === 'rest' ? [] : cleanExercises,
          };
        });

        return {
          id: `fplan-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          userId,
          weekStartKey,
          title: String(parsed.title || 'Adaptive Weekly Plan').slice(0, 100),
          rationale: String(parsed.rationale || 'Personalized training schedule.').slice(0, 320),
          safetyDisclaimer: SAFETY_DISCLAIMER,
          generatedBy: 'gemini_ai',
          aiNotice: null,
          sessions: validatedSessions,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      },
      runFallback: aiError => {
        const fb = buildRuleBasedWorkoutPlan({
          userId,
          profile: fullProfile,
          recentWorkouts: ctx.recentWorkouts,
          weekStartKey,
          aiError,
        });
        return {
          ...fb,
          aiMeta: {
            generatedBy: 'rule_based_fallback',
            cached: false,
            aiAvailable: false,
            aiError,
            generatedAt: new Date().toISOString(),
          },
        };
      },
    });

    await withLock(() => {
      const ledger = readLedger();
      const store = ensureUserStore(ledger, userId);
      const { aiMeta: _meta, ...planRecord } = result;
      store.trainingPlans.unshift(planRecord);
      if (store.trainingPlans.length > 8) store.trainingPlans = store.trainingPlans.slice(0, 8);
      writeLedger(ledger);
    });

    if (optsPlan?.bearer) {
      await syncToSupabasePostgrest(optsPlan.bearer, 'fitness_training_plans', 'POST', {
        id: result.id,
        user_id: userId,
        week_start_key: result.weekStartKey,
        title: result.title,
        rationale: result.rationale,
        generated_by: result.generatedBy,
        sessions: result.sessions,
        created_at: result.createdAt,
        updated_at: result.updatedAt,
      });
    }

    return result;
  };

  const updatePlannedSession = async (
    userId: string,
    params: {
      planId: string;
      sessionId: string;
      action: 'accept' | 'complete' | 'skip' | 'reschedule' | 'replace_exercise';
      newDayIndex?: number;
      slotId?: string;
      newExerciseId?: string;
    },
    bearer = ''
  ) => {
    const outcome = await withLock(() => {
      const ledger = readLedger();
      let ownerUid: string | null = null;
      for (const [uid, uStore] of Object.entries(ledger.users)) {
        if (uStore.trainingPlans.some(p => p.id === params.planId)) {
          ownerUid = uid;
          break;
        }
      }
      if (!ownerUid) return { status: 404 as const, error: 'Training plan not found.' };
      if (ownerUid !== userId) {
        return { status: 403 as const, error: 'Forbidden: cannot modify another player plan.' };
      }

      const store = ensureUserStore(ledger, userId);
      const plan = store.trainingPlans.find(p => p.id === params.planId);
      if (!plan) return { status: 404 as const, error: 'Training plan not found.' };

      const session = plan.sessions.find(s => s.id === params.sessionId);
      if (!session) return { status: 404 as const, error: 'Planned session not found.' };

      if (params.action === 'accept') {
        session.status = 'accepted';
      } else if (params.action === 'complete') {
        session.status = 'completed';
      } else if (params.action === 'skip') {
        session.status = 'skipped';
      } else if (params.action === 'reschedule') {
        const targetDay = Math.max(0, Math.min(6, Math.round(Number(params.newDayIndex ?? -1))));
        const targetSession = plan.sessions.find(s => s.dayIndex === targetDay);
        if (!targetSession) return { status: 400 as const, error: 'Invalid target dayIndex (0..6).' };

        const curCopy = { ...session };
        const tgtCopy = { ...targetSession };
        // Swap session contents between days while preserving calendar dayIndex/dayLabel/dateKey
        Object.assign(session, {
          sessionType: tgtCopy.sessionType,
          title: tgtCopy.title,
          focusMuscles: tgtCopy.focusMuscles,
          estimatedMinutes: tgtCopy.estimatedMinutes,
          status: tgtCopy.status,
          rationale: tgtCopy.rationale,
          exercises: tgtCopy.exercises,
        });
        Object.assign(targetSession, {
          sessionType: curCopy.sessionType,
          title: curCopy.title,
          focusMuscles: curCopy.focusMuscles,
          estimatedMinutes: curCopy.estimatedMinutes,
          status: curCopy.status,
          rationale: curCopy.rationale,
          exercises: curCopy.exercises,
        });
      } else if (params.action === 'replace_exercise') {
        const slot = session.exercises.find(e => e.slotId === params.slotId);
        if (!slot) return { status: 404 as const, error: 'Exercise slot not found.' };
        const replacement = getCatalogExerciseById(String(params.newExerciseId || ''));
        if (!replacement) return { status: 400 as const, error: 'Unknown replacement exerciseId.' };
        if (!isExerciseAvailableForEquipment(replacement, store.profile.availableEquipment)) {
          return {
            status: 400 as const,
            error: `${replacement.name} requires equipment not in your fitness profile.`,
          };
        }

        const subs = replacement.substitutions
          .map(sid => getCatalogExerciseById(sid))
          .filter((sub): sub is NonNullable<typeof sub> =>
            Boolean(sub && isExerciseAvailableForEquipment(sub, store.profile.availableEquipment))
          )
          .map(sub => ({ exerciseId: sub.id, exerciseName: sub.name }));

        slot.exerciseId = replacement.id;
        slot.exerciseName = replacement.name;
        slot.category = replacement.category;
        slot.targetReps = replacement.supportsReps ? slot.targetReps || 10 : undefined;
        slot.targetDurationSeconds =
          replacement.supportsDuration && !replacement.supportsReps
            ? slot.targetDurationSeconds || 600
            : undefined;
        slot.substitutions = subs;
      } else {
        return { status: 400 as const, error: 'Unsupported plan action.' };
      }

      plan.updatedAt = new Date().toISOString();
      writeLedger(ledger);
      return { status: 200 as const, plan };
    });

    if ('error' in outcome) return outcome;

    if (bearer) {
      await syncToSupabasePostgrest(
        bearer,
        'fitness_training_plans',
        'PATCH',
        { sessions: outcome.plan.sessions, updated_at: outcome.plan.updatedAt },
        `?id=eq.${encodeURIComponent(outcome.plan.id)}&user_id=eq.${encodeURIComponent(userId)}`
      );
    }
    return outcome;
  };

  const generateMentorWorkoutRecommendation = async (
    userId: string,
    focusHint?: string,
    timezone = 'UTC'
  ): Promise<MentorWorkoutRecommendationPayload> => {
    const ctx = await getCompactContextForUser(userId, timezone);
    const cleanHint = typeof focusHint === 'string' ? focusHint.trim().slice(0, 80) : '';

    return executeCachedAiOperation<MentorWorkoutRecommendationPayload>({
      userId,
      op: 'mentor_workout_rec',
      contextObj: { ctx, cleanHint },
      runAi: async () => {
        const ai = opts!.getGeminiClient!();
        const parseJson = opts!.parseGeminiJson!;
        const availableCatalog = FITNESS_EXERCISE_CATALOG.filter(ex =>
          isExerciseAvailableForEquipment(ex, ctx.profile.availableEquipment)
        ).map(e => ({ id: e.id, name: e.name, category: e.category, muscles: e.primaryMuscles }));

        const response = await ai.models.generateContent({
          model: opts!.geminiModel!,
          contents: {
            parts: [{ text: JSON.stringify({ focusHint: cleanHint, playerFitnessContext: ctx, availableCatalog }) }],
          },
          config: {
            systemInstruction: [
              'You are Master Eldric, an expert sports scientist coaching a LIFEQUEST user.',
              'Recommend ONE tailored workout using ONLY exercises from availableCatalog.',
              'Explain clearly WHY this session fits their goals, recent muscles worked, and avoids repeating the exact last workout.',
              'Respect any injuriesOrLimitations. Never prescribe unsafe volume jumps or training through pain.',
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                focusLabel: { type: Type.STRING },
                estimatedMinutes: { type: Type.INTEGER },
                rationale: { type: Type.STRING },
                adaptationNote: { type: Type.STRING },
                safetyNote: { type: Type.STRING },
                exercises: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      exerciseId: { type: Type.STRING },
                      sets: { type: Type.INTEGER },
                      repsOrDuration: { type: Type.STRING },
                      suggestedLoadNote: { type: Type.STRING },
                      restSeconds: { type: Type.INTEGER },
                      whyChosen: { type: Type.STRING },
                    },
                    required: ['exerciseId', 'sets', 'repsOrDuration', 'suggestedLoadNote', 'restSeconds', 'whyChosen'],
                  },
                },
                warmup: { type: Type.ARRAY, items: { type: Type.STRING } },
                cooldown: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'title',
                'focusLabel',
                'estimatedMinutes',
                'rationale',
                'adaptationNote',
                'safetyNote',
                'exercises',
                'warmup',
                'cooldown',
              ],
            },
          },
        });

        const parsed = parseJson<any>(response.text);
        if (!parsed || !Array.isArray(parsed.exercises) || parsed.exercises.length === 0) {
          throw new Error('Gemini returned empty workout recommendation.');
        }

        const profileObj: FitnessProfile = {
          userId,
          ...ctx.profile,
          updatedAt: new Date().toISOString(),
        };

        const exercises = parsed.exercises.slice(0, 6).map((ex: any) => {
          let meta = resolveExerciseMeta(String(ex.exerciseId || ''));
          if (!isExerciseAvailableForEquipment(meta, profileObj.availableEquipment)) {
            meta = pickCompatibleExercises(profileObj, { preferredMuscles: meta.primaryMuscles, limit: 1 })[0] || meta;
          }
          return {
            exerciseId: meta.id,
            exerciseName: meta.name,
            sets: Math.min(6, Math.max(1, Math.round(Number(ex.sets || 3)))),
            repsOrDuration: String(ex.repsOrDuration || '8-10 reps').slice(0, 40),
            suggestedLoadNote: String(ex.suggestedLoadNote || 'Controlled moderate effort').slice(0, 120),
            restSeconds: Math.min(300, Math.max(20, Math.round(Number(ex.restSeconds || 60)))),
            whyChosen: String(ex.whyChosen || 'Aligned with profile & muscle recovery.').slice(0, 180),
          };
        });

        return {
          title: String(parsed.title || 'Personalized Training Session').slice(0, 100),
          focusLabel: String(parsed.focusLabel || 'Balanced Fitness').slice(0, 80),
          estimatedMinutes: Math.min(180, Math.max(10, Math.round(Number(parsed.estimatedMinutes || ctx.profile.targetSessionMinutes)))),
          rationale: String(parsed.rationale || '').slice(0, 360),
          adaptationNote: String(parsed.adaptationNote || '').slice(0, 260),
          safetyNote: String(parsed.safetyNote || SAFETY_DISCLAIMER).slice(0, 260),
          exercises,
          warmup: Array.isArray(parsed.warmup) ? parsed.warmup.map(String).slice(0, 4) : [],
          cooldown: Array.isArray(parsed.cooldown) ? parsed.cooldown.map(String).slice(0, 4) : [],
        };
      },
      runFallback: aiError => buildRuleBasedRecommendation(ctx, cleanHint, aiError),
    });
  };

  const generateMentorProgressAnalysis = async (
    userId: string,
    timezone = 'UTC'
  ): Promise<MentorProgressAnalysisPayload> => {
    const ctx = await getCompactContextForUser(userId, timezone);
    return executeCachedAiOperation<MentorProgressAnalysisPayload>({
      userId,
      op: 'mentor_progress_analysis',
      contextObj: { ctx },
      runAi: async () => {
        const ai = opts!.getGeminiClient!();
        const parseJson = opts!.parseGeminiJson!;
        const response = await ai.models.generateContent({
          model: opts!.geminiModel!,
          contents: { parts: [{ text: JSON.stringify({ playerFitnessContext: ctx }) }] },
          config: {
            systemInstruction: [
              'You are Master Eldric performing a Deep Fitness Progress Analysis for LIFEQUEST.',
              'Ground EVERY metric, date, and insight strictly in playerFitnessContext.',
              'If totalWorkouts === 0, acknowledge honestly with zero fabricated progress or PRs.',
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                summary: { type: Type.STRING },
                comparisonWindow: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                gapsAndAttention: { type: Type.ARRAY, items: { type: Type.STRING } },
                volumeAndLoadAssessment: { type: Type.STRING },
                nextStepRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
                recoveryCheck: { type: Type.STRING },
              },
              required: [
                'headline',
                'summary',
                'comparisonWindow',
                'strengths',
                'gapsAndAttention',
                'volumeAndLoadAssessment',
                'nextStepRecommendations',
                'recoveryCheck',
              ],
            },
          },
        });
        const parsed = parseJson<any>(response.text);
        if (!parsed || typeof parsed.summary !== 'string' || !parsed.summary.trim()) {
          throw new Error('Gemini returned empty progress analysis.');
        }
        return {
          headline: String(parsed.headline || 'Fitness Progress Review').slice(0, 100),
          summary: String(parsed.summary).slice(0, 600),
          comparisonWindow: String(
            parsed.comparisonWindow ||
              `${ctx.weeklySummary.startDateKey}..${ctx.weeklySummary.endDateKey}`
          ).slice(0, 120),
          strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String).slice(0, 4) : [],
          gapsAndAttention: Array.isArray(parsed.gapsAndAttention)
            ? parsed.gapsAndAttention.map(String).slice(0, 4)
            : [],
          volumeAndLoadAssessment: String(parsed.volumeAndLoadAssessment || '').slice(0, 360),
          nextStepRecommendations: Array.isArray(parsed.nextStepRecommendations)
            ? parsed.nextStepRecommendations.map(String).slice(0, 4)
            : [],
          recoveryCheck: String(parsed.recoveryCheck || '').slice(0, 260),
        };
      },
      runFallback: aiError => buildRuleBasedProgressAnalysis(ctx, aiError),
    });
  };

  const generateMentorDailyGuidance = async (
    userId: string,
    timezone = 'UTC'
  ): Promise<MentorDailyGuidancePayload> => {
    const ctx = await getCompactContextForUser(userId, timezone);
    const todayKey = getDateKeyInTimezone(new Date(), timezone);
    return executeCachedAiOperation<MentorDailyGuidancePayload>({
      userId,
      op: 'mentor_daily_guidance',
      contextObj: { ctx, todayKey },
      runAi: async () => {
        const ai = opts!.getGeminiClient!();
        const parseJson = opts!.parseGeminiJson!;
        const response = await ai.models.generateContent({
          model: opts!.geminiModel!,
          contents: { parts: [{ text: JSON.stringify({ todayKey, playerFitnessContext: ctx }) }] },
          config: {
            systemInstruction: [
              'You are Master Eldric giving concise, actionable Daily Fitness Guidance for LIFEQUEST.',
              'Base guidance strictly on todayKey, recentWorkouts, weeklySummary, profile goals, and injuriesOrLimitations.',
              'Always provide one realistic main action, one recovery tip, and one lower-energy alternative.',
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                readinessLabel: { type: Type.STRING },
                guidanceTitle: { type: Type.STRING },
                message: { type: Type.STRING },
                recommendedAction: { type: Type.STRING },
                recoveryTip: { type: Type.STRING },
                alternativeOption: { type: Type.STRING },
                safetyNote: { type: Type.STRING },
              },
              required: [
                'readinessLabel',
                'guidanceTitle',
                'message',
                'recommendedAction',
                'recoveryTip',
                'alternativeOption',
                'safetyNote',
              ],
            },
          },
        });
        const parsed = parseJson<any>(response.text);
        if (!parsed || typeof parsed.message !== 'string' || !parsed.message.trim()) {
          throw new Error('Gemini returned empty daily guidance.');
        }
        return {
          dateKey: todayKey,
          readinessLabel: String(parsed.readinessLabel || 'Ready').slice(0, 80),
          guidanceTitle: String(parsed.guidanceTitle || 'Daily Guidance').slice(0, 100),
          message: String(parsed.message).slice(0, 420),
          recommendedAction: String(parsed.recommendedAction || '').slice(0, 220),
          recoveryTip: String(parsed.recoveryTip || '').slice(0, 220),
          alternativeOption: String(parsed.alternativeOption || '').slice(0, 220),
          safetyNote: String(parsed.safetyNote || SAFETY_DISCLAIMER).slice(0, 260),
        };
      },
      runFallback: aiError => buildRuleBasedDailyGuidance(ctx, timezone, aiError),
    });
  };

  // --- EXPRESS ROUTES ---

  const registerRoutes = (app: Express) => {
    app.get('/api/fitness/state', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req, {
        expectedOwnerId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
      });
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const tfRaw = typeof req.query.timeframe === 'string' ? req.query.timeframe.trim() : '30d';
      const timeframe: FitnessTimeframeFilter = VALID_TIMEFRAMES.has(tfRaw as FitnessTimeframeFilter)
        ? (tfRaw as FitnessTimeframeFilter)
        : '30d';
      const timezone =
        typeof req.query.timezone === 'string' && req.query.timezone.trim()
          ? req.query.timezone.trim()
          : 'UTC';

      const state = await getFullStateForUser(auth.userId, { timeframe, timezone });
      res.json({ success: true, ...state });
    });

    app.put('/api/fitness/profile', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const state = await upsertProfileForUser(auth.userId, body, extractBearer(req));
      res.json({ success: true, ...state });
    });

    app.post('/api/fitness/workouts', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const outcome = await logWorkoutForUser(auth.userId, body, extractBearer(req));
      if ('error' in outcome) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.status(outcome.status).json({
        success: true,
        workout: outcome.workout,
        deduplicated: outcome.deduplicated,
        newlyBrokenPrs: outcome.newlyBrokenPrs,
        ...('attributeAward' in outcome && outcome.attributeAward
          ? { attributeAward: outcome.attributeAward }
          : {}),
        ...outcome.state,
      });
    });

    app.patch('/api/fitness/workouts/:id', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const workoutId = String(req.params.id || '').trim();
      if (!workoutId) {
        res.status(400).json({ success: false, error: 'Missing workout id.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const outcome = await editWorkoutForUser(auth.userId, workoutId, body, extractBearer(req));
      if ('error' in outcome) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({
        success: true,
        workout: outcome.workout,
        auditEntry: outcome.auditEntry,
        ...outcome.state,
      });
    });

    app.delete('/api/fitness/workouts/:id', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const workoutId = String(req.params.id || '').trim();
      if (!workoutId) {
        res.status(400).json({ success: false, error: 'Missing workout id.' });
        return;
      }

      const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Removed by player';
      const outcome = await deleteWorkoutForUser(auth.userId, workoutId, reason, extractBearer(req));
      if ('error' in outcome) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({
        success: true,
        auditEntry: outcome.auditEntry,
        ...outcome.state,
      });
    });

    app.get('/api/fitness/workouts/:id/audit', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const workoutId = String(req.params.id || '').trim();
      const outcome = await getWorkoutAuditLogsForUser(auth.userId, workoutId);
      if ('error' in outcome) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, logs: outcome.logs });
    });

    app.post('/api/fitness/vision-sync', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const sessions = Array.isArray(body.sessions) ? body.sessions : [];
      const timezone = typeof body.timezone === 'string' && body.timezone.trim() ? body.timezone.trim() : 'UTC';
      const state = await syncVerifiedVisionWorkoutsForUser(auth.userId, sessions, timezone);
      res.json({ success: true, ...state });
    });

    app.post('/api/fitness/plan/generate', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const timezone =
        typeof req.body?.timezone === 'string' && req.body.timezone.trim()
          ? req.body.timezone.trim()
          : 'UTC';
      const plan = await generateWeeklyTrainingPlan(auth.userId, {
        timezone,
        bearer: extractBearer(req),
      });
      res.json({ success: true, plan, aiMeta: plan.aiMeta });
    });

    app.patch('/api/fitness/plan/session', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      if (!body.planId || !body.sessionId || !body.action) {
        res.status(400).json({ success: false, error: 'Missing planId, sessionId, or action.' });
        return;
      }
      const outcome = await updatePlannedSession(auth.userId, body, extractBearer(req));
      if ('error' in outcome) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, plan: outcome.plan });
    });
  };

  return {
    registerRoutes,
    getFullStateForUser,
    upsertProfileForUser,
    logWorkoutForUser,
    editWorkoutForUser,
    deleteWorkoutForUser,
    getWorkoutAuditLogsForUser,
    syncVerifiedVisionWorkoutsForUser,
    getCompactContextForUser,
    generateWeeklyTrainingPlan,
    updatePlannedSession,
    generateMentorWorkoutRecommendation,
    generateMentorProgressAnalysis,
    generateMentorDailyGuidance,
  };
}

export type FitnessIntelligenceServiceInstance = ReturnType<typeof createFitnessIntelligenceService>;
