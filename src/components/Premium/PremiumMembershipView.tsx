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
import { FOUNDING_MEMBER_PLAN, STANDARD_PREMIUM_PRICE_INR, formatCurrencyFromMinor } from '../../data/premiumPricingData';
import { PremiumCounterBanner } from './PremiumCounterBanner';
import { RpgScrollReveal } from '../Motion/RpgMotionPrimitives';

const benefitIcons = [Crown, Sparkles, Trophy, ShieldCheck, CheckCircle2];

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
    setCheckoutNotice(
      !res.success && res.error
        ? res.error
        : 'Your free Founding Member reservation has been cancelled. You can reserve again anytime.'
    );
  };

  const handleLaunchCheckout = async () => {
    setCheckoutBusy(true);
    const res = await attemptFuturePremiumCheckout('monthly', 'IN');
    setCheckoutBusy(false);
    setCheckoutNotice(
      res.error ||
        'Your Founding Member checkout is being prepared. Your pre-registration itself never charged you.'
    );
  };

  return (
    <div className="lq-premium-view max-w-[1360px] mx-auto space-y-7 pb-16">
      {/* Premium campaign hero */}
      <section className="lq-premium-hero relative overflow-hidden rounded-[28px] border border-[#F6C76B]/30 bg-[#0B1018] p-6 sm:p-9 lg:p-11">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[#F6C76B]/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 left-1/3 h-72 w-72 rounded-full bg-[#8B5CF6]/15 blur-3xl" />
        <div className="relative z-10 grid gap-8 lg:grid-cols-[1.2fr_.8fr] lg:items-center">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F6C76B]/35 bg-[#F6C76B]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.2em] text-[#F6C76B]">
              <Crown className="h-3.5 w-3.5" />
              The Founding Member Pass
            </div>
            <div className="space-y-3">
              <h1 className="max-w-2xl font-['Space_Grotesk'] text-3xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl">
                Be here at the beginning<span className="text-[#F6C76B]">.</span>
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[#B7C1D0] sm:text-base">
                Claim your place among the first LIFEQUEST members. Reserve now for free; decide about paid activation when we officially launch.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-4 w-4" /> ₹0 charged today
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-3.5 py-2.5 text-xs font-semibold text-[#D5DCE7]">
                <Lock className="h-4 w-4 text-[#F6C76B]" /> No card details
              </div>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-sm">
            <div className="absolute inset-4 rounded-[32px] bg-[#F6C76B]/15 blur-2xl" />
            <div className="relative rounded-[26px] border border-[#F6C76B]/40 bg-gradient-to-br from-[#272116] via-[#151923] to-[#10131B] p-6 shadow-[0_24px_80px_-28px_rgba(246,199,107,.4)]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[.22em] text-[#E8C77F]">Founding edition</span>
                <Crown className="h-5 w-5 text-[#F6C76B]" />
              </div>
              <div className="py-8 text-center">
                <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full border border-[#F6C76B]/45 bg-[#F6C76B]/10 shadow-[0_0_50px_-15px_rgba(246,199,107,.55)]">
                  <Crown className="h-12 w-12 text-[#F6C76B]" />
                </div>
                <p className="text-3xl font-black tracking-tight text-white">FOUNDING</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-[.32em] text-[#D7B96F]">Member · LIFEQUEST</p>
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-4 text-[10px] font-semibold uppercase tracking-wider text-[#9CA8B8]">
                <span>Early supporter</span>
                <span className="text-[#F6C76B]">Founding class</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live count and primary reservation action */}
      <PremiumCounterBanner
        campaign={premiumCampaign}
        myRegistration={myPremiumPreReg}
        loading={premiumLoading}
        onPreRegisterClick={() => requestPreRegisterFlow('IN')}
        onRefreshClick={() => void refreshPremiumCampaign()}
      />

      {/* Reservation status */}
      {user && myPremiumPreReg && (
        <section className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[.06] p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              {isRegistered ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              )}
              <div className="space-y-1">
                <p className="font-['Space_Grotesk'] text-sm font-bold text-white">
                  {isRegistered ? 'Your Founding Member spot is reserved' : 'Your reservation is cancelled'}
                </p>
                <p className="text-xs text-[#AAB5C5]">
                  {isRegistered
                    ? `Reserved at ${formatCurrencyFromMinor({
                        amountMinor: myPremiumPreReg.displayedAmountMinor,
                        currencyCode: myPremiumPreReg.displayCurrency,
                        minorUnitMultiplier: myPremiumPreReg.minorUnitMultiplier,
                      })}. Nothing has been charged.`
                    : 'You can join the founding group again whenever you are ready.'}
                </p>
                <p className="text-[10px] text-[#7F8B9C]">
                  {isRegistered ? `Saved ${new Date(myPremiumPreReg.registeredAt).toLocaleString()}` : 'Reservation inactive'}
                </p>
              </div>
            </div>
            {isRegistered ? (
              confirmCancel ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={cancelling} onClick={() => void handleCancelPreReg()} className="rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">
                    {cancelling ? 'Cancelling…' : 'Confirm cancellation'}
                  </button>
                  <button type="button" onClick={() => setConfirmCancel(false)} className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-white">
                    Keep my spot
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmCancel(true)} className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-[#AAB5C5] hover:text-white">
                  Cancel reservation
                </button>
              )
            ) : (
              <button type="button" onClick={() => requestPreRegisterFlow('IN')} className="rounded-xl bg-[#F6C76B] px-4 py-2.5 text-xs font-black text-[#17130B]">
                Reserve again
              </button>
            )}
          </div>
        </section>
      )}

      {checkoutNotice && (
        <div role="status" className="flex items-center justify-between gap-4 rounded-xl border border-sky-400/25 bg-sky-400/[.07] px-4 py-3 text-xs text-[#E7EDF6]">
          <span>{checkoutNotice}</span>
          <button type="button" onClick={() => setCheckoutNotice(null)} className="font-semibold text-[#AAB5C5] hover:text-white">Dismiss</button>
        </div>
      )}

      {/* One plan, clear price and benefits */}
      <RpgScrollReveal>
        <section className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <div className="rounded-2xl border border-white/10 bg-[#0B1018] p-6 sm:p-8">
            <div className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.22em] text-[#F6C76B]">
              <Sparkles className="h-4 w-4" /> What your founding reservation includes
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {FOUNDING_MEMBER_PLAN.benefits.map((benefit, index) => {
                const Icon = benefitIcons[index] || CheckCircle2;
                return (
                  <div key={benefit} className="flex items-start gap-3 rounded-xl border border-white/[.07] bg-white/[.025] p-4 transition duration-300 hover:-translate-y-1 hover:border-[#F6C76B]/30 hover:bg-[#F6C76B]/[.04]">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6C76B]/10 text-[#F6C76B]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="pt-1 text-xs font-semibold leading-relaxed text-[#E4EAF3]">{benefit}</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-5 text-[11px] leading-relaxed text-[#8390A2]">
              Founding benefits activate with the official Premium launch. Early-access waves and selected future-feature access will be announced to registered members.
            </p>
          </div>

          <aside className="relative overflow-hidden rounded-2xl border border-[#F6C76B]/35 bg-gradient-to-b from-[#292315] to-[#10131B] p-6">
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#F6C76B]/10 blur-3xl" />
            <div className="relative space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[.2em] text-[#E8C77F]">Single founding plan</span>
                <Crown className="h-5 w-5 text-[#F6C76B]" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">LIFEQUEST Founding Member</p>
                <div className="mt-2 flex items-end gap-2">
                  <span className="font-['Space_Grotesk'] text-5xl font-black tracking-tight text-[#F6C76B]">₹{isRegistered ? FOUNDING_MEMBER_PLAN.priceInr : STANDARD_PREMIUM_PRICE_INR}</span>
                  <span className="pb-2 text-[11px] text-[#AAB5C5]">{isRegistered ? 'founding price' : 'standard launch price'}</span>
                </div>
                <p className="mt-2 text-xs text-[#AAB5C5]">{isRegistered ? 'Your reservation locks the founding price.' : 'Pre-register free to lock ₹99 instead of ₹299 at launch.'}</p>
              </div>
              <div className="space-y-3 border-y border-white/10 py-4 text-xs">
                <div className="flex items-center justify-between text-[#C5CEDA]"><span>Due today</span><strong className="text-lg text-emerald-300">₹0</strong></div>
                <div className="flex items-center justify-between text-[#C5CEDA]"><span>{isRegistered ? "Your reserved price" : "Standard launch price"}</span><strong className="text-white">₹{isRegistered ? FOUNDING_MEMBER_PLAN.priceInr : STANDARD_PREMIUM_PRICE_INR}</strong></div>
                {isRegistered && <div className="flex items-center justify-between text-[#C5CEDA]"><span>Standard price</span><strong className="text-[#8390A2] line-through">₹{STANDARD_PREMIUM_PRICE_INR}</strong></div>}
                <div className="flex items-center justify-between text-[#C5CEDA]"><span>Payment method</span><strong className="text-white">Razorpay at launch</strong></div>
              </div>
              {premiumCampaign?.paymentsLaunched ? (
                <button type="button" disabled={checkoutBusy} onClick={() => void handleLaunchCheckout()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F6C76B] px-4 py-3 text-xs font-black uppercase tracking-wider text-[#17130B] disabled:opacity-60">
                  <Lock className="h-4 w-4" /> {checkoutBusy ? 'Preparing checkout…' : 'Activate Founding Membership'}
                </button>
              ) : (
                <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[.07] p-3 text-center">
                  <div className="flex items-center justify-center gap-2 text-xs font-bold text-emerald-300"><Clock className="h-4 w-4" /> Payment opens at launch</div>
                  <p className="mt-1 text-[10px] text-[#AAB5C5]">You will be notified. No card or payment details needed now.</p>
                </div>
              )}
              {!isRegistered && (
                <button type="button" onClick={() => requestPreRegisterFlow('IN')} className="w-full rounded-xl bg-[#F6C76B] px-4 py-3 text-xs font-black uppercase tracking-wider text-[#17130B] shadow-[0_12px_30px_-12px_rgba(246,199,107,.8)] transition hover:brightness-110">
                  <span className="inline-flex items-center gap-2"><Crown className="h-4 w-4" /> Reserve for free</span>
                </button>
              )}
              <p className="text-center text-[10px] leading-relaxed text-[#8995A6]"><ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-emerald-300" /> Server-verified pricing · ₹0 due now</p>
            </div>
          </aside>
        </section>
      </RpgScrollReveal>

      {/* Community milestones */}
      <RpgScrollReveal delay={0.05}>
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#F6C76B]"><Trophy className="h-4 w-4" /> The community builds this</div>
              <h2 className="mt-1 font-['Space_Grotesk'] text-xl font-black text-white">Founding milestones</h2>
            </div>
            <span className="text-[10px] text-[#8793A4]">Unlocked by genuine registrations</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {(premiumCampaign?.milestones || []).map(m => (
              <div key={m.id} className={`rounded-2xl border p-4 transition duration-300 hover:-translate-y-1 ${
                m.achieved ? 'border-emerald-400/35 bg-emerald-400/[.07]' : 'border-white/10 bg-[#0B1018]'
              }`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#F6C76B]">{m.targetCount.toLocaleString()} members</span>
                  <span className={`text-[10px] font-bold uppercase ${m.achieved ? 'text-emerald-300' : 'text-[#8793A4]'}`}>{m.achieved ? 'Unlocked' : 'Upcoming'}</span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-white">{m.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9AA6B7]">{m.rewardSummary}</p>
              </div>
            ))}
          </div>
        </section>
      </RpgScrollReveal>
    </div>
  );
};
