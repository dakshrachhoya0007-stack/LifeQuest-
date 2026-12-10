import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import {
  DEFAULT_REGIONAL_PRICING_CONFIGS,
  detectCountryFromClientSignals,
  formatCurrencyFromMinor,
  resolveRegionalPricing,
} from '../src/data/premiumPricingData.ts';
import { createPremiumPreregService } from '../server/premiumPreregService.ts';

function withIsolatedEnv<T>(fn: () => Promise<T>): Promise<T> {
  const prevUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  const prevSrvUrl = process.env.SUPABASE_URL;
  const prevSrvKey = process.env.SUPABASE_ANON_KEY;
  const prevLaunched = process.env.PREMIUM_PAYMENTS_LAUNCHED;
  const prevRzpId = process.env.RAZORPAY_KEY_ID;
  const prevRzpSecret = process.env.RAZORPAY_KEY_SECRET;

  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.PREMIUM_PAYMENTS_LAUNCHED;
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;

  return fn().finally(() => {
    if (prevUrl !== undefined) process.env.VITE_SUPABASE_URL = prevUrl;
    else delete process.env.VITE_SUPABASE_URL;
    if (prevKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    else delete process.env.VITE_SUPABASE_ANON_KEY;
    if (prevSrvUrl !== undefined) process.env.SUPABASE_URL = prevSrvUrl;
    else delete process.env.SUPABASE_URL;
    if (prevSrvKey !== undefined) process.env.SUPABASE_ANON_KEY = prevSrvKey;
    else delete process.env.SUPABASE_ANON_KEY;
    if (prevLaunched !== undefined) process.env.PREMIUM_PAYMENTS_LAUNCHED = prevLaunched;
    else delete process.env.PREMIUM_PAYMENTS_LAUNCHED;
    if (prevRzpId !== undefined) process.env.RAZORPAY_KEY_ID = prevRzpId;
    else delete process.env.RAZORPAY_KEY_ID;
    if (prevRzpSecret !== undefined) process.env.RAZORPAY_KEY_SECRET = prevRzpSecret;
    else delete process.env.RAZORPAY_KEY_SECRET;
  });
}

async function startTempServer(configure: (app: express.Express) => void) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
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

test('1-3: Founding Member Plan resolves strictly to LIFEQUEST — Founding Member (₹99 INR)', () => {
  const inDetected = detectCountryFromClientSignals({
    timezone: 'Asia/Kolkata',
    languages: ['en-US'],
  });
  assert.equal(inDetected.countryCode, 'IN');
  const inPricing = resolveRegionalPricing(inDetected.countryCode, DEFAULT_REGIONAL_PRICING_CONFIGS);
  assert.equal(inPricing.currencyCode, 'INR');
  assert.equal(inPricing.monthlyAmountMinor, 9900);
  assert.equal(
    formatCurrencyFromMinor({
      amountMinor: inPricing.monthlyAmountMinor,
      currencyCode: inPricing.currencyCode,
      currencySymbol: inPricing.currencySymbol,
      minorUnitMultiplier: inPricing.minorUnitMultiplier,
    }),
    '₹99'
  );

  // Any requested country falls back strictly to the single INR ₹99 Founding Member plan
  const fallbackPricing = resolveRegionalPricing('US', DEFAULT_REGIONAL_PRICING_CONFIGS);
  assert.equal(fallbackPricing.countryCode, 'IN');
  assert.equal(fallbackPricing.currencyCode, 'INR');
  assert.equal(fallbackPricing.monthlyAmountMinor, 9900);
});

test('4-8: End-to-end Founding Member Pre-Registration, foreign-currency rejection, duplicate rejection, live count without PII, server price integrity & cancel', async () => {
  await withIsolatedEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-premium-prereg-'));
    const broadcasts: Array<{ totalRegistered: number; campaignKey: string }> = [];
    const notifications: Array<{ userId: string; title: string; body: string }> = [];

    const service = createPremiumPreregService({
      rootDir: tmpDir,
      broadcastPublicCount: payload => {
        broadcasts.push({
          totalRegistered: payload.totalRegistered,
          campaignKey: payload.campaignKey,
        });
      },
      onNotifyUser: async n => {
        notifications.push({ userId: n.userId, title: n.title, body: n.body });
        return { created: true };
      },
    });

    const srv = await startTempServer(app => service.registerRoutes(app));
    try {
      // Public campaign exposes single ₹99 INR Founding Member plan
      const pubIn = await fetch(`${srv.baseUrl}/api/premium/campaign`, {
        headers: { 'cf-ipcountry': 'US' },
      });
      assert.equal(pubIn.status, 200);
      const pubInJson: any = await pubIn.json();
      assert.equal(pubInJson.selectedPricing.countryCode, 'IN');
      assert.equal(pubInJson.selectedPricing.currencyCode, 'INR');
      assert.equal(pubInJson.selectedPricing.monthlyAmountMinor, 9900);
      assert.equal(pubInJson.supportedPricing.length, 1);
      assert.equal(pubInJson.totalRegistered, 0);
      assert.equal(pubInJson.paymentsLaunched, false);

      // Unauthenticated pre-register & /me fail closed (401)
      const unauthMe = await fetch(`${srv.baseUrl}/api/premium/me`);
      assert.equal(unauthMe.status, 401);

      const unauthReg = await fetch(`${srv.baseUrl}/api/premium/pre-register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countryCode: 'IN', termsAccepted: true }),
      });
      assert.equal(unauthReg.status, 401);

      // Missing termsAccepted rejected (400)
      const noTerms = await fetch(`${srv.baseUrl}/api/premium/pre-register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-india-1',
        },
        body: JSON.stringify({ countryCode: 'IN', termsAccepted: false }),
      });
      assert.equal(noTerms.status, 400);

      // Foreign currency or retired non-founding planId MUST be rejected cleanly (400)
      const badCurrency = await fetch(`${srv.baseUrl}/api/premium/pre-register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-india-1',
        },
        body: JSON.stringify({
          countryCode: 'US',
          currencyCode: 'USD',
          termsAccepted: true,
        }),
      });
      assert.equal(badCurrency.status, 400);

      const badPlan = await fetch(`${srv.baseUrl}/api/premium/pre-register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-india-1',
        },
        body: JSON.stringify({
          planId: 'yearly',
          termsAccepted: true,
        }),
      });
      assert.equal(badPlan.status, 400);

      // Authenticated user submits pre-registration -> server enforces authoritative ₹99 (9900 paise INR)
      const regIn = await fetch(`${srv.baseUrl}/api/premium/pre-register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-india-1',
        },
        body: JSON.stringify({
          planId: 'founding_member',
          countryCode: 'IN',
          detectionMethod: 'geo_header',
          termsAccepted: true,
          username: 'ArjunVanguard',
          displayedAmountMinor: 1, // tamper attempt ignored!
        }),
      });
      assert.equal(regIn.status, 201);
      const regInJson: any = await regIn.json();
      assert.equal(regInJson.success, true);
      assert.equal(regInJson.totalRegistered, 1);
      assert.equal(regInJson.registration.displayedAmountMinor, 9900);
      assert.equal(regInJson.registration.displayCurrency, 'INR');
      assert.equal(regInJson.registration.status, 'registered');
      assert.equal(regInJson.registration.priceGuaranteeMode, 'launch_locked');
      assert.equal(broadcasts.length, 1);
      assert.equal(broadcasts[0].totalRegistered, 1);
      assert.equal(notifications.length, 1);
      assert.ok(notifications[0].body.includes('No payment or Gold was charged'));

      // Duplicate pre-registration rejected cleanly (409)
      const dupReg = await fetch(`${srv.baseUrl}/api/premium/pre-register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-india-1',
        },
        body: JSON.stringify({ countryCode: 'IN', termsAccepted: true }),
      });
      assert.equal(dupReg.status, 409);
      const dupJson: any = await dupReg.json();
      assert.equal(dupJson.duplicate, true);
      assert.equal(dupJson.totalRegistered, 1);

      // Second unique player registers Founding Member
      const regSecond = await fetch(`${srv.baseUrl}/api/premium/pre-register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-in-2',
        },
        body: JSON.stringify({
          countryCode: 'IN',
          detectionMethod: 'locale_timezone',
          termsAccepted: true,
          username: 'ElenaRanger',
        }),
      });
      assert.equal(regSecond.status, 201);
      const regSecondJson: any = await regSecond.json();
      assert.equal(regSecondJson.totalRegistered, 2);
      assert.equal(regSecondJson.registration.displayedAmountMinor, 9900);
      assert.equal(regSecondJson.registration.displayCurrency, 'INR');

      // Public /api/premium/count returns aggregate ONLY — zero PII
      const countRes = await fetch(`${srv.baseUrl}/api/premium/count`);
      assert.equal(countRes.status, 200);
      const countRawText = await countRes.text();
      assert.ok(!countRawText.includes('player-india-1'));
      assert.ok(!countRawText.includes('ArjunVanguard'));
      const countJson = JSON.parse(countRawText);
      assert.equal(countJson.totalRegistered, 2);
      assert.equal(countJson.milestones[0].achieved, false);

      // Authenticated /api/premium/me reflects active registration
      const myStatus = await fetch(`${srv.baseUrl}/api/premium/me`, {
        headers: { 'x-lifequest-user-id': 'player-india-1' },
      });
      const myJson: any = await myStatus.json();
      assert.equal(myJson.registered, true);
      assert.equal(myJson.registration.countryCode, 'IN');
      assert.equal(myJson.registration.displayedAmountMinor, 9900);

      // Cancel decrements live counter cleanly
      const cancelRes = await fetch(`${srv.baseUrl}/api/premium/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-in-2',
        },
      });
      assert.equal(cancelRes.status, 200);
      const cancelJson: any = await cancelRes.json();
      assert.equal(cancelJson.totalRegistered, 1);
      assert.equal(cancelJson.registration.status, 'cancelled');
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('9-12: Future Razorpay checkout rejects retired intervals, fails closed pre-launch, verifies HMAC post-launch, and Super Admin endpoints strictly enforce app_metadata.role === super_admin', async () => {
  await withIsolatedEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-premium-admin-'));
    const dispatches: Array<{ userId: string; title: string }> = [];

    const verifyBearerUser = async (token: string) => {
      if (token === 'token-superadmin') {
        return {
          userId: 'admin-1',
          email: 'admin@lifequest.test',
          appRole: 'super_admin',
        };
      }
      if (token === 'token-player') {
        return {
          userId: 'player-1',
          email: 'player@lifequest.test',
          appRole: 'player',
        };
      }
      return null;
    };

    const service = createPremiumPreregService({
      rootDir: tmpDir,
      verifyBearerUser,
      onNotifyUser: async n => {
        dispatches.push({ userId: n.userId, title: n.title });
        return { created: true };
      },
    });

    const srv = await startTempServer(app => service.registerRoutes(app));
    try {
      // Seed one Founding Member registration
      await fetch(`${srv.baseUrl}/api/premium/pre-register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-in-seed',
        },
        body: JSON.stringify({ countryCode: 'IN', termsAccepted: true, username: 'SeedHero' }),
      });

      // Retired intervals (yearly / lifetime) rejected cleanly (400)
      const retiredPlanCheckout = await fetch(`${srv.baseUrl}/api/premium/subscription/checkout/init`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-in-seed',
        },
        body: JSON.stringify({ planInterval: 'yearly', countryCode: 'IN' }),
      });
      assert.equal(retiredPlanCheckout.status, 400);

      // Future Razorpay checkout MUST fail closed (503) before PREMIUM_PAYMENTS_LAUNCHED=true
      const preLaunchCheckout = await fetch(`${srv.baseUrl}/api/premium/subscription/checkout/init`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-in-seed',
        },
        body: JSON.stringify({ planId: 'founding_member', countryCode: 'IN' }),
      });
      assert.equal(preLaunchCheckout.status, 503);
      const preLaunchJson: any = await preLaunchCheckout.json();
      assert.equal(preLaunchJson.launched, false);

      // Verify HMAC signature validation rejects tampered signature when launched
      process.env.PREMIUM_PAYMENTS_LAUNCHED = 'true';
      process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_123';
      const badVerify = await fetch(`${srv.baseUrl}/api/premium/subscription/checkout/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lifequest-user-id': 'player-in-seed',
        },
        body: JSON.stringify({
          razorpayOrderId: 'order_abc',
          razorpayPaymentId: 'pay_xyz',
          razorpaySignature: crypto.createHmac('sha256', 'wrong_secret').update('order_abc|pay_xyz').digest('hex'),
        }),
      });
      assert.equal(badVerify.status, 403);

      // Non-superadmin user receives 403 on Super Admin analytics & pricing endpoints
      const playerAnalytics = await fetch(`${srv.baseUrl}/api/superadmin/premium/analytics`, {
        headers: { Authorization: 'Bearer token-player' },
      });
      assert.equal(playerAnalytics.status, 403);

      const playerPricing = await fetch(`${srv.baseUrl}/api/superadmin/premium/pricing`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-player',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          countryCode: 'IN',
          countryName: 'India',
          regionGroup: 'Founding Member',
          currencyCode: 'INR',
          currencySymbol: '₹',
          minorUnitMultiplier: 100,
          monthlyAmountMinor: 9900,
        }),
      });
      assert.equal(playerPricing.status, 403);

      // Verified super_admin retrieves full analytics
      const adminAnalytics = await fetch(`${srv.baseUrl}/api/superadmin/premium/analytics`, {
        headers: { Authorization: 'Bearer token-superadmin' },
      });
      assert.equal(adminAnalytics.status, 200);
      const analyticsJson: any = await adminAnalytics.json();
      assert.equal(analyticsJson.metrics.totalActive, 1);
      assert.equal(analyticsJson.byCountry[0].countryCode, 'IN');
      assert.equal(analyticsJson.byCurrency[0].currencyCode, 'INR');
      assert.equal(analyticsJson.dailyGrowth.length, 14);

      // Verified super_admin updates Founding Member config cleanly
      const adminPricingUpdate = await fetch(`${srv.baseUrl}/api/superadmin/premium/pricing`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-superadmin',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          countryCode: 'IN',
          countryName: 'LIFEQUEST — Founding Member',
          regionGroup: 'Founding Member',
          currencyCode: 'INR',
          currencySymbol: '₹',
          minorUnitMultiplier: 100,
          monthlyAmountMinor: 9900,
          isAvailable: true,
          isActive: true,
          priceGuaranteeMode: 'launch_locked',
        }),
      });
      assert.equal(adminPricingUpdate.status, 200);
      const updatedPricingJson: any = await adminPricingUpdate.json();
      assert.equal(updatedPricingJson.pricing.configVersion, 3);
      assert.equal(updatedPricingJson.pricing.priceGuaranteeMode, 'launch_locked');
      assert.equal(updatedPricingJson.pricing.monthlyAmountMinor, 9900);

      // Verified super_admin sends launch readiness notification to active pre-registrants
      const notifyRes = await fetch(`${srv.baseUrl}/api/superadmin/premium/notify-launch`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-superadmin',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: 'Launch Day Ready',
          body: 'Founding Member checkout is opening soon.',
        }),
      });
      assert.equal(notifyRes.status, 200);
      const notifyJson: any = await notifyRes.json();
      assert.equal(notifyJson.targetedUsers, 1);
      assert.equal(notifyJson.notificationsCreated, 1);
      assert.deepEqual(dispatches, [
        { userId: 'player-in-seed', title: 'Founding Member Pre-Registration Confirmed' },
        { userId: 'player-in-seed', title: 'Launch Day Ready' },
      ]);
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
