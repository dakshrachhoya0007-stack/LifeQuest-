import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  createQuestsClaimService,
  isQuestClaimMatchingPeriod,
  resolveServerPeriodKey,
} from '../server/questsClaimService.ts';
import { createAaaEconomyCardsService } from '../server/aaaEconomyCardsService.ts';
import { createSeasonService } from '../server/seasonService.ts';
import {
  applyPlayerXpProgression,
  getXpRequiredForLevel,
  reconcileLoadedStatsProgression,
} from '../src/utils/levelProgression.ts';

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

test('resolveServerPeriodKey and isQuestClaimMatchingPeriod normalize special -> once and enforce period rollover', () => {
  assert.equal(resolveServerPeriodKey('special', ''), 'once');
  assert.equal(resolveServerPeriodKey('special', 'special'), 'once');
  assert.equal(resolveServerPeriodKey('once', '2026-11-30'), 'once');

  const utcDaily = resolveServerPeriodKey('daily', '', 'UTC');
  const kolkataDaily = resolveServerPeriodKey('daily', '', 'Asia/Kolkata');
  const laDaily = resolveServerPeriodKey('daily', '', 'America/Los_Angeles');
  assert.match(utcDaily, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(kolkataDaily, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(laDaily, /^\d{4}-\d{2}-\d{2}$/);

  const weekly = resolveServerPeriodKey('weekly', '', 'UTC');
  assert.match(weekly, /^\d{4}-W\d{2}$/);

  // Period matching isolates yesterday's daily and last week's weekly claims while honoring legacy 'special' -> 'once'
  assert.equal(
    isQuestClaimMatchingPeriod({ questId: 'q-6', periodKey: 'special' }, 'special', '2026-11-30', '2026-W49'),
    true
  );
  assert.equal(
    isQuestClaimMatchingPeriod({ questId: 'q-6', periodKey: 'once' }, 'special', '2026-11-30', '2026-W49'),
    true
  );
  assert.equal(
    isQuestClaimMatchingPeriod({ questId: 'q-1', periodKey: '2026-11-29' }, 'daily', '2026-11-30', '2026-W49'),
    false
  );
  assert.equal(
    isQuestClaimMatchingPeriod({ questId: 'q-1', periodKey: '2026-11-30' }, 'daily', '2026-11-30', '2026-W49'),
    true
  );
  assert.equal(
    isQuestClaimMatchingPeriod({ questId: 'q-4', periodKey: '2026-W48' }, 'weekly', '2026-11-30', '2026-W49'),
    false
  );
  assert.equal(
    isQuestClaimMatchingPeriod({ questId: 'q-4', periodKey: '2026-W49' }, 'weekly', '2026-11-30', '2026-W49'),
    true
  );
});

test('questsClaimService returns timezone-aware periods and deduplicates legacy special vs once quest claims', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-claims-sync-'));
    const ledgerPath = path.join(tmpDir, '.lifequest_quests_ledger.json');
    // Seed a legacy claim record stored under 'q-6:special'
    fs.writeFileSync(
      ledgerPath,
      JSON.stringify({
        questClaimsByUser: {
          'user-legacy-1': {
            'q-6:special': {
              questId: 'q-6',
              periodKey: 'special',
              playerXpReward: 120,
              goldReward: 90,
              claimedAt: '2026-11-20T10:00:00.000Z',
            },
          },
        },
        dynamicClaimsByUser: {},
        achievementClaimsByUser: {},
      }),
      'utf8'
    );

    const goldCredits: number[] = [];
    const service = createQuestsClaimService(tmpDir, {
      creditGold: async (_uid, amount) => {
        goldCredits.push(amount);
        return { wallet: { goldBalance: amount } };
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
        'x-lifequest-user-id': 'user-legacy-1',
      };

      // claims-state normalizes legacy 'special' -> 'once' and returns timezone-computed periods
      const stateRes = await fetch(
        `${baseUrl}/api/quests/claims-state?timezone=${encodeURIComponent('Asia/Kolkata')}`,
        { headers }
      );
      assert.equal(stateRes.status, 200);
      const stateJson = (await stateRes.json()) as any;
      assert.equal(stateJson.questClaims[0].questId, 'q-6');
      assert.equal(stateJson.questClaims[0].periodKey, 'once');
      assert.match(stateJson.currentDailyPeriod, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(stateJson.currentWeeklyPeriod, /^\d{4}-W\d{2}$/);

      // Re-claiming q-6 (either with 'once' or 'special') must be rejected with 409 because of legacy claim
      const dupOnce = await fetch(`${baseUrl}/api/quests/claim`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ questId: 'q-6', periodKey: 'once', timezone: 'Asia/Kolkata' }),
      });
      assert.equal(dupOnce.status, 409);
      assert.equal(goldCredits.length, 0);

      // Fresh user claiming q-6 records periodKey 'once'
      const freshHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'user-fresh-1',
      };
      const freshClaim = await fetch(`${baseUrl}/api/quests/claim`, {
        method: 'POST',
        headers: freshHeaders,
        body: JSON.stringify({ questId: 'q-6', periodKey: 'special' }),
      });
      assert.equal(freshClaim.status, 200);
      const freshJson = (await freshClaim.json()) as any;
      assert.equal(freshJson.periodKey, 'once');
      assert.deepEqual(goldCredits, [90]);

      const freshState = await fetch(`${baseUrl}/api/quests/claims-state`, { headers: freshHeaders });
      assert.equal(freshState.status, 200);
      const freshStateJson = (await freshState.json()) as any;
      assert.equal(freshStateJson.questClaims[0].periodKey, 'once');
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('ack-profile-gold prevents double-crediting season milestone gold across profile treasury reloads', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-gold-sync-'));
    const economy = createAaaEconomyCardsService(tmpDir);
    const seasons = createSeasonService(tmpDir, {
      onGrantGold: async (userId, amount, source, idempotencyKey) => {
        await economy.creditGold(userId, amount, source, idempotencyKey);
      },
    });

    const app = express();
    app.use(express.json());
    economy.registerRoutes(app);
    seasons.registerRoutes(app);

    const server = await new Promise<http.Server>(resolve => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      const headers = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'gold-sync-user',
      };

      // 1. Seed initial Supabase profile balance of 300 Gold into wallet
      const initSync = await fetch(`${baseUrl}/api/economy/sync-initial-gold`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ gold: 300, fromSupabaseProfile: true }),
      });
      assert.equal(initSync.status, 200);
      const initWallet = (await initSync.json()) as any;
      assert.equal(initWallet.wallet.goldBalance, 300);

      // 2. Earn enough Season XP to reach Tier 1 (100 XP)
      await seasons.applyVerifiedSeasonProgress({
        userId: 'gold-sync-user',
        username: 'Tester',
        activityType: 'strength_workout',
        idempotencyKey: 'wk-sync-1',
      });
      await seasons.applyVerifiedSeasonProgress({
        userId: 'gold-sync-user',
        username: 'Tester',
        activityType: 'strength_workout',
        idempotencyKey: 'wk-sync-2',
      });

      const stateRes = await fetch(`${baseUrl}/api/seasons/state`, { headers });
      const stateJson = (await stateRes.json()) as any;
      const tier1Id = stateJson.season.milestones[0].id;

      // 3. Claim Tier 1 Free reward (+40 Gold)
      const claimRes = await fetch(`${baseUrl}/api/seasons/claim-milestone`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ milestoneId: tier1Id, track: 'free' }),
      });
      assert.equal(claimRes.status, 200);
      const claimJson = (await claimRes.json()) as any;
      assert.equal(claimJson.rewardGold, 40);

      // Wallet balance should now be 340
      const wAfterClaim = await fetch(`${baseUrl}/api/economy/wallet`, { headers });
      const wAfterClaimJson = (await wAfterClaim.json()) as any;
      assert.equal(wAfterClaimJson.wallet.goldBalance, 340);

      // 4. Mirror reward to Supabase profile (profileGold -> 340) and acknowledge it
      const ackRes = await fetch(`${baseUrl}/api/economy/ack-profile-gold`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ profileGold: 340 }),
      });
      assert.equal(ackRes.status, 200);

      // 5. Simulate page refresh re-syncing profile.gold_balance (340) -> balance must remain 340 (no +40 double credit)
      const reloadSync = await fetch(`${baseUrl}/api/economy/sync-initial-gold`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ gold: 340, fromSupabaseProfile: true }),
      });
      assert.equal(reloadSync.status, 200);
      const reloadJson = (await reloadSync.json()) as any;
      assert.equal(reloadJson.wallet.goldBalance, 340);

      // 6. Genuine external Supabase-earned reward (e.g. +50 Gold -> profileGold 390) adds only +50 delta
      const externalSync = await fetch(`${baseUrl}/api/economy/sync-initial-gold`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ gold: 390, fromSupabaseProfile: true }),
      });
      assert.equal(externalSync.status, 200);
      const externalJson = (await externalSync.json()) as any;
      assert.equal(externalJson.wallet.goldBalance, 390);
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('XP progression curve matches SQL get_xp_required_for_level formula and never downgrades existing stats', () => {
  assert.equal(getXpRequiredForLevel(1), 150);
  assert.equal(getXpRequiredForLevel(2), Math.round(115 + Math.pow(2, 1.72) * 38));
  assert.equal(getXpRequiredForLevel(5), Math.round(115 + Math.pow(5, 1.72) * 38));
  assert.equal(getXpRequiredForLevel(10), Math.round(115 + Math.pow(10, 1.72) * 38));

  const res = applyPlayerXpProgression(1, 100, 150, 80);
  assert.equal(res.level, 2);
  assert.equal(res.playerXP, 30);
  assert.equal(res.playerXPNextLevel, getXpRequiredForLevel(2));
  assert.equal(res.levelsGained, 1);

  // Preserves higher existing threshold and never drops level or XP
  const preserved = reconcileLoadedStatsProgression({
    level: 8,
    playerXP: 412,
    playerXPNextLevel: 5000,
  });
  assert.equal(preserved.level, 8);
  assert.equal(preserved.playerXP, 412);
  assert.equal(preserved.playerXPNextLevel, 5000);
});
