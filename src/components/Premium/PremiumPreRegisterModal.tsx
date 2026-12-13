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
      <div className="rounded-2xl border border-[#FFB547]/45 bg-[#0B1018] text-[#F5F7FA] shadow-[0_24px_64px_rgba(5,6,9,0.92)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#1C2935] bg-[#111A24] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFB547]/15 border border-[#FFB547]/50 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-[#FFB547]" />
            </div>
            <div>
              <h2 className="font-['Space_Grotesk'] font-black text-base sm:text-lg tracking-wide text-[#F5F7FA]">
                {FOUNDING_MEMBER_PLAN.name}
              </h2>
              <p className="text-xs text-[#A3AFBF]">
                Free Launch Reservation · Account: {user.username}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPremiumPreRegModal(false)}
            className="p-1.5 rounded-lg text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-[#15202B] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {confirmedNow || isAlreadyRegistered ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#A3FF12]/12 border border-[#A3FF12]/45 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#A3FF12] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                    You Are Pre-Registered as a LIFEQUEST Founding Member
                  </p>
                  <p className="text-xs text-[#A3AFBF] leading-relaxed">
                    Your Founding Member reservation is saved to your account. Zero Gold and zero money were charged today.
                  </p>
                </div>
              </div>

              {myPremiumPreReg && (
                <div className="rounded-xl bg-[#050609] border border-[#1C2935] p-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#687586] block">Plan</span>
                    <span className="font-semibold text-[#F5F7FA]">
                      {myPremiumPreReg.countryName || FOUNDING_MEMBER_PLAN.name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#687586] block">Reserved Price</span>
                    <span className="font-semibold text-[#FFB547] tabular-nums">
                      {formatCurrencyFromMinor({
                        amountMinor: myPremiumPreReg.displayedAmountMinor,
                        currencyCode: myPremiumPreReg.displayCurrency,
                        minorUnitMultiplier: myPremiumPreReg.minorUnitMultiplier,
                      })}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#687586] block">Status</span>
                    <span className="font-semibold text-[#A3FF12] uppercase">
                      {myPremiumPreReg.status === 'converted_to_paid' ? 'Active' : 'Reserved'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#687586] block">Due Today</span>
                    <span className="font-semibold text-[#A3FF12]">₹0</span>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowPremiumPreRegModal(false)}
                className="w-full py-3 rounded-xl bg-[#00E5FF] text-[#050609] font-['Space_Grotesk'] font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              {/* Single Founding Member ₹99 Plan Card */}
              <div className="rounded-xl bg-[#050609] border border-[#1C2935] p-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider text-[#00E5FF] block font-semibold">
                      {FOUNDING_MEMBER_PLAN.name}
                    </span>
                    <span className="text-2xl font-['Space_Grotesk'] font-black text-[#FFB547] tabular-nums">
                      ₹{FOUNDING_MEMBER_PLAN.priceInr}{' '}
                      <span className="text-xs font-sans font-normal text-[#A3AFBF]">
                        {FOUNDING_MEMBER_PLAN.cadenceLabel}
                      </span>
                    </span>
                  </div>
                  <span className="text-[11px] text-[#A3FF12] font-medium">Due today: ₹0</span>
                </div>

                <ul className="space-y-1.5 pt-2 border-t border-[#1C2935] text-xs text-[#F5F7FA]">
                  {FOUNDING_MEMBER_PLAN.benefits.map(benefit => (
                    <li key={benefit} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#FFB547] shrink-0" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Free Guarantee Notice */}
              <div className="rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF]/35 p-3.5 text-xs text-[#F5F7FA] space-y-1">
                <p className="font-semibold text-[#F5F7FA] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#A3FF12] shrink-0" />
                  100% Free Pre-Registration Guarantee
                </p>
                <p className="text-[#A3AFBF] leading-relaxed">
                  No card details or Gold are charged today. Paid activation opens only when official launch begins.
                </p>
              </div>

              {/* Terms Checkbox */}
              <label className="flex items-start gap-2.5 text-xs text-[#F5F7FA] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={e => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 rounded border-[#1C2935] bg-[#050609] text-[#FFB547] focus:ring-[#FFB547] cursor-pointer"
                />
                <span>
                  I confirm my free pre-registration for <strong>{FOUNDING_MEMBER_PLAN.name} (₹{FOUNDING_MEMBER_PLAN.priceInr})</strong> with ₹0 charged today.
                </span>
              </label>

              {errorMsg && (
                <div className="rounded-xl bg-[#FF5263]/12 border border-[#FF5263]/45 px-3.5 py-2.5 text-xs text-[#FF5263]">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPremiumPreRegModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs font-semibold text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-[#FFB547] hover:brightness-110 disabled:opacity-60 text-[#050609] font-['Space_Grotesk'] font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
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
