import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  DUNGEON_BOSS_BASE_HP,
  DUNGEON_BOSS_HP_MULTIPLIER,
  MAX_DAILY_DUNGEON_COMPLETIONS,
  computeDungeonBossMaxHp,
  getBossSpecForDungeonLevel,
  getRequiredStrengthForFloor,
} from '../src/data/shadowDungeonData.ts';
import { formatDungeonHp } from '../src/utils/numberFormat.ts';
import { createFighterFromSpec } from '../src/components/Combat/ShadowDungeon/combatSimulation.ts';
import { createDungeonService } from '../server/dungeonService.ts';
import { createWorkoutService } from '../server/workoutService.ts';
import {
  createAetherVisionProofRegistry,
  registerAetherVisionProofRoutes,
} from '../server/aetherVisionProof.ts';
import { createNotificationService } from '../server/notificationService.ts';
import {
  FEEDBACK_RECIPIENT_EMAIL,
  createFeedbackService,
  type FeedbackEmailDispatchPayload,
} from '../server/feedbackService.ts';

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
  app.use(express.json({ limit: '10mb' }));
  configure(app);
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  };
}

// 1x1 valid transparent PNG
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test('Part 1: Dungeon Boss HP scales exactly by 8.36x per floor without overflow and formats cleanly', () => {
  assert.equal(DUNGEON_BOSS_BASE_HP, 100);
  assert.equal(DUNGEON_BOSS_HP_MULTIPLIER, 8.36);

  const f1 = computeDungeonBossMaxHp(1, 'normal');
  const f2 = computeDungeonBossMaxHp(2, 'normal');
  const f3 = computeDungeonBossMaxHp(3, 'normal');
  const f10 = computeDungeonBossMaxHp(10, 'normal');
  const f100 = computeDungeonBossMaxHp(100, 'normal');

  assert.equal(f1, 100);
  assert.equal(f2, 836);
  assert.equal(f3, 6988.96);
  assert.ok(f10 > f3 && Number.isFinite(f10));
  assert.ok(f100 > f10 && Number.isFinite(f100));

  // Verify ratio across consecutive floors
  assert.ok(Math.abs(f2 / f1 - 8.36) < 0.001);
  assert.ok(Math.abs(f3 / f2 - 8.36) < 0.001);

  // Verify number formatter
  assert.equal(formatDungeonHp(100), '100');
  assert.equal(formatDungeonHp(836), '836');
  assert.equal(formatDungeonHp(6988.96), '6,988.96');
  assert.equal(formatDungeonHp(4_090_000), '4.09M');
  assert.match(formatDungeonHp(f100), /e\+/i);

  // Verify low dungeon rewards strictly enforced
  const spec1 = getBossSpecForDungeonLevel(1, 'normal');
  const spec100 = getBossSpecForDungeonLevel(100, 'hell');
  assert.ok(spec1.rewardXp <= 70 && spec1.rewardGold <= 50);
  assert.ok(spec100.rewardXp <= 70 && spec100.rewardGold <= 50);
});

