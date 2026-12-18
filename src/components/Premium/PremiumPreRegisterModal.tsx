import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Crown,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { FOUNDING_MEMBER_PLAN, STANDARD_PREMIUM_PRICE_INR, formatCurrencyFromMinor } from '../../data/premiumPricingData';
import { RpgModalWrapper } from '../Motion/RpgMotionPrimitives';

export const PremiumPreRegisterModal: React.FC = () => {
  const {
    user,
    isAuthenticated,
    myPremiumPreReg,
    showPremiumPreRegModal,
    setShowPremiumPreRegModal,
    preRegisterForPremium,
  } = useGame();

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedNow, setConfirmedNow] = useState(false);

  const isAlreadyRegistered =
    Boolean(myPremiumPreReg) &&
    (myPremiumPreReg?.status === 'registered' || myPremiumPreReg?.status === 'converted_to_paid');

  useEffect(() => {
    if (!showPremiumPreRegModal) {
      setErrorMsg(null);
      setConfirmedNow(false);
      setTermsAccepted(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPremiumPreRegModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPremiumPreRegModal, setShowPremiumPreRegModal]);

  if (!isAuthenticated || !user) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!termsAccepted) {
      setErrorMsg('Please confirm that you understand this reservation is free and no payment is taken today.');
      return;
    }
    setSubmitting(true);
    const res = await preRegisterForPremium({
      countryCode: 'IN',
      detectionMethod: 'manual',
      termsAccepted: true,
    });
    setSubmitting(false);
    if (res.success || res.duplicate) setConfirmedNow(true);
    else setErrorMsg(res.error || 'Could not complete pre-registration. Please try again.');
  };

  const registered = confirmedNow || isAlreadyRegistered;

  return (
    <RpgModalWrapper
      isOpen={showPremiumPreRegModal}
      onClose={() => setShowPremiumPreRegModal(false)}
      panelClassName="w-full max-w-xl"
    >
      <div className="lq-premium-modal relative overflow-hidden rounded-[26px] border border-[#F6C76B]/35 bg-[#0B1018] text-white shadow-[0_28px_90px_rgba(0,0,0,.8)]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#F6C76B]/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-20 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />

        <header className="relative flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#F6C76B]/35 bg-[#F6C76B]/10">
              <Crown className="h-5 w-5 text-[#F6C76B]" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#E8C77F]">LIFEQUEST · Founding edition</p>
              <h2 className="mt-0.5 font-['Space_Grotesk'] text-base font-black sm:text-lg">Claim your founding spot</h2>
            </div>
          </div>
          <button type="button" onClick={() => setShowPremiumPreRegModal(false)} className="rounded-xl p-2 text-[#9AA6B7] transition hover:bg-white/10 hover:text-white" aria-label="Close pre-registration">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="relative space-y-5 p-5 sm:p-7">
          {registered ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[.07] p-5 text-center">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-300">
                  <BadgeCheck className="h-8 w-8" />
                </div>
                <h3 className="font-['Space_Grotesk'] text-xl font-black text-white">Your place is reserved.</h3>
                <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-[#AAB5C5]">
                  You are on the LIFEQUEST Founding Member list. We will share launch and activation updates with you.
                </p>
                <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-4 py-2 text-xs font-bold text-emerald-300">
                  <ShieldCheck className="h-4 w-4" /> ₹0 paid · No card stored
                </div>
              </div>

              {myPremiumPreReg && (
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-white/[.03] p-4 text-xs">
                  <div><span className="block text-[10px] uppercase tracking-wider text-[#8390A2]">Reserved plan</span><strong className="mt-1 block text-white">Founding Member</strong></div>
                  <div><span className="block text-[10px] uppercase tracking-wider text-[#8390A2]">Launch price</span><strong className="mt-1 block text-[#F6C76B]">{formatCurrencyFromMinor({ amountMinor: myPremiumPreReg.displayedAmountMinor, currencyCode: myPremiumPreReg.displayCurrency, minorUnitMultiplier: myPremiumPreReg.minorUnitMultiplier })}</strong></div>
                  <div><span className="block text-[10px] uppercase tracking-wider text-[#8390A2]">Status</span><strong className="mt-1 block text-emerald-300">{myPremiumPreReg.status === 'converted_to_paid' ? 'Active' : 'Reserved'}</strong></div>
                  <div><span className="block text-[10px] uppercase tracking-wider text-[#8390A2]">Due today</span><strong className="mt-1 block text-emerald-300">₹0</strong></div>
                </div>
              )}

              <button type="button" onClick={() => setShowPremiumPreRegModal(false)} className="w-full rounded-xl bg-[#F6C76B] px-5 py-3.5 text-xs font-black uppercase tracking-wider text-[#17130B] transition hover:brightness-110">
                Continue to LIFEQUEST
              </button>
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-5">
              <div className="rounded-2xl border border-[#F6C76B]/25 bg-gradient-to-br from-[#292315] to-[#111722] p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#E8C77F]">One exclusive founding plan</p>
                    <h3 className="mt-2 font-['Space_Grotesk'] text-lg font-black text-white">{FOUNDING_MEMBER_PLAN.name}</h3>
                    <p className="mt-1 text-xs text-[#AAB5C5]">Reserved now. Activated only after official launch.</p>
                  </div>
                  <Crown className="h-7 w-7 shrink-0 text-[#F6C76B]" />
                </div>
                <div className="mt-5 flex items-end justify-between gap-3 border-t border-white/10 pt-4">
                  <div><span className="font-['Space_Grotesk'] text-4xl font-black text-[#F6C76B]">₹{FOUNDING_MEMBER_PLAN.priceInr}</span><span className="ml-2 text-[10px] text-[#AAB5C5]"><span className="mr-2 line-through text-[#8390A2]">₹{STANDARD_PREMIUM_PRICE_INR}</span>founding launch price</span></div>
                  <div className="rounded-lg bg-emerald-400/10 px-3 py-2 text-right"><span className="block text-[9px] font-bold uppercase tracking-wider text-emerald-300">Pay today</span><strong className="text-lg text-emerald-300">₹0</strong></div>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {FOUNDING_MEMBER_PLAN.benefits.map(benefit => (
                  <div key={benefit} className="flex items-center gap-2.5 rounded-xl border border-white/[.07] bg-white/[.025] px-3 py-3 text-xs text-[#DCE4EF]">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F6C76B]" /> {benefit}
                  </div>
                ))}
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/[.06] p-3.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                <div><p className="text-xs font-bold text-emerald-200">Free reservation. No payment details.</p><p className="mt-1 text-[11px] leading-relaxed text-[#AAB5C5]">No card, no Razorpay checkout and no Gold deduction today. Pre-register now to lock ₹{FOUNDING_MEMBER_PLAN.priceInr} instead of the standard ₹{STANDARD_PREMIUM_PRICE_INR} launch price. You will choose whether to activate at launch.</p></div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#C8D1DE]">
                <input type="checkbox" checked={termsAccepted} onChange={e => setTermsAccepted(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#F6C76B]" />
                <span>I agree to reserve the Founding Member price of <strong className="text-white">₹{FOUNDING_MEMBER_PLAN.priceInr}</strong> instead of the standard ₹{STANDARD_PREMIUM_PRICE_INR} launch price. I understand this is free now and does not automatically charge me at launch.</span>
              </label>

              {errorMsg && <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/[.07] px-4 py-3 text-xs text-rose-200">{errorMsg}</div>}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[10px] text-[#7F8B9C]">Signed in as {user.username}</p>
                <button type="submit" disabled={submitting || !termsAccepted} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F6C76B] px-5 py-3.5 text-xs font-black uppercase tracking-wider text-[#17130B] shadow-[0_12px_30px_-12px_rgba(246,199,107,.8)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {submitting ? 'Reserving your spot…' : 'Confirm free reservation'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </RpgModalWrapper>
  );
};
