import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { createAaaEconomyCardsService } from '../server/aaaEconomyCardsService.ts';
import { createAvatarStorageService } from '../server/avatarStorageService.ts';
import { createHeroEntitlementService } from '../server/heroEntitlementService.ts';
import { ANIMATION_EFFECTS_CATALOG } from '../src/data/animationEffectsData.ts';
import { FREE_PLAYABLE_HERO_IDS, PREMIUM_PLAYABLE_HERO_IDS } from '../src/data/heroesData.ts';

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
  app.use(express.json({ limit: '6mb' }));
  configure(app);
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  };
}

test('1. Store Animation Effects: non-free catalog, zero pay-to-win stats, atomic purchase, duplicate 409, and slot validation', async () => {
  assert.ok(ANIMATION_EFFECTS_CATALOG.length >= 14);
  for (const fx of ANIMATION_EFFECTS_CATALOG) {
    assert.ok(fx.priceGold > 0, `${fx.id} must not be free`);
    assert.equal(fx.statAdvantage, false, `${fx.id} must provide zero gameplay advantage`);
  }

  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-rework-anim-'));
    const economy = createAaaEconomyCardsService(tmpDir);
    await economy.creditGold('anim-user-1', 600, 'test_seed', 'seed-anim-1');
    const srv = await startTempServer(app => economy.registerRoutes(app));
    const headers = { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'anim-user-1' };

    try {
      const fx = ANIMATION_EFFECTS_CATALOG[0];
      const startGold = economy.getWalletSummarySync('anim-user-1').goldBalance;

      // Reject client price/stat tampering
      const tampered = await fetch(`${srv.baseUrl}/api/store/animations/purchase`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ effectId: fx.id, priceGold: 0 }),
      });
      assert.equal(tampered.status, 400);

      // Cannot equip unowned effect
      const unowned = await fetch(`${srv.baseUrl}/api/store/animations/equip`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ slot: fx.slot, effectId: fx.id }),
      });
      assert.equal(unowned.status, 403);

      // Valid atomic purchase deducts Gold
      const buy = await fetch(`${srv.baseUrl}/api/store/animations/purchase`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ effectId: fx.id }),
      });
      assert.equal(buy.status, 200);
      const buyData = await buy.json();
      assert.equal(buyData.state.wallet.goldBalance, startGold - fx.priceGold);
      assert.ok(buyData.state.ownedEffectIds.includes(fx.id));

      // Duplicate purchase rejected (409)
      const dup = await fetch(`${srv.baseUrl}/api/store/animations/purchase`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ effectId: fx.id }),
      });
      assert.equal(dup.status, 409);

      // Wrong slot rejected (400)
      const wrongSlot = fx.slot === 'victory' ? 'level_up' : 'victory';
      const mismatch = await fetch(`${srv.baseUrl}/api/store/animations/equip`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ slot: wrongSlot, effectId: fx.id }),
      });
      assert.equal(mismatch.status, 400);

      // Valid equip & public showcase
      const eq = await fetch(`${srv.baseUrl}/api/store/animations/equip`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ slot: fx.slot, effectId: fx.id }),
      });
      assert.equal(eq.status, 200);

      const pub = await fetch(`${srv.baseUrl}/api/store/animations/public/anim-user-1`).then(r =>
        r.json()
      );
      assert.equal(pub.equippedBySlot[fx.slot], fx.id);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('2. Profile Picture Upload: validates PNG/WebP signature & 2MB limit, blocks cross-user Storage URLs, resolves privacy, and deletes cleanly', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-rework-avatar-'));
    const hiddenUsers = new Set<string>(['private-user']);
    const avatarSvc = createAvatarStorageService(tmpDir, {
      canViewIdentity: targetId => !hiddenUsers.has(targetId),
    });
    const srv = await startTempServer(app => avatarSvc.registerRoutes(app));

    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const validPngDataUrl = `data:image/png;base64,${pngHeader.toString('base64')}`;

    try {
      // Invalid magic bytes rejected even with PNG data URL prefix
      const badSig = await fetch(`${srv.baseUrl}/api/profile/avatar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'avatar-u1' },
        body: JSON.stringify({
          dataUrl: `data:image/png;base64,${Buffer.from('<html>not-an-image</html>').toString('base64')}`,
        }),
      });
      assert.equal(badSig.status, 400);

      // Oversize (> 2MB) rejected
      const tooBig = Buffer.alloc(2 * 1024 * 1024 + 64, 0x41);
      pngHeader.copy(tooBig, 0);
      const overRes = await fetch(`${srv.baseUrl}/api/profile/avatar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'avatar-u1' },
        body: JSON.stringify({
          imageBase64: `data:image/png;base64,${tooBig.toString('base64')}`,
        }),
      });
      assert.equal(overRes.status, 400);

      // Cross-user Supabase Storage URL rejected (403)
      const crossUser = await fetch(`${srv.baseUrl}/api/profile/avatar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'avatar-u1' },
        body: JSON.stringify({
          supabaseStorageUrl: 'https://demo.supabase.co/storage/v1/object/public/avatars/victim-uid/p.webp',
        }),
      });
      assert.equal(crossUser.status, 403);

      // Valid PNG upload works & serves back cleanly
      const ok = await fetch(`${srv.baseUrl}/api/profile/avatar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'avatar-u1' },
        body: JSON.stringify({ dataUrl: validPngDataUrl }),
      });
      assert.equal(ok.status, 200);
      const okData = await ok.json();
      assert.ok(okData.avatarUrl.startsWith('/api/uploads/avatars/'));

      const imgRes = await fetch(`${srv.baseUrl}${okData.avatarUrl}`);
      assert.equal(imgRes.status, 200);
      assert.equal(imgRes.headers.get('content-type'), 'image/png');

      // Upload for private-user and verify batch resolve hides private-user
      await fetch(`${srv.baseUrl}/api/profile/avatar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'private-user' },
        body: JSON.stringify({ dataUrl: validPngDataUrl }),
      });
      const resolved = await fetch(`${srv.baseUrl}/api/profile/avatars/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'viewer-1' },
        body: JSON.stringify({ userIds: ['avatar-u1', 'private-user'] }),
      }).then(r => r.json());
      assert.equal(resolved.avatars['avatar-u1'], okData.avatarUrl);
      assert.equal(resolved.avatars['private-user'], null);

      // Delete removes avatar
      const del = await fetch(`${srv.baseUrl}/api/profile/avatar`, {
        method: 'DELETE',
        headers: { 'x-lifequest-user-id': 'avatar-u1' },
      });
      assert.equal(del.status, 200);
      const getAfter = await fetch(`${srv.baseUrl}/api/profile/avatar`, {
        headers: { 'x-lifequest-user-id': 'avatar-u1' },
      }).then(r => r.json());
      assert.equal(getAfter.avatarUrl, null);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('3. Premium Character Gating: 2 Free, 3 Premium-exclusive, existing grandfathered access, and server-side anti-spoof', async () => {
  assert.deepEqual(FREE_PLAYABLE_HERO_IDS, ['fallen_knight', 'shadowblade']);
  assert.deepEqual(PREMIUM_PLAYABLE_HERO_IDS, ['arcane_mage', 'ranger', 'paladin']);

  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-rework-hero-'));
    const heroSvc = createHeroEntitlementService(tmpDir);
    // Pre-existing user who had picked arcane_mage before Premium gating
    await heroSvc.syncGrandfatheredSelection('legacy-user', 'arcane_mage');

    // Verified paid subscriber in pre-reg/subscription ledger
    fs.writeFileSync(
      path.join(tmpDir, '.lifequest_premium_prereg.json'),
      JSON.stringify({
        subscriptions: [
          { userId: 'premium-user', status: 'active', verifiedServerSide: true },
        ],
        registrations: [],
      }),
      'utf8'
    );

    const srv = await startTempServer(app => heroSvc.registerRoutes(app));
    try {
      // Free user can select free presets
      const freeSelect = await fetch(`${srv.baseUrl}/api/hero/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'free-user' },
        body: JSON.stringify({ heroId: 'shadowblade' }),
      });
      assert.equal(freeSelect.status, 200);

      // Free user blocked (403) from selecting Premium preset
      const lockedSelect = await fetch(`${srv.baseUrl}/api/hero/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'free-user' },
        body: JSON.stringify({ heroId: 'paladin' }),
      });
      assert.equal(lockedSelect.status, 403);

      // Client spoof attempt rejected (403)
      const spoofSelect = await fetch(`${srv.baseUrl}/api/hero/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'free-user' },
        body: JSON.stringify({ heroId: 'paladin', isPremium: true }),
      });
      assert.equal(spoofSelect.status, 403);

      // Legacy user retains grandfathered arcane_mage but cannot switch to another unowned Premium preset
      const legacyKeep = await fetch(`${srv.baseUrl}/api/hero/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'legacy-user' },
        body: JSON.stringify({ heroId: 'arcane_mage' }),
      });
      assert.equal(legacyKeep.status, 200);

      const legacyOtherPremium = await fetch(`${srv.baseUrl}/api/hero/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'legacy-user' },
        body: JSON.stringify({ heroId: 'ranger' }),
      });
      assert.equal(legacyOtherPremium.status, 403);

      // Verified Premium user can select any Premium preset
      const premSelect = await fetch(`${srv.baseUrl}/api/hero/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'premium-user' },
        body: JSON.stringify({ heroId: 'paladin' }),
      });
      assert.equal(premSelect.status, 200);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('4. UI Structure Verification: Battle has 3 tabs, Store in primary nav, Pre-Reg moved to TopBar icon, and RivalsView retired', () => {
  const ROOT = process.cwd();
  assert.equal(fs.existsSync(path.join(ROOT, 'src/components/Social/RivalsView.tsx')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'server/rivalService.ts')), false);

  const battleHubSrc = fs.readFileSync(path.join(ROOT, 'src/components/Battle/BattleHubView.tsx'), 'utf8');
  assert.ok(battleHubSrc.includes("label: 'Country Battle'"));
  assert.ok(battleHubSrc.includes("label: 'Guild War'"));
  assert.ok(battleHubSrc.includes("label: 'Arena'"));
  assert.equal(battleHubSrc.includes('BattleHomeDashboard'), false);
  assert.equal(battleHubSrc.includes('BattleEconomyTab'), false);

  const sidebarSrc = fs.readFileSync(path.join(ROOT, 'src/components/Navigation/Sidebar.tsx'), 'utf8');
  assert.ok(sidebarSrc.includes("id: 'store'"));
  assert.equal(sidebarSrc.includes("id: 'rivals'"), false);
  assert.equal(sidebarSrc.includes("id: 'premium'"), false);

  const topBarSrc = fs.readFileSync(path.join(ROOT, 'src/components/Navigation/TopBar.tsx'), 'utf8');
  assert.ok(topBarSrc.includes("id: 'store'"));
  assert.ok(topBarSrc.includes('setShowPremiumPreRegModal(true)'));
  assert.equal(topBarSrc.includes("id: 'rivals'"), false);
});
