import React, { useEffect, useState } from 'react';
import {
  Award,
  Clock,
  Crown,
  Flame,
  Gift,
  Globe,
  History,
  Shield,
  Swords,
  Users,
} from 'lucide-react';
import type {
  RankedCategory,
  RankedLeaderboardEntry,
  RankedOverviewResponse,
} from '../../types/game';
import { fetchRankedLeaderboardServer } from '../../services/battleService';
import { Character2DAvatar } from '../Character/Character2DAvatar';
import { RankTierBadge } from './RankTierBadge';

interface RankedOverviewPanelProps {
  rankedOverview: RankedOverviewResponse | null;
  currentUserId: string;
  userCountryCode: string | null;
}

const CATEGORY_META: Array<{
  id: RankedCategory;
  label: string;
  shortLabel: string;
}> = [
  { id: 'solo_1v1', label: 'Solo Ranked (1v1)', shortLabel: 'Solo 1v1' },
  { id: 'team_2v2', label: 'Team Ranked (2v2)', shortLabel: 'Team 2v2' },
  { id: 'team_4v4', label: 'Team Ranked (4v4)', shortLabel: 'Team 4v4' },
  { id: 'guild', label: 'Guild Ranked', shortLabel: 'Guild War' },
];

export const RankedOverviewPanel: React.FC<RankedOverviewPanelProps> = ({
  rankedOverview,
  currentUserId,
  userCountryCode,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [activeSubPanel, setActiveSubPanel] = useState<'standings' | 'leaderboard' | 'rewards' | 'ledger'>('standings');
  const [lbCategory, setLbCategory] = useState<RankedCategory>('solo_1v1');
  const [lbScope, setLbScope] = useState<'global' | 'country' | 'friends'>('global');
  const [lbRows, setLbRows] = useState<RankedLeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!expanded || activeSubPanel !== 'leaderboard') return;
    let active = true;
    setLbLoading(true);
    setLbError(null);
    fetchRankedLeaderboardServer({
      category: lbCategory,
      scope: lbScope,
      limit: 100,
      countryCode: lbScope === 'country' ? userCountryCode || undefined : undefined,
    })
      .then(res => {
        if (!active) return;
        setLbRows(res.entries || []);
      })
      .catch(err => {
        if (!active) return;
        setLbError(err?.message || 'Unable to load ranked leaderboard.');
      })
      .finally(() => {
        if (active) setLbLoading(false);
      });
    return () => {
      active = false;
    };
  }, [expanded, activeSubPanel, lbCategory, lbScope, userCountryCode, rankedOverview?.season?.seasonNumber]);

  const formatSeasonCountdown = (iso?: string) => {
    if (!iso) return '30d Cycle';
    const diff = Date.parse(iso) - nowMs;
    if (!Number.isFinite(diff) || diff <= 0) return 'Season Concluding';
    const days = Math.floor(diff / 86_400_000);
    const hrs = Math.floor((diff % 86_400_000) / 3_600_000);
    return `${days}d ${hrs}h remaining`;
  };

  if (!rankedOverview) {
    return null;
  }

  const { season, standings, recentTransactions, seasonalRewardTiers } = rankedOverview;

  const standingCards = [
    {
      id: 'solo_1v1' as RankedCategory,
      title: 'Solo Ranked (1v1)',
      subtitle: '1v1 Arena Matches',
      standing: standings.solo_1v1,
    },
    {
      id: 'team_2v2' as RankedCategory,
      title: 'Team Ranked (2v2)',
      subtitle: '2v2 Duo Matches',
      standing: standings.team_2v2,
    },
    {
      id: 'team_4v4' as RankedCategory,
      title: 'Team Ranked (4v4)',
      subtitle: '4v4 Squad Matches',
      standing: standings.team_4v4,
    },
  ];

  return (
    <section className="rounded-2xl bg-[#0D111A] border border-[#EF4444]/35 overflow-hidden">
      {/* Compact Header Row */}
      <div className="px-5 py-4 bg-gradient-to-r from-[#EF4444]/12 via-[#0D111A] to-[#F97316]/12 border-b border-[#222B3B] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#F97316]" />
            <h2 className="font-['Space_Grotesk'] font-black text-sm sm:text-base text-[#F8FAFC] uppercase tracking-wide">
              Competitive Ranked · {season.seasonName}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#131926] border border-[#222B3B] text-[11px] font-mono text-[#FBBF24] tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#F97316]" />
            {formatSeasonCountdown(season.seasonEndsAt)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'standings', label: 'My Ranks', icon: Shield },
              { id: 'leaderboard', label: 'Top 100 Ladders', icon: Crown },
              { id: 'rewards', label: 'Season Rewards', icon: Gift },
              { id: 'ledger', label: 'BP History', icon: History },
            ] as const
          ).map(tab => {
            const Icon = tab.icon;
            const active = expanded && activeSubPanel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setExpanded(true);
                  setActiveSubPanel(tab.id);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#EF4444] to-[#F97316] text-[#07090F] border-transparent font-bold'
                    : 'bg-[#131926] text-[#CBD5E1] border-[#222B3B] hover:border-[#EF4444]/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setExpanded(prev => !prev)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#131926] border border-[#222B3B] text-xs font-mono text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-5">
          {activeSubPanel === 'standings' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {standingCards.map(card => (
                <div
                  key={card.id}
                  className="p-4 rounded-xl bg-[#131926] border border-[#222B3B] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#F97316] block">
                        {card.title}
                      </span>
                      <span className="text-[11px] text-[#94A3B8]">{card.subtitle}</span>
                    </div>
                    <Swords className="w-4 h-4 text-[#EF4444]" />
                  </div>

                  <RankTierBadge
                    rankTier={card.standing.rankTier}
                    battlePoints={card.standing.battlePoints}
                    size="md"
                    showProgress
                  />

                  <div className="pt-2 border-t border-[#222B3B] grid grid-cols-3 gap-2 text-[11px] font-mono">
                    <div>
                      <span className="text-[#94A3B8] block">Record</span>
                      <strong className="text-[#F8FAFC] tabular-nums">
                        {card.standing.wins}W-{card.standing.losses}L-{card.standing.draws}D
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#94A3B8] block">Win Rate</span>
                      <strong className="text-[#10B981] tabular-nums">{card.standing.winRate}%</strong>
                    </div>
                    <div>
                      <span className="text-[#94A3B8] block">Peak</span>
                      <strong className="text-[#FBBF24] truncate block">{card.standing.peakRankTier}</strong>
                    </div>
                  </div>
                </div>
              ))}

              {/* Guild Ranked Crest */}
              <div className="p-4 rounded-xl bg-[#131926] border border-[#222B3B] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#F97316] block">
                      Guild Ranked
                    </span>
                    <span className="text-[11px] text-[#94A3B8]">
                      {standings.guild ? `[${standings.guild.guildTag}] ${standings.guild.guildName}` : 'Guild War Ladder'}
                    </span>
                  </div>
                  <Users className="w-4 h-4 text-[#EF4444]" />
                </div>

                {standings.guild ? (
                  <>
                    <RankTierBadge
                      rankTier={standings.guild.rankTier}
                      battlePoints={standings.guild.battlePoints}
                      size="md"
                      showProgress
                    />
                    <div className="pt-2 border-t border-[#222B3B] grid grid-cols-3 gap-2 text-[11px] font-mono">
                      <div>
                        <span className="text-[#94A3B8] block">Wars</span>
                        <strong className="text-[#F8FAFC] tabular-nums">
                          {standings.guild.wins}W-{standings.guild.losses}L
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Win Rate</span>
                        <strong className="text-[#10B981] tabular-nums">{standings.guild.winRate}%</strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Peak</span>
                        <strong className="text-[#FBBF24] truncate block">{standings.guild.peakRankTier}</strong>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-5 text-xs text-[#94A3B8]">
                    Join or create a guild to climb the isolated Guild Ranked ladder through verified Guild Wars.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSubPanel === 'leaderboard' && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_META.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setLbCategory(cat.id)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        lbCategory === cat.id
                          ? 'bg-[#EF4444] text-[#07090F] border-[#EF4444]'
                          : 'bg-[#131926] text-[#CBD5E1] border-[#222B3B] hover:border-[#EF4444]/50'
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#131926] border border-[#222B3B] self-start">
                  {(
                    [
                      { id: 'global', label: 'Global', icon: Globe },
                      { id: 'country', label: 'Country', icon: Shield },
                      { id: 'friends', label: 'Friends', icon: Users },
                    ] as const
                  ).map(sc => {
                    const Icon = sc.icon;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setLbScope(sc.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                          lbScope === sc.id
                            ? 'bg-[#3B82F6] text-[#F8FAFC]'
                            : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {sc.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {lbError && (
                <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 text-xs text-[#EF4444]">
                  {lbError}
                </div>
              )}

              {lbLoading ? (
                <div className="py-8 text-center text-xs text-[#94A3B8]">
                  Loading Top 100 Ranked Standings...
                </div>
              ) : lbRows.length === 0 ? (
                <div className="py-8 rounded-xl bg-[#131926] border border-[#222B3B] text-center text-xs text-[#94A3B8]">
                  No ranked {lbCategory.replace('_', ' ')} competitors found for the {lbScope} filter yet. Complete verified ranked battles to claim a Top 100 spot.
                </div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {lbRows.map(row => {
                    const isSelf = row.entityId === currentUserId || (standings.guild?.guildId && row.entityId === standings.guild.guildId);
                    return (
                      <div
                        key={`${row.category}-${row.entityId}`}
                        className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs ${
                          isSelf
                            ? 'bg-[#192233] border-[#3B82F6]/60'
                            : 'bg-[#131926] border-[#222B3B]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono font-black text-sm w-8 text-center tabular-nums text-[#FBBF24]">
                            #{row.position}
                          </span>
                          <Character2DAvatar
                            size="xs"
                            displayName={row.displayName}
                            customAvatarUrl={row.avatarUrl}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#F8FAFC] truncate">
                                {row.displayName}
                              </span>
                              {row.countryCode && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#0D111A] border border-[#222B3B] text-[#CBD5E1]">
                                  {row.countryCode}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                              {row.wins}W-{row.losses}L-{row.draws}D · {row.winRate}% WR · {row.currentWinStreak} Streak
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 ml-auto">
                          <RankTierBadge
                            rankTier={row.rankTier}
                            battlePoints={row.battlePoints}
                            size="sm"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeSubPanel === 'rewards' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {seasonalRewardTiers.map(bracket => (
                <div
                  key={bracket.minTier}
                  className="p-4 rounded-xl bg-[#131926] border border-[#222B3B] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <RankTierBadge rankTier={bracket.minTier} size="xs" showPointsLabel={false} />
                    <Award className="w-4 h-4 text-[#FBBF24]" />
                  </div>
                  <p className="text-xs font-bold text-[#F8FAFC]">{bracket.label}</p>
                  <ul className="space-y-1.5">
                    {bracket.rewards.map(rw => (
                      <li
                        key={rw.id}
                        className="text-[11px] text-[#CBD5E1] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0D111A] border border-[#222B3B]"
                      >
                        <span className="truncate">{rw.name}</span>
                        <span className="font-mono text-[10px] uppercase text-[#F97316] shrink-0">
                          {rw.kind.replace('_', ' ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {activeSubPanel === 'ledger' && (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {recentTransactions.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#94A3B8]">
                  No Battle Point transactions yet. Complete verified ranked Arena duels or Guild Wars to earn Battle Points.
                </div>
              ) : (
                recentTransactions.map(tx => (
                  <div
                    key={tx.id}
                    className="px-4 py-3 rounded-xl bg-[#131926] border border-[#222B3B] flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono uppercase text-[11px] text-[#F97316] font-bold">
                          {tx.category.replace('_', ' ')}
                        </span>
                        <span className="text-[#CBD5E1] capitalize">· {tx.outcome.replace('_', ' ')}</span>
                        {tx.antiFarmNote && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#EF4444]/15 text-[#EF4444]">
                            {tx.antiFarmNote}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                        {tx.rankBefore} ({tx.pointsBefore} BP) → {tx.rankAfter} ({tx.pointsAfter} BP)
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <strong
                        className={`text-sm block ${
                          tx.totalDelta >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {tx.totalDelta >= 0 ? `+${tx.totalDelta}` : tx.totalDelta} BP
                      </strong>
                      <span className="text-[10px] text-[#94A3B8]">
                        Base {tx.baseDelta >= 0 ? `+${tx.baseDelta}` : tx.baseDelta} · Perf +{tx.performanceBonus} · Fair +{tx.fairPlayBonus}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
