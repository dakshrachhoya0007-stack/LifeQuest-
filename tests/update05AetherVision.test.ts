import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AetherMotionEngine,
  analyzeFrameLighting,
  EXERCISE_DETECTION_PROFILES,
  POSE_IDX,
  type PoseLandmark,
} from '../src/utils/aetherMotionEngine.ts';
import {
  calculateSafeVerifiedActivityXp,
  DAILY_ATTRIBUTE_XP_CAPS,
} from '../src/data/skillTreeData.ts';
import { computeWorkoutRewardMetrics } from '../src/utils/exerciseCounters.ts';
import { createWorkoutService } from '../server/workoutService.ts';
import { signAetherVisionProof } from '../server/aetherVisionProof.ts';

function blankPose(): PoseLandmark[] {
  return Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
}

function makeSquatPose(
  depth: number,
  opts?: { kneePush?: number; farVis?: number; ankleVis?: number }
): PoseLandmark[] {
  const p = blankPose();
  const hipY = 0.52 + depth * 0.16;
  const shoulderY = 0.28 + depth * 0.14;
  const kneeForward = depth * (opts?.kneePush ?? 0.14);
  const farVis = opts?.farVis ?? 0.99;
  const ankleVis = opts?.ankleVis ?? 0.99;
  p[POSE_IDX.NOSE] = { x: 0.5, y: shoulderY - 0.12, z: 0, visibility: 0.99 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.44, y: shoulderY, z: 0, visibility: 0.99 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.56, y: shoulderY, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_ELBOW] = { x: 0.4, y: shoulderY + 0.12, z: 0, visibility: 0.99 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: 0.6, y: shoulderY + 0.12, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.42, y: shoulderY + 0.2, z: 0, visibility: 0.99 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.58, y: shoulderY + 0.2, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_HIP] = { x: 0.45, y: hipY, z: 0, visibility: 0.99 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: hipY, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_KNEE] = { x: 0.45 + kneeForward, y: 0.72, z: 0, visibility: 0.99 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.55 + kneeForward, y: 0.72, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.45, y: 0.92, z: 0, visibility: ankleVis };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.55, y: 0.92, z: 0, visibility: Math.min(farVis, ankleVis) };
  return p;
}

function makeKneePushupPose(depth: number): PoseLandmark[] {
  // Varied form: knee/incline push-up where knees are slightly bent/grounded
  const p = blankPose();
  const shoulderY = 0.56 + depth * 0.16;
  const hipY = 0.68 + depth * 0.08;
  const elbowX = 0.28 - depth * 0.06;
  const elbowY = 0.72 + depth * 0.04;
  p[POSE_IDX.NOSE] = { x: 0.22, y: shoulderY - 0.04, z: 0, visibility: 0.96 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.3, y: shoulderY, z: 0, visibility: 0.96 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.32, y: shoulderY + 0.01, z: 0, visibility: 0.75 };
  p[POSE_IDX.LEFT_ELBOW] = { x: elbowX, y: elbowY, z: 0, visibility: 0.96 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: elbowX + 0.02, y: elbowY, z: 0, visibility: 0.75 };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.3, y: 0.88, z: 0, visibility: 0.96 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.32, y: 0.88, z: 0, visibility: 0.75 };
  p[POSE_IDX.LEFT_HIP] = { x: 0.56, y: hipY, z: 0, visibility: 0.96 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.58, y: hipY, z: 0, visibility: 0.75 };
  p[POSE_IDX.LEFT_KNEE] = { x: 0.75, y: 0.86, z: 0, visibility: 0.95 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.76, y: 0.86, z: 0, visibility: 0.75 };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.86, y: 0.76, z: 0, visibility: 0.9 };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.87, y: 0.76, z: 0, visibility: 0.7 };
  return p;
}

