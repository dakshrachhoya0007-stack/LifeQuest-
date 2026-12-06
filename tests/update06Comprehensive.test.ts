import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  computeZeroBasedRpgAttributes,
  computeEffectiveStrength,
  computeStrengthAttackBonus,
  computeCharacterDisplayStats,
} from '../src/utils/combatDamageScaling.ts';
import {
  SKILL_LEVEL_XP_THRESHOLDS,
  DAILY_ATTRIBUTE_XP_CAPS,
  calculateSafeVerifiedActivityXp,
  computeAttributeProgress,
} from '../src/data/skillTreeData.ts';
import {
  CONSTELLATION_NODES,
  computeAuthoritativeSkillPointSources,
  computeCappedConstellationCombatBonuses,
} from '../src/data/constellationSkillTree.ts';
import {
  AetherMotionEngine,
  POSE_IDX,
  type PoseLandmark,
} from '../src/utils/aetherMotionEngine.ts';
import { computeWorkoutRewardMetrics } from '../src/utils/exerciseCounters.ts';
import { DUNGEON_BOSS_HP_MULTIPLIER, computeDungeonBossMaxHp } from '../src/data/shadowDungeonData.ts';
import {
  createAetherVisionProofRegistry,
  issueLiveSessionToken,
  registerAetherVisionProofRoutes,
  signAetherVisionProof,
  verifyAetherVisionProof,
  verifyLiveMotionTelemetry,
} from '../server/aetherVisionProof.ts';
import { createWorkoutService } from '../server/workoutService.ts';
import { createDungeonService } from '../server/dungeonService.ts';
import { registerSkillTreeRoutes } from '../server/skillTreeService.ts';

function blankPose(): PoseLandmark[] {
  return Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.96 }));
}

function makeSquatPose(depth: number, farVis = 0.96): PoseLandmark[] {
  const p = blankPose();
  const hipY = 0.52 + depth * 0.16;
  const shoulderY = 0.28 + depth * 0.14;
  const kneeForward = depth * 0.14;
  p[POSE_IDX.NOSE] = { x: 0.5, y: shoulderY - 0.12, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.44, y: shoulderY, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.56, y: shoulderY, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_ELBOW] = { x: 0.4, y: shoulderY + 0.12, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: 0.6, y: shoulderY + 0.12, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.42, y: shoulderY + 0.2, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.58, y: shoulderY + 0.2, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_HIP] = { x: 0.45, y: hipY, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: hipY, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_KNEE] = { x: 0.45 + kneeForward, y: 0.72, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.55 + kneeForward, y: 0.72, z: 0, visibility: farVis };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.45, y: 0.92, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.55, y: 0.92, z: 0, visibility: farVis };
  return p;
}

function makeLungePose(depth: number): PoseLandmark[] {
  const p = blankPose();
  const hipY = 0.52 + depth * 0.14;
  const shoulderY = 0.28 + depth * 0.14;
  p[POSE_IDX.NOSE] = { x: 0.5, y: shoulderY - 0.12, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.44, y: shoulderY, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.56, y: shoulderY, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ELBOW] = { x: 0.41, y: shoulderY + 0.12, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: 0.59, y: shoulderY + 0.12, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.43, y: shoulderY + 0.2, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.57, y: shoulderY + 0.2, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_HIP] = { x: 0.45, y: hipY, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: hipY, z: 0, visibility: 0.98 };
  // Back knee drops down/back while front knee drives strongly forward for clear <115 deg flexion + split stance
  p[POSE_IDX.LEFT_KNEE] = { x: 0.43 - depth * 0.14, y: 0.72 + depth * 0.08, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.57 + depth * 0.15, y: 0.71, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.42 - depth * 0.05, y: 0.92, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.57 + depth * 0.04, y: 0.92 - depth * 0.03, z: 0, visibility: 0.98 };
  return p;
}

