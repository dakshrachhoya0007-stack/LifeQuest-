import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ChevronRight,
  Coins,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Minus,
  Plus,
  Shield,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { AetheriaTab, ItemRarity, QuestStatus } from '../data/aetheriaTypes';

export const STAT_COLORS: Record<string, string> = {
  strength: '#F43F5E',
  endurance: '#38BDF8',
  vitality: '#34D399',
  discipline: '#A78BFA',
  wisdom: '#FBBF24',
};

export const RARITY_COLORS: Record<ItemRarity, { border: string; text: string; bg: string; label: string }> = {
  common: {
    border: 'border-[#94A3B8]/40',
    text: 'text-[#CBD5E1]',
    bg: 'bg-[#94A3B8]/10',
    label: 'Common',
  },
  rare: {
    border: 'border-[#38BDF8]/60',
    text: 'text-[#38BDF8]',
    bg: 'bg-[#38BDF8]/12',
    label: 'Rare',
  },
  epic: {
    border: 'border-[#A78BFA]/70',
    text: 'text-[#C4B5FD]',
    bg: 'bg-[#8B5CF6]/15',
    label: 'Epic',
  },
  legendary: {
    border: 'border-[#FBBF24]/80',
    text: 'text-[#FDE68A]',
    bg: 'bg-[#FBBF24]/15',
    label: 'Legendary',
  },
};

/* ---------------- BUTTONS ---------------- */
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  leftIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const PrimaryButton: React.FC<ButtonProps> = ({
  children,
  className = '',
  loading = false,
  loadingText = 'Summoning...',
  leftIcon,
  fullWidth = true,
  disabled,
  ...rest
}) => (
  <button
    type="button"
    disabled={disabled || loading}
    className={`min-h-[52px] px-5 rounded-[16px] font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all duration-200 active:scale-[0.96] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer border border-white/10 shadow-[0_8px_28px_rgba(139,92,246,0.35)] hover:shadow-[0_10px_34px_rgba(139,92,246,0.52)] ${
      fullWidth ? 'w-full' : ''
    } ${className}`}
    style={{ background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)' }}
    {...rest}
  >
    {loading ? (
      <>
        <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
        <span>{loadingText}</span>
      </>
    ) : (
      <>
        {leftIcon}
        <span>{children}</span>
      </>
    )}
  </button>
);

export const SecondaryButton: React.FC<ButtonProps> = ({
  children,
  className = '',
  leftIcon,
  fullWidth = false,
  ...rest
}) => (
  <button
    type="button"
    className={`min-h-[48px] px-5 rounded-[16px] font-rajdhani font-bold uppercase tracking-[0.08em] text-[14px] text-[#F5F3FF] bg-[#1A0F2E]/90 border border-[#A78BFA]/40 hover:border-[#A78BFA]/75 hover:bg-[#241540] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all duration-200 active:scale-[0.96] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
      fullWidth ? 'w-full' : ''
    } ${className}`}
    {...rest}
  >
    {leftIcon}
    <span>{children}</span>
  </button>
);

export const GhostButton: React.FC<ButtonProps> = ({
  children,
  className = '',
  leftIcon,
  ...rest
}) => (
  <button
    type="button"
    className={`min-h-[44px] px-3.5 rounded-[14px] font-medium text-[13px] text-[#B8A9D9] hover:text-[#F5F3FF] hover:bg-white/5 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-200 active:scale-[0.96] disabled:opacity-45 cursor-pointer ${className}`}
    {...rest}
  >
    {leftIcon}
    <span>{children}</span>
  </button>
);

export const DangerButton: React.FC<ButtonProps> = ({
  children,
  className = '',
  leftIcon,
  fullWidth = false,
  ...rest
}) => (
  <button
    type="button"
    className={`min-h-[48px] px-5 rounded-[16px] font-rajdhani font-bold uppercase tracking-[0.08em] text-[14px] text-white bg-[#F43F5E]/90 hover:bg-[#F43F5E] border border-[#FDA4AF]/30 shadow-[0_8px_24px_rgba(244,63,94,0.28)] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all duration-200 active:scale-[0.96] disabled:opacity-45 cursor-pointer ${
      fullWidth ? 'w-full' : ''
    } ${className}`}
    {...rest}
  >
    {leftIcon}
    <span>{children}</span>
  </button>
);

export const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  children,
  className = '',
  ...rest
}) => (
  <button
    type="button"
    className={`min-w-[44px] min-h-[44px] rounded-[14px] inline-flex items-center justify-center text-[#B8A9D9] hover:text-[#F5F3FF] bg-[#1A0F2E]/80 border border-[#A78BFA]/20 hover:border-[#A78BFA]/45 transition-all duration-200 active:scale-[0.94] cursor-pointer ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export const FAB: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  children,
  className = '',
  ...rest
}) => (
  <button
    type="button"
    className={`w-14 h-14 rounded-full text-white flex items-center justify-center border border-white/25 shadow-[0_10px_28px_rgba(139,92,246,0.55)] transition-transform duration-200 active:scale-[0.93] hover:scale-[1.04] cursor-pointer ${className}`}
    style={{ background: 'linear-gradient(135deg, #A78BFA 0%, #8B5CF6 45%, #6D28D9 100%)' }}
    {...rest}
  >
    {children}
  </button>
);

/* ---------------- CARD ---------------- */
interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'highlighted' | 'locked';
  noPadding?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  noPadding = false,
  className = '',
  ...rest
}) => {
  const variantClass =
    variant === 'highlighted'
      ? 'aetheria-glass-glow'
      : variant === 'locked'
      ? 'bg-[#140B24]/80 border border-white/10 grayscale opacity-75'
      : 'aetheria-glass';

  return (
    <div
      className={`rounded-[20px] relative overflow-hidden transition-all duration-200 ${variantClass} ${
        noPadding ? '' : 'p-4'
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

/* ---------------- PROGRESS BAR ---------------- */
interface ProgressBarProps {
  value: number;
  max: number;
  leftLabel?: string;
  rightLabel?: string;
  fillGradient?: string;
  height?: number;
  shimmer?: boolean;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max,
  leftLabel,
  rightLabel,
  fillGradient = 'linear-gradient(90deg, #8B5CF6 0%, #C084FC 100%)',
  height = 10,
  shimmer = true,
}) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const [mountedWidth, setMountedWidth] = useState(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMountedWidth(pct));
    return () => cancelAnimationFrame(id);
  }, [pct]);

  return (
    <div className="w-full">
      {(leftLabel || rightLabel) && (
        <div className="flex items-center justify-between text-[12px] mb-1.5">
          <span className="text-[#B8A9D9] font-medium">{leftLabel}</span>
          <span className="text-[#F5F3FF] font-rajdhani font-bold tabular-nums">{rightLabel}</span>
        </div>
      )}
      <div
        className="w-full rounded-full bg-[#0B0615]/85 border border-white/10 overflow-hidden"
        style={{ height }}
        role="progressbar"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={Math.round(max)}
      >
        <div
          className={`h-full rounded-full relative transition-[width] duration-600 ease-out ${
            shimmer ? 'animate-bar-shimmer' : ''
          }`}
          style={{
            width: `${mountedWidth}%`,
            background: fillGradient,
          }}
        />
      </div>
    </div>
  );
};