function makeShoulderPressPose(press: number): PoseLandmark[] {
  // press 0 = hands at shoulder rack (~85-100 deg); press 1 = hands pressed overhead (~155 deg)
  const p = blankPose();
  const elbowY = 0.36 - press * 0.14;
  const wristY = 0.25 - press * 0.2;
  p[POSE_IDX.NOSE] = { x: 0.5, y: 0.18, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.43, y: 0.32, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.57, y: 0.32, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ELBOW] = { x: 0.33 + press * 0.05, y: elbowY, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: 0.67 - press * 0.05, y: elbowY, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.37 + press * 0.03, y: wristY, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.63 - press * 0.03, y: wristY, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_HIP] = { x: 0.45, y: 0.58, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: 0.58, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_KNEE] = { x: 0.45, y: 0.76, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.55, y: 0.76, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.45, y: 0.94, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.55, y: 0.94, z: 0, visibility: 0.98 };
  return p;
}

test('Update 05 — Varied form, dim light, side-angle visibility, and knee push-ups are fairly recognized', () => {
  // Dim room luma classification
  assert.equal(analyzeFrameLighting(new Uint8Array(64 * 48).fill(32)).lightingQuality, 'dim');
  assert.equal(analyzeFrameLighting(new Uint8Array(64 * 48).fill(120)).lightingQuality, 'good');
  assert.equal(analyzeFrameLighting(new Uint8Array(64 * 48).fill(238)).lightingQuality, 'bright');

  // Exercise-specific confidence profiles exist and are distinct from single rigid universal cutoff
  assert.ok(EXERCISE_DETECTION_PROFILES.pushup.confidenceThreshold <= 60);
  assert.ok(EXERCISE_DETECTION_PROFILES.squat.confidenceThreshold <= 62);

  // Moderate-depth squat (~118 deg) + dim light + 3/4 angled far leg low visibility
  const squatEngine = new AetherMotionEngine({ targetExercise: 'squat' });
  let t = 0;
  let out = squatEngine.processPoseFrame(makeSquatPose(0, { farVis: 0.25 }), t, { lightingQuality: 'dim' });
  for (let i = 0; i < 8; i++) {
    t += 70;
    out = squatEngine.processPoseFrame(makeSquatPose(0, { farVis: 0.25 }), t, { lightingQuality: 'dim' });
  }
  // Controlled slower squat rep (~1200ms cycle, depth 0.82 -> moderate above/at parallel)
  for (let rep = 0; rep < 2; rep++) {
    for (const d of [0.25, 0.52, 0.75, 0.85, 0.85, 0.65, 0.35, 0, 0, 0]) {
      t += 120;
      out = squatEngine.processPoseFrame(makeSquatPose(d, { farVis: 0.25, kneePush: 0.12 }), t, {
        lightingQuality: 'dim',
      });
    }
  }
  assert.equal(out.classifiedExercise, 'squat');
  assert.equal(out.lightingQuality, 'dim');
  assert.ok(out.repCount >= 2, `Expected >=2 varied-form dim squats, got ${out.repCount}`);

  // Knee push-ups recognized fairly without harsh penalty
  const pushEngine = new AetherMotionEngine({ targetExercise: 'pushup' });
  let pt = 0;
  let pOut = pushEngine.processPoseFrame(makeKneePushupPose(0), pt);
  for (let rep = 0; rep < 2; rep++) {
    for (const d of [0, 0, 0.4, 0.85, 1.0, 1.0, 0.55, 0, 0, 0]) {
      pt += 95;
      pOut = pushEngine.processPoseFrame(makeKneePushupPose(d), pt);
    }
  }
  assert.equal(pOut.classifiedExercise, 'pushup');
  assert.ok(pOut.repCount >= 1, `Expected knee push-ups >= 1, got ${pOut.repCount}`);

  // Shoulder presses
  const pressEngine = new AetherMotionEngine({ targetExercise: 'shoulder_press' });
  let st = 0;
  let sOut = pressEngine.processPoseFrame(makeShoulderPressPose(0), st);
  for (let i = 0; i < 6; i++) {
    st += 70;
    sOut = pressEngine.processPoseFrame(makeShoulderPressPose(0), st);
  }
  for (let rep = 0; rep < 2; rep++) {
    for (const p of [0.2, 0.6, 1.0, 1.0, 0.5, 0, 0, 0]) {
      st += 95;
      sOut = pressEngine.processPoseFrame(makeShoulderPressPose(p), st);
    }
  }
  assert.equal(sOut.classifiedExercise, 'shoulder_press');
  assert.ok(sOut.repCount >= 1, `Expected shoulder presses >= 1, got ${sOut.repCount}`);
});

