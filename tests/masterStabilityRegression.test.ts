import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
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
import { createRivalService } from '../server/rivalService.ts';
import { createAiMentorService } from '../server/aiMentorService.ts';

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

async function startTempServer(configure: (app: express.Express) => void) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  configure(app);
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>(resolve => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

test('Master Stability 1: Brand new accounts start at 0 Strength, Floor 1 unlocked, Floor 2 locked against client spoofing', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-ms-fresh-'));
    const workoutSvc = createWorkoutService(tmpDir);
    const dungeonSvc = createDungeonService(tmpDir, {
      getVerifiedStrength: uid => workoutSvc.getUserWorkoutMetricsSync(uid).verifiedStrength,
    });
    const srv = await startTempServer(app => {
      workoutSvc.registerRoutes(app);
      dungeonSvc.registerRoutes(app);
    });

    try {
      const headers = { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'brand-new-player-x' };
      const st = await fetch(`${srv.baseUrl}/api/dungeons/state?timezone=UTC`, { headers }).then(r => r.json());
      assert.equal(st.playerStrength, 0);
      assert.equal(st.dungeonLevel, 1);
      assert.equal(st.highestClearedLevel, 0);

      const floor2Attempt = await fetch(`${srv.baseUrl}/api/dungeons/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetLevel: 2,
          difficulty: 'normal',
          timezone: 'UTC',
          playerStats: { strength: 9999, level: 99 },
        }),
      });
      assert.equal(floor2Attempt.status, 403);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Master Stability 2: Vision proof rejects still images, demo mode, low frames, forged tokens, and cross-user proofs', async () => {
  const sampleNow = Date.now();
  const sampleSession = issueLiveSessionToken({
    userId: 'user-a',
    protocol: 'squat',
    issuedAtMs: sampleNow - 40_000,
  });
  const makeRepEvents = (exercise: string, count: number) =>
    Array.from({ length: count }, (_, idx) => ({
      exercise: exercise as any,
      startedAtMs: idx * 1400,
      peakAtMs: idx * 1400 + 550,
      completedAtMs: idx * 1400 + 1150,
      cycleDurationMs: 1150,
    }));

  // Unit checks on telemetry and signature verification
  const demoCheck = verifyLiveMotionTelemetry({
    exerciseType: 'squat',
    repCount: 15,
    holdSeconds: 0,
    durationSec: 30,
    trackedFrames: 40,
    isSandboxDemo: true,
    liveSessionToken: sampleSession.liveSessionToken,
    repEvents: makeRepEvents('squat', 15),
    serverNowMs: sampleNow,
  });
  assert.equal(demoCheck.ok, false);

  const lowFrameCheck = verifyLiveMotionTelemetry({
    exerciseType: 'squat',
    repCount: 10,
    holdSeconds: 0,
    durationSec: 20,
    trackedFrames: 4,
    isSandboxDemo: false,
    liveSessionToken: sampleSession.liveSessionToken,
    repEvents: makeRepEvents('squat', 10),
    serverNowMs: sampleNow,
  });
  assert.equal(lowFrameCheck.ok, false);

  const missingTokenCheck = verifyLiveMotionTelemetry({
    exerciseType: 'squat',
    repCount: 10,
    holdSeconds: 0,
    durationSec: 20,
    trackedFrames: 40,
    isSandboxDemo: false,
    repEvents: makeRepEvents('squat', 10),
    serverNowMs: sampleNow,
  });
  assert.equal(missingTokenCheck.ok, false);

  const signed = signAetherVisionProof({
    userId: 'user-a',
    source: 'video',
    exerciseType: 'squat',
    reps: 10,
    durationMinutes: 5,
  });
  assert.equal(
    verifyAetherVisionProof({
      proof: signed,
      userId: 'user-a',
      exerciseType: 'squat',
      repetitions: 10,
      durationMinutes: 5,
    }).ok,
    true
  );
  // Cross-user replay fails
  assert.equal(
    verifyAetherVisionProof({
      proof: signed,
      userId: 'user-b',
      exerciseType: 'squat',
      repetitions: 10,
      durationMinutes: 5,
    }).ok,
    false
  );
  // Inflated rep tampering fails
  assert.equal(
    verifyAetherVisionProof({
      proof: signed,
      userId: 'user-a',
      exerciseType: 'squat',
      repetitions: 80,
      durationMinutes: 5,
    }).ok,
    false
  );

  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-ms-vision-'));
    const proofRegistry = createAetherVisionProofRegistry(tmpDir);
    let fakeNow = Date.now();
    const workoutSvc = createWorkoutService(tmpDir, {
      consumeVisionProofJti: proofRegistry.consumeJti,
    });
    const srv = await startTempServer(app => {
      registerAetherVisionProofRoutes(app, proofRegistry, { nowProvider: () => fakeNow });
      workoutSvc.registerRoutes(app);
    });

    try {
      const headers = { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'vision-player-1' };

      // Missing proof -> 400
      const noProofRes = await fetch(`${srv.baseUrl}/api/workouts/log`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          exerciseType: 'squat',
          exerciseName: 'Squats',
          durationMinutes: 10,
          repetitions: 20,
          verifiedWithAetherVision: true,
          idempotencyKey: 'no-proof-1',
        }),
      });
      assert.equal(noProofRes.status, 400);

      // Start authoritative live camera session token on server
      const startRes = await fetch(`${srv.baseUrl}/api/vision/live-session/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ protocol: 'squat' }),
      }).then(r => r.json());
      assert.equal(startRes.success, true);
      assert.ok(typeof startRes.liveSessionToken === 'string');

      // Ending immediately before minimum server elapsed window -> 400
      const tooFastRes = await fetch(`${srv.baseUrl}/api/vision/verify-live-session`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          exerciseType: 'squat',
          repCount: 15,
          holdSeconds: 0,
          durationSec: 30,
          trackedFrames: 36,
          isSandboxDemo: false,
          liveSessionToken: startRes.liveSessionToken,
          repEvents: makeRepEvents('squat', 15),
        }),
      });
      assert.equal(tooFastRes.status, 400);

      // Advance mock server clock by 32s for realistic workout session elapsed time
      fakeNow += 32_000;

      // Demo live session request -> 400
      const demoProofRes = await fetch(`${srv.baseUrl}/api/vision/verify-live-session`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          exerciseType: 'squat',
          repCount: 12,
          holdSeconds: 0,
          durationSec: 25,
          trackedFrames: 30,
          isSandboxDemo: true,
          liveSessionToken: startRes.liveSessionToken,
          repEvents: makeRepEvents('squat', 12),
        }),
      });
      assert.equal(demoProofRes.status, 400);

      // Genuine live session -> signs token -> logs XP and deduplicates replay
      const validProof = await fetch(`${srv.baseUrl}/api/vision/verify-live-session`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          exerciseType: 'squat',
          repCount: 15,
          holdSeconds: 0,
          durationSec: 30,
          trackedFrames: 36,
          isSandboxDemo: false,
          confidence: 90,
          liveSessionToken: startRes.liveSessionToken,
          repEvents: makeRepEvents('squat', 15),
        }),
      }).then(r => r.json());
      assert.equal(validProof.success, true);
      assert.ok(typeof validProof.visionProof === 'string' && validProof.visionProof.includes('.'));

      const log1 = await fetch(`${srv.baseUrl}/api/workouts/log`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          exerciseType: 'squat',
          exerciseName: 'Squats',
          durationMinutes: 1,
          repetitions: 15,
          verifiedWithAetherVision: true,
          visionProof: validProof.visionProof,
          idempotencyKey: 'valid-live-1',
          timezone: 'UTC',
        }),
      }).then(r => r.json());
      assert.equal(log1.success, true);
      assert.equal(log1.deduplicated, false);
      assert.ok(log1.session.xp_awarded > 0);
      assert.ok(log1.session.gold_awarded > 0);

      const dup = await fetch(`${srv.baseUrl}/api/workouts/log`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          exerciseType: 'squat',
          exerciseName: 'Squats',
          durationMinutes: 1,
          repetitions: 15,
          verifiedWithAetherVision: true,
          visionProof: validProof.visionProof,
          idempotencyKey: 'valid-live-1',
          timezone: 'UTC',
        }),
      }).then(r => r.json());
      assert.equal(dup.deduplicated, true);

      // Single-use jti replay with a different idempotencyKey must fail with 409
      const jtiReplay = await fetch(`${srv.baseUrl}/api/workouts/log`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          exerciseType: 'squat',
          exerciseName: 'Squats',
          durationMinutes: 1,
          repetitions: 15,
          verifiedWithAetherVision: true,
          visionProof: validProof.visionProof,
          idempotencyKey: 'valid-live-replay-exploit',
          timezone: 'UTC',
        }),
      });
      assert.equal(jtiReplay.status, 409);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Master Stability 3: Dungeon encounter/loadout survives service restart and SQL migration enforces deterministic idempotency', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-ms-dungeon-persist-'));
    const headers = { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'dungeon-persist-hero' };

    const svc1 = createDungeonService(tmpDir);
    const srv1 = await startTempServer(app => svc1.registerRoutes(app));
    let encounterId = '';
    try {
      // Locked weapon rejected cleanly with 403
      const lockedEquip = await fetch(`${srv1.baseUrl}/api/dungeons/equip`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ weaponId: 'dusk_katana' }),
      });
      assert.equal(lockedEquip.status, 403);

      const equipRes = await fetch(`${srv1.baseUrl}/api/dungeons/equip`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ weaponId: 'shadow_gauntlets', armorId: 'initiate_shroud' }),
      }).then(r => r.json());
      assert.equal(equipRes.equippedWeaponId, 'shadow_gauntlets');

      const startRes = await fetch(`${srv1.baseUrl}/api/dungeons/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetLevel: 1, difficulty: 'hard', timezone: 'UTC' }),
      }).then(r => r.json());
      assert.equal(startRes.activeEncounter.difficultyTier, 'hard');
      encounterId = startRes.activeEncounter.encounterId;
      await fetch(`${srv1.baseUrl}/api/dungeons/progress`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ encounterId, playerHp: 77, timezone: 'UTC' }),
      });
    } finally {
      await srv1.close();
    }

    // Boot fresh dungeonService simulating server restart
    const svc2 = createDungeonService(tmpDir);
    const srv2 = await startTempServer(app => svc2.registerRoutes(app));
    try {
      const restored = await fetch(`${srv2.baseUrl}/api/dungeons/state?timezone=UTC`, { headers }).then(r =>
        r.json()
      );
      assert.equal(restored.difficultyTier, 'hard');
      assert.equal(restored.equippedWeaponId, 'shadow_gauntlets');
      assert.equal(restored.activeEncounter?.encounterId, encounterId);
      assert.equal(restored.activeEncounter?.playerHp, 77);
    } finally {
      await srv2.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  const sql = fs.readFileSync(
    path.resolve('supabase/migrations/20261207_master_stability_repairs.sql'),
    'utf8'
  );
  assert.ok(sql.includes("md5('dungeon_victory:' || v_uid::text || ':' || v_key)::uuid"));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.rpc_get_dungeon_state'));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.rpc_save_dungeon_progress'));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.rpc_log_workout'));
  const sqlNoComments = sql.replace(/--.*$/gm, '');
  assert.equal(/\bnexora\b/i.test(sqlNoComments), false);
});

test('Master Stability 4: Skill Tree reconciles both canonical and legacy fields idempotently & SkillDetailPanel checks requirementsMet', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-ms-skilltree-'));
    const srv = await startTempServer(app => registerSkillTreeRoutes(app, tmpDir));
    try {
      const headers = { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'skill-hero-1' };
      const res1 = await fetch(`${srv.baseUrl}/api/skill-tree/reconcile`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          timezone: 'UTC',
          workouts: [
            {
              id: 'wk-canon-1',
              exerciseName: 'Push-ups',
              exerciseType: 'pushup',
              repetitions: 20,
              durationMinutes: 10,
              timestamp: '2026-12-01T10:00:00.000Z',
              verifiedWithAetherVision: true,
            },
            {
              id: 'wk-legacy-2',
              exerciseName: 'Running',
              exerciseType: 'running',
              reps: 0,
              durationMinutes: 25,
              date: '2026-12-02T10:00:00.000Z',
            },
          ],
          habits: [
            {
              id: 'hab-legacy-1',
              name: 'Morning Hydration',
              category: 'health',
              completedCount: 1,
              lastCompleted: '2026-12-02T07:00:00.000Z',
            },
          ],
        }),
      }).then(r => r.json());
      assert.equal(res1.success, true);
      assert.equal(res1.reconciledCount, 3);

      // Re-running reconcile is idempotent (0 new duplicates)
      const res2 = await fetch(`${srv.baseUrl}/api/skill-tree/reconcile`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          timezone: 'UTC',
          workouts: [
            {
              id: 'wk-canon-1',
              exerciseName: 'Push-ups',
              exerciseType: 'pushup',
              repetitions: 20,
              durationMinutes: 10,
              timestamp: '2026-12-01T10:00:00.000Z',
              verifiedWithAetherVision: true,
            },
          ],
          habits: [],
        }),
      }).then(r => r.json());
      assert.equal(res2.reconciledCount, 0);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  const panelSrc = fs.readFileSync(path.resolve('src/components/SkillTree/SkillDetailPanel.tsx'), 'utf8');
  assert.ok(panelSrc.includes('isUnlocked && evaluation.requirementsMet && evaluation.canAfford'));
});

test('Master Stability 5: Rivals Arena strictly matches real players only, validates turns/rewards, and blocks non-participants', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-ms-rivals-'));
    let nowMs = Date.now();
    const rivalSvc = createRivalService(tmpDir, { nowProvider: () => nowMs });
    const srv = await startTempServer(app => rivalSvc.registerRoutes(app));
    try {
      const p1Headers = { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'rival-p1' };
      const p2Headers = { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'rival-p2' };
      const p3Headers = { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'rival-intruder' };

      // Single player waits in queue (no fake AI opponent)
      const j1 = await fetch(`${srv.baseUrl}/api/rivals/quick-match/join`, {
        method: 'POST',
        headers: p1Headers,
        body: JSON.stringify({ username: 'PlayerOne', characterClass: 'Warrior', level: 10 }),
      }).then(r => r.json());
      assert.equal(j1.success, true);
      assert.equal(j1.matched, false);

      // Second real player joins -> matched cleanly
      const j2 = await fetch(`${srv.baseUrl}/api/rivals/quick-match/join`, {
        method: 'POST',
        headers: p2Headers,
        body: JSON.stringify({ username: 'PlayerTwo', characterClass: 'Rogue', level: 11 }),
      }).then(r => r.json());
      assert.equal(j2.success, true);
      assert.equal(j2.matched, true);
      const battleId = j2.battle.id;
      assert.ok(battleId);

      // Intruder cannot read or interfere with battle
      const intruderRead = await fetch(`${srv.baseUrl}/api/rivals/battle/${battleId}`, {
        headers: p3Headers,
      });
      assert.equal(intruderRead.status, 403);

      // Both players ready -> enters countdown -> advance past countdown -> submit reps
      await fetch(`${srv.baseUrl}/api/rivals/ready`, {
        method: 'POST',
        headers: p1Headers,
        body: JSON.stringify({ battleId, ready: true }),
      });
      await fetch(`${srv.baseUrl}/api/rivals/ready`, {
        method: 'POST',
        headers: p2Headers,
        body: JSON.stringify({ battleId, ready: true }),
      });

      const earlyRep = await fetch(`${srv.baseUrl}/api/rivals/submit-reps`, {
        method: 'POST',
        headers: p1Headers,
        body: JSON.stringify({
          battleId,
          exerciseType: 'pushup',
          reps: 5,
          verificationMode: 'camera_pose',
          confidence: 0.92,
          clientEventId: 'rep-ev-early',
        }),
      });
      assert.equal(earlyRep.status, 400);

      nowMs += 6500;
      const repRes = await fetch(`${srv.baseUrl}/api/rivals/submit-reps`, {
        method: 'POST',
        headers: p1Headers,
        body: JSON.stringify({
          battleId,
          exerciseType: 'pushup',
          reps: 5,
          verificationMode: 'camera_pose',
          confidence: 0.92,
          clientEventId: 'rep-ev-1',
        }),
      }).then(r => r.json());
      assert.equal(repRes.success, true);
      assert.ok(Math.max(repRes.battle.player1.score, repRes.battle.player2.score) > 0);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Master Stability 6: AI endpoints fail honestly when Gemini is unconfigured (no fake fallback quests or advice)', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-ms-ai-'));
    const mentorSvc = createAiMentorService(tmpDir, {
      geminiModel: 'gemini-4-hydrogen',
      getGeminiClient: () => {
        const err = new Error('GEMINI_API_KEY is not configured');
        (err as any).statusCode = 503;
        throw err;
      },
      parseGeminiJson: <T>(txt: string | undefined) => JSON.parse(txt || '{}') as T,
    });
    const srv = await startTempServer(app => mentorSvc.registerRoutes(app));
    try {
      const res = await fetch(`${srv.baseUrl}/api/mentor/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'ai-hero-1' },
        body: JSON.stringify({ message: 'What should I train today?' }),
      });
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.success, false);
      assert.ok(String(body.error || '').length > 5);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  assert.equal(serverSrc.includes('buildAdaptiveFallbackDailyQuests'), false);
  assert.ok(serverSrc.includes('withAiTimeout('));
});

