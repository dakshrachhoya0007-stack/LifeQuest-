import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import {
  isSupabaseAuthConfigured,
  resolveVerifiedCaller,
  resolveVerifiedSuperAdmin,
  type SuperAdminTokenVerifier,
} from './authGuard.ts';
import {
  DEFAULT_CAMPAIGN_MILESTONES,
  DEFAULT_REGIONAL_PRICING_CONFIGS,
  FOUNDING_MEMBER_PLAN,
  FOUNDING_MEMBER_PRICING_CONFIG,
  STANDARD_PREMIUM_PRICE_MINOR,
  PREMIUM_CAMPAIGN_KEY,
  detectCountryFromClientSignals,
  formatCurrencyFromMinor,
  normalizeCountryCode,
  resolveRegionalPricing,
} from '../src/data/premiumPricingData.ts';
import type {
  PremiumCampaignMilestone,
  PremiumCountryDetectionMethod,
  PremiumPlanInterval,
  PremiumPreRegistrationRecord,
  PremiumPreRegistrationStatus,
  PremiumPriceGuaranteeMode,
  PremiumRegionalPricingConfig,
  SuperadminPremiumAnalyticsPayload,
} from '../src/types/game.ts';

interface StoredMilestone {
  id: string;
  campaignKey: string;
  targetCount: number;
  title: string;
  rewardSummary: string;
  isActive: boolean;
  sortOrder: number;
}

interface StoredSubscriptionIntent {
  id: string;
  userId: string;
  planInterval: PremiumPlanInterval;
  countryCode: string;
  currencyCode: string;
  amountMinor: number;
  status: 'pending_payment' | 'active' | 'cancelled';
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  verifiedServerSide: boolean;
  createdAt: string;
  verifiedAt?: string | null;
}

interface PremiumPreregLedger {
  pricingConfigs: PremiumRegionalPricingConfig[];
  milestones: StoredMilestone[];
  registrations: Array<
    PremiumPreRegistrationRecord & {
      username?: string | null;
      email?: string | null;
    }
  >;
  subscriptions: StoredSubscriptionIntent[];
}

export interface PremiumPreregServiceDeps {
  rootDir: string;
  verifyBearerUser?: SuperAdminTokenVerifier;
  broadcastPublicCount?: (payload: {
    campaignKey: string;
    totalRegistered: number;
    milestones: PremiumCampaignMilestone[];
    updatedAt: string;
  }) => void;
  onNotifyUser?: (params: {
    userId: string;
    eventKey: string;
    title: string;
    body: string;
    actionTab?: string;
    payload?: Record<string, any>;
  }) => Promise<any>;
  callSupabaseRpc?: (
    rpcName: string,
    bearerToken: string | null,
    payload?: Record<string, any>
  ) => Promise<{ ok: boolean; status: number; data: any; error?: string }>;
}

function getSupabaseEnv() {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  return { supabaseUrl, anonKey };
}