/* ---------------- PROGRESS RING ---------------- */
interface ProgressRingProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  value,
  max,
  size = 80,
  strokeWidth = 7,
  color = '#8B5CF6',
  trackColor = 'rgba(167,139,250,0.16)',
  children,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const [mountedPct, setMountedPct] = useState(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMountedPct(pct));
    return () => cancelAnimationFrame(id);
  }, [pct]);

  const offset = circumference * (1 - mountedPct);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)',
            filter: `drop-shadow(0 0 6px ${color}66)`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
};

/* ---------------- STAT BAR ---------------- */
interface StatBarProps {
  icon: React.ReactNode;
  name: string;
  value: number;
  max?: number;
  color: string;
}

export const StatBar: React.FC<StatBarProps> = ({ icon, name, value, max = 30, color }) => {
  const pct = Math.min(100, Math.max(6, (value / max) * 100));
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setWidth(pct));
    return () => cancelAnimationFrame(id);
  }, [pct]);

  return (
    <div className="flex items-center gap-3 py-1">
      <div
        className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 border border-white/10"
        style={{ backgroundColor: `${color}1A`, color }}
      >
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[13px] font-medium text-[#F5F3FF] truncate">{name}</span>
          <span
            className="text-[13px] font-rajdhani font-bold tabular-nums"
            style={{ color }}
          >
            Lv.{value}
          </span>
        </div>
        <div className="h-2 rounded-full bg-[#0B0615]/85 border border-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-600 ease-out"
            style={{
              width: `${width}%`,
              backgroundColor: color,
              boxShadow: `0 0 10px ${color}66`,
            }}
          />
        </div>
      </div>
    </div>
  );
};