test('Master Stability 7: Auth checks, cross-user IDOR blocking, and zero server secrets in frontend src/', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-ms-auth-'));
    const workoutSvc = createWorkoutService(tmpDir);
    const dungeonSvc = createDungeonService(tmpDir);
    const rivalSvc = createRivalService(tmpDir);
    const srv = await startTempServer(app => {
      registerAetherVisionProofRoutes(app);
      workoutSvc.registerRoutes(app);
      dungeonSvc.registerRoutes(app);
      rivalSvc.registerRoutes(app);
      registerSkillTreeRoutes(app, tmpDir);
    });
    try {
      // Unauthenticated requests return 401
      for (const route of ['/api/workouts/state', '/api/dungeons/state', '/api/rivals/state']) {
        const r = await fetch(`${srv.baseUrl}${route}`);
        assert.equal(r.status, 401, `${route} should require caller auth`);
      }

      // Cross-user IDOR query (?userId=victim while authenticated as attacker) returns 403
      const idorRes = await fetch(`${srv.baseUrl}/api/workouts/state?userId=victim-id`, {
        headers: { 'x-lifequest-user-id': 'attacker-id' },
      });
      assert.equal(idorRes.status, 403);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // Ensure zero server-side secrets exist anywhere in frontend src/
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  };
  const files = walk(path.resolve('src'));
  for (const file of files) {
    const txt = fs.readFileSync(file, 'utf8');
    assert.equal(txt.includes('SUPABASE_SERVICE_ROLE_KEY'), false, `Secret leak in ${file}`);
    assert.equal(txt.includes('GEMINI_API_KEY'), false, `Secret leak in ${file}`);
    assert.equal(txt.includes('LIFEQUEST_ADMIN_KEY'), false, `Secret leak in ${file}`);
  }
});
