import React, { useMemo, useState } from 'react';
import {
  ArrowBigUp,
  Lightbulb,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { PublicFeatureSuggestion } from '../../types/game';
import {
  FEEDBACK_STATUS_OPTIONS,
  toggleSuggestionVote,
} from '../../services/feedbackService';
import { STATUS_STYLE_MAP, formatFeedbackTimestamp } from './feedbackUiUtils';
import { pushCyberToast } from '../../utils/cyberToastBus';

interface CommunitySuggestionsViewProps {
  userId?: string;
  suggestions: PublicFeatureSuggestion[];
  loading: boolean;
  error: string | null;
  onSuggestionsChange: React.Dispatch<React.SetStateAction<PublicFeatureSuggestion[]>>;
  onProposeIdea: () => void;
}

export const CommunitySuggestionsView: React.FC<CommunitySuggestionsViewProps> = ({
  userId,
  suggestions,
  loading,
  error,
  onSuggestionsChange,
  onProposeIdea,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busyVoteId, setBusyVoteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suggestions.filter(item => {
      if (statusFilter && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.ticketNumber} ${item.title} ${item.description} ${item.authorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [suggestions, search, statusFilter]);

  const handleToggleVote = async (suggestionId: string) => {
    if (!userId || busyVoteId === suggestionId) return;
    setBusyVoteId(suggestionId);
    const res = await toggleSuggestionVote({ userId, suggestionId });
    setBusyVoteId(null);
    if (!res.success) {
      pushCyberToast({
        title: 'Vote Unavailable',
        message: res.error || 'Unable to update vote.',
        rarity: 'common',
      });
      return;
    }
    onSuggestionsChange(prev =>
      prev
        .map(item =>
          item.id === suggestionId
            ? {
                ...item,
                voteCount: res.voteCount ?? item.voteCount,
                viewerHasVoted: res.viewerHasVoted ?? !item.viewerHasVoted,
              }
            : item
        )
        .sort((a, b) => {
          if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
          return Date.parse(b.createdAt) - Date.parse(a.createdAt);
        })
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Submit CTA */}
      <div className="lq-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#1C2935] bg-gradient-to-r from-[#0B1018] via-[#111A24] to-[#050609] p-5">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#00E5FF]">
            <Lightbulb className="w-4 h-4 text-[#00E5FF]" />
            <span>Approved Feature Proposals</span>
          </div>
          <p className="text-xs text-[#A3AFBF] leading-relaxed">
            Upvote feature ideas approved by the LIFEQUEST team to shape upcoming progression, dungeon, and training updates.
          </p>
        </div>

        <button
          type="button"
          onClick={onProposeIdea}
          className="lq-btn lq-btn-primary text-[#050609] inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-[#050609]" />
          Submit Feature Idea
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#687586] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search approved feature suggestions..."
            className="w-full rounded-xl border border-[#1C2935] bg-[#050609] pl-9 pr-3.5 py-2 text-xs text-[#F5F7FA] placeholder-[#687586] focus:border-[#00E5FF] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          aria-label="Filter suggestions by status"
          className="rounded-xl border border-[#1C2935] bg-[#050609] px-3 py-2 text-xs text-[#F5F7FA] focus:border-[#00E5FF] focus:outline-none"
        >
          <option value="">All Statuses</option>
          {FEEDBACK_STATUS_OPTIONS.map(st => (
            <option key={st} value={st}>
              {st}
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
          Loading approved community suggestions...
        </div>
      ) : filtered.length === 0 ? (
        <div className="lq-card rounded-2xl border border-[#1C2935] bg-[#0B1018] p-10 text-center space-y-3">
          <Sparkles className="mx-auto h-9 w-9 text-[#00E5FF]/80" />
          <div className="font-['Space_Grotesk'] text-base font-bold text-[#F5F7FA]">
            {suggestions.length === 0
              ? 'No Approved Community Suggestions Yet'
              : 'No Matching Feature Suggestions'}
          </div>
          <p className="text-xs text-[#A3AFBF] max-w-md mx-auto">
            {suggestions.length === 0
              ? 'Feature Requests appear here once reviewed and approved by an administrator.'
              : 'Try clearing your search or status filter.'}
          </p>
        </div>
      ) : (
        <div className="lq-card divide-y divide-[#1C2935] rounded-2xl border border-[#1C2935] bg-[#0B1018] overflow-hidden">
          {filtered.map(item => {
            const st = STATUS_STYLE_MAP[item.status] || STATUS_STYLE_MAP.Submitted;
            const voted = item.viewerHasVoted;
            return (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center gap-4 p-5 hover:bg-[#111A24] transition"
              >
                {/* Upvote Control */}
                <button
                  type="button"
                  disabled={!userId || busyVoteId === item.id}
                  onClick={() => void handleToggleVote(item.id)}
                  className={`flex sm:flex-col items-center justify-center gap-1.5 sm:gap-0.5 rounded-xl border px-3.5 py-2 sm:w-16 shrink-0 transition cursor-pointer disabled:opacity-50 ${
                    voted
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-[#1C2935] bg-[#050609] text-[#A3AFBF] hover:border-[#00E5FF]'
                  }`}
                  aria-pressed={voted}
                  title={voted ? 'Remove upvote' : 'Upvote feature request'}
                >
                  <ArrowBigUp
                    className={`w-5 h-5 ${voted ? 'fill-[#00E5FF] text-[#00E5FF]' : ''}`}
                  />
                  <span className="font-mono text-xs font-black tabular-nums">
                    {item.voteCount}
                  </span>
                </button>

                {/* Suggestion Copy */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                        {item.ticketNumber}
                      </span>
                      <span className="text-[#687586]" aria-hidden="true">·</span>
                      <span className="text-[#A3AFBF]">Proposed by {item.authorName}</span>
                      <span className="text-[#687586]" aria-hidden="true">·</span>
                      <span className="font-mono text-[#687586]">
                        {formatFeedbackTimestamp(item.createdAt).split(',')[0]}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${st.border} ${st.bg} ${st.text}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                      {item.status}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-[#F5F7FA]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#A3AFBF] leading-relaxed whitespace-pre-wrap">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
