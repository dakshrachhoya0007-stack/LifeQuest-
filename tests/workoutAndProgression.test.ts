import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  computeWorkoutRewardMetrics,
  incrementExerciseCounterMap,
  reconcileExerciseCounters,
  summarizeSeparateExerciseCounters,
} from '../src/utils/exerciseCounters.ts';
import {
  applyPlayerXpProgression,
  getXpRequiredForLevel,
  reconcileLoadedStatsProgression,
} from '../src/utils/levelProgression.ts';
import { createWorkoutService } from '../server/workoutService.ts';
import { signAetherVisionProof } from '../server/aetherVisionProof.ts';
import { AetherMotionEngine, POSE_IDX, type PoseLandmark } from '../src/utils/aetherMotionEngine.ts';

function makeSquatPose(depth: number): PoseLandmark[] {
  const lms: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }));
  const hipY = 0.52 + depth * 0.16;
  const shoulderY = 0.28 + depth * 0.14;
  const kneeForward = depth * 0.14;
  lms[POSE_IDX.NOSE] = { x: 0.5, y: shoulderY - 0.12, z: 0, visibility: 0.99 };
  lms[POSE_IDX.LEFT_SHOULDER] = { x: 0.44, y: shoulderY, z: 0, visibility: 0.99 };
  lms[POSE_IDX.RIGHT_SHOULDER] = { x: 0.56, y: shoulderY, z: 0, visibility: 0.99 };
  lms[POSE_IDX.LEFT_ELBOW] = { x: 0.4, y: shoulderY + 0.12, z: 0, visibility: 0.99 };
  lms[POSE_IDX.RIGHT_ELBOW] = { x: 0.6, y: shoulderY + 0.12, z: 0, visibility: 0.99 };
  lms[POSE_IDX.LEFT_WRIST] = { x: 0.42, y: shoulderY + 0.22, z: 0, visibility: 0.99 };
  lms[POSE_IDX.RIGHT_WRIST] = { x: 0.58, y: shoulderY + 0.22, z: 0, visibility: 0.99 };
  lms[POSE_IDX.LEFT_HIP] = { x: 0.45, y: hipY, z: 0, visibility: 0.99 };
  lms[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: hipY, z: 0, visibility: 0.99 };
  lms[POSE_IDX.LEFT_KNEE] = { x: 0.45 + kneeForward, y: 0.72, z: 0, visibility: 0.99 };
  lms[POSE_IDX.RIGHT_KNEE] = { x: 0.55 + kneeForward, y: 0.72, z: 0, visibility: 0.99 };
  lms[POSE_IDX.LEFT_ANKLE] = { x: 0.45, y: 0.92, z: 0, visibility: 0.99 };
  lms[POSE_IDX.RIGHT_ANKLE] = { x: 0.55, y: 0.92, z: 0, visibility: 0.99 };
  return lms;
}

test('Separate exercise counters track Push-ups, Repetitions, and Other exercises independently without mixing', () => {
  let counters = incrementExerciseCounterMap({}, {
    exerciseType: 'pushup',
    exerciseName: 'Push-ups',
    repetitions: 15,
    durationMinutes: 6,
    verifiedWithAetherVision: true,
  });

  counters = incrementExerciseCounterMap(counters, {
    exerciseType: 'squat',
    exerciseName: 'Squats',
    repetitions: 24,
    durationMinutes: 8,
    verifiedWithAetherVision: true,
  });

  counters = incrementExerciseCounterMap(counters, {
    exerciseType: 'walking',
    exerciseName: 'Evening Walk',
    repetitions: 0,
    durationMinutes: 30,
    verifiedWithAetherVision: false,
  });

  const summary = summarizeSeparateExerciseCounters(counters);
  assert.equal(summary.pushupsCount, 15);
  assert.equal(summary.pushupsSessions, 1);
  assert.equal(summary.otherRepsTotal, 24);
  assert.equal(summary.repExercises.find(e => e.exerciseType === 'squat')?.reps, 24);
  assert.equal(summary.repExercises.find(e => e.exerciseType === 'lunge')?.reps, 0);
  assert.equal(summary.otherSupportedExercises.find(e => e.exerciseType === 'walking')?.durationMinutes, 30);

  // Reconciling with session history preserves max counts cleanly
  const reconciled = reconcileExerciseCounters(undefined, [
    { exerciseType: 'pushup', exerciseName: 'Push-ups', repetitions: 10, durationMinutes: 4, verifiedWithAetherVision: true, timestamp: '2026-11-28T10:00:00Z' },
    { exerciseType: 'bicep_curl', exerciseName: 'Bicep Curls', repetitions: 12, durationMinutes: 5, verifiedWithAetherVision: true, timestamp: '2026-11-28T10:15:00Z' },
  ]);
  const summary2 = summarizeSeparateExerciseCounters(reconciled);
  assert.equal(summary2.pushupsCount, 10);
  assert.equal(summary2.otherRepsTotal, 12);
});

