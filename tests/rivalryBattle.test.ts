import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { createRivalService } from '../server/rivalService.ts';

interface TestServerHarness {
  baseUrl: string;
  advanceClockMs: (ms: number) => void;
  setClockMs: (ms: number) => void;
  getClockMs: () => number;
  broadcasts: Array<{ eventType: string; payload: any; targetUserIds?: string[] }>;
  goldCredits: Array<{ userId: string; amount: number; source: string; idempotencyKey?: string }>;
  close: () => Promise<void>;
  recreateService: () => void;
}

async function createHarness(): Promise<TestServerHarness> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-rivals-test-'));
  let clockMs = Date.parse('2026-11-30T12:00:00.000Z');
  const broadcasts: Array<{ eventType: string; payload: any; targetUserIds?: string[] }> = [];
  const goldCredits: Array<{ userId: string; amount: number; source: string; idempotencyKey?: string }> = [];
  const goldKeys = new Set<string>();

  let app = express();
  app.use(express.json());

  const mountRoutes = (targetApp: express.Express) => {
    const rivalService = createRivalService(tmpDir, {
      nowProvider: () => clockMs,
      defaultDurationSeconds: 120,
      countdownSeconds: 3,
      disconnectGraceMs: 25_000,
      broadcastDomainEvent: (eventType, payload, targetUserIds) => {
        broadcasts.push({ eventType, payload, targetUserIds });
      },
      getKnownUserIds: () => ['user-a', 'user-b', 'user-c', 'user-d'],
      getProfileSnapshot: uid => ({
        id: uid,
        username: uid.toUpperCase(),
        characterClass: 'Warrior',
        level: 5,
      }),
      creditGold: async (userId, amount, source, idempotencyKey) => {
        if (idempotencyKey && goldKeys.has(idempotencyKey)) return;
        if (idempotencyKey) goldKeys.add(idempotencyKey);
        goldCredits.push({ userId, amount, source, idempotencyKey });
      },
    });
    rivalService.registerRoutes(targetApp);
  };

  mountRoutes(app);

  // Delegate requests through a mutable express handler so recreateService() simulates server restart
  const server = http.createServer((req, res) => app(req, res));
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    advanceClockMs: (ms: number) => {
      clockMs += ms;
    },
    setClockMs: (ms: number) => {
      clockMs = ms;
    },
    getClockMs: () => clockMs,
    broadcasts,
    goldCredits,
    recreateService: () => {
      app = express();
      app.use(express.json());
      mountRoutes(app);
    },
    close: async () => {
      await new Promise<void>(resolve => server.close(() => resolve()));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

async function api(
  baseUrl: string,
  method: 'GET' | 'POST',
  route: string,
  userId: string,
  body?: any
) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-lifequest-user-id': userId,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('Rivals 1v1 Real-Time Fitness Battle — Full End-to-End Integration Suite', async t => {
  await t.test('1-2. Quick Match requires 2 real players (no bots) + Friend Challenge accept/decline', async () => {
    const h = await createHarness();
    try {
      // Single user queuing waits without matching any bot
      const q1 = await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-a', {
        username: 'Alex',
      });
      assert.equal(q1.status, 200);
      assert.equal(q1.data.matched, false);
      assert.equal(q1.data.queueEntry.status, 'searching');
      assert.equal(q1.data.activeBattle, null);

      // Second real user joins -> atomic pairing
      const q2 = await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-b', {
        username: 'Blake',
      });
      assert.equal(q2.status, 200);
      assert.equal(q2.data.matched, true);
      assert.equal(q2.data.battle.status, 'accepted');
      assert.equal(q2.data.battle.matchType, 'quick_match');
      assert.equal(q2.data.battle.player1.userId, 'user-a');
      assert.equal(q2.data.battle.player2.userId, 'user-b');

      // Broadcast sent to both participants
      const pairBroadcast = h.broadcasts.find(
        b => b.eventType === 'rivalry:update' && b.payload.battle.id === q2.data.battle.id
      );
      assert.ok(pairBroadcast);
      assert.deepEqual(pairBroadcast.targetUserIds, ['user-a', 'user-b']);

      // Friend challenge + decline flow between user-c and user-d
      const inv = await api(h.baseUrl, 'POST', '/api/rivals/challenge-friend', 'user-c', {
        challengerName: 'Casey',
        opponentId: 'user-d',
        opponentName: 'Devon',
      });
      assert.equal(inv.status, 200);
      assert.equal(inv.data.battle.status, 'waiting');

      const decl = await api(h.baseUrl, 'POST', '/api/rivals/respond', 'user-d', {
        battleId: inv.data.battle.id,
        decision: 'decline',
      });
      assert.equal(decl.status, 200);
      assert.equal(decl.data.battle.status, 'cancelled');

      // Friend challenge + accept flow
      const inv2 = await api(h.baseUrl, 'POST', '/api/rivals/challenge-friend', 'user-c', {
        challengerName: 'Casey',
        opponentId: 'user-d',
        opponentName: 'Devon',
      });
      assert.equal(inv2.status, 200);
      const acc = await api(h.baseUrl, 'POST', '/api/rivals/respond', 'user-d', {
        battleId: inv2.data.battle.id,
        decision: 'accept',
      });
      assert.equal(acc.status, 200);
      assert.equal(acc.data.battle.status, 'accepted');
    } finally {
      await h.close();
    }
  });

  await t.test('3-9. Dual ready check, synced countdown, exercise scoring/validation, timer expiry, winner & idempotent rewards', async () => {
    const h = await createHarness();
    try {
      await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-a', { username: 'Alex' });
      const q2 = await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-b', {
        username: 'Blake',
      });
      const battleId = q2.data.battle.id;

      // Only player 1 ready -> status becomes 'ready', no countdown yet
      const r1 = await api(h.baseUrl, 'POST', '/api/rivals/ready', 'user-a', { battleId });
      assert.equal(r1.status, 200);
      assert.equal(r1.data.battle.status, 'ready');
      assert.equal(r1.data.battle.startedAt, null);

      // Player 2 ready -> transitions to 'countdown' with server timestamps
      const r2 = await api(h.baseUrl, 'POST', '/api/rivals/ready', 'user-b', { battleId });
      assert.equal(r2.status, 200);
      assert.equal(r2.data.battle.status, 'countdown');
      assert.ok(r2.data.battle.startedAt);
      assert.ok(r2.data.battle.endsAt);

      // Submitting reps during countdown is rejected
      const earlySub = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-a', {
        battleId,
        exerciseType: 'pushup',
        reps: 5,
        verificationMode: 'self_reported',
        clientEventId: 'evt-early-1',
      });
      assert.equal(earlySub.status, 400);

      // Advance past 3s countdown into active battle
      h.advanceClockMs(3500);

      // First valid submission for user-a: 5 pushups (5 * 2 = 10 pts)
      h.advanceClockMs(2500);
      const subA1 = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-a', {
        battleId,
        exerciseType: 'pushup',
        reps: 5,
        verificationMode: 'camera_pose',
        confidence: 0.92,
        clientEventId: 'evt-a-1',
        clientTimestamp: new Date(h.getClockMs()).toISOString(),
      });
      assert.equal(subA1.status, 200);
      assert.equal(subA1.data.event.pointsAwarded, 10);
      assert.equal(subA1.data.battle.player1.score, 10);

      // Duplicate clientEventId replay rejected (409)
      const dupSub = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-a', {
        battleId,
        exerciseType: 'pushup',
        reps: 5,
        verificationMode: 'camera_pose',
        confidence: 0.92,
        clientEventId: 'evt-a-1',
      });
      assert.equal(dupSub.status, 409);

      // Too-fast cadence spam immediately after rejected (429)
      const fastSub = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-a', {
        battleId,
        exerciseType: 'pushup',
        reps: 10,
        verificationMode: 'self_reported',
        clientEventId: 'evt-a-spam',
      });
      assert.equal(fastSub.status, 429);

      // Camera mode rejected for non-camera exercise (burpee)
      h.advanceClockMs(6000);
      const badCam = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-b', {
        battleId,
        exerciseType: 'burpee',
        reps: 3,
        verificationMode: 'camera_pose',
        confidence: 0.9,
        clientEventId: 'evt-b-badcam',
      });
      assert.equal(badCam.status, 400);

      // Valid burpees for user-b (3 * 4 = 12 pts) and squats for user-a (4 * 1 = 4 pts -> total 14)
      const subB1 = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-b', {
        battleId,
        exerciseType: 'burpee',
        reps: 3,
        verificationMode: 'self_reported',
        clientEventId: 'evt-b-1',
        clientTimestamp: new Date(h.getClockMs()).toISOString(),
      });
      assert.equal(subB1.status, 200);
      assert.equal(subB1.data.battle.player2.score, 12);

      const subA2 = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-a', {
        battleId,
        exerciseType: 'squat',
        reps: 4,
        verificationMode: 'self_reported',
        clientEventId: 'evt-a-2',
        clientTimestamp: new Date(h.getClockMs()).toISOString(),
      });
      assert.equal(subA2.status, 200);
      assert.equal(subA2.data.battle.player1.score, 14);

      // Invalid timestamp outside battle window rejected (400)
      h.advanceClockMs(2000);
      const badTs = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-a', {
        battleId,
        exerciseType: 'lunge',
        reps: 2,
        verificationMode: 'self_reported',
        clientEventId: 'evt-a-oldts',
        clientTimestamp: '2020-01-01T00:00:00.000Z',
      });
      assert.equal(badTs.status, 400);

      // Advance clock past battle endsAt (120s) -> server completes battle and crowns user-a (14 vs 12)
      h.advanceClockMs(125_000);
      const stateA = await api(h.baseUrl, 'GET', '/api/rivals/state', 'user-a');
      assert.equal(stateA.status, 200);
      assert.equal(stateA.data.activeBattle.status, 'completed');
      assert.equal(stateA.data.activeBattle.winnerId, 'user-a');
      assert.equal(stateA.data.activeBattle.isDraw, false);

      // Late submission after timer expires rejected
      const lateSub = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-b', {
        battleId,
        exerciseType: 'jumping_jack',
        reps: 5,
        verificationMode: 'self_reported',
        clientEventId: 'evt-b-late',
      });
      assert.equal(lateSub.status, 400);

      // Winner claims reward (100 XP / 50 coins); concurrent duplicate claim must be blocked (409)
      const [cA1, cA2] = await Promise.all([
        api(h.baseUrl, 'POST', '/api/rivals/claim-reward', 'user-a', { battleId }),
        api(h.baseUrl, 'POST', '/api/rivals/claim-reward', 'user-a', { battleId }),
      ]);
      const statuses = [cA1.status, cA2.status].sort();
      assert.deepEqual(statuses, [200, 409]);
      const okClaim = cA1.status === 200 ? cA1.data : cA2.data;
      assert.equal(okClaim.rewardClaim.outcome, 'winner');
      assert.equal(okClaim.rewardClaim.xpEarned, 100);
      assert.equal(okClaim.rewardClaim.coinsEarned, 50);

      // Loser claims reward (40 XP / 15 coins)
      const cB = await api(h.baseUrl, 'POST', '/api/rivals/claim-reward', 'user-b', { battleId });
      assert.equal(cB.status, 200);
      assert.equal(cB.data.rewardClaim.outcome, 'loser');
      assert.equal(cB.data.rewardClaim.xpEarned, 40);
      assert.equal(cB.data.rewardClaim.coinsEarned, 15);

      // Gold credited strictly once per user
      assert.equal(h.goldCredits.filter(g => g.userId === 'user-a').length, 1);
      assert.equal(h.goldCredits.filter(g => g.userId === 'user-b').length, 1);

      // Simulate server restart / page reload -> state & history persist
      h.recreateService();
      const reloadedA = await api(h.baseUrl, 'GET', '/api/rivals/state', 'user-a');
      assert.equal(reloadedA.status, 200);
      assert.equal(reloadedA.data.stats.wins, 1);
      assert.equal(reloadedA.data.history.length, 1);
      assert.equal(reloadedA.data.history[0].result, 'win');
      assert.equal(reloadedA.data.history[0].xpEarned, 100);
      assert.equal(reloadedA.data.history[0].rewardClaimed, true);
    } finally {
      await h.close();
    }
  });

  await t.test('8b. Draw calculation and rewards (60 XP / 30 coins)', async () => {
    const h = await createHarness();
    try {
      await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-a', { username: 'Alex' });
      const q2 = await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-b', {
        username: 'Blake',
      });
      const battleId = q2.data.battle.id;
      await api(h.baseUrl, 'POST', '/api/rivals/ready', 'user-a', { battleId });
      await api(h.baseUrl, 'POST', '/api/rivals/ready', 'user-b', { battleId });
      h.advanceClockMs(6000);

      await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-a', {
        battleId,
        exerciseType: 'situp',
        reps: 2,
        verificationMode: 'self_reported',
        clientEventId: 'draw-a-1',
      });
      await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-b', {
        battleId,
        exerciseType: 'jumping_jack',
        reps: 4,
        verificationMode: 'self_reported',
        clientEventId: 'draw-b-1',
      });

      h.advanceClockMs(125_000);
      const claimA = await api(h.baseUrl, 'POST', '/api/rivals/claim-reward', 'user-a', { battleId });
      const claimB = await api(h.baseUrl, 'POST', '/api/rivals/claim-reward', 'user-b', { battleId });
      assert.equal(claimA.status, 200);
      assert.equal(claimB.status, 200);
      assert.equal(claimA.data.battle.isDraw, true);
      assert.equal(claimA.data.rewardClaim.outcome, 'draw');
      assert.equal(claimA.data.rewardClaim.xpEarned, 60);
      assert.equal(claimA.data.rewardClaim.coinsEarned, 30);
      assert.equal(claimB.data.rewardClaim.xpEarned, 60);
    } finally {
      await h.close();
    }
  });

  await t.test('11-13. Disconnect handling, multi-match isolation, and score/caller tampering rejection', async () => {
    const h = await createHarness();
    try {
      // Match 1: user-a vs user-b
      await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-a', { username: 'Alex' });
      const m1 = await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-b', {
        username: 'Blake',
      });
      const b1Id = m1.data.battle.id;

      // Match 2: user-c vs user-d
      await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-c', { username: 'Casey' });
      const m2 = await api(h.baseUrl, 'POST', '/api/rivals/quick-match/join', 'user-d', {
        username: 'Devon',
      });
      const b2Id = m2.data.battle.id;

      await api(h.baseUrl, 'POST', '/api/rivals/ready', 'user-a', { battleId: b1Id });
      await api(h.baseUrl, 'POST', '/api/rivals/ready', 'user-b', { battleId: b1Id });
      h.advanceClockMs(6000);

      // Match isolation: user-c cannot inspect or submit to b1Id
      const snooping = await api(h.baseUrl, 'GET', `/api/rivals/battle/${b1Id}`, 'user-c');
      assert.equal(snooping.status, 403);

      const hijack = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-c', {
        battleId: b1Id,
        exerciseType: 'pushup',
        reps: 3,
        verificationMode: 'self_reported',
        clientEventId: 'hijack-1',
      });
      assert.equal(hijack.status, 403);

      // Spoofed query userId rejected
      const spoofRead = await api(h.baseUrl, 'GET', '/api/rivals/state?userId=user-a', 'user-c');
      assert.equal(spoofRead.status, 403);

      // Client score/winner/XP tampering rejected (400)
      const tamperScore = await api(h.baseUrl, 'POST', '/api/rivals/submit-reps', 'user-a', {
        battleId: b1Id,
        exerciseType: 'pushup',
        reps: 2,
        score: 9999,
        verificationMode: 'self_reported',
        clientEventId: 'tamper-1',
      });
      assert.equal(tamperScore.status, 400);

      // Active disconnect by user-a -> b1 becomes 'disconnected', winnerId = user-b, b2 unaffected
      const dc = await api(h.baseUrl, 'POST', '/api/rivals/disconnect', 'user-a', { battleId: b1Id });
      assert.equal(dc.status, 200);
      assert.equal(dc.data.battle.status, 'disconnected');
      assert.equal(dc.data.battle.winnerId, 'user-b');
      assert.equal(dc.data.battle.disconnectUserId, 'user-a');

      // Forfeiter claim yields 0 XP / 0 coins; non-disconnect winner gets 100 XP / 50 coins
      const forfeitClaim = await api(h.baseUrl, 'POST', '/api/rivals/claim-reward', 'user-a', {
        battleId: b1Id,
      });
      assert.equal(forfeitClaim.status, 200);
      assert.equal(forfeitClaim.data.rewardClaim.outcome, 'forfeit');
      assert.equal(forfeitClaim.data.rewardClaim.xpEarned, 0);

      const winClaim = await api(h.baseUrl, 'POST', '/api/rivals/claim-reward', 'user-b', {
        battleId: b1Id,
      });
      assert.equal(winClaim.status, 200);
      assert.equal(winClaim.data.rewardClaim.xpEarned, 100);

      // Match 2 pre-start disconnect cancels cleanly with 0 rewards
      const preDc = await api(h.baseUrl, 'POST', '/api/rivals/disconnect', 'user-c', { battleId: b2Id });
      assert.equal(preDc.status, 200);
      assert.equal(preDc.data.battle.status, 'cancelled');
    } finally {
      await h.close();
    }
  });
});
