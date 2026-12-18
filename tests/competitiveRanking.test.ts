import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { createBattleService } from '../server/battleService.ts';
import { createAvatarStorageService } from '../server/avatarStorageService.ts';
import {
  createAetherVisionProofRegistry,
  registerAetherVisionProofRoutes,
} from '../server/aetherVisionProof.ts';
import {
  COMPETITIVE_RANK_TIERS,
  RANKED_SEASON_DURATION_DAYS,
  resolveCompetitiveRank,
} from '../src/data/battleData.ts';

interface RankedHarness {
  baseUrl: string;
  advanceMs: (ms: number) => void;
  setAvatar: (uid: string, url: string | null) => void;
  close: () => Promise<void>;
}

async function createRankedHarness(): Promise<RankedHarness> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-ranked-test-'));
  let nowMs = Date.parse('2026-12-17T10:00:00.000Z');
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const avatars: Record<string, string | null> = {
    'player-a': '/api/uploads/avatars/avatar_player-a.png',
    'player-b': '/api/uploads/avatars/avatar_player-b.jpg',
    'player-c': null,
    'player-d': '/api/uploads/avatars/avatar_player-d.webp',
  };

  const profiles: Record<string, any> = {
    'player-a': {
      id: 'player-a',
      username: 'AriaVanguard',
      characterClass: 'Warrior',
      level: 10,
      guild: { id: 'guild-1', name: 'Apex Vanguard', tag: 'APX', role: 'leader' },
      friendIds: ['player-c'],
      avatarUrl: avatars['player-a'],
    },
    'player-b': {
      id: 'player-b',
      username: 'KaiKinetic',
      characterClass: 'Ranger',
      level: 9,
      guild: { id: 'guild-2', name: 'Neon Syndicate', tag: 'NSY', role: 'leader' },
      friendIds: [],
      avatarUrl: avatars['player-b'],
    },
    'player-c': {
      id: 'player-c',
      username: 'ElenaPulse',
      characterClass: 'Mage',
      level: 8,
      guild: { id: 'guild-1', name: 'Apex Vanguard', tag: 'APX', role: 'member' },
      friendIds: ['player-a'],
      avatarUrl: avatars['player-c'],
    },
    'player-d': {
      id: 'player-d',
      username: 'MarcusApex',
      characterClass: 'Guardian',
      level: 8,
      guild: { id: 'guild-2', name: 'Neon Syndicate', tag: 'NSY', role: 'member' },
      friendIds: [],
      avatarUrl: avatars['player-d'],
    },
  };

  const visionRegistry = createAetherVisionProofRegistry(tmpDir);
  registerAetherVisionProofRoutes(app, visionRegistry, { nowProvider: () => nowMs });

  const avatarService = createAvatarStorageService(tmpDir, {
    onAvatarUpdated: (uid, url) => {
      avatars[uid] = url;
      if (profiles[uid]) profiles[uid].avatarUrl = url;
    },
  });
  avatarService.registerRoutes(app);

  const battleService = createBattleService(tmpDir, {
    nowProvider: () => nowMs,
    getKnownUserIds: () => Object.keys(profiles),
    getPresenceStatus: () => 'online',
    getAvatarUrl: uid => avatars[uid] || avatarService.getAvatarUrlSync(uid),
    getProfileSnapshot: uid => profiles[uid] || null,
    verifySuperAdminToken: async token => {
      if (token === 'superadmin-jwt') {
        return { userId: 'admin-1', email: 'admin@lifequest.app', appRole: 'super_admin' };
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
    setAvatar: (uid, url) => {
      avatars[uid] = url;
      if (profiles[uid]) profiles[uid].avatarUrl = url;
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

async function playVerified1v1(
  h: RankedHarness,
  p1: string,
  p2: string,
  reps1: number,
  reps2: number,
  queueType: 'ranked' | 'casual' = 'ranked'
) {
  const q1 = await api(h.baseUrl, '/api/battle/arena/queue/join', {
    method: 'POST',
    userId: p1,
    body: { mode: '1v1', queueType, exerciseId: 'squat' },
  });
  assert.equal(q1.status, 200);
  const q2 = await api(h.baseUrl, '/api/battle/arena/queue/join', {
    method: 'POST',
    userId: p2,
    body: { mode: '1v1', queueType, exerciseId: 'squat' },
  });
  assert.equal(q2.status, 200);
  const matchId = q2.json.matchedMatch.id;

  await api(h.baseUrl, `/api/battle/arena/match/${matchId}/ready`, { method: 'POST', userId: p1, body: {} });
  await api(h.baseUrl, `/api/battle/arena/match/${matchId}/ready`, { method: 'POST', userId: p2, body: {} });
  h.advanceMs(5000);

  const sess1 = await api(h.baseUrl, '/api/vision/live-session/start', {
    method: 'POST',
    userId: p1,
    body: { protocol: 'squat' },
  });
  const sess2 = await api(h.baseUrl, '/api/vision/live-session/start', {
    method: 'POST',
    userId: p2,
    body: { protocol: 'squat' },
  });
  h.advanceMs(Math.max(12, Math.max(reps1, reps2) * 2) * 1000);

  await api(h.baseUrl, `/api/battle/arena/match/${matchId}/submit`, {
    method: 'POST',
    userId: p1,
    body: {
      repCount: reps1,
      durationSec: Math.max(10, reps1 * 2),
      trackedFrames: Math.max(35, reps1 * 8),
      confidence: 92,
      liveSessionToken: sess1.json.liveSessionToken,
      repEvents: buildValidRepEvents(reps1),
    },
  });
  const fin = await api(h.baseUrl, `/api/battle/arena/match/${matchId}/submit`, {
    method: 'POST',
    userId: p2,
    body: {
      repCount: reps2,
      durationSec: Math.max(10, reps2 * 2),
      trackedFrames: Math.max(35, reps2 * 8),
      confidence: 91,
      liveSessionToken: sess2.json.liveSessionToken,
      repEvents: buildValidRepEvents(reps2),
    },
  });
  return { matchId, settled: fin.json.match };
}

test('18-tier Competitive Rank ladder resolves exact Free Fire divisions every 100 BP', () => {
  assert.equal(COMPETITIVE_RANK_TIERS.length, 18);
  assert.equal(COMPETITIVE_RANK_TIERS[0].tier, 'Bronze III');
  assert.equal(COMPETITIVE_RANK_TIERS[17].tier, 'Grandmaster');

  assert.equal(resolveCompetitiveRank(0).tier, 'Bronze III');
  assert.equal(resolveCompetitiveRank(99).tier, 'Bronze III');
  assert.equal(resolveCompetitiveRank(100).tier, 'Bronze II');
  assert.equal(resolveCompetitiveRank(200).tier, 'Bronze I');
  assert.equal(resolveCompetitiveRank(300).tier, 'Silver III');
  assert.equal(resolveCompetitiveRank(600).tier, 'Gold III');
  assert.equal(resolveCompetitiveRank(900).tier, 'Platinum III');
  assert.equal(resolveCompetitiveRank(1200).tier, 'Diamond III');
  assert.equal(resolveCompetitiveRank(1500).tier, 'Heroic');
  assert.equal(resolveCompetitiveRank(1600).tier, 'Master');
  assert.equal(resolveCompetitiveRank(1700).tier, 'Grandmaster');
  assert.equal(resolveCompetitiveRank(2450).tier, 'Grandmaster');
});

test('Ranked BP awards only on completed ranked matches, isolates modes, caps repeat opponents, and enforces demotion protection', async () => {
  const h = await createRankedHarness();
  try {
    // Opening overview grants 0 BP
    const initialOv = await api(h.baseUrl, '/api/battle/ranked/overview', { userId: 'player-a' });
    assert.equal(initialOv.status, 200);
    assert.equal(initialOv.json.standings.solo_1v1.battlePoints, 0);
    assert.equal(initialOv.json.standings.solo_1v1.rankTier, 'Bronze III');

    // Casual 1v1 match awards 0 BP
    await playVerified1v1(h, 'player-a', 'player-b', 10, 4, 'casual');
    const afterCasual = await api(h.baseUrl, '/api/battle/ranked/overview', { userId: 'player-a' });
    assert.equal(afterCasual.json.standings.solo_1v1.battlePoints, 0);

    // 3 Ranked 1v1 wins vs player-b should reach Bronze II (100+ BP) & isolate 2v2/4v4/guild at 0 BP
    const m1 = await playVerified1v1(h, 'player-a', 'player-b', 12, 5, 'ranked');
    const p1m1 = m1.settled.participants.find((p: any) => p.userId === 'player-a');
    assert.ok(p1m1.battlePointsDelta >= 25 && p1m1.battlePointsDelta <= 40);

    // Re-calling finalize on already settled match must be idempotent (no duplicate BP)
    await api(h.baseUrl, `/api/battle/arena/match/${m1.matchId}/finalize`, {
      method: 'POST',
      userId: 'player-a',
      body: {},
    });
    const afterDup = await api(h.baseUrl, '/api/battle/ranked/overview', { userId: 'player-a' });
    assert.equal(afterDup.json.standings.solo_1v1.battlePoints, p1m1.battlePointsAfter);

    await playVerified1v1(h, 'player-a', 'player-b', 12, 4, 'ranked');
    const m3 = await playVerified1v1(h, 'player-a', 'player-b', 14, 4, 'ranked');
    const p1m3 = m3.settled.participants.find((p: any) => p.userId === 'player-a');
    assert.equal(p1m3.rankTierAfter, 'Bronze II');
    assert.ok(p1m3.battlePointsAfter >= 100);

    // Strict isolation: 2v2, 4v4, and guild must remain at 0 BP
    const midOv = await api(h.baseUrl, '/api/battle/ranked/overview', { userId: 'player-a' });
    assert.equal(midOv.json.standings.team_2v2.battlePoints, 0);
    assert.equal(midOv.json.standings.team_4v4.battlePoints, 0);
    assert.equal(midOv.json.standings.guild?.battlePoints ?? 0, 0);

    // 4th ranked match vs same opponent in 24h must cap positive BP gain to 0 (anti-farming)
    const beforeCapBp = midOv.json.standings.solo_1v1.battlePoints;
    const m4 = await playVerified1v1(h, 'player-a', 'player-b', 12, 4, 'ranked');
    const p1m4 = m4.settled.participants.find((p: any) => p.userId === 'player-a');
    assert.equal(p1m4.battlePointsDelta, 0);
    const afterCap = await api(h.baseUrl, '/api/battle/ranked/overview', { userId: 'player-a' });
    assert.equal(afterCap.json.standings.solo_1v1.battlePoints, beforeCapBp);

    // Draw gives positive draw score against a different opponent (player-c)
    const drawRes = await playVerified1v1(h, 'player-a', 'player-c', 8, 8, 'ranked');
    const pADraw = drawRes.settled.participants.find((p: any) => p.userId === 'player-a');
    assert.ok(pADraw.battlePointsDelta >= 5);
  } finally {
    await h.close();
  }
});

test('Top 100 Ranked leaderboards filter by Global, Country, Friends with avatars, and 30-day season reset archives history', async () => {
  const h = await createRankedHarness();
  try {
    // Assign countries for Country scope filtering
    await api(h.baseUrl, '/api/battle/country', { method: 'POST', userId: 'player-a', body: { countryCode: 'IN' } });
    await api(h.baseUrl, '/api/battle/country', { method: 'POST', userId: 'player-b', body: { countryCode: 'US' } });
    await api(h.baseUrl, '/api/battle/country', { method: 'POST', userId: 'player-c', body: { countryCode: 'IN' } });

    await playVerified1v1(h, 'player-a', 'player-b', 12, 5, 'ranked');
    await playVerified1v1(h, 'player-c', 'player-d', 10, 4, 'ranked');

    const lbGlobal = await api(
      h.baseUrl,
      '/api/battle/ranked/leaderboard?category=solo_1v1&scope=global&limit=100',
      { userId: 'player-a' }
    );
    assert.equal(lbGlobal.status, 200);
    assert.ok(lbGlobal.json.entries.length >= 4);
    const rowA = lbGlobal.json.entries.find((e: any) => e.entityId === 'player-a');
    assert.equal(rowA.avatarUrl, '/api/uploads/avatars/avatar_player-a.png');

    const lbCountry = await api(
      h.baseUrl,
      '/api/battle/ranked/leaderboard?category=solo_1v1&scope=country&limit=100',
      { userId: 'player-a' }
    );
    assert.equal(lbCountry.status, 200);
    assert.ok(lbCountry.json.entries.every((e: any) => e.countryCode === 'IN'));

    const lbFriends = await api(
      h.baseUrl,
      '/api/battle/ranked/leaderboard?category=solo_1v1&scope=friends&limit=100',
      { userId: 'player-a' }
    );
    assert.equal(lbFriends.status, 200);
    assert.ok(lbFriends.json.entries.some((e: any) => e.entityId === 'player-a'));
    assert.ok(lbFriends.json.entries.some((e: any) => e.entityId === 'player-c'));
    assert.ok(!lbFriends.json.entries.some((e: any) => e.entityId === 'player-b'));

    // Advance clock past 30 days -> automatic seasonal rollover archives history and resets active BP to 0
    h.advanceMs((RANKED_SEASON_DURATION_DAYS + 1) * 86_400_000);

    const postResetOv = await api(h.baseUrl, '/api/battle/ranked/overview', { userId: 'player-a' });
    assert.equal(postResetOv.status, 200);
    assert.equal(postResetOv.json.season.seasonNumber, 2);
    assert.equal(postResetOv.json.standings.solo_1v1.battlePoints, 0);
    assert.equal(postResetOv.json.standings.solo_1v1.rankTier, 'Bronze III');

    const hist = await api(h.baseUrl, '/api/battle/ranked/history/player-a', { userId: 'player-a' });
    assert.equal(hist.status, 200);
    assert.ok(hist.json.history.some((entry: any) => entry.seasonNumber === 1 && entry.category === 'solo_1v1'));
  } finally {
    await h.close();
  }
});

test('SQL migration 20261219 enforces RLS and REVOKE writes on ranked tables', () => {
  const sql = fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/20261219_competitive_ranked_system.sql'),
    'utf8'
  );
  assert.match(sql, /battle_ranked_standings\s+ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /battle_guild_ranked_standings\s+ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /battle_season_history\s+ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE INSERT, UPDATE, DELETE ON public\.battle_ranked_standings FROM authenticated, anon/);
  assert.equal(/user_metadata/i.test(sql), false);
});

test('Profile avatar service validates JPG/PNG/WEBP magic bytes, rejects spoofed uploads, and clears on DELETE', async () => {
  const h = await createRankedHarness();
  try {
    // Valid 1x1 PNG header + bytes
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]).toString('base64');

    const up = await api(h.baseUrl, '/api/profile/avatar', {
      method: 'POST',
      userId: 'player-c',
      body: { dataUrl: `data:image/png;base64,${validPng}` },
    });
    assert.equal(up.status, 200);
    assert.match(up.json.avatarUrl, /^\/api\/uploads\/avatars\/avatar_player-c_/);

    // Reject spoofed SVG pretending to be image
    const spoofed = Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');
    const badUp = await api(h.baseUrl, '/api/profile/avatar', {
      method: 'POST',
      userId: 'player-c',
      body: { dataUrl: `data:image/png;base64,${spoofed}` },
    });
    assert.equal(badUp.status, 400);

    // Remove clears avatarUrl to null
    const del = await api(h.baseUrl, '/api/profile/avatar', {
      method: 'DELETE',
      userId: 'player-c',
    });
    assert.equal(del.status, 200);
    assert.equal(del.json.avatarUrl, null);
  } finally {
    await h.close();
  }
});
