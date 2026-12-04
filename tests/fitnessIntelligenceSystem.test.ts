import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { createFitnessIntelligenceService } from '../server/fitnessIntelligenceService.ts';
import { createRecordsMuseumService } from '../server/recordsMuseumService.ts';
import { createAiMentorService } from '../server/aiMentorService.ts';
import { isExerciseAvailableForEquipment, getCatalogExerciseById } from '../src/data/fitnessExerciseCatalog.ts';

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

function makeHeaders(userId?: string): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (userId) h['x-lifequest-user-id'] = userId;
  return h;
}

test('FI-1: Profile & workout persistence across server re-instantiation', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-fi-persist-'));
    try {
      const svc1 = createFitnessIntelligenceService(tmpDir);
      const srv1 = await startTempServer(app => svc1.registerRoutes(app));
      try {
        const putRes = await fetch(`${srv1.baseUrl}/api/fitness/profile`, {
          method: 'PUT',
          headers: makeHeaders('fi-user-1'),
          body: JSON.stringify({
            experienceLevel: 'experienced',
            trainingGoals: ['strength', 'muscle_building'],
            preferredExerciseTypes: ['strength_weighted', 'bodyweight'],
            availableEquipment: ['barbell', 'bench', 'dumbbells'],
            targetWeeklyFrequency: 4,
            targetSessionMinutes: 50,
            preferredWeightUnit: 'lbs',
            preferredDistanceUnit: 'mi',
            recoveryPreference: 'high_readiness',
            injuriesOrLimitations: 'Mild left wrist strain',
          }),
        });
        assert.equal(putRes.status, 200);
        const putBody = await putRes.json();
        assert.equal(putBody.profile.configuredByUser, true);
        assert.equal(putBody.profile.experienceLevel, 'experienced');
        assert.equal(putBody.profile.preferredWeightUnit, 'lbs');

        const postRes = await fetch(`${srv1.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: makeHeaders('fi-user-1'),
          body: JSON.stringify({
            exerciseId: 'bench_press',
            sets: [
              { setNumber: 1, reps: 8, weightKg: 80, restSeconds: 90, completed: true },
              { setNumber: 2, reps: 8, weightKg: 85, restSeconds: 90, completed: true },
            ],
            durationSeconds: 1800,
            rpe: 8,
            notes: 'Clean pause reps',
            timezone: 'UTC',
          }),
        });
        assert.equal(postRes.status, 201);
      } finally {
        await srv1.close();
      }

      // Fresh service instance simulates server restart reading from persisted ledger
      const svc2 = createFitnessIntelligenceService(tmpDir);
      const srv2 = await startTempServer(app => svc2.registerRoutes(app));
      try {
        const stateRes = await fetch(`${srv2.baseUrl}/api/fitness/state?timeframe=30d&timezone=UTC`, {
          headers: makeHeaders('fi-user-1'),
        });
        assert.equal(stateRes.status, 200);
        const state = await stateRes.json();
        assert.equal(state.profile.experienceLevel, 'experienced');
        assert.equal(state.profile.injuriesOrLimitations, 'Mild left wrist strain');
        assert.equal(state.workouts.length, 1);
        assert.equal(state.workouts[0].exerciseId, 'bench_press');
        assert.equal(state.workouts[0].volumeKg, 8 * 80 + 8 * 85);
        assert.equal(state.analytics.totalWorkouts, 1);
      } finally {
        await srv2.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('FI-2: Editing & deleting workouts updates audit trail and recomputes PRs cleanly (including Records Museum sync)', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-fi-edit-'));
    try {
      const museumSvc = createRecordsMuseumService(tmpDir);
      const fiSvc = createFitnessIntelligenceService(tmpDir, {
        onRecordsUpdated: async ({ userId, records }) => {
          await museumSvc.syncStructuredWorkoutPRs({ userId, records });
        },
      });
      const srv = await startTempServer(app => {
        fiSvc.registerRoutes(app);
        museumSvc.registerRoutes(app);
      });

      try {
        const h = makeHeaders('fi-user-edit');
        const w1 = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'squat_barbell',
            sets: [{ setNumber: 1, reps: 5, weightKg: 140, restSeconds: 120, completed: true }],
            durationSeconds: 1200,
          }),
        }).then(r => r.json());
        assert.equal(w1.success, true);
        assert.equal(w1.personalRecords.find((p: any) => p.metricType === 'max_weight').numericValue, 140);

        let museumBefore = await fetch(`${srv.baseUrl}/api/museum/records`, { headers: h }).then(r => r.json());
        const museumPrBefore = museumBefore.records.find((r: any) => r.metricKey === 'fitness_pr:max_weight:squat_barbell');
        assert.ok(museumPrBefore, 'Expected synced barbell squat max_weight PR in Records Museum');
        assert.equal(museumPrBefore.numericValue, 140);

        // Downward correction from 140kg -> 80kg must remove stale 140kg PR everywhere
        const editRes = await fetch(`${srv.baseUrl}/api/fitness/workouts/${w1.workout.id}`, {
          method: 'PATCH',
          headers: h,
          body: JSON.stringify({
            sets: [{ setNumber: 1, reps: 5, weightKg: 80, restSeconds: 120, completed: true }],
            editReason: 'Corrected typo from 140kg to 80kg',
          }),
        });
        assert.equal(editRes.status, 200);
        const edited = await editRes.json();
        assert.equal(edited.workout.editCount, 1);
        assert.equal(edited.workout.maxWeightKg, 80);
        assert.equal(edited.workout.volumeKg, 400);
        assert.equal(edited.personalRecords.find((p: any) => p.metricType === 'max_weight').numericValue, 80);

        const museumAfterEdit = await fetch(`${srv.baseUrl}/api/museum/records`, { headers: h }).then(r => r.json());
        const museumPrAfterEdit = museumAfterEdit.records.find((r: any) => r.metricKey === 'fitness_pr:max_weight:squat_barbell');
        assert.equal(museumPrAfterEdit.numericValue, 80);

        // Audit trail must hold both create and edit entries immutably
        const auditRes = await fetch(`${srv.baseUrl}/api/fitness/workouts/${w1.workout.id}/audit`, { headers: h });
        assert.equal(auditRes.status, 200);
        const audit = await auditRes.json();
        assert.equal(audit.logs.length, 2);
        assert.equal(audit.logs[0].action, 'edit');
        assert.equal(audit.logs[0].editReason, 'Corrected typo from 140kg to 80kg');
        assert.equal(audit.logs[1].action, 'create');

        // Delete removes workout & recalculates derived PRs to zero
        const delRes = await fetch(`${srv.baseUrl}/api/fitness/workouts/${w1.workout.id}`, {
          method: 'DELETE',
          headers: h,
          body: JSON.stringify({ reason: 'Test cleanup' }),
        });
        assert.equal(delRes.status, 200);
        const delBody = await delRes.json();
        assert.equal(delBody.workouts.length, 0);
        assert.equal(delBody.personalRecords.length, 0);

        const auditAfterDel = await fetch(`${srv.baseUrl}/api/fitness/workouts/${w1.workout.id}/audit`, { headers: h }).then(r => r.json());
        assert.equal(auditAfterDel.logs.length, 3);
        assert.equal(auditAfterDel.logs[0].action, 'delete');

        const museumAfterDel = await fetch(`${srv.baseUrl}/api/museum/records`, { headers: h }).then(r => r.json());
        assert.equal(museumAfterDel.records.filter((r: any) => String(r.metricKey || '').startsWith('fitness_pr:')).length, 0);
      } finally {
        await srv.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('FI-3 & FI-4: Strict volume protection & segregated PR metrics', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-fi-vol-'));
    try {
      const fiSvc = createFitnessIntelligenceService(tmpDir);
      const srv = await startTempServer(app => fiSvc.registerRoutes(app));
      try {
        const h = makeHeaders('fi-user-vol');
        const pushup = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'pushup',
            sets: [
              { setNumber: 1, reps: 25, weightKg: 99, completed: true },
              { setNumber: 2, reps: 20, weightKg: 50, completed: true },
            ],
            durationSeconds: 420,
          }),
        }).then(r => r.json());
        assert.equal(pushup.workout.volumeApplicable, false);
        assert.equal(pushup.workout.volumeKg, 0);
        assert.equal(pushup.workout.maxWeightKg, 0);
        assert.equal(pushup.workout.totalReps, 45);

        const plank = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'plank',
            sets: [{ setNumber: 1, durationSeconds: 95, weightKg: 40, completed: true }],
            durationSeconds: 95,
          }),
        }).then(r => r.json());
        assert.equal(plank.workout.volumeApplicable, false);
        assert.equal(plank.workout.volumeKg, 0);

        const running = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'running',
            durationSeconds: 1500,
            distanceKm: 5.4,
          }),
        }).then(r => r.json());
        assert.equal(running.workout.volumeApplicable, false);
        assert.equal(running.workout.volumeKg, 0);

        const yoga = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'yoga',
            durationSeconds: 1800,
          }),
        }).then(r => r.json());
        assert.equal(yoga.workout.volumeApplicable, false);
        assert.equal(yoga.workout.volumeKg, 0);

        const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();
        const dbPress = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'dumbbell_shoulder_press',
            sets: [{ setNumber: 1, reps: 10, weightKg: 22.5, completed: true }],
            durationSeconds: 600,
            performedAt: yesterdayIso,
          }),
        }).then(r => r.json());
        assert.equal(dbPress.workout.volumeApplicable, true);
        assert.equal(dbPress.workout.volumeKg, 225);

        const state = dbPress;
        const metricTypes = new Set(state.personalRecords.map((p: any) => p.metricType));
        assert.ok(metricTypes.has('max_weight'));
        assert.ok(metricTypes.has('best_volume'));
        assert.ok(metricTypes.has('max_reps'));
        assert.ok(metricTypes.has('longest_duration'));
        assert.ok(metricTypes.has('longest_distance'));
        assert.ok(metricTypes.has('consistency_streak'));

        // Verify bodyweight/cardio/mobility entries never generate weight PRs
        const weightPrExercises = state.personalRecords
          .filter((p: any) => p.metricType === 'max_weight' || p.metricType === 'best_volume')
          .map((p: any) => p.exerciseId);
        assert.deepEqual(Array.from(new Set(weightPrExercises)), ['dumbbell_shoulder_press']);
      } finally {
        await srv.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('FI-5: Weekly/monthly summaries & timezone boundary handling (America/New_York vs UTC)', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-fi-tz-'));
    try {
      const fiSvc = createFitnessIntelligenceService(tmpDir);
      const srv = await startTempServer(app => fiSvc.registerRoutes(app));
      try {
        const h = makeHeaders('fi-user-tz');
        // Fixed timestamp near midnight UTC: 2026-12-03T03:00:00Z = 2026-12-02 22:00 EST (America/New_York)
        const now = new Date();
        const lateUtcHour = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 2, 0, 0));
        await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'pushup',
            sets: [{ setNumber: 1, reps: 20, completed: true }],
            durationSeconds: 300,
            performedAt: lateUtcHour.toISOString(),
            timezone: 'UTC',
          }),
        });

        const utcState = await fetch(`${srv.baseUrl}/api/fitness/state?timeframe=7d&timezone=UTC`, { headers: h }).then(r => r.json());
        const nyState = await fetch(`${srv.baseUrl}/api/fitness/state?timeframe=7d&timezone=America/New_York`, { headers: h }).then(r => r.json());

        assert.equal(utcState.analytics.weeklySummary.workoutCount, 1);
        assert.equal(utcState.analytics.monthlySummary.workoutCount, 1);
        assert.equal(utcState.analytics.dailySeries.length, 7);
        assert.equal(nyState.analytics.dailySeries.length, 7);
        const utcActiveBucket = utcState.analytics.dailySeries.find((d: any) => d.workoutCount === 1);
        const nyActiveBucket = nyState.analytics.dailySeries.find((d: any) => d.workoutCount === 1);
        assert.ok(utcActiveBucket);
        assert.ok(nyActiveBucket);
        // UTC date key at 02:00 UTC is one calendar day ahead of America/New_York (21:00 or 22:00 previous day)
        assert.notEqual(utcActiveBucket.dateKey, nyActiveBucket.dateKey);
      } finally {
        await srv.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('FI-6, FI-7 & FI-8: Multi-account isolation, IDOR 401/403 enforcement, and honest empty state for new user', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-fi-auth-'));
    try {
      const fiSvc = createFitnessIntelligenceService(tmpDir);
      const srv = await startTempServer(app => fiSvc.registerRoutes(app));
      try {
        // 401 on missing authentication
        const unauthRes = await fetch(`${srv.baseUrl}/api/fitness/state`);
        assert.equal(unauthRes.status, 401);

        // Alpha configures barbell & logs a deadlift
        await fetch(`${srv.baseUrl}/api/fitness/profile`, {
          method: 'PUT',
          headers: makeHeaders('user-alpha'),
          body: JSON.stringify({
            experienceLevel: 'experienced',
            trainingGoals: ['strength'],
            availableEquipment: ['barbell', 'bench'],
            injuriesOrLimitations: 'Left knee sensitivity',
          }),
        });
        const alphaLog = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: makeHeaders('user-alpha'),
          body: JSON.stringify({
            exerciseId: 'deadlift',
            sets: [{ setNumber: 1, reps: 5, weightKg: 130, completed: true }],
            durationSeconds: 1500,
          }),
        }).then(r => r.json());
        const alphaPlan = await fetch(`${srv.baseUrl}/api/fitness/plan/generate`, {
          method: 'POST',
          headers: makeHeaders('user-alpha'),
          body: JSON.stringify({ timezone: 'UTC' }),
        }).then(r => r.json());

        // Beta tries IDOR reads/mutations against Alpha -> must return 403
        const idorQuery = await fetch(`${srv.baseUrl}/api/fitness/state?userId=user-alpha`, {
          headers: makeHeaders('user-beta'),
        });
        assert.equal(idorQuery.status, 403);

        const idorEdit = await fetch(`${srv.baseUrl}/api/fitness/workouts/${alphaLog.workout.id}`, {
          method: 'PATCH',
          headers: makeHeaders('user-beta'),
          body: JSON.stringify({ notes: 'tamper' }),
        });
        assert.equal(idorEdit.status, 403);

        const idorDel = await fetch(`${srv.baseUrl}/api/fitness/workouts/${alphaLog.workout.id}`, {
          method: 'DELETE',
          headers: makeHeaders('user-beta'),
        });
        assert.equal(idorDel.status, 403);

        const idorAudit = await fetch(`${srv.baseUrl}/api/fitness/workouts/${alphaLog.workout.id}/audit`, {
          headers: makeHeaders('user-beta'),
        });
        assert.equal(idorAudit.status, 403);

        const idorPlanSession = await fetch(`${srv.baseUrl}/api/fitness/plan/session`, {
          method: 'PATCH',
          headers: makeHeaders('user-beta'),
          body: JSON.stringify({
            planId: alphaPlan.plan.id,
            sessionId: alphaPlan.plan.sessions[0].id,
            action: 'accept',
          }),
        });
        assert.equal(idorPlanSession.status, 403);

        // Brand new account must receive honest empty state with zero fabricated numbers
        const brandNew = await fetch(`${srv.baseUrl}/api/fitness/state?timeframe=30d&timezone=UTC`, {
          headers: makeHeaders('user-brand-new'),
        }).then(r => r.json());
        assert.equal(brandNew.analytics.isEmpty, true);
        assert.equal(brandNew.analytics.totalWorkouts, 0);
        assert.deepEqual(brandNew.analytics.dailySeries, []);
        assert.deepEqual(brandNew.personalRecords, []);
        assert.equal(brandNew.analytics.insights[0].kind, 'empty_state');
        assert.equal(brandNew.analytics.insights[0].title, 'No Training Telemetry Recorded Yet');

        // Compact AI context for user-beta never leaks user-alpha profile/injuries/workouts
        const betaCtx = await fiSvc.getCompactContextForUser('user-beta', 'UTC');
        assert.equal(betaCtx.totalWorkouts, 0);
        assert.equal(betaCtx.profile.injuriesOrLimitations, '');
      } finally {
        await srv.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('FI-9: AI outage returns honest rule_based_fallback with aiAvailable=false & valid equipment; mock Gemini caches + invalidates on new workout', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-fi-ai-'));
    try {
      // Case A: Gemini missing/outage -> explicit transparent rule_based_fallback
      const fallbackSvc = createFitnessIntelligenceService(tmpDir);
      const mentorFallback = createAiMentorService(tmpDir, {
        geminiModel: 'gemini-4-hydrogen',
        getGeminiClient: () => {
          throw new Error('Gemini API outage');
        },
        parseGeminiJson: <T>(t: string | undefined) => JSON.parse(t || '{}') as T,
        fitnessIntelligenceService: fallbackSvc,
      });

      const srvA = await startTempServer(app => {
        fallbackSvc.registerRoutes(app);
        mentorFallback.registerRoutes(app);
      });

      try {
        const h = makeHeaders('fi-fallback-user');
        await fetch(`${srvA.baseUrl}/api/fitness/profile`, {
          method: 'PUT',
          headers: h,
          body: JSON.stringify({
            experienceLevel: 'beginner',
            trainingGoals: ['bodyweight', 'endurance'],
            availableEquipment: ['none'],
            targetWeeklyFrequency: 3,
          }),
        });

        const planRes = await fetch(`${srvA.baseUrl}/api/fitness/plan/generate`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({ timezone: 'UTC' }),
        }).then(r => r.json());
        assert.equal(planRes.aiMeta.aiAvailable, false);
        assert.equal(planRes.aiMeta.generatedBy, 'rule_based_fallback');
        assert.ok(planRes.aiMeta.aiError);
        assert.equal(planRes.plan.sessions.length, 7);

        // Verify all planned exercises are valid for bodyweight-only ('none') equipment
        for (const sess of planRes.plan.sessions) {
          for (const ex of sess.exercises) {
            const cat = getCatalogExerciseById(ex.exerciseId);
            assert.ok(cat);
            assert.equal(isExerciseAvailableForEquipment(cat!, ['none']), true);
          }
        }

        const recRes = await fetch(`${srvA.baseUrl}/api/mentor/workout-recommendation`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({ focusHint: 'Upper body', timezone: 'UTC' }),
        }).then(r => r.json());
        assert.equal(recRes.recommendation.aiMeta.aiAvailable, false);
        assert.equal(recRes.recommendation.aiMeta.generatedBy, 'rule_based_fallback');

        const progRes = await fetch(`${srvA.baseUrl}/api/mentor/progress-analysis`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({ timezone: 'UTC' }),
        }).then(r => r.json());
        assert.equal(progRes.analysis.aiMeta.aiAvailable, false);
        assert.equal(progRes.analysis.aiMeta.generatedBy, 'rule_based_fallback');

        const dailyRes = await fetch(`${srvA.baseUrl}/api/mentor/daily-guidance`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({ timezone: 'UTC' }),
        }).then(r => r.json());
        assert.equal(dailyRes.guidance.aiMeta.aiAvailable, false);
        assert.equal(dailyRes.guidance.aiMeta.generatedBy, 'rule_based_fallback');
      } finally {
        await srvA.close();
      }

      // Case B: Mock Gemini succeeds -> caches repeated identical requests & invalidates after logging workout
      let geminiCallCount = 0;
      const tmpDirB = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-fi-aicache-'));
      try {
        const cachedSvc = createFitnessIntelligenceService(tmpDirB, {
          geminiModel: 'gemini-4-hydrogen',
          getGeminiClient: () =>
            ({
              models: {
                generateContent: async () => {
                  geminiCallCount += 1;
                  return {
                    text: JSON.stringify({
                      readinessLabel: 'Primed',
                      guidanceTitle: 'Focused Session',
                      message: 'Stay controlled and crisp today.',
                      recommendedAction: '3x10 push-ups',
                      recoveryTip: 'Hydrate well.',
                      alternativeOption: '15m walk',
                      safetyNote: 'Stop on sharp pain.',
                    }),
                  };
                },
              },
            } as any),
          parseGeminiJson: <T>(text: string | undefined) => JSON.parse(text || '{}') as T,
        });
        const mentorCached = createAiMentorService(tmpDirB, {
          geminiModel: 'gemini-4-hydrogen',
          getGeminiClient: () => {
            throw new Error('not called');
          },
          parseGeminiJson: <T>(text: string | undefined) => JSON.parse(text || '{}') as T,
          fitnessIntelligenceService: cachedSvc,
        });
        const srvB = await startTempServer(app => {
          cachedSvc.registerRoutes(app);
          mentorCached.registerRoutes(app);
        });
        try {
          const h = makeHeaders('fi-cache-user');
          const g1 = await fetch(`${srvB.baseUrl}/api/mentor/daily-guidance`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ timezone: 'UTC' }),
          }).then(r => r.json());
          assert.equal(g1.guidance.aiMeta.generatedBy, 'gemini_ai');
          assert.equal(g1.guidance.aiMeta.cached, false);
          assert.equal(geminiCallCount, 1);

          const g2 = await fetch(`${srvB.baseUrl}/api/mentor/daily-guidance`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ timezone: 'UTC' }),
          }).then(r => r.json());
          assert.equal(g2.guidance.aiMeta.cached, true);
          assert.equal(geminiCallCount, 1);

          // Logging a workout clears user's AI cache
          await fetch(`${srvB.baseUrl}/api/fitness/workouts`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({
              exerciseId: 'pushup',
              sets: [{ setNumber: 1, reps: 12, completed: true }],
              durationSeconds: 180,
            }),
          });

          const g3 = await fetch(`${srvB.baseUrl}/api/mentor/daily-guidance`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ timezone: 'UTC' }),
          }).then(r => r.json());
          assert.equal(g3.guidance.aiMeta.cached, false);
          assert.equal(geminiCallCount, 2);
        } finally {
          await srvB.close();
        }
      } finally {
        fs.rmSync(tmpDirB, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('FI-10 & FI-11: Idempotency/rapid duplicate prevention, XP separation, and idempotent Vision sync', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-fi-xp-'));
    try {
      const fiSvc = createFitnessIntelligenceService(tmpDir);
      const srv = await startTempServer(app => fiSvc.registerRoutes(app));
      try {
        const h = makeHeaders('fi-xp-user');
        // Explicit idempotencyKey deduplication
        const first = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'squat_bodyweight',
            sets: [{ setNumber: 1, reps: 20, completed: true }],
            durationSeconds: 300,
            idempotencyKey: 'idem-abc-123',
          }),
        }).then(r => r.json());
        assert.equal(first.deduplicated, false);

        const second = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'squat_bodyweight',
            sets: [{ setNumber: 1, reps: 20, completed: true }],
            durationSeconds: 300,
            idempotencyKey: 'idem-abc-123',
          }),
        }).then(r => r.json());
        assert.equal(second.deduplicated, true);
        assert.equal(second.workouts.length, 1);

        // Rapid <20s identical submission deduplication even without idempotencyKey
        const rapidDup = await fetch(`${srv.baseUrl}/api/fitness/workouts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            exerciseId: 'squat_bodyweight',
            sets: [{ setNumber: 1, reps: 20, completed: true }],
            durationSeconds: 300,
          }),
        }).then(r => r.json());
        assert.equal(rapidDup.deduplicated, true);
        assert.equal(rapidDup.workouts.length, 1);

        // Structured workouts NEVER touch .lifequest_workouts.json or grant XP/Gold
        assert.equal(fs.existsSync(path.join(tmpDir, '.lifequest_workouts.json')), false);

        // Aether Vision sync imports idempotently without duplicating entries
        const visionPayload = {
          timezone: 'UTC',
          sessions: [
            {
              id: 'vision-sess-9001',
              exerciseType: 'squat',
              exerciseName: 'Bodyweight Squats',
              repetitions: 15,
              durationMinutes: 4,
              verifiedWithAetherVision: true,
              timestamp: new Date().toISOString(),
              playerXpEarned: 120,
            },
          ],
        };
        const vs1 = await fetch(`${srv.baseUrl}/api/fitness/vision-sync`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify(visionPayload),
        }).then(r => r.json());
        assert.equal(vs1.importedCount, 1);
        assert.equal(vs1.workouts.length, 2);

        const vs2 = await fetch(`${srv.baseUrl}/api/fitness/vision-sync`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify(visionPayload),
        }).then(r => r.json());
        assert.equal(vs2.importedCount, 0);
        assert.equal(vs2.workouts.length, 2);
      } finally {
        await srv.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('FI-12: SQL migration enables RLS on all 5 fitness_* tables cleanly and GEMINI_API_KEY is never exposed in src/', () => {
  const sql = fs.readFileSync(
    path.resolve('supabase/migrations/20261208_fitness_intelligence_system.sql'),
    'utf8'
  );
  for (const tbl of [
    'fitness_profiles',
    'fitness_workouts',
    'fitness_workout_audit_logs',
    'fitness_personal_records',
    'fitness_training_plans',
  ]) {
    assert.ok(sql.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`), `Missing RLS on ${tbl}`);
  }
  assert.equal(/nexora/i.test(sql.replace(/Zero modifications to NEXORA tables, functions, or super_admin permissions\./g, '')), false);
  assert.equal(/super_admin/i.test(sql.replace(/Zero modifications to NEXORA tables, functions, or super_admin permissions\./g, '')), false);

  // Recursively verify GEMINI_API_KEY never appears in src/
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  };
  for (const file of walk(path.resolve('src'))) {
    const txt = fs.readFileSync(file, 'utf8');
    assert.equal(txt.includes('GEMINI_API_KEY'), false, `Secret reference found in frontend file ${file}`);
  }
});
