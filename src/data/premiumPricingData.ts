import type {
  PremiumCampaignMilestone,
  PremiumCountryDetectionMethod,
  PremiumRegionalPricingConfig,
} from '../types/game';

export const PREMIUM_CAMPAIGN_KEY = 'lifequest_premium_launch_v1';

export const STANDARD_PREMIUM_PRICE_INR = 299;
export const STANDARD_PREMIUM_PRICE_MINOR = 29900;

export interface FoundingMemberPlanSpec {
  id: 'founding_member';
  name: string;
  priceInr: number;
  priceMinor: number;
  currencyCode: 'INR';
  currencySymbol: '₹';
  minorUnitMultiplier: number;
  cadenceLabel: string;
  tagline: string;
  benefits: readonly [string, string, string, string, string];
}

export const FOUNDING_MEMBER_PLAN: FoundingMemberPlanSpec = {
  id: 'founding_member',
  name: 'LIFEQUEST — Founding Member',
  priceInr: 99,
  priceMinor: 9900,
  currencyCode: 'INR',
  currencySymbol: '₹',
  minorUnitMultiplier: 100,
  cadenceLabel: 'Pre-registration',
  tagline: 'Reserve your spot before official launch with one simple Founding Member pass.',
  benefits: [
    'Exclusive founding-member status',
    'Early access benefits',
    'Special founding-member profile badge',
    'Priority access to selected future features',
    'Exclusive community recognition',
  ],
};

export const FOUNDING_MEMBER_PRICING_CONFIG: PremiumRegionalPricingConfig = {
  id: 'cfg-in-founding',
  countryCode: 'IN',
  countryName: 'LIFEQUEST — Founding Member',
  regionGroup: 'Founding Member',
  currencyCode: 'INR',
  currencySymbol: '₹',
  minorUnitMultiplier: 100,
  monthlyAmountMinor: 9900, // ₹99 Founding Member
  yearlyAmountMinor: null,
  lifetimeAmountMinor: null,
  isAvailable: true,
  isActive: true,
  priceGuaranteeMode: 'launch_locked',
  configVersion: 2,
};

// Strictly one active plan: LIFEQUEST — Founding Member (₹99 INR)
export const DEFAULT_REGIONAL_PRICING_CONFIGS: PremiumRegionalPricingConfig[] = [
  FOUNDING_MEMBER_PRICING_CONFIG,
];

export const DEFAULT_CAMPAIGN_MILESTONES: Array<
  Omit<PremiumCampaignMilestone, 'achieved'> & { isActive: boolean }
> = [
  {
    id: 'ms-250',
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    targetCount: 250,
    title: 'Founding Vanguard Cohort',
    rewardSummary: 'Priority launch invitation wave for early Founding Members.',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'ms-1000',
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    targetCount: 1000,
    title: 'Citadel Founders Emblem',
    rewardSummary: 'Special founding-member profile badge unlocked for early supporters.',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'ms-2500',
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    targetCount: 2500,
    title: 'Realm Celebration Event',
    rewardSummary: 'Planned 2x Community XP Weekend scheduled at Founding launch.',
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 'ms-5000',
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    targetCount: 5000,
    title: 'Global Launch Readiness',
    rewardSummary: 'Priority infrastructure scale and early access rollout for Founding Members.',
    isActive: true,
    sortOrder: 4,
  },
];

export function normalizeCountryCode(raw?: string | null): string {
  const clean = String(raw || '').trim().toUpperCase();
  if (!clean || clean === 'XX' || clean === 'T1' || clean === 'ZZ') return 'IN';
  return clean;
}

