import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { registerSkillTreeRoutes } from '../server/skillTreeService.ts';

interface ConstellationHarness {
  baseUrl: string;
  recreateService: () => void;
  close: () => Promise<void>;
}

async function createHarness(): Promise<ConstellationHarness> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifequest-constellation-test-'));

  let app = express();
  app.use(express.json());
  registerSkillTreeRoutes(app, tmpDir);

  const server = http.createServer((req, res) => app(req, res));
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    recreateService: () => {
      app = express();
      app.use(express.json());
      registerSkillTreeRoutes(app, tmpDir);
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
  body?: unknown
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

test('Skill Tree 3.0 Living Constellation — Economy, Prerequisites, Security & Persistence', async t => {
  const savedEnv = {
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    SUPABASE_URL: process.env.SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
  };
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_ANON_KEY;

  t.after(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  await t.test('1. Starter awakening points, branch summary, prerequisite enforcement & unlock/upgrade lifecycle', async () => {
    const h = await createHarness();
    try {
      const uid = 'constellation-hero-1';

      // Initial state includes 3 Base Awakening Skill Points and 32 catalog nodes
      const initRes = await api(h.baseUrl, 'GET', '/api/skill-tree/state', uid);
      assert.equal(initRes.status, 200);
      assert.equal(initRes.data.success, true);
      const c0 = initRes.data.state.constellation;
      assert.ok(c0);
      assert.equal(c0.availableSkillPoints, 3);
      assert.equal(c0.earnedSkillPoints, 3);
      assert.equal(c0.spentSkillPoints, 0);
      assert.equal(c0.totalNodeCount, 32);
      assert.equal(c0.unlockedNodeCount, 0);

      // Cannot unlock Tier 2 node before prerequisite Tier 1 node
      const skipRes = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-str-2',
        idempotencyKey: 'key-skip-1',
      });
      assert.equal(skipRes.status, 400);
      assert.equal(skipRes.data.success, false);

      // Unlock root node con-str-1 (0 -> 1, costs 1 SP)
      const u1 = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-str-1',
        idempotencyKey: 'key-unlock-str1',
      });
      assert.equal(u1.status, 200);
      assert.equal(u1.data.action, 'unlock');
      assert.equal(u1.data.newLevel, 1);
      assert.equal(u1.data.branchActivated, true);
      assert.equal(u1.data.state.constellation.availableSkillPoints, 2);
      assert.equal(u1.data.state.constellation.spentSkillPoints, 1);
      assert.equal(u1.data.state.constellation.nodeLevels['con-str-1'], 1);

      // Idempotency replay does NOT charge extra SP or double-upgrade
      const replay = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-str-1',
        idempotencyKey: 'key-unlock-str1',
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.data.alreadyProcessed, true);
      assert.equal(replay.data.newLevel, 1);
      assert.equal(replay.data.state.constellation.availableSkillPoints, 2);

      // Upgrade con-str-1 to Lv.2 and Lv.3 (maxLevel=3)
      const u2 = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-str-1',
        idempotencyKey: 'key-upgrade-str1-lv2',
      });
      assert.equal(u2.status, 200);
      assert.equal(u2.data.action, 'upgrade');
      assert.equal(u2.data.newLevel, 2);
      assert.equal(u2.data.state.constellation.availableSkillPoints, 1);

      const u3 = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-str-1',
        idempotencyKey: 'key-upgrade-str1-lv3',
      });
      assert.equal(u3.status, 200);
      assert.equal(u3.data.newLevel, 3);
      assert.equal(u3.data.state.constellation.availableSkillPoints, 0);

      // Award a verified strength workout to earn more progression + check max-level guard
      const act1 = await api(h.baseUrl, 'POST', '/api/skill-tree/award-activity', uid, {
        activityType: 'strength_workout',
        idempotencyKey: 'workout-earn-1',
        metadata: { durationMinutes: 45, repetitions: 60 },
      });
      assert.equal(act1.status, 200);

      // Unlock Agility root should fail with 0 SP
      const noSp = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-agi-1',
        idempotencyKey: 'key-agi-nosp',
      });
      assert.equal(noSp.status, 400);
      assert.match(noSp.data.error, /Insufficient Skill Points/i);

      // Earn additional verified activities -> awards Attribute XP (SP comes from Gold Exchange / starter pool)
      const act2 = await api(h.baseUrl, 'POST', '/api/skill-tree/award-activity', uid, {
        activityType: 'cardio_workout',
        idempotencyKey: 'workout-earn-2',
        metadata: { durationMinutes: 30 },
      });
      assert.equal(act2.status, 200);
      assert.ok(act2.data.xpAwarded > 0);
      const act3 = await api(h.baseUrl, 'POST', '/api/skill-tree/award-activity', uid, {
        activityType: 'habit_completion',
        idempotencyKey: 'habit-earn-3',
      });
      assert.equal(act3.status, 200);
      assert.ok(act3.data.xpAwarded > 0);
      assert.equal(act3.data.state.constellation.availableSkillPoints, 0);
      assert.ok(act3.data.state.unifiedAttributes && act3.data.state.unifiedAttributes.strength > 0);

      // Trying to upgrade already-maxed con-str-1 (Lv.3/3) fails cleanly
      const overMax = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-str-1',
        idempotencyKey: 'key-overmax-str1',
      });
      assert.equal(overMax.status, 400);
      assert.match(overMax.data.error, /maximum level/i);
    } finally {
      await h.close();
    }
  });

  await t.test('2. Concurrency lock prevents double-spend & tampering overrides are rejected + persistence across restart', async () => {
    const h = await createHarness();
    try {
      const uid = 'constellation-hero-2';

      // Spend 2 of 3 starter SP on con-str-1 and con-agi-1 -> leaves strictly 1 SP
      const s1 = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-str-1',
        idempotencyKey: 'conc-str-1',
      });
      assert.equal(s1.status, 200);
      const s2 = await api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
        nodeId: 'con-agi-1',
        idempotencyKey: 'conc-agi-1',
      });
      assert.equal(s2.status, 200);
      assert.equal(s2.data.state.constellation.availableSkillPoints, 1);

      // Fire two concurrent upgrades for remaining 1 SP -> strictly one must succeed, one must fail
      const [p1, p2] = await Promise.all([
        api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
          nodeId: 'con-vit-1',
          idempotencyKey: 'race-vit-1',
        }),
        api(h.baseUrl, 'POST', '/api/skill-tree/constellation/upgrade', uid, {
          nodeId: 'con-dis-1',
          idempotencyKey: 'race-dis-1',
        }),
      ]);
      const statuses = [p1.status, p2.status].sort();
      assert.deepEqual(statuses, [200, 400]);

      // Tampering rejection tests
      for (const payload of [
        { nodeId: 'con-vit-1', idempotencyKey: 'tamper-1', skillPoints: 999 },
        { nodeId: 'con-vit-1', idempotencyKey: 'tamper-2', availableSkillPoints: 500 },
        { nodeId: 'con-vit-1', idempotencyKey: 'tamper-3', cost: 0 },
        { nodeId: 'con-vit-1', idempotencyKey: 'tamper-4', level: 5 },
      ]) {
        const tamperRes = await api(
          h.baseUrl,
          'POST',
          '/api/skill-tree/constellation/upgrade',
          uid,
          payload
        );
        assert.equal(tamperRes.status, 400);
      }

      // Simulate server restart & confirm ledger persistence
      h.recreateService();
      const afterRestart = await api(h.baseUrl, 'GET', '/api/skill-tree/state', uid);
      assert.equal(afterRestart.status, 200);
      const ca = afterRestart.data.state.constellation;
      assert.equal(ca.availableSkillPoints, 0);
      assert.equal(ca.spentSkillPoints, 3);
      assert.equal(ca.unlockedNodeCount, 3);
      assert.equal(ca.recentTransactions.length, 3);

      // Legacy unlock endpoint still works harmoniously once its 1 verified activity requirement is met
      await api(h.baseUrl, 'POST', '/api/skill-tree/award-activity', uid, {
        activityType: 'strength_workout',
        idempotencyKey: 'legacy-unlock-prereq-1',
        metadata: { durationMinutes: 20 },
      });
      const legacyUnlock = await api(h.baseUrl, 'POST', '/api/skill-tree/unlock-node', uid, {
        nodeId: 'str-1a',
      });
      assert.equal(legacyUnlock.status, 200);
      assert.ok(legacyUnlock.data.state.unlockedNodeIds.includes('str-1a'));
    } finally {
      await h.close();
    }
  });
});
