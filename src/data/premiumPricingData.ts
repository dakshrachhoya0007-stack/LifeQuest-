import type {
  PremiumCampaignMilestone,
  PremiumCountryDetectionMethod,
  PremiumRegionalPricingConfig,
} from '../types/game';

export const PREMIUM_CAMPAIGN_KEY = 'lifequest_premium_launch_v1';

export const DEFAULT_REGIONAL_PRICING_CONFIGS: PremiumRegionalPricingConfig[] = [
  {
    id: 'cfg-in',
    countryCode: 'IN',
    countryName: 'India',
    regionGroup: 'India',
    currencyCode: 'INR',
    currencySymbol: '₹',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 15000, // ₹150/month
    yearlyAmountMinor: 150000,
    lifetimeAmountMinor: 399900,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-us',
    countryCode: 'US',
    countryName: 'United States',
    regionGroup: 'North America',
    currencyCode: 'USD',
    currencySymbol: '$',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 499, // $4.99/month
    yearlyAmountMinor: 4999,
    lifetimeAmountMinor: 12999,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-gb',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    regionGroup: 'United Kingdom',
    currencyCode: 'GBP',
    currencySymbol: '£',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 399, // £3.99/month
    yearlyAmountMinor: 3999,
    lifetimeAmountMinor: 9999,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-de',
    countryCode: 'DE',
    countryName: 'Germany',
    regionGroup: 'Europe',
    currencyCode: 'EUR',
    currencySymbol: '€',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 449, // €4.49/month
    yearlyAmountMinor: 4499,
    lifetimeAmountMinor: 11499,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-fr',
    countryCode: 'FR',
    countryName: 'France',
    regionGroup: 'Europe',
    currencyCode: 'EUR',
    currencySymbol: '€',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 449,
    yearlyAmountMinor: 4499,
    lifetimeAmountMinor: 11499,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-es',
    countryCode: 'ES',
    countryName: 'Spain',
    regionGroup: 'Europe',
    currencyCode: 'EUR',
    currencySymbol: '€',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 449,
    yearlyAmountMinor: 4499,
    lifetimeAmountMinor: 11499,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-it',
    countryCode: 'IT',
    countryName: 'Italy',
    regionGroup: 'Europe',
    currencyCode: 'EUR',
    currencySymbol: '€',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 449,
    yearlyAmountMinor: 4499,
    lifetimeAmountMinor: 11499,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-nl',
    countryCode: 'NL',
    countryName: 'Netherlands',
    regionGroup: 'Europe',
    currencyCode: 'EUR',
    currencySymbol: '€',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 449,
    yearlyAmountMinor: 4499,
    lifetimeAmountMinor: 11499,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-eu',
    countryCode: 'EU',
    countryName: 'European Union',
    regionGroup: 'Europe',
    currencyCode: 'EUR',
    currencySymbol: '€',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 449,
    yearlyAmountMinor: 4499,
    lifetimeAmountMinor: 11499,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-ca',
    countryCode: 'CA',
    countryName: 'Canada',
    regionGroup: 'North America',
    currencyCode: 'CAD',
    currencySymbol: 'C$',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 699,
    yearlyAmountMinor: 6999,
    lifetimeAmountMinor: 16999,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-au',
    countryCode: 'AU',
    countryName: 'Australia',
    regionGroup: 'Asia-Pacific',
    currencyCode: 'AUD',
    currencySymbol: 'A$',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 749,
    yearlyAmountMinor: 7499,
    lifetimeAmountMinor: 17999,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-sg',
    countryCode: 'SG',
    countryName: 'Singapore',
    regionGroup: 'Asia-Pacific',
    currencyCode: 'SGD',
    currencySymbol: 'S$',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 649,
    yearlyAmountMinor: 6499,
    lifetimeAmountMinor: 15999,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-ae',
    countryCode: 'AE',
    countryName: 'United Arab Emirates',
    regionGroup: 'Middle East',
    currencyCode: 'AED',
    currencySymbol: 'AED ',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 1799,
    yearlyAmountMinor: 17999,
    lifetimeAmountMinor: 44900,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-jp',
    countryCode: 'JP',
    countryName: 'Japan',
    regionGroup: 'Asia-Pacific',
    currencyCode: 'JPY',
    currencySymbol: '¥',
    minorUnitMultiplier: 1,
    monthlyAmountMinor: 680,
    yearlyAmountMinor: 6800,
    lifetimeAmountMinor: 16800,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-br',
    countryCode: 'BR',
    countryName: 'Brazil',
    regionGroup: 'Latin America',
    currencyCode: 'BRL',
    currencySymbol: 'R$',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 1990,
    yearlyAmountMinor: 19900,
    lifetimeAmountMinor: 49900,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
  {
    id: 'cfg-global',
    countryCode: 'GLOBAL',
    countryName: 'International (Other)',
    regionGroup: 'Global',
    currencyCode: 'USD',
    currencySymbol: '$',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 499,
    yearlyAmountMinor: 4999,
    lifetimeAmountMinor: 12999,
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'indicative',
    configVersion: 1,
  },
];

export const DEFAULT_CAMPAIGN_MILESTONES: Array<
  Omit<PremiumCampaignMilestone, 'achieved'> & { isActive: boolean }
> = [
  {
    id: 'ms-250',
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    targetCount: 250,
    title: 'Vanguard Cohort',
    rewardSummary: 'Priority launch invitation wave for early pre-registrants.',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'ms-1000',
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    targetCount: 1000,
    title: 'Citadel Founders Frame',
    rewardSummary: 'Founders animated profile frame planned for Premium launch release.',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'ms-2500',
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    targetCount: 2500,
    title: 'Realm Celebration Event',
    rewardSummary: 'Planned 2x Community XP Weekend scheduled when Premium launches.',
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 'ms-5000',
    campaignKey: PREMIUM_CAMPAIGN_KEY,
    targetCount: 5000,
    title: 'Global Launch Readiness',
    rewardSummary: 'Expanded regional pricing rollouts and priority infrastructure scale.',
    isActive: true,
    sortOrder: 4,
  },
];

const EURO_COUNTRY_CODES = new Set([
  'AT', 'BE', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES', 'HR', 'EU',
]);

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Europe/London': 'GB',
  'Europe/Belfast': 'GB',
  'Europe/Berlin': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Montreal': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Australia/Adelaide': 'AU',
  'Asia/Singapore': 'SG',
  'Asia/Dubai': 'AE',
  'Asia/Tokyo': 'JP',
  'America/Sao_Paulo': 'BR',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
};

