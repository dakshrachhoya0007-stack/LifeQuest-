import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  DUNGEON_BOSS_TIERS,
  createDungeonService,
  getBossSpecForDungeonLevel,
} from '../server/dungeonService.ts';
import { createNutritionService } from '../server/nutritionService.ts';

const ROOT = process.cwd();

test('Dungeons 10-level tier system keeps one boss per 10 levels and scales strength each level', () => {
  const lv1 = getBossSpecForDungeonLevel(1);
  const lv5 = getBossSpecForDungeonLevel(5);
  const lv10 = getBossSpecForDungeonLevel(10);
  const lv11 = getBossSpecForDungeonLevel(11);
  const lv21 = getBossSpecForDungeonLevel(21);

  assert.equal(DUNGEON_BOSS_TIERS.length, 5);
  assert.equal(lv1.template.bossId, lv5.template.bossId);
  assert.equal(lv1.template.bossId, lv10.template.bossId);
  assert.notEqual(lv10.template.bossId, lv11.template.bossId);
  assert.notEqual(lv11.template.bossId, lv21.template.bossId);

  assert.ok(lv5.bossMaxHp > lv1.bossMaxHp);
  assert.ok(lv10.bossMaxHp > lv5.bossMaxHp);
  assert.ok(lv10.bossAtk > lv1.bossAtk);
  assert.ok(lv11.bossMaxHp > lv10.bossMaxHp);
});

test('dungeonService executes 3-action combat, grants rewards on victory, and rejects unknown actions', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-dungeon-test-'));
  const prevUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  const prevSrvUrl = process.env.SUPABASE_URL;
  const prevSrvKey = process.env.SUPABASE_ANON_KEY;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;

  let gold = 0;
  const svc = createDungeonService(tmpDir, {
    creditGold: async (_uid, amt) => {
      gold += amt;
      return { wallet: { gold } };
    },
  });

  const app = express();
  app.use(express.json());
  svc.registerRoutes(app);

  const server = await new Promise<http.Server>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const headers = {
      'Content-Type': 'application/json',
      'x-lifequest-user-id': 'dungeon-hero-1',
    };

    const startRes = await fetch(`${baseUrl}/api/dungeons/start`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetLevel: 1, playerStats: { level: 15 } }),
    });
    assert.equal(startRes.status, 200);
    const startJson = (await startRes.json()) as any;
    assert.equal(startJson.activeEncounter.level, 1);
    assert.equal(startJson.activeEncounter.status, 'active');

    const badActionRes = await fetch(`${baseUrl}/api/dungeons/turn`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'fireball_spell' }),
    });
    assert.equal(badActionRes.status, 400);

    let status = 'active';
    let guard = 0;
    const sequence = ['punch', 'leg_attack', 'defence_step_back'] as const;
    while (status === 'active' && guard < 25) {
      const action = sequence[guard % sequence.length];
      const turnRes = await fetch(`${baseUrl}/api/dungeons/turn`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action,
          attributes: {
            level: 15,
            strength: 45,
            agility: 30,
            resilience: 25,
          },
        }),
      });
      assert.equal(turnRes.status, 200);
      const turnJson = (await turnRes.json()) as any;
      status = turnJson.activeEncounter.status;
      guard += 1;
    }

    assert.equal(status, 'victory');
    assert.ok(gold > 0, 'Victory should credit gold');

    const stateRes = await fetch(`${baseUrl}/api/dungeons/state`, { headers });
    const stateJson = (await stateRes.json()) as any;
    assert.equal(stateJson.highestClearedLevel, 1);
    assert.equal(stateJson.dungeonLevel, 2);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevUrl !== undefined) process.env.VITE_SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    if (prevSrvUrl !== undefined) process.env.SUPABASE_URL = prevSrvUrl;
    if (prevSrvKey !== undefined) process.env.SUPABASE_ANON_KEY = prevSrvKey;
  }
});

