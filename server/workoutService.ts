import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import {
  createAetherVisionProofRegistry,
  verifyAetherVisionProof,
  type AetherVisionProofPayload,
} from './aetherVisionProof.ts';
import {
  computeWorkoutRewardMetrics,
  incrementExerciseCounterMap,
  normalizeExerciseType,
} from '../src/utils/exerciseCounters.ts';
import type { ExerciseCounterEntry, ExerciseType } from '../src/types/game.ts';

function getDateKeyInTimezone(date: Date, timezone?: string): string {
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
    // fallback to UTC date
  }
  return date.toISOString().slice(0, 10);
}

export const WORKOUT_DAILY_REWARD_CAP = 12;

export interface StoredWorkoutSession {
  id: string;
  userId: string;
  exerciseType: ExerciseType;
  exerciseName: string;
  durationMinutes: number;
  repetitions: number;
  distanceKm?: number;
  verifiedWithAetherVision: boolean;
  notes?: string;
  created_at: string;
  xp_awarded: number;
  gold_awarded: number;
  aether_points_awarded: number;
  idempotencyKey?: string;
}

interface UserWorkoutLedger {
  sessions: StoredWorkoutSession[];
  exerciseCounters: Record<string, ExerciseCounterEntry>;
  idempotencyRecords: Record<string, StoredWorkoutSession>;
  dailyRewardCounts: Record<string, number>;
}

interface WorkoutLedgerFile {
  users: Record<string, UserWorkoutLedger>;
}

export interface WorkoutServiceDeps {
  creditGold?: (
    userId: string,
    amount: number,
    sourceLabel: string,
    idempotencyKey?: string
  ) => Promise<any>;
  verifyVisionProof?: (params: {
    proof: unknown;
    userId: string;
    exerciseType: string;
    repetitions: number;
    durationMinutes: number;
  }) => { ok: boolean; error?: string; payload?: AetherVisionProofPayload };
  consumeVisionProofJti?: (jti: string, expiresAt?: number) => boolean;
  /** Runs only after a fresh, single-use Aether Vision proof has been verified and persisted. */
  onVerifiedWorkout?: (params: { userId: string; session: StoredWorkoutSession }) => Promise<void> | void;
}

