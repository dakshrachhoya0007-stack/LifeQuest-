import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  HUMAN_FACE_PRESETS,
  HUMAN_HAIRSTYLES,
  HUMAN_PROPORTION_LIMITS,
  HUMAN_SKIN_TONES,
  HUMAN_STARTER_PRESETS,
  MODERN_EQUIPMENT_CATALOG,
  clampHumanProportions,
  getModernEquipmentById,
  resolveHumanAvatarConfig,
} from '../src/data/humanCharacterData.ts';
import { PLAYABLE_HEROES } from '../src/data/heroesData.ts';
import { computeZeroBasedRpgAttributes } from '../src/utils/combatDamageScaling.ts';
import { createCustomizationService } from '../server/customizationService.ts';
import { createAaaEconomyCardsService } from '../server/aaaEconomyCardsService.ts';
import type { PlayableHeroId } from '../src/types/game.ts';

async function withOfflineAuthEnv(fn: () => Promise<void>) {
  const prevUrl = process.env.SUPABASE_URL;
  const prevViteUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_ANON_KEY;
  const prevViteKey = process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  try {
    await fn();
  } finally {
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    if (prevViteUrl !== undefined) process.env.VITE_SUPABASE_URL = prevViteUrl;
    if (prevKey !== undefined) process.env.SUPABASE_ANON_KEY = prevKey;
    if (prevViteKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevViteKey;
  }
}

test('Human starter presets cover 5 diverse male & female modern athletes with valid equipment', () => {
  assert.equal(HUMAN_STARTER_PRESETS.length, 5);
  const genders = new Set(HUMAN_STARTER_PRESETS.map(p => p.config.genderPresentation));
  assert.ok(genders.has('masculine'), 'Includes male athlete presets');
  assert.ok(genders.has('feminine'), 'Includes female athlete presets');

  const mappedHeroes = new Set(HUMAN_STARTER_PRESETS.map(p => p.mappedHeroId));
  assert.equal(mappedHeroes.size, 5, 'All 5 starter presets map cleanly to the 5 PlayableHeroIds');

  for (const preset of HUMAN_STARTER_PRESETS) {
    assert.ok(
      HUMAN_SKIN_TONES.some(s => s.id === preset.config.skinToneId),
      `${preset.name} uses valid skin tone`
    );
    assert.ok(
      HUMAN_FACE_PRESETS.some(f => f.id === preset.config.facePresetId),
      `${preset.name} uses valid face preset`
    );
    assert.ok(
      HUMAN_HAIRSTYLES.some(h => h.id === preset.config.hairStyleId),
      `${preset.name} uses valid hairstyle`
    );
    const top = getModernEquipmentById(preset.config.topId, 'top');
    const bottom = getModernEquipmentById(preset.config.bottomId, 'bottom');
    const shoes = getModernEquipmentById(preset.config.shoesId, 'shoes');
    assert.ok(top?.starter, `${preset.name} starter top is unlocked by default`);
    assert.ok(bottom?.starter, `${preset.name} starter bottom is unlocked by default`);
    assert.ok(shoes?.starter, `${preset.name} starter shoes are unlocked by default`);

    const p = preset.config.proportions;
    assert.ok(
      p.heightScale >= HUMAN_PROPORTION_LIMITS.heightScale.min &&
        p.heightScale <= HUMAN_PROPORTION_LIMITS.heightScale.max
    );
    assert.ok(
      p.buildScale >= HUMAN_PROPORTION_LIMITS.buildScale.min &&
        p.buildScale <= HUMAN_PROPORTION_LIMITS.buildScale.max
    );
    assert.ok(
      p.athleticismScale >= HUMAN_PROPORTION_LIMITS.athleticismScale.min &&
        p.athleticismScale <= HUMAN_PROPORTION_LIMITS.athleticismScale.max
    );
  }

  // Playable hero definitions & images module use geometric Black Neon emblem assets with zero 3D viewers
  assert.equal(PLAYABLE_HEROES.length, 5);
  const imagesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/assets/images.ts'), 'utf8');
  assert.ok(imagesSrc.includes('buildAthleteEmblemSvgDataUri'));
  assert.ok(!imagesSrc.includes("from './images/hero_fallen_knight"));
  assert.ok(!imagesSrc.includes("from './images/rpg_avatar_"));

  // Confirm 3D character system modules and three.js packages are removed while Dungeons remain intact
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'src/components/world3d')), false);
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/components/Character/CharacterCustomizationView.tsx')),
    false
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/components/HeroSelect/HeroSelectionModal.tsx')),
    false
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/components/BossBattle/BossBattleView.tsx')),
    true
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/components/Combat/ShadowDungeon/ShadowCombatArena.tsx')),
    true
  );
  const pkgJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  assert.equal(Boolean(pkgJson.dependencies?.three), false);
  assert.equal(Boolean(pkgJson.devDependencies?.['@types/three']), false);
});

