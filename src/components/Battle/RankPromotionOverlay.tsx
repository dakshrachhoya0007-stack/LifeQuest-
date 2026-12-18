import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowRight, Crown, Shield, Sparkles, X } from 'lucide-react';
import type { CompetitiveRankTier } from '../../types/game';
import { getCompetitiveRankDef, resolveCompetitiveRank } from '../../data/battleData';
import { RankTierBadge } from './RankTierBadge';

export interface RankPromotionDetails {
  categoryLabel: string;
  rankBefore: CompetitiveRankTier;
  rankAfter: CompetitiveRankTier;
  pointsAfter: number;
  baseDelta: number;
  performanceBonus: number;
  fairPlayBonus: number;
  totalDelta: number;
  protectionMatches: number;
}

interface RankPromotionOverlayProps {
  promotion: RankPromotionDetails | null;
  onClose: () => void;
}

export const RankPromotionOverlay: React.FC<RankPromotionOverlayProps> = ({
  promotion,
  onClose,
}) => {
  const prefersReduced = useReducedMotion();
  if (!promotion) return null;

  const afterDef = getCompetitiveRankDef(promotion.rankAfter);
  const resolved = resolveCompetitiveRank(promotion.pointsAfter);

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Competitive Rank Promotion"
        className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#07090F]/90 backdrop-blur-md"
      >
        <motion.div
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-md rounded-2xl bg-[#0D111A] border-2 p-6 space-y-5 overflow-hidden shadow-2xl"
          style={{
            borderColor: afterDef.accentHex,
            boxShadow: `0 0 60px -12px ${afterDef.glowHex}88`,
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 inset-x-0 h-48 opacity-40 blur-2xl"
            style={{
              background: `radial-gradient(circle, ${afterDef.glowHex}, transparent 70%)`,
            }}
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close promotion celebration"
            className="absolute top-3.5 right-3.5 p-2 rounded-lg bg-[#131926] border border-[#222B3B] text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative text-center space-y-2 pt-2">
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase tracking-widest border"
              style={{
                color: afterDef.accentHex,
                borderColor: `${afterDef.accentHex}66`,
                backgroundColor: `${afterDef.accentHex}1A`,
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Rank Promotion · {promotion.categoryLabel}
            </div>

            <motion.div
              initial={prefersReduced ? undefined : { scale: 0.7, rotate: -10 }}
              animate={prefersReduced ? undefined : { scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 16, delay: 0.08 }}
              className="mx-auto w-20 h-20 rounded-2xl border-2 flex items-center justify-center mt-2"
              style={{
                color: afterDef.accentHex,
                borderColor: afterDef.accentHex,
                background: `radial-gradient(circle at 30% 25%, ${afterDef.glowHex}45, #07090F 75%)`,
                boxShadow: `0 0 32px -4px ${afterDef.glowHex}99`,
              }}
            >
              <Crown className="w-10 h-10" />
            </motion.div>

            <h3 className="font-['Space_Grotesk'] font-black text-2xl text-[#F8FAFC] pt-1">
              Promoted to {promotion.rankAfter}!
            </h3>

            <div className="flex items-center justify-center gap-2 pt-1">
              <RankTierBadge rankTier={promotion.rankBefore} size="xs" showPointsLabel={false} />
              <ArrowRight className="w-4 h-4 text-[#CBD5E1]" />
              <RankTierBadge
                rankTier={promotion.rankAfter}
                battlePoints={promotion.pointsAfter}
                size="sm"
              />
            </div>
          </div>

          {/* Match Battle Points Breakdown */}
          <div className="relative p-4 rounded-xl bg-[#131926] border border-[#222B3B] space-y-2 text-xs">
            <div className="flex items-center justify-between text-[#CBD5E1]">
              <span>Match Outcome Base</span>
              <span className="font-mono font-bold text-[#F8FAFC] tabular-nums">
                {promotion.baseDelta >= 0 ? `+${promotion.baseDelta}` : promotion.baseDelta} BP
              </span>
            </div>
            <div className="flex items-center justify-between text-[#CBD5E1]">
              <span>Performance Bonus</span>
              <span className="font-mono font-bold text-[#FBBF24] tabular-nums">
                +{promotion.performanceBonus} BP
              </span>
            </div>
            <div className="flex items-center justify-between text-[#CBD5E1]">
              <span>Fair-Play Verification Bonus</span>
              <span className="font-mono font-bold text-[#10B981] tabular-nums">
                +{promotion.fairPlayBonus} BP
              </span>
            </div>
            <div className="pt-2 border-t border-[#222B3B] flex items-center justify-between font-bold">
              <span className="text-[#F8FAFC]">Total Match Gain</span>
              <span className="font-mono tabular-nums" style={{ color: afterDef.accentHex }}>
                +{promotion.totalDelta} BP ({resolved.points} BP total)
              </span>
            </div>
          </div>

          {promotion.protectionMatches > 0 && (
            <div className="relative px-3.5 py-2.5 rounded-xl bg-[#3B82F6]/10 border border-[#3B82F6]/40 text-xs text-[#60A5FA] flex items-center gap-2">
              <Shield className="w-4 h-4 shrink-0" />
              <span>
                Demotion Shield Activated: Protected for your next {promotion.protectionMatches} ranked match(es).
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="relative w-full min-h-[44px] rounded-xl font-['Space_Grotesk'] font-bold text-xs uppercase tracking-wider text-[#07090F] cursor-pointer hover:brightness-110"
            style={{
              background: `linear-gradient(90deg, ${afterDef.accentHex}, ${afterDef.glowHex})`,
            }}
          >
            Continue Competing
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
