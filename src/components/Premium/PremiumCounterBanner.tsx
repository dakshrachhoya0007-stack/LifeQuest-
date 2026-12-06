import React from 'react';
import {
  CheckCircle2,
  Crown,
  Globe2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { AnimatedCounter, AnimatedProgressBar } from '../Motion/RpgMotionPrimitives';
import {
  DEFAULT_REGIONAL_PRICING_CONFIGS,
  formatCurrencyFromMinor,
} from '../../data/premiumPricingData';
import type {
  PremiumPreRegistrationRecord,
  PremiumPublicCampaignSummary,
} from '../../types/game';

interface PremiumCounterBannerProps {
  campaign: PremiumPublicCampaignSummary | null;
  myRegistration?: PremiumPreRegistrationRecord | null;
  loading?: boolean;
  compact?: boolean;
  onSelectCountry: (countryCode: string) => void;
  onPreRegisterClick: () => void;
  onViewDetailsClick?: () => void;
  onRefreshClick?: () => void;
}

export const PremiumCounterBanner: React.FC<PremiumCounterBannerProps> = ({
  campaign,
  myRegistration,
  loading = false,
  compact = false,
  onSelectCountry,
  onPreRegisterClick,
  onViewDetailsClick,
  onRefreshClick,
}) => {
  const totalRegistered = Math.max(0, Number(campaign?.totalRegistered ?? 0));
  const supportedPricing =
    campaign?.supportedPricing && campaign.supportedPricing.length > 0
      ? campaign.supportedPricing
      : DEFAULT_REGIONAL_PRICING_CONFIGS.filter(c => c.isActive && c.isAvailable);

  const selectedPricing =
    campaign?.selectedPricing ||
    supportedPricing.find(c => c.countryCode === 'IN') ||
    supportedPricing[0];

  const monthlyFormatted = formatCurrencyFromMinor({
    amountMinor: selectedPricing.monthlyAmountMinor,
    currencyCode: selectedPricing.currencyCode,
    currencySymbol: selectedPricing.currencySymbol,
    minorUnitMultiplier: selectedPricing.minorUnitMultiplier,
  });

  const milestones = campaign?.milestones || [];
  const nextMilestone = milestones.find(m => !m.achieved) || milestones[milestones.length - 1] || null;
  const maxTarget = nextMilestone?.targetCount || 250;
  const milestonePct = Math.min(100, Math.round((totalRegistered / Math.max(1, maxTarget)) * 100));

  const isAlreadyRegistered =
    Boolean(myRegistration) &&
    (myRegistration?.status === 'registered' || myRegistration?.status === 'converted_to_paid');

  const detectionLabel =
    campaign?.detectionMethod === 'geo_header'
      ? 'Auto-detected region'
      : campaign?.detectionMethod === 'locale_timezone'
      ? 'Locale & timezone region'
      : 'Selected region';

  return (
    <div
      className={`relative rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-br from-[#120D29] via-[#09152E] to-[#061225] overflow-hidden shadow-[0_20px_50px_-16px_rgba(124,58,237,0.42)] ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
      {/* Subtle royal purple & gold radial depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#7C3AED]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-[#F59E0B]/12 blur-3xl"
      />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Live Global Counter & Milestone Progress */}
        <div className="space-y-4 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-['Cinzel'] font-bold uppercase tracking-[0.18em]">
            <span className="text-[#FBBF24] flex items-center gap-1.5 whitespace-nowrap">
              <Crown className="w-3.5 h-3.5 text-[#F59E0B]" />
              LIFEQUEST Premium Campaign
            </span>
            <span className="text-[#647A9E]">·</span>
            <span className="text-[#C084FC] whitespace-nowrap">Free Pre-Registration</span>
            <span className="text-[#647A9E]">·</span>
            <span className="text-[#94A8C7] whitespace-nowrap">{detectionLabel}</span>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-3">
              <div className="flex items-center gap-2.5">
                <Users className="w-6 h-6 text-[#FBBF24] shrink-0" />
                <span className="text-3xl sm:text-4xl font-['Cinzel'] font-black text-[#F2F7FF] tabular-nums tracking-tight">
                  <AnimatedCounter value={totalRegistered} />
                </span>
              </div>
              <span className="text-xs sm:text-sm font-['Cinzel'] font-bold uppercase tracking-[0.14em] text-[#FBBF24]">
                {totalRegistered === 1
                  ? 'PLAYER HAS PRE-REGISTERED FOR PREMIUM'
                  : 'PLAYERS HAVE PRE-REGISTERED FOR PREMIUM'}
              </span>
              {onRefreshClick && (
                <button
                  type="button"
                  onClick={onRefreshClick}
                  disabled={loading}
                  aria-label="Refresh live pre-registration count"
                  className="p-1.5 rounded-lg bg-[#0A1930]/80 border border-[#1E3A63] text-[#94A8C7] hover:text-[#FBBF24] hover:border-[#F59E0B]/50 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#94A8C7] leading-relaxed">
              Live verified global count from player registrations. Reserving your spot is completely free—no Gold or payment is charged today.
            </p>
          </div>

          {/* Honest Milestone Progress Bar */}
          {nextMilestone && (
            <div className="space-y-1.5 pt-1 max-w-xl">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#E2E8F0] truncate">
                  Next Milestone: <strong className="text-[#FBBF24]">{nextMilestone.title}</strong>
                </span>
                <span className="font-mono text-[#94A8C7] tabular-nums whitespace-nowrap shrink-0">
                  {totalRegistered.toLocaleString()} / {nextMilestone.targetCount.toLocaleString()}
                </span>
              </div>
              <AnimatedProgressBar
                percentage={milestonePct}
                className="w-full h-2.5 rounded-full bg-[#061225] border border-[#2D225A] overflow-hidden"
                barClassName="bg-gradient-to-r from-[#7C3AED] via-[#A855F7] to-[#F59E0B]"
                glowTip={milestonePct > 2 && milestonePct < 100}
              />
              <p className="text-[11px] text-[#94A8C7]">{nextMilestone.rewardSummary}</p>
            </div>
          )}
        </div>

        {/* Right: Regional Pricing Selector & Pre-Register Action */}
        <div className="lg:w-[340px] shrink-0 rounded-xl bg-[#070B1E]/90 border border-[#A855F7]/35 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={compact ? 'premium-country-compact' : 'premium-country-banner'}
              className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-wider text-[#94A8C7] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Globe2 className="w-3.5 h-3.5 text-[#C084FC]" />
              Region &amp; Currency
            </label>
            <select
              id={compact ? 'premium-country-compact' : 'premium-country-banner'}
              value={selectedPricing.countryCode}
              onChange={e => onSelectCountry(e.target.value)}
              className="bg-[#0A1930] border border-[#1E3A63] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#F2F7FF] focus:outline-none focus:border-[#F59E0B] cursor-pointer max-w-[180px]"
            >
              {supportedPricing.map(cfg => (
                <option key={cfg.countryCode} value={cfg.countryCode}>
                  {cfg.countryName} ({cfg.currencyCode})
                </option>
              ))}
            </select>
          </div>

          <div className="border-y border-[#1E3A63]/80 py-3 flex items-baseline justify-between gap-2">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#94A8C7] block">
                {selectedPricing.countryName} Launch Rate
              </span>
              <span className="text-2xl sm:text-3xl font-['Cinzel'] font-black text-[#FBBF24] tabular-nums">
                {monthlyFormatted}
                <span className="text-xs font-sans font-semibold text-[#94A8C7]">/month</span>
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#C084FC] text-right">
              {selectedPricing.priceGuaranteeMode === 'launch_locked'
                ? 'Launch-locked tier'
                : 'Indicative tier'}
            </span>
          </div>

          {isAlreadyRegistered ? (
            <div className="space-y-2.5">
              <div className="rounded-xl bg-[#10B981]/12 border border-[#10B981]/45 px-3.5 py-2.5 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F2F7FF]">Pre-Registered</p>
                  <p className="text-[11px] text-[#94A8C7] truncate">
                    {myRegistration?.countryName} ·{' '}
                    {formatCurrencyFromMinor({
                      amountMinor: myRegistration?.displayedAmountMinor || 0,
                      currencyCode: myRegistration?.displayCurrency || 'USD',
                      minorUnitMultiplier: myRegistration?.minorUnitMultiplier || 100,
                    })}
                    /mo
                  </p>
                </div>
              </div>
              {onViewDetailsClick && (
                <button
                  type="button"
                  onClick={onViewDetailsClick}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0A1930] hover:bg-[#102440] border border-[#A855F7]/45 text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#F2F7FF] transition-colors whitespace-nowrap cursor-pointer"
                >
                  View Pre-Registration Status
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={onPreRegisterClick}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#D97706] hover:brightness-110 text-[#061225] font-['Cinzel'] font-black text-xs tracking-wider uppercase shadow-[0_10px_28px_-6px_rgba(245,158,11,0.55)] flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                PRE-REGISTER FOR PREMIUM
              </button>
              <p className="text-[11px] text-[#94A8C7] flex items-center justify-center gap-1.5 text-center">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                Free reservation · No card or Gold deducted
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
