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
import { resolveUnifiedCombatTurn } from '../src/utils/combatEngine.ts';

const ROOT = process.cwd();

test('Dungeons 10-tier system covers Levels 1-100 with one boss per 10 levels and scales strength each level', () => {
  const lv1 = getBossSpecForDungeonLevel(1);
  const lv5 = getBossSpecForDungeonLevel(5);
  const lv10 = getBossSpecForDungeonLevel(10);
  const lv11 = getBossSpecForDungeonLevel(11);
  const lv21 = getBossSpecForDungeonLevel(21);
  const lv100 = getBossSpecForDungeonLevel(100);

  assert.equal(DUNGEON_BOSS_TIERS.length, 10);
  assert.equal(lv1.template.bossId, lv5.template.bossId);
  assert.equal(lv1.template.bossId, lv10.template.bossId);
  assert.notEqual(lv10.template.bossId, lv11.template.bossId);
  assert.notEqual(lv11.template.bossId, lv21.template.bossId);
  assert.equal(lv100.tierNumber, 10);
  assert.equal(lv100.level, 100);

  assert.ok(lv5.bossMaxHp > lv1.bossMaxHp);
  assert.ok(lv10.bossMaxHp > lv5.bossMaxHp);
  assert.ok(lv10.bossAtk > lv1.bossAtk);
  assert.ok(lv11.bossMaxHp > lv10.bossMaxHp);
  assert.ok(lv100.bossMaxHp > lv21.bossMaxHp);
});

test('dungeonService enforces 410 on legacy /turn, completes 3-room runs, grants rewards on victory, and advances floor', async () => {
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
      body: JSON.stringify({ targetLevel: 1, difficulty: 'normal', timezone: 'UTC' }),
    });
    assert.equal(startRes.status, 200);
    const startJson = (await startRes.json()) as any;
    const enc = startJson.activeEncounter;
    assert.equal(enc.level, 1);
    assert.equal(enc.status, 'active');
    assert.equal(enc.rooms.length, 3);

    // Deprecated /api/dungeons/turn returns 410 Gone
    const legacyRes = await fetch(`${baseUrl}/api/dungeons/turn`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'fireball_spell' }),
    });
    assert.equal(legacyRes.status, 410);

    // Rapid clear (< MIN_ROOM_CLEAR_DURATION_MS) is rejected cleanly
    const rapidRes = await fetch(`${baseUrl}/api/dungeons/room-clear`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        encounterId: enc.encounterId,
        roomIndex: 0,
        defeatedEnemyIds: enc.rooms[0].enemies.map((e: any) => e.id),
        remainingHp: 110,
        damageDealt: 80,
        timezone: 'UTC',
      }),
    });
    assert.equal(rapidRes.status, 400);

    const ledgerPath = path.join(tmpDir, '.lifequest_dungeons.json');
    let finalJson: any = null;
    for (let r = 0; r < 3; r++) {
      const ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
      ledger.players['dungeon-hero-1'].activeEncounter.roomStartedAt = Date.now() - 5000;
      fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));

      const roomDamage = enc.rooms[r].enemies.reduce(
        (sum: number, e: any) => sum + Number(e.maxHp || 0),
        0
      );
      const clearRes = await fetch(`${baseUrl}/api/dungeons/room-clear`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          encounterId: enc.encounterId,
          roomIndex: r,
          defeatedEnemyIds: enc.rooms[r].enemies.map((e: any) => e.id),
          remainingHp: 105,
          damageDealt: roomDamage,
          timezone: 'UTC',
        }),
      });
      assert.equal(clearRes.status, 200);
      finalJson = await clearRes.json();
    }

    assert.equal(finalJson?.encounterCompleted, true);
    assert.ok(gold > 0, 'Victory should credit gold');

    const stateRes = await fetch(`${baseUrl}/api/dungeons/state?timezone=UTC`, { headers });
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
  assert.ok(stageSrc.includes('LEG ATTACK'));
  assert.ok(stageSrc.includes('DEFENCE / STEP BACK'));
  assert.ok(stageSrc.includes('UnifiedFightCanvas'));
  assert.equal(stageSrc.includes("onAction('fireball')"), false);
  assert.equal(stageSrc.includes("onAction('heal')"), false);

  const battleHubSrc = fs.readFileSync(path.join(ROOT, 'src/components/Battle/BattleHubView.tsx'), 'utf8');
  assert.ok(battleHubSrc.includes('Country Battle'));
  assert.ok(battleHubSrc.includes('Guild War'));
  assert.ok(battleHubSrc.includes('Arena'));

  const gameContextSrc = fs.readFileSync(path.join(ROOT, 'src/context/GameContext.tsx'), 'utf8');
  assert.ok(gameContextSrc.includes("setActiveTab('seasons')"));
});

