import React from 'react';
import { AlertTriangle, CheckCircle2, Coins, Zap, X } from 'lucide-react';
import { AnimatedCounter, AnimatedProgressBar, RpgModalWrapper } from '../Motion/RpgMotionPrimitives';

export interface PageHeaderProps {
  kicker?: string;
  title: string;
  description?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  kicker,
  title,
  description,
  meta,
  actions,
  className = '',
}) => (
  <header
    className={`rounded-2xl bg-[#111A24] border border-[#1C2935] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${className}`}
  >
    <div className="min-w-0 space-y-1.5">
      {(kicker || meta) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {kicker && (
            <span className="font-semibold uppercase tracking-widest text-[#00E5FF] text-[11px]">
              {kicker}
            </span>
          )}
          {kicker && meta && <span className="text-[#687586]" aria-hidden="true">·</span>}
          {meta && <span className="text-[#A3AFBF] tabular-nums">{meta}</span>}
        </div>
      )}
      <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F7FA] text-balance">
        {title}
      </h1>
      {description && (
        <p className="text-sm text-[#A3AFBF] max-w-2xl leading-relaxed">{description}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
  </header>
);

export interface XPProgressBarProps {
  currentXp: number;
  requiredXp: number;
  level?: number;
  rankLabel?: string;
  className?: string;
  compact?: boolean;
}

export const XPProgressBar: React.FC<XPProgressBarProps> = ({
  currentXp,
  requiredXp,
  level,
  rankLabel,
  className = '',
  compact = false,
}) => {
  const safeReq = Math.max(1, requiredXp);
  const pct = Math.min(100, Math.round((currentXp / safeReq) * 100));

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
        <span className="text-[#F5F7FA] font-semibold flex items-center gap-1.5">
          {level !== undefined && <span className="text-[#00E5FF]">Level {level}</span>}
          {level !== undefined && rankLabel && <span className="text-[#687586]">·</span>}
          {rankLabel && <span className="text-[#FFB547]">{rankLabel}</span>}
        </span>
        <span className="text-[#A3AFBF]">
          {currentXp.toLocaleString()} / {safeReq.toLocaleString()} XP
          {!compact && <span className="text-[#687586] ml-1.5">({pct}%)</span>}
        </span>
      </div>
      <AnimatedProgressBar
        percentage={pct}
        className={`w-full ${compact ? 'h-1.5' : 'h-2.5'} rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden`}
        barClassName="bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]"
        shimmer={!compact}
      />
    </div>
  );
};

export interface StatDisplayProps {
  label: string;
  value: number | string;
  detail?: string;
  tone?: 'default' | 'purple' | 'gold' | 'blue' | 'green' | 'danger' | 'cyan' | 'lime' | 'magenta' | 'amber';
  icon?: React.ReactNode;
  className?: string;
}

const TONE_COLOR_MAP: Record<NonNullable<StatDisplayProps['tone']>, string> = {
  default: 'text-[#F5F7FA]',
  purple: 'text-[#FF3CAC]',
  magenta: 'text-[#FF3CAC]',
  gold: 'text-[#FFB547]',
  amber: 'text-[#FFB547]',
  blue: 'text-[#00E5FF]',
  cyan: 'text-[#00E5FF]',
  green: 'text-[#A3FF12]',
  lime: 'text-[#A3FF12]',
  danger: 'text-[#FF5263]',
};

export const StatDisplay: React.FC<StatDisplayProps> = ({
  label,
  value,
  detail,
  tone = 'default',
  icon,
  className = '',
}) => (
  <div className={`space-y-1 ${className}`}>
    <div className="flex items-center gap-1.5 text-xs text-[#687586] font-medium">
      {icon}
      <span>{label}</span>
    </div>
    <div className={`font-['Space_Grotesk'] text-xl sm:text-2xl font-bold tabular-nums ${TONE_COLOR_MAP[tone]}`}>
      {typeof value === 'number' ? <AnimatedCounter value={value} /> : value}
    </div>
    {detail && <p className="text-xs text-[#A3AFBF] tabular-nums">{detail}</p>}
  </div>
);

export interface RewardDisplayProps {
  xp?: number;
  gold?: number;
  aetherPoints?: number;
  className?: string;
}

export const RewardDisplay: React.FC<RewardDisplayProps> = ({
  xp,
  gold,
  aetherPoints,
  className = '',
}) => (
  <div className={`flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums ${className}`}>
    {xp !== undefined && xp > 0 && (
      <span className="inline-flex items-center gap-1 text-[#00E5FF] font-semibold">
        <Zap className="w-3.5 h-3.5" />+{xp.toLocaleString()} XP
      </span>
    )}
    {gold !== undefined && gold > 0 && (
      <span className="inline-flex items-center gap-1 text-[#FFB547] font-semibold">
        <Coins className="w-3.5 h-3.5 text-[#FFB547]" />+{gold.toLocaleString()} Gold
      </span>
    )}
    {aetherPoints !== undefined && aetherPoints > 0 && (
      <span className="inline-flex items-center gap-1 text-[#A3FF12] font-semibold">
        +{aetherPoints.toLocaleString()} AP
      </span>
    )}
  </div>
);

export interface LeaderboardRowProps {
  rank: number;
  username: string;
  subtitle?: string;
  level: number;
  scoreLabel: string;
  isCurrentUser?: boolean;
  avatarUrl?: string;
  onClick?: () => void;
}

