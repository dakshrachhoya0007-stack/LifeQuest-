import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  FOUNDING_MEMBER_PLAN,
  formatCurrencyFromMinor,
} from '../../data/premiumPricingData';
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
      if (e.key === 'Escape') {
        setShowPremiumPreRegModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPremiumPreRegModal, setShowPremiumPreRegModal]);

  if (!isAuthenticated || !user) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!termsAccepted) {
      setErrorMsg('Please confirm that you understand pre-registration is free and charges nothing today.');
      return;
    }
    setSubmitting(true);
    const res = await preRegisterForPremium({
      countryCode: 'IN',
      detectionMethod: 'manual',
      termsAccepted: true,
    });
    setSubmitting(false);
    if (res.success || res.duplicate) {
      setConfirmedNow(true);
    } else {
      setErrorMsg(res.error || 'Could not complete pre-registration.');
    }
  };

  return (
    <RpgModalWrapper
      isOpen={showPremiumPreRegModal}
      onClose={() => setShowPremiumPreRegModal(false)}
      panelClassName="w-full max-w-lg"
    >
      <div className="rounded-2xl border border-[#F59E0B]/45 bg-[#080F24] text-[#F2F7FF] shadow-[0_24px_64px_rgba(2,8,20,0.92)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#2D225A] bg-gradient-to-r from-[#1A103D] via-[#0B1733] to-[#080F24] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/50 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-[#FBBF24]" />
            </div>
            <div>
              <h2 className="font-['Cinzel'] font-black text-base sm:text-lg tracking-wide text-[#F2F7FF]">
                {FOUNDING_MEMBER_PLAN.name}
              </h2>
              <p className="text-xs text-[#94A8C7]">
                Free Launch Reservation · Account: {user.username}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPremiumPreRegModal(false)}
            className="p-1.5 rounded-lg text-[#94A8C7] hover:text-[#F2F7FF] hover:bg-[#102440] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {confirmedNow || isAlreadyRegistered ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#10B981]/12 border border-[#10B981]/45 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF]">
                    You Are Pre-Registered as a LIFEQUEST Founding Member
                  </p>
                  <p className="text-xs text-[#94A8C7] leading-relaxed">
                    Your Founding Member reservation is saved to your account. Zero Gold and zero money were charged today.
                  </p>
                </div>
              </div>

              {myPremiumPreReg && (
                <div className="rounded-xl bg-[#061225] border border-[#2D225A] p-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#647A9E] block">Plan</span>
                    <span className="font-semibold text-[#F2F7FF]">
                      {myPremiumPreReg.countryName || FOUNDING_MEMBER_PLAN.name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#647A9E] block">Reserved Price</span>
                    <span className="font-semibold text-[#FBBF24] tabular-nums">
                      {formatCurrencyFromMinor({
                        amountMinor: myPremiumPreReg.displayedAmountMinor,
                        currencyCode: myPremiumPreReg.displayCurrency,
                        minorUnitMultiplier: myPremiumPreReg.minorUnitMultiplier,
                      })}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#647A9E] block">Status</span>
                    <span className="font-semibold text-[#10B981] uppercase">
                      {myPremiumPreReg.status === 'converted_to_paid' ? 'Active' : 'Reserved'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#647A9E] block">Due Today</span>
                    <span className="font-semibold text-[#10B981]">₹0</span>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowPremiumPreRegModal(false)}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#1677FF] text-[#F2F7FF] font-['Cinzel'] font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              {/* Single Founding Member ₹99 Plan Card */}
              <div className="rounded-xl bg-[#061225] border border-[#2D225A] p-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider text-[#C084FC] block font-semibold">
                      {FOUNDING_MEMBER_PLAN.name}
                    </span>
                    <span className="text-2xl font-['Cinzel'] font-black text-[#FBBF24] tabular-nums">
                      ₹{FOUNDING_MEMBER_PLAN.priceInr}{' '}
                      <span className="text-xs font-sans font-normal text-[#94A8C7]">
                        {FOUNDING_MEMBER_PLAN.cadenceLabel}
                      </span>
                    </span>
                  </div>
                  <span className="text-[11px] text-[#10B981] font-medium">Due today: ₹0</span>
                </div>

                <ul className="space-y-1.5 pt-2 border-t border-[#1E3A63]/80 text-xs text-[#CBD5E1]">
                  {FOUNDING_MEMBER_PLAN.benefits.map(benefit => (
                    <li key={benefit} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Free Guarantee Notice */}
              <div className="rounded-xl bg-[#7C3AED]/10 border border-[#A855F7]/35 p-3.5 text-xs text-[#CBD5E1] space-y-1">
                <p className="font-semibold text-[#F2F7FF] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                  100% Free Pre-Registration Guarantee
                </p>
                <p className="text-[#94A8C7] leading-relaxed">
                  No card details or Gold are charged today. Paid activation opens only when official launch begins.
                </p>
              </div>

              {/* Terms Checkbox */}
              <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={e => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 rounded border-[#1E3A63] bg-[#061225] text-[#F59E0B] focus:ring-[#F59E0B] cursor-pointer"
                />
                <span>
                  I confirm my free pre-registration for <strong>{FOUNDING_MEMBER_PLAN.name} (₹{FOUNDING_MEMBER_PLAN.priceInr})</strong> with ₹0 charged today.
                </span>
              </label>

              {errorMsg && (
                <div className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/45 px-3.5 py-2.5 text-xs text-[#FDA4AF]">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPremiumPreRegModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#0A1930] border border-[#1E3A63] text-xs font-semibold text-[#94A8C7] hover:text-[#F2F7FF] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-[#061225] font-['Cinzel'] font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  Confirm Free Pre-Registration
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </RpgModalWrapper>
  );
};