function makeJumpingJackPose(open: number): PoseLandmark[] {
  const p = blankPose();
  p[POSE_IDX.NOSE] = { x: 0.5, y: 0.16, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.43, y: 0.29, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.57, y: 0.29, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ELBOW] = { x: 0.36 - open * 0.12, y: 0.38 - open * 0.24, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: 0.64 + open * 0.12, y: 0.38 - open * 0.24, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.35 - open * 0.08, y: 0.47 - open * 0.36, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.65 + open * 0.08, y: 0.47 - open * 0.36, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_HIP] = { x: 0.45, y: 0.56, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: 0.56, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_KNEE] = { x: 0.45 - open * 0.09, y: 0.74, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.55 + open * 0.09, y: 0.74, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.45 - open * 0.17, y: 0.92, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.55 + open * 0.17, y: 0.92, z: 0, visibility: 0.98 };
  return p;
}

function makeKneeRaisePose(raise: number): PoseLandmark[] {
  const p = blankPose();
  p[POSE_IDX.NOSE] = { x: 0.5, y: 0.16, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.44, y: 0.28, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.56, y: 0.28, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ELBOW] = { x: 0.4, y: 0.4, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: 0.6, y: 0.4, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.42, y: 0.5, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.58, y: 0.5, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_HIP] = { x: 0.45, y: 0.55, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: 0.55, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_KNEE] = { x: 0.45, y: 0.74 - raise * 0.22, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.55, y: 0.74, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.45, y: 0.92 - raise * 0.2, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.55, y: 0.92, z: 0, visibility: 0.98 };
  return p;
}

function makeBicepCurlPose(curl: number): PoseLandmark[] {
  const p = blankPose();
  p[POSE_IDX.NOSE] = { x: 0.5, y: 0.16, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.43, y: 0.28, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.57, y: 0.28, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ELBOW] = { x: 0.41, y: 0.43, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: 0.59, y: 0.43, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.41 + curl * 0.02, y: 0.57 - curl * 0.27, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.59 - curl * 0.02, y: 0.57 - curl * 0.27, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_HIP] = { x: 0.45, y: 0.56, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: 0.56, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_KNEE] = { x: 0.45, y: 0.75, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.55, y: 0.75, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.45, y: 0.93, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.55, y: 0.93, z: 0, visibility: 0.98 };
  return p;
}

function makePlankPose(): PoseLandmark[] {
  const p = blankPose();
  p[POSE_IDX.NOSE] = { x: 0.2, y: 0.62, z: 0, visibility: 0.98 };
  p[POSE_IDX.LEFT_SHOULDER] = { x: 0.28, y: 0.64, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_SHOULDER] = { x: 0.29, y: 0.65, z: 0, visibility: 0.8 };
  p[POSE_IDX.LEFT_ELBOW] = { x: 0.28, y: 0.77, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ELBOW] = { x: 0.29, y: 0.77, z: 0, visibility: 0.8 };
  p[POSE_IDX.LEFT_WRIST] = { x: 0.22, y: 0.82, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_WRIST] = { x: 0.23, y: 0.82, z: 0, visibility: 0.8 };
  p[POSE_IDX.LEFT_HIP] = { x: 0.54, y: 0.68, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_HIP] = { x: 0.55, y: 0.69, z: 0, visibility: 0.8 };
  p[POSE_IDX.LEFT_KNEE] = { x: 0.73, y: 0.72, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_KNEE] = { x: 0.74, y: 0.73, z: 0, visibility: 0.8 };
  p[POSE_IDX.LEFT_ANKLE] = { x: 0.9, y: 0.75, z: 0, visibility: 0.98 };
  p[POSE_IDX.RIGHT_ANKLE] = { x: 0.91, y: 0.76, z: 0, visibility: 0.8 };
  return p;
}