export const LeaderboardRow: React.FC<LeaderboardRowProps> = ({
  rank,
  username,
  subtitle,
  level,
  scoreLabel,
  isCurrentUser = false,
  avatarUrl,
  onClick,
}) => {
  const rankColor =
    rank === 1
      ? 'text-[#FFB547]'
      : rank === 2
      ? 'text-[#00E5FF]'
      : rank === 3
      ? 'text-[#FF3CAC]'
      : 'text-[#687586]';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
        onClick ? 'hover:bg-[#15202B] cursor-pointer' : 'cursor-default'
      } ${isCurrentUser ? 'bg-[#00E5FF]/10' : ''}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className={`font-mono font-bold text-sm w-6 text-right tabular-nums shrink-0 ${rankColor}`}>
          #{rank}
        </span>
        {avatarUrl && avatarUrl.trim().length > 0 && (
          <img
            src={avatarUrl.trim()}
            alt={username}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover border border-[#1C2935] shrink-0"
          />
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#F5F7FA] truncate">
            {username}
            {isCurrentUser && (
              <span className="ml-2 text-[11px] font-medium text-[#00E5FF]">(You)</span>
            )}
          </p>
          {subtitle && <p className="text-xs text-[#A3AFBF] truncate">{subtitle}</p>}
        </div>
      </div>
      <div className="text-right shrink-0 font-mono tabular-nums">
        <p className="text-sm font-semibold text-[#F5F7FA]">{scoreLabel}</p>
        <p className="text-[11px] text-[#687586]">Lv.{level}</p>
      </div>
    </button>
  );
};

export interface ActivityFeedItemProps {
  title: string;
  subtitle: string;
  timestamp: string;
  icon?: React.ReactNode;
  reward?: React.ReactNode;
  onAction?: () => void;
}

export const ActivityFeedItem: React.FC<ActivityFeedItemProps> = ({
  title,
  subtitle,
  timestamp,
  icon,
  reward,
  onAction,
}) => (
  <div className="flex items-start justify-between gap-3 py-3 border-b border-[#1C2935] last:border-b-0">
    <div className="flex items-start gap-3 min-w-0">
      {icon && (
        <div className="w-8 h-8 rounded-lg bg-[#15202B] border border-[#1C2935] flex items-center justify-center shrink-0 text-[#00E5FF]">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[#F5F7FA] truncate">{title}</p>
        <p className="text-xs text-[#A3AFBF] truncate mt-0.5">{subtitle}</p>
        {reward && <div className="mt-1">{reward}</div>}
      </div>
    </div>
    <div className="text-right shrink-0 flex flex-col items-end gap-1">
      <span className="text-[11px] font-mono text-[#687586] tabular-nums">{timestamp}</span>
      {onAction && (
        <button
          type="button"
          onClick={onAction}
          className="text-xs font-medium text-[#00E5FF] hover:underline cursor-pointer"
        >
          View
        </button>
      )}
    </div>
  </div>
);

export const LoadingSkeleton: React.FC<{ rows?: number; className?: string }> = ({
  rows = 3,
  className = '',
}) => (
  <div className={`space-y-3 ${className}`} aria-busy="true" aria-label="Loading content">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="h-16 rounded-xl border border-[#1C2935] lq-skeleton"
      />
    ))}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}> = ({ title, description, icon, actionLabel, onAction, className = '' }) => (
  <div
    className={`rounded-2xl bg-[#111A24] border border-[#1C2935] p-8 text-center flex flex-col items-center gap-3 ${className}`}
  >
    {icon && (
      <div className="w-11 h-11 rounded-xl bg-[#15202B] border border-[#1C2935] flex items-center justify-center text-[#00E5FF]">
        {icon}
      </div>
    )}
    <div className="space-y-1 max-w-md">
      <h3 className="font-['Space_Grotesk'] text-base font-semibold text-[#F5F7FA]">{title}</h3>
      <p className="text-xs sm:text-sm text-[#A3AFBF] leading-relaxed">{description}</p>
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="lq-btn lq-btn-primary mt-1 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}> = ({ title = 'Something went wrong', message, onRetry, className = '' }) => (
  <div
    role="alert"
    className={`rounded-2xl bg-[#FF5263]/10 border border-[#FF5263]/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}
  >
    <div className="flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-[#FF5263] shrink-0 mt-0.5" />
      <div>
        <h3 className="text-sm font-semibold text-[#F5F7FA]">{title}</h3>
        <p className="text-xs text-[#A3AFBF] mt-0.5">{message}</p>
      </div>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
      >
        Try Again
      </button>
    )}
  </div>
);

export const ConfirmationDialog: React.FC<{
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}) => (
  <RpgModalWrapper isOpen={isOpen} onClose={onCancel} panelClassName="w-full max-w-md">
    <div className="rounded-2xl bg-[#111A24] border border-[#1C2935] shadow-2xl p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {destructive ? (
            <AlertTriangle className="w-5 h-5 text-[#FF5263] shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-[#00E5FF] shrink-0" />
          )}
          <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[#F5F7FA]">{title}</h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded-lg text-[#687586] hover:text-[#F5F7FA] cursor-pointer"
          aria-label="Close confirmation dialog"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-sm text-[#A3AFBF] leading-relaxed">{description}</p>
      <div className="flex items-center justify-end gap-2.5 pt-2">
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="lq-btn lq-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`lq-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 ${
            destructive
              ? 'bg-[#FF5263] hover:brightness-110 text-[#050609]'
              : 'lq-btn-primary'
          }`}
        >
          {busy ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </div>
  </RpgModalWrapper>
);