test('Update 05 — Interrupted tracking & momentary occlusion recover cleanly without losing ongoing rep', () => {
  const engine = new AetherMotionEngine({ targetExercise: 'squat' });
  let t = 0;
  for (let i = 0; i < 8; i++) {
    t += 60;
    engine.processPoseFrame(makeSquatPose(0), t);
  }
  // Descend into bottom of squat
  for (const d of [0.3, 0.7, 1.0, 1.0]) {
    t += 90;
    engine.processPoseFrame(makeSquatPose(d), t);
  }
  // Brief 500ms occlusion (missing landmarks)
  t += 250;
  const occluded1 = engine.processPoseFrame(null, t);
  assert.equal(occluded1.inRecoveryWindow, true);
  assert.equal(occluded1.trackingStatus, 'recovering');
  assert.ok(occluded1.feedback.includes("Tracking interrupted"));

  // Recover and return upright -> rep must still count!
  t += 200;
  let resumed = engine.processPoseFrame(makeSquatPose(0.5), t);
  for (const d of [0.2, 0, 0, 0]) {
    t += 90;
    resumed = engine.processPoseFrame(makeSquatPose(d), t);
  }
  assert.equal(resumed.repCount, 1, 'Rep interrupted momentarily by occlusion should recover cleanly');
});