test('resolveUnifiedCombatTurn handles Guard Break, Telegraph Counter, Anti-Spam Adaptation, and Level 100 Phase 2 Enrage', () => {
  const baseInput = {
    opponentName: 'Astral Overlord Vesperon',
    tierOrDifficulty: 10,
    combatLevel: 100,
    playerHp: 1200,
    playerMaxHp: 1200,
    playerStamina: 100,
    opponentHp: 5000,
    opponentMaxHp: 5000,
    opponentAtk: 140,
    opponentDef: 40,
    turnCount: 1,
    comboCount: 0,
    telegraphActive: false,
    telegraphText: null,
    signatureTelegraphText: 'Singularity Overdrive incoming!',
    opponentGuarding: true,
    phase: 1 as const,
    lastPlayerAction: null,
    consecutiveActionCount: 0,
    heroLevel: 40,
    strAttr: 60,
    agiAttr: 50,
    resAttr: 40,
    enablePhase2Enrage: true,
    phase2Title: 'PHASE 2 ENRAGE!',
  };

  // 1. Punch vs Guarding boss gets blocked
  const punchBlocked = resolveUnifiedCombatTurn({ ...baseInput, action: 'punch' });
  assert.equal(punchBlocked.opponentBlocked, true);
  assert.equal(punchBlocked.guardBroken, false);

  // 2. Leg attack vs Guarding boss triggers Guard Break and deals significantly higher damage
  const legGuardBreak = resolveUnifiedCombatTurn({ ...baseInput, action: 'leg_attack' });
  assert.equal(legGuardBreak.guardBroken, true);
  assert.equal(legGuardBreak.opponentBlocked, false);
  assert.ok(legGuardBreak.playerDamage > punchBlocked.playerDamage);

  // 3. Defence / Step Back counters a telegraphed special attack with minimal graze damage
  const countered = resolveUnifiedCombatTurn({
    ...baseInput,
    action: 'defence_step_back',
    telegraphActive: true,
    opponentGuarding: false,
  });
  assert.equal(countered.isDefended, true);
  assert.equal(countered.isCountered, true);
  assert.equal(countered.isSpecialAttack, true);
  assert.ok(countered.playerDamage > 0);
  assert.ok(countered.opponentDamage < 40);

  // 4. Tier 7+ Anti-spam adaptation triggers on 2nd consecutive same offensive strike
  const adapted = resolveUnifiedCombatTurn({
    ...baseInput,
    action: 'punch',
    opponentGuarding: false,
    lastPlayerAction: 'punch',
    consecutiveActionCount: 1,
  });
  assert.equal(adapted.adaptedStrike, 'punch');

  // 5. Phase 2 Enrage triggers when HP drops to <= 50%
  const enraged = resolveUnifiedCombatTurn({
    ...baseInput,
    action: 'leg_attack',
    opponentHp: 2600,
    opponentMaxHp: 5000,
    opponentGuarding: false,
  });
  assert.equal(enraged.phase2Triggered, true);
  assert.equal(enraged.nextPhase, 2);
  assert.ok(enraged.nextOpponentAtk > baseInput.opponentAtk);
  assert.equal(enraged.nextTelegraphActive, true);
});

test('Unified 2D Fighting Engine connects Dungeons, Rivals, and preserves Chat/Battle Pass separation', () => {
  const canvasSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/Combat/UnifiedFightCanvas.tsx'),
    'utf8'
  );
  for (const pose of ['walk_forward', 'walk_backward', 'defence', 'special']) {
    assert.ok(canvasSrc.includes(pose), `UnifiedFightCanvas missing pose ${pose}`);
  }
  assert.ok(canvasSrc.includes('bossGuarding'));
  assert.ok(canvasSrc.includes('dungeonLevel'));

  const arenaSrc = fs.readFileSync(path.join(ROOT, 'src/components/Battle/ArenaPvpTab.tsx'), 'utf8');
  assert.ok(arenaSrc.includes('submitArenaWorkoutServer'));
  assert.ok(arenaSrc.includes('1v1'));

  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes("case 'chat':"));
  assert.ok(appSrc.includes('<ChatView'));
  assert.ok(appSrc.includes("case 'seasons':"));
  assert.ok(appSrc.includes('<SeasonalProgressionView'));
});

test('dungeonService Level 100 Final Boss starts as Tier 10 with Strength gate and supports progress checkpointing', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-lv100-test-'));
  const prevUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  const prevSrvUrl = process.env.SUPABASE_URL;
  const prevSrvKey = process.env.SUPABASE_ANON_KEY;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;

  // Seed user ledger at frontier level 100 so Level 100 Final Boss can be entered cleanly
  const ledgerPath = path.join(tmpDir, '.lifequest_dungeons.json');
  fs.writeFileSync(
    ledgerPath,
    JSON.stringify({
      players: {
        'lv100-hero': {
          userId: 'lv100-hero',
          dungeonLevel: 100,
          highestClearedLevel: 99,
          totalWins: 99,
          updatedAt: new Date().toISOString(),
          activeEncounter: null,
        },
      },
    })
  );

  const svc = createDungeonService(tmpDir, {
    getVerifiedStrength: () => 600,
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
      'x-lifequest-user-id': 'lv100-hero',
    };

    const startRes = await fetch(`${baseUrl}/api/dungeons/start`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetLevel: 100, difficulty: 'normal', timezone: 'UTC' }),
    });
    assert.equal(startRes.status, 200);
    const startJson = (await startRes.json()) as any;
    assert.equal(startJson.activeEncounter.level, 100);
    assert.equal(startJson.activeEncounter.tierNumber, 10);
    assert.equal(startJson.activeEncounter.rooms.length, 3);

    const progRes = await fetch(`${baseUrl}/api/dungeons/progress`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        encounterId: startJson.activeEncounter.encounterId,
        playerHp: 90,
        timezone: 'UTC',
      }),
    });
    assert.equal(progRes.status, 200);
    const progJson = (await progRes.json()) as any;
    assert.equal(progJson.playerHp, 90);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevUrl !== undefined) process.env.VITE_SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    if (prevSrvUrl !== undefined) process.env.SUPABASE_URL = prevSrvUrl;
    if (prevSrvKey !== undefined) process.env.SUPABASE_ANON_KEY = prevSrvKey;
  }
});
