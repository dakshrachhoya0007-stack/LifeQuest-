import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { createPremiumPreregService } from '../server/premiumPreregService.ts';
import { createSeasonService } from '../server/seasonService.ts';
import { createSuperadminService } from '../server/superadminService.ts';
import { createFeedbackService } from '../server/feedbackService.ts';
import { createFitnessIntelligenceService } from '../server/fitnessIntelligenceService.ts';
import { registerSkillTreeRoutes } from '../server/skillTreeService.ts';

function withoutSupabaseEnv<T>(fn: () => Promise<T>): Promise<T> {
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

test('Overhaul 1: Single ₹99 Founding Member campaign and retired seasonal ₹250 checkout', async () => {
  await withoutSupabaseEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-overhaul-pricing-'));
    const app = express();
    app.use(express.json());

    const prereg = createPremiumPreregService({ rootDir: tmpDir });
    const seasons = createSeasonService(tmpDir);
    prereg.registerRoutes(app);
    seasons.registerRoutes(app);

    const server = await new Promise<http.Server>(resolve => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const campaignRes = await fetch(`${baseUrl}/api/premium/campaign?country=US`);
      assert.equal(campaignRes.status, 200);
      const campaign = (await campaignRes.json()) as any;
      assert.equal(campaign.success, true);
      assert.equal(campaign.selectedPricing.countryCode, 'IN');
      assert.equal(campaign.selectedPricing.currencyCode, 'INR');
      assert.equal(campaign.selectedPricing.monthlyAmountMinor, 9900);
      assert.equal(campaign.supportedPricing.length, 1);
      assert.equal(campaign.supportedPricing[0].monthlyAmountMinor, 9900);
      assert.equal(campaign.paymentsLaunched, false);

      const retiredInit = await fetch(`${baseUrl}/api/seasons/premium-checkout/init`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'player-pricing-1' },
      });
      assert.equal(retiredInit.status, 410);
      const retiredJson = (await retiredInit.json()) as any;
      assert.equal(retiredJson.retired, true);
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Overhaul 2: 3-Tier RBAC (player / community_tester / super_admin) and Community Testing Hub', async () => {
  await withoutSupabaseEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-overhaul-rbac-'));
    const usersByToken = new Map<string, { userId: string; email: string; appRole?: string }>([
      ['tok-admin', { userId: '11111111-1111-4111-8111-111111111111', email: 'admin@lifequest.test', appRole: 'super_admin' }],
      ['tok-player', { userId: '22222222-2222-4222-8222-222222222222', email: 'player@lifequest.test', appRole: 'player' }],
    ]);

    const verifyBearerUser = async (token: string) => usersByToken.get(token) ?? null;

    const app = express();
    app.use(express.json());

    const superadmin = createSuperadminService({
      rootDir: tmpDir,
      verifyBearerUser,
    });
    const feedback = createFeedbackService(tmpDir, { verifyBearerUser });
    superadmin.registerRoutes(app);
    feedback.registerRoutes(app);

    const server = await new Promise<http.Server>(resolve => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      const playerHeaders = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-player',
      };
      const adminHeaders = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-admin',
      };

      // 1. Player is strictly blocked (403) from Community Testing Hub, Feedback Admin, and Superadmin
      const playerHubDenied = await fetch(`${baseUrl}/api/feedback/tester-hub`, { headers: playerHeaders });
      assert.equal(playerHubDenied.status, 403);

      const playerFeedbackAdminDenied = await fetch(`${baseUrl}/api/feedback/admin/list`, { headers: playerHeaders });
      assert.equal(playerFeedbackAdminDenied.status, 403);

      const playerSuperadminDenied = await fetch(`${baseUrl}/api/superadmin/overview`, { headers: playerHeaders });
      assert.equal(playerSuperadminDenied.status, 403);

      // 2. Super Admin posts testing announcement and promotes player -> community_tester
      const createAnn = await fetch(`${baseUrl}/api/superadmin/testing-announcements`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title: 'Verify Founding Member Pricing & Attribute Sync',
          body: 'Test daily workout completion and confirm Strength/Endurance update.',
          focusArea: 'Fitness Intelligence',
          versionTag: 'v2.6-qa',
          isPinned: true,
        }),
      });
      assert.equal(createAnn.status, 201);

      const promoteRes = await fetch(`${baseUrl}/api/superadmin/users/22222222-2222-4222-8222-222222222222/role`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ role: 'community_tester', reason: 'Beta QA Cohort' }),
      });
      assert.equal(promoteRes.status, 200);
      const promoteJson = (await promoteRes.json()) as any;
      assert.equal(promoteJson.role, 'community_tester');

      // 3. Promoted community_tester accesses Testing Hub & saves checklist progress, still blocked from Admin
      const testerHubRes = await fetch(`${baseUrl}/api/feedback/tester-hub`, { headers: playerHeaders });
      assert.equal(testerHubRes.status, 200);
      const testerHubJson = (await testerHubRes.json()) as any;
      assert.equal(testerHubJson.role, 'community_tester');
      assert.equal(testerHubJson.canAccessTestingHub, true);
      assert.equal(testerHubJson.canAccessAdmin, false);
      assert.ok(testerHubJson.announcements.length >= 1);
      assert.ok(
        testerHubJson.announcements.some(
          (a: any) => a.title === 'Verify Founding Member Pricing & Attribute Sync'
        )
      );

      const saveProgressRes = await fetch(`${baseUrl}/api/feedback/tester-hub/progress`, {
        method: 'POST',
        headers: playerHeaders,
        body: JSON.stringify({
          taskKey: 'qa-attribute-bridge',
          taskTitle: 'Verified Strength attribute gains from workout log',
          status: 'completed',
          notes: 'Strength XP incremented cleanly.',
        }),
      });
      assert.equal(saveProgressRes.status, 201);

      const testerStillBlockedAdmin = await fetch(`${baseUrl}/api/feedback/admin/list`, { headers: playerHeaders });
      assert.equal(testerStillBlockedAdmin.status, 403);
      const testerStillBlockedSuperadmin = await fetch(`${baseUrl}/api/superadmin/overview`, { headers: playerHeaders });
      assert.equal(testerStillBlockedSuperadmin.status, 403);

      // 4. Super Admin revokes community_tester back to player -> immediately returns 403 on Testing Hub
      const revokeRes = await fetch(`${baseUrl}/api/superadmin/users/22222222-2222-4222-8222-222222222222/role`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ role: 'player', reason: 'Cohort ended' }),
      });
      assert.equal(revokeRes.status, 200);

      const revokedHub = await fetch(`${baseUrl}/api/feedback/tester-hub`, { headers: playerHeaders });
      assert.equal(revokedHub.status, 403);
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Overhaul 3: Unified Attribute & XP bridge from Fitness Intelligence workouts into Skill Tree idempotently', async () => {
  await withoutSupabaseEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-overhaul-attr-'));
    const app = express();
    app.use(express.json());

    let skillTreeController: ReturnType<typeof registerSkillTreeRoutes> | null = null;
    const fitnessIntel = createFitnessIntelligenceService(tmpDir, {
      onWorkoutCompleted: async ({ userId, workout, timezone }) => {
        if (!skillTreeController) return undefined;
        const activityType =
          workout.category === 'cardio' || workout.category === 'endurance'
            ? 'cardio_workout'
            : workout.category === 'mobility'
            ? 'recovery_habit'
            : 'strength_workout';
        const durationMinutes = Math.max(
          5,
          Math.round((workout.durationSeconds || 0) / 60) || (workout.setsCount || 1) * 3
        );
        const awarded = await skillTreeController.awardVerifiedActivityInternal({
          userId,
          activityType,
          idempotencyKey: `fitness_workout:${workout.id}`,
          sourceType: 'fitness_workout',
          sourceId: workout.id,
          metadata: {
            durationMinutes,
            repetitions: workout.totalReps || 0,
          },
          timezone,
          createdAtIso: workout.performedAt,
        });
        if (!awarded) return undefined;
        return {
          attributeId: awarded.attributeId,
          xpAwarded: awarded.xpAwarded,
          duplicate: awarded.duplicate,
          newLevel: awarded.newLevel,
        };
      },
    });
    fitnessIntel.registerRoutes(app);
    skillTreeController = registerSkillTreeRoutes(app, tmpDir);

    const server = await new Promise<http.Server>(resolve => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      const headers = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'attr-bridge-tester',
      };

      const logPayload = {
        exerciseName: 'Bench Press',
        category: 'strength',
        durationSeconds: 2700,
        rpe: 7,
        idempotencyKey: 'workout-bridge-idem-1',
        sets: [
          { setNumber: 1, reps: 8, weightKg: 70, completed: true },
          { setNumber: 2, reps: 8, weightKg: 70, completed: true },
          { setNumber: 3, reps: 8, weightKg: 70, completed: true },
        ],
      };

      const logRes = await fetch(`${baseUrl}/api/fitness/workouts`, {
        method: 'POST',
        headers,
        body: JSON.stringify(logPayload),
      });
      assert.equal(logRes.status, 201);
      const logJson = (await logRes.json()) as any;
      assert.equal(logJson.deduplicated, false);
      assert.ok(logJson.attributeAward);
      assert.equal(logJson.attributeAward.attributeId, 'strength');
      assert.ok(logJson.attributeAward.xpAwarded > 0);

      // Replaying the same idempotencyKey must NOT grant duplicate Skill Tree XP
      const replayRes = await fetch(`${baseUrl}/api/fitness/workouts`, {
        method: 'POST',
        headers,
        body: JSON.stringify(logPayload),
      });
      assert.equal(replayRes.status, 200);
      const replayJson = (await replayRes.json()) as any;
      assert.equal(replayJson.deduplicated, true);

      const skillStateRes = await fetch(`${baseUrl}/api/skill-tree/state?userId=attr-bridge-tester`, {
        headers,
      });
      assert.equal(skillStateRes.status, 200);
      const skillState = (await skillStateRes.json()) as any;
      assert.ok(skillState.state.unifiedAttributes);
      assert.equal(
        skillState.state.unifiedAttributes.strength,
        logJson.attributeAward.xpAwarded
      );
      assert.ok(skillState.state.unifiedAttributes.currentStreakDays >= 1);
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