test('Part 1: Server enforces Strength requirement, 2/day limit, boss HP reload persistence, and anti-duplicate claims', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-dungeon-u04-'));
    const goldCredits: Array<{ userId: string; amount: number; key?: string }> = [];
    const proofRegistry = createAetherVisionProofRegistry(tmpDir);
    let fakeNow = Date.now();
    const workoutService = createWorkoutService(tmpDir, {
      consumeVisionProofJti: proofRegistry.consumeJti,
    });
    const dungeonService = createDungeonService(tmpDir, {
      creditGold: async (userId, amount, _src, key) => {
        goldCredits.push({ userId, amount, key });
      },
      getVerifiedStrength: userId => workoutService.getUserWorkoutMetricsSync(userId).verifiedStrength,
    });

    const srv = await startTempServer(app => {
      registerAetherVisionProofRoutes(app, proofRegistry, { nowProvider: () => fakeNow });
      workoutService.registerRoutes(app);
      dungeonService.registerRoutes(app);
    });

    try {
      const uid = 'champion-u04-1';
      const headers = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': uid,
      };

      // 1. Multiple state reloads never re-multiply Floor 1 boss HP (stays 100)
      const s1 = await fetch(`${srv.baseUrl}/api/dungeons/state?timezone=UTC`, { headers }).then(r => r.json());
      const s2 = await fetch(`${srv.baseUrl}/api/dungeons/state?timezone=UTC`, { headers }).then(r => r.json());
      assert.equal(s1.bossSpec.bossMaxHp, 100);
      assert.equal(s2.bossSpec.bossMaxHp, 100);
      assert.equal(s1.dailyCompletionLimit, MAX_DAILY_DUNGEON_COMPLETIONS);
      assert.equal(s1.playerStrength, 0);

      // 2. Start Floor 1 -> succeeds
      const start1 = await fetch(`${srv.baseUrl}/api/dungeons/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetLevel: 1, difficulty: 'normal', timezone: 'UTC' }),
      }).then(r => r.json());
      assert.equal(start1.success, true);
      const enc1 = start1.activeEncounter;
      assert.equal(enc1.bossMaxHp, 100);

      // Simulate time passing beyond MIN_ROOM_CLEAR_DURATION_MS by adjusting ledger timestamps?
      // Wait: instead of touching files directly, let's test mid-combat bossHp checkpointing and restore!
      // Set roomIndex to 2 via ledger only after verifying progress checkpointing in Room 3:
      const ledgerPath = path.join(tmpDir, '.lifequest_dungeons.json');
      const ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
      ledger.players[uid].activeEncounter.currentRoomIndex = 2;
      ledger.players[uid].activeEncounter.roomStartedAt = Date.now() - 10_000;
      fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));

      // Checkpoint boss damage to 42.5 HP
      const progRes = await fetch(`${srv.baseUrl}/api/dungeons/progress`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ encounterId: enc1.encounterId, bossHp: 42.5, playerHp: 120 }),
      }).then(r => r.json());
      assert.equal(progRes.success, true);
      assert.equal(progRes.bossHp, 42.5);

      // Reload state: bossMaxHp stays 100 (never inflated or re-multiplied) and bossHp stays 42.5
      const reloaded = await fetch(`${srv.baseUrl}/api/dungeons/state?timezone=UTC`, { headers }).then(r => r.json());
      assert.equal(reloaded.activeEncounter.bossMaxHp, 100);
      assert.equal(reloaded.activeEncounter.bossHp, 42.5);

      // Frontend combatSimulation restores bossHp 42.5 on reload
      const bossSpec = reloaded.activeEncounter.rooms[2].enemies.find((e: any) => e.isBoss);
      const restoredFighter = createFighterFromSpec(reloaded.activeEncounter, bossSpec, 0);
      assert.equal(restoredFighter.hp, 42.5);
      assert.equal(restoredFighter.maxHp, 100);

      // Clear Room 3 (Victory #1)
      const room3EnemyIds = enc1.rooms[2].enemies.map((e: any) => e.id);
      const win1 = await fetch(`${srv.baseUrl}/api/dungeons/room-clear`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          encounterId: enc1.encounterId,
          roomIndex: 2,
          defeatedEnemyIds: room3EnemyIds,
          remainingHp: 110,
          damageDealt: 150,
          timezone: 'UTC',
        }),
      }).then(r => r.json());
      assert.equal(win1.success, true);
      assert.equal(win1.encounterCompleted, true);
      assert.equal(win1.dailyCompletionsToday, 1);
      assert.equal(win1.dailyRemaining, 1);
      assert.ok(win1.rewards.xp <= 70 && win1.rewards.gold <= 50);

      // Duplicate claim on concluded encounter fails cleanly with 409
      const dupClaim = await fetch(`${srv.baseUrl}/api/dungeons/room-clear`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          encounterId: enc1.encounterId,
          roomIndex: 2,
          defeatedEnemyIds: room3EnemyIds,
          remainingHp: 110,
          damageDealt: 150,
        }),
      });
      assert.equal(dupClaim.status, 409);

      // 3. Attempting Floor 2 WITHOUT enough Strength fails even if client tampers playerStats.strength = 9999!
      const reqStrFloor2 = getRequiredStrengthForFloor(2);
      assert.equal(reqStrFloor2, 5);
      const blockedStr = await fetch(`${srv.baseUrl}/api/dungeons/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetLevel: 2,
          difficulty: 'normal',
          timezone: 'UTC',
          playerStats: { strength: 9999, level: 99 },
        }),
      });
      assert.equal(blockedStr.status, 403);
      const blockedBody = await blockedStr.json();
      assert.equal(blockedBody.strengthLocked, true);

      // Same-day farming (3 workouts in 1 day) stays capped below Floor 2 Strength requirement (5)
      for (let i = 0; i < 3; i++) {
        const reps = 24 + i;
        const startRes = await fetch(`${srv.baseUrl}/api/vision/live-session/start`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ protocol: 'squat' }),
        }).then(r => r.json());
        assert.equal(startRes.success, true);
        fakeNow += 600_000;
        const repEvents = Array.from({ length: reps }, (_, idx) => ({
          exercise: 'squat',
          startedAtMs: idx * 1400,
          peakAtMs: idx * 1400 + 550,
          completedAtMs: idx * 1400 + 1150,
          cycleDurationMs: 1150,
        }));
        const proofRes = await fetch(`${srv.baseUrl}/api/vision/verify-live-session`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            exerciseType: 'squat',
            repCount: reps,
            holdSeconds: 0,
            durationSec: 600,
            trackedFrames: 30,
            isSandboxDemo: false,
            confidence: 92,
            liveSessionToken: startRes.liveSessionToken,
            repEvents,
          }),
        }).then(r => r.json());
        assert.equal(proofRes.success, true);
        const logRes = await fetch(`${srv.baseUrl}/api/workouts/log`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            exerciseType: 'squat',
            exerciseName: 'Squats',
            durationMinutes: 10,
            repetitions: reps,
            verifiedWithAetherVision: true,
            visionProof: proofRes.visionProof,
            idempotencyKey: `wk-str-${i}`,
            timezone: 'UTC',
          }),
        });
        assert.equal(logRes.status, 200);
      }
      const blockedSameDay = await fetch(`${srv.baseUrl}/api/dungeons/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetLevel: 2, difficulty: 'normal', timezone: 'UTC' }),
      });
      assert.equal(blockedSameDay.status, 403);

      // Multi-day consistency across 6 separate days earns >= 10 Strength legitimately
      const workoutsLedgerPath = path.join(tmpDir, '.lifequest_workouts.json');
      const wkLedger = JSON.parse(fs.readFileSync(workoutsLedgerPath, 'utf8'));
      for (let d = 0; d < 6; d++) {
        const dayStr = `2026-11-${String(10 + d).padStart(2, '0')}T12:00:00.000Z`;
        for (let sIdx = 0; sIdx < 2; sIdx++) {
          wkLedger.users[uid].sessions.push({
            id: `fit-multiday-${d}-${sIdx}`,
            userId: uid,
            exerciseType: 'squat',
            exerciseName: 'Squats',
            durationMinutes: 10,
            repetitions: 25,
            verifiedWithAetherVision: true,
            created_at: dayStr,
            xp_awarded: 70,
            gold_awarded: 35,
            aether_points_awarded: 20,
          });
        }
      }
      fs.writeFileSync(workoutsLedgerPath, JSON.stringify(wkLedger, null, 2));

      // 4. Now Floor 2 succeeds with 836 HP boss!
      const start2 = await fetch(`${srv.baseUrl}/api/dungeons/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetLevel: 2, difficulty: 'normal', timezone: 'UTC' }),
      }).then(r => r.json());
      assert.equal(start2.success, true);
      assert.equal(start2.activeEncounter.bossMaxHp, 836);

      // Complete Floor 2 (Victory #2 today)
      const ledger2 = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
      ledger2.players[uid].activeEncounter.currentRoomIndex = 2;
      ledger2.players[uid].activeEncounter.roomStartedAt = Date.now() - 10_000;
      fs.writeFileSync(ledgerPath, JSON.stringify(ledger2, null, 2));

      const enc2 = start2.activeEncounter;
      const win2 = await fetch(`${srv.baseUrl}/api/dungeons/room-clear`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          encounterId: enc2.encounterId,
          roomIndex: 2,
          defeatedEnemyIds: enc2.rooms[2].enemies.map((e: any) => e.id),
          remainingHp: 90,
          damageDealt: 900,
          timezone: 'UTC',
        }),
      }).then(r => r.json());
      assert.equal(win2.success, true);
      assert.equal(win2.dailyCompletionsToday, 2);
      assert.equal(win2.dailyRemaining, 0);

      // 5. 3rd dungeon attempt on the same day is blocked server-side with 429
      const blockedDaily = await fetch(`${srv.baseUrl}/api/dungeons/start`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetLevel: 2, difficulty: 'normal', timezone: 'UTC' }),
      });
      assert.equal(blockedDaily.status, 429);
      const blockedDailyJson = await blockedDaily.json();
      assert.equal(blockedDailyJson.dailyLimitReached, true);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Part 2: Feedback & Bug Reports end-to-end validation, email dispatch honesty, admin auth & notifications', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-feedback-u04-'));
    const prevAdminKey = process.env.LIFEQUEST_ADMIN_KEY;
    process.env.LIFEQUEST_ADMIN_KEY = 'u04-test-admin-secret';

    const sentEmails: FeedbackEmailDispatchPayload[] = [];
    let simulateEmailFailure = false;

    const notificationService = createNotificationService(tmpDir);
    const feedbackService = createFeedbackService(tmpDir, {
      sendEmail: async payload => {
        sentEmails.push(payload);
        if (simulateEmailFailure) {
          return { delivered: false, status: 'failed', provider: 'custom', error: 'Simulated SMTP down' };
        }
        return { delivered: true, status: 'sent', provider: 'custom' };
      },
      onNotifyUser: async params => {
        await notificationService.emitNotification({
          userId: params.userId,
          category: 'player_progression',
          preferenceKey: 'achievement',
          eventKey: params.eventKey,
          type: 'feedback_status_update',
          title: params.title,
          body: params.body,
          actionTab: 'feedback',
          payload: params.payload,
          bypassPreferences: true,
        });
      },
    });

    const srv = await startTempServer(app => {
      notificationService.registerRoutes(app);
      feedbackService.registerRoutes(app);
    });

    try {
      const userAHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'user-feedback-a',
      };
      const userBHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'user-feedback-b',
      };

      // 1. Valid Bug Report with valid PNG screenshot -> saves & sends email to Darkforgestudio@gmail.com
      const bugRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: userAHeaders,
        body: JSON.stringify({
          submissionType: 'bug_report',
          category: 'Bug Report',
          priority: 'High',
          title: 'Floor 3 HP decimals clip on narrow screens',
          description: 'When fighting Floor 3 boss, the HP text should wrap or abbreviate cleanly.',
          username: 'Aria',
          attachmentDataUrl: VALID_PNG_DATA_URL,
          attachmentFilename: 'bug-screen.png',
        }),
      });
      assert.equal(bugRes.status, 201);
      const bugJson = await bugRes.json();
      assert.equal(bugJson.success, true);
      assert.equal(bugJson.emailDelivered, true);
      assert.equal(bugJson.emailStatus, 'sent');
      assert.equal(bugJson.report.status, 'Submitted');
      assert.match(bugJson.report.ticketNumber, /^LQ-\d{4}-\d{4,}$/);
      assert.equal(bugJson.report.userId, 'user-feedback-a');

      assert.equal(sentEmails.length, 1);
      assert.equal(sentEmails[0].to, FEEDBACK_RECIPIENT_EMAIL);
      assert.equal(sentEmails[0].to, 'Darkforgestudio@gmail.com');
      assert.ok(sentEmails[0].text.includes(bugJson.report.id));
      assert.ok(sentEmails[0].text.includes('Bug Report'));
      assert.ok(sentEmails[0].text.includes('user-feedback-a'));
      assert.ok(sentEmails[0].attachment?.filename === 'bug-screen.png');

      // 2. Reject spoofed SVG attachment
      const badSvg = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: userAHeaders,
        body: JSON.stringify({
          submissionType: 'general_feedback',
          category: 'Feature Request',
          title: 'Test SVG block',
          description: 'Trying to upload an SVG image payload which must be rejected.',
          attachmentDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        }),
      });
      assert.equal(badSvg.status, 400);

      // 3. Duplicate submission within 60s -> 409
      const dupRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: userAHeaders,
        body: JSON.stringify({
          submissionType: 'bug_report',
          category: 'Bug Report',
          title: 'Floor 3 HP decimals clip on narrow screens',
          description: 'When fighting Floor 3 boss, the HP text should wrap or abbreviate cleanly.',
        }),
      });
      assert.equal(dupRes.status, 409);

      // 4. Email failure MUST NOT fail/delete report & MUST report emailDelivered: false honestly
      simulateEmailFailure = true;
      const genRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: userAHeaders,
        body: JSON.stringify({
          submissionType: 'general_feedback',
          category: 'Feature Request',
          title: 'Add guild training leaderboard filter',
          description: 'It would be great to filter weekly leaderboards by guild roster.',
        }),
      });
      assert.equal(genRes.status, 201);
      const genJson = await genRes.json();
      assert.equal(genJson.success, true);
      assert.equal(genJson.emailDelivered, false);
      assert.equal(genJson.emailStatus, 'failed');
      assert.equal(genJson.report.emailStatus, 'failed');

      // 5. History isolation: User B cannot see User A's submissions
      const historyA = await fetch(`${srv.baseUrl}/api/feedback/my`, { headers: userAHeaders }).then(r => r.json());
      const historyB = await fetch(`${srv.baseUrl}/api/feedback/my`, { headers: userBHeaders }).then(r => r.json());
      assert.equal(historyA.reports.length, 2);
      assert.equal(historyB.reports.length, 0);

      // 6. Rate limiting (5 submissions max per 15 min)
      for (let i = 0; i < 3; i++) {
        const okRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
          method: 'POST',
          headers: userAHeaders,
          body: JSON.stringify({
            submissionType: 'general_feedback',
            category: 'Gameplay Feedback',
            title: `Idea number ${i + 1}`,
            description: `Detailed improvement description item number ${i + 1}.`,
          }),
        });
        assert.equal(okRes.status, 201);
      }
      const rateLimited = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: userAHeaders,
        body: JSON.stringify({
          submissionType: 'general_feedback',
          category: 'Other',
          title: 'Sixth submission should rate limit',
          description: 'This sixth submission within 15 minutes must be throttled cleanly.',
        }),
      });
      assert.equal(rateLimited.status, 429);

      // 7. Admin routes fail closed without valid admin key
      const unauthAdmin = await fetch(`${srv.baseUrl}/api/feedback/admin/list`);
      assert.equal(unauthAdmin.status, 401);

      const wrongKeyAdmin = await fetch(`${srv.baseUrl}/api/feedback/admin/list`, {
        headers: { 'x-lifequest-admin-key': 'wrong-key' },
      });
      assert.equal(wrongKeyAdmin.status, 403);

      // 8. Admin notifications & status update emits user notification
      const adminHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-admin-key': 'u04-test-admin-secret',
      };
      const alertsBefore = await fetch(`${srv.baseUrl}/api/feedback/admin/notifications`, {
        headers: adminHeaders,
      }).then(r => r.json());
      assert.equal(alertsBefore.unreadCount, 5);

      await fetch(`${srv.baseUrl}/api/feedback/admin/notifications/read`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ markAll: true }),
      });
      const alertsAfter = await fetch(`${srv.baseUrl}/api/feedback/admin/notifications`, {
        headers: adminHeaders,
      }).then(r => r.json());
      assert.equal(alertsAfter.unreadCount, 0);

      const statusRes = await fetch(`${srv.baseUrl}/api/feedback/admin/status`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({
          reportId: bugJson.report.id,
          status: 'Resolved',
          adminNotes: 'Fixed numeric abbreviations in ShadowCombatArena HUD.',
        }),
      }).then(r => r.json());
      assert.equal(statusRes.success, true);
      assert.equal(statusRes.report.status, 'Resolved');

      // Submitting user received in-app notification with actionTab: 'feedback'
      const userNotifs = await fetch(`${srv.baseUrl}/api/notifications/state`, {
        headers: userAHeaders,
      }).then(r => r.json());
      const statusNotif = userNotifs.notifications.find(
        (n: any) => n.type === 'feedback_status_update'
      );
      assert.ok(statusNotif);
      assert.equal(statusNotif.actionTab, 'feedback');
      assert.ok(statusNotif.title.includes('Resolved'));
    } finally {
      if (prevAdminKey === undefined) delete process.env.LIFEQUEST_ADMIN_KEY;
      else process.env.LIFEQUEST_ADMIN_KEY = prevAdminKey;
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
