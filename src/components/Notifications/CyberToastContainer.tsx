import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { Award, Coins, Crown, Sparkles, X, Zap } from 'lucide-react';
import { useGame } from '../../context/GameContext';
import type { CyberToastRarity } from '../../types/game';
import { ActiveCyberToast, subscribeCyberToasts } from '../../utils/cyberToastBus';
import { LQ_EASE } from '../Motion/RpgMotionPrimitives';

const RARITY_STYLES: Record<
  CyberToastRarity,
  {
    border: string;
    bg: string;
    accentText: string;
    barClass: string;
    iconBg: string;
    shadow: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  common: {
    border: 'border-[#00D9FF]/55',
    bg: 'bg-gradient-to-br from-[#0A1633]/96 via-[#081229]/96 to-[#050B1C]/98',
    accentText: 'text-[#38D9F5]',
    barClass: 'bg-gradient-to-r from-[#1677FF] to-[#00D9FF]',
    iconBg: 'bg-[#1677FF]/20 border-[#00D9FF]/50 text-[#00D9FF]',
    shadow: 'shadow-[0_14px_38px_-10px_rgba(0,217,255,0.35)]',
    Icon: Zap,
  },
  rare: {
    border: 'border-[#A855F7]/70',
    bg: 'bg-gradient-to-br from-[#181038]/96 via-[#0C1430]/96 to-[#070B1E]/98',
    accentText: 'text-[#C084FC]',
    barClass: 'bg-gradient-to-r from-[#A855F7] via-[#1677FF] to-[#00D9FF]',
    iconBg: 'bg-[#A855F7]/20 border-[#A855F7]/60 text-[#C084FC]',
    shadow: 'shadow-[0_16px_42px_-10px_rgba(168,85,247,0.45)]',
    Icon: Sparkles,
  },
  epic: {
    border: 'border-[#EC4899]/70',
    bg: 'bg-gradient-to-br from-[#230E3A]/96 via-[#111334]/96 to-[#080B1D]/98',
    accentText: 'text-[#F472B6]',
    barClass: 'bg-gradient-to-r from-[#EC4899] via-[#A855F7] to-[#00D9FF]',
    iconBg: 'bg-[#EC4899]/20 border-[#EC4899]/60 text-[#F472B6]',
    shadow: 'shadow-[0_16px_44px_-8px_rgba(236,72,153,0.48)]',
    Icon: Award,
  },
  legendary: {
    border: 'border-[#FBBF24]/80',
    bg: 'bg-gradient-to-br from-[#261A08]/96 via-[#160F2E]/96 to-[#090B1A]/98',
    accentText: 'text-[#FFD978]',
    barClass: 'bg-gradient-to-r from-[#F59E0B] via-[#FFD978] to-[#A855F7]',
    iconBg: 'bg-[#F59E0B]/20 border-[#FBBF24]/70 text-[#FFD978]',
    shadow: 'shadow-[0_18px_48px_-8px_rgba(251,191,36,0.45)]',
    Icon: Crown,
  },
  levelup: {
    border: 'border-[#FFD978]/85',
    bg: 'bg-gradient-to-br from-[#24133D]/98 via-[#11183A]/98 to-[#070B1C]/98',
    accentText: 'text-[#FFD978]',
    barClass: 'bg-gradient-to-r from-[#FFD978] via-[#A855F7] to-[#00D9FF]',
    iconBg: 'bg-gradient-to-br from-[#F59E0B]/30 to-[#A855F7]/30 border-[#FFD978]/80 text-[#FFD978]',
    shadow: 'shadow-[0_20px_54px_-8px_rgba(168,85,247,0.58),0_0_30px_-10px_rgba(251,191,36,0.45)]',
    Icon: Crown,
  },
};

