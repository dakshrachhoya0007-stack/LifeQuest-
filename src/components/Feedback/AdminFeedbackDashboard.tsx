import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CopyCheck,
  ExternalLink,
  Globe,
  Lock,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  FeedbackAdminNotificationItem,
  FeedbackAdminStats,
  FeedbackPriority,
  FeedbackReportRecord,
  FeedbackReportStatus,
} from '../../types/game';
import {
  FEEDBACK_CATEGORY_OPTIONS,
  FEEDBACK_PRIORITY_OPTIONS,
  FEEDBACK_STATUS_OPTIONS,
  fetchAdminFeedbackList,
  fetchAdminFeedbackNotifications,
  markAdminFeedbackNotificationsRead,
  postAdminFeedbackReply,
  updateAdminFeedbackSubmission,
} from '../../services/feedbackService';
import {
  PRIORITY_STYLE_MAP,
  STATUS_STYLE_MAP,
  formatFeedbackTimestamp,
  formatResolutionDuration,
} from './feedbackUiUtils';
import { pushCyberToast } from '../../utils/cyberToastBus';

interface AdminFeedbackDashboardProps {
  userId?: string;
  adminName?: string;
  onSyncPlayerViews: () => void;
}

export const AdminFeedbackDashboard: React.FC<AdminFeedbackDashboardProps> = ({
  userId,
  adminName,
  onSyncPlayerViews,
}) => {
  const [reports, setReports] = useState<FeedbackReportRecord[]>([]);
  const [stats, setStats] = useState<FeedbackAdminStats | null>(null);
  const [alerts, setAlerts] = useState<FeedbackAdminNotificationItem[]>([]);
  const [unreadAlertsCount, setUnreadAlertsCount] = useState(0);
  const [emailConfigured, setEmailConfigured] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Selected report & interactive controls
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [duplicateDraft, setDuplicateDraft] = useState('');
  const [adminNotesDraft, setAdminNotesDraft] = useState('');
  const [replyMode, setReplyMode] = useState<'public' | 'internal'>('public');
  const [replyText, setReplyText] = useState('');
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [listRes, notifRes] = await Promise.all([
      fetchAdminFeedbackList({
        userId,
        q: search.trim() || undefined,
        category: categoryFilter || undefined,
        priority: priorityFilter || undefined,
        status: statusFilter || undefined,
      }),
      fetchAdminFeedbackNotifications({ userId }),
    ]);

    if (!listRes.success) {
      setError(listRes.error || 'Admin access is required.');
      setLoading(false);
      return;
    }

    setReports(listRes.reports);
    setStats(listRes.stats);
    setEmailConfigured(listRes.emailConfigured);
    setUnreadAlertsCount(
      notifRes.success ? notifRes.unreadCount : listRes.unreadNotificationsCount
    );
    if (notifRes.success) {
      setAlerts(notifRes.notifications);
    }
    setLoading(false);
  }, [userId, search, categoryFilter, priorityFilter, statusFilter]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const activeReport = useMemo(() => {
    if (selectedId) {
      const found = reports.find(r => r.id === selectedId);
      if (found) return found;
    }
    return reports[0] || null;
  }, [reports, selectedId]);

  useEffect(() => {
    setDuplicateDraft(activeReport?.duplicateOfTicketNumber || '');
    setAdminNotesDraft(activeReport?.adminNotes || '');
  }, [activeReport?.id, activeReport?.duplicateOfTicketNumber, activeReport?.adminNotes]);

  const applyUpdatedReport = (
    updated: FeedbackReportRecord,
    nextStats?: FeedbackAdminStats
  ) => {
    setReports(prev => prev.map(r => (r.id === updated.id ? updated : r)));
    if (nextStats) setStats(nextStats);
    onSyncPlayerViews();
  };

  const handleUpdate = async (patch: {
    status?: FeedbackReportStatus;
    priority?: FeedbackPriority;
    isPublicApproved?: boolean;
    duplicateOfId?: string | null;
    adminNotes?: string | null;
  }) => {
    if (!activeReport || busyAction) return;
    setBusyAction(true);
    const res = await updateAdminFeedbackSubmission({
      userId,
      reportId: activeReport.id,
      ...patch,
    });
    setBusyAction(false);
    if (!res.success || !res.report) {
      pushCyberToast({
        title: 'Update Failed',
        message: res.error || 'Unable to update ticket.',
        rarity: 'common',
      });
      return;
    }
    applyUpdatedReport(res.report, res.stats);
    pushCyberToast({
      title: `Updated ${res.report.ticketNumber}`,
      message: `Status: ${res.report.status} · Priority: ${res.report.priority}`,
      rarity: 'epic',
    });
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReport || busyAction) return;
    const msg = replyText.trim();
    if (!msg) return;
    setBusyAction(true);
    const res = await postAdminFeedbackReply({
      userId,
      reportId: activeReport.id,
      message: msg,
      isInternal: replyMode === 'internal',
      senderName: adminName,
    });
    setBusyAction(false);
    if (!res.success || !res.report) {
      pushCyberToast({
        title: 'Reply Failed',
        message: res.error || 'Unable to post message.',
        rarity: 'common',
      });
      return;
    }
    setReplyText('');
    applyUpdatedReport(res.report);
    pushCyberToast({
      title: replyMode === 'internal' ? 'Internal Note Saved' : 'Public Reply Sent',
      message:
        replyMode === 'internal'
          ? `Added private moderator note to ${res.report.ticketNumber}.`
          : `Player notified of reply on ${res.report.ticketNumber}.`,
      rarity: 'rare',
    });
  };

  const handleMarkAlertsRead = async (notificationId?: string) => {
    const res = await markAdminFeedbackNotificationsRead({
      userId,
      notificationId,
      markAll: !notificationId,
    });
    if (res.success) {
      const nowIso = new Date().toISOString();
      setAlerts(prev =>
        prev.map(a =>
          !notificationId || a.id === notificationId ? { ...a, readAt: a.readAt || nowIso } : a
        )
      );
      setUnreadAlertsCount(res.unreadCount ?? 0);
    }
  };

  if (error) {
    return (
      <div className="rounded-2xl border border-[#F05B70]/45 bg-[#5A1424]/30 p-6 text-xs text-[#FF99A7]">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Overview Strip */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Total Tickets', value: stats.totalSubmissions, color: 'text-[#F6F1FF]' },
            { label: 'Open Bugs', value: stats.openBugs, color: 'text-[#FFAA45]' },
            { label: 'Critical Issues', value: stats.criticalBugs, color: 'text-[#F05B70]' },
            { label: 'Pending Ideas', value: stats.pendingFeatureRequests, color: 'text-[#C4A8FF]' },
            { label: 'Resolved', value: stats.resolvedReports, color: 'text-[#35D69A]' },
            {
              label: 'Avg Resolution',
              value: stats.avgResolutionHours !== null ? `${stats.avgResolutionHours}h` : '—',
              color: 'text-[#FFD978]',
            },
          ].map(kpi => (
            <div
              key={kpi.label}
              className="rounded-xl border border-[#6638B8]/40 bg-[#140E26]/92 px-4 py-3"
            >
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#9A8BB8]">
                {kpi.label}
              </div>
              <div className={`mt-1 font-mono text-xl font-black tabular-nums ${kpi.color}`}>
                {kpi.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Admin Alerts Strip */}
      <div className="rounded-2xl border border-[#E7B94F]/35 bg-[#160F29]/92 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowAlertsDrawer(v => !v)}
            className="inline-flex items-center gap-2 text-xs font-bold text-[#FFD978] cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span>Moderator Inbox ({unreadAlertsCount} unread)</span>
            <span className="font-mono text-[10px] text-[#9A8BB8]">
              · In-App DB Alerts · {emailConfigured ? 'Email Relay Active' : 'Email Disabled (Free Mode)'}
            </span>
          </button>

          <div className="flex items-center gap-2">
            {unreadAlertsCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAlertsRead()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E7B94F]/40 bg-[#E7B94F]/10 px-2.5 py-1 text-[11px] font-semibold text-[#FFD978] hover:bg-[#E7B94F]/20 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark All Read
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAlertsDrawer(v => !v)}
              className="text-[11px] font-semibold text-[#A875FF] hover:underline cursor-pointer"
            >
              {showAlertsDrawer ? 'Collapse' : 'Expand'}
            </button>
          </div>
        </div>

        {showAlertsDrawer && alerts.length > 0 && (
          <div className="mt-3 max-h-44 overflow-y-auto divide-y divide-[#492D7A]/35 border-t border-[#492D7A]/35">
            {alerts.slice(0, 15).map(alert => (
              <div
                key={alert.id}
                className="flex items-center justify-between gap-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(alert.reportId);
                    if (!alert.readAt) void handleMarkAlertsRead(alert.id);
                  }}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="font-mono text-[10px] text-[#FFD978] mr-2">
                    {alert.ticketNumber || alert.category}
                  </span>
                  <span className={alert.readAt ? 'text-[#9A8BB8]' : 'font-semibold text-white'}>
                    {alert.title}
                  </span>
                  <span className="ml-2 font-mono text-[10px] text-[#7D6E9E]">
                    {formatFeedbackTimestamp(alert.createdAt)}
                  </span>
                </button>
                {!alert.readAt && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAlertsRead(alert.id)}
                    className="shrink-0 text-[10px] font-bold text-[#FFD978] hover:underline cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Search & Multi-Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[230px]">
          <Search className="w-3.5 h-3.5 text-[#8E7FB0] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search ticket ID, player, category, title..."
            className="w-full rounded-xl border border-[#492D7A] bg-[#0E0A1B] pl-9 pr-3.5 py-2 text-xs text-white placeholder-[#6D5F8A] focus:border-[#E7B94F] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          aria-label="Filter admin tickets by status"
          className="rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3 py-2 text-xs text-white"
        >
          <option value="">All Statuses</option>
          {FEEDBACK_STATUS_OPTIONS.map(st => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={e => setPriorityFilter(e.target.value)}
          aria-label="Filter admin tickets by priority"
          className="rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3 py-2 text-xs text-white"
        >
          <option value="">All Priorities</option>
          {FEEDBACK_PRIORITY_OPTIONS.map(p => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          aria-label="Filter admin tickets by category"
          className="rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3 py-2 text-xs text-white"
        >
          <option value="">All Categories</option>
          {FEEDBACK_CATEGORY_OPTIONS.map(c => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void loadAdminData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#6638B8]/50 bg-[#1B1233] px-3 py-2 text-xs font-semibold text-[#E8DEFF] hover:border-[#E7B94F]/60 hover:text-[#FFD978] disabled:opacity-50 transition cursor-pointer"
          title="Refresh submissions from database"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#6638B8]/35 bg-[#140E26]/80 p-10 text-center text-xs text-[#9A8BB8]">
          Loading triage queue...
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-[#6638B8]/35 bg-[#140E26]/80 p-10 text-center text-xs text-[#9A8BB8]">
          No submissions match the current filter criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[370px_1fr] gap-5 items-start">
          {/* Master Queue */}
          <div className="rounded-2xl border border-[#6638B8]/40 bg-[#140E26]/92 divide-y divide-[#492D7A]/40 overflow-hidden max-h-[760px] overflow-y-auto">
            {reports.map(r => {
              const selected = activeReport?.id === r.id;
              const st = STATUS_STYLE_MAP[r.status] || STATUS_STYLE_MAP.Submitted;
              const pr = PRIORITY_STYLE_MAP[r.priority] || PRIORITY_STYLE_MAP.Medium;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left p-4 transition cursor-pointer ${
                    selected
                      ? 'bg-gradient-to-r from-[#6638B8]/35 to-[#E7B94F]/12'
                      : 'hover:bg-[#1E1438]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-bold text-[#FFD978] tabular-nums">
                      {r.ticketNumber}
                    </span>
                    <span className={`font-mono font-semibold ${st.text}`}>{r.status}</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-white line-clamp-1">
                    {r.title}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#9A8BB8]">
                    <span className="truncate">
                      {r.username || r.userId || 'Guest'} · {r.category}
                    </span>
                    <span className={`font-semibold shrink-0 ${pr.text}`}>
                      {r.priority}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail Triage Panel */}
          {activeReport && (
            <div className="rounded-2xl border border-[#6638B8]/45 bg-[#140E26]/95 p-5 sm:p-6 space-y-5">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#492D7A]/45 pb-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#FFD978] tabular-nums">
                      {activeReport.ticketNumber}
                    </span>
                    <span className="text-[#6D5F8A]" aria-hidden="true">·</span>
                    <span className="font-mono text-[10px] text-[#8E7FB0]" title="Unique Database Record ID">
                      ID: {activeReport.id}
                    </span>
                    <span className="text-[#6D5F8A]" aria-hidden="true">·</span>
                    <span className="text-[#D6B8FF] font-semibold">{activeReport.category}</span>
                    <span className="text-[#6D5F8A]" aria-hidden="true">·</span>
                    <span className="text-[#C4B7E0]">
                      Submitter: {activeReport.username || activeReport.userId || 'Guest (unauthenticated)'}
                      {activeReport.username && activeReport.userId ? ` (${activeReport.userId})` : ''}
                    </span>
                  </div>
                  <h3 className="font-['Cinzel'] text-lg font-black text-white">
                    {activeReport.title}
                  </h3>
                  <div className="text-[11px] font-mono text-[#8E7FB0] tabular-nums">
                    Submitted {formatFeedbackTimestamp(activeReport.createdAt)} · Updated{' '}
                    {formatFeedbackTimestamp(activeReport.updatedAt)}
                    {activeReport.resolvedAt
                      ? ` · Resolved in ${formatResolutionDuration(activeReport.resolutionMinutes)}`
                      : ''}
                  </div>
                </div>

                {/* Quick Status Transitions */}
                <div className="flex flex-wrap items-center gap-2">
                  {(['Pending', 'Reviewing', 'Resolved'] as FeedbackReportStatus[]).map(st => {
                    const active = activeReport.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={busyAction || active}
                        onClick={() => void handleUpdate({ status: st })}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer disabled:opacity-60 ${
                          active
                            ? 'border-[#E7B94F]/80 bg-[#E7B94F]/20 text-[#FFD978]'
                            : 'border-[#492D7A]/70 bg-[#1B1233] text-[#D8CCF2] hover:border-[#A875FF]'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                  {activeReport.status === 'Closed' || activeReport.status === 'Resolved' ? (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleUpdate({ status: 'Reviewing' })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#A875FF]/50 bg-[#6638B8]/25 px-3 py-1.5 text-xs font-semibold text-[#E8DEFF] hover:bg-[#6638B8]/40 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reopen
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleUpdate({ status: 'Closed' })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#5D4F7A]/60 bg-[#2A223D]/70 px-3 py-1.5 text-xs font-semibold text-[#D8CCF2] hover:bg-[#3A2E54] cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Close Ticket
                    </button>
                  )}
                </div>
              </div>

              {/* Status, Priority & Community Approval Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#9A8BB8]">
                    Status
                  </label>
                  <select
                    value={activeReport.status}
                    disabled={busyAction}
                    onChange={e =>
                      void handleUpdate({ status: e.target.value as FeedbackReportStatus })
                    }
                    className="w-full rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3 py-2 text-xs font-bold text-white"
                  >
                    {FEEDBACK_STATUS_OPTIONS.map(st => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#9A8BB8]">
                    Priority
                  </label>
                  <select
                    value={activeReport.priority}
                    disabled={busyAction}
                    onChange={e =>
                      void handleUpdate({ priority: e.target.value as FeedbackPriority })
                    }
                    className="w-full rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3 py-2 text-xs font-bold text-white"
                  >
                    {FEEDBACK_PRIORITY_OPTIONS.map(p => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#9A8BB8]">
                    Link Duplicate Ticket
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={duplicateDraft}
                      onChange={e => setDuplicateDraft(e.target.value)}
                      placeholder="LQ-2026-1001"
                      className="min-w-0 flex-1 rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-2.5 py-2 text-xs text-white placeholder-[#6D5F8A]"
                    />
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void handleUpdate({
                          duplicateOfId: duplicateDraft.trim() || null,
                        })
                      }
                      className="rounded-xl border border-[#65A9FF]/45 bg-[#1D2D52]/55 px-2.5 py-2 text-[11px] font-bold text-[#89C2FF] hover:brightness-110 cursor-pointer shrink-0"
                      title="Save duplicate link"
                    >
                      <CopyCheck className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {activeReport.category === 'Feature Request' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7B94F]/40 bg-[#231639]/90 px-4 py-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <Globe className="w-4 h-4 text-[#E7B94F]" />
                    <span className="text-[#F6F1FF] font-semibold">
                      Community Feature Requests Board:{' '}
                      <span
                        className={
                          activeReport.isPublicApproved ? 'text-[#35D69A]' : 'text-[#FFAA45]'
                        }
                      >
                        {activeReport.isPublicApproved
                          ? `Approved (${activeReport.voteCount ?? 0} votes)`
                          : 'Private (Pending Approval)'}
                      </span>
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void handleUpdate({ isPublicApproved: !activeReport.isPublicApproved })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                      activeReport.isPublicApproved
                        ? 'border border-[#F05B70]/50 bg-[#5A1424]/45 text-[#FF99A7]'
                        : 'bg-gradient-to-r from-[#E7B94F] to-[#FFD978] text-[#170F29]'
                    }`}
                  >
                    {activeReport.isPublicApproved
                      ? 'Remove from Community'
                      : 'Approve for Community Voting'}
                  </button>
                </div>
              )}

              {/* Report Details */}
              <div className="rounded-xl border border-[#492D7A]/40 bg-[#0E0A1B]/80 p-4 space-y-3 text-xs">
                <p className="whitespace-pre-wrap text-[#F2ECFF] leading-relaxed">
                  {activeReport.description}
                </p>

                {activeReport.reproductionSteps && (
                  <div className="border-t border-[#492D7A]/35 pt-2.5">
                    <div className="text-[10px] font-bold uppercase text-[#A875FF] mb-1">
                      Steps to Reproduce
                    </div>
                    <p className="whitespace-pre-wrap text-[#C4B7E0]">
                      {activeReport.reproductionSteps}
                    </p>
                  </div>
                )}

                {(activeReport.expectedBehavior || activeReport.actualBehavior) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#492D7A]/35 pt-2.5">
                    {activeReport.expectedBehavior && (
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[#35D69A] mb-1">
                          Expected
                        </div>
                        <p className="whitespace-pre-wrap text-[#C4B7E0]">
                          {activeReport.expectedBehavior}
                        </p>
                      </div>
                    )}
                    {activeReport.actualBehavior && (
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[#F05B70] mb-1">
                          Actual
                        </div>
                        <p className="whitespace-pre-wrap text-[#C4B7E0]">
                          {activeReport.actualBehavior}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {activeReport.deviceInfo && (
                  <div className="border-t border-[#492D7A]/35 pt-2.5 font-mono text-[11px] text-[#8E7FB0]">
                    Device: {activeReport.deviceInfo.browser || '—'} ·{' '}
                    {activeReport.deviceInfo.platform || '—'} ·{' '}
                    {activeReport.deviceInfo.viewport || '—'} ·{' '}
                    {activeReport.deviceInfo.language || '—'}
                  </div>
                )}
              </div>

              {activeReport.attachmentUrl && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#9A8BB8]">
                    <span>Private Attachment ({activeReport.attachmentName || 'screenshot'})</span>
                    <a
                      href={activeReport.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#FFD978] hover:underline"
                    >
                      Open full image
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <img
                    src={activeReport.attachmentUrl}
                    alt="User attached screenshot"
                    className="max-h-52 rounded-xl border border-[#6638B8]/40 object-contain bg-[#0B0815]"
                  />
                </div>
              )}

              {/* Admin Internal Triage Summary Note (Never visible to players) */}
              <div className="rounded-xl border border-[#FFAA45]/35 bg-[#2A1912]/45 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-notes-summary"
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FFAA45]"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Internal Admin Notes (Admins Only)</span>
                  </label>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleUpdate({ adminNotes: adminNotesDraft })}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#FFAA45]/50 bg-[#FFAA45]/15 px-2.5 py-1 text-[11px] font-bold text-[#FFAA45] hover:bg-[#FFAA45]/25 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    Save Admin Notes
                  </button>
                </div>
                <textarea
                  id="admin-notes-summary"
                  rows={2}
                  maxLength={4000}
                  value={adminNotesDraft}
                  onChange={e => setAdminNotesDraft(e.target.value)}
                  placeholder="Private administrator triage summary, root cause, or follow-up notes..."
                  className="w-full rounded-xl border border-[#5C3A20] bg-[#0E0A1B] px-3 py-2 text-xs text-white placeholder-[#7D6659] focus:border-[#FFAA45] focus:outline-none"
                />
              </div>

              {/* Replies & Internal Notes Thread */}
              <div className="border-t border-[#492D7A]/45 pt-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFD978]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Conversation &amp; Internal Moderator Notes</span>
                </div>

                {activeReport.replies && activeReport.replies.length > 0 && (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {activeReport.replies.map(r => (
                      <div
                        key={r.id}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${
                          r.isInternal
                            ? 'border-[#FFAA45]/45 bg-[#3D2512]/40'
                            : 'border-[#E7B94F]/35 bg-[#1D1336]/90'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`inline-flex items-center gap-1 font-bold ${
                              r.isInternal ? 'text-[#FFAA45]' : 'text-[#FFD978]'
                            }`}
                          >
                            {r.isInternal ? (
                              <>
                                <Lock className="w-3 h-3" />
                                Internal Note ({r.senderName || 'Admin'})
                              </>
                            ) : (
                              <>
                                <MessageSquare className="w-3 h-3" />
                                Public Reply ({r.senderName || 'Admin'})
                              </>
                            )}
                          </span>
                          <span className="font-mono text-[#8E7FB0]">
                            {formatFeedbackTimestamp(r.createdAt)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-[#F2ECFF] leading-relaxed">
                          {r.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Composer */}
                <form onSubmit={handleSendReply} className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReplyMode('public')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] font-bold cursor-pointer ${
                        replyMode === 'public'
                          ? 'border-[#E7B94F]/75 bg-[#E7B94F]/15 text-[#FFD978]'
                          : 'border-[#492D7A]/60 bg-[#0E0A1B] text-[#9A8BB8]'
                      }`}
                    >
                      <MessageSquare className="w-3 h-3" />
                      Public Reply (Notifies Player)
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyMode('internal')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] font-bold cursor-pointer ${
                        replyMode === 'internal'
                          ? 'border-[#FFAA45]/75 bg-[#FFAA45]/15 text-[#FFAA45]'
                          : 'border-[#492D7A]/60 bg-[#0E0A1B] text-[#9A8BB8]'
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      Internal Note (Admins Only)
                    </button>
                  </div>

                  {replyMode === 'internal' && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#FFAA45]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Internal notes are never visible to ordinary players.</span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      rows={2}
                      maxLength={3000}
                      value={replyText}
                      onChange={e => setReplyText(e.target.value)}
                      placeholder={
                        replyMode === 'internal'
                          ? 'Add private investigation notes for moderators...'
                          : 'Write a public reply to the submitting champion...'
                      }
                      className="flex-1 rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3.5 py-2 text-xs text-white placeholder-[#6D5F8A] focus:border-[#E7B94F] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyAction || !replyText.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E7B94F] to-[#FFD978] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#170F29] disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {replyMode === 'internal' ? 'Save Note' : 'Send Reply'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
