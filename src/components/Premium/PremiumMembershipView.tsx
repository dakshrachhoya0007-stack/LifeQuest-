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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#1C2935] pb-5">
        <div className="space-y-1.5">
          <p className="text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-[0.22em] text-[#FFB547]">
            Single Official Pre-Registration · ₹{FOUNDING_MEMBER_PLAN.priceInr}
          </p>
          <h1 className="text-2xl sm:text-3xl font-['Space_Grotesk'] font-black text-[#F5F7FA] flex items-center gap-3">
            <Crown className="w-7 h-7 text-[#FFB547] shrink-0" />
            {FOUNDING_MEMBER_PLAN.name}
          </h1>
          <p className="text-sm text-[#A3AFBF] max-w-2xl">
            {FOUNDING_MEMBER_PLAN.tagline} Pre-registration is free today and reserves your Founding Member status at launch.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('seasons')}
          className="self-start md:self-auto px-4 py-2 rounded-xl bg-[#0B1018] hover:bg-[#111A24] border border-[#1C2935] text-xs font-semibold text-[#F5F7FA] transition-colors whitespace-nowrap cursor-pointer"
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
        <section className="rounded-2xl border border-[#1C2935] bg-[#0B1018]/90 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider">
              {isRegistered ? (
                <span className="text-[#A3FF12] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Founding Member Reserved
                </span>
              ) : (
                <span className="text-[#A3AFBF] flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-[#FF5263]" />
                  Pre-Registration Cancelled
                </span>
              )}
              <span className="text-[#687586]">·</span>
              <span className="text-[#FFB547] tabular-nums">
                {formatCurrencyFromMinor({
                  amountMinor: myPremiumPreReg.displayedAmountMinor,
                  currencyCode: myPremiumPreReg.displayCurrency,
                  minorUnitMultiplier: myPremiumPreReg.minorUnitMultiplier,
                })}
              </span>
              <span className="text-[#687586]">·</span>
              <span className="text-[#00E5FF]">{myPremiumPreReg.countryName}</span>
            </div>
            <p className="text-xs text-[#A3AFBF] tabular-nums">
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
                    className="px-3.5 py-2 rounded-lg bg-[#FF5263] hover:brightness-110 text-xs font-bold text-[#050609] cursor-pointer"
                  >
                    {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="px-3 py-2 rounded-lg bg-[#0B1018] border border-[#1C2935] text-xs text-[#A3AFBF] cursor-pointer"
                  >
                    Keep Spot
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="px-4 py-2 rounded-xl bg-[#0B1018] hover:bg-[#111A24] border border-[#1C2935] text-xs font-semibold text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                >
                  Cancel Reservation
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => requestPreRegisterFlow('IN')}
                className="px-4 py-2 rounded-xl bg-[#FFB547] text-[#050609] font-['Space_Grotesk'] font-black text-xs uppercase tracking-wider cursor-pointer"
              >
                Re-Register Free
              </button>
            )}
          </div>
        </section>
      )}

      {checkoutNotice && (
        <div className="rounded-xl border border-[#00E5FF]/45 bg-[#111A24] px-4 py-3 text-xs text-[#F5F7FA] flex items-center justify-between gap-4">
          <span>{checkoutNotice}</span>
          <button
            type="button"
            onClick={() => setCheckoutNotice(null)}
            className="text-[#A3AFBF] hover:text-[#F5F7FA] font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Single Active Founding Member Plan Card */}
      <RpgScrollReveal>
        <section className="rounded-2xl border border-[#FFB547]/45 bg-[#0B1018] p-6 sm:p-8 shadow-[0_20px_54px_-16px_rgba(0,229,255,0.16)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2 text-xs font-['Space_Grotesk'] font-bold uppercase tracking-[0.2em] text-[#00E5FF]">
                <Sparkles className="w-4 h-4 text-[#FFB547]" />
                One Simple Membership · Pre-Registration
              </div>
              <h2 className="font-['Space_Grotesk'] font-black text-2xl sm:text-3xl text-[#F5F7FA]">
                {FOUNDING_MEMBER_PLAN.name}
              </h2>
              <div className="flex items-baseline gap-3">
                <span className="text-4xl sm:text-5xl font-['Space_Grotesk'] font-black text-[#FFB547] tabular-nums">
                  ₹{FOUNDING_MEMBER_PLAN.priceInr}
                </span>
                <span className="text-sm text-[#A3AFBF] font-medium">
                  INR · {FOUNDING_MEMBER_PLAN.cadenceLabel}
                </span>
              </div>

              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {FOUNDING_MEMBER_PLAN.benefits.map(benefit => (
                  <li
                    key={benefit}
                    className="rounded-xl bg-[#111A24] border border-[#1C2935] px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-medium text-[#F5F7FA]"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#A3FF12] shrink-0" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#111A24] border border-[#1C2935] p-6 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#FFB547]">
                  Launch Activation
                </span>
                <span className="font-mono text-[#00E5FF] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {premiumCampaign?.paymentsLaunched ? 'Checkout Active' : 'Pre-Registration Open'}
                </span>
              </div>
              <p className="text-xs text-[#A3AFBF] leading-relaxed">
                Reserving your spot today costs ₹0. When official Razorpay checkout opens, Founding Members receive priority notification to activate their ₹99 membership.
              </p>

              <div className="space-y-2.5">
                {!isRegistered && (
                  <button
                    type="button"
                    onClick={() => requestPreRegisterFlow('IN')}
                    className="w-full py-3 px-4 rounded-xl bg-[#FFB547] hover:brightness-110 text-[#050609] font-['Space_Grotesk'] font-black text-xs uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    Reserve Founding Member (₹0 Today)
                  </button>
                )}

                <button
                  type="button"
                  disabled={checkoutBusy}
                  onClick={() => void handleLaunchCheckout()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0B1018] hover:bg-[#15202B] border border-[#1C2935] text-xs font-semibold text-[#F5F7FA] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-[#FFB547]" />
                  {premiumCampaign?.paymentsLaunched
                    ? 'Continue to Razorpay (₹99)'
                    : 'Razorpay Checkout Opens at Launch'}
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#A3AFBF] pt-1">
                <ShieldCheck className="w-4 h-4 text-[#A3FF12] shrink-0" />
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
            <h2 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#FFB547]" />
              Founding Community Milestones
            </h2>
            <p className="text-xs text-[#A3AFBF]">
              Milestones unlock strictly as genuine unique players reserve Founding Member status.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(premiumCampaign?.milestones || []).map(m => (
              <div
                key={m.id}
                className={`rounded-2xl border p-4 space-y-2 transition-colors ${
                  m.achieved
                    ? 'border-[#A3FF12]/55 bg-[#A3FF12]/10'
                    : 'border-[#1C2935] bg-[#0B1018]/90'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#FFB547] tabular-nums">
                    {m.targetCount.toLocaleString()} Players
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      m.achieved ? 'text-[#A3FF12]' : 'text-[#687586]'
                    }`}
                  >
                    {m.achieved ? 'Achieved' : 'Upcoming'}
                  </span>
                </div>
                <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">{m.title}</h3>
                <p className="text-xs text-[#A3AFBF] leading-relaxed">{m.rewardSummary}</p>
              </div>
            ))}
          </div>
        </section>
      </RpgScrollReveal>
    </div>
  );
};