export function resolveRegionalPricing(
  _countryCode?: string | null,
  configs: PremiumRegionalPricingConfig[] = DEFAULT_REGIONAL_PRICING_CONFIGS
): PremiumRegionalPricingConfig {
  const activeFounding = configs.find(
    c =>
      c.isActive &&
      c.isAvailable &&
      c.countryCode.toUpperCase() === 'IN' &&
      c.currencyCode.toUpperCase() === 'INR'
  );
  if (activeFounding) {
    return {
      ...activeFounding,
      countryCode: 'IN',
      countryName: FOUNDING_MEMBER_PLAN.name,
      regionGroup: 'Founding Member',
      currencyCode: 'INR',
      currencySymbol: '₹',
      minorUnitMultiplier: 100,
      monthlyAmountMinor: FOUNDING_MEMBER_PLAN.priceMinor,
      yearlyAmountMinor: null,
      lifetimeAmountMinor: null,
      priceGuaranteeMode: 'launch_locked',
    };
  }
  return { ...FOUNDING_MEMBER_PRICING_CONFIG };
}

export function extractCountryFromLocaleTag(tag?: string | null): string | null {
  const clean = String(tag || '').trim();
  if (!clean) return null;
  const match = clean.match(/[-_]([A-Za-z]{2})\b/);
  if (!match) return null;
  return normalizeCountryCode(match[1]);
}

export function detectCountryFromClientSignals(params?: {
  timezone?: string | null;
  languages?: readonly string[] | null;
}): { countryCode: string; method: PremiumCountryDetectionMethod } {
  const tz =
    params?.timezone ??
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '');

  if (tz) {
    return {
      countryCode: 'IN',
      method: 'locale_timezone',
    };
  }

  return { countryCode: 'IN', method: 'manual' };
}

export function formatCurrencyFromMinor(params: {
  amountMinor: number;
  currencyCode: string;
  currencySymbol?: string;
  minorUnitMultiplier?: number;
}): string {
  const multiplier = Math.max(1, Number(params.minorUnitMultiplier || 100));
  const amount = Number(params.amountMinor || 0) / multiplier;
  const code = String(params.currencyCode || 'INR').toUpperCase();
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.001;

  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: multiplier === 1 || isWhole ? 0 : 2,
      maximumFractionDigits: multiplier === 1 || isWhole ? 0 : 2,
    }).format(amount);
  } catch {
    const sym = params.currencySymbol || `${code} `;
    return `${sym}${isWhole ? Math.round(amount).toLocaleString() : amount.toFixed(2)}`;
  }
}

export interface PremiumBenefitSpec {
  id: string;
  title: string;
  description: string;
  availability: 'available_now' | 'upcoming_premium';
  connectedSystem: string;
}

export const PREMIUM_BENEFITS_CATALOG: PremiumBenefitSpec[] = [
  {
    id: 'ben-founding-status',
    title: 'Exclusive founding-member status',
    description:
      'Lock in permanent Founding Member recognition as one of LIFEQUEST’s earliest champions.',
    availability: 'upcoming_premium',
    connectedSystem: 'Founding Member Pass · ₹99',
  },
  {
    id: 'ben-early-access',
    title: 'Early access benefits',
    description:
      'Receive early launch notifications and early access waves before general public rollouts.',
    availability: 'upcoming_premium',
    connectedSystem: 'Launch Wave Priority',
  },
  {
    id: 'ben-founding-badge',
    title: 'Special founding-member profile badge',
    description:
      'Display an exclusive Founding Member emblem on your character profile and realm listings.',
    availability: 'upcoming_premium',
    connectedSystem: 'Profile Identity & Cosmetics',
  },
  {
    id: 'ben-priority-features',
    title: 'Priority access to selected future features',
    description:
      'First entry into upcoming training intelligence expansions, seasonal events, and beta drops.',
    availability: 'upcoming_premium',
    connectedSystem: 'AI Coach & Platform Drops',
  },
  {
    id: 'ben-community-recognition',
    title: 'Exclusive community recognition',
    description:
      'Standing recognition across LIFEQUEST community milestones and founding supporter walls.',
    availability: 'upcoming_premium',
    connectedSystem: 'Community Milestones',
  },
];