/* ---------------- BADGE / CHIP ---------------- */
interface BadgeChipProps {
  children: React.ReactNode;
  tone?: 'violet' | 'gold' | 'success' | 'danger' | 'info' | 'muted';
  icon?: React.ReactNode;
  className?: string;
}

export const BadgeChip: React.FC<BadgeChipProps> = ({
  children,
  tone = 'violet',
  icon,
  className = '',
}) => {
  const toneStyles: Record<string, string> = {
    violet: 'bg-[#8B5CF6]/18 text-[#DDD6FE] border-[#A78BFA]/35',
    gold: 'bg-[#FBBF24]/15 text-[#FDE68A] border-[#FBBF24]/45',
    success: 'bg-[#34D399]/15 text-[#6EE7B7] border-[#34D399]/40',
    danger: 'bg-[#F43F5E]/15 text-[#FDA4AF] border-[#F43F5E]/40',
    info: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/40',
    muted: 'bg-white/5 text-[#B8A9D9] border-white/15',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${toneStyles[tone]} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
};

/* ---------------- AVATAR ---------------- */
interface AvatarProps {
  src?: string;
  name: string;
  level: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  ringColor?: string;
  showHalo?: boolean;
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  level,
  size = 'md',
  ringColor = '#A78BFA',
  showHalo = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-10 h-10 text-xs'
      : size === 'md'
      ? 'w-12 h-12 text-sm'
      : size === 'lg'
      ? 'w-16 h-16 text-lg'
      : 'w-20 h-20 text-xl';

  return (
    <div className="relative inline-flex shrink-0">
      {showHalo && (
        <div
          aria-hidden="true"
          className="absolute -inset-1.5 rounded-full border border-dashed border-[#FBBF24]/70 animate-portal-spin pointer-events-none"
        />
      )}
      <div
        className={`${dims} rounded-full overflow-hidden bg-[#241540] flex items-center justify-center font-cinzel font-bold text-[#F5F3FF]`}
        style={{
          border: `2px solid ${ringColor}`,
          boxShadow: `0 0 18px ${ringColor}55`,
        }}
      >
        {src && src.trim().length > 0 && !imgFailed ? (
          <img
            src={src.trim()}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{name.slice(0, 2).toUpperCase()}</span>
        )}
      </div>
      <span className="absolute -bottom-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#241540] border border-[#FBBF24] text-[#FDE68A] font-rajdhani font-bold text-[11px] tabular-nums flex items-center justify-center shadow">
        {level}
      </span>
    </div>
  );
};

/* ---------------- CURRENCY PILL ---------------- */
interface CurrencyPillProps {
  amount: number;
  onClick?: () => void;
}

export const CurrencyPill: React.FC<CurrencyPillProps> = ({ amount, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={`Forge XP balance ${amount.toLocaleString()}`}
    className="min-h-[36px] px-3 py-1 rounded-full bg-[#241540]/95 border border-[#FBBF24]/45 inline-flex items-center gap-1.5 text-[13px] font-rajdhani font-bold text-[#FDE68A] tabular-nums shadow-[0_4px_16px_rgba(251,191,36,0.2)] hover:border-[#FBBF24] active:scale-[0.96] transition-all cursor-pointer whitespace-nowrap"
  >
    <Coins className="w-4 h-4 text-[#FBBF24]" strokeWidth={2.2} />
    <span>{amount.toLocaleString()}</span>
  </button>
);

/* ---------------- QUEST CARD ---------------- */
interface QuestCardProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  xpReward: number;
  forgeXpReward: number;
  difficulty?: number;
  status: QuestStatus;
  progress: number;
  target: number;
  expiresIn?: string;
  accentColor?: string;
  onClick?: () => void;
}

export const QuestCard: React.FC<QuestCardProps> = ({
  icon,
  title,
  subtitle,
  xpReward,
  forgeXpReward,
  difficulty = 2,
  status,
  progress,
  target,
  expiresIn,
  accentColor = '#8B5CF6',
  onClick,
}) => {
  const isDone = status === 'done';
  const isLocked = status === 'locked';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left rounded-[20px] p-4 transition-all duration-200 active:scale-[0.98] cursor-pointer relative overflow-hidden ${
        isLocked
          ? 'bg-[#140B24]/80 border border-white/10 opacity-70 grayscale'
          : isDone
          ? 'aetheria-glass border-[#34D399]/35'
          : 'aetheria-glass hover:border-[#A78BFA]/45'
      }`}
    >
      <div className="flex items-start gap-3">
        <ProgressRing
          value={isDone ? target : progress}
          max={target}
          size={50}
          strokeWidth={4}
          color={isDone ? '#34D399' : accentColor}
        >
          <span style={{ color: isDone ? '#34D399' : accentColor }}>{icon}</span>
        </ProgressRing>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-rajdhani font-bold text-[15px] text-[#F5F3FF] leading-tight truncate">
              {title}
            </h4>
            {isLocked ? (
              <Lock className="w-4 h-4 text-[#7C6B9E] shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-[#7C6B9E] shrink-0" />
            )}
          </div>

          <p className="text-[12px] text-[#B8A9D9] mt-0.5 truncate">{subtitle}</p>

          <div className="flex items-center flex-wrap gap-2 mt-2.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-rajdhani font-bold tabular-nums text-[#DDD6FE]">
              <Sparkles className="w-3 h-3 text-[#A78BFA]" />+{xpReward} XP
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-rajdhani font-bold tabular-nums text-[#FDE68A]">
              <Coins className="w-3 h-3 text-[#FBBF24]" />+{forgeXpReward} Forge XP
            </span>
            <span className="inline-flex items-center gap-0.5 text-[#FBBF24]" aria-label={`Difficulty ${difficulty} out of 5`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`w-2.5 h-2.5 ${i < difficulty ? 'fill-[#FBBF24] text-[#FBBF24]' : 'text-[#7C6B9E]/40'}`}
                />
              ))}
            </span>
            {expiresIn && (
              <span className="ml-auto text-[11px] text-[#7C6B9E] tabular-nums">{expiresIn}</span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
};

/* ---------------- MODAL & BOTTOM SHEET ---------------- */
interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[#0B0615]/80 backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[370px] rounded-[24px] aetheria-glass-glow p-5 animate-sheet-up relative"
      >
        {title && (
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[18px] text-[#F5F3FF]">
              {title}
            </h3>
            <IconButton aria-label="Close modal" onClick={onClose}>
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        )}
        {children}
      </div>
    </div>
  );
};

export const BottomSheet: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B0615]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-[520px] max-h-[86vh] overflow-y-auto rounded-t-[28px] bg-[#1A0F2E] border-t border-x border-[#A78BFA]/40 shadow-[0_-12px_40px_rgba(11,6,21,0.9)] px-5 pt-3 pb-7 pb-safe animate-sheet-up"
      >
        <div className="w-10 h-1.5 rounded-full bg-[#A78BFA]/35 mx-auto mb-4" aria-hidden="true" />
        {title && (
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[18px] text-[#F5F3FF]">
              {title}
            </h3>
            <IconButton aria-label="Close sheet" onClick={onClose}>
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        )}
        {children}
      </div>
    </div>
  );
};

/* ---------------- SKELETON & EMPTY STATE ---------------- */
export const SkeletonCard: React.FC<{ lines?: number }> = ({ lines = 3 }) => (
  <div className="rounded-[20px] p-4 aetheria-glass space-y-3">
    <div className="h-5 w-2/3 rounded-lg aetheria-skeleton" />
    {Array.from({ length: lines }).map((_, idx) => (
      <div
        key={idx}
        className={`h-3 rounded-lg aetheria-skeleton ${idx % 2 === 0 ? 'w-full' : 'w-4/5'}`}
      />
    ))}
  </div>
);

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  message: string;
  ctaLabel?: string;
  onCta?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  message,
  ctaLabel,
  onCta,
}) => (
  <Card className="text-center py-8 px-5 flex flex-col items-center gap-3">
    <div className="w-14 h-14 rounded-2xl bg-[#241540] border border-[#A78BFA]/35 flex items-center justify-center text-[#A78BFA] shadow-[0_8px_24px_rgba(139,92,246,0.22)]">
      {icon}
    </div>
    <div>
      <h4 className="font-rajdhani font-bold uppercase tracking-[0.06em] text-[17px] text-[#F5F3FF]">
        {title}
      </h4>
      <p className="text-[13px] text-[#B8A9D9] mt-1 max-w-[280px] mx-auto">{message}</p>
    </div>
    {ctaLabel && onCta && (
      <PrimaryButton fullWidth={false} onClick={onCta} className="mt-1 px-6">
        {ctaLabel}
      </PrimaryButton>
    )}
  </Card>
);

/* ---------------- FORM CONTROLS ---------------- */
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  isPassword?: boolean;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  isPassword = false,
  className = '',
  type = 'text',
  id,
  ...rest
}) => {
  const [visible, setVisible] = useState(false);
  const effectiveType = isPassword ? (visible ? 'text' : 'password') : type;
  const inputId = id || `input-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <div className={`w-full ${className}`}>
      <label
        htmlFor={inputId}
        className="block text-[12px] font-medium text-[#B8A9D9] mb-1.5"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type={effectiveType}
          className={`w-full min-h-[48px] px-4 rounded-[14px] bg-[#140B24] text-[14px] text-[#F5F3FF] placeholder:text-[#7C6B9E] border transition-all duration-200 ${
            error
              ? 'border-[#F43F5E] focus:shadow-[0_0_0_3px_rgba(244,63,94,0.22)]'
              : 'border-[#A78BFA]/25 focus:border-[#8B5CF6] focus:shadow-[0_0_0_3px_rgba(139,92,246,0.25)]'
          } ${isPassword ? 'pr-12' : ''}`}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible(v => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-xl flex items-center justify-center text-[#B8A9D9] hover:text-[#F5F3FF] cursor-pointer"
          >
            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {error && (
        <p className="mt-1.5 text-[12px] text-[#F43F5E] flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};

interface ToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}

export const Toggle: React.FC<ToggleProps> = ({ checked, onChange, label, description }) => (
  <div className="flex items-center justify-between gap-3 py-1.5">
    <div className="min-w-0">
      <div className="text-[14px] font-medium text-[#F5F3FF]">{label}</div>
      {description && <div className="text-[12px] text-[#B8A9D9]">{description}</div>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`w-[52px] h-[30px] rounded-full p-0.5 transition-colors duration-200 shrink-0 cursor-pointer border ${
        checked
          ? 'bg-[#8B5CF6] border-[#A78BFA]/60 shadow-[0_0_16px_rgba(139,92,246,0.45)]'
          : 'bg-[#140B24] border-white/15'
      }`}
    >
      <span
        className={`block w-6 h-6 rounded-full bg-white transition-transform duration-200 ${
          checked ? 'translate-x-[22px]' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

interface SegmentedControlProps<T extends string> {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div className="w-full p-1 rounded-[16px] bg-[#140B24] border border-[#A78BFA]/20 flex items-center gap-1">
      {options.map(opt => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`flex-1 min-h-[40px] px-2.5 rounded-[12px] font-rajdhani font-bold uppercase tracking-[0.06em] text-[13px] whitespace-nowrap transition-all duration-200 cursor-pointer ${
              active
                ? 'text-[#F5F3FF] shadow-[0_4px_18px_rgba(139,92,246,0.35)] border border-white/15'
                : 'text-[#B8A9D9] hover:text-[#F5F3FF]'
            }`}
            style={
              active
                ? { background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)' }
                : undefined
            }
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface StepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  label?: string;
}

export const Stepper: React.FC<StepperProps> = ({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  unit = '',
  label,
}) => (
  <div>
    {label && <div className="text-[12px] text-[#B8A9D9] mb-1.5">{label}</div>}
    <div className="inline-flex items-center gap-2 bg-[#140B24] border border-[#A78BFA]/25 rounded-[16px] p-1">
      <button
        type="button"
        aria-label={`Decrease ${label || 'value'}`}
        onClick={() => onChange(Math.max(min, value - step))}
        disabled={value <= min}
        className="w-11 h-11 rounded-[12px] bg-[#1A0F2E] text-[#F5F3FF] hover:bg-[#241540] flex items-center justify-center disabled:opacity-35 active:scale-[0.94] transition cursor-pointer"
      >
        <Minus className="w-4 h-4" />
      </button>
      <span className="min-w-[66px] text-center font-rajdhani font-bold text-[18px] text-[#F5F3FF] tabular-nums px-1">
        {value}
        {unit && <span className="text-[12px] text-[#B8A9D9] ml-0.5">{unit}</span>}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label || 'value'}`}
        onClick={() => onChange(Math.min(max, value + step))}
        disabled={value >= max}
        className="w-11 h-11 rounded-[12px] bg-[#8B5CF6]/25 border border-[#A78BFA]/35 text-[#F5F3FF] hover:bg-[#8B5CF6]/45 flex items-center justify-center disabled:opacity-35 active:scale-[0.94] transition cursor-pointer"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  </div>
);

/* ---------------- TOP APP BAR & TAB BAR ---------------- */
interface TopAppBarProps {
  title: string;
  avatarUrl: string;
  username: string;
  level: number;
  forgeXp: number;
  unreadCount: number;
  onAvatarClick: () => void;
  onCurrencyClick: () => void;
  onBellClick: () => void;
}

export const TopAppBar: React.FC<TopAppBarProps> = ({
  title,
  avatarUrl,
  username,
  level,
  forgeXp,
  unreadCount,
  onAvatarClick,
  onCurrencyClick,
  onBellClick,
}) => (
  <header className="sticky top-0 z-30 pt-safe bg-[#0B0615]/85 backdrop-blur-xl border-b border-[#A78BFA]/15">
    <div className="max-w-5xl mx-auto h-[58px] px-4 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={onAvatarClick}
        aria-label="Open Hero Profile"
        className="min-w-[44px] min-h-[44px] flex items-center gap-2 cursor-pointer active:scale-[0.96] transition"
      >
        <Avatar src={avatarUrl} name={username} level={level} size="sm" />
      </button>

      <h1 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[17px] text-[#F5F3FF] truncate">
        {title}
      </h1>

      <div className="flex items-center gap-2 shrink-0">
        <CurrencyPill amount={forgeXp} onClick={onCurrencyClick} />
        <button
          type="button"
          onClick={onBellClick}
          aria-label={`Notifications (${unreadCount} unread)`}
          className="relative w-11 h-11 rounded-full bg-[#1A0F2E]/90 border border-[#A78BFA]/20 hover:border-[#A78BFA]/45 flex items-center justify-center text-[#B8A9D9] hover:text-[#F5F3FF] cursor-pointer active:scale-[0.95] transition"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#F43F5E] border border-[#0B0615]"
            />
          )}
        </button>
      </div>
    </div>
  </header>
);

interface TabItem {
  id: AetheriaTab;
  label: string;
  icon: React.ReactNode;
}

interface TabBarProps {
  tabs: TabItem[];
  activeTab: AetheriaTab;
  onSelectTab: (tab: AetheriaTab) => void;
  onQuickLog: () => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTab,
  onSelectTab,
  onQuickLog,
}) => {
  const leftTabs = tabs.slice(0, 2);
  const rightTabs = tabs.slice(2);

  const renderBtn = (tab: TabItem) => {
    const active = tab.id === activeTab;
    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => onSelectTab(tab.id)}
        aria-current={active ? 'page' : undefined}
        className={`relative flex-1 min-h-[56px] flex flex-col items-center justify-center gap-1 transition-all duration-200 cursor-pointer ${
          active ? 'text-[#F5F3FF]' : 'text-[#7C6B9E] hover:text-[#B8A9D9]'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute top-0 w-9 h-1 rounded-b-full bg-gradient-to-r from-[#A78BFA] via-[#8B5CF6] to-[#FBBF24] shadow-[0_2px_12px_rgba(139,92,246,0.8)]"
          />
        )}
        <span
          className={`transition-transform duration-200 ${
            active ? 'text-[#A78BFA] scale-110 drop-shadow-[0_0_8px_rgba(167,139,250,0.75)]' : ''
          }`}
        >
          {tab.icon}
        </span>
        <span className="text-[10px] font-semibold tracking-wide whitespace-nowrap">{tab.label}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 pb-safe pointer-events-none"
    >
      <div className="max-w-xl mx-auto relative px-2 pointer-events-auto">
        <div className="h-[72px] rounded-t-[24px] bg-[#140B24]/92 backdrop-blur-xl border-t border-x border-[#A78BFA]/25 shadow-[0_-10px_34px_rgba(11,6,21,0.85)] flex items-center justify-between px-2">
          <div className="flex flex-1 items-center">{leftTabs.map(renderBtn)}</div>
          <div className="w-[72px] shrink-0" aria-hidden="true" />
          <div className="flex flex-1 items-center">{rightTabs.map(renderBtn)}</div>
        </div>

        <div className="absolute -top-5 left-1/2 -translate-x-1/2">
          <FAB aria-label="Quick Log Activity" onClick={onQuickLog}>
            <Plus className="w-7 h-7" strokeWidth={2.5} />
          </FAB>
        </div>
      </div>
    </nav>
  );
};

export { Flame, Shield };
