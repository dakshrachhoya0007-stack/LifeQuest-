import { getSupabase } from '../lib/supabase';
import {
  DEFAULT_CAMPAIGN_MILESTONES,
  DEFAULT_REGIONAL_PRICING_CONFIGS,
  PREMIUM_CAMPAIGN_KEY,
  detectCountryFromClientSignals,
  normalizeCountryCode,
  resolveRegionalPricing,
} from '../data/premiumPricingData';
import type {
  PremiumCampaignMilestone,
  PremiumCountryDetectionMethod,
  PremiumPlanInterval,
  PremiumPreRegistrationRecord,
  PremiumPublicCampaignSummary,
} from '../types/game';
import {
  fetchWithTimeout,
  getLifequestAuthHeaders,
  getUserTimezone,
} from './unifiedBackendService';

function getNavigatorLanguages(): string[] {
  if (typeof navigator === 'undefined') return [];
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return [...navigator.languages];
  }
  return navigator.language ? [navigator.language] : [];
}

function buildOfflineFallbackSummary(countryOverride?: string | null): PremiumPublicCampaignSummary {
  const detected = detectCountryFromClientSignals({
    timezone: getUserTimezone(),
    languages: getNavigatorLanguages(),
  });
  const targetCountry = countryOverride
    ? normalizeCountryCode(countryOverride)
    : detected.countryCode;
  const selectedPricing = resolveRegionalPricing(targetCountry, DEFAULT_REGIONAL_PRICING_CONFIGS);
  const milestones: PremiumCampaignMilestone[] = DEFAULT_CAMPAIGN_MILESTONES.map(m => ({
    ...m,
    achieved: false,
  }));

  return {
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    totalRegistered: 0,
    selectedPricing,
    supportedPricing: DEFAULT_REGIONAL_PRICING_CONFIGS.filter(c => c.isActive && c.isAvailable),
    milestones,
    detectedCountryCode: selectedPricing.countryCode,
    detectionMethod: countryOverride ? 'manual' : detected.method,
    paymentProvider: 'razorpay',
    paymentsLaunched: false,
    checkedAt: new Date().toISOString(),
  };
}

export async function fetchPremiumCampaignSummaryServer(
  countryOverride?: string | null
): Promise<{
  ok: boolean;
  data: PremiumPublicCampaignSummary;
  error?: string;
}> {
  const tz = getUserTimezone();
  const langs = getNavigatorLanguages();
  const qs = new URLSearchParams();
  if (tz) qs.set('tz', tz);
  if (langs[0]) qs.set('lang', langs[0]);
  if (countryOverride) qs.set('country', normalizeCountryCode(countryOverride));

  try {
    const resp = await fetchWithTimeout(`/api/premium/campaign?${qs.toString()}`, {
      method: 'GET',
    }, 8000);
    const parsed = await resp.json().catch(() => null);
    if (resp.ok && parsed?.success) {
      return {
        ok: true,
        data: {
          campaignKey: String(parsed.campaignKey || PREMIUM_CAMPAIGN_KEY),
          totalRegistered: Math.max(0, Number(parsed.totalRegistered || 0)),
          selectedPricing: parsed.selectedPricing,
          supportedPricing: Array.isArray(parsed.supportedPricing)
            ? parsed.supportedPricing
            : DEFAULT_REGIONAL_PRICING_CONFIGS,
          milestones: Array.isArray(parsed.milestones) ? parsed.milestones : [],
          detectedCountryCode: String(parsed.detectedCountryCode || parsed.selectedPricing?.countryCode || 'GLOBAL'),
          detectionMethod: parsed.detectionMethod || (countryOverride ? 'manual' : 'locale_timezone'),
          paymentProvider: 'razorpay',
          paymentsLaunched: Boolean(parsed.paymentsLaunched),
          checkedAt: String(parsed.checkedAt || new Date().toISOString()),
        },
      };
    }
  } catch {
    // Fall through to direct Supabase RPC
  }

  const clientSignals = detectCountryFromClientSignals({ timezone: tz, languages: langs });
  const effectiveCountry = countryOverride
    ? normalizeCountryCode(countryOverride)
    : clientSignals.countryCode;

  const supabase = getSupabase();
  if (supabase) {
    try {
      const sb = supabase as any;
      const rpc = await sb.rpc('rpc_get_premium_prereg_public_summary', {
        p_country_code: effectiveCountry,
        p_campaign_key: PREMIUM_CAMPAIGN_KEY,
      });
      if (!rpc.error && rpc.data) {
        const d = rpc.data;
        const supported = Array.isArray(d.supportedPricing)
          ? d.supportedPricing
          : DEFAULT_REGIONAL_PRICING_CONFIGS;
        const selected = d.selectedPricing || resolveRegionalPricing(effectiveCountry, supported);
        return {
          ok: true,
          data: {
            campaignKey: String(d.campaignKey || PREMIUM_CAMPAIGN_KEY),
            totalRegistered: Math.max(0, Number(d.totalRegistered || 0)),
            selectedPricing: selected,
            supportedPricing: supported,
            milestones: Array.isArray(d.milestones) ? d.milestones : [],
            detectedCountryCode: selected.countryCode || effectiveCountry,
            detectionMethod: countryOverride ? 'manual' : clientSignals.method,
            paymentProvider: 'razorpay',
            paymentsLaunched: false,
            checkedAt: String(d.checkedAt || new Date().toISOString()),
          },
        };
      }
    } catch {
      // Fallback below
    }
  }

  return {
    ok: false,
    data: buildOfflineFallbackSummary(countryOverride),
    error: 'Live counter temporarily offline.',
  };
}

