import type {
  FeedbackCategory,
  FeedbackPriority,
  FeedbackReportStatus,
} from '../../types/game';

export const PENDING_STATUS_FLOW_ORDER: readonly FeedbackReportStatus[] = [
  'Pending',
  'Reviewing',
  'Resolved',
];

export const STATUS_FLOW_ORDER: readonly FeedbackReportStatus[] = [
  'Submitted',
  'Under Review',
  'In Progress',
  'Resolved',
];

export const CATEGORY_META: Record<
  FeedbackCategory,
  { subtitle: string; isBugLike: boolean }
> = {
  'Bug Report': {
    subtitle: 'Gameplay glitches, combat bugs, or unexpected errors',
    isBugLike: true,
  },
  'Feature Request': {
    subtitle: 'New mechanics, QoL upgrades, or progression ideas',
    isBugLike: false,
  },
  'Gameplay Feedback': {
    subtitle: 'Difficulty balance, dungeon pacing, or quest rewards',
    isBugLike: false,
  },
  'UI/UX Feedback': {
    subtitle: 'Layout clarity, responsiveness, or navigation flow',
    isBugLike: false,
  },
  'Performance Issue': {
    subtitle: 'Frame drops, slow loading, or memory lag',
    isBugLike: true,
  },
  'Account Problem': {
    subtitle: 'Sign-in, profile sync, XP ledger, or permissions',
    isBugLike: true,
  },
  Other: {
    subtitle: 'General comments or anything else for the studio',
    isBugLike: false,
  },
};

export const STATUS_STYLE_MAP: Record<
  FeedbackReportStatus,
  { text: string; bg: string; border: string; dot: string }
> = {
  Pending: {
    text: 'text-[#FF3CAC]',
    bg: 'bg-[#FF3CAC]/12',
    border: 'border-[#FF3CAC]/45',
    dot: 'bg-[#FF3CAC]',
  },
  Reviewing: {
    text: 'text-[#00E5FF]',
    bg: 'bg-[#00E5FF]/12',
    border: 'border-[#00E5FF]/45',
    dot: 'bg-[#00E5FF]',
  },
  Submitted: {
    text: 'text-[#FF3CAC]',
    bg: 'bg-[#FF3CAC]/12',
    border: 'border-[#FF3CAC]/45',
    dot: 'bg-[#FF3CAC]',
  },
  'Under Review': {
    text: 'text-[#00E5FF]',
    bg: 'bg-[#00E5FF]/12',
    border: 'border-[#00E5FF]/45',
    dot: 'bg-[#00E5FF]',
  },
  'In Progress': {
    text: 'text-[#FFB547]',
    bg: 'bg-[#FFB547]/12',
    border: 'border-[#FFB547]/50',
    dot: 'bg-[#FFB547]',
  },
  Resolved: {
    text: 'text-[#A3FF12]',
    bg: 'bg-[#A3FF12]/12',
    border: 'border-[#A3FF12]/50',
    dot: 'bg-[#A3FF12]',
  },
  Closed: {
    text: 'text-[#A3AFBF]',
    bg: 'bg-[#15202B]',
    border: 'border-[#1C2935]',
    dot: 'bg-[#687586]',
  },
  Rejected: {
    text: 'text-[#FF5263]',
    bg: 'bg-[#FF5263]/12',
    border: 'border-[#FF5263]/50',
    dot: 'bg-[#FF5263]',
  },
};

export const PRIORITY_STYLE_MAP: Record<
  FeedbackPriority,
  { text: string; border: string; bg: string }
> = {
  Low: {
    text: 'text-[#A3AFBF]',
    border: 'border-[#1C2935]',
    bg: 'bg-[#15202B]',
  },
  Medium: {
    text: 'text-[#00E5FF]',
    border: 'border-[#00E5FF]/40',
    bg: 'bg-[#111A24]',
  },
  High: {
    text: 'text-[#FFB547]',
    border: 'border-[#FFB547]/45',
    bg: 'bg-[#111A24]',
  },
  Critical: {
    text: 'text-[#FF5263]',
    border: 'border-[#FF5263]/55',
    bg: 'bg-[#111A24]',
  },
};

export function formatFeedbackTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatResolutionDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return '—';
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const hrs = minutes / 60;
  if (hrs < 24) return `${hrs.toFixed(1)}h`;
  return `${(hrs / 24).toFixed(1)}d`;
}
