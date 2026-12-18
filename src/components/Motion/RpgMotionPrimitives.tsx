import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { AtmosphereParticlesCanvas } from '../Dashboard/AtmosphereParticlesCanvas';

export const LQ_EASE = [0.16, 1, 0.3, 1] as const;

interface AetheriaAtmosphericBackdropProps {
  primaryRgb?: string;
  secondaryRgb?: string;
}

/**
 * Restrained Black Neon Atmospheric Layer:
 * Fine sci-fi grid texture with ultra-subtle ambient cyan edge illumination.
 */
export const AetheriaAtmosphericBackdrop: React.FC<AetheriaAtmosphericBackdropProps> = ({
  primaryRgb = '59, 130, 246',
  secondaryRgb = '139, 92, 246',
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
    >
      {/* Subtle Futuristic Grid Texture */}
      <div
        className="absolute inset-0 cyber-grid-backdrop opacity-[0.16]"
        style={{
          maskImage: 'radial-gradient(ellipse 80% 70% at 50% 20%, #000 5%, transparent 80%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 80% 70% at 50% 20%, #000 5%, transparent 80%)',
        }}
      />

      {/* Primary Feature Ambient Glow */}
      <div
        className={`absolute -top-44 left-1/4 w-[60vw] max-w-[820px] h-[48vh] rounded-full blur-[140px] transition-colors duration-700 ${
          prefersReduced ? '' : 'lq-aurora-drift'
        }`}
        style={{
          background: `radial-gradient(circle at 50% 50%, rgba(${primaryRgb}, 0.12) 0%, rgba(${primaryRgb}, 0.04) 48%, transparent 76%)`,
        }}
      />

      {/* Secondary Edge Glow */}
      <div
        className={`absolute top-1/3 -right-28 w-[46vw] max-w-[620px] h-[44vh] rounded-full blur-[140px] transition-colors duration-700 ${
          prefersReduced ? '' : 'lq-aurora-drift-slow'
        }`}
        style={{
          background: `radial-gradient(circle at 50% 50%, rgba(${secondaryRgb}, 0.08) 0%, rgba(${secondaryRgb}, 0.03) 52%, transparent 76%)`,
        }}
      />

      {/* Subtle Telemetry Dust */}
      {!prefersReduced && (
        <div className="absolute inset-0 opacity-25">
          <AtmosphereParticlesCanvas qualityMode="eco" reducedMotion={false} />
        </div>
      )}
    </div>
  );
};

interface CyberRouteProgressBarProps {
  routeKey: string;
}

export const CyberRouteProgressBar: React.FC<CyberRouteProgressBarProps> = ({ routeKey }) => {
  const prefersReduced = useReducedMotion();
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = barRef.current;
    if (!el || prefersReduced) return;
    const ctx = gsap.context(() => {
      gsap.killTweensOf(el);
      gsap.fromTo(
        el,
        { scaleX: 0.08, opacity: 1 },
        {
          scaleX: 1,
          opacity: 0,
          duration: 0.35,
          ease: 'power3.out',
        }
      );
    }, barRef);
    return () => ctx.revert();
  }, [routeKey, prefersReduced]);

  if (prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-50 h-[2px] pointer-events-none overflow-hidden"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left opacity-0"
        style={{
          background: 'linear-gradient(90deg, var(--lq-accent, #3B82F6), var(--lq-accent-secondary, #8B5CF6), #F59E0B)',
        }}
      />
    </div>
  );
};

interface RpgPageTransitionProps {
  routeKey: string;
  children: React.ReactNode;
}