export function normalizeCountryCode(raw?: string | null): string {
  const clean = String(raw || '').trim().toUpperCase();
  if (!clean || clean === 'XX' || clean === 'T1' || clean === 'ZZ') return 'GLOBAL';
  if (EURO_COUNTRY_CODES.has(clean)) {
    if (clean === 'DE' || clean === 'FR' || clean === 'ES' || clean === 'IT' || clean === 'NL' || clean === 'EU') {
      return clean;
    }
    return 'EU';
  }
  return clean;
}

export function resolveRegionalPricing(
  countryCode: string | null | undefined,
  configs: PremiumRegionalPricingConfig[] = DEFAULT_REGIONAL_PRICING_CONFIGS
): PremiumRegionalPricingConfig {
  const activeConfigs = configs.filter(c => c.isActive && c.isAvailable);
  const pool = activeConfigs.length > 0 ? activeConfigs : DEFAULT_REGIONAL_PRICING_CONFIGS;
  const normalized = normalizeCountryCode(countryCode);

  const exact = pool.find(c => c.countryCode.toUpperCase() === normalized);
  if (exact) return exact;

  if (EURO_COUNTRY_CODES.has(normalized)) {
    const euFallback = pool.find(c => c.countryCode === 'EU' || c.currencyCode === 'EUR');
    if (euFallback) return euFallback;
  }

  return (
    pool.find(c => c.countryCode === 'GLOBAL') ||
    pool.find(c => c.countryCode === 'US') ||
    pool[0]
  );
}

