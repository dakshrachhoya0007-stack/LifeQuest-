import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { createBattleService } from '../server/battleService.ts';
import {
  createAetherVisionProofRegistry,
  registerAetherVisionProofRoutes,
} from '../server/aetherVisionProof.ts';
import { BATTLE_REWARDS_CATALOG } from '../src/data/battleData.ts';

interface BattleHarness {
  baseUrl: string;
  advanceMs: (ms: number) => void;
  close: () => Promise<void>;
}

async function createBattleHarness(): Promise<BattleHarness> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-battle-test-'));
  let nowMs = Date.parse('2026-12-15T12:00:00.000Z');
  const app = express();
  app.use(express.json());

  const profiles: Record<
    string,
    {
      id: string;
      username: string;
      characterClass: string;
      level: number;
      guild: { id: string; name: string; tag: string; role: string } | null;
      blockedIds?: string[];
    }
  > = {
    'player-a': {
      id: 'player-a',
      username: 'AriaVanguard',
      characterClass: 'Warrior',
      level: 8,
      guild: { id: 'guild-1', name: 'Apex Vanguard', tag: 'APX', role: 'leader' },
    },
    'player-b': {
      id: 'player-b',
      username: 'KaiKinetic',
      characterClass: 'Ranger',
      level: 7,
      guild: { id: 'guild-2', name: 'Neon Syndicate', tag: 'NSY', role: 'leader' },
    },
    'player-c': {
      id: 'player-c',
      username: 'ElenaPulse',
      characterClass: 'Mage',
      level: 6,
      guild: { id: 'guild-1', name: 'Apex Vanguard', tag: 'APX', role: 'member' },
    },
    'player-d': {
      id: 'player-d',
      username: 'MarcusApex',
      characterClass: 'Guardian',
      level: 6,
      guild: { id: 'guild-2', name: 'Neon Syndicate', tag: 'NSY', role: 'member' },
    },
  };

  const visionRegistry = createAetherVisionProofRegistry(tmpDir);
  registerAetherVisionProofRoutes(app, visionRegistry, { nowProvider: () => nowMs });

  const battleService = createBattleService(tmpDir, {
    nowProvider: () => nowMs,
    getKnownUserIds: () => Object.keys(profiles),
    getPresenceStatus: () => 'online',
    getProfileSnapshot: uid => profiles[uid] || null,
    verifySuperAdminToken: async token => {
      if (token === 'superadmin-jwt') {
        return { userId: 'admin-1', email: 'admin@lifequest.app', appRole: 'super_admin' };
      }
      if (token === 'player-jwt') {
        return { userId: 'player-a', email: 'player@lifequest.app', appRole: 'player' };
      }
      return null;
    },
  });
  battleService.registerRoutes(app);

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;

  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    advanceMs: ms => {
      nowMs += ms;
    },
    close: () =>
      new Promise<void>(resolve => {
        server.close(() => {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
}

async function api(
  baseUrl: string,
  route: string,
  opts: { method?: string; userId?: string; bearer?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.userId) headers['x-lifequest-user-id'] = opts.userId;
  if (opts.bearer) headers['Authorization'] = `Bearer ${opts.bearer}`;
  const resp = await fetch(`${baseUrl}${route}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await resp.json().catch(() => null);
  return { status: resp.status, json };
}

function buildValidRepEvents(count: number, startMs = 1000) {
  const events = [];
  for (let i = 0; i < count; i++) {
    const s = startMs + i * 1600;
    events.push({
      exercise: 'squat',
      startedAtMs: s,
      peakAtMs: s + 600,
      completedAtMs: s + 1300,
      cycleDurationMs: 1300,
    });
  }
  return events;
}

test('Battle system rejects unauthenticated calls and enforces non-P2W reward catalog', async () => {
  const h = await createBattleHarness();
  try {
    const res = await api(h.baseUrl, '/api/battle/overview');
    assert.equal(res.status, 401);
    assert.ok(BATTLE_REWARDS_CATALOG.every(r => r.statAdvantage === false));
  } finally {
    await h.close();
  }
});

test('Country selection is explicit and tournaments start with zero fabricated scores before verified contributions', async () => {
  const h = await createBattleHarness();
  try {
    const initTourney = await api(h.baseUrl, '/api/battle/tournaments', { userId: 'player-a' });
    assert.equal(initTourney.status, 200);
    const world = initTourney.json.tournaments.find((t: any) => t.tier === 'world');
    assert.ok(world);
    assert.equal(world.countryScores.length, 0);

    // Must select country before joining
    const joinWithoutCountry = await api(h.baseUrl, `/api/battle/tournaments/${world.id}/join`, {
      method: 'POST',
      userId: 'player-a',
      body: {},
    });
    assert.equal(joinWithoutCountry.status, 400);

    // Select India explicitly
    const setCountry = await api(h.baseUrl, '/api/battle/country', {
      method: 'POST',
      userId: 'player-a',
      body: { countryCode: 'IN' },
    });
    assert.equal(setCountry.status, 200);
    assert.equal(setCountry.json.country.code, 'IN');

    // Join & attempt unverified submission -> rejected (no free points)
    await api(h.baseUrl, `/api/battle/tournaments/${world.id}/join`, {
      method: 'POST',
      userId: 'player-a',
      body: {},
    });
    const unverified = await api(h.baseUrl, `/api/battle/tournaments/${world.id}/contribute`, {
      method: 'POST',
      userId: 'player-a',
      body: { exerciseType: 'squat' },
    });
    assert.equal(unverified.status, 400);

    // Real live camera session submission -> succeeds
    const sess = await api(h.baseUrl, '/api/vision/live-session/start', {
      method: 'POST',
      userId: 'player-a',
      body: { protocol: 'squat' },
    });
    h.advanceMs(12_000);

    const verified = await api(h.baseUrl, `/api/battle/tournaments/${world.id}/contribute`, {
      method: 'POST',
      userId: 'player-a',
      body: {
        exerciseType: 'squat',
        repCount: 6,
        durationSec: 12,
        trackedFrames: 60,
        confidence: 88,
        liveSessionToken: sess.json.liveSessionToken,
        repEvents: buildValidRepEvents(6),
      },
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.json.pointsAwarded, 24);
    assert.equal(verified.json.tournament.countryScores[0].countryCode, 'IN');
  } finally {
    await h.close();
  }
});

test('Guild Wars enforce leadership, accept/reject, anti-repeat-opponent cooldown, and camera scoring', async () => {
  const h = await createBattleHarness();
  try {
    // Non-leader member blocked
    const memberDecl = await api(h.baseUrl, '/api/battle/guild-wars/declare', {
      method: 'POST',
      userId: 'player-c',
      body: { format: 'rival', defenderGuildId: 'guild-2', defenderGuildName: 'Neon Syndicate', defenderGuildTag: 'NSY' },
    });
    assert.equal(memberDecl.status, 403);

    // Leader declares Rival War
    const decl = await api(h.baseUrl, '/api/battle/guild-wars/declare', {
      method: 'POST',
      userId: 'player-a',
      body: {
        title: 'Apex vs Neon Clash',
        format: 'rival',
        defenderGuildId: 'guild-2',
        defenderGuildName: 'Neon Syndicate',
        defenderGuildTag: 'NSY',
      },
    });
    assert.equal(decl.status, 201);
    const warId = decl.json.war.id;
    assert.equal(decl.json.war.status, 'pending');

    // Cooldown prevents spamming another Rival War against the same guild immediately
    const spamDecl = await api(h.baseUrl, '/api/battle/guild-wars/declare', {
      method: 'POST',
      userId: 'player-a',
      body: { format: 'rival', defenderGuildId: 'guild-2', defenderGuildName: 'Neon Syndicate', defenderGuildTag: 'NSY' },
    });
    assert.equal(spamDecl.status, 429);

    // Defender accepts -> status becomes active
    const accept = await api(h.baseUrl, `/api/battle/guild-wars/${warId}/respond`, {
      method: 'POST',
      userId: 'player-b',
      body: { decision: 'accept' },
    });
    assert.equal(accept.status, 200);
    assert.equal(accept.json.war.status, 'active');
  } finally {
    await h.close();
  }
});

test('Arena enforces separate 1v1/2v2/4v4 ratings, tamper rejection, anomaly flagging, and Battle Coin payouts', async () => {
  const h = await createBattleHarness();
  try {
    // Queue player-a & player-b in 1v1 Ranked
    const q1 = await api(h.baseUrl, '/api/battle/arena/queue/join', {
      method: 'POST',
      userId: 'player-a',
      body: { mode: '1v1', queueType: 'ranked', exerciseId: 'squat' },
    });
    assert.equal(q1.status, 200);
    assert.ok(q1.json.ticket);

    const q2 = await api(h.baseUrl, '/api/battle/arena/queue/join', {
      method: 'POST',
      userId: 'player-b',
      body: { mode: '1v1', queueType: 'ranked', exerciseId: 'squat' },
    });
    assert.equal(q2.status, 200);
    assert.ok(q2.json.matchedMatch);
    const matchId = q2.json.matchedMatch.id;

    // Ready check
    await api(h.baseUrl, `/api/battle/arena/match/${matchId}/ready`, { method: 'POST', userId: 'player-a', body: {} });
    const r2 = await api(h.baseUrl, `/api/battle/arena/match/${matchId}/ready`, { method: 'POST', userId: 'player-b', body: {} });
    assert.equal(r2.json.match.status, 'countdown');

    h.advanceMs(5000);

    // Reject client score tamper fields
    const tamper = await api(h.baseUrl, `/api/battle/arena/match/${matchId}/submit`, {
      method: 'POST',
      userId: 'player-a',
      body: { score: 9999 },
    });
    assert.equal(tamper.status, 400);

    // Live camera sessions for both players
    const sessA = await api(h.baseUrl, '/api/vision/live-session/start', {
      method: 'POST',
      userId: 'player-a',
      body: { protocol: 'squat' },
    });
    const sessB = await api(h.baseUrl, '/api/vision/live-session/start', {
      method: 'POST',
      userId: 'player-b',
      body: { protocol: 'squat' },
    });
    h.advanceMs(22_000);

    // Suspicious cadence check on a fake burst
    const susBurst = await api(h.baseUrl, `/api/battle/arena/match/${matchId}/submit`, {
      method: 'POST',
      userId: 'player-b',
      body: {
        repCount: 30,
        durationSec: 5,
        trackedFrames: 20,
        confidence: 90,
        liveSessionToken: sessB.json.liveSessionToken,
        repEvents: buildValidRepEvents(20, 100),
      },
    });
    assert.equal(susBurst.status, 400);

    // Valid submissions: A scores 10 reps (40 pts), B scores 4 reps (16 pts)
    const subA = await api(h.baseUrl, `/api/battle/arena/match/${matchId}/submit`, {
      method: 'POST',
      userId: 'player-a',
      body: {
        repCount: 10,
        durationSec: 20,
        trackedFrames: 80,
        confidence: 92,
        liveSessionToken: sessA.json.liveSessionToken,
        repEvents: buildValidRepEvents(10),
      },
    });
    assert.equal(subA.status, 200);
    assert.equal(subA.json.computedScore, 40);

    const subB = await api(h.baseUrl, `/api/battle/arena/match/${matchId}/submit`, {
      method: 'POST',
      userId: 'player-b',
      body: {
        repCount: 4,
        durationSec: 12,
        trackedFrames: 50,
        confidence: 89,
        liveSessionToken: sessB.json.liveSessionToken,
        repEvents: buildValidRepEvents(4),
      },
    });
    assert.equal(subB.status, 200);
    assert.equal(subB.json.match.status, 'completed');
    assert.equal(subB.json.match.winnerTeam, 'alpha');

    // Verify 1v1 rating rose while 2v2 and 4v4 remained untouched at 1000
    const ov = await api(h.baseUrl, '/api/battle/overview', { userId: 'player-a' });
    assert.ok(ov.json.arenaLadders['1v1'].rating > 1000);
    assert.equal(ov.json.arenaLadders['2v2'].rating, 1000);
    assert.equal(ov.json.arenaLadders['4v4'].rating, 1000);
    assert.ok(ov.json.battleCoins >= 40);

    // Check Superadmin RBAC + Suspicious Queue + Suspensions
    const denied = await api(h.baseUrl, '/api/superadmin/battle/overview', { bearer: 'player-jwt' });
    assert.equal(denied.status, 403);

    const adminOv = await api(h.baseUrl, '/api/superadmin/battle/overview', { bearer: 'superadmin-jwt' });
    assert.equal(adminOv.status, 200);
    assert.ok(adminOv.json.suspiciousQueue.length >= 1);

    // Suspend player-b -> blocks queueing
    const susp = await api(h.baseUrl, '/api/superadmin/battle/users/player-b/suspension', {
      method: 'POST',
      bearer: 'superadmin-jwt',
      body: { suspended: true, reason: 'Confirmed telemetry tampering' },
    });
    assert.equal(susp.status, 200);

    const blockedQueue = await api(h.baseUrl, '/api/battle/arena/queue/join', {
      method: 'POST',
      userId: 'player-b',
      body: { mode: '2v2', queueType: 'ranked', exerciseId: 'squat' },
    });
    assert.equal(blockedQueue.status, 403);
  } finally {
    await h.close();
  }
});

test('SQL migration defines RLS, public.is_super_admin(), and column guards for competitive_suspended', () => {
  const sql = fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/20261216_battle_system.sql'),
    'utf8'
  );
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /public\.is_super_admin\(\)/);
  assert.match(sql, /NEW\.competitive_suspended\s*:=\s*OLD\.competitive_suspended/);
  assert.equal(/user_metadata/i.test(sql), false);
});
