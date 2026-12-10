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
      className={`relative rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-br from-[#120D29] via-[#09152E] to-[#061225] overflow-hidden shadow-[0_20px_50px_-16px_rgba(124,58,237,0.42)] ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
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
              {FOUNDING_MEMBER_PLAN.name}
            </span>
            <span className="text-[#647A9E]">·</span>
            <span className="text-[#C084FC] whitespace-nowrap">
              {FOUNDING_MEMBER_PLAN.cadenceLabel}
            </span>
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
                  ? 'FOUNDING MEMBER PRE-REGISTERED'
                  : 'FOUNDING MEMBERS PRE-REGISTERED'}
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
              Live verified global count from player registrations. Reserving your Founding Member spot is free today—no Gold or card is charged until launch.
            </p>
          </div>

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

        {/* Right: Single Founding Member ₹99 Card Action */}
        <div className="lg:w-[340px] shrink-0 rounded-xl bg-[#070B1E]/90 border border-[#A855F7]/35 p-4 sm:p-5 space-y-4">
          <div className="border-b border-[#1E3A63]/80 pb-3 flex items-baseline justify-between gap-2">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#C084FC] block font-semibold">
                Single Launch Plan
              </span>
              <span className="text-2xl sm:text-3xl font-['Cinzel'] font-black text-[#FBBF24] tabular-nums">
                ₹{FOUNDING_MEMBER_PLAN.priceInr}{' '}
                <span className="text-xs font-sans font-semibold text-[#94A8C7]">
                  Founding Member
                </span>
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#10B981] text-right">
              Launch-locked
            </span>
          </div>

          <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
            {FOUNDING_MEMBER_PLAN.benefits.slice(0, 3).map(benefit => (
              <li key={benefit} className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                <span className="truncate">{benefit}</span>
              </li>
            ))}
          </ul>

          {isAlreadyRegistered ? (
            <div className="space-y-2.5">
              <div className="rounded-xl bg-[#10B981]/12 border border-[#10B981]/45 px-3.5 py-2.5 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F2F7FF]">Founding Member Reserved</p>
                  <p className="text-[11px] text-[#94A8C7] truncate tabular-nums">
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
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0A1930] hover:bg-[#102440] border border-[#A855F7]/45 text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#F2F7FF] transition-colors whitespace-nowrap cursor-pointer"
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
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#D97706] hover:brightness-110 text-[#061225] font-['Cinzel'] font-black text-xs tracking-wider uppercase shadow-[0_10px_28px_-6px_rgba(245,158,11,0.55)] flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                RESERVE FOUNDING MEMBER
              </button>
              <p className="text-[11px] text-[#94A8C7] flex items-center justify-center gap-1.5 text-center">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                Free pre-registration · ₹0 due today
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