export function createWorkoutService(rootDir: string, deps: WorkoutServiceDeps = {}) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_workouts.json');
  const defaultProofRegistry = createAetherVisionProofRegistry(rootDir);
  let queue: Promise<void> = Promise.resolve();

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

  const readLedger = (): WorkoutLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.users) {
          return { users: parsed.users };
        }
      }
    } catch {
      // ignore corrupted read
    }
    return { users: {} };
  };

  const writeLedger = (data: WorkoutLedgerFile) => {
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(data, null, 2), 'utf8');
  };

  const ensureUser = (ledger: WorkoutLedgerFile, userId: string): UserWorkoutLedger => {
    if (!ledger.users[userId]) {
      ledger.users[userId] = {
        sessions: [],
        exerciseCounters: {},
        idempotencyRecords: {},
        dailyRewardCounts: {},
      };
    }
    const u = ledger.users[userId];
    if (!Array.isArray(u.sessions)) u.sessions = [];
    if (!u.exerciseCounters || typeof u.exerciseCounters !== 'object') u.exerciseCounters = {};
    if (!u.idempotencyRecords || typeof u.idempotencyRecords !== 'object') u.idempotencyRecords = {};
    if (!u.dailyRewardCounts || typeof u.dailyRewardCounts !== 'object') u.dailyRewardCounts = {};
    return u;
  };

  const computeVerifiedStrengthMetrics = (sessions: StoredWorkoutSession[]) => {
    const verifiedSessions = sessions.filter(s => s.verifiedWithAetherVision);
    const totalWorkoutsCompleted = verifiedSessions.length;
    const totalVerifiedReps = verifiedSessions.reduce(
      (sum, s) => sum + Math.max(0, Number(s.repetitions || 0)),
      0
    );

    // Group by calendar day so Strength cannot be farmed in a single day
    const perDay = new Map<string, { sessions: number; reps: number }>();
    for (const s of verifiedSessions) {
      const dayKey = String(s.created_at || '').slice(0, 10) || 'legacy';
      const entry = perDay.get(dayKey) || { sessions: 0, reps: 0 };
      entry.sessions += 1;
      entry.reps += Math.max(0, Number(s.repetitions || 0));
      perDay.set(dayKey, entry);
    }

    let effectiveDailySessions = 0;
    let effectiveDailyReps = 0;
    for (const entry of perDay.values()) {
      effectiveDailySessions += Math.min(3, entry.sessions);
      effectiveDailyReps += Math.min(75, entry.reps);
    }

    const verifiedStrength =
      Math.floor(effectiveDailySessions / 2) +
      Math.floor(effectiveDailyReps / 40);

    return {
      totalWorkoutsCompleted,
      totalVerifiedReps,
      verifiedStrength,
    };
  };

  const getWorkoutStateForUser = async (userId: string, timezone?: string) => {
    const todayKey = getDateKeyInTimezone(new Date(), timezone);
    return withLock(() => {
      const ledger = readLedger();
      const u = ensureUser(ledger, userId);
      const todayRewardedCount = Number(u.dailyRewardCounts[todayKey] || 0);
      const metrics = computeVerifiedStrengthMetrics(u.sessions);
      return {
        sessions: u.sessions.slice(0, 120),
        exerciseCounters: u.exerciseCounters,
        todayRewardedCount,
        maxRewardedPerDay: WORKOUT_DAILY_REWARD_CAP,
        verifiedStrength: metrics.verifiedStrength,
      };
    });
  };

  const logWorkoutForUser = async (params: {
    userId: string;
    exerciseType?: string;
    exerciseName?: string;
    durationMinutes?: number;
    repetitions?: number;
    distanceKm?: number;
    verifiedWithAetherVision?: boolean;
    notes?: string;
    idempotencyKey?: string;
    timezone?: string;
    visionProof?: string;
  }) => {
    const cleanUserId = String(params.userId || '').trim();
    const exerciseType = normalizeExerciseType(params.exerciseType, params.exerciseName);
    const exerciseName = String(params.exerciseName || 'Bodyweight Training').trim().slice(0, 80) || 'Bodyweight Training';
    const durationMinutes = Math.min(180, Math.max(1, Math.round(Number(params.durationMinutes || 15))));
    // Plausibility ratio cap: reject implausible rep counts relative to session duration
    const rawReps = Math.min(500, Math.max(0, Math.round(Number(params.repetitions || 0))));
    const plausibleMaxReps = Math.max(15, durationMinutes * 45);
    const repetitions = Math.min(rawReps, plausibleMaxReps);
    const distanceKm =
      typeof params.distanceKm === 'number' && Number.isFinite(params.distanceKm) && params.distanceKm > 0
        ? Math.min(200, Number(params.distanceKm.toFixed(2)))
        : undefined;
    const verifiedWithAetherVision = params.verifiedWithAetherVision === true;
    if (!verifiedWithAetherVision) {
      return {
        success: false,
        status: 400,
        error:
          'Manual exercise logging has been removed. Complete an AI-verified Aither Vision workout session to earn XP, Gold, and progression.',
      };
    }
    const verifier = deps.verifyVisionProof ?? verifyAetherVisionProof;
    const proofCheck = verifier({
      proof: params.visionProof,
      userId: cleanUserId,
      exerciseType,
      repetitions,
      durationMinutes,
    });
    if (!proofCheck.ok) {
      return {
        success: false,
        status: 400,
        error:
          proofCheck.error ||
          'A verified Aither Vision video or Live Camera motion proof is required to earn workout XP.',
      };
    }

    const consumeJti = deps.consumeVisionProofJti ?? defaultProofRegistry.consumeJti;
    const rawIdemKey = String(params.idempotencyKey || '').trim().slice(0, 120);
    const todayKey = getDateKeyInTimezone(new Date(), params.timezone);

    const outcome = await withLock(async () => {
      const ledger = readLedger();
      const u = ensureUser(ledger, cleanUserId);

      // Strict idempotency check prevents duplicate XP, Gold, or exercise counter inflation
      if (rawIdemKey && u.idempotencyRecords[rawIdemKey]) {
        const existingSession = u.idempotencyRecords[rawIdemKey];
        const todayRewardedCount = Number(u.dailyRewardCounts[todayKey] || 0);
        const metrics = computeVerifiedStrengthMetrics(u.sessions);
        return {
          rejected: false as const,
          deduplicated: true,
          dailyCapReached: existingSession.xp_awarded === 0 && todayRewardedCount >= WORKOUT_DAILY_REWARD_CAP,
          session: existingSession,
          exerciseCounters: u.exerciseCounters,
          todayRewardedCount,
          verifiedStrength: metrics.verifiedStrength,
        };
      }

      // Persistent single-use jti check prevents reusing one Vision proof across multiple requests
      const proofJti = proofCheck.payload?.jti;
      if (proofJti && !consumeJti(proofJti, proofCheck.payload?.expiresAt)) {
        return {
          rejected: true as const,
          status: 409,
          error:
            'This Aither Vision verification proof has already been redeemed. Complete a fresh session to earn rewards.',
        };
      }

      // Guard rapid accidental duplicate submission of identical metrics within 20 seconds
      const nowMs = Date.now();
      const rapidDuplicate = u.sessions.find(s => {
        const ts = Date.parse(s.created_at || '');
        return (
          Number.isFinite(ts) &&
          nowMs - ts >= 0 &&
          nowMs - ts < 20_000 &&
          s.exerciseType === exerciseType &&
          s.repetitions === repetitions &&
          s.durationMinutes === durationMinutes
        );
      });
      if (rapidDuplicate) {
        const todayRewardedCount = Number(u.dailyRewardCounts[todayKey] || 0);
        const metrics = computeVerifiedStrengthMetrics(u.sessions);
        return {
          rejected: false as const,
          deduplicated: true,
          dailyCapReached: rapidDuplicate.xp_awarded === 0 && todayRewardedCount >= WORKOUT_DAILY_REWARD_CAP,
          session: rapidDuplicate,
          exerciseCounters: u.exerciseCounters,
          todayRewardedCount,
          verifiedStrength: metrics.verifiedStrength,
        };
      }

      const priorCountToday = Number(u.dailyRewardCounts[todayKey] || 0);
      const dailyCapReached = priorCountToday >= WORKOUT_DAILY_REWARD_CAP;

      const rewards = dailyCapReached
        ? { xpAwarded: 0, goldAwarded: 0, aetherPointsAwarded: 0 }
        : computeWorkoutRewardMetrics({
            durationMinutes,
            repetitions,
            verifiedWithAetherVision,
          });

      const workoutId = `fit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const createdAt = new Date().toISOString();
      const storedSession: StoredWorkoutSession = {
        id: workoutId,
        userId: cleanUserId,
        exerciseType,
        exerciseName,
        durationMinutes,
        repetitions,
        ...(distanceKm !== undefined ? { distanceKm } : {}),
        verifiedWithAetherVision,
        ...(params.notes ? { notes: String(params.notes).slice(0, 400) } : {}),
        created_at: createdAt,
        xp_awarded: rewards.xpAwarded,
        gold_awarded: rewards.goldAwarded,
        aether_points_awarded: rewards.aetherPointsAwarded,
        ...(rawIdemKey ? { idempotencyKey: rawIdemKey } : {}),
      };

      u.sessions = [storedSession, ...u.sessions].slice(0, 250);
      u.exerciseCounters = incrementExerciseCounterMap(u.exerciseCounters, {
        exerciseType,
        exerciseName,
        repetitions,
        durationMinutes,
        verifiedWithAetherVision,
        timestamp: createdAt,
      });

      if (!dailyCapReached) {
        u.dailyRewardCounts[todayKey] = priorCountToday + 1;
      }

      if (rawIdemKey) {
        u.idempotencyRecords[rawIdemKey] = storedSession;
        const keys = Object.keys(u.idempotencyRecords);
        if (keys.length > 500) {
          for (const k of keys.slice(0, keys.length - 500)) {
            delete u.idempotencyRecords[k];
          }
        }
      }

      writeLedger(ledger);
      const metrics = computeVerifiedStrengthMetrics(u.sessions);

      return {
        rejected: false as const,
        deduplicated: false,
        dailyCapReached,
        session: storedSession,
        exerciseCounters: u.exerciseCounters,
        todayRewardedCount: Number(u.dailyRewardCounts[todayKey] || 0),
        verifiedStrength: metrics.verifiedStrength,
      };
    });

    if (outcome.rejected) {
      return {
        success: false,
        status: outcome.status,
        error: outcome.error,
      };
    }

    // Fan the same proof-backed session out to competitive systems exactly once.
    // Consumers receive the persisted server record, never client-supplied metrics.
    if (!outcome.deduplicated && deps.onVerifiedWorkout) {
      try {
        await deps.onVerifiedWorkout({ userId: cleanUserId, session: outcome.session });
      } catch {
        // A downstream feature outage must not discard a successfully verified workout.
      }
    }

    let wallet: any = undefined;
    if (!outcome.deduplicated && !outcome.dailyCapReached && outcome.session.gold_awarded > 0 && deps.creditGold) {
      const creditRes = await deps.creditGold(
        cleanUserId,
        outcome.session.gold_awarded,
        `Workout: ${exerciseName}`,
        `workout_gold:${rawIdemKey || outcome.session.id}`
      );
      wallet = creditRes?.wallet ?? creditRes ?? undefined;
    }

    return {
      success: true,
      deduplicated: outcome.deduplicated,
      dailyCapReached: outcome.dailyCapReached,
      session: outcome.session,
      exerciseCounters: outcome.exerciseCounters,
      todayRewardedCount: outcome.todayRewardedCount,
      verifiedStrength: outcome.verifiedStrength,
      maxRewardedPerDay: WORKOUT_DAILY_REWARD_CAP,
      ...(wallet ? { wallet } : {}),
    };
  };

  const registerRoutes = (app: Express) => {
    app.get('/api/workouts/state', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req, {
        expectedOwnerId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
      });
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : undefined;
      const state = await getWorkoutStateForUser(auth.userId, timezone);
      res.json({ success: true, ...state });
    });

    app.post('/api/workouts/log', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const body = req.body || {};
      const result = await logWorkoutForUser({
        userId: auth.userId,
        exerciseType: body.exerciseType,
        exerciseName: body.exerciseName,
        durationMinutes: body.durationMinutes,
        repetitions: body.repetitions,
        distanceKm: body.distanceKm,
        verifiedWithAetherVision: body.verifiedWithAetherVision,
        notes: body.notes,
        idempotencyKey: body.idempotencyKey,
        timezone: body.timezone,
        visionProof: body.visionProof,
      });
      if (!result.success) {
        res.status((result as any).status || 400).json(result);
        return;
      }
      res.json(result);
    });
  };

  const getUserWorkoutMetricsSync = (userId: string) => {
    const cleanUserId = String(userId || '').trim();
    if (!cleanUserId) {
      return { totalWorkoutsCompleted: 0, totalVerifiedReps: 0, verifiedStrength: 0 };
    }
    const ledger = readLedger();
    const u = ledger.users[cleanUserId];
    if (!u || !Array.isArray(u.sessions)) {
      return { totalWorkoutsCompleted: 0, totalVerifiedReps: 0, verifiedStrength: 0 };
    }
    return computeVerifiedStrengthMetrics(u.sessions);
  };

  return {
    getWorkoutStateForUser,
    logWorkoutForUser,
    getUserWorkoutMetricsSync,
    registerRoutes,
  };
}