async function defaultSupabaseRpc(
  rpcName: string,
  bearerToken: string | null,
  payload: Record<string, any> = {}
): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  const { supabaseUrl, anonKey } = getSupabaseEnv();
  if (!supabaseUrl || !anonKey) {
    return { ok: false, status: 503, data: null, error: 'Supabase not configured' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {
      apikey: anonKey,
      'Content-Type': 'application/json',
    };
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    } else {
      headers.Authorization = `Bearer ${anonKey}`;
    }
    const resp = await fetch(`${supabaseUrl}/rest/v1/rpc/${encodeURIComponent(rpcName)}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const parsed = await resp.json().catch(() => null);
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        data: parsed,
        error: parsed?.message || parsed?.error || `RPC ${rpcName} failed (${resp.status})`,
      };
    }
    return { ok: true, status: resp.status, data: parsed };
  } catch (err: any) {
    return { ok: false, status: 502, data: null, error: err?.message || 'Supabase RPC error' };
  } finally {
    clearTimeout(timer);
  }
}

function isSupabaseSchemaMissing(res: { status: number; error?: string; data?: any }): boolean {
  const code = String(res.data?.code || '');
  const msg = String(res.error || '').toLowerCase();
  return (
    res.status === 404 ||
    code === '42883' ||
    code === '42P01' ||
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

function getBearerFromReq(req: Request): string | null {
  const raw = String(req.headers['authorization'] || '').trim();
  if (!raw.toLowerCase().startsWith('bearer ')) return null;
  const tok = raw.slice(7).trim();
  return tok || null;
}

export function detectRequestCountry(req: Request): {
  countryCode: string;
  method: PremiumCountryDetectionMethod;
} {
  const explicit = String(req.query.country || req.body?.countryCode || '').trim();
  if (explicit) {
    return {
      countryCode: normalizeCountryCode(explicit),
      method: 'manual',
    };
  }

  // 1. Trusted CDN / Proxy Geo Headers
  const geoHeaders = [
    req.headers['cf-ipcountry'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-appengine-country'],
    req.headers['x-country-code'],
    req.headers['fly-client-country'],
  ];
  for (const h of geoHeaders) {
    const val = Array.isArray(h) ? h[0] : h;
    if (typeof val === 'string' && val.trim() && val.trim().toUpperCase() !== 'XX') {
      return {
        countryCode: normalizeCountryCode(val),
        method: 'geo_header',
      };
    }
  }

  // 2. Non-currency timezone & locale signals
  const tzHint = typeof req.query.tz === 'string' ? req.query.tz : '';
  const langHint = typeof req.query.lang === 'string' ? req.query.lang : '';
  const acceptLang = String(req.headers['accept-language'] || '')
    .split(',')
    .map(part => part.split(';')[0]?.trim())
    .filter(Boolean);

  const clientSignal = detectCountryFromClientSignals({
    timezone: tzHint || undefined,
    languages: [langHint, ...acceptLang].filter(Boolean),
  });
  return clientSignal;
}

function buildMilestones(
  ledger: PremiumPreregLedger,
  totalRegistered: number,
  campaignKey = PREMIUM_CAMPAIGN_KEY
): PremiumCampaignMilestone[] {
  return ledger.milestones
    .filter(m => m.campaignKey === campaignKey && m.isActive)
    .sort((a, b) => a.targetCount - b.targetCount)
    .map(m => ({
      id: m.id,
      campaignKey: m.campaignKey,
      targetCount: m.targetCount,
      title: m.title,
      rewardSummary: m.rewardSummary,
      isActive: m.isActive,
      achieved: totalRegistered >= m.targetCount,
      sortOrder: m.sortOrder,
    }));
}

export function createPremiumPreregService(deps: PremiumPreregServiceDeps) {
  const LEDGER_PATH = path.join(deps.rootDir, '.lifequest_premium_prereg.json');
  const runRpc = deps.callSupabaseRpc || defaultSupabaseRpc;
  let queue: Promise<void> = Promise.resolve();

  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = queue;
    queue = new Promise<void>(resolve => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const readLedger = (): PremiumPreregLedger => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return {
            pricingConfigs:
              Array.isArray(parsed.pricingConfigs) && parsed.pricingConfigs.length > 0
                ? parsed.pricingConfigs
                : DEFAULT_REGIONAL_PRICING_CONFIGS.map(c => ({ ...c })),
            milestones:
              Array.isArray(parsed.milestones) && parsed.milestones.length > 0
                ? parsed.milestones
                : DEFAULT_CAMPAIGN_MILESTONES.map(m => ({ ...m })),
            registrations: Array.isArray(parsed.registrations) ? parsed.registrations : [],
            subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
          };
        }
      }
    } catch {
      // ignore corrupted file
    }
    return {
      pricingConfigs: DEFAULT_REGIONAL_PRICING_CONFIGS.map(c => ({ ...c })),
      milestones: DEFAULT_CAMPAIGN_MILESTONES.map(m => ({ ...m })),
      registrations: [],
      subscriptions: [],
    };
  };

  const writeLedger = (ledger: PremiumPreregLedger) => {
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2), 'utf8');
  };

  const isPaymentsLaunched = () => process.env.PREMIUM_PAYMENTS_LAUNCHED === 'true';

  const countActiveUnique = (ledger: PremiumPreregLedger, campaignKey = PREMIUM_CAMPAIGN_KEY): number => {
    const ids = new Set<string>();
    for (const r of ledger.registrations) {
      if (
        r.campaignKey === campaignKey &&
        (r.status === 'registered' || r.status === 'converted_to_paid')
      ) {
        ids.add(r.userId);
      }
    }
    return ids.size;
  };

  const broadcastLatestCount = (
    campaignKey: string,
    totalRegistered: number,
    milestones: PremiumCampaignMilestone[]
  ) => {
    deps.broadcastPublicCount?.({
      campaignKey,
      totalRegistered,
      milestones,
      updatedAt: new Date().toISOString(),
    });
  };

  const registerRoutes = (app: Express) => {
    // 1. Public Campaign Info + Country Pricing Detection + Live Aggregate Count (Zero PII)
    app.get('/api/premium/campaign', async (req: Request, res: Response) => {
      const detected = detectRequestCountry(req);
      const requestedMethod: PremiumCountryDetectionMethod =
        req.query.country ? 'manual' : detected.method;

      if (isSupabaseAuthConfigured() || deps.callSupabaseRpc) {
        const rpc = await runRpc('rpc_get_premium_prereg_public_summary', null, {
          p_country_code: 'IN',
          p_campaign_key: PREMIUM_CAMPAIGN_KEY,
        });
        if (rpc.ok && rpc.data) {
          const d = rpc.data;
          const activeConfig = resolveRegionalPricing('IN', DEFAULT_REGIONAL_PRICING_CONFIGS);
          res.json({
            success: true,
            campaignKey: String(d.campaignKey || PREMIUM_CAMPAIGN_KEY),
            totalRegistered: Math.max(0, Number(d.totalRegistered || 0)),
            selectedPricing: activeConfig,
            supportedPricing: [activeConfig],
            milestones: Array.isArray(d.milestones) ? d.milestones : [],
            detectedCountryCode: 'IN',
            detectionMethod: requestedMethod,
            paymentProvider: 'razorpay',
            paymentsLaunched: isPaymentsLaunched(),
            checkedAt: String(d.checkedAt || new Date().toISOString()),
          });
          return;
        }
        if (!isSupabaseSchemaMissing(rpc)) {
          res.status(502).json({
            success: false,
            error: rpc.error || 'Could not retrieve Premium campaign summary.',
          });
          return;
        }
      }

      const ledger = readLedger();
      const totalRegistered = countActiveUnique(ledger);
      const selected = resolveRegionalPricing('IN', ledger.pricingConfigs);
      const milestones = buildMilestones(ledger, totalRegistered);

      res.json({
        success: true,
        campaignKey: PREMIUM_CAMPAIGN_KEY,
        totalRegistered,
        selectedPricing: selected,
        supportedPricing: [selected],
        milestones,
        detectedCountryCode: 'IN',
        detectionMethod: requestedMethod,
        paymentProvider: 'razorpay',
        paymentsLaunched: isPaymentsLaunched(),
        checkedAt: new Date().toISOString(),
      });
    });

    // 2. Lightweight Public Global Pre-Registration Counter (Zero PII)
    app.get('/api/premium/count', async (_req: Request, res: Response) => {
      if (isSupabaseAuthConfigured() || deps.callSupabaseRpc) {
        const rpc = await runRpc('rpc_get_premium_prereg_public_summary', null, {
          p_country_code: 'GLOBAL',
          p_campaign_key: PREMIUM_CAMPAIGN_KEY,
        });
        if (rpc.ok && rpc.data) {
          res.json({
            success: true,
            campaignKey: String(rpc.data.campaignKey || PREMIUM_CAMPAIGN_KEY),
            totalRegistered: Math.max(0, Number(rpc.data.totalRegistered || 0)),
            milestones: Array.isArray(rpc.data.milestones) ? rpc.data.milestones : [],
            checkedAt: String(rpc.data.checkedAt || new Date().toISOString()),
          });
          return;
        }
        if (!isSupabaseSchemaMissing(rpc)) {
          res.status(502).json({ success: false, error: rpc.error || 'Counter unavailable.' });
          return;
        }
      }

      const ledger = readLedger();
      const totalRegistered = countActiveUnique(ledger);
      res.json({
        success: true,
        campaignKey: PREMIUM_CAMPAIGN_KEY,
        totalRegistered,
        milestones: buildMilestones(ledger, totalRegistered),
        checkedAt: new Date().toISOString(),
      });
    });

    // 3. Authenticated User's Own Pre-Registration Status
    app.get('/api/premium/me', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const bearer = getBearerFromReq(req);
      if ((isSupabaseAuthConfigured() || deps.callSupabaseRpc) && bearer) {
        const rpc = await runRpc('rpc_get_my_premium_preregistration', bearer, {
          p_campaign_key: PREMIUM_CAMPAIGN_KEY,
        });
        if (rpc.ok && rpc.data) {
          res.json({
            success: true,
            registered: Boolean(rpc.data.registered),
            registration: rpc.data.registration || null,
          });
          return;
        }
        if (!isSupabaseSchemaMissing(rpc)) {
          res.status(502).json({
            success: false,
            error: rpc.error || 'Failed to read pre-registration status.',
          });
          return;
        }
      }

      const ledger = readLedger();
      const found = ledger.registrations.find(
        r => r.userId === auth.userId && r.campaignKey === PREMIUM_CAMPAIGN_KEY
      );
      res.json({
        success: true,
        registered: Boolean(
          found && (found.status === 'registered' || found.status === 'converted_to_paid')
        ),
        registration: found || null,
      });
    });

    // 4. Authenticated Free Pre-Registration (Server Resolves Price — Never Trusts Client Price!)
    app.post('/api/premium/pre-register', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const termsAccepted = req.body?.termsAccepted === true;
      if (!termsAccepted) {
        res.status(400).json({
          success: false,
          error: 'Please review and accept the free pre-registration terms first.',
        });
        return;
      }

      // Reject retired multi-tier / non-Founding-Member / foreign-currency override attempts cleanly
      const rawPlanId = typeof req.body?.planId === 'string' ? req.body.planId.trim().toLowerCase() : '';
      if (rawPlanId && rawPlanId !== 'founding_member') {
        res.status(400).json({
          success: false,
          error: 'Only the LIFEQUEST — Founding Member (₹99) plan is active.',
        });
        return;
      }
      const rawCurrency =
        typeof req.body?.currencyCode === 'string'
          ? req.body.currencyCode.trim().toUpperCase()
          : typeof req.body?.displayCurrency === 'string'
          ? req.body.displayCurrency.trim().toUpperCase()
          : '';
      if (rawCurrency && rawCurrency !== 'INR') {
        res.status(400).json({
          success: false,
          error: 'Only INR (₹99 Founding Member) pre-registration is active.',
        });
        return;
      }

      const requestedCountry = 'IN';
      const detectionMethod: PremiumCountryDetectionMethod =
        req.body?.detectionMethod === 'geo_header' ||
        req.body?.detectionMethod === 'locale_timezone' ||
        req.body?.detectionMethod === 'manual'
          ? req.body.detectionMethod
          : 'manual';

      const bearer = getBearerFromReq(req);
      if ((isSupabaseAuthConfigured() || deps.callSupabaseRpc) && bearer) {
        const rpc = await runRpc('rpc_pre_register_premium', bearer, {
          p_country_code: requestedCountry,
          p_detection_method: detectionMethod,
          p_terms_accepted: true,
          p_campaign_key: PREMIUM_CAMPAIGN_KEY,
        });
        if (rpc.ok && rpc.data) {
          if (rpc.data.success === false) {
            const status = Number(rpc.data.code || (rpc.data.duplicate ? 409 : 400));
            res.status(status).json({
              success: false,
              duplicate: Boolean(rpc.data.duplicate),
              error: rpc.data.error || 'Pre-registration could not be completed.',
              registration: rpc.data.registration || null,
              totalRegistered: rpc.data.totalRegistered,
            });
            return;
          }

          const totalRegistered = Math.max(0, Number(rpc.data.totalRegistered || 1));
          const summaryRpc = await runRpc('rpc_get_premium_prereg_public_summary', null, {
            p_country_code: requestedCountry,
            p_campaign_key: PREMIUM_CAMPAIGN_KEY,
          }).catch(() => ({ ok: false, status: 500, data: null }));
          const milestones = Array.isArray(summaryRpc.data?.milestones)
            ? summaryRpc.data.milestones
            : [];

          broadcastLatestCount(PREMIUM_CAMPAIGN_KEY, totalRegistered, milestones);

          if (deps.onNotifyUser && rpc.data.registration) {
            const reg = rpc.data.registration as PremiumPreRegistrationRecord;
            await deps.onNotifyUser({
              userId: auth.userId,
              eventKey: `premium_prereg_${PREMIUM_CAMPAIGN_KEY}`,
              title: 'Founding Member Pre-Registration Confirmed',
              body: `You are pre-registered for ${FOUNDING_MEMBER_PLAN.name} (₹${FOUNDING_MEMBER_PLAN.priceInr}). No payment or Gold was charged.`,
              actionTab: 'premium',
              payload: { registrationId: reg.id, countryCode: reg.countryCode },
            });
          }

          res.status(201).json({
            success: true,
            totalRegistered,
            milestones,
            registration: rpc.data.registration,
          });
          return;
        }
        if (!isSupabaseSchemaMissing(rpc)) {
          res.status(rpc.status === 401 || rpc.status === 403 ? rpc.status : 502).json({
            success: false,
            error: rpc.error || 'Could not save Premium pre-registration.',
          });
          return;
        }
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const existingIdx = ledger.registrations.findIndex(
          r => r.userId === auth.userId && r.campaignKey === PREMIUM_CAMPAIGN_KEY
        );
        const existing = existingIdx >= 0 ? ledger.registrations[existingIdx] : null;
        if (existing && (existing.status === 'registered' || existing.status === 'converted_to_paid')) {
          return {
            status: 409,
            payload: {
              success: false,
              duplicate: true,
              error: 'You are already pre-registered as a LIFEQUEST Founding Member.',
              registration: existing,
              totalRegistered: countActiveUnique(ledger),
            },
          };
        }

        const pricing = { ...FOUNDING_MEMBER_PRICING_CONFIG };
        const nowIso = new Date().toISOString();
        const record: PremiumPreRegistrationRecord & { username?: string | null; email?: string | null } = {
          id: existing?.id || `prereg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          userId: auth.userId!,
          username: typeof req.body?.username === 'string' ? req.body.username.trim().slice(0, 60) : null,
          email: auth.email || null,
          campaignKey: PREMIUM_CAMPAIGN_KEY,
          countryCode: 'IN',
          countryName: FOUNDING_MEMBER_PLAN.name,
          displayCurrency: 'INR',
          displayedAmountMinor: FOUNDING_MEMBER_PLAN.priceMinor,
          minorUnitMultiplier: FOUNDING_MEMBER_PLAN.minorUnitMultiplier,
          pricingConfigVersion: pricing.configVersion,
          priceGuaranteeMode: 'launch_locked',
          detectionMethod,
          status: 'registered',
          termsAccepted: true,
          termsAcceptedAt: nowIso,
          registeredAt: nowIso,
          cancelledAt: null,
          notificationSentAt: null,
        };

        if (existingIdx >= 0) {
          ledger.registrations[existingIdx] = record;
        } else {
          ledger.registrations.unshift(record);
        }
        writeLedger(ledger);

        const totalRegistered = countActiveUnique(ledger);
        const milestones = buildMilestones(ledger, totalRegistered);
        return {
          status: 201,
          broadcast: { totalRegistered, milestones },
          record,
          payload: {
            success: true,
            totalRegistered,
            milestones,
            registration: record,
          },
        };
      });

      if (outcome.broadcast) {
        broadcastLatestCount(
          PREMIUM_CAMPAIGN_KEY,
          outcome.broadcast.totalRegistered,
          outcome.broadcast.milestones
        );
      }

      if (outcome.status === 201 && deps.onNotifyUser && outcome.record) {
        const reg = outcome.record;
        await deps.onNotifyUser({
          userId: auth.userId,
          eventKey: `premium_prereg_${PREMIUM_CAMPAIGN_KEY}`,
          title: 'Founding Member Pre-Registration Confirmed',
          body: `You are pre-registered for ${FOUNDING_MEMBER_PLAN.name} (₹${FOUNDING_MEMBER_PLAN.priceInr}). No payment or Gold was charged.`,
          actionTab: 'premium',
          payload: { registrationId: reg.id, countryCode: reg.countryCode },
        });
      }

      res.status(outcome.status).json(outcome.payload);
    });

    // 5. Optional Cancel Pre-Registration
    app.post('/api/premium/cancel', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const bearer = getBearerFromReq(req);
      if ((isSupabaseAuthConfigured() || deps.callSupabaseRpc) && bearer) {
        const rpc = await runRpc('rpc_cancel_premium_pre_registration', bearer, {
          p_campaign_key: PREMIUM_CAMPAIGN_KEY,
        });
        if (rpc.ok && rpc.data) {
          if (rpc.data.success === false) {
            res.status(400).json({ success: false, error: rpc.data.error });
            return;
          }
          const totalRegistered = Math.max(0, Number(rpc.data.totalRegistered || 0));
          broadcastLatestCount(PREMIUM_CAMPAIGN_KEY, totalRegistered, []);
          res.json({
            success: true,
            totalRegistered,
            registration: rpc.data.registration,
          });
          return;
        }
        if (!isSupabaseSchemaMissing(rpc)) {
          res.status(502).json({ success: false, error: rpc.error || 'Cancellation failed.' });
          return;
        }
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const found = ledger.registrations.find(
          r =>
            r.userId === auth.userId &&
            r.campaignKey === PREMIUM_CAMPAIGN_KEY &&
            r.status === 'registered'
        );
        if (!found) {
          return {
            status: 400,
            payload: { success: false, error: 'No active pre-registration found.' },
          };
        }
        found.status = 'cancelled';
        found.cancelledAt = new Date().toISOString();
        writeLedger(ledger);
        const totalRegistered = countActiveUnique(ledger);
        const milestones = buildMilestones(ledger, totalRegistered);
        return {
          status: 200,
          broadcast: { totalRegistered, milestones },
          payload: {
            success: true,
            totalRegistered,
            milestones,
            registration: found,
          },
        };
      });

      if (outcome.broadcast) {
        broadcastLatestCount(
          PREMIUM_CAMPAIGN_KEY,
          outcome.broadcast.totalRegistered,
          outcome.broadcast.milestones
        );
      }

      res.status(outcome.status).json(outcome.payload);
    });

    // 6. Future Razorpay Subscription Activation Architecture (Fail-Closed Until Launched)
    app.post('/api/premium/subscription/checkout/init', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const requestedInterval = String(req.body?.planInterval || 'monthly').trim().toLowerCase();
      if (requestedInterval === 'yearly' || requestedInterval === 'lifetime') {
        res.status(400).json({
          success: false,
          error: 'Only the LIFEQUEST — Founding Member (₹99 INR) plan is active.',
        });
        return;
      }

      if (!isPaymentsLaunched()) {
        res.status(503).json({
          success: false,
          launched: false,
          provider: 'razorpay',
          error:
            'LIFEQUEST Premium subscriptions have not launched yet. Your free pre-registration does not initiate payment and will notify you when Razorpay checkout opens.',
        });
        return;
      }

      const rzpKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
      const rzpKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
      if (!rzpKeyId || !rzpKeySecret) {
        res.status(503).json({
          success: false,
          launched: false,
          provider: 'razorpay',
          error: 'Razorpay payment gateway keys are not configured on the server.',
        });
        return;
      }

      const planInterval: PremiumPlanInterval = 'monthly';
      // Verify the discount from the authenticated server-side registration record.
      const bearer = getBearerFromReq(req);
      let hasFoundingReservation = false;
      if ((isSupabaseAuthConfigured() || deps.callSupabaseRpc) && bearer) {
        const registrationRpc = await runRpc('rpc_get_my_premium_preregistration', bearer, { p_campaign_key: PREMIUM_CAMPAIGN_KEY });
        if (registrationRpc.ok && registrationRpc.data) {
          const status = registrationRpc.data.registration?.status;
          hasFoundingReservation = Boolean(registrationRpc.data.registered) || status === 'registered' || status === 'converted_to_paid';
        } else if (!isSupabaseSchemaMissing(registrationRpc)) {
          res.status(502).json({ success: false, error: registrationRpc.error || 'Could not verify your Founding Member reservation.' });
          return;
        }
      } else {
        const registration = readLedger().registrations.find(item => item.userId === auth.userId && item.campaignKey === PREMIUM_CAMPAIGN_KEY);
        hasFoundingReservation = Boolean(registration && (registration.status === 'registered' || registration.status === 'converted_to_paid'));
      }
      const amountMinor = hasFoundingReservation ? FOUNDING_MEMBER_PLAN.priceMinor : STANDARD_PREMIUM_PRICE_MINOR;
      const pricing = { ...FOUNDING_MEMBER_PRICING_CONFIG, monthlyAmountMinor: amountMinor };

      // Server-side Razorpay Order creation (never trusts client price)
      const basicAuth = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountMinor,
          currency: pricing.currencyCode,
          receipt: `lq_prem_${auth.userId.slice(0, 8)}_${Date.now()}`,
          notes: {
            userId: auth.userId,
            planInterval,
            countryCode: pricing.countryCode,
            foundingMemberDiscount: hasFoundingReservation,
          },
        }),
      });

      const orderData = await rzpRes.json().catch(() => null);
      if (!rzpRes.ok || !orderData?.id) {
        res.status(502).json({
          success: false,
          error: orderData?.error?.description || 'Could not initialize Razorpay order.',
        });
        return;
      }

      await withLock(() => {
        const current = readLedger();
        current.subscriptions.unshift({
          id: `sub_${Date.now()}`,
          userId: auth.userId!,
          planInterval,
          countryCode: pricing.countryCode,
          currencyCode: pricing.currencyCode,
          amountMinor,
          status: 'pending_payment',
          razorpayOrderId: String(orderData.id),
          verifiedServerSide: false,
          createdAt: new Date().toISOString(),
        });
        writeLedger(current);
      });

      res.json({
        success: true,
        provider: 'razorpay',
        orderId: orderData.id,
        amountMinor,
        currencyCode: pricing.currencyCode,
        planInterval,
        foundingMemberDiscount: hasFoundingReservation,
      });
    });

    app.post('/api/premium/subscription/checkout/verify', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const rzpKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
      if (!isPaymentsLaunched() || !rzpKeySecret) {
        res.status(503).json({
          success: false,
          error: 'Razorpay payment verification is inactive before official launch.',
        });
        return;
      }

      const orderId = String(req.body?.razorpayOrderId || '').trim();
      const paymentId = String(req.body?.razorpayPaymentId || '').trim();
      const signature = String(req.body?.razorpaySignature || '').trim();
      if (!orderId || !paymentId || !signature) {
        res.status(400).json({ success: false, error: 'Missing Razorpay verification fields.' });
        return;
      }

      const expectedSig = crypto
        .createHmac('sha256', rzpKeySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(signature, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.status(403).json({ success: false, error: 'Invalid payment signature.' });
        return;
      }

      const verified = await withLock(() => {
        const ledger = readLedger();
        const sub = ledger.subscriptions.find(
          s => s.razorpayOrderId === orderId && s.userId === auth.userId
        );
        if (!sub) return null;
        sub.status = 'active';
        sub.razorpayPaymentId = paymentId;
        sub.verifiedServerSide = true;
        sub.verifiedAt = new Date().toISOString();

        const reg = ledger.registrations.find(
          r => r.userId === auth.userId && r.campaignKey === PREMIUM_CAMPAIGN_KEY
        );
        if (reg && reg.status === 'registered') {
          reg.status = 'converted_to_paid';
        }
        writeLedger(ledger);
        return sub;
      });

      if (!verified) {
        res.status(404).json({ success: false, error: 'Subscription order not found.' });
        return;
      }

      res.json({ success: true, subscription: verified });
    });

    // 7. Super Admin Analytics (Strictly app_metadata.role === 'super_admin')
    app.get('/api/superadmin/premium/analytics', async (req: Request, res: Response) => {
      const adminAuth = await resolveVerifiedSuperAdmin(req, deps.verifyBearerUser);
      if (!adminAuth.ok || !adminAuth.bearerToken) {
        res.status(adminAuth.status).json({
          success: false,
          authorized: false,
          error: adminAuth.error || 'Forbidden: super_admin role required.',
        });
        return;
      }

      const statusFilter =
        typeof req.query.status === 'string' && req.query.status.trim()
          ? req.query.status.trim()
          : null;
      const countryFilter =
        typeof req.query.country === 'string' && req.query.country.trim()
          ? normalizeCountryCode(req.query.country)
          : null;

      if (isSupabaseAuthConfigured() || deps.callSupabaseRpc) {
        const rpc = await runRpc(
          'rpc_superadmin_get_premium_prereg_analytics',
          adminAuth.bearerToken,
          {
            p_campaign_key: PREMIUM_CAMPAIGN_KEY,
            p_status: statusFilter,
            p_country_code: countryFilter,
          }
        );
        if (rpc.ok && rpc.data) {
          res.json({
            success: true,
            paymentsLaunched: isPaymentsLaunched(),
            ...rpc.data,
          });
          return;
        }
        if (!isSupabaseSchemaMissing(rpc)) {
          res.status(rpc.status === 401 || rpc.status === 403 ? rpc.status : 502).json({
            success: false,
            error: rpc.error || 'Could not load Premium analytics.',
          });
          return;
        }
      }

      const ledger = readLedger();
      const analytics = buildLocalSuperadminAnalytics(ledger, statusFilter, countryFilter);
      res.json({
        success: true,
        paymentsLaunched: isPaymentsLaunched(),
        ...analytics,
      });
    });

    // 8. Super Admin Regional Pricing Management (Strictly app_metadata.role === 'super_admin')
    app.post('/api/superadmin/premium/pricing', async (req: Request, res: Response) => {
      const adminAuth = await resolveVerifiedSuperAdmin(req, deps.verifyBearerUser);
      if (!adminAuth.ok || !adminAuth.bearerToken) {
        res.status(adminAuth.status).json({
          success: false,
          authorized: false,
          error: adminAuth.error || 'Forbidden: super_admin role required.',
        });
        return;
      }

      const countryCode = String(req.body?.countryCode || '').trim().toUpperCase();
      const countryName = String(req.body?.countryName || '').trim();
      const regionGroup = String(req.body?.regionGroup || 'International').trim();
      const currencyCode = String(req.body?.currencyCode || '').trim().toUpperCase();
      const currencySymbol = String(req.body?.currencySymbol || '').trim();
      const minorUnitMultiplier = [1, 100, 1000].includes(Number(req.body?.minorUnitMultiplier))
        ? Number(req.body?.minorUnitMultiplier)
        : 100;
      const monthlyAmountMinor = Math.round(Number(req.body?.monthlyAmountMinor || 0));
      const yearlyAmountMinor =
        req.body?.yearlyAmountMinor === null || req.body?.yearlyAmountMinor === undefined || req.body?.yearlyAmountMinor === ''
          ? null
          : Math.round(Number(req.body.yearlyAmountMinor));
      const lifetimeAmountMinor =
        req.body?.lifetimeAmountMinor === null || req.body?.lifetimeAmountMinor === undefined || req.body?.lifetimeAmountMinor === ''
          ? null
          : Math.round(Number(req.body.lifetimeAmountMinor));
      const isAvailable = req.body?.isAvailable !== false;
      const isActive = req.body?.isActive !== false;
      const priceGuaranteeMode: PremiumPriceGuaranteeMode =
        req.body?.priceGuaranteeMode === 'launch_locked' ? 'launch_locked' : 'indicative';

      if (countryCode.length < 2 || countryCode.length > 12) {
        res.status(400).json({ success: false, error: 'Invalid countryCode (2-12 chars).' });
        return;
      }
      if (!countryName || currencyCode.length !== 3 || !currencySymbol || monthlyAmountMinor <= 0) {
        res.status(400).json({
          success: false,
          error: 'countryName, 3-letter currencyCode, currencySymbol, and positive monthlyAmountMinor are required.',
        });
        return;
      }

      if (isSupabaseAuthConfigured() || deps.callSupabaseRpc) {
        const rpc = await runRpc(
          'rpc_superadmin_upsert_premium_pricing',
          adminAuth.bearerToken,
          {
            p_country_code: countryCode,
            p_country_name: countryName,
            p_region_group: regionGroup,
            p_currency_code: currencyCode,
            p_currency_symbol: currencySymbol,
            p_minor_unit_multiplier: minorUnitMultiplier,
            p_monthly_amount_minor: monthlyAmountMinor,
            p_yearly_amount_minor: yearlyAmountMinor,
            p_lifetime_amount_minor: lifetimeAmountMinor,
            p_is_available: isAvailable,
            p_is_active: isActive,
            p_price_guarantee_mode: priceGuaranteeMode,
          }
        );
        if (rpc.ok && rpc.data) {
          if (rpc.data.success === false) {
            res.status(400).json({ success: false, error: rpc.data.error });
            return;
          }
          res.json({ success: true, pricing: rpc.data.pricing });
          return;
        }
        if (!isSupabaseSchemaMissing(rpc)) {
          res.status(rpc.status === 401 || rpc.status === 403 ? rpc.status : 502).json({
            success: false,
            error: rpc.error || 'Could not update regional pricing.',
          });
          return;
        }
      }

      const updatedPricing = await withLock(() => {
        const ledger = readLedger();
        const idx = ledger.pricingConfigs.findIndex(c => c.countryCode === countryCode);
        const prevVersion = idx >= 0 ? Number(ledger.pricingConfigs[idx].configVersion || 1) : 0;
        const nextRow: PremiumRegionalPricingConfig = {
          id: idx >= 0 ? ledger.pricingConfigs[idx].id : `cfg-${countryCode.toLowerCase()}`,
          countryCode,
          countryName,
          regionGroup,
          currencyCode,
          currencySymbol,
          minorUnitMultiplier,
          monthlyAmountMinor,
          yearlyAmountMinor,
          lifetimeAmountMinor,
          isAvailable,
          isActive,
          priceGuaranteeMode,
          configVersion: prevVersion + 1,
          updatedAt: new Date().toISOString(),
        };
        if (idx >= 0) ledger.pricingConfigs[idx] = nextRow;
        else ledger.pricingConfigs.push(nextRow);
        writeLedger(ledger);
        return nextRow;
      });

      res.json({ success: true, pricing: updatedPricing });
    });

    // 9. Super Admin Launch Readiness Notification Trigger (notify pre-registered users when launching)
    app.post('/api/superadmin/premium/notify-launch', async (req: Request, res: Response) => {
      const adminAuth = await resolveVerifiedSuperAdmin(req, deps.verifyBearerUser);
      if (!adminAuth.ok || !adminAuth.bearerToken) {
        res.status(adminAuth.status).json({
          success: false,
          authorized: false,
          error: adminAuth.error || 'Forbidden: super_admin role required.',
        });
        return;
      }

      const title = String(req.body?.title || 'LIFEQUEST Premium Launch Update').trim().slice(0, 120);
      const body = String(
        req.body?.body ||
          'LIFEQUEST Premium activation is opening soon. Open the Premium hub to review your regional offer.'
      )
        .trim()
        .slice(0, 320);

      let targetUserIds: string[] = [];
      if (isSupabaseAuthConfigured() || deps.callSupabaseRpc) {
        const rpc = await runRpc(
          'rpc_superadmin_get_premium_prereg_analytics',
          adminAuth.bearerToken,
          { p_campaign_key: PREMIUM_CAMPAIGN_KEY, p_status: 'registered', p_country_code: null }
        );
        if (rpc.ok && Array.isArray(rpc.data?.latestRegistrations)) {
          targetUserIds = rpc.data.latestRegistrations
            .map((r: any) => String(r.userId || '').trim())
            .filter(Boolean);
        }
      }
      if (targetUserIds.length === 0) {
        const ledger = readLedger();
        targetUserIds = ledger.registrations
          .filter(r => r.status === 'registered')
          .map(r => r.userId);
      }

      const uniqueIds = Array.from(new Set(targetUserIds));
      let sent = 0;
      if (deps.onNotifyUser) {
        for (const uid of uniqueIds) {
          const notif = await deps.onNotifyUser({
            userId: uid,
            eventKey: `premium_launch_notice_${Date.now()}_${uid.slice(0, 8)}`,
            title,
            body,
            actionTab: 'premium',
          });
          if (notif?.created) sent += 1;
        }
      }

      res.json({ success: true, targetedUsers: uniqueIds.length, notificationsCreated: sent });
    });
  };

  return { registerRoutes };
}

