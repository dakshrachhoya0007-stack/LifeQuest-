import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import type { VerifiedRepEvent } from '../src/utils/aetherMotionEngine.ts';

export interface AetherVisionProofPayload {
  v: 1;
  jti: string;
  userId: string;
  source: 'video' | 'live_camera';
  exerciseType: string;
  maxReps: number;
  maxDurationMinutes: number;
  issuedAt: number;
  expiresAt: number;
}

export interface LiveSessionTokenPayload {
  v: 1;
  sid: string;
  userId: string;
  protocol: string;
  issuedAt: number;
  expiresAt: number;
}

export interface LiveMotionTelemetryInput {
  exerciseType?: string;
  repCount?: number;
  holdSeconds?: number;
  durationSec?: number;
  trackedFrames?: number;
  isSandboxDemo?: boolean;
  confidence?: number;
  liveSessionToken?: string;
  expectedUserId?: string;
  repEvents?: VerifiedRepEvent[];
  serverNowMs?: number;
}

interface VisionProofLedgerFile {
  usedJtis: Record<string, number>;
  liveSessions: Record<
    string,
    {
      sid: string;
      userId: string;
      protocol: string;
      issuedAt: number;
      expiresAt: number;
    }
  >;
}

const PROOF_TTL_MS = 15 * 60 * 1000;
const LIVE_SESSION_TTL_MS = 3 * 60 * 60 * 1000;
const MIN_LIVE_TRACKED_FRAMES = 12;
const MIN_LIVE_DURATION_SEC = 5;
const MIN_SERVER_ELAPSED_SEC = 3.5;

const processSecret = crypto.randomBytes(32).toString('hex');

const getProofSecret = (): string => {
  const configured =
    process.env.AETHER_VISION_PROOF_SECRET || process.env.LIFEQUEST_VISION_PROOF_SECRET;
  if (configured && configured.trim().length >= 16) {
    return configured.trim();
  }
  return processSecret;
};

const signSegment = (encodedPayload: string): string =>
  crypto.createHmac('sha256', getProofSecret()).update(encodedPayload).digest('base64url');

const verifySignedJson = <T extends { v: number }>(token: unknown): { ok: boolean; error?: string; payload?: T } => {
  if (typeof token !== 'string' || !token.includes('.')) {
    return { ok: false, error: 'Malformed verification token.' };
  }
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, error: 'Malformed verification token.' };
  }
  const [encoded, sig] = parts;
  const expectedSig = signSegment(encoded);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { ok: false, error: 'Invalid verification signature.' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    if (!parsed || parsed.v !== 1) {
      return { ok: false, error: 'Unsupported verification token version.' };
    }
    return { ok: true, payload: parsed };
  } catch {
    return { ok: false, error: 'Corrupted verification token payload.' };
  }
};