test('nutritionService logs, deduplicates, deletes meals and updates daily hydration glasses', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-nutrition-test-'));
  const prevUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  const prevSrvUrl = process.env.SUPABASE_URL;
  const prevSrvKey = process.env.SUPABASE_ANON_KEY;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;

  let gold = 0;
  const svc = createNutritionService(tmpDir, {
    creditGold: async (_uid, amt) => {
      gold += amt;
      return { wallet: { gold } };
    },
  });

  const app = express();
  app.use(express.json());
  svc.registerRoutes(app);

  const server = await new Promise<http.Server>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const headers = {
      'Content-Type': 'application/json',
      'x-lifequest-user-id': 'nutrition-hero-1',
    };

    const logRes = await fetch(`${baseUrl}/api/nutrition/log`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mealType: 'lunch',
        title: 'Grilled Paneer & Quinoa Bowl',
        foodItems: ['Paneer', 'Quinoa', 'Spinach'],
        dietaryCategory: 'vegetarian',
        balancedNotes: 'High protein lunch',
        idempotencyKey: 'meal-key-1',
      }),
    });
    assert.equal(logRes.status, 200);
    const logJson = (await logRes.json()) as any;
    assert.equal(logJson.deduplicated, false);
    assert.equal(logJson.meal.title, 'Grilled Paneer & Quinoa Bowl');
    const mealId = logJson.meal.id;

    // Duplicate key does not double-credit
    const dupRes = await fetch(`${baseUrl}/api/nutrition/log`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mealType: 'lunch',
        title: 'Grilled Paneer & Quinoa Bowl',
        idempotencyKey: 'meal-key-1',
      }),
    });
    const dupJson = (await dupRes.json()) as any;
    assert.equal(dupJson.deduplicated, true);

    // Add 8 glasses of water and verify goal bonus triggers
    for (let i = 0; i < 8; i++) {
      const wRes = await fetch(`${baseUrl}/api/nutrition/water`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'add', timezone: 'UTC' }),
      });
      assert.equal(wRes.status, 200);
    }
    const stateRes = await fetch(`${baseUrl}/api/nutrition/state?timezone=UTC`, { headers });
    const stateJson = (await stateRes.json()) as any;
    assert.equal(stateJson.waterGlasses, 8);
    assert.equal(stateJson.hydrationGoalClaimed, true);
    assert.equal(stateJson.meals.length, 1);

    // Delete meal
    const delRes = await fetch(`${baseUrl}/api/nutrition/meal/${mealId}`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(delRes.status, 200);
    const afterDel = await (await fetch(`${baseUrl}/api/nutrition/state?timezone=UTC`, { headers })).json() as any;
    assert.equal(afterDel.meals.length, 0);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevUrl !== undefined) process.env.VITE_SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    if (prevSrvUrl !== undefined) process.env.SUPABASE_URL = prevSrvUrl;
    if (prevSrvKey !== undefined) process.env.SUPABASE_ANON_KEY = prevSrvKey;
  }
});

test('Navigation structure, 3 combat actions, and removal of Store/Aethens hold cleanly', () => {
  const sidebarSrc = fs.readFileSync(path.join(ROOT, 'src/components/Navigation/Sidebar.tsx'), 'utf8');
  assert.ok(sidebarSrc.includes('Adventure'));
  assert.ok(sidebarSrc.includes('Wellness'));
  assert.ok(sidebarSrc.includes('Fellowship'));
  assert.ok(sidebarSrc.includes("id: 'boss-battles'"));
  assert.ok(sidebarSrc.includes("label: 'Dungeons'"));
  assert.equal(sidebarSrc.includes('Treasury Store'), false);
  assert.equal(sidebarSrc.includes('World of Aethens'), false);

  const stageSrc = fs.readFileSync(path.join(ROOT, 'src/components/Combat/ArcadeBattleStage.tsx'), 'utf8');
  assert.ok(stageSrc.includes('PUNCH'));
  assert.ok(stageSrc.includes('KICK'));
  assert.ok(stageSrc.includes('DEFENCE / STEP BACK'));
  assert.equal(stageSrc.includes('LEG ATTACK'), false);
  assert.ok(stageSrc.includes('VICTORY!'));
  assert.ok(stageSrc.includes('DEFEATED'));
  assert.ok(stageSrc.includes('Progression Rewards'));
  assert.equal(stageSrc.includes("onAction('fireball')"), false);
  assert.equal(stageSrc.includes("onAction('heal')"), false);

  const dungeonViewSrc = fs.readFileSync(path.join(ROOT, 'src/components/BossBattle/BossBattleView.tsx'), 'utf8');
  assert.equal(dungeonViewSrc.includes('Leg Attack'), false);
  assert.ok(dungeonViewSrc.includes('progressionRewards'));

  const gameContextSrc = fs.readFileSync(path.join(ROOT, 'src/context/GameContext.tsx'), 'utf8');
  assert.ok(gameContextSrc.includes("if (socialSubTab === 'battle-pass')"));
});