export const RpgPageTransition: React.FC<RpgPageTransitionProps> = ({
  routeKey,
  children,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div key={routeKey}>{children}</div>;
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={routeKey}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.18, ease: LQ_EASE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

interface RpgSubTabTransitionProps {
  tabKey: string;
  children: React.ReactNode;
  className?: string;
}

export const RpgSubTabTransition: React.FC<RpgSubTabTransitionProps> = ({
  tabKey,
  children,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={tabKey}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.15, ease: LQ_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

interface RpgScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}

export const RpgScrollReveal: React.FC<RpgScrollRevealProps> = ({
  children,
  className = '',
  delay = 0,
  yOffset = 12,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.32, delay, ease: LQ_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface RpgStaggerGridProps {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
}

export const RpgStaggerGrid: React.FC<RpgStaggerGridProps> = ({
  children,
  className = '',
  stagger = 0.035,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface RpgStaggerItemProps {
  children: React.ReactNode;
  className?: string;
}

export const RpgStaggerItem: React.FC<RpgStaggerItemProps> = ({
  children,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.24, ease: LQ_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface AnimatedProgressBarProps {
  percentage: number;
  className?: string;
  barClassName?: string;
  barStyle?: React.CSSProperties;
  shimmer?: boolean;
  delay?: number;
  glowTip?: boolean;
}

export const AnimatedProgressBar: React.FC<AnimatedProgressBarProps> = ({
  percentage,
  className = 'w-full h-2.5 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden',
  barClassName = 'bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]',
  barStyle,
  shimmer = true,
  delay = 0.05,
  glowTip = false,
}) => {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percentage) ? percentage : 0));
  const targetScale = clamped / 100;
  const barWrapperRef = useRef<HTMLDivElement | null>(null);
  const prevPctRef = useRef(clamped);

  useEffect(() => {
    if (prefersReduced) {
      prevPctRef.current = clamped;
      return;
    }
    if (clamped > prevPctRef.current && barWrapperRef.current) {
      const ctx = gsap.context(() => {
        gsap.fromTo(
          barWrapperRef.current,
          { filter: 'brightness(1.25)' },
          { filter: 'brightness(1)', duration: 0.45, ease: 'power2.out' }
        );
      }, barWrapperRef);
      prevPctRef.current = clamped;
      return () => ctx.revert();
    }
    prevPctRef.current = clamped;
  }, [clamped, prefersReduced]);

  if (prefersReduced) {
    return (
      <div className={className}>
        <div
          className={`h-full w-full origin-left rounded-full ${barClassName}`}
          style={{ ...barStyle, transform: `scaleX(${targetScale})` }}
        />
      </div>
    );
  }

  return (
    <div ref={barWrapperRef} className={`relative ${className}`}>
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: targetScale }}
        transition={{ duration: 0.55, delay, ease: LQ_EASE }}
        className={`relative h-full w-full origin-left rounded-full ${shimmer ? 'lq-shimmer-bar' : ''} ${barClassName}`}
        style={barStyle}
      />
      {glowTip && clamped > 3 && clamped < 100 && (
        <span
          aria-hidden="true"
          className="cyber-xp-spark pointer-events-none absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#F5F7FA] shadow-[0_0_8px_rgba(0,229,255,0.85)]"
          style={{ left: `calc(${clamped}% - 3px)` }}
        />
      )}
    </div>
  );
};

interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  className?: string;
  format?: (n: number) => string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  durationMs = 550,
  className = '',
  format = n => Math.round(n).toLocaleString(),
}) => {
  const prefersReduced = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef(0);

  useEffect(() => {
    if (prefersReduced) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }

    const startValue = prevValueRef.current;
    const diff = value - startValue;
    if (diff === 0) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const current = startValue + diff * eased;
      setDisplayValue(current);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevValueRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, prefersReduced]);

  return <span className={`tabular-nums ${className}`}>{format(displayValue)}</span>;
};

interface RpgModalWrapperProps {
  isOpen: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  zIndexClass?: string;
  backdropClassName?: string;
  panelClassName?: string;
}

export const RpgModalWrapper: React.FC<RpgModalWrapperProps> = ({
  isOpen,
  onClose,
  children,
  zIndexClass = 'z-50',
  backdropClassName = 'bg-[#050609]/85 backdrop-blur-md',
  panelClassName = 'w-full max-w-lg',
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16, ease: LQ_EASE }}
          onClick={e => {
            if (onClose && e.target === e.currentTarget) {
              onClose();
            }
          }}
          className={`fixed inset-0 ${zIndexClass} ${backdropClassName} flex items-center justify-center p-4 overflow-y-auto`}
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: LQ_EASE }}
            className={panelClassName}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface RpgDropdownProps {
  isOpen: boolean;
  children: React.ReactNode;
  className?: string;
}

export const RpgDropdown: React.FC<RpgDropdownProps> = ({
  isOpen,
  children,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.16, ease: LQ_EASE }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
