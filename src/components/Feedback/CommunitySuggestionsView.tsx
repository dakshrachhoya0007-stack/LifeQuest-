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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#6638B8]/40 bg-gradient-to-r from-[#24143D]/85 via-[#18102E]/90 to-[#140E26]/95 p-5">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-['Cinzel'] font-bold uppercase tracking-widest text-[#FFD978]">
            <Lightbulb className="w-4 h-4 text-[#E7B94F]" />
            <span>Approved Feature Proposals</span>
          </div>
          <p className="text-xs text-[#C4B7E0] leading-relaxed">
            Upvote feature ideas approved by the LIFEQUEST team to shape upcoming progression, dungeon, and training updates.
          </p>
        </div>

        <button
          type="button"
          onClick={onProposeIdea}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#E7B94F] to-[#FFD978] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#170F29] shadow-lg shadow-[#E7B94F]/20 hover:brightness-105 transition cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Submit Feature Idea
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#8E7FB0] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search approved feature suggestions..."
            className="w-full rounded-xl border border-[#492D7A] bg-[#0E0A1B] pl-9 pr-3.5 py-2 text-xs text-white placeholder-[#6D5F8A] focus:border-[#E7B94F] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          aria-label="Filter suggestions by status"
          className="rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3 py-2 text-xs text-white focus:border-[#E7B94F] focus:outline-none"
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
        <div className="rounded-xl border border-[#F05B70]/45 bg-[#5A1424]/35 px-4 py-3 text-xs text-[#FF99A7]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#6638B8]/35 bg-[#140E26]/80 p-10 text-center text-xs text-[#9A8BB8]">
          Loading approved community suggestions...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#6638B8]/35 bg-[#140E26]/80 p-10 text-center space-y-3">
          <Sparkles className="mx-auto h-9 w-9 text-[#E7B94F]/80" />
          <div className="font-['Cinzel'] text-base font-bold text-[#F6F1FF]">
            {suggestions.length === 0
              ? 'No Approved Community Suggestions Yet'
              : 'No Matching Feature Suggestions'}
          </div>
          <p className="text-xs text-[#9A8BB8] max-w-md mx-auto">
            {suggestions.length === 0
              ? 'Feature Requests appear here once reviewed and approved by an administrator.'
              : 'Try clearing your search or status filter.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#492D7A]/40 rounded-2xl border border-[#6638B8]/40 bg-[#140E26]/92 overflow-hidden">
          {filtered.map(item => {
            const st = STATUS_STYLE_MAP[item.status] || STATUS_STYLE_MAP.Submitted;
            const voted = item.viewerHasVoted;
            return (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center gap-4 p-5 hover:bg-[#1A1131]/65 transition"
              >
                {/* Upvote Control */}
                <button
                  type="button"
                  disabled={!userId || busyVoteId === item.id}
                  onClick={() => void handleToggleVote(item.id)}
                  className={`flex sm:flex-col items-center justify-center gap-1.5 sm:gap-0.5 rounded-xl border px-3.5 py-2 sm:w-16 shrink-0 transition cursor-pointer disabled:opacity-50 ${
                    voted
                      ? 'border-[#E7B94F]/80 bg-gradient-to-b from-[#E7B94F]/25 to-[#6638B8]/30 text-[#FFD978] shadow-[0_0_20px_-6px_rgba(231,185,79,0.5)]'
                      : 'border-[#492D7A]/60 bg-[#0E0A1B] text-[#C4B7E0] hover:border-[#A875FF]'
                  }`}
                  aria-pressed={voted}
                  title={voted ? 'Remove upvote' : 'Upvote feature request'}
                >
                  <ArrowBigUp
                    className={`w-5 h-5 ${voted ? 'fill-[#FFD978] text-[#FFD978]' : ''}`}
                  />
                  <span className="font-mono text-xs font-black tabular-nums">
                    {item.voteCount}
                  </span>
                </button>

                {/* Suggestion Copy */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono font-bold text-[#FFD978] tabular-nums">
                        {item.ticketNumber}
                      </span>
                      <span className="text-[#6D5F8A]" aria-hidden="true">·</span>
                      <span className="text-[#C4B7E0]">Proposed by {item.authorName}</span>
                      <span className="text-[#6D5F8A]" aria-hidden="true">·</span>
                      <span className="font-mono text-[#8E7FB0]">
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

                  <h3 className="text-sm sm:text-base font-bold text-[#F6F1FF]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#C4B7E0] leading-relaxed whitespace-pre-wrap">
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
