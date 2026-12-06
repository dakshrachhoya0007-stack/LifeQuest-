import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  applyPlayerXpProgression,
  computeTotalXp,
  getCumulativeXpForLevel,
  getXpRequiredForLevel,
  reconcileLoadedStatsProgression,
  shouldAcceptServerProfileUpdate,
} from '../src/utils/levelProgression.ts';
import { createWorkoutService } from '../server/workoutService.ts';
import { signAetherVisionProof } from '../server/aetherVisionProof.ts';
import { createQuestsClaimService } from '../server/questsClaimService.ts';

const ROOT = process.cwd();

function withLocalAuthEnv(fn: () => Promise<void>): Promise<void> {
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

test('computeTotalXp and getCumulativeXpForLevel match progressive curve and never downgrade', () => {
  assert.equal(getCumulativeXpForLevel(1), 0);
  assert.equal(getCumulativeXpForLevel(2), getXpRequiredForLevel(1));
  assert.equal(
    getCumulativeXpForLevel(4),
    getXpRequiredForLevel(1) + getXpRequiredForLevel(2) + getXpRequiredForLevel(3)
  );

  // Applying XP across level boundaries preserves exact total XP sum
  const step1 = applyPlayerXpProgression(1, 50, getXpRequiredForLevel(1), 160);
  assert.equal(step1.level, 2);
  assert.equal(step1.playerXP, 60);
  assert.equal(computeTotalXp(step1.level, step1.playerXP), 210);

  // Explicit higher database total_xp is never reduced
  assert.equal(computeTotalXp(2, 60, 999), 999);

  // reconcileLoadedStatsProgression computes totalXP and preserves higher threshold
  const reconciled = reconcileLoadedStatsProgression({
    level: 3,
    playerXP: 45,
    playerXPNextLevel: 5000,
    totalXP: 410,
  });
  assert.equal(reconciled.level, 3);
  assert.equal(reconciled.playerXP, 45);
  assert.equal(reconciled.playerXPNextLevel, 5000);
  assert.equal(
    reconciled.totalXP,
    Math.max(getCumulativeXpForLevel(3) + 45, 410)
  );
});

test('shouldAcceptServerProfileUpdate rejects stale timestamps, lower XP regressions, and cross-user overwrites', () => {
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';

  // Initial hydration succeeds
  const init = shouldAcceptServerProfileUpdate(
    {
      id: userA,
      level: 4,
      player_xp: 80,
      total_xp: getCumulativeXpForLevel(4) + 80,
      updated_at: '2026-11-30T10:00:00.000Z',
    },
    null,
    userA
  );
  assert.equal(init.accept, true);
  assert.ok(init.nextMarker);

  // Newer higher-XP profile update succeeds
  const newer = shouldAcceptServerProfileUpdate(
    {
      id: userA,
      level: 4,
      player_xp: 200,
      total_xp: getCumulativeXpForLevel(4) + 200,
      updated_at: '2026-11-30T10:05:00.000Z',
    },
    init.nextMarker,
    userA
  );
  assert.equal(newer.accept, true);
  assert.equal(newer.nextMarker?.playerXp, 200);

  // Out-of-order older updated_at payload is rejected
  const staleTs = shouldAcceptServerProfileUpdate(
    {
      id: userA,
      level: 4,
      player_xp: 220,
      total_xp: getCumulativeXpForLevel(4) + 220,
      updated_at: '2026-11-30T10:02:00.000Z',
    },
    newer.nextMarker,
    userA
  );
  assert.equal(staleTs.accept, false);
  assert.equal(staleTs.reason, 'stale_timestamp');

  // Same/later timestamp carrying stale lower total_xp (e.g. legacy sync overwrite) is rejected
  const staleLowerXp = shouldAcceptServerProfileUpdate(
    {
      id: userA,
      level: 4,
      player_xp: 80,
      total_xp: getCumulativeXpForLevel(4) + 80,
      updated_at: '2026-11-30T10:06:00.000Z',
    },
    newer.nextMarker,
    userA
  );
  assert.equal(staleLowerXp.accept, false);
  assert.equal(staleLowerXp.reason, 'stale_lower_xp');

  // Cross-user payload is rejected when expectedUserId differs
  const crossUser = shouldAcceptServerProfileUpdate(
    {
      id: userB,
      level: 10,
      player_xp: 50,
      total_xp: getCumulativeXpForLevel(10) + 50,
      updated_at: '2026-11-30T10:10:00.000Z',
    },
    newer.nextMarker,
    userA
  );
  assert.equal(crossUser.accept, false);
  assert.equal(crossUser.reason, 'user_mismatch');

  // Resetting marker on logout/login allows fresh hydration for userB
  const switched = shouldAcceptServerProfileUpdate(
    {
      id: userB,
      level: 2,
      player_xp: 15,
      total_xp: getCumulativeXpForLevel(2) + 15,
      updated_at: '2026-11-30T10:11:00.000Z',
    },
    null,
    userB
  );
  assert.equal(switched.accept, true);
  assert.equal(switched.nextMarker?.userId, userB);
});

test('workoutService enforces AI verification and idempotent XP/Gold persistence across restarts', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-xp-workout-'));
    try {
      let goldCredited = 0;
      const svc1 = createWorkoutService(tmpDir, {
        creditGold: async (_uid, amt) => {
          goldCredited += amt;
          return { wallet: { goldBalance: goldCredited } };
        },
      });

      // Unverified workout must never award XP
      const unverified = await svc1.logWorkoutForUser({
        userId: 'user-xp-1',
        exerciseType: 'squat',
        exerciseName: 'Air Squats',
        durationMinutes: 20,
        repetitions: 30,
        verifiedWithAetherVision: false,
      });
      assert.equal(unverified.success, false);
      assert.equal(goldCredited, 0);

      const squatProof = signAetherVisionProof({
        userId: 'user-xp-1',
        source: 'video',
        exerciseType: 'squat',
        reps: 30,
        durationMinutes: 20,
      });

      // First verified workout awards XP + Gold and writes ledger
      const first = await svc1.logWorkoutForUser({
        userId: 'user-xp-1',
        exerciseType: 'squat',
        exerciseName: 'Air Squats',
        durationMinutes: 20,
        repetitions: 30,
        verifiedWithAetherVision: true,
        visionProof: squatProof,
        idempotencyKey: 'wk-idem-001',
        timezone: 'UTC',
      });
      assert.equal(first.success, true);
      assert.equal((first as any).deduplicated, false);
      const awardedXp = (first as any).session.xp_awarded;
      const awardedGold = (first as any).session.gold_awarded;
      assert.ok(awardedXp > 0);
      assert.ok(awardedGold > 0);
      assert.equal(goldCredited, awardedGold);

      // Re-instantiating service (simulating reload/restart) deduplicates same idempotencyKey
      const svc2 = createWorkoutService(tmpDir, {
        creditGold: async (_uid, amt) => {
          goldCredited += amt;
          return { wallet: { goldBalance: goldCredited } };
        },
      });
      const dup = await svc2.logWorkoutForUser({
        userId: 'user-xp-1',
        exerciseType: 'squat',
        exerciseName: 'Air Squats',
        durationMinutes: 20,
        repetitions: 30,
        verifiedWithAetherVision: true,
        visionProof: squatProof,
        idempotencyKey: 'wk-idem-001',
        timezone: 'UTC',
      });
      assert.equal(dup.success, true);
      assert.equal((dup as any).deduplicated, true);
      assert.equal(goldCredited, awardedGold);

      // Replaying the same visionProof with a fresh idempotencyKey is rejected cleanly (409)
      const jtiReuse = await svc2.logWorkoutForUser({
        userId: 'user-xp-1',
        exerciseType: 'squat',
        exerciseName: 'Air Squats',
        durationMinutes: 20,
        repetitions: 30,
        verifiedWithAetherVision: true,
        visionProof: squatProof,
        idempotencyKey: 'wk-idem-002',
        timezone: 'UTC',
      });
      assert.equal(jtiReuse.success, false);
      assert.equal(jtiReuse.status, 409);

      const reloadedState = await svc2.getWorkoutStateForUser('user-xp-1', 'UTC');
      assert.equal(reloadedState.sessions.length, 1);
      assert.equal(reloadedState.sessions[0].xp_awarded, awardedXp);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('questsClaimService concurrent claims award reward once and block double credits', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-xp-quest-'));
    let goldCredited = 0;
    const service = createQuestsClaimService(tmpDir, {
      creditGold: async (_uid, amt) => {
        goldCredited += amt;
        return { wallet: { goldBalance: goldCredited } };
      },
    });

    const app = express();
    app.use(express.json());
    service.registerRoutes(app);

    const server = await new Promise<http.Server>(resolve => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      const headers = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'xp-concurrent-user',
      };

      const responses = await Promise.all([
        fetch(`${baseUrl}/api/quests/claim`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ questId: 'q-1', periodKey: '2026-11-30' }),
        }),
        fetch(`${baseUrl}/api/quests/claim`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ questId: 'q-1', periodKey: '2026-11-30' }),
        }),
        fetch(`${baseUrl}/api/quests/claim`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ questId: 'q-1', periodKey: '2026-11-30' }),
        }),
      ]);

      const statuses = responses.map(r => r.status).sort((a, b) => a - b);
      assert.deepEqual(statuses, [200, 409, 409]);
      assert.equal(goldCredited, 20);
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Client & service Supabase paths fail closed without temporary fallback XP or unscoped stats cache', () => {
  const backendSrc = fs.readFileSync(
    path.join(ROOT, 'src/services/unifiedBackendService.ts'),
    'utf8'
  );
  const logWorkoutBlock = backendSrc.slice(
    backendSrc.indexOf('export const logWorkoutServer'),
    backendSrc.indexOf('export const fetchWorkoutStateServer')
  );
  assert.ok(
    logWorkoutBlock.includes('if (getSupabase() && !res.schemaMissing)'),
    'logWorkoutServer must not silently fall back to Express JSON when Supabase is configured'
  );

  const gameCtxSrc = fs.readFileSync(
    path.join(ROOT, 'src/context/GameContext.tsx'),
    'utf8'
  );
  assert.match(
    gameCtxSrc,
    /useState<PlayerStats>\(\(\)\s*=>\s*\{\s*if\s*\(isSupabaseConfigured\(\)\)\s*\{\s*return INITIAL_PLAYER_STATS;\s*\}/,
    'Initial stats hydration must not read unscoped localStorage when Supabase is configured'
  );
  assert.match(
    gameCtxSrc,
    /if\s*\(isSupabaseConfigured\(\)\)\s*return;\s*localStorage\.setItem\(STORAGE_KEY_PREFIX\s*\+\s*'stats'/,
    'Stats persistence effect must not mirror authoritative Supabase stats to unscoped localStorage'
  );

  // Active 2D Shadow Combat Dungeon syncs victory rewards to Supabase and fails closed
  const clearDungeonBlock = gameCtxSrc.slice(
    gameCtxSrc.indexOf('const clearDungeonRoom = async'),
    gameCtxSrc.indexOf('const failDungeonEncounter = async')
  );
  assert.ok(clearDungeonBlock.includes('syncDungeonProgressToSupabaseServer'));
  assert.ok(clearDungeonBlock.includes('if (!syncRes.ok || !syncRes.data?.profile)'));

  // Community challenge syncs rewards to Supabase and fails closed
  const challengeBlock = gameCtxSrc.slice(
    gameCtxSrc.indexOf('const claimCommunityChallenge = async'),
    gameCtxSrc.indexOf('const refreshCardsState = async')
  );
  assert.ok(challengeBlock.includes("sourceType: 'community_challenge'"));
  assert.ok(challengeBlock.includes('if (!syncRes.ok || !syncRes.data?.profile)'));
});

test('SQL migration 20261130_z_permanent_xp_persistence enforces atomic idempotency, monotonic total_xp, and least privilege', () => {
  const sql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261130_z_permanent_xp_persistence.sql'),
    'utf8'
  );

  // Strictly non-destructive
  assert.equal(/\bTRUNCATE\b/i.test(sql), false);
  assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false);
  assert.equal(/\bDELETE\s+FROM\s+public\.profiles\b/i.test(sql), false);

  // Pre-mutation idempotency check and non-null UUID key in _credit_currencies
  assert.ok(sql.includes('FROM public.economy_transactions'));
  assert.ok(sql.includes('AND idempotency_key = p_idempotency_key'));
  assert.ok(sql.includes('COALESCE(p_idempotency_key, gen_random_uuid())'));
  assert.ok(sql.includes('total_xp = GREATEST(COALESCE(total_xp, 0) + GREATEST(0, v_final_xp), v_curve_total)'));

  // Dungeon reward cap matches Lv 1-100 Shadow Combat Dungeon formula instead of 450 XP clip
  const dungeonFn = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.rpc_sync_dungeon_state'),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.rpc_claim_external_activity_reward')
  );
  assert.ok(dungeonFn.includes('round(90 + v_lvl * 22)'));
  assert.equal(dungeonFn.includes('LEAST(450,'), false);
  assert.ok(dungeonFn.includes("md5('dungeon_victory:'"));

  // Every RPC passing through _credit_currencies supplies deterministic UUID idempotency key
  for (const prefix of [
    "'quest:'",
    "'achievement:'",
    "'story:'",
    "'dynamic_quest:'",
    "'hydration:'",
    "'hydration_goal:'",
    "'global_legend:'",
  ]) {
    assert.ok(sql.includes(`md5(${prefix}`), `Expected deterministic md5 key for ${prefix}`);
  }

  // Least privilege EXECUTE grants
  assert.ok(sql.includes('REVOKE ALL ON FUNCTION public._credit_currencies'));
  assert.ok(sql.includes('FROM PUBLIC, anon, authenticated'));
  assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.rpc_sync_dungeon_state'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.rpc_sync_dungeon_state'));
});