function buildLocalSuperadminAnalytics(
  ledger: PremiumPreregLedger,
  statusFilter: string | null,
  countryFilter: string | null
): SuperadminPremiumAnalyticsPayload {
  const now = new Date();
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86400 * 1000);

  const activeRegs = ledger.registrations.filter(
    r =>
      r.campaignKey === PREMIUM_CAMPAIGN_KEY &&
      (r.status === 'registered' || r.status === 'converted_to_paid')
  );
  const cancelledRegs = ledger.registrations.filter(
    r => r.campaignKey === PREMIUM_CAMPAIGN_KEY && r.status === 'cancelled'
  );
  const convertedRegs = ledger.registrations.filter(
    r => r.campaignKey === PREMIUM_CAMPAIGN_KEY && r.status === 'converted_to_paid'
  );

  const registeredToday = activeRegs.filter(r => new Date(r.registeredAt) >= startOfDay).length;
  const registeredThisWeek = activeRegs.filter(r => new Date(r.registeredAt) >= sevenDaysAgo).length;

  const countryCounts = new Map<string, { countryCode: string; countryName: string; count: number }>();
  const currencyCounts = new Map<string, number>();

  for (const r of activeRegs) {
    const prev = countryCounts.get(r.countryCode) || {
      countryCode: r.countryCode,
      countryName: r.countryName,
      count: 0,
    };
    prev.count += 1;
    countryCounts.set(r.countryCode, prev);

    currencyCounts.set(r.displayCurrency, (currencyCounts.get(r.displayCurrency) || 0) + 1);
  }

  const dailyGrowth: Array<{
    day: string;
    newRegistrations: number;
    cumulativeRegistrations: number;
  }> = [];
  let running = 0;
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(startOfDay.getTime() - i * 86400 * 1000);
    const dayStr = d.toISOString().slice(0, 10);
    const dayCount = activeRegs.filter(r => r.registeredAt.slice(0, 10) === dayStr).length;
    running += dayCount;
    dailyGrowth.push({
      day: dayStr,
      newRegistrations: dayCount,
      cumulativeRegistrations: running,
    });
  }

  const filteredLatest = ledger.registrations
    .filter(r => r.campaignKey === PREMIUM_CAMPAIGN_KEY)
    .filter(r => (!statusFilter ? true : r.status === (statusFilter as PremiumPreRegistrationStatus)))
    .filter(r => (!countryFilter ? true : r.countryCode === countryFilter))
    .slice(0, 100);

  return {
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    metrics: {
      totalActive: activeRegs.length,
      registeredToday,
      registeredThisWeek,
      cancelledCount: cancelledRegs.length,
      convertedCount: convertedRegs.length,
    },
    byCountry: Array.from(countryCounts.values()).sort((a, b) => b.count - a.count),
    byCurrency: Array.from(currencyCounts.entries())
      .map(([currencyCode, count]) => ({ currencyCode, count }))
      .sort((a, b) => b.count - a.count),
    dailyGrowth,
    latestRegistrations: filteredLatest,
    pricingConfigs: ledger.pricingConfigs,
    milestones: buildMilestones(ledger, activeRegs.length),
  };
}