function withLocalAuthEnv<T>(fn: () => Promise<T>): Promise<T> {
  const prevUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  const prevSrvUrl = process.env.SUPABASE_URL;
  const prevSrvKey = process.env.SUPABASE_ANON_KEY;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;

  return fn().finally(() => {
    if (prevUrl !== undefined) process.env.VITE_SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    if (prevSrvUrl !== undefined) process.env.SUPABASE_URL = prevSrvUrl;
    if (prevSrvKey !== undefined) process.env.SUPABASE_ANON_KEY = prevSrvKey;
  });
}

test('Update 06 Part 1: Brand-new accounts initialize ALL primary RPG attributes strictly at 0 while preserving existing player progression', async () => {
  for (const heroId of ['warrior', 'shadowblade', 'arcane_mage', 'paladin', 'ranger', 'fallen_knight']) {
    const freshAttrs = computeZeroBasedRpgAttributes({
      heroId,
      level: 1,
      currentStreak: 0,
      totalWorkoutsCompleted: 0,
      totalVerifiedReps: 0,
      totalBossesDefeated: 0,
      waterGlasses: 0,
      fitnessSessions: [],
      meals: [],
      claimedPeriodHabitsCount: 0,
      claimedMindfulnessHabitsCount: 0,
      claimedRecoveryHabitsCount: 0,
      claimedQuestsCount: 0,
      reclaimHonorClaimed: false,
      discoveredBossWeaknessesCount: 0,
    });
    assert.deepEqual(freshAttrs, {
      strength: 0,
      discipline: 0,
      intelligence: 0,
      vitality: 0,
      agility: 0,
      resilience: 0,
    });
  }

  // Starter habits must start at 0 streak & uncompleted so Discipline/Resilience start at 0
  const initialDataSrc = fs.readFileSync(path.resolve('src/data/initialData.ts'), 'utf8');
  assert.equal(initialDataSrc.includes('completedToday: true'), false);
  assert.equal(/INITIAL_HABITS[\s\S]*?streak:\s*[1-9]/.test(initialDataSrc), false);

  // GameContext waterGlasses initial state starts at 0
  const gameContextSrc = fs.readFileSync(path.resolve('src/context/GameContext.tsx'), 'utf8');
  assert.equal(gameContextSrc.includes('waterGlasses: 4'), false);
  assert.equal(gameContextSrc.includes('computeZeroBasedRpgAttributes'), true);

  // Existing veteran progression remains completely intact
  const veteranAttrs = computeZeroBasedRpgAttributes({
    heroId: 'fallen_knight',
    level: 12,
    currentStreak: 6,
    totalWorkoutsCompleted: 10,
    totalVerifiedReps: 200,
    totalBossesDefeated: 3,
    waterGlasses: 8,
    fitnessSessions: [
      { exerciseType: 'squat', repetitions: 40, timestamp: '2026-12-01T10:00:00Z', verifiedWithAetherVision: true },
      { exerciseType: 'pushup', repetitions: 35, timestamp: '2026-12-01T14:00:00Z', verifiedWithAetherVision: true },
      { exerciseType: 'running', repetitions: 0, timestamp: '2026-12-02T09:00:00Z', verifiedWithAetherVision: true },
    ],
    meals: [{ nutritionEstimate: { isImageEstimate: true } }],
    claimedPeriodHabitsCount: 4,
    claimedMindfulnessHabitsCount: 2,
    claimedRecoveryHabitsCount: 3,
    claimedQuestsCount: 5,
    reclaimHonorClaimed: true,
    discoveredBossWeaknessesCount: 2,
  });
  assert.ok(veteranAttrs.strength >= 10);
  assert.ok(veteranAttrs.discipline >= 20);
  assert.ok(veteranAttrs.intelligence >= 10);
  assert.ok(veteranAttrs.vitality >= 10);
  assert.ok(veteranAttrs.agility >= 7);
  assert.ok(veteranAttrs.resilience >= 25);

  // Dungeon service permits zero-resilience / zero-vitality new players to start Floor 1
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-u06-dgn-'));
    const svc = createDungeonService(tmpDir, { getVerifiedStrength: () => 0 });
    const app = express();
    app.use(express.json());
    svc.registerRoutes(app);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/dungeons/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'fresh-u06' },
        body: JSON.stringify({
          targetLevel: 1,
          difficulty: 'normal',
          timezone: 'UTC',
          playerStats: { strength: 0, agility: 0, intelligence: 0, vitality: 0, discipline: 0, resilience: 0 },
        }),
      }).then(r => r.json());
      assert.equal(res.success, true);
      assert.equal(res.activeEncounter.bossMaxHp, 100);
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Update 06 Part 2: Skill Tree XP thresholds smoothed, Tier 4 SP cost lowered to 1, and combat buffs strictly capped', async () => {
  assert.deepEqual([...SKILL_LEVEL_XP_THRESHOLDS], [0, 80, 190, 330, 500, 720, 980, 1280, 1640, 2060]);
  assert.equal(DAILY_ATTRIBUTE_XP_CAPS.strength, 64);

  const strGain = calculateSafeVerifiedActivityXp(
    'strength_workout',
    { durationMinutes: 20, repetitions: 30, verifiedWithAetherVision: true, streak: 5 },
    0
  );
  assert.ok(strGain.xpAwarded >= 18 && strGain.xpAwarded <= 22);

  // Rebalanced economy: repeatable activities earn Attribute XP & levels (to unlock gates), NOT free Skill Points
  const spSummary = computeAuthoritativeSkillPointSources({
    attributes: {
      strength: computeAttributeProgress('strength', 100, 4, 20, null),
      endurance: computeAttributeProgress('endurance', 0, 0, 0, null),
      discipline: computeAttributeProgress('discipline', 0, 0, 0, null),
      focus: computeAttributeProgress('focus', 0, 0, 0, null),
      resilience: computeAttributeProgress('resilience', 0, 0, 0, null),
      vitality: computeAttributeProgress('vitality', 0, 0, 0, null),
    },
    claimedMilestonesCount: 0,
    verifiedExternalBonusCount: 0,
  });
  assert.equal(spSummary.breakdown.verifiedActivities, 0);
  assert.equal(spSummary.earnedSkillPoints, 3); // 3 base awakening SP; extra SP acquired via Gold Exchange

  // Tier 4 nodes cost 1 SP (down from 2)
  const tier4Nodes = CONSTELLATION_NODES.filter(n => n.tier === 4);
  assert.equal(tier4Nodes.length, 8);
  for (const n of tier4Nodes) {
    assert.equal(n.pointCostPerLevel, 1, `Expected Tier 4 node ${n.id} cost to be 1 SP`);
  }

  // Maxed Constellation combat buffs remain strictly capped (zero power creep)
  const maxedLevels = Object.fromEntries(CONSTELLATION_NODES.map(n => [n.id, n.maxLevel]));
  const capped = computeCappedConstellationCombatBonuses({ nodeLevels: maxedLevels });
  assert.ok(capped.attackPowerBonus <= 16);
  assert.ok(capped.critChanceBonus <= 0.06);
  assert.ok(capped.defenseMitigationBonus <= 0.06);
  assert.ok(capped.maxHpBonus <= 80);
  assert.ok(capped.staminaRegenMultBonus <= 0.14);

  // Server constellation state confirms repeatable activities advance Attribute XP without minting infinite SP
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-u06-st-'));
    const app = express();
    app.use(express.json());
    registerSkillTreeRoutes(app, tmpDir);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    try {
      for (let i = 0; i < 4; i++) {
        await fetch(`http://127.0.0.1:${port}/api/skill-tree/award-activity`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'skill-u06' },
          body: JSON.stringify({
            activityType: 'strength_workout',
            idempotencyKey: `st-u06-${i}`,
            metadata: { durationMinutes: 18, repetitions: 25, verifiedWithAetherVision: true },
          }),
        });
      }
      const st = await fetch(`http://127.0.0.1:${port}/api/skill-tree/state`, {
        headers: { 'x-lifequest-user-id': 'skill-u06' },
      }).then(r => r.json());
      assert.equal(st.state.constellation.pointSourcesBreakdown.verifiedActivities, 0);
      assert.equal(st.state.constellation.earnedSkillPoints, 3);
      assert.ok(st.state.attributes.strength.xp >= 60);
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Update 06 Part 3: Aither Vision tolerates slow ~3.4s cadence & dim lighting, emits structured repEvents, and rejects robotic oscillation', () => {
  // 1. Slow deliberate ~3.4s squat cadence in dim light with reduced far-side visibility
  const slowSquat = new AetherMotionEngine({ targetExercise: 'squat' });
  let t = 0;
  let out = slowSquat.processPoseFrame(makeSquatPose(0, 0.25), t, { lightingQuality: 'dim' });
  for (let i = 0; i < 6; i++) {
    t += 120;
    out = slowSquat.processPoseFrame(makeSquatPose(0, 0.25), t, { lightingQuality: 'dim' });
  }
  const slowCurve = [0.25, 0.5, 0.78, 0.92, 0.92, 0.7, 0.35, 0, 0];
  for (const d of slowCurve) {
    t += 380; // 9 * 380ms = ~3.42s full rep cycle
    out = slowSquat.processPoseFrame(makeSquatPose(d, 0.25), t, { lightingQuality: 'dim' });
  }
  assert.equal(out.repCount, 1);
  assert.equal(out.repEvents.length, 1);
  assert.equal(out.repEvents[0].exercise, 'squat');
  assert.ok(out.repEvents[0].cycleDurationMs >= 2000 && out.repEvents[0].cycleDurationMs <= 4500);

  // 2. Remaining protocols (lunge, jumping_jack, knee_raise, bicep_curl, plank) emit structured events / plank hold units
  const exerciseChecks: Array<{
    ex: 'lunge' | 'jumping_jack' | 'knee_raise' | 'bicep_curl';
    make: (v: number) => PoseLandmark[];
  }> = [
    { ex: 'lunge', make: makeLungePose },
    { ex: 'jumping_jack', make: makeJumpingJackPose },
    { ex: 'knee_raise', make: makeKneeRaisePose },
    { ex: 'bicep_curl', make: makeBicepCurlPose },
  ];
  for (const item of exerciseChecks) {
    const eng = new AetherMotionEngine({ targetExercise: item.ex });
    let ct = 0;
    for (let i = 0; i < 6; i++) {
      ct += 80;
      eng.processPoseFrame(item.make(0), ct);
    }
    for (let rep = 0; rep < 2; rep++) {
      for (const v of [0.3, 0.75, 1, 1, 0.5, 0, 0]) {
        ct += 120;
        out = eng.processPoseFrame(item.make(v), ct);
      }
    }
    assert.ok(out.repCount >= 1, `Expected ${item.ex} to register >=1 rep`);
    assert.ok(out.repEvents.some(ev => ev.exercise === item.ex), `Expected repEvent for ${item.ex}`);
  }

  // Plank hold >= 5s emits 1 endurance hold event
  const plankEng = new AetherMotionEngine({ targetExercise: 'plank' });
  let pt = 0;
  let plankOut = plankEng.processPoseFrame(makePlankPose(), pt);
  for (let i = 0; i < 60; i++) {
    pt += 100;
    plankOut = plankEng.processPoseFrame(makePlankPose(), pt);
  }
  assert.ok(plankOut.holdSeconds >= 5);
  assert.ok(plankOut.repEvents.length >= 1);

  // 3. Anti-exploit still rejects robotic <240ms oscillation
  const botEng = new AetherMotionEngine({ targetExercise: 'squat' });
  let bt = 0;
  for (let i = 0; i < 8; i++) {
    bt += 60;
    botEng.processPoseFrame(makeSquatPose(0), bt);
  }
  let botOut = botEng.getSnapshot();
  for (let c = 0; c < 12; c++) {
    for (const v of [0, 1, 0]) {
      bt += 35;
      botOut = botEng.processPoseFrame(makeSquatPose(v), bt);
    }
  }
  assert.equal(botOut.repCount, 0);
});