test('clampHumanProportions enforces realistic bounds and rejects NaN inputs', () => {
  const clampedHigh = clampHumanProportions({
    heightScale: 99,
    buildScale: 4.5,
    athleticismScale: 2.0,
  });
  assert.equal(clampedHigh.heightScale, HUMAN_PROPORTION_LIMITS.heightScale.max);
  assert.equal(clampedHigh.buildScale, HUMAN_PROPORTION_LIMITS.buildScale.max);
  assert.equal(clampedHigh.athleticismScale, HUMAN_PROPORTION_LIMITS.athleticismScale.max);

  const clampedLow = clampHumanProportions({
    heightScale: -5,
    buildScale: 0.1,
    athleticismScale: 0,
  });
  assert.equal(clampedLow.heightScale, HUMAN_PROPORTION_LIMITS.heightScale.min);
  assert.equal(clampedLow.buildScale, HUMAN_PROPORTION_LIMITS.buildScale.min);
  assert.equal(clampedLow.athleticismScale, HUMAN_PROPORTION_LIMITS.athleticismScale.min);

  const fallback = clampHumanProportions({
    heightScale: Number.NaN,
    buildScale: undefined,
    athleticismScale: Infinity,
  });
  assert.equal(fallback.heightScale, HUMAN_PROPORTION_LIMITS.heightScale.default);
  assert.equal(fallback.buildScale, HUMAN_PROPORTION_LIMITS.buildScale.default);
  assert.equal(fallback.athleticismScale, HUMAN_PROPORTION_LIMITS.athleticismScale.default);
});

test('resolveHumanAvatarConfig migrates legacy heroIds and medieval cosmetics cleanly', () => {
  const legacyHeroIds: PlayableHeroId[] = [
    'fallen_knight',
    'shadowblade',
    'arcane_mage',
    'ranger',
    'paladin',
  ];

  for (const heroId of legacyHeroIds) {
    const resolved = resolveHumanAvatarConfig(
      {
        hairstyleId: 'hair_astral_crown',
        outfitId: 'outfit_emerald_strider',
        colorId: 'color_obsidian_gold',
        frameId: 'frame_bronze_crest',
        bannerId: 'banner_nightfall_keep',
        auraId: 'aura_none_embers',
      },
      heroId
    );
    assert.equal(resolved.hairStyleId, 'high_ponytail');
    assert.equal(resolved.topId, 'top_lime_mesh');
    assert.ok(resolved.presetId.length > 0);
  }
});

test('Zero-based RPG attributes formula remains preserved across all 5 PlayableHeroIds', () => {
  const heroIds: PlayableHeroId[] = [
    'fallen_knight',
    'shadowblade',
    'arcane_mage',
    'ranger',
    'paladin',
  ];
  for (const heroId of heroIds) {
    const zeroAttrs = computeZeroBasedRpgAttributes({
      heroId,
      level: 1,
      currentStreak: 0,
      totalWorkoutsCompleted: 0,
      totalVerifiedReps: 0,
      totalBossesDefeated: 0,
      waterGlasses: 0,
      fitnessSessions: [],
      meals: [],
      claimedPeriodHabitsCount: 0,
      claimedMindfulnessHabitsCount: 0,
      claimedRecoveryHabitsCount: 0,
      claimedQuestsCount: 0,
      reclaimHonorClaimed: false,
      discoveredBossWeaknessesCount: 0,
    });
    assert.deepEqual(zeroAttrs, {
      strength: 0,
      discipline: 0,
      intelligence: 0,
      vitality: 0,
      agility: 0,
      resilience: 0,
    });
  }
});