export async function fetchPremiumLiveCountServer(): Promise<{
  ok: boolean;
  totalRegistered?: number;
  milestones?: PremiumCampaignMilestone[];
}> {
  try {
    const resp = await fetchWithTimeout('/api/premium/count', { method: 'GET' }, 6000);
    const parsed = await resp.json().catch(() => null);
    if (resp.ok && parsed?.success) {
      return {
        ok: true,
        totalRegistered: Math.max(0, Number(parsed.totalRegistered || 0)),
        milestones: Array.isArray(parsed.milestones) ? parsed.milestones : undefined,
      };
    }
  } catch {
    // Fall through to Supabase RPC
  }

  const supabase = getSupabase();
  if (supabase) {
    try {
      const sb = supabase as any;
      const rpc = await sb.rpc('rpc_get_premium_prereg_public_summary', {
        p_country_code: 'GLOBAL',
        p_campaign_key: PREMIUM_CAMPAIGN_KEY,
      });
      if (!rpc.error && rpc.data) {
        return {
          ok: true,
          totalRegistered: Math.max(0, Number(rpc.data.totalRegistered || 0)),
          milestones: Array.isArray(rpc.data.milestones) ? rpc.data.milestones : undefined,
        };
      }
    } catch {
      // ignore
    }
  }

  return { ok: false };
}

export async function fetchMyPremiumPreRegistrationServer(userId?: string): Promise<{
  ok: boolean;
  registered: boolean;
  registration: PremiumPreRegistrationRecord | null;
  error?: string;
}> {
  const headers = await getLifequestAuthHeaders(userId, false);
  if (headers.Authorization || userId) {
    try {
      const resp = await fetchWithTimeout('/api/premium/me', {
        method: 'GET',
        headers,
      }, 8000);
      const parsed = await resp.json().catch(() => null);
      if (resp.ok && parsed?.success) {
        return {
          ok: true,
          registered: Boolean(parsed.registered),
          registration: parsed.registration || null,
        };
      }
    } catch {
      // Fall back to direct RPC
    }
  }

  const supabase = getSupabase();
  if (supabase) {
    try {
      const sb = supabase as any;
      const rpc = await sb.rpc('rpc_get_my_premium_preregistration', {
        p_campaign_key: PREMIUM_CAMPAIGN_KEY,
      });
      if (!rpc.error && rpc.data) {
        return {
          ok: true,
          registered: Boolean(rpc.data.registered),
          registration: rpc.data.registration || null,
        };
      }
      if (rpc.error) {
        return { ok: false, registered: false, registration: null, error: rpc.error.message };
      }
    } catch (err: any) {
      return { ok: false, registered: false, registration: null, error: err?.message };
    }
  }

  return { ok: false, registered: false, registration: null };
}