test('Update 05 — Anti-exploit rejects robotic rapid oscillation and protects Strength from 1-day farming', async () => {
  // 1. Robotic hyper-rapid oscillation must not farm reps (<240ms cycles)
  const engine = new AetherMotionEngine({ targetExercise: 'jumping_jack' });
  let t = 0;
  for (let i = 0; i < 8; i++) {
    t += 60;
    engine.processPoseFrame(makeSquatPose(0), t); // warm frames
  }
  let rapidOut = engine.getSnapshot();
  for (let cycle = 0; cycle < 15; cycle++) {
    for (const d of [0, 1, 0]) {
      t += 35; // 105ms unrealistically fast full cycle
      rapidOut = engine.processPoseFrame(makeSquatPose(d), t);
    }
  }
  assert.equal(rapidOut.repCount, 0, 'Robotic <240ms oscillation must yield 0 reps');

  // 2. Strength Skill Tree XP uses balanced Update 06 cap while Cardio/Endurance & rewards scale cleanly
  assert.equal(DAILY_ATTRIBUTE_XP_CAPS.strength, 64);
  assert.equal(DAILY_ATTRIBUTE_XP_CAPS.endurance, 120);

  const strSession = calculateSafeVerifiedActivityXp(
    'strength_workout',
    { durationMinutes: 25, repetitions: 40, verifiedWithAetherVision: true, streak: 7 },
    0
  );
  assert.ok(strSession.xpAwarded >= 10 && strSession.xpAwarded <= 22, `Expected balanced Strength XP 10..22, got ${strSession.xpAwarded}`);

  const cardioSession = calculateSafeVerifiedActivityXp(
    'cardio_workout',
    { durationMinutes: 25, distanceKm: 3, verifiedWithAetherVision: true },
    0
  );
  assert.ok(cardioSession.xpAwarded >= 30, 'Non-Strength Endurance XP must remain untouched');

  // Update 06 moderate general workout Player XP & Gold uplift
  const generalRewards = computeWorkoutRewardMetrics({
    durationMinutes: 10,
    repetitions: 20,
    verifiedWithAetherVision: true,
  });
  assert.equal(generalRewards.xpAwarded, 84);
  assert.equal(generalRewards.goldAwarded, 40);

  // 3. Server workout service: plausibility clamp, rapid-duplicate block, and 1-day Strength farming cap
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-u05-'));
  const service = createWorkoutService(tmpDir);

  // Plausibility clamp: 500 reps in 1 minute clamps to 45 reps (with valid proof for 45 reps)
  const clampedProof = signAetherVisionProof({
    userId: 'hero-u05',
    source: 'video',
    exerciseType: 'squat',
    reps: 45,
    durationMinutes: 1,
  });
  const clampedLog = await service.logWorkoutForUser({
    userId: 'hero-u05',
    exerciseType: 'squat',
    exerciseName: 'Squats',
    durationMinutes: 1,
    repetitions: 500,
    verifiedWithAetherVision: true,
    visionProof: clampedProof,
    idempotencyKey: 'u05-clamp-1',
    timezone: 'UTC',
  });
  if (!('session' in clampedLog)) throw new Error('Expected session');
  assert.equal(clampedLog.session.repetitions, 45);

  // Rapid accidental duplicate without idempotencyKey (identical metrics within <20s) -> deduplicated!
  const rapidProof = signAetherVisionProof({
    userId: 'hero-u05',
    source: 'video',
    exerciseType: 'squat',
    reps: 45,
    durationMinutes: 1,
  });
  const rapidDup = await service.logWorkoutForUser({
    userId: 'hero-u05',
    exerciseType: 'squat',
    exerciseName: 'Squats',
    durationMinutes: 1,
    repetitions: 45,
    verifiedWithAetherVision: true,
    visionProof: rapidProof,
    timezone: 'UTC',
  });
  if (!('deduplicated' in rapidDup)) throw new Error('Expected deduplicated');
  assert.equal(rapidDup.deduplicated, true);

  // Log 8 varied workouts all in the SAME day -> 1-day Strength must stay capped at <= 2 STR!
  for (let i = 0; i < 8; i++) {
    const dur = 12 + i;
    const reps = 30 + i;
    const farmProof = signAetherVisionProof({
      userId: 'hero-u05',
      source: 'live_camera',
      exerciseType: 'pushup',
      reps,
      durationMinutes: dur,
    });
    await service.logWorkoutForUser({
      userId: 'hero-u05',
      exerciseType: 'pushup',
      exerciseName: 'Push-ups',
      durationMinutes: dur,
      repetitions: reps,
      verifiedWithAetherVision: true,
      visionProof: farmProof,
      idempotencyKey: `u05-farm-${i}`,
      timezone: 'UTC',
    });
  }
  const freshMetrics = service.getUserWorkoutMetricsSync('brand-new-account-check');
  assert.equal(freshMetrics.verifiedStrength, 0, 'Brand new accounts must start at strictly 0 Strength');

  const sameDayMetrics = service.getUserWorkoutMetricsSync('hero-u05');
  assert.equal(sameDayMetrics.verifiedStrength, 2, 'Same-day workout farming must stay capped at 2 STR (max 3 sessions / 75 reps/day)');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Update 05 — VisionTrainingView includes rest/pause, safety guidance, and keeps legacy forbidden strings absent', () => {
  const visionSrc = fs.readFileSync(
    path.resolve('src/components/VisionTraining/VisionTrainingView.tsx'),
    'utf8'
  );
  assert.equal(visionSrc.includes('Pause / Rest'), true);
  assert.equal(visionSrc.includes('Healthy Pacing &amp; Safety'), true);
  assert.equal(visionSrc.includes('ConfidenceBadge'), false);
  assert.equal(visionSrc.includes('Partial Reps Ignored'), false);
  assert.equal(visionSrc.includes('at high pose confidence'), false);
  assert.equal(visionSrc.includes('log_workout'), false);
});