export function issueLiveSessionToken(params: {
  userId: string;
  protocol?: string;
  issuedAtMs?: number;
}): {
  sid: string;
  liveSessionToken: string;
  issuedAt: number;
  expiresAt: number;
  protocol: string;
} {
  const issuedAt = Number.isFinite(params.issuedAtMs) ? Number(params.issuedAtMs) : Date.now();
  const expiresAt = issuedAt + LIVE_SESSION_TTL_MS;
  const sid = crypto.randomUUID();
  const userId = String(params.userId || '').trim();
  const protocol = String(params.protocol || 'auto').trim().toLowerCase() || 'auto';
  const payload: LiveSessionTokenPayload = {
    v: 1,
    sid,
    userId,
    protocol,
    issuedAt,
    expiresAt,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signSegment(encoded);
  return {
    sid,
    liveSessionToken: `${encoded}.${sig}`,
    issuedAt,
    expiresAt,
    protocol,
  };
}

export function verifyLiveSessionToken(params: {
  token: unknown;
  userId?: string;
  nowMs?: number;
}): { ok: boolean; error?: string; payload?: LiveSessionTokenPayload } {
  const check = verifySignedJson<LiveSessionTokenPayload>(params.token);
  if (!check.ok || !check.payload) {
    return { ok: false, error: check.error || 'A live camera session token is required.' };
  }
  const parsed = check.payload;
  if (typeof parsed.sid !== 'string' || typeof parsed.userId !== 'string') {
    return { ok: false, error: 'Invalid live camera session token.' };
  }
  if (params.userId && parsed.userId !== String(params.userId).trim()) {
    return { ok: false, error: 'Live camera session belongs to a different account.' };
  }
  const now = Number.isFinite(params.nowMs) ? Number(params.nowMs) : Date.now();
  if (now > Number(parsed.expiresAt || 0)) {
    return { ok: false, error: 'Live camera session expired. Please restart your camera session.' };
  }
  return { ok: true, payload: parsed };
}

export function signAetherVisionProof(params: {
  userId: string;
  source: 'video' | 'live_camera';
  exerciseType: string;
  reps: number;
  durationMinutes: number;
}): string {
  const now = Date.now();
  const safeReps = Math.max(0, Math.min(500, Math.round(Number(params.reps || 0))));
  const safeDuration = Math.max(1, Math.min(180, Math.round(Number(params.durationMinutes || 1))));
  const payload: AetherVisionProofPayload = {
    v: 1,
    jti: crypto.randomUUID(),
    userId: String(params.userId || '').trim(),
    source: params.source,
    exerciseType: String(params.exerciseType || 'workout').trim().toLowerCase(),
    maxReps: safeReps,
    maxDurationMinutes: safeDuration,
    issuedAt: now,
    expiresAt: now + PROOF_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signSegment(encoded);
  return `${encoded}.${sig}`;
}

export function verifyAetherVisionProof(params: {
  proof: unknown;
  userId: string;
  exerciseType: string;
  repetitions: number;
  durationMinutes: number;
}): { ok: boolean; error?: string; payload?: AetherVisionProofPayload } {
  if (typeof params.proof !== 'string' || !params.proof.includes('.')) {
    return {
      ok: false,
      error:
        'A verified Aither Vision video or Live Camera motion proof is required to earn workout XP.',
    };
  }
  const check = verifySignedJson<AetherVisionProofPayload>(params.proof);
  if (!check.ok || !check.payload) {
    return {
      ok: false,
      error: check.error?.replace('verification token', 'Aither Vision proof') || 'Invalid Aither Vision verification signature.',
    };
  }
  const parsed = check.payload;

  if (!parsed || parsed.v !== 1 || typeof parsed.userId !== 'string' || typeof parsed.jti !== 'string') {
    return { ok: false, error: 'Invalid Aither Vision proof structure.' };
  }
  if (parsed.userId !== String(params.userId || '').trim()) {
    return { ok: false, error: 'Aither Vision proof belongs to another account.' };
  }
  if (parsed.source !== 'video' && parsed.source !== 'live_camera') {
    return {
      ok: false,
      error: 'Still photographs cannot grant verified workout XP.',
    };
  }
  if (Date.now() > Number(parsed.expiresAt || 0)) {
    return {
      ok: false,
      error: 'Aither Vision verification expired. Please re-verify your workout.',
    };
  }

  const reqEx = String(params.exerciseType || '').trim().toLowerCase();
  if (parsed.exerciseType && parsed.exerciseType !== 'workout' && reqEx && reqEx !== parsed.exerciseType) {
    return {
      ok: false,
      error: 'Submitted exercise does not match Aither Vision verification.',
    };
  }

  const reqReps = Math.max(0, Math.round(Number(params.repetitions || 0)));
  if (parsed.exerciseType !== 'plank') {
    if (reqReps !== parsed.maxReps) {
      return {
        ok: false,
        error: `Submitted repetitions (${reqReps}) must strictly match Aither Vision verified reps (${parsed.maxReps}).`,
      };
    }
    if (reqReps === 0) {
      return {
        ok: false,
        error: 'At least 1 verified repetition is required to claim workout XP.',
      };
    }
  } else if (reqReps > parsed.maxReps) {
    return {
      ok: false,
      error: `Requested endurance units (${reqReps}) exceed Aither Vision verified plank hold (${parsed.maxReps}).`,
    };
  }

  const reqDur = Math.max(1, Math.round(Number(params.durationMinutes || 1)));
  if (reqDur > parsed.maxDurationMinutes + 2) {
    return {
      ok: false,
      error: `Requested duration (${reqDur}m) exceeds Aither Vision verified window.`,
    };
  }

  return { ok: true, payload: parsed };
}

export function verifyLiveMotionTelemetry(input: LiveMotionTelemetryInput): {
  ok: boolean;
  error?: string;
  normalizedExercise: string;
  normalizedReps: number;
  normalizedDurationMinutes: number;
  liveSessionId?: string;
} {
  const exerciseType = String(input.exerciseType || '').trim().toLowerCase() || 'workout';
  const holdSeconds = Math.max(0, Math.min(1800, Math.round(Number(input.holdSeconds || 0))));
  const durationSec = Math.max(0, Math.min(10800, Math.round(Number(input.durationSec || 0))));
  const trackedFrames = Math.max(0, Math.round(Number(input.trackedFrames || 0)));
  const nowMs = Number.isFinite(input.serverNowMs) ? Number(input.serverNowMs) : Date.now();

  if (input.isSandboxDemo === true) {
    return {
      ok: false,
      error: 'Demo Preview sessions cannot earn workout XP or progression.',
      normalizedExercise: exerciseType,
      normalizedReps: 0,
      normalizedDurationMinutes: 1,
    };
  }

  const sessionCheck = verifyLiveSessionToken({
    token: input.liveSessionToken,
    userId: input.expectedUserId,
    nowMs,
  });
  if (!sessionCheck.ok || !sessionCheck.payload) {
    return {
      ok: false,
      error: sessionCheck.error || 'A valid server-issued live camera session token is required.',
      normalizedExercise: exerciseType,
      normalizedReps: 0,
      normalizedDurationMinutes: 1,
    };
  }

  const elapsedSec = Math.max(0, (nowMs - sessionCheck.payload.issuedAt) / 1000);
  if (elapsedSec < MIN_SERVER_ELAPSED_SEC) {
    return {
      ok: false,
      error: 'Live session ended too quickly after starting on server.',
      normalizedExercise: exerciseType,
      normalizedReps: 0,
      normalizedDurationMinutes: 1,
    };
  }

  if (trackedFrames < MIN_LIVE_TRACKED_FRAMES) {
    return {
      ok: false,
      error: 'Insufficient live pose landmark frames detected to verify real movement.',
      normalizedExercise: exerciseType,
      normalizedReps: 0,
      normalizedDurationMinutes: 1,
    };
  }

  if (durationSec < MIN_LIVE_DURATION_SEC) {
    return {
      ok: false,
      error: 'Live tracking session too short (minimum 5 seconds of active pose tracking).',
      normalizedExercise: exerciseType,
      normalizedReps: 0,
      normalizedDurationMinutes: 1,
    };
  }

  // Authoritatively clamp claimed duration against real elapsed wall-clock time
  const effectiveDurationSec = Math.max(MIN_LIVE_DURATION_SEC, Math.min(durationSec, Math.ceil(elapsedSec) + 8));

  if (exerciseType === 'plank') {
    const cappedHoldSec = Math.min(holdSeconds, effectiveDurationSec + 2);
    if (cappedHoldSec < MIN_LIVE_DURATION_SEC) {
      return {
        ok: false,
        error: 'Hold an aligned plank for at least 5 seconds to verify your session.',
        normalizedExercise: exerciseType,
        normalizedReps: 0,
        normalizedDurationMinutes: 1,
      };
    }
    const units = Math.max(1, Math.floor(cappedHoldSec / 5));
    const normalizedDurationMinutes = Math.max(1, Math.min(180, Math.round(effectiveDurationSec / 60)));
    return {
      ok: true,
      normalizedExercise: exerciseType,
      normalizedReps: units,
      normalizedDurationMinutes,
      liveSessionId: sessionCheck.payload.sid,
    };
  }

  // Non-plank rep-based exercises require structured repEvents telemetry from AetherMotionEngine
  if (!Array.isArray(input.repEvents) || input.repEvents.length === 0) {
    return {
      ok: false,
      error: 'Structured AI repetition telemetry is required to verify live repetitions.',
      normalizedExercise: exerciseType,
      normalizedReps: 0,
      normalizedDurationMinutes: 1,
    };
  }

  const validEvents: VerifiedRepEvent[] = [];
  let lastCompletedAtMs = -Infinity;
  for (const ev of input.repEvents) {
    if (!ev || typeof ev !== 'object') continue;
    const evEx = String(ev.exercise || '').trim().toLowerCase();
    if (exerciseType !== 'workout' && evEx !== exerciseType) continue;
    const startedAtMs = Number(ev.startedAtMs);
    const peakAtMs = Number(ev.peakAtMs);
    const completedAtMs = Number(ev.completedAtMs);
    const cycleDurationMs = Number(ev.cycleDurationMs);
    if (
      !Number.isFinite(startedAtMs) ||
      !Number.isFinite(peakAtMs) ||
      !Number.isFinite(completedAtMs) ||
      !Number.isFinite(cycleDurationMs)
    ) {
      continue;
    }
    if (startedAtMs > peakAtMs || peakAtMs > completedAtMs) continue;
    if (cycleDurationMs < 140) continue;
    if (completedAtMs - lastCompletedAtMs < 180) continue;
    lastCompletedAtMs = completedAtMs;
    validEvents.push({
      exercise: ev.exercise,
      startedAtMs,
      peakAtMs,
      completedAtMs,
      cycleDurationMs,
    });
  }

  if (validEvents.length === 0) {
    return {
      ok: false,
      error: 'Complete at least 1 AI-verified repetition before logging your session.',
      normalizedExercise: exerciseType,
      normalizedReps: 0,
      normalizedDurationMinutes: 1,
    };
  }

  // Plausible speed ceiling: max 1.1 reps per second across effective server duration
  const maxPlausibleReps = Math.max(4, Math.ceil(effectiveDurationSec * 1.1));
  const boundedReps = Math.min(500, Math.min(validEvents.length, maxPlausibleReps));
  const normalizedDurationMinutes = Math.max(1, Math.min(180, Math.round(effectiveDurationSec / 60)));

  return {
    ok: true,
    normalizedExercise: exerciseType,
    normalizedReps: boundedReps,
    normalizedDurationMinutes,
    liveSessionId: sessionCheck.payload.sid,
  };
}

export function createAetherVisionProofRegistry(rootDir?: string) {
  const ledgerPath = rootDir ? path.join(rootDir, '.lifequest_vision_proofs.json') : null;
  let memoryLedger: VisionProofLedgerFile = { usedJtis: {}, liveSessions: {} };

  const readLedger = (): VisionProofLedgerFile => {
    if (!ledgerPath) return memoryLedger;
    try {
      if (fs.existsSync(ledgerPath)) {
        const parsed = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return {
            usedJtis: parsed.usedJtis && typeof parsed.usedJtis === 'object' ? parsed.usedJtis : {},
            liveSessions:
              parsed.liveSessions && typeof parsed.liveSessions === 'object'
                ? parsed.liveSessions
                : {},
          };
        }
      }
    } catch {
      // ignore corrupted read
    }
    return { usedJtis: {}, liveSessions: {} };
  };

  const writeLedger = (data: VisionProofLedgerFile) => {
    const now = Date.now();
    for (const [jti, exp] of Object.entries(data.usedJtis)) {
      if (Number(exp) < now - 24 * 60 * 60 * 1000) delete data.usedJtis[jti];
    }
    for (const [sid, sess] of Object.entries(data.liveSessions)) {
      if (Number(sess.expiresAt) < now - 60 * 60 * 1000) delete data.liveSessions[sid];
    }
    if (!ledgerPath) {
      memoryLedger = data;
      return;
    }
    fs.writeFileSync(ledgerPath, JSON.stringify(data, null, 2), 'utf8');
  };

  const isJtiUsed = (jti: string): boolean => {
    const ledger = readLedger();
    return Boolean(ledger.usedJtis[jti]);
  };

  const consumeJti = (jti: string, expiresAt?: number): boolean => {
    if (!jti) return false;
    const ledger = readLedger();
    if (ledger.usedJtis[jti]) {
      return false;
    }
    ledger.usedJtis[jti] = Number(expiresAt || Date.now() + PROOF_TTL_MS);
    writeLedger(ledger);
    return true;
  };

  const startLiveSession = (userId: string, protocol = 'auto', issuedAtMs?: number) => {
    const issued = issueLiveSessionToken({ userId, protocol, issuedAtMs });
    const ledger = readLedger();
    ledger.liveSessions[issued.sid] = {
      sid: issued.sid,
      userId: String(userId || '').trim(),
      protocol: issued.protocol,
      issuedAt: issued.issuedAt,
      expiresAt: issued.expiresAt,
    };
    writeLedger(ledger);
    return issued;
  };

  return {
    isJtiUsed,
    consumeJti,
    startLiveSession,
  };
}

export function registerAetherVisionProofRoutes(
  app: Express,
  registry: ReturnType<typeof createAetherVisionProofRegistry> = createAetherVisionProofRegistry(),
  opts: { nowProvider?: () => number } = {}
) {
  const now = () => (typeof opts.nowProvider === 'function' ? opts.nowProvider() : Date.now());

  app.post('/api/vision/live-session/start', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedCaller(req);
    if (!auth.ok || !auth.userId) {
      res
        .status(auth.status || 401)
        .json({ success: false, error: auth.error || 'Authentication required.' });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const protocol = String(body.protocol || 'auto').trim().toLowerCase() || 'auto';
    const session = registry.startLiveSession(auth.userId, protocol, now());

    res.json({
      success: true,
      liveSessionToken: session.liveSessionToken,
      sid: session.sid,
      issuedAt: session.issuedAt,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/vision/verify-live-session', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedCaller(req);
    if (!auth.ok || !auth.userId) {
      res
        .status(auth.status || 401)
        .json({ success: false, error: auth.error || 'Authentication required.' });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const check = verifyLiveMotionTelemetry({
      exerciseType: body.exerciseType,
      repCount: body.repCount,
      holdSeconds: body.holdSeconds,
      durationSec: body.durationSec,
      trackedFrames: body.trackedFrames,
      isSandboxDemo: body.isSandboxDemo,
      confidence: body.confidence,
      liveSessionToken: body.liveSessionToken,
      expectedUserId: auth.userId,
      repEvents: body.repEvents,
      serverNowMs: now(),
    });

    if (!check.ok) {
      res.status(400).json({ success: false, error: check.error });
      return;
    }

    const visionProof = signAetherVisionProof({
      userId: auth.userId,
      source: 'live_camera',
      exerciseType: check.normalizedExercise,
      reps: check.normalizedReps,
      durationMinutes: check.normalizedDurationMinutes,
    });

    res.json({
      success: true,
      visionProof,
      verifiedReps: check.normalizedReps,
      verifiedDurationMinutes: check.normalizedDurationMinutes,
    });
  });
}
