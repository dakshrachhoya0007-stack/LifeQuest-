import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  LifeBuoy,
  MessageSquare,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  FeedbackNotificationItem,
  FeedbackReportRecord,
  FeedbackReportStatus,
} from '../../types/game';
import {
  FEEDBACK_CATEGORY_OPTIONS,
  FEEDBACK_PRIORITY_OPTIONS,
  FEEDBACK_STATUS_OPTIONS,
} from '../../services/feedbackService';
import {
  PENDING_STATUS_FLOW_ORDER,
  PRIORITY_STYLE_MAP,
  STATUS_FLOW_ORDER,
  STATUS_STYLE_MAP,
  formatFeedbackTimestamp,
  formatResolutionDuration,
} from './feedbackUiUtils';

interface MyFeedbackDashboardProps {
  reports: FeedbackReportRecord[];
  loading: boolean;
  error: string | null;
  notifications: FeedbackNotificationItem[];
  unreadNotificationsCount: number;
  onMarkNotificationsRead: (notificationId?: string) => Promise<void>;
  onSwitchToSubmit: () => void;
}

const StatusTimeline: React.FC<{ status: FeedbackReportStatus }> = ({ status }) => {
  const isClosed = status === 'Closed';
  const isRejected = status === 'Rejected';
  const isModernFlow =
    status === 'Pending' || status === 'Reviewing' || status === 'Resolved';

  let steps: Array<{ label: string; active: boolean; rejected?: boolean }>;
  if (isRejected) {
    steps = [
      { label: 'Pending', active: true },
      { label: 'Reviewing', active: true },
      { label: 'Rejected', active: true, rejected: true },
    ];
  } else if (isModernFlow) {
    const modernIdx = Math.max(0, PENDING_STATUS_FLOW_ORDER.indexOf(status));
    steps = [
      { label: 'Pending', active: modernIdx >= 0 },
      { label: 'Reviewing', active: modernIdx >= 1 },
      { label: 'Resolved', active: modernIdx >= 2 },
    ];
  } else {
    const activeIndex = isClosed ? 3 : Math.max(0, STATUS_FLOW_ORDER.indexOf(status));
    steps = [
      { label: 'Submitted', active: activeIndex >= 0 },
      { label: 'Under Review', active: activeIndex >= 1 },
      { label: 'In Progress', active: activeIndex >= 2 },
      { label: isClosed ? 'Closed' : 'Resolved', active: activeIndex >= 3 },
    ];
  }

  return (
    <div className="flex items-center gap-2 overflow-x-auto py-1">
      {steps.map((step, idx) => (
        <React.Fragment key={step.label}>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`w-2.5 h-2.5 rounded-full transition-colors ${
                step.rejected
                  ? 'bg-[#FF5263] shadow-[0_0_8px_rgba(255,82,99,0.65)]'
                  : step.active
                  ? 'bg-[#00E5FF] shadow-[0_0_8px_rgba(0,229,255,0.65)]'
                  : 'bg-[#1C2935]'
              }`}
            />
            <span
              className={`text-[11px] font-semibold ${
                step.rejected
                  ? 'text-[#FF5263]'
                  : step.active
                  ? 'text-[#F5F7FA]'
                  : 'text-[#687586]'
              }`}
            >
              {step.label}
            </span>
          </div>
          {idx < steps.length - 1 && (
            <div
              className={`h-0.5 flex-1 min-w-[20px] rounded-full ${
                steps[idx + 1].active
                  ? steps[idx + 1].rejected
                    ? 'bg-[#FF5263]/60'
                    : 'bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]'
                  : 'bg-[#1C2935]'
              }`}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

export const MyFeedbackDashboard: React.FC<MyFeedbackDashboardProps> = ({
  reports,
  loading,
  error,
  notifications,
  unreadNotificationsCount,
  onMarkNotificationsRead,
  onSwitchToSubmit,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter(r => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (categoryFilter && r.category !== categoryFilter) return false;
      if (priorityFilter && r.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${r.ticketNumber} ${r.title} ${r.category} ${r.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, search, statusFilter, categoryFilter, priorityFilter]);

  const activeReport = useMemo(() => {
    if (selectedId) {
      const found = filteredReports.find(r => r.id === selectedId);
      if (found) return found;
    }
    return filteredReports[0] || null;
  }, [filteredReports, selectedId]);

  return (
    <div className="space-y-5">
      {/* Player Feedback Updates Feed */}
      {(unreadNotificationsCount > 0 || notifications.length > 0) && (
        <div className="lq-card rounded-2xl border border-[#1C2935] bg-[#0B1018] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowNotifs(v => !v)}
              className="inline-flex items-center gap-2 text-xs font-bold text-[#F5F7FA] hover:text-[#00E5FF] cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[#00E5FF]" />
              <span>Feedback Updates</span>
              <span className="font-mono text-[11px] text-[#A3AFBF] tabular-nums">
                ({unreadNotificationsCount} unread · {notifications.length} total)
              </span>
            </button>

            <div className="flex items-center gap-2">
              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={() => void onMarkNotificationsRead()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark All Read
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNotifs(v => !v)}
                className="text-[11px] font-semibold text-[#00E5FF] hover:underline cursor-pointer"
              >
                {showNotifs ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {showNotifs && notifications.length > 0 && (
            <div className="mt-3 max-h-48 overflow-y-auto divide-y divide-[#1C2935] border-t border-[#1C2935]">
              {notifications.slice(0, 15).map(n => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(n.submissionId);
                      if (!n.isRead) void onMarkNotificationsRead(n.id);
                    }}
                    className="min-w-0 text-left flex-1 cursor-pointer"
                  >
                    <span
                      className={`block truncate ${
                        n.isRead ? 'text-[#687586]' : 'font-semibold text-[#F5F7FA]'
                      }`}
                    >
                      {n.message}
                    </span>
                    <span className="text-[10px] font-mono text-[#687586]">
                      {formatFeedbackTimestamp(n.createdAt)}
                    </span>
                  </button>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void onMarkNotificationsRead(n.id)}
                      className="shrink-0 text-[10px] font-bold text-[#00E5FF] hover:underline cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#687586] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by ticket ID (LQ-...), title, or description..."
            className="w-full rounded-xl border border-[#1C2935] bg-[#050609] pl-9 pr-3.5 py-2 text-xs text-[#F5F7FA] placeholder-[#687586] focus:border-[#00E5FF] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-xl border border-[#1C2935] bg-[#050609] px-3 py-2 text-xs text-[#F5F7FA] focus:border-[#00E5FF] focus:outline-none"
        >
          <option value="">All Statuses</option>
          {FEEDBACK_STATUS_OPTIONS.map(st => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-xl border border-[#1C2935] bg-[#050609] px-3 py-2 text-xs text-[#F5F7FA] focus:border-[#00E5FF] focus:outline-none"
        >
          <option value="">All Categories</option>
          {FEEDBACK_CATEGORY_OPTIONS.map(cat => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={e => setPriorityFilter(e.target.value)}
          aria-label="Filter by priority"
          className="rounded-xl border border-[#1C2935] bg-[#050609] px-3 py-2 text-xs text-[#F5F7FA] focus:border-[#00E5FF] focus:outline-none"
        >
          <option value="">All Priorities</option>
          {FEEDBACK_PRIORITY_OPTIONS.map(p => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FF5263]/45 bg-[#FF5263]/12 px-4 py-3 text-xs text-[#FF5263]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="lq-card rounded-2xl border border-[#1C2935] bg-[#0B1018] p-10 text-center text-xs text-[#687586]">
          Loading your Feedback Centre tickets...
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="lq-card rounded-2xl border border-[#1C2935] bg-[#0B1018] p-10 text-center space-y-3">
          <LifeBuoy className="mx-auto h-9 w-9 text-[#00E5FF]/75" />
          <div className="font-['Space_Grotesk'] text-base font-bold text-[#F5F7FA]">
            {reports.length === 0 ? 'No Tickets Submitted Yet' : 'No Matching Tickets'}
          </div>
          <p className="text-xs text-[#A3AFBF] max-w-md mx-auto">
            {reports.length === 0
              ? 'Submit a bug report, gameplay suggestion, or feature request to track status updates and studio replies here.'
              : 'Try adjusting your search or filter criteria.'}
          </p>
          {reports.length === 0 && (
            <button
              type="button"
              onClick={onSwitchToSubmit}
              className="lq-btn lq-btn-primary text-[#050609] rounded-xl px-5 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer"
            >
              Submit First Report
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
          {/* Ticket List */}
          <div className="lq-card rounded-2xl border border-[#1C2935] bg-[#0B1018] divide-y divide-[#1C2935] overflow-hidden max-h-[680px] overflow-y-auto">
            {filteredReports.map(report => {
              const isSelected = activeReport?.id === report.id;
              const st = STATUS_STYLE_MAP[report.status] || STATUS_STYLE_MAP.Submitted;
              const publicRepliesCount = report.replies?.length || 0;
              return (
                <button
                  key={report.id}
                  type="button"
                  onClick={() => setSelectedId(report.id)}
                  className={`w-full text-left p-4 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#00E5FF]/10 border-l-2 border-[#00E5FF]'
                      : 'hover:bg-[#111A24]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                      {report.ticketNumber}
                    </span>
                    <span className={`font-mono font-semibold ${st.text}`}>
                      {report.status}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#F5F7FA] line-clamp-1">
                    {report.title}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#A3AFBF]">
                    <span className="truncate">
                      {report.category} · {report.priority}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-[#687586]">
                      {publicRepliesCount > 0 ? `${publicRepliesCount} reply` : formatFeedbackTimestamp(report.createdAt).split(',')[0]}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Ticket Detail Inspector */}
          {activeReport && (
            <div className="lq-card rounded-2xl border border-[#1C2935] bg-[#0B1018] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1C2935] pb-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                      {activeReport.ticketNumber}
                    </span>
                    <span className="text-[#687586]" aria-hidden="true">·</span>
                    <span className="text-[#F5F7FA] font-semibold">{activeReport.category}</span>
                    <span className="text-[#687586]" aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        PRIORITY_STYLE_MAP[activeReport.priority]?.text || 'text-[#A3AFBF]'
                      }`}
                    >
                      {activeReport.priority} Priority
                    </span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-lg sm:text-xl font-black text-[#F5F7FA]">
                    {activeReport.title}
                  </h3>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                    STATUS_STYLE_MAP[activeReport.status]?.border
                  } ${STATUS_STYLE_MAP[activeReport.status]?.bg} ${
                    STATUS_STYLE_MAP[activeReport.status]?.text
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      STATUS_STYLE_MAP[activeReport.status]?.dot
                    }`}
                  />
                  {activeReport.status}
                </span>
              </div>

              {/* Animated Status Progression */}
              <div className="rounded-xl border border-[#1C2935] bg-[#050609] px-4 py-3">
                <div className="text-[10px] font-mono uppercase tracking-widest text-[#687586] mb-1.5">
                  Resolution Progress
                </div>
                <StatusTimeline status={activeReport.status} />
              </div>

              {/* Metadata & Timestamps */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-mono text-[#687586] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#00E5FF]" />
                  Submitted: {formatFeedbackTimestamp(activeReport.createdAt)}
                </span>
                <span>Updated: {formatFeedbackTimestamp(activeReport.updatedAt)}</span>
                {activeReport.resolvedAt && (
                  <span className="inline-flex items-center gap-1 text-[#A3FF12]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Resolved: {formatFeedbackTimestamp(activeReport.resolvedAt)} (
                    {formatResolutionDuration(activeReport.resolutionMinutes)})
                  </span>
                )}
              </div>

              {activeReport.isPublicApproved && (
                <div className="flex items-center gap-2 rounded-xl border border-[#FFB547]/40 bg-[#FFB547]/10 px-3.5 py-2.5 text-xs text-[#FFB547]">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    Approved for Community Voting ({activeReport.voteCount ?? 0} votes).
                  </span>
                </div>
              )}

              {activeReport.duplicateOfTicketNumber && (
                <div className="rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3.5 py-2.5 text-xs text-[#00E5FF]">
                  Linked as a duplicate of ticket{' '}
                  <span className="font-mono font-bold">{activeReport.duplicateOfTicketNumber}</span>.
                </div>
              )}

              {/* Description & Optional Fields */}
              <div className="space-y-3 text-xs leading-relaxed text-[#F5F7FA]">
                <p className="whitespace-pre-wrap">{activeReport.description}</p>

                {activeReport.reproductionSteps && (
                  <div className="border-t border-[#1C2935] pt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#00E5FF] mb-1">
                      Steps to Reproduce
                    </div>
                    <p className="whitespace-pre-wrap text-[#A3AFBF]">
                      {activeReport.reproductionSteps}
                    </p>
                  </div>
                )}

                {(activeReport.expectedBehavior || activeReport.actualBehavior) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#1C2935] pt-3">
                    {activeReport.expectedBehavior && (
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#A3FF12] mb-1">
                          Expected Behaviour
                        </div>
                        <p className="whitespace-pre-wrap text-[#A3AFBF]">
                          {activeReport.expectedBehavior}
                        </p>
                      </div>
                    )}
                    {activeReport.actualBehavior && (
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#FF5263] mb-1">
                          Actual Behaviour
                        </div>
                        <p className="whitespace-pre-wrap text-[#A3AFBF]">
                          {activeReport.actualBehavior}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Attachment Preview */}
              {activeReport.attachmentUrl && (
                <div className="border-t border-[#1C2935] pt-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#A3AFBF]">
                    <span>Attached Screenshot ({activeReport.attachmentName || 'image'})</span>
                    <a
                      href={activeReport.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline"
                    >
                      Open full image
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <img
                    src={activeReport.attachmentUrl}
                    alt="Submission attachment"
                    className="max-h-56 rounded-xl border border-[#1C2935] object-contain bg-[#050609]"
                  />
                </div>
              )}

              {/* Public Administrator Replies */}
              <div className="border-t border-[#1C2935] pt-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                  <MessageSquare className="w-4 h-4" />
                  <span>Studio Replies ({activeReport.replies?.length || 0})</span>
                </div>

                {!activeReport.replies || activeReport.replies.length === 0 ? (
                  <p className="text-xs text-[#687586]">
                    No administrator replies yet. You will receive an in-app alert when our team responds.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeReport.replies.map(reply => (
                      <div
                        key={reply.id}
                        className="rounded-xl border border-[#00E5FF]/35 bg-[#111A24] px-4 py-3 space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-[#00E5FF]">
                            {reply.senderName || 'LIFEQUEST Moderator'}
                          </span>
                          <span className="font-mono text-[#687586]">
                            {formatFeedbackTimestamp(reply.createdAt)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-xs text-[#F5F7FA] leading-relaxed">
                          {reply.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
