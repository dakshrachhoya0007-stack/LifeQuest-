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
    text: 'text-[#C4A8FF]',
    bg: 'bg-[#6638B8]/25',
    border: 'border-[#A875FF]/45',
    dot: 'bg-[#A875FF]',
  },
  Reviewing: {
    text: 'text-[#89C2FF]',
    bg: 'bg-[#2B4C8C]/30',
    border: 'border-[#65A9FF]/45',
    dot: 'bg-[#65A9FF]',
  },
  Submitted: {
    text: 'text-[#C4A8FF]',
    bg: 'bg-[#6638B8]/25',
    border: 'border-[#A875FF]/45',
    dot: 'bg-[#A875FF]',
  },
  'Under Review': {
    text: 'text-[#89C2FF]',
    bg: 'bg-[#2B4C8C]/30',
    border: 'border-[#65A9FF]/45',
    dot: 'bg-[#65A9FF]',
  },
  'In Progress': {
    text: 'text-[#FFD978]',
    bg: 'bg-[#8A5A12]/28',
    border: 'border-[#E7B94F]/50',
    dot: 'bg-[#E7B94F]',
  },
  Resolved: {
    text: 'text-[#5CE6B2]',
    bg: 'bg-[#125B43]/30',
    border: 'border-[#35D69A]/50',
    dot: 'bg-[#35D69A]',
  },
  Closed: {
    text: 'text-[#B8B0C8]',
    bg: 'bg-[#2A223D]/60',
    border: 'border-[#5D4F7A]/45',
    dot: 'bg-[#8E82A8]',
  },
  Rejected: {
    text: 'text-[#FF8C9C]',
    bg: 'bg-[#6B1D2D]/30',
    border: 'border-[#F05B70]/50',
    dot: 'bg-[#F05B70]',
  },
};

export const PRIORITY_STYLE_MAP: Record<
  FeedbackPriority,
  { text: string; border: string; bg: string }
> = {
  Low: {
    text: 'text-[#B8B0C8]',
    border: 'border-[#5D4F7A]/45',
    bg: 'bg-[#211836]/70',
  },
  Medium: {
    text: 'text-[#65A9FF]',
    border: 'border-[#65A9FF]/40',
    bg: 'bg-[#1D2D52]/55',
  },
  High: {
    text: 'text-[#FFAA45]',
    border: 'border-[#FFAA45]/45',
    bg: 'bg-[#4E2D12]/45',
  },
  Critical: {
    text: 'text-[#FF788B]',
    border: 'border-[#F05B70]/60',
    bg: 'bg-[#5A1424]/55',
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
