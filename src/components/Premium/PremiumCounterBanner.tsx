import React from 'react';
import {
  CheckCircle2,
  Crown,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { AnimatedCounter, AnimatedProgressBar } from '../Motion/RpgMotionPrimitives';
import {
  FOUNDING_MEMBER_PLAN,
  STANDARD_PREMIUM_PRICE_INR,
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
  onSelectCountry?: (countryCode: string) => void;
  onPreRegisterClick: () => void;
  onViewDetailsClick?: () => void;
  onRefreshClick?: () => void;
}

export const PremiumCounterBanner: React.FC<PremiumCounterBannerProps> = ({
  campaign,
  myRegistration,
  loading = false,
  compact = false,
  onPreRegisterClick,
  onViewDetailsClick,
  onRefreshClick,
}) => {
  const totalRegistered = Math.max(0, Number(campaign?.totalRegistered ?? 0));

  const milestones = campaign?.milestones || [];
  const nextMilestone =
    milestones.find(m => !m.achieved) || milestones[milestones.length - 1] || null;
  const maxTarget = nextMilestone?.targetCount || 250;
  const milestonePct = Math.min(100, Math.round((totalRegistered / Math.max(1, maxTarget)) * 100));

  const isAlreadyRegistered =
    Boolean(myRegistration) &&
    (myRegistration?.status === 'registered' || myRegistration?.status === 'converted_to_paid');

  return (
    <div
      className={`relative rounded-2xl border border-[#FFB547]/40 bg-[#0B1018] overflow-hidden shadow-[0_20px_50px_-16px_rgba(0,229,255,0.18)] ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#00E5FF]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-[#FFB547]/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Live Global Counter & Milestone Progress */}
        <div className="space-y-4 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-[0.18em]">
            <span className="text-[#FFB547] flex items-center gap-1.5 whitespace-nowrap">
              <Crown className="w-3.5 h-3.5 text-[#FFB547]" />
              {FOUNDING_MEMBER_PLAN.name}
            </span>
            <span className="text-[#687586]">·</span>
            <span className="text-[#00E5FF] whitespace-nowrap">
              {FOUNDING_MEMBER_PLAN.cadenceLabel}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-3">
              <div className="flex items-center gap-2.5">
                <Users className="w-6 h-6 text-[#FFB547] shrink-0" />
                <span className="text-3xl sm:text-4xl font-['Space_Grotesk'] font-black text-[#F5F7FA] tabular-nums tracking-tight">
                  <AnimatedCounter value={totalRegistered} />
                </span>
              </div>
              <span className="text-xs sm:text-sm font-['Space_Grotesk'] font-bold uppercase tracking-[0.14em] text-[#FFB547]">
                {totalRegistered === 1
                  ? 'FOUNDING MEMBER PRE-REGISTERED'
                  : 'FOUNDING MEMBERS PRE-REGISTERED'}
              </span>
              {onRefreshClick && (
                <button
                  type="button"
                  onClick={onRefreshClick}
                  disabled={loading}
                  aria-label="Refresh live pre-registration count"
                  className="p-1.5 rounded-lg bg-[#0B1018]/80 border border-[#1C2935] text-[#A3AFBF] hover:text-[#FFB547] hover:border-[#FFB547]/50 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#A3AFBF] leading-relaxed">
              Live verified global count. Pre-register free to lock ₹99 instead of ₹299 at launch—no card or payment today.
            </p>
          </div>

          {nextMilestone && (
            <div className="space-y-1.5 pt-1 max-w-xl">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#F5F7FA] truncate">
                  Next Milestone: <strong className="text-[#FFB547]">{nextMilestone.title}</strong>
                </span>
                <span className="font-mono text-[#A3AFBF] tabular-nums whitespace-nowrap shrink-0">
                  {totalRegistered.toLocaleString()} / {nextMilestone.targetCount.toLocaleString()}
                </span>
              </div>
              <AnimatedProgressBar
                percentage={milestonePct}
                className="w-full h-2.5 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden"
                barClassName="bg-gradient-to-r from-[#00E5FF] to-[#FFB547]"
                glowTip={milestonePct > 2 && milestonePct < 100}
              />
              <p className="text-[11px] text-[#A3AFBF]">{nextMilestone.rewardSummary}</p>
            </div>
          )}
        </div>

        {/* Right: Single Founding Member ₹99 Card Action */}
        <div className="lg:w-[340px] shrink-0 rounded-xl bg-[#111A24]/95 border border-[#1C2935] p-4 sm:p-5 space-y-4">
          <div className="border-b border-[#1C2935] pb-3 flex items-baseline justify-between gap-2">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#00E5FF] block font-semibold">
                PRE-REGISTER TO SAVE ₹200
              </span>
              <span className="text-2xl sm:text-3xl font-['Space_Grotesk'] font-black text-[#FFB547] tabular-nums">
                {isAlreadyRegistered ? <><span className="text-sm text-[#8390A2] line-through">₹{STANDARD_PREMIUM_PRICE_INR}</span>₹{FOUNDING_MEMBER_PLAN.priceInr}</> : <><span className="text-sm text-[#8390A2] line-through">₹{STANDARD_PREMIUM_PRICE_INR}</span>₹{FOUNDING_MEMBER_PLAN.priceInr}</>}{' '}
                <span className="text-xs font-sans font-semibold text-[#A3AFBF]">{isAlreadyRegistered ? 'Founding price' : 'Standard launch price'}</span>
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#A3FF12] text-right">
              Launch-locked
            </span>
          </div>

          <ul className="space-y-1.5 text-xs text-[#F5F7FA]">
            {FOUNDING_MEMBER_PLAN.benefits.slice(0, 3).map(benefit => (
              <li key={benefit} className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#FFB547] shrink-0" />
                <span className="truncate">{benefit}</span>
              </li>
            ))}
          </ul>

          {isAlreadyRegistered ? (
            <div className="space-y-2.5">
              <div className="rounded-xl bg-[#A3FF12]/12 border border-[#A3FF12]/45 px-3.5 py-2.5 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#A3FF12] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F5F7FA]">Founding Member Reserved</p>
                  <p className="text-[11px] text-[#A3AFBF] truncate tabular-nums">
                    {formatCurrencyFromMinor({
                      amountMinor:
                        myRegistration?.displayedAmountMinor || FOUNDING_MEMBER_PLAN.priceMinor,
                      currencyCode: myRegistration?.displayCurrency || 'INR',
                      minorUnitMultiplier: myRegistration?.minorUnitMultiplier || 100,
                    })}{' '}
                    · {myRegistration?.countryName || FOUNDING_MEMBER_PLAN.name}
                  </p>
                </div>
              </div>
              {onViewDetailsClick && (
                <button
                  type="button"
                  onClick={onViewDetailsClick}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0B1018] hover:bg-[#15202B] border border-[#1C2935] text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#F5F7FA] transition-colors whitespace-nowrap cursor-pointer"
                >
                  View Founding Member Status
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={onPreRegisterClick}
                className="w-full py-3 px-4 rounded-xl bg-[#FFB547] hover:brightness-110 text-[#050609] font-['Space_Grotesk'] font-black text-xs tracking-wider uppercase shadow-[0_10px_28px_-6px_rgba(255,181,71,0.45)] flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                RESERVE FOUNDING MEMBER
              </button>
              <p className="text-[11px] text-[#A3AFBF] flex items-center justify-center gap-1.5 text-center">
                <ShieldCheck className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                Free pre-registration · ₹0 due today
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