test('Update 06 Part 4 & 5: Repetition-count tampering eliminated across UI & backend, proof replay blocked, and moderate reward boost enforced', async () => {
  // UI source lock check: zero editable number inputs for reps or duration on verified capture views
  const visionViewSrc = fs.readFileSync(path.resolve('src/components/VisionTraining/VisionTrainingView.tsx'), 'utf8');
  const aetherViewSrc = fs.readFileSync(path.resolve('src/components/AetherVision/AetherVisionView.tsx'), 'utf8');
  assert.equal(visionViewSrc.includes('type="number"'), false);
  assert.equal(aetherViewSrc.includes('type="number"'), false);
  assert.equal(visionViewSrc.includes('Locked by AI'), true);
  assert.equal(visionViewSrc.includes('Locked by Pose AI'), true);
  assert.equal(aetherViewSrc.includes('isSandboxDemo'), true);

  // Moderate reward curve check
  const m = computeWorkoutRewardMetrics({ durationMinutes: 10, repetitions: 20, verifiedWithAetherVision: true });
  assert.equal(m.xpAwarded, 84);
  assert.equal(m.goldAwarded, 40);
  assert.equal(m.aetherPointsAwarded, 25);
  const maxM = computeWorkoutRewardMetrics({ durationMinutes: 90, repetitions: 200, verifiedWithAetherVision: true });
  assert.equal(maxM.xpAwarded, 140);
  assert.equal(maxM.goldAwarded, 55);
  assert.equal(maxM.aetherPointsAwarded, 30);

  // Live telemetry strictly derives reps from structured repEvents (ignores inflated repCount scalar)
  const now = Date.now();
  const tok = issueLiveSessionToken({ userId: 'u-sec', protocol: 'squat', issuedAtMs: now - 30_000 });
  const twoEvents = [
    { exercise: 'squat' as const, startedAtMs: 1000, peakAtMs: 1600, completedAtMs: 2200, cycleDurationMs: 1200 },
    { exercise: 'squat' as const, startedAtMs: 3000, peakAtMs: 3600, completedAtMs: 4200, cycleDurationMs: 1200 },
  ];
  const inflatedScalar = verifyLiveMotionTelemetry({
    exerciseType: 'squat',
    repCount: 999,
    holdSeconds: 0,
    durationSec: 30,
    trackedFrames: 50,
    liveSessionToken: tok.liveSessionToken,
    expectedUserId: 'u-sec',
    repEvents: twoEvents,
    serverNowMs: now,
  });
  assert.equal(inflatedScalar.ok, true);
  assert.equal(inflatedScalar.normalizedReps, 2, 'Server must ignore manipulated repCount scalar and use verified repEvents count');

  // Strict rep equality on signed visionProof (even lowering reps or inflating 1 rep fails)
  const proof = signAetherVisionProof({
    userId: 'u-sec',
    source: 'live_camera',
    exerciseType: 'squat',
    reps: 10,
    durationMinutes: 3,
  });
  assert.equal(
    verifyAetherVisionProof({ proof, userId: 'u-sec', exerciseType: 'squat', repetitions: 11, durationMinutes: 3 }).ok,
    false
  );
  assert.equal(
    verifyAetherVisionProof({ proof, userId: 'u-sec', exerciseType: 'squat', repetitions: 9, durationMinutes: 3 }).ok,
    false
  );

  // Single-use jti proof replay protection persists across service restart
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-u06-sec-'));
  try {
    const reg = createAetherVisionProofRegistry(tmpDir);
    const svc1 = createWorkoutService(tmpDir, { consumeVisionProofJti: reg.consumeJti });

    const r1 = await svc1.logWorkoutForUser({
      userId: 'u-sec',
      exerciseType: 'squat',
      exerciseName: 'Squats',
      durationMinutes: 3,
      repetitions: 10,
      verifiedWithAetherVision: true,
      visionProof: proof,
      idempotencyKey: 'key-1',
      timezone: 'UTC',
    });
    assert.equal(r1.success, true);

    const reg2 = createAetherVisionProofRegistry(tmpDir);
    const svc2 = createWorkoutService(tmpDir, { consumeVisionProofJti: reg2.consumeJti });
    const replay = await svc2.logWorkoutForUser({
      userId: 'u-sec',
      exerciseType: 'squat',
      exerciseName: 'Squats',
      durationMinutes: 3,
      repetitions: 10,
      verifiedWithAetherVision: true,
      visionProof: proof,
      idempotencyKey: 'key-2-replay',
      timezone: 'UTC',
    });
    assert.equal(replay.success, false);
    assert.equal(replay.status, 409);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Update 06 Part 6: Diminishing Strength-to-Attack combat scaling, capped buff totals & untouched 8.36x Dungeon Boss HP', () => {
  // Effective Strength applies diminishing returns: 1.0x (0..15), 0.5x (16..40), 0.25x (41+), capped at 40
  assert.equal(computeEffectiveStrength(0), 0);
  assert.equal(computeEffectiveStrength(10), 10);
  assert.equal(computeEffectiveStrength(25), 20); // 15 + 10*0.5
  assert.equal(computeEffectiveStrength(60), 32.5); // 15 + 25*0.5 + 20*0.25
  assert.equal(computeEffectiveStrength(500), 40); // soft cap 40

  assert.equal(computeStrengthAttackBonus(0), 0);
  assert.equal(computeStrengthAttackBonus(10), 3.8);
  assert.ok(computeStrengthAttackBonus(60) < 13);

  // Display stats strictly enforce +35% attack/defense buff caps and +50% total crit cap
  const extremeStats = computeCharacterDisplayStats({
    rpgAttributes: { strength: 80, discipline: 40, intelligence: 40, vitality: 40, agility: 200, resilience: 40 },
    activeBuffs: [
      { id: 'b1', name: 'A1', description: '', rarity: 'Rare', unlockRequirement: '', earnedSource: '', durationBattles: 1, iconName: 'Flame', usesRemaining: 1, active: true, effectType: 'attack', effectValue: 90 },
      { id: 'b2', name: 'D1', description: '', rarity: 'Rare', unlockRequirement: '', earnedSource: '', durationBattles: 1, iconName: 'Shield', usesRemaining: 1, active: true, effectType: 'defense', effectValue: 90 },
      { id: 'b3', name: 'C1', description: '', rarity: 'Rare', unlockRequirement: '', earnedSource: '', durationBattles: 1, iconName: 'Sparkles', usesRemaining: 1, active: true, effectType: 'crit', effectValue: 90 },
    ],
  });
  assert.equal(extremeStats.totalAttack, Math.round(extremeStats.rawAttack * 1.35));
  assert.equal(extremeStats.totalDefense, Math.round(extremeStats.rawDefense * 1.35));
  assert.equal(extremeStats.critPercent, 50);

  // 8.36x Dungeon Boss HP scaling strictly untouched
  assert.equal(DUNGEON_BOSS_HP_MULTIPLIER, 8.36);
  assert.equal(computeDungeonBossMaxHp(1, 'normal'), 100);
  assert.equal(computeDungeonBossMaxHp(2, 'normal'), 836);
  assert.equal(computeDungeonBossMaxHp(3, 'normal'), 6988.96);
});