const CyberToastItem: React.FC<{
  toast: ActiveCyberToast;
  onDismiss: (id: string) => void;
  onNavigate?: (tab: string) => void;
}> = ({ toast, onDismiss, onNavigate }) => {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const xpBadgeRef = useRef<HTMLSpanElement | null>(null);
  const style = RARITY_STYLES[toast.rarity] || RARITY_STYLES.common;
  const Icon = style.Icon;
  const isSpecial = toast.rarity === 'levelup' || toast.rarity === 'legendary' || toast.rarity === 'epic';

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, toast.durationMs);
    return () => window.clearTimeout(timer);
  }, [paused, toast.id, toast.durationMs, onDismiss]);

  useEffect(() => {
    if (prefersReduced || !cardRef.current) return;
    const ctx = gsap.context(() => {
      if (isSpecial) {
        gsap.fromTo(
          cardRef.current,
          { boxShadow: '0 0 0 rgba(168,85,247,0)' },
          {
            boxShadow: '0 0 32px rgba(168,85,247,0.45)',
            duration: 0.45,
            yoyo: true,
            repeat: 1,
            ease: 'power2.out',
          }
        );
      }
      if (xpBadgeRef.current) {
        gsap.fromTo(
          xpBadgeRef.current,
          { scale: 0.7, y: 6, opacity: 0 },
          { scale: 1, y: 0, opacity: 1, duration: 0.4, delay: 0.12, ease: 'back.out(1.8)' }
        );
      }
    }, cardRef);
    return () => ctx.revert();
  }, [isSpecial, prefersReduced]);

  return (
    <motion.div
      layout
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, x: 42, scale: 0.94 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 28, scale: 0.95 }}
      transition={{ duration: 0.24, ease: LQ_EASE }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      ref={cardRef}
      className={`pointer-events-auto relative w-full max-w-sm rounded-2xl border backdrop-blur-xl overflow-hidden ${style.border} ${style.bg} ${style.shadow}`}
    >
      {/* Subtle Nitro Holographic Sweep on Special Popups */}
      {isSpecial && !prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(168,85,247,0.22),transparent_55%),radial-gradient(circle_at_90%_85%,rgba(0,217,255,0.16),transparent_55%)]"
        />
      )}

      <div className="relative z-10 p-3.5 flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${style.iconBg} ${
            isSpecial && !prefersReduced ? 'nitro-rarity-pulse' : ''
          }`}
        >
          <Icon className="w-5 h-5" />
        </div>

        <div
          className={`min-w-0 flex-1 ${toast.navigateTab ? 'cursor-pointer' : ''}`}
          onClick={() => {
            if (toast.navigateTab && onNavigate) {
              onNavigate(toast.navigateTab);
              onDismiss(toast.id);
            }
          }}
        >
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider">
            <span className={`font-bold ${style.accentText}`}>
              {toast.badgeText ||
                (toast.rarity === 'levelup'
                  ? 'Level Up!'
                  : toast.rarity === 'legendary'
                  ? 'Legendary Honor'
                  : toast.rarity === 'epic'
                  ? 'Epic Reward'
                  : toast.rarity === 'rare'
                  ? 'Rare Unlock'
                  : 'System Alert')}
            </span>
            {toast.xpAmount && toast.xpAmount > 0 && (
              <span
                ref={xpBadgeRef}
                className="ml-auto font-bold text-[#00D9FF] bg-[#061225]/90 border border-[#00D9FF]/45 px-1.5 py-0.5 rounded tabular-nums"
              >
                +{toast.xpAmount.toLocaleString()} XP
              </span>
            )}
            {toast.goldAmount && toast.goldAmount > 0 && (
              <span className="font-bold text-[#FBBF24] bg-[#061225]/90 border border-[#F59E0B]/45 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 tabular-nums">
                <Coins className="w-2.5 h-2.5" />+{toast.goldAmount.toLocaleString()}
              </span>
            )}
          </div>
          <p className="text-xs font-['Cinzel'] font-bold text-[#F2F7FF] mt-0.5 truncate">
            {toast.title}
          </p>
          <p className="text-[11px] text-[#94A8C7] mt-0.5 line-clamp-2 leading-snug">
            {toast.message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification popup"
          className="p-1 rounded-lg text-[#647A9E] hover:text-[#F2F7FF] hover:bg-white/5 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Animated Auto-Dismiss Progress Beam */}
      {!prefersReduced && (
        <div className="h-[2.5px] w-full bg-[#050814]">
          <motion.div
            initial={{ scaleX: 1 }}
            animate={{ scaleX: paused ? undefined : 0 }}
            transition={{ duration: toast.durationMs / 1000, ease: 'linear' }}
            className={`h-full w-full origin-left ${style.barClass}`}
          />
        </div>
      )}
    </motion.div>
  );
};

export const CyberToastContainer: React.FC = () => {
  const { setActiveTab } = useGame();
  const [toasts, setToasts] = useState<ActiveCyberToast[]>([]);

  useEffect(() => {
    return subscribeCyberToasts(newToast => {
      setToasts(prev => [newToast, ...prev.filter(t => t.id !== newToast.id)].slice(0, 4));
    });
  }, []);

  const dismiss = React.useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <div
      aria-live="polite"
      aria-label="Live reward and level-up notifications"
      className="fixed bottom-4 right-4 z-[60] flex flex-col-reverse gap-2.5 w-[calc(100vw-2rem)] sm:w-96 pointer-events-none"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map(t => (
          <CyberToastItem
            key={t.id}
            toast={t}
            onDismiss={dismiss}
            onNavigate={tab => setActiveTab(tab)}
          />
        ))}
      </AnimatePresence>
    </div>
  );
};
