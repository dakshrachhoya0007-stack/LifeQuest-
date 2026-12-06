import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Lock,
  ShieldCheck,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  DEFAULT_REGIONAL_PRICING_CONFIGS,
  PREMIUM_BENEFITS_CATALOG,
  formatCurrencyFromMinor,
} from '../../data/premiumPricingData';
import type { PremiumPlanInterval } from '../../types/game';
import { PremiumCounterBanner } from './PremiumCounterBanner';
import { RpgScrollReveal } from '../Motion/RpgMotionPrimitives';

export const PremiumMembershipView: React.FC = () => {
  const {
    user,
    premiumCampaign,
    premiumLoading,
    myPremiumPreReg,
    setPremiumCountryCode,
    refreshPremiumCampaign,
    requestPreRegisterFlow,
    cancelPremiumPreRegistration,
    attemptFuturePremiumCheckout,
    setActiveTab,
  } = useGame();

  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [checkoutBusyPlan, setCheckoutBusyPlan] = useState<PremiumPlanInterval | null>(null);

  useEffect(() => {
    void refreshPremiumCampaign();
  }, []);

  const supportedPricing =
    premiumCampaign?.supportedPricing && premiumCampaign.supportedPricing.length > 0
      ? premiumCampaign.supportedPricing
      : DEFAULT_REGIONAL_PRICING_CONFIGS.filter(c => c.isActive && c.isAvailable);

  const selectedPricing =
    premiumCampaign?.selectedPricing ||
    supportedPricing.find(c => c.countryCode === 'IN') ||
    supportedPricing[0];

  const isRegistered =
    Boolean(myPremiumPreReg) &&
    (myPremiumPreReg?.status === 'registered' || myPremiumPreReg?.status === 'converted_to_paid');

  const availableNowBenefits = PREMIUM_BENEFITS_CATALOG.filter(
    b => b.availability === 'available_now'
  );
  const upcomingBenefits = PREMIUM_BENEFITS_CATALOG.filter(
    b => b.availability === 'upcoming_premium'
  );

  const handleCancelPreReg = async () => {
    setCancelling(true);
    const res = await cancelPremiumPreRegistration();
    setCancelling(false);
    setConfirmCancel(false);
    if (!res.success && res.error) {
      setCheckoutNotice(res.error);
    } else {
      setCheckoutNotice('Your free Premium pre-registration has been cancelled. You can re-register anytime.');
    }
  };

  const handleTestCheckout = async (planInterval: PremiumPlanInterval) => {
    setCheckoutBusyPlan(planInterval);
    const res = await attemptFuturePremiumCheckout(planInterval, selectedPricing.countryCode);
    setCheckoutBusyPlan(null);
    setCheckoutNotice(
      res.error ||
        'LIFEQUEST Premium billing opens on official launch via Razorpay. Your free pre-registration reserves early launch updates.'
    );
  };

  const planCards: Array<{
    interval: PremiumPlanInterval;
    label: string;
    cadence: string;
    amountMinor: number | null | undefined;
    note: string;
  }> = [
    {
      interval: 'monthly',
      label: 'Monthly Vanguard',
      cadence: '/month',
      amountMinor: selectedPricing.monthlyAmountMinor,
      note: 'Base India tier ₹150/month with localized international pricing.',
    },
    {
      interval: 'yearly',
      label: 'Annual Sovereign',
      cadence: '/year',
      amountMinor: selectedPricing.yearlyAmountMinor,
      note: 'Two months saved compared with twelve monthly renewals.',
    },
    {
      interval: 'lifetime',
      label: 'Founders Lifetime',
      cadence: 'one-time',
      amountMinor: selectedPricing.lifetimeAmountMinor,
      note: 'Single launch payment option planned alongside monthly/annual plans.',
    },
  ];

  return (
    <div className="max-w-[1360px] mx-auto space-y-8 pb-16">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#1E3A63] pb-5">
        <div className="space-y-1.5">
          <p className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-[0.22em] text-[#FBBF24]">
            Global Membership Campaign · {selectedPricing.countryName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-['Cinzel'] font-black text-[#F2F7FF] flex items-center gap-3">
            <Crown className="w-7 h-7 text-[#F59E0B] shrink-0" />
            LIFEQUEST PREMIUM
          </h1>
          <p className="text-sm text-[#94A8C7] max-w-2xl">
            Reserve your spot before official launch. Pre-registration is 100% free, records your regional pricing tier, and notifies you when Razorpay checkout opens.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('seasons')}
          className="self-start md:self-auto px-4 py-2 rounded-xl bg-[#0A1930] hover:bg-[#102440] border border-[#1E3A63] text-xs font-semibold text-[#CBD5E1] transition-colors whitespace-nowrap cursor-pointer"
        >
          View Active Seasonal Battle Pass
        </button>
      </div>

      {/* Live Global Counter & Regional Pre-Registration Banner */}
      <PremiumCounterBanner
        campaign={premiumCampaign}
        myRegistration={myPremiumPreReg}
        loading={premiumLoading}
        onSelectCountry={code => void setPremiumCountryCode(code)}
        onPreRegisterClick={() => requestPreRegisterFlow(selectedPricing.countryCode)}
        onRefreshClick={() => void refreshPremiumCampaign()}
      />

      {/* User Pre-Registration Status Dossier */}
      {user && myPremiumPreReg && (
        <section className="rounded-2xl border border-[#1E3A63] bg-[#070B1E]/90 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-['Cinzel'] font-bold uppercase tracking-wider">
              {isRegistered ? (
                <span className="text-[#10B981] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Pre-Registration Active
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
                /month ({myPremiumPreReg.countryName})
              </span>
              <span className="text-[#647A9E]">·</span>
              <span className="text-[#C084FC]">
                {myPremiumPreReg.priceGuaranteeMode === 'launch_locked'
                  ? 'Launch-locked tier'
                  : 'Indicative tier'}
              </span>
            </div>
            <p className="text-xs text-[#94A8C7] tabular-nums">
              Recorded {new Date(myPremiumPreReg.registeredAt).toLocaleString()} · Config v
              {myPremiumPreReg.pricingConfigVersion} · Zero payment or Gold deducted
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
                    className="px-3 py-2 rounded-lg bg-[#0A1930] border border-[#1E3A63] text-xs text-[#94A8C7] cursor-pointer"
                  >
                    Keep Spot
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="px-4 py-2 rounded-xl bg-[#0A1930] hover:bg-[#102440] border border-[#1E3A63] text-xs font-semibold text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer"
                >
                  Cancel Pre-Registration
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => requestPreRegisterFlow(selectedPricing.countryCode)}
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

      {/* Community Milestones */}
      <RpgScrollReveal>
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-['Cinzel'] font-bold text-lg text-[#F2F7FF] flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#FBBF24]" />
                Community Pre-Registration Milestones
              </h2>
              <p className="text-xs text-[#94A8C7]">
                Milestones unlock strictly as genuine unique player pre-registrations reach each target.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(premiumCampaign?.milestones || []).map(m => (
              <div
                key={m.id}
                className={`rounded-2xl border p-4 space-y-2 transition-colors ${
                  m.achieved
                    ? 'border-[#10B981]/55 bg-[#09201C]/75'
                    : 'border-[#1E3A63] bg-[#070B1E]/90'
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

      {/* Honest Benefits Breakdown: Available Now vs Planned for Launch */}
      <RpgScrollReveal delay={0.05}>
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#10B981]/35 bg-[#070B1E]/90 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#1E3A63] pb-3">
              <div>
                <h2 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  Available Now in LIFEQUEST
                </h2>
                <p className="text-xs text-[#94A8C7] mt-0.5">
                  Live core features you can use today without waiting for launch.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {availableNowBenefits.map(item => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#061225] border border-[#1E3A63] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#F2F7FF]">{item.title}</h3>
                    <span className="text-[11px] font-mono text-[#10B981] shrink-0">Live</span>
                  </div>
                  <p className="text-xs text-[#94A8C7] leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#A855F7]/40 bg-[#070B1E]/90 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#1E3A63] pb-3">
              <div>
                <h2 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FBBF24]" />
                  Planned for Premium Launch
                </h2>
                <p className="text-xs text-[#94A8C7] mt-0.5">
                  Scheduled for activation once Razorpay Premium subscriptions launch.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {upcomingBenefits.map(item => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#061225] border border-[#2D225A] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#F2F7FF]">{item.title}</h3>
                    <span className="text-[11px] font-mono text-[#C084FC] shrink-0">
                      At Launch
                    </span>
                  </div>
                  <p className="text-xs text-[#94A8C7] leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </RpgScrollReveal>

      {/* Future Razorpay Subscription Tiers Roadmap */}
      <RpgScrollReveal delay={0.08}>
        <section className="rounded-2xl border border-[#1E3A63] bg-[#070B1E]/90 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E3A63] pb-4">
            <div>
              <h2 className="font-['Cinzel'] font-bold text-lg text-[#F2F7FF] flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#C084FC]" />
                Planned Razorpay Subscription Tiers ({selectedPricing.countryName})
              </h2>
              <p className="text-xs text-[#94A8C7] mt-0.5">
                Payments are disabled during free pre-registration. Official billing activates via verified Razorpay checkout on launch day.
              </p>
            </div>
            <span className="text-xs font-mono text-[#FBBF24] flex items-center gap-1.5 shrink-0">
              <Clock className="w-3.5 h-3.5" />
              {premiumCampaign?.paymentsLaunched ? 'Checkout Active' : 'Pre-Launch Phase'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {planCards.map(plan => {
              const formatted =
                typeof plan.amountMinor === 'number' && plan.amountMinor > 0
                  ? formatCurrencyFromMinor({
                      amountMinor: plan.amountMinor,
                      currencyCode: selectedPricing.currencyCode,
                      currencySymbol: selectedPricing.currencySymbol,
                      minorUnitMultiplier: selectedPricing.minorUnitMultiplier,
                    })
                  : 'TBA';

              return (
                <div
                  key={plan.interval}
                  className="rounded-xl bg-[#061225] border border-[#1E3A63] p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-wider text-[#C084FC] block">
                      {plan.label}
                    </span>
                    <p className="text-2xl font-['Cinzel'] font-black text-[#F2F7FF] tabular-nums">
                      {formatted}{' '}
                      <span className="text-xs font-sans font-normal text-[#94A8C7]">
                        {plan.cadence}
                      </span>
                    </p>
                    <p className="text-xs text-[#94A8C7] leading-relaxed">{plan.note}</p>
                  </div>

                  <button
                    type="button"
                    disabled={checkoutBusyPlan === plan.interval}
                    onClick={() => void handleTestCheckout(plan.interval)}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#0A1930] hover:bg-[#102440] border border-[#2D225A] text-xs font-semibold text-[#CBD5E1] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#FBBF24]" />
                    {premiumCampaign?.paymentsLaunched
                      ? 'Continue to Razorpay'
                      : 'Opens at Launch'}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#94A8C7]">
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>
              Server-side Razorpay order creation &amp; HMAC-SHA256 verification protect all future payments; client prices are never trusted.
            </span>
          </div>
        </section>
      </RpgScrollReveal>
    </div>
  );
};