export function extractCountryFromLocaleTag(tag?: string | null): string | null {
  const clean = String(tag || '').trim();
  if (!clean) return null;
  const match = clean.match(/[-_]([A-Za-z]{2})\b/);
  if (!match) return null;
  return normalizeCountryCode(match[1]);
}

/**
 * Multi-signal country detection without relying on browser currency alone.
 * Uses IANA timezone first, then BCP-47 locale region tags.
 */
export function detectCountryFromClientSignals(params?: {
  timezone?: string | null;
  languages?: readonly string[] | null;
}): { countryCode: string; method: PremiumCountryDetectionMethod } {
  const tz =
    params?.timezone ??
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '');

  if (tz && TIMEZONE_TO_COUNTRY[tz]) {
    return {
      countryCode: TIMEZONE_TO_COUNTRY[tz],
      method: 'locale_timezone',
    };
  }
  if (tz && tz.startsWith('America/') && /US|Indiana|Kentucky|North_Dakota/i.test(tz)) {
    return { countryCode: 'US', method: 'locale_timezone' };
  }
  if (tz && tz.startsWith('Europe/')) {
    return { countryCode: 'EU', method: 'locale_timezone' };
  }

  const langs =
    params?.languages ??
    (typeof navigator !== 'undefined'
      ? navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language]
      : []);

  for (const lang of langs) {
    const extracted = extractCountryFromLocaleTag(lang);
    if (extracted && extracted !== 'GLOBAL') {
      return { countryCode: extracted, method: 'locale_timezone' };
    }
  }

  return { countryCode: 'GLOBAL', method: 'manual' };
}

export function formatCurrencyFromMinor(params: {
  amountMinor: number;
  currencyCode: string;
  currencySymbol?: string;
  minorUnitMultiplier?: number;
}): string {
  const multiplier = Math.max(1, Number(params.minorUnitMultiplier || 100));
  const amount = Number(params.amountMinor || 0) / multiplier;
  const code = String(params.currencyCode || 'USD').toUpperCase();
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
    id: 'ben-bp-cosmetics',
    title: 'Battle Pass Cosmetic Wardrobe & Vanity Marketplace',
    description:
      'Equip unlocked seasonal banners, frames, hairstyles, outfits, and auras across your champion dossier and leaderboards.',
    availability: 'available_now',
    connectedSystem: 'Cosmetic Inventory & Seasonal Pass',
  },
  {
    id: 'ben-vision-ai',
    title: 'Aether Vision & AI Fitness Intelligence',
    description:
      'Live camera rep verification, structured training plan tracking, and AI Mentor workout guidance already operate in the core platform.',
    availability: 'available_now',
    connectedSystem: 'Aether Vision & Fitness Intelligence',
  },
  {
    id: 'ben-rivals-constellation',
    title: '1v1 Live Rivalry & Constellation Skill Progression',
    description:
      'Head-to-head real-player workout battles, Living Constellation mastery stars, and Gold-backed Skill Point exchanges are live today.',
    availability: 'available_now',
    connectedSystem: 'Rivals Arena & Living Constellation',
  },
  {
    id: 'ben-prem-pass-bundle',
    title: 'Included Seasonal Premium Cosmetic Track',
    description:
      'Active Premium members are planned to receive instant Seasonal Premium Track cosmetic access each season without separate seasonal fees.',
    availability: 'upcoming_premium',
    connectedSystem: 'Future Razorpay Subscription Activation',
  },
  {
    id: 'ben-prem-ai-depth',
    title: 'Priority AI Mentor Deep Cycle Coaching',
    description:
      'Expanded multi-week periodization breakdowns, higher AI Mentor request priority, and extended training history export tools at Premium launch.',
    availability: 'upcoming_premium',
    connectedSystem: 'AI Fitness Mentor Expansion',
  },
  {
    id: 'ben-prem-founders-cosmetic',
    title: 'Launch-Day Founders Emblem & Early Access Window',
    description:
      'Pre-registered accounts receive launch notification alerts first and eligibility for campaign milestone cosmetic rewards once released.',
    availability: 'upcoming_premium',
    connectedSystem: 'Pre-Registration Campaign Milestones',
  },
];
