import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Bug,
  CheckCheck,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  KeyRound,
  LifeBuoy,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import type {
  FeedbackAdminNotificationItem,
  FeedbackReportRecord,
  FeedbackReportStatus,
  FeedbackSubmissionType,
} from '../../types/game';
import {
  BUG_REPORT_OPTIONS,
  GENERAL_FEEDBACK_OPTIONS,
  fetchAdminFeedbackList,
  fetchAdminFeedbackNotifications,
  fetchMyFeedbackReports,
  markAdminFeedbackNotificationsRead,
  submitFeedbackReport,
  updateAdminFeedbackStatus,
} from '../../services/feedbackService';
import { FeatureBanner, FeatureTabBar } from '../Theme/FeatureThemePrimitives';
import { RpgSubTabTransition } from '../Motion/RpgMotionPrimitives';
import { pushCyberToast } from '../../utils/cyberToastBus';

type CenterSubTab = 'submit' | 'history' | 'admin';

const STATUS_BADGE_MAP: Record<FeedbackReportStatus, string> = {
  New: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
  'Under Review': 'border-blue-400/50 bg-blue-500/15 text-blue-200',
  'In Progress': 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  Resolved: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  Closed: 'border-slate-500/50 bg-slate-700/30 text-slate-300',
};

const ALL_STATUSES: FeedbackReportStatus[] = [
  'New',
  'Under Review',
  'In Progress',
  'Resolved',
  'Closed',
];