export async function submitPremiumPreRegistrationServer(params: {
  userId?: string;
  username?: string;
  countryCode: string;
  detectionMethod: PremiumCountryDetectionMethod;
  termsAccepted: boolean;
}): Promise<{
  ok: boolean;
  duplicate?: boolean;
  totalRegistered?: number;
  milestones?: PremiumCampaignMilestone[];
  registration?: PremiumPreRegistrationRecord | null;
  error?: string;
}> {
  if (!params.termsAccepted) {
    return {
      ok: false,
      error: 'Please review and confirm the free pre-registration terms.',
    };
  }

  const headers = await getLifequestAuthHeaders(params.userId, true);
  try {
    const resp = await fetchWithTimeout('/api/premium/pre-register', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        countryCode: normalizeCountryCode(params.countryCode),
        detectionMethod: params.detectionMethod,
        termsAccepted: true,
        username: params.username || undefined,
      }),
    }, 10000);
    const parsed = await resp.json().catch(() => null);
    if (resp.ok && parsed?.success) {
      return {
        ok: true,
        totalRegistered: typeof parsed.totalRegistered === 'number' ? parsed.totalRegistered : undefined,
        milestones: Array.isArray(parsed.milestones) ? parsed.milestones : undefined,
        registration: parsed.registration || null,
      };
    }
    if (resp.status === 409 || parsed?.duplicate) {
      return {
        ok: false,
        duplicate: true,
        registration: parsed?.registration || null,
        totalRegistered:
          typeof parsed?.totalRegistered === 'number' ? parsed.totalRegistered : undefined,
        error: parsed?.error || 'You are already pre-registered for LIFEQUEST Premium.',
      };
    }
    if (resp.status === 401 || resp.status === 400 || resp.status === 403) {
      return {
        ok: false,
        error: parsed?.error || 'Could not complete pre-registration.',
      };
    }
  } catch {
    // Fall back to direct Supabase RPC
  }

  const supabase = getSupabase();
  if (supabase) {
    const sb = supabase as any;
    const rpc = await sb.rpc('rpc_pre_register_premium', {
      p_country_code: normalizeCountryCode(params.countryCode),
      p_detection_method: params.detectionMethod,
      p_terms_accepted: true,
      p_campaign_key: PREMIUM_CAMPAIGN_KEY,
    });
    if (!rpc.error && rpc.data) {
      if (rpc.data.success === false) {
        return {
          ok: false,
          duplicate: Boolean(rpc.data.duplicate),
          registration: rpc.data.registration || null,
          totalRegistered:
            typeof rpc.data.totalRegistered === 'number' ? rpc.data.totalRegistered : undefined,
          error: rpc.data.error || 'Could not complete pre-registration.',
        };
      }
      return {
        ok: true,
        totalRegistered:
          typeof rpc.data.totalRegistered === 'number' ? rpc.data.totalRegistered : undefined,
        registration: rpc.data.registration || null,
      };
    }
    return {
      ok: false,
      error: rpc.error?.message || 'Unable to save pre-registration to database.',
    };
  }

  return {
    ok: false,
    error: 'Unable to reach server to complete Premium pre-registration.',
  };
}

export async function cancelPremiumPreRegistrationServer(userId?: string): Promise<{
  ok: boolean;
  totalRegistered?: number;
  milestones?: PremiumCampaignMilestone[];
  registration?: PremiumPreRegistrationRecord | null;
  error?: string;
}> {
  const headers = await getLifequestAuthHeaders(userId, true);
  try {
    const resp = await fetchWithTimeout('/api/premium/cancel', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    }, 8000);
    const parsed = await resp.json().catch(() => null);
    if (resp.ok && parsed?.success) {
      return {
        ok: true,
        totalRegistered: typeof parsed.totalRegistered === 'number' ? parsed.totalRegistered : undefined,
        milestones: Array.isArray(parsed.milestones) ? parsed.milestones : undefined,
        registration: parsed.registration || null,
      };
    }
    if (resp.status === 400 || resp.status === 401) {
      return { ok: false, error: parsed?.error || 'Could not cancel pre-registration.' };
    }
  } catch {
    // Fall back to direct RPC
  }

  const supabase = getSupabase();
  if (supabase) {
    const sb = supabase as any;
    const rpc = await sb.rpc('rpc_cancel_premium_pre_registration', {
      p_campaign_key: PREMIUM_CAMPAIGN_KEY,
    });
    if (!rpc.error && rpc.data?.success !== false) {
      return {
        ok: true,
        totalRegistered:
          typeof rpc.data?.totalRegistered === 'number' ? rpc.data.totalRegistered : undefined,
        registration: rpc.data?.registration || null,
      };
    }
    return {
      ok: false,
      error: rpc.data?.error || rpc.error?.message || 'Could not cancel pre-registration.',
    };
  }

  return { ok: false, error: 'Server unavailable.' };
}

export async function initFutureRazorpayCheckoutServer(params: {
  userId?: string;
  planInterval: PremiumPlanInterval;
  countryCode: string;
}): Promise<{
  ok: boolean;
  launched: boolean;
  orderId?: string;
  amountMinor?: number;
  currencyCode?: string;
  error?: string;
}> {
  const headers = await getLifequestAuthHeaders(params.userId, true);
  try {
    const resp = await fetchWithTimeout('/api/premium/subscription/checkout/init', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        planInterval: params.planInterval,
        countryCode: normalizeCountryCode(params.countryCode),
      }),
    }, 8000);
    const parsed = await resp.json().catch(() => null);
    if (resp.ok && parsed?.success) {
      return {
        ok: true,
        launched: true,
        orderId: parsed.orderId,
        amountMinor: parsed.amountMinor,
        currencyCode: parsed.currencyCode,
      };
    }
    return {
      ok: false,
      launched: Boolean(parsed?.launched),
      error: parsed?.error || 'Premium payments have not launched yet.',
    };
  } catch {
    return {
      ok: false,
      launched: false,
      error: 'Premium payments have not launched yet.',
    };
  }
}

export function subscribePremiumOwnRegistrationRealtime(
  userId: string,
  onChange: () => void
): () => void {
  const supabase = getSupabase();
  if (!supabase || !userId) return () => {};
  const channel = supabase
    .channel(`lifequest-premium-prereg-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'premium_pre_registrations',
        filter: `user_id=eq.${userId}`,
      },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
