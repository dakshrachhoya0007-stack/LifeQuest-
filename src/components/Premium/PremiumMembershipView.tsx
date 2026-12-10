import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  ShieldCheck,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  FOUNDING_MEMBER_PLAN,
  formatCurrencyFromMinor,
} from '../../data/premiumPricingData';
import { PremiumCounterBanner } from './PremiumCounterBanner';
import { RpgScrollReveal } from '../Motion/RpgMotionPrimitives';

export const PremiumMembershipView: React.FC = () => {
  const {
    user,
    premiumCampaign,
    premiumLoading,
    myPremiumPreReg,
    refreshPremiumCampaign,
    requestPreRegisterFlow,
    cancelPremiumPreRegistration,
    attemptFuturePremiumCheckout,
    setActiveTab,
  } = useGame();

  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  useEffect(() => {
    void refreshPremiumCampaign();
  }, []);

  const isRegistered =
    Boolean(myPremiumPreReg) &&
    (myPremiumPreReg?.status === 'registered' || myPremiumPreReg?.status === 'converted_to_paid');

  const handleCancelPreReg = async () => {
    setCancelling(true);
    const res = await cancelPremiumPreRegistration();
    setCancelling(false);
    setConfirmCancel(false);
    if (!res.success && res.error) {
      setCheckoutNotice(res.error);
    } else {
      setCheckoutNotice(
        'Your free Founding Member pre-registration has been cancelled. You can re-register anytime.'
      );
    }
  };

  const handleLaunchCheckout = async () => {
    setCheckoutBusy(true);
    const res = await attemptFuturePremiumCheckout('monthly', 'IN');
    setCheckoutBusy(false);
    setCheckoutNotice(
      res.error ||
        'LIFEQUEST — Founding Member checkout (₹99) opens on official launch via Razorpay. Your free pre-registration reserves your spot with ₹0 due today.'
    );
  };

  return (
    <div className="max-w-[1360px] mx-auto space-y-8 pb-16">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2D225A] pb-5">
        <div className="space-y-1.5">
          <p className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-[0.22em] text-[#FBBF24]">
            Single Official Pre-Registration · ₹{FOUNDING_MEMBER_PLAN.priceInr}
          </p>
          <h1 className="text-2xl sm:text-3xl font-['Cinzel'] font-black text-[#F2F7FF] flex items-center gap-3">
            <Crown className="w-7 h-7 text-[#F59E0B] shrink-0" />
            {FOUNDING_MEMBER_PLAN.name}
          </h1>
          <p className="text-sm text-[#94A8C7] max-w-2xl">
            {FOUNDING_MEMBER_PLAN.tagline} Pre-registration is free today and reserves your Founding Member status at launch.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('seasons')}
          className="self-start md:self-auto px-4 py-2 rounded-xl bg-[#0A1930] hover:bg-[#102440] border border-[#2D225A] text-xs font-semibold text-[#CBD5E1] transition-colors whitespace-nowrap cursor-pointer"
        >
          View Seasonal Battle Pass
        </button>
      </div>

      {/* Live Global Counter & Founding Member Reservation */}
      <PremiumCounterBanner
        campaign={premiumCampaign}
        myRegistration={myPremiumPreReg}
        loading={premiumLoading}
        onPreRegisterClick={() => requestPreRegisterFlow('IN')}
        onRefreshClick={() => void refreshPremiumCampaign()}
      />

      {/* User Pre-Registration Status Dossier */}
      {user && myPremiumPreReg && (
        <section className="rounded-2xl border border-[#2D225A] bg-[#070B1E]/90 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-['Cinzel'] font-bold uppercase tracking-wider">
              {isRegistered ? (
                <span className="text-[#10B981] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Founding Member Reserved
                </span>
              ) : (
                <span className="text-[#94A8C7] flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-[#F43F5E]" />
                  Pre-Registration Cancelled
                </span>
              )}
              <span className="text-[#647A9E]">·</span>
              <span className="text-[#FBBF24] tabular-nums">
                {formatCurrencyFromMinor({
                  amountMinor: myPremiumPreReg.displayedAmountMinor,
                  currencyCode: myPremiumPreReg.displayCurrency,
                  minorUnitMultiplier: myPremiumPreReg.minorUnitMultiplier,
                })}
              </span>
              <span className="text-[#647A9E]">·</span>
              <span className="text-[#C084FC]">{myPremiumPreReg.countryName}</span>
            </div>
            <p className="text-xs text-[#94A8C7] tabular-nums">
              Recorded {new Date(myPremiumPreReg.registeredAt).toLocaleString()} · Zero payment or Gold deducted
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isRegistered ? (
              confirmCancel ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => void handleCancelPreReg()}
                    className="px-3.5 py-2 rounded-lg bg-[#F43F5E]/20 border border-[#F43F5E]/60 text-xs font-semibold text-[#FDA4AF] cursor-pointer"
                  >
                    {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="px-3 py-2 rounded-lg bg-[#0A1930] border border-[#2D225A] text-xs text-[#94A8C7] cursor-pointer"
                  >
                    Keep Spot
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="px-4 py-2 rounded-xl bg-[#0A1930] hover:bg-[#102440] border border-[#2D225A] text-xs font-semibold text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer"
                >
                  Cancel Reservation
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => requestPreRegisterFlow('IN')}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-[#061225] font-['Cinzel'] font-black text-xs uppercase tracking-wider cursor-pointer"
              >
                Re-Register Free
              </button>
            )}
          </div>
        </section>
      )}

      {checkoutNotice && (
        <div className="rounded-xl border border-[#A855F7]/45 bg-[#130D2E] px-4 py-3 text-xs text-[#E2E8F0] flex items-center justify-between gap-4">
          <span>{checkoutNotice}</span>
          <button
            type="button"
            onClick={() => setCheckoutNotice(null)}
            className="text-[#94A8C7] hover:text-[#F2F7FF] font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Single Active Founding Member Plan Card */}
      <RpgScrollReveal>
        <section className="rounded-2xl border border-[#F59E0B]/45 bg-gradient-to-br from-[#160E30] via-[#0B1530] to-[#070B1E] p-6 sm:p-8 shadow-[0_20px_54px_-16px_rgba(124,58,237,0.4)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2 text-xs font-['Cinzel'] font-bold uppercase tracking-[0.2em] text-[#C084FC]">
                <Sparkles className="w-4 h-4 text-[#FBBF24]" />
                One Simple Membership · Pre-Registration
              </div>
              <h2 className="font-['Cinzel'] font-black text-2xl sm:text-3xl text-[#F2F7FF]">
                {FOUNDING_MEMBER_PLAN.name}
              </h2>
              <div className="flex items-baseline gap-3">
                <span className="text-4xl sm:text-5xl font-['Cinzel'] font-black text-[#FBBF24] tabular-nums">
                  ₹{FOUNDING_MEMBER_PLAN.priceInr}
                </span>
                <span className="text-sm text-[#94A8C7] font-medium">
                  INR · {FOUNDING_MEMBER_PLAN.cadenceLabel}
                </span>
              </div>

              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {FOUNDING_MEMBER_PLAN.benefits.map(benefit => (
                  <li
                    key={benefit}
                    className="rounded-xl bg-[#070B1E]/85 border border-[#2D225A] px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-medium text-[#E2E8F0]"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#070B1E]/90 border border-[#A855F7]/40 p-6 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-['Cinzel'] font-bold uppercase tracking-wider text-[#FBBF24]">
                  Launch Activation
                </span>
                <span className="font-mono text-[#C084FC] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {premiumCampaign?.paymentsLaunched ? 'Checkout Active' : 'Pre-Registration Open'}
                </span>
              </div>
              <p className="text-xs text-[#94A8C7] leading-relaxed">
                Reserving your spot today costs ₹0. When official Razorpay checkout opens, Founding Members receive priority notification to activate their ₹99 membership.
              </p>

              <div className="space-y-2.5">
                {!isRegistered && (
                  <button
                    type="button"
                    onClick={() => requestPreRegisterFlow('IN')}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#D97706] hover:brightness-110 text-[#061225] font-['Cinzel'] font-black text-xs uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    Reserve Founding Member (₹0 Today)
                  </button>
                )}

                <button
                  type="button"
                  disabled={checkoutBusy}
                  onClick={() => void handleLaunchCheckout()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0A1930] hover:bg-[#102440] border border-[#2D225A] text-xs font-semibold text-[#CBD5E1] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-[#FBBF24]" />
                  {premiumCampaign?.paymentsLaunched
                    ? 'Continue to Razorpay (₹99)'
                    : 'Razorpay Checkout Opens at Launch'}
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#94A8C7] pt-1">
                <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                <span>
                  Server-verified ₹99 INR pricing. Client price tampering is blocked server-side.
                </span>
              </div>
            </div>
          </div>
        </section>
      </RpgScrollReveal>

      {/* Community Milestones */}
      <RpgScrollReveal delay={0.05}>
        <section className="space-y-4">
          <div>
            <h2 className="font-['Cinzel'] font-bold text-lg text-[#F2F7FF] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#FBBF24]" />
              Founding Community Milestones
            </h2>
            <p className="text-xs text-[#94A8C7]">
              Milestones unlock strictly as genuine unique players reserve Founding Member status.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(premiumCampaign?.milestones || []).map(m => (
              <div
                key={m.id}
                className={`rounded-2xl border p-4 space-y-2 transition-colors ${
                  m.achieved
                    ? 'border-[#10B981]/55 bg-[#09201C]/75'
                    : 'border-[#2D225A] bg-[#070B1E]/90'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#FBBF24] tabular-nums">
                    {m.targetCount.toLocaleString()} Players
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      m.achieved ? 'text-[#10B981]' : 'text-[#647A9E]'
                    }`}
                  >
                    {m.achieved ? 'Achieved' : 'Upcoming'}
                  </span>
                </div>
                <h3 className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF]">{m.title}</h3>
                <p className="text-xs text-[#94A8C7] leading-relaxed">{m.rewardSummary}</p>
              </div>
            ))}
          </div>
        </section>
      </RpgScrollReveal>
    </div>
  );
};