const formatDateTime = (iso: string): string => {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const FeedbackCenterView: React.FC = () => {
  const { user, refreshNotificationsState } = useGame();
  const [subTab, setSubTab] = useState<CenterSubTab>('submit');

  // Form state
  const [submissionType, setSubmissionType] = useState<FeedbackSubmissionType>('bug_report');
  const [category, setCategory] = useState<string>(BUG_REPORT_OPTIONS[0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [attachmentFilename, setAttachmentFilename] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [submitOutcome, setSubmitOutcome] = useState<{
    type: 'success' | 'error';
    message: string;
    detail?: string;
    reportId?: string;
  } | null>(null);

  // User submission history
  const [myReports, setMyReports] = useState<FeedbackReportRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Admin state (admin key stored strictly in JS memory, never localStorage)
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [activeAdminKey, setActiveAdminKey] = useState('');
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminReports, setAdminReports] = useState<FeedbackReportRecord[]>([]);
  const [adminAlerts, setAdminAlerts] = useState<FeedbackAdminNotificationItem[]>([]);
  const [adminUnreadCount, setAdminUnreadCount] = useState(0);
  const [adminEmailConfigured, setAdminEmailConfigured] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminTypeFilter, setAdminTypeFilter] = useState<string>('');
  const [adminStatusFilter, setAdminStatusFilter] = useState<string>('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  const categoryOptions = useMemo(
    () => (submissionType === 'general_feedback' ? GENERAL_FEEDBACK_OPTIONS : BUG_REPORT_OPTIONS),
    [submissionType]
  );

  useEffect(() => {
    setCategory(
      submissionType === 'general_feedback'
        ? GENERAL_FEEDBACK_OPTIONS[0]
        : BUG_REPORT_OPTIONS[0]
    );
  }, [submissionType]);

  const loadMyHistory = useCallback(async () => {
    if (!user?.id) return;
    setHistoryLoading(true);
    setHistoryError(null);
    const res = await fetchMyFeedbackReports(user.id);
    if (res.success) {
      setMyReports(res.reports);
    } else {
      setHistoryError(res.error || 'Could not load your feedback history.');
    }
    setHistoryLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadMyHistory();
  }, [loadMyHistory]);

  const loadAdminConsole = useCallback(
    async (keyOverride?: string) => {
      const effectiveKey = keyOverride !== undefined ? keyOverride : activeAdminKey;
      setAdminLoading(true);
      setAdminError(null);
      const [listRes, alertsRes] = await Promise.all([
        fetchAdminFeedbackList({
          userId: user?.id,
          adminKey: effectiveKey,
          submissionType: adminTypeFilter || undefined,
          status: adminStatusFilter || undefined,
        }),
        fetchAdminFeedbackNotifications({
          userId: user?.id,
          adminKey: effectiveKey,
        }),
      ]);
      if (listRes.success) {
        setAdminUnlocked(true);
        setAdminReports(listRes.reports);
        setAdminEmailConfigured(listRes.emailConfigured);
        setAdminUnreadCount(
          alertsRes.success ? alertsRes.unreadCount : listRes.unreadNotificationsCount
        );
        if (alertsRes.success) {
          setAdminAlerts(alertsRes.notifications);
        }
      } else {
        setAdminUnlocked(false);
        setAdminError(listRes.error || 'Admin verification required.');
      }
      setAdminLoading(false);
    },
    [activeAdminKey, adminStatusFilter, adminTypeFilter, user?.id]
  );

  useEffect(() => {
    if (subTab === 'admin') {
      void loadAdminConsole();
    }
  }, [subTab, loadAdminConsole]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowedMimes.has(file.type)) {
      setSubmitOutcome({
        type: 'error',
        message: 'Unsupported screenshot format. Please choose a PNG, JPEG, or WebP image.',
      });
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setSubmitOutcome({
        type: 'error',
        message: 'Screenshot must be 2 MB or smaller.',
      });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentDataUrl(reader.result);
        setAttachmentFilename(file.name);
        setSubmitOutcome(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const clearAttachment = () => {
    setAttachmentDataUrl(null);
    setAttachmentFilename(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (cleanTitle.length < 3) {
      setSubmitOutcome({
        type: 'error',
        message: 'Please enter a concise title (at least 3 characters).',
      });
      return;
    }
    if (cleanDesc.length < 10) {
      setSubmitOutcome({
        type: 'error',
        message: 'Please describe the feedback or bug in detail (at least 10 characters).',
      });
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setSubmitOutcome(null);

    try {
      const res = await submitFeedbackReport({
        userId: user?.id,
        username: user?.username,
        submissionType,
        category,
        title: cleanTitle,
        description: cleanDesc,
        attachmentDataUrl,
        attachmentFilename,
      });

      if (!res.success || !res.report) {
        setSubmitOutcome({
          type: 'error',
          message: res.error || 'Could not submit your report.',
        });
        return;
      }

      setTitle('');
      setDescription('');
      clearAttachment();
      setMyReports(prev => [res.report!, ...prev]);
      setSubmitOutcome({
        type: 'success',
        reportId: res.report.id,
        message: `Submission recorded (ID: ${res.report.id}).`,
        detail: res.emailNotice,
      });
      pushCyberToast({
        title:
          submissionType === 'bug_report' ? 'Bug Report Recorded' : 'Feedback Submitted',
        message: `Tracked under "${category}" (${res.report.id}).`,
        rarity: 'rare',
      });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleAdminUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = adminKeyInput.trim();
    setActiveAdminKey(trimmed);
    await loadAdminConsole(trimmed);
  };

  const handleStatusChange = async (reportId: string, nextStatus: FeedbackReportStatus) => {
    setStatusBusyId(reportId);
    const notes = noteDrafts[reportId];
    const res = await updateAdminFeedbackStatus({
      userId: user?.id,
      adminKey: activeAdminKey,
      reportId,
      status: nextStatus,
      adminNotes: notes,
    });
    setStatusBusyId(null);
    if (!res.success || !res.report) {
      setAdminError(res.error || 'Failed to update status.');
      return;
    }
    setAdminReports(prev => prev.map(r => (r.id === reportId ? res.report! : r)));
    setMyReports(prev => prev.map(r => (r.id === reportId ? res.report! : r)));
    void refreshNotificationsState('all');
    pushCyberToast({
      title: 'Status Updated',
      message: `Report marked as ${nextStatus} and user notified.`,
      rarity: 'epic',
    });
  };

  const handleMarkAdminAlertsRead = async (notificationId?: string) => {
    const res = await markAdminFeedbackNotificationsRead({
      userId: user?.id,
      adminKey: activeAdminKey,
      notificationId,
      markAll: !notificationId,
    });
    if (res.success) {
      const nowIso = new Date().toISOString();
      setAdminAlerts(prev =>
        prev.map(a =>
          !notificationId || a.id === notificationId ? { ...a, readAt: a.readAt || nowIso } : a
        )
      );
      setAdminUnreadCount(res.unreadCount ?? 0);
    }
  };

  const openCount = myReports.filter(
    r => r.status === 'New' || r.status === 'Under Review' || r.status === 'In Progress'
  ).length;
  const resolvedCount = myReports.filter(
    r => r.status === 'Resolved' || r.status === 'Closed'
  ).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <FeatureBanner themeId="dashboard">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">
              Support &amp; Quality Dispatch
            </span>
            <h1 className="mt-1 font-['Cinzel'] text-2xl font-black tracking-tight text-white sm:text-3xl">
              FEEDBACK &amp; BUG REPORTS
            </h1>
            <p className="mt-1 max-w-xl text-xs text-slate-300 sm:text-sm">
              Share suggestions, report gameplay or XP issues, attach screenshots, and track live resolution updates on your account.
            </p>
          </div>
          <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Submitted</div>
              <div className="text-lg font-black text-white">{myReports.length}</div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Active</div>
              <div className="text-lg font-black text-cyan-300">{openCount}</div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Resolved</div>
              <div className="text-lg font-black text-emerald-300">{resolvedCount}</div>
            </div>
          </div>
        </div>
      </FeatureBanner>

      <FeatureTabBar
        themeId="dashboard"
        layoutId="feedback-center-tabs"
        activeId={subTab}
        onSelect={setSubTab}
        tabs={[
          { id: 'submit', label: 'Submit Report', icon: MessageSquarePlus },
          { id: 'history', label: 'My Submissions', icon: Clock, badge: myReports.length || undefined },
          {
            id: 'admin',
            label: 'Admin Triage',
            icon: ShieldCheck,
            badge: adminUnreadCount > 0 ? adminUnreadCount : undefined,
          },
        ]}
        className="w-fit"
      />

      <RpgSubTabTransition tabKey={subTab}>
        {subTab === 'submit' && (
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border border-[#1E3A63]/80 bg-[#070E22]/90 p-5 sm:p-7"
          >
            {/* Type Switcher */}
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-300">
                Submission Type
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSubmissionType('bug_report')}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                    submissionType === 'bug_report'
                      ? 'border-cyan-400/70 bg-gradient-to-r from-[#1677FF]/25 to-[#00D9FF]/15 text-white'
                      : 'border-white/10 bg-[#0A1328]/70 text-slate-300 hover:border-cyan-400/35'
                  }`}
                >
                  <Bug className="h-5 w-5 shrink-0 text-cyan-300" />
                  <div>
                    <div className="text-sm font-bold">Bug Report</div>
                    <div className="text-[11px] text-slate-400">
                      Gameplay, XP, Dungeons, AI Vision, Auth, or UI bugs
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setSubmissionType('general_feedback')}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                    submissionType === 'general_feedback'
                      ? 'border-cyan-400/70 bg-gradient-to-r from-[#1677FF]/25 to-[#00D9FF]/15 text-white'
                      : 'border-white/10 bg-[#0A1328]/70 text-slate-300 hover:border-cyan-400/35'
                  }`}
                >
                  <Sparkles className="h-5 w-5 shrink-0 text-amber-300" />
                  <div>
                    <div className="text-sm font-bold">General Feedback</div>
                    <div className="text-[11px] text-slate-400">
                      Suggestions, Feature requests, Improvement ideas
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Category + Short Title */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[240px_1fr]">
              <div>
                <label
                  htmlFor="feedback-category"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Related Feature / Category
                </label>
                <select
                  id="feedback-category"
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#1E3A63] bg-[#060B1A] px-3 py-2.5 text-xs font-semibold text-white focus:border-cyan-400 focus:outline-none"
                >
                  {categoryOptions.map(opt => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="feedback-title"
                    className="text-xs font-bold uppercase tracking-wider text-slate-300"
                  >
                    Short Title
                  </label>
                  <span className="font-mono text-[10px] text-slate-500">
                    {title.trim().length} / 140
                  </span>
                </div>
                <input
                  id="feedback-title"
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder={
                    submissionType === 'bug_report'
                      ? 'e.g., Floor 4 boss HP display overlapped on mobile'
                      : 'e.g., Add weekly guild dungeon challenge milestone'
                  }
                  className="w-full rounded-xl border border-[#1E3A63] bg-[#060B1A] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>
            </div>

            {/* Detailed Description */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="feedback-description"
                  className="text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Detailed Description
                </label>
                <span className="font-mono text-[10px] text-slate-500">
                  {description.trim().length} / 4000
                </span>
              </div>
              <textarea
                id="feedback-description"
                rows={5}
                maxLength={4000}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder={
                  submissionType === 'bug_report'
                    ? 'Include steps to reproduce, what you expected vs what happened, and your device/browser if applicable...'
                    : 'Describe your suggestion or improvement idea and how it helps your training or progression...'
                }
                className="w-full rounded-xl border border-[#1E3A63] bg-[#060B1A] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                required
              />
            </div>

            {/* Optional Screenshot Upload */}
            <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#050915]/80 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <ImageIcon className="h-5 w-5 shrink-0 text-cyan-300" />
                <div>
                  <div className="text-xs font-bold text-white">
                    Optional Screenshot Attachment
                  </div>
                  <div className="text-[11px] text-slate-400">
                    PNG, JPEG, or WebP up to 2 MB.
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                  id="feedback-screenshot-input"
                />
                <label
                  htmlFor="feedback-screenshot-input"
                  className="cursor-pointer rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
                >
                  {attachmentFilename ? 'Replace Image' : 'Attach Screenshot'}
                </label>
                {attachmentDataUrl && (
                  <button
                    type="button"
                    onClick={clearAttachment}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>

            {attachmentDataUrl && (
              <div className="flex items-center gap-3 rounded-xl border border-cyan-400/25 bg-[#060B1A] p-3">
                <img
                  src={attachmentDataUrl}
                  alt="Attached screenshot preview"
                  className="h-16 w-24 rounded-lg border border-white/10 object-cover"
                />
                <div className="min-w-0 text-xs">
                  <div className="truncate font-semibold text-white">{attachmentFilename}</div>
                  <div className="text-[11px] text-emerald-300">Validated image ready for upload</div>
                </div>
              </div>
            )}

            {submitOutcome && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
                  submitOutcome.type === 'success'
                    ? 'border-emerald-400/45 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-400/45 bg-rose-500/10 text-rose-200'
                }`}
              >
                {submitOutcome.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                )}
                <div className="space-y-0.5">
                  <div className="font-bold">{submitOutcome.message}</div>
                  {submitOutcome.detail && (
                    <div className="text-[11px] text-slate-300">{submitOutcome.detail}</div>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <span className="text-[11px] text-slate-400">
                Associated securely with your account ({user?.username || user?.id}).
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#041022] shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}

        {subTab === 'history' && (
          <div className="space-y-4">
            {historyError && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                {historyError}
              </div>
            )}

            {historyLoading ? (
              <div className="rounded-2xl border border-white/10 bg-[#070E22]/70 p-8 text-center text-xs text-slate-400">
                Loading your submission history...
              </div>
            ) : myReports.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#070E22]/70 p-10 text-center space-y-2">
                <LifeBuoy className="mx-auto h-8 w-8 text-cyan-400/70" />
                <div className="text-sm font-bold text-white">No Reports Submitted Yet</div>
                <p className="text-xs text-slate-400">
                  Any feedback or bug reports you submit will appear here with live status tracking.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-[#1E3A63]/75 bg-[#070E22]/90">
                {myReports.map(report => (
                  <div key={report.id} className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="font-mono text-slate-400">{report.id}</span>
                          <span className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 font-semibold text-cyan-300">
                            {report.submissionType === 'bug_report' ? 'Bug Report' : 'General Feedback'}
                          </span>
                          <span className="text-slate-300">{report.category}</span>
                        </div>
                        <h3 className="text-sm font-bold text-white">{report.title}</h3>
                      </div>

                      <span
                        className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
                          STATUS_BADGE_MAP[report.status] || STATUS_BADGE_MAP.New
                        }`}
                      >
                        {report.status}
                      </span>
                    </div>

                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                      {report.description}
                    </p>

                    {report.attachmentUrl && (
                      <div className="pt-1">
                        <img
                          src={report.attachmentUrl}
                          alt="Report screenshot"
                          className="max-h-36 rounded-lg border border-white/10 object-contain"
                        />
                      </div>
                    )}

                    {report.adminNotes && (
                      <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">
                        <span className="font-bold text-cyan-300">Admin Update:</span>{' '}
                        {report.adminNotes}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 font-mono">
                      <span>Submitted {formatDateTime(report.createdAt)}</span>
                      <span>
                        Last updated {formatDateTime(report.updatedAt)} · Email:{' '}
                        {report.emailStatus === 'sent'
                          ? 'Delivered'
                          : report.emailStatus === 'not_configured'
                          ? 'Server email pending config'
                          : report.emailStatus === 'failed'
                          ? 'Delivery failed (stored safely)'
                          : 'Pending'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {subTab === 'admin' && (
          <div className="space-y-5">
            {!adminUnlocked ? (
              <form
                onSubmit={handleAdminUnlock}
                className="rounded-2xl border border-[#1E3A63] bg-[#070E22]/90 p-6 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-cyan-300" />
                  <div>
                    <h3 className="font-['Cinzel'] text-base font-black text-white">
                      Authorized Admin Verification
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      This triage panel verifies admin permissions on the server via your admin account email or server-configured admin key.
                    </p>
                  </div>
                </div>

                {adminError && (
                  <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    {adminError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    value={adminKeyInput}
                    onChange={e => setAdminKeyInput(e.target.value)}
                    placeholder="Enter Admin Key (optional if signed in as admin)"
                    className="min-w-[260px] flex-1 rounded-xl border border-[#1E3A63] bg-[#060B1A] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={adminLoading}
                    className="rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-4 py-2 text-xs font-bold text-[#041022] hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    {adminLoading ? 'Verifying...' : 'Unlock Triage'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                {/* Admin Notifications Bar */}
                <div className="rounded-2xl border border-cyan-400/30 bg-[#070E22]/90 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Bell className="h-4 w-4 text-cyan-300" />
                      <span>
                        Admin Inbox Alerts ({adminUnreadCount} unread)
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        · Email Dispatch:{' '}
                        {adminEmailConfigured ? 'Configured' : 'Not configured (SMTP/RESEND env missing)'}
                      </span>
                    </div>
                    {adminUnreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAdminAlertsRead()}
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark All Read
                      </button>
                    )}
                  </div>

                  {adminAlerts.length > 0 && (
                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                      {adminAlerts.slice(0, 12).map(alert => (
                        <div
                          key={alert.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                            alert.readAt
                              ? 'border-white/5 bg-[#050915]/60 text-slate-400'
                              : 'border-cyan-400/35 bg-cyan-500/10 text-white'
                          }`}
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono text-[10px] uppercase text-cyan-300 mr-2">
                              {alert.category}
                            </span>
                            <span className="font-semibold">{alert.title}</span>
                            <span className="ml-2 text-[10px] text-slate-400">
                              {formatDateTime(alert.createdAt)}
                            </span>
                          </div>
                          {!alert.readAt && (
                            <button
                              type="button"
                              onClick={() => void handleMarkAdminAlertsRead(alert.id)}
                              className="shrink-0 text-[10px] font-bold text-cyan-300 hover:underline cursor-pointer"
                            >
                              Mark Read
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Filters */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={adminTypeFilter}
                    onChange={e => setAdminTypeFilter(e.target.value)}
                    className="rounded-lg border border-[#1E3A63] bg-[#060B1A] px-3 py-1.5 text-xs text-white"
                  >
                    <option value="">All Types</option>
                    <option value="bug_report">Bug Reports</option>
                    <option value="general_feedback">General Feedback</option>
                  </select>
                  <select
                    value={adminStatusFilter}
                    onChange={e => setAdminStatusFilter(e.target.value)}
                    className="rounded-lg border border-[#1E3A63] bg-[#060B1A] px-3 py-1.5 text-xs text-white"
                  >
                    <option value="">All Statuses</option>
                    {ALL_STATUSES.map(st => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Admin Report Management List */}
                <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-[#1E3A63]/75 bg-[#070E22]/90">
                  {adminReports.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No matching reports found.
                    </div>
                  ) : (
                    adminReports.map(report => (
                      <div key={report.id} className="p-4 sm:p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-mono text-slate-400">{report.id}</span>
                              <span className="rounded border border-white/15 px-1.5 py-0.5 text-cyan-300">
                                {report.submissionType === 'bug_report' ? 'Bug' : 'Feedback'}
                              </span>
                              <span className="text-slate-300">{report.category}</span>
                              <span className="font-mono text-slate-500">
                                User: {report.username || report.userId}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-white">{report.title}</h4>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={report.status}
                              disabled={statusBusyId === report.id}
                              onChange={e =>
                                void handleStatusChange(
                                  report.id,
                                  e.target.value as FeedbackReportStatus
                                )
                              }
                              className="rounded-lg border border-cyan-400/40 bg-[#060B1A] px-2.5 py-1 text-xs font-bold text-white"
                            >
                              {ALL_STATUSES.map(st => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <p className="whitespace-pre-wrap text-xs text-slate-300">
                          {report.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={noteDrafts[report.id] ?? report.adminNotes ?? ''}
                            onChange={e =>
                              setNoteDrafts(prev => ({ ...prev, [report.id]: e.target.value }))
                            }
                            placeholder="Optional admin note sent to user on status change..."
                            className="min-w-[240px] flex-1 rounded-lg border border-white/10 bg-[#050915] px-3 py-1.5 text-xs text-white placeholder-slate-500"
                          />
                          <button
                            type="button"
                            disabled={statusBusyId === report.id}
                            onClick={() => void handleStatusChange(report.id, report.status)}
                            className="rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                          >
                            Save Note
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </RpgSubTabTransition>
    </div>
  );
};