test('Server /api/cosmetics/human-config & /api/cosmetics/unlock-gear enforce auth, bounds, ownership, and Gold spending', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-human-3d-'));
  const app = express();
  app.use(express.json());

  const econ = createAaaEconomyCardsService(tmpDir);
  const custom = createCustomizationService(tmpDir, {
    spendGold: params =>
      econ.spendGold(params.userId, params.amount, params.source, params.idempotencyKey),
  });
  econ.registerRoutes(app);
  custom.registerRoutes(app);

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await withOfflineAuthEnv(async () => {
      const uid = 'athlete-test-user-1';

      // 1. Unauthenticated request rejected (401)
      const unauthResp = await fetch(`${baseUrl}/api/cosmetics/human-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ human: HUMAN_STARTER_PRESETS[0].config }),
      });
      assert.equal(unauthResp.status, 401);

      // 2. Equipping unowned paid gear rejected (403)
      const paidTop = MODERN_EQUIPMENT_CATALOG.find(
        i => !i.starter && i.category === 'top' && (i.priceGold || 0) > 0
      );
      assert.ok(paidTop, 'Catalog has at least one Gold-locked top');

      const forgedResp = await fetch(`${baseUrl}/api/cosmetics/human-config`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': uid,
        },
        body: JSON.stringify({
          human: {
            ...HUMAN_STARTER_PRESETS[1].config,
            topId: paidTop.id,
          },
        }),
      });
      assert.equal(forgedResp.status, 403);

      // 3. Valid save clamps extreme slider values and persists custom config
      const saveResp = await fetch(`${baseUrl}/api/cosmetics/human-config`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': uid,
        },
        body: JSON.stringify({
          human: {
            ...HUMAN_STARTER_PRESETS[1].config,
            skinToneId: 'caramel',
            hairStyleId: 'textured_quiff',
            proportions: { heightScale: 5.0, buildScale: 0.2, athleticismScale: 1.12 },
          },
        }),
      });
      assert.equal(saveResp.status, 200);
      const saveJson = (await saveResp.json()) as any;
      assert.equal(saveJson.success, true);
      assert.equal(saveJson.state.appearance.human.skinToneId, 'caramel');
      assert.equal(saveJson.state.appearance.human.hairStyleId, 'textured_quiff');
      assert.equal(
        saveJson.state.appearance.human.proportions.heightScale,
        HUMAN_PROPORTION_LIMITS.heightScale.max
      );
      assert.equal(
        saveJson.state.appearance.human.proportions.buildScale,
        HUMAN_PROPORTION_LIMITS.buildScale.min
      );
      assert.equal(saveJson.state.appearance.human.proportions.athleticismScale, 1.12);

      // 4. Purchase paid gear with welcome Gold purse (250 Gold) & verify Gold deduction + unlock persistence
      const beforeWallet = econ.getWalletSummarySync(uid);
      assert.equal(beforeWallet.goldBalance, 250);

      const unlockResp = await fetch(`${baseUrl}/api/cosmetics/unlock-gear`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': uid,
        },
        body: JSON.stringify({ itemId: paidTop.id }),
      });
      assert.equal(unlockResp.status, 200);
      const unlockJson = (await unlockResp.json()) as any;
      assert.equal(unlockJson.success, true);
      assert.ok(unlockJson.state.unlockedIds.includes(paidTop.id));
      assert.equal(unlockJson.wallet.goldBalance, 250 - (paidTop.priceGold || 0));

      // Re-unlocking already owned item is idempotent & charges 0 additional Gold
      const doubleResp = await fetch(`${baseUrl}/api/cosmetics/unlock-gear`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': uid,
        },
        body: JSON.stringify({ itemId: paidTop.id }),
      });
      assert.equal(doubleResp.status, 200);
      const afterDoubleWallet = econ.getWalletSummarySync(uid);
      assert.equal(afterDoubleWallet.goldBalance, 250 - (paidTop.priceGold || 0));

      // 5. Now equipping the unlocked top succeeds and persists on reload
      const equipResp = await fetch(`${baseUrl}/api/cosmetics/human-config`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': uid,
        },
        body: JSON.stringify({
          human: {
            ...saveJson.state.appearance.human,
            topId: paidTop.id,
          },
        }),
      });
      assert.equal(equipResp.status, 200);

      const reloadResp = await fetch(`${baseUrl}/api/cosmetics/state`, {
        headers: { 'x-lifequest-user-id': uid },
      });
      assert.equal(reloadResp.status, 200);
      const reloadJson = (await reloadResp.json()) as any;
      assert.equal(reloadJson.state.appearance.human.topId, paidTop.id);
      assert.equal(reloadJson.state.appearance.human.skinToneId, 'caramel');
    });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
