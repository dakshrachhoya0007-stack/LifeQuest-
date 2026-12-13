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
    border: 'border-[#00E5FF]/55',
    bg: 'bg-gradient-to-br from-[#0B1018]/96 via-[#0B1018]/96 to-[#050609]/98',
    accentText: 'text-[#00E5FF]',
    barClass: 'bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]',
    iconBg: 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]',
    shadow: 'shadow-[0_14px_38px_-10px_rgba(0,229,255,0.28)]',
    Icon: Zap,
  },
  rare: {
    border: 'border-[#00E5FF]/70',
    bg: 'bg-gradient-to-br from-[#15202B]/96 via-[#111A24]/96 to-[#0B1018]/98',
    accentText: 'text-[#00E5FF]',
    barClass: 'bg-gradient-to-r from-[#00E5FF] via-[#00E5FF] to-[#A3FF12]',
    iconBg: 'bg-[#00E5FF]/15 border-[#00E5FF]/60 text-[#00E5FF]',
    shadow: 'shadow-[0_16px_42px_-10px_rgba(0,229,255,0.35)]',
    Icon: Sparkles,
  },
  epic: {
    border: 'border-[#FF3CAC]/70',
    bg: 'bg-gradient-to-br from-[#1F1222]/96 via-[#111A24]/96 to-[#0B1018]/98',
    accentText: 'text-[#FF3CAC]',
    barClass: 'bg-gradient-to-r from-[#FF3CAC] via-[#00E5FF] to-[#A3FF12]',
    iconBg: 'bg-[#FF3CAC]/15 border-[#FF3CAC]/60 text-[#FF3CAC]',
    shadow: 'shadow-[0_16px_44px_-8px_rgba(255,60,172,0.38)]',
    Icon: Award,
  },
  legendary: {
    border: 'border-[#FFB547]/80',
    bg: 'bg-gradient-to-br from-[#1F180B]/96 via-[#111A24]/96 to-[#050609]/98',
    accentText: 'text-[#FFB547]',
    barClass: 'bg-gradient-to-r from-[#FFB547] via-[#FF3CAC] to-[#00E5FF]',
    iconBg: 'bg-[#FFB547]/15 border-[#FFB547]/70 text-[#FFB547]',
    shadow: 'shadow-[0_18px_48px_-8px_rgba(255,181,71,0.38)]',
    Icon: Crown,
  },
  levelup: {
    border: 'border-[#FFB547]/85',
    bg: 'bg-gradient-to-br from-[#111A24]/98 via-[#0B1018]/98 to-[#050609]/98',
    accentText: 'text-[#FFB547]',
    barClass: 'bg-gradient-to-r from-[#FFB547] via-[#00E5FF] to-[#A3FF12]',
    iconBg: 'bg-gradient-to-br from-[#FFB547]/25 to-[#00E5FF]/25 border-[#FFB547]/80 text-[#FFB547]',
    shadow: 'shadow-[0_20px_54px_-8px_rgba(0,229,255,0.42),0_0_30px_-10px_rgba(255,181,71,0.35)]',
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
          { boxShadow: '0 0 0 rgba(0,229,255,0)' },
          {
            boxShadow: '0 0 32px rgba(0,229,255,0.35)',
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
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(255,60,172,0.18),transparent_55%),radial-gradient(circle_at_90%_85%,rgba(0,229,255,0.16),transparent_55%)]"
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
                className="ml-auto font-bold text-[#00E5FF] bg-[#050609]/90 border border-[#00E5FF]/45 px-1.5 py-0.5 rounded tabular-nums"
              >
                +{toast.xpAmount.toLocaleString()} XP
              </span>
            )}
            {toast.goldAmount && toast.goldAmount > 0 && (
              <span className="font-bold text-[#FFB547] bg-[#050609]/90 border border-[#FFB547]/45 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 tabular-nums">
                <Coins className="w-2.5 h-2.5" />+{toast.goldAmount.toLocaleString()}
              </span>
            )}
          </div>
          <p className="text-xs font-['Space_Grotesk'] font-bold text-[#F5F7FA] mt-0.5 truncate">
            {toast.title}
          </p>
          <p className="text-[11px] text-[#A3AFBF] mt-0.5 line-clamp-2 leading-snug">
            {toast.message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification popup"
          className="p-1 rounded-lg text-[#687586] hover:text-[#F5F7FA] hover:bg-white/5 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Animated Auto-Dismiss Progress Beam */}
      {!prefersReduced && (
        <div className="h-[2.5px] w-full bg-[#050609]">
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