test('AetherMotionEngine maintains per-exercise rep counts independently', () => {
  const engine = new AetherMotionEngine({ targetExercise: 'squat' });
  let t = 0;
  let out = engine.processPoseFrame(makeSquatPose(0), t);

  // Establish upright baseline (~600ms)
  for (let i = 0; i < 12; i += 1) {
    t += 50;
    out = engine.processPoseFrame(makeSquatPose(0), t);
  }
  // Full squat cycle
  for (const d of [0.25, 0.55, 0.85, 1.0, 1.0, 0.7, 0.35, 0, 0, 0]) {
    t += 85;
    out = engine.processPoseFrame(makeSquatPose(d), t);
  }

  assert.equal(out.repCount, 1);
  assert.equal(out.exerciseRepCounts.squat, 1);
  assert.equal(out.exerciseRepCounts.pushup ?? 0, 0);
});

test('Only AI-verified training grants balanced capped rewards and workoutService rejects unverified logging & deduplicates idempotency keys', async () => {
  const verified = computeWorkoutRewardMetrics({
    durationMinutes: 10,
    repetitions: 20,
    verifiedWithAetherVision: true,
  });
  const unverified = computeWorkoutRewardMetrics({
    durationMinutes: 10,
    repetitions: 20,
    verifiedWithAetherVision: false,
  });

  // Update 06 moderate rewards: 30 + 10*1.75 + min(70, 20*1.8) = 84 XP (cap 140), 40 Gold (cap 55), 25 AP (cap 30)
  assert.equal(verified.xpAwarded, 84);
  assert.equal(verified.goldAwarded, 40);
  assert.equal(verified.aetherPointsAwarded, 25);
  assert.ok(verified.xpAwarded <= 140);
  assert.ok(verified.goldAwarded <= 55);
  assert.equal(unverified.xpAwarded, 0);
  assert.equal(unverified.goldAwarded, 0);
  assert.equal(unverified.aetherPointsAwarded, 0);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-workout-test-'));
  let goldCredits = 0;
  let verifiedWorkoutDispatches = 0;
  const service = createWorkoutService(tmpDir, {
    creditGold: async (_userId, amount) => {
      goldCredits += amount;
      return { wallet: { gold: goldCredits } };
    },
    onVerifiedWorkout: async ({ userId, session }) => {
      assert.equal(userId, 'hero-1');
      assert.equal(session.verifiedWithAetherVision, true);
      verifiedWorkoutDispatches += 1;
    },
  });

  const rejected = await service.logWorkoutForUser({
    userId: 'hero-1',
    exerciseType: 'pushup',
    exerciseName: 'Push-ups',
    durationMinutes: 8,
    repetitions: 18,
    verifiedWithAetherVision: false,
    idempotencyKey: 'idem-manual-reject',
    timezone: 'UTC',
  });
  assert.equal(rejected.success, false);
  assert.equal(rejected.status, 400);

  const pushupProof = signAetherVisionProof({
    userId: 'hero-1',
    source: 'live_camera',
    exerciseType: 'pushup',
    reps: 18,
    durationMinutes: 8,
  });

  const first = await service.logWorkoutForUser({
    userId: 'hero-1',
    exerciseType: 'pushup',
    exerciseName: 'Push-ups',
    durationMinutes: 8,
    repetitions: 18,
    verifiedWithAetherVision: true,
    visionProof: pushupProof,
    idempotencyKey: 'idem-pushup-1',
    timezone: 'UTC',
  });

  assert.equal(first.success, true);
  if (!('session' in first)) throw new Error('Expected session in verified response');
  assert.equal(first.deduplicated, false);
  assert.equal(first.session.xp_awarded, 76); // round(30 + 8*1.75 + 18*1.8) = 76
  assert.equal(verifiedWorkoutDispatches, 1, 'fresh verified sessions dispatch once');
  assert.equal(goldCredits, first.session.gold_awarded);
  assert.equal(first.exerciseCounters.pushup.reps, 18);

  // Replay exact same idempotencyKey -> no duplicate XP, Gold, or counter inflation
  const replay = await service.logWorkoutForUser({
    userId: 'hero-1',
    exerciseType: 'pushup',
    exerciseName: 'Push-ups',
    durationMinutes: 8,
    repetitions: 18,
    verifiedWithAetherVision: true,
    visionProof: pushupProof,
    idempotencyKey: 'idem-pushup-1',
    timezone: 'UTC',
  });

  if (!('session' in replay)) throw new Error('Expected session in replay response');
  assert.equal(replay.deduplicated, true);
  assert.equal(verifiedWorkoutDispatches, 1, 'duplicate sessions do not dispatch again');
  assert.equal(goldCredits, first.session.gold_awarded);
  assert.equal(replay.exerciseCounters.pushup.reps, 18);
  assert.equal(replay.exerciseCounters.pushup.sessions, 1);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Level progression scales progressively harder while strictly preserving existing player level and XP', () => {
  const lv1 = getXpRequiredForLevel(1);
  const lv2 = getXpRequiredForLevel(2);
  const lv5 = getXpRequiredForLevel(5);
  const lv10 = getXpRequiredForLevel(10);
  const lv20 = getXpRequiredForLevel(20);

  assert.equal(lv1, 150);
  assert.ok(lv2 > lv1);
  assert.ok(lv5 > lv2 * 2);
  assert.ok(lv10 > 2000);
  assert.ok(lv20 > 6000);

  // Preserve existing level=9 & playerXP=950 without resetting
  const loaded = reconcileLoadedStatsProgression({
    level: 9,
    playerXP: 950,
    playerXPNextLevel: 300,
  });
  assert.equal(loaded.level, 9);
  assert.equal(loaded.playerXP, 950);
  assert.equal(loaded.playerXPNextLevel, getXpRequiredForLevel(9));

  // Level-up carry-over uses the new harder threshold
  const leveled = applyPlayerXpProgression(1, 100, 150, 200);
  assert.equal(leveled.level, 2);
  assert.equal(leveled.playerXP, 150); // 300 - 150 = 150 remaining toward Lv3
  assert.equal(leveled.playerXPNextLevel, getXpRequiredForLevel(2));
});

test('VisionTrainingView removes Trust Level badges and unwanted Store/Heartlands routes stay absent', () => {
  const visionSrc = fs.readFileSync(
    path.resolve('src/components/VisionTraining/VisionTrainingView.tsx'),
    'utf8'
  );
  assert.equal(visionSrc.includes('ConfidenceBadge'), false);
  assert.equal(visionSrc.includes('Partial Reps Ignored'), false);
  assert.equal(visionSrc.includes('at high pose confidence'), false);

  assert.equal(visionSrc.includes('log_workout'), false);
  assert.equal(visionSrc.includes('MANUAL_ACTIVITY_OPTIONS'), false);
  const sidebarSrc = fs.readFileSync(path.resolve('src/components/Navigation/Sidebar.tsx'), 'utf8');
  assert.equal(sidebarSrc.includes("id: 'store'"), true);
  assert.equal(sidebarSrc.includes("id: 'customization'"), false);
  assert.equal(sidebarSrc.includes("id: 'heartlands'"), false);
});
