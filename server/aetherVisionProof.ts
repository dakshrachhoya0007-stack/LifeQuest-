import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';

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

export interface LiveMotionTelemetryInput {
  exerciseType?: string;
  repCount?: number;
  holdSeconds?: number;
  durationSec?: number;
  trackedFrames?: number;
  isSandboxDemo?: boolean;
  confidence?: number;
}

const PROOF_TTL_MS = 15 * 60 * 1000;
const MIN_LIVE_TRACKED_FRAMES = 12;
const MIN_LIVE_DURATION_SEC = 5;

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
  const parts = params.proof.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, error: 'Malformed Aither Vision proof token.' };
  }
  const [encoded, sig] = parts;
  const expectedSig = signSegment(encoded);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { ok: false, error: 'Invalid Aither Vision verification signature.' };
  }

  let parsed: AetherVisionProofPayload;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, error: 'Corrupted Aither Vision proof payload.' };
  }

  if (!parsed || parsed.v !== 1 || typeof parsed.userId !== 'string') {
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
    // Allow close workout aliasing only when exerciseType matches normalized base
    return {
      ok: false,
      error: 'Submitted exercise does not match Aither Vision verification.',
    };
  }

  const reqReps = Math.max(0, Math.round(Number(params.repetitions || 0)));
  if (reqReps > parsed.maxReps) {
    return {
      ok: false,
      error: `Requested repetitions (${reqReps}) exceed Aither Vision verified reps (${parsed.maxReps}).`,
    };
  }
  if (reqReps === 0 && parsed.exerciseType !== 'plank') {
    return {
      ok: false,
      error: 'At least 1 verified repetition is required to claim workout XP.',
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
} {
  const exerciseType = String(input.exerciseType || '').trim().toLowerCase() || 'workout';
  const repCount = Math.max(0, Math.min(500, Math.round(Number(input.repCount || 0))));
  const holdSeconds = Math.max(0, Math.min(1800, Math.round(Number(input.holdSeconds || 0))));
  const durationSec = Math.max(0, Math.min(10800, Math.round(Number(input.durationSec || 0))));
  const trackedFrames = Math.max(0, Math.round(Number(input.trackedFrames || 0)));

  if (input.isSandboxDemo === true) {
    return {
      ok: false,
      error: 'Demo Preview sessions cannot earn workout XP or progression.',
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

  const hasVerifiedMotion =
    repCount > 0 || (exerciseType === 'plank' && holdSeconds >= MIN_LIVE_DURATION_SEC);

  if (!hasVerifiedMotion) {
    return {
      ok: false,
      error:
        exerciseType === 'plank'
          ? 'Hold an aligned plank for at least 5 seconds to verify your session.'
          : 'Complete at least 1 AI-verified repetition before logging your session.',
      normalizedExercise: exerciseType,
      normalizedReps: 0,
      normalizedDurationMinutes: 1,
    };
  }

  // Plausible speed ceiling: max 1.1 reps per second across active session duration
  const maxPlausibleReps = Math.max(4, Math.ceil(durationSec * 1.1));
  const boundedReps = Math.min(repCount, maxPlausibleReps);
  const normalizedDurationMinutes = Math.max(1, Math.min(180, Math.round(durationSec / 60)));

  return {
    ok: true,
    normalizedExercise: exerciseType,
    normalizedReps: boundedReps,
    normalizedDurationMinutes,
  };
}

export function registerAetherVisionProofRoutes(app: Express) {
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
