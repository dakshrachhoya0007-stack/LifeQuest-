import React, { useCallback, useEffect, useState } from 'react';
import {
  Bug,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lightbulb,
  Pin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type {
  CommunityTesterHubSummary,
  FeedbackCategory,
} from '../../types/game';
import {
  fetchTesterHubSummary,
  recordTesterHubProgress,
} from '../../services/feedbackService';
import { pushCyberToast } from '../../utils/cyberToastBus';

interface CommunityTestingHubPanelProps {
  userId?: string;
  onOpenSubmit: (category: FeedbackCategory) => void;
  onViewMyReports: () => void;
}

const DEFAULT_TESTER_CHECKLIST: Array<{
  taskKey: string;
  taskTitle: string;
  area: string;
}> = [
  {
    taskKey: 'todays_training_completion',
    taskTitle: "Complete a daily session in Fitness Intelligence -> Today's Training",
    area: 'Fitness Intelligence',
  },
  {
    taskKey: 'unified_attribute_sync',
    taskTitle: 'Verify Strength, Endurance, Discipline & Consistency update on Progress & Dashboard',
    area: 'Attributes',
  },
  {
    taskKey: 'skill_tree_gold_exchange',
    taskTitle: 'Verify Gold-to-SP Exchange & Constellation Skill unlock flow',
    area: 'Progression',
  },
  {
    taskKey: 'founding_member_single_plan',
    taskTitle: 'Verify Founding Member ₹99 Pre-Registration status & confirmation flow',
    area: 'Founding Member',
  },
  {
    taskKey: 'feedback_ticket_tracking',
    taskTitle: 'Submit a test ticket and confirm it appears under My Feedback',
    area: 'Feedback Centre',
  },
];

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

export const CommunityTestingHubPanel: React.FC<CommunityTestingHubPanelProps> = ({
  userId,
  onOpenSubmit,
  onViewMyReports,
}) => {
  const [summary, setSummary] = useState<CommunityTesterHubSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingTaskKey, setSavingTaskKey] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const loadHub = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchTesterHubSummary(userId);
    if (res.success && res.summary) {
      setSummary(res.summary);
      const initialNotes: Record<string, string> = {};
      for (const entry of res.summary.progress) {
        if (entry.notes) initialNotes[entry.taskKey] = entry.notes;
      }
      setNoteDrafts(prev => ({ ...initialNotes, ...prev }));
    } else {
      setSummary(null);
      setError(res.error || 'Community Testing Hub access requires Community Tester or Admin authorization.');
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  const handleToggleTask = async (
    taskKey: string,
    taskTitle: string,
    nextStatus: 'in_progress' | 'completed'
  ) => {
    setSavingTaskKey(taskKey);
    const res = await recordTesterHubProgress({
      userId,
      taskKey,
      taskTitle,
      status: nextStatus,
      notes: noteDrafts[taskKey] ?? null,
    });
    setSavingTaskKey(null);
    if (res.success && res.entry) {
      setSummary(prev => {
        if (!prev) return prev;
        const filtered = prev.progress.filter(p => p.taskKey !== taskKey);
        return {
          ...prev,
          progress: [res.entry!, ...filtered],
        };
      });
      pushCyberToast({
        title: nextStatus === 'completed' ? 'QA Checkpoint Verified' : 'QA Checkpoint Updated',
        message: taskTitle,
        rarity: nextStatus === 'completed' ? 'rare' : 'common',
      });
    } else {
      setError(res.error || 'Could not update testing progress.');
    }
  };

  if (loading && !summary) {
    return (
      <div className="rounded-2xl border border-[#6638B8]/40 bg-[#130D24]/92 p-8 text-center space-y-3">
        <RefreshCw className="w-5 h-5 text-[#E7B94F] animate-spin mx-auto" />
        <p className="text-xs text-[#C4B7E0]">Verifying Community Tester clearance and loading testing directives...</p>
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="rounded-2xl border border-[#DC2626]/45 bg-[#1C0F1E]/90 p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-[#FCA5A5]">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <h2 className="font-['Cinzel'] text-base font-bold">Community Testing Hub Restricted</h2>
        </div>
        <p className="text-xs text-[#E2D4EC]">{error}</p>
      </div>
    );
  }

  const progressMap = new Map(
    (summary?.progress || []).map(item => [item.taskKey, item])
  );
  const completedCount = DEFAULT_TESTER_CHECKLIST.filter(
    t => progressMap.get(t.taskKey)?.status === 'completed'
  ).length;
  const progressPct = Math.round((completedCount / DEFAULT_TESTER_CHECKLIST.length) * 100);

  return (
    <div className="space-y-6">
      {/* Banner & Quick Actions */}
      <section className="rounded-2xl border border-[#E7B94F]/40 bg-gradient-to-br from-[#23133B]/95 via-[#150E27]/95 to-[#0E0A1B]/98 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-['Cinzel'] font-bold uppercase tracking-[0.18em] text-[#FFD978]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Verified Community Tester Hub · Role: {summary?.role || 'community_tester'}</span>
            </div>
            <h2 className="font-['Cinzel'] text-xl font-black text-[#F7F3FF]">
              QA Directives &amp; Early Feature Verification
            </h2>
            <p className="text-xs text-[#C4B7E0] max-w-2xl">
              Review active test builds published by LIFEQUEST leadership, log verification checkpoints, and send direct bug reports or feature feedback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenSubmit('Bug Report')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E7B94F] to-[#FFD978] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#170F29] hover:brightness-105 cursor-pointer"
            >
              <Bug className="w-3.5 h-3.5" />
              Report Bug
            </button>
            <button
              type="button"
              onClick={() => onOpenSubmit('Feature Request')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#6638B8]/60 bg-[#24143D]/80 px-4 py-2 text-xs font-bold text-[#E8DEFF] hover:border-[#E7B94F]/60 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-[#E7B94F]" />
              Suggest Feature
            </button>
            <button
              type="button"
              onClick={() => void loadHub()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3 py-2 text-xs font-semibold text-[#B9ABD4] hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Tester Checklist Completion Meter */}
        <div className="border-t border-[#6638B8]/30 pt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#E8DEFF]">
              Testing Participation Progress
            </span>
            <span className="font-mono font-bold text-[#FFD978] tabular-nums">
              {completedCount} / {DEFAULT_TESTER_CHECKLIST.length} Completed ({progressPct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#090612] border border-[#3C2566]/70 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#6638B8] to-[#E7B94F] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/45 bg-[#DC2626]/10 px-4 py-3 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Testing Announcements Feed */}
        <section className="lg:col-span-5 rounded-2xl border border-[#6638B8]/40 bg-[#130D24]/92 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#6638B8]/30 pb-3">
            <h3 className="font-['Cinzel'] text-sm font-bold uppercase tracking-wider text-[#FFD978]">
              Testing Focus &amp; Announcements
            </h3>
            <span className="font-mono text-xs text-[#9A8BB8] tabular-nums">
              {summary?.announcements.length || 0} active
            </span>
          </div>

          {!summary || summary.announcements.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#9A8BB8]">
              No testing focus announcements are published right now. Complete the QA verification checklist on the right and report any findings.
            </div>
          ) : (
            <div className="space-y-3">
              {summary.announcements.map(ann => (
                <article
                  key={ann.id}
                  className="rounded-xl border border-[#3C2566]/80 bg-[#0E0A1B]/90 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-[#E7B94F] font-semibold flex items-center gap-1">
                      {ann.isPinned && <Pin className="w-3 h-3" />}
                      {ann.focusArea}
                    </span>
                    <span className="text-[#9A8BB8] tabular-nums">
                      {ann.versionTag} · {formatShortDate(ann.createdAt)}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-[#F7F3FF]">{ann.title}</h4>
                  <p className="text-xs text-[#C4B7E0] whitespace-pre-wrap leading-relaxed">
                    {ann.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Interactive QA Checklist */}
        <section className="lg:col-span-7 rounded-2xl border border-[#6638B8]/40 bg-[#130D24]/92 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#6638B8]/30 pb-3">
            <h3 className="font-['Cinzel'] text-sm font-bold uppercase tracking-wider text-[#FFD978] flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4" />
              QA Verification Checklist
            </h3>
            <span className="text-[11px] text-[#9A8BB8]">Saved per account in database</span>
          </div>

          <div className="space-y-3">
            {DEFAULT_TESTER_CHECKLIST.map(task => {
              const record = progressMap.get(task.taskKey);
              const isDone = record?.status === 'completed';
              const isSaving = savingTaskKey === task.taskKey;
              return (
                <div
                  key={task.taskKey}
                  className={`rounded-xl border p-4 space-y-3 transition ${
                    isDone
                      ? 'border-[#35D69A]/45 bg-[#102320]/45'
                      : 'border-[#3C2566]/80 bg-[#0E0A1B]/85'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[#B89CFF]">
                        {task.area}
                      </div>
                      <div className="text-xs sm:text-sm font-semibold text-[#F7F3FF]">
                        {task.taskTitle}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          void handleToggleTask(
                            task.taskKey,
                            task.taskTitle,
                            isDone ? 'in_progress' : 'completed'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          isDone
                            ? 'bg-[#35D69A]/20 border border-[#35D69A]/50 text-[#6EE7B7] hover:bg-[#35D69A]/30'
                            : 'bg-[#6638B8]/40 border border-[#6638B8]/70 text-[#F7F3FF] hover:border-[#E7B94F]/70'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isSaving
                          ? 'Saving...'
                          : isDone
                          ? 'Verified'
                          : 'Mark Verified'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                    <input
                      type="text"
                      value={noteDrafts[task.taskKey] ?? ''}
                      onChange={e =>
                        setNoteDrafts(prev => ({ ...prev, [task.taskKey]: e.target.value }))
                      }
                      placeholder="Optional QA observation or device note..."
                      className="flex-1 rounded-lg border border-[#3C2566] bg-[#080512] px-3 py-1.5 text-xs text-white placeholder-[#6D5F8A] focus:border-[#E7B94F] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        void handleToggleTask(
                          task.taskKey,
                          task.taskTitle,
                          isDone ? 'completed' : 'in_progress'
                        )
                      }
                      className="rounded-lg border border-[#492D7A] bg-[#1A1230] px-3 py-1.5 text-[11px] font-semibold text-[#D6B8FF] hover:border-[#E7B94F]/60 cursor-pointer shrink-0"
                    >
                      Save Note
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Tester Ticket Status Summary */}
      <section className="rounded-2xl border border-[#6638B8]/40 bg-[#130D24]/92 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#6638B8]/30 pb-3">
          <h3 className="font-['Cinzel'] text-sm font-bold uppercase tracking-wider text-[#FFD978] flex items-center gap-2">
            <Clock className="w-4 h-4" />
            My Recent QA Submissions ({summary?.recentSubmissions.length || 0})
          </h3>
          <button
            type="button"
            onClick={onViewMyReports}
            className="text-xs font-semibold text-[#E7B94F] hover:underline cursor-pointer"
          >
            Open Full Ticket History →
          </button>
        </div>

        {!summary || summary.recentSubmissions.length === 0 ? (
          <p className="text-xs text-[#9A8BB8] py-4 text-center">
            No bug reports or suggestions submitted by your tester account yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#3C2566] text-[10px] font-mono uppercase text-[#9A8BB8]">
                <tr>
                  <th className="py-2 pr-4">Ticket</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Subject</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B1B4B]">
                {summary.recentSubmissions.slice(0, 8).map(sub => (
                  <tr key={sub.id} className="hover:bg-[#1B1232]">
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-[#E7B94F] whitespace-nowrap">
                      {sub.ticketNumber}
                    </td>
                    <td className="py-2.5 pr-4 text-[#C4B7E0] whitespace-nowrap">{sub.category}</td>
                    <td className="py-2.5 pr-4 font-semibold text-[#F7F3FF] max-w-[280px] truncate">
                      {sub.title}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#6EE7B7] whitespace-nowrap">
                      {sub.status}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#9A8BB8] whitespace-nowrap">
                      {formatShortDate(sub.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
