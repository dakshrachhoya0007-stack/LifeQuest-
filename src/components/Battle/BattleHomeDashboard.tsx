import React from 'react';
import {
  ArrowRight,
  Calendar,
  Coins,
  Flag,
  Globe,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import type { ArenaMode, BattleOverviewResponse } from '../../types/game';
import { getCountryByCode, getDivisionAccent } from '../../data/battleData';

export type BattleSubTab = 'overview' | 'tournaments' | 'guild_wars' | 'arena' | 'economy';

interface BattleHomeDashboardProps {
  overview: BattleOverviewResponse;
  onSelectTab: (tab: BattleSubTab) => void;
  onQuickArena: (mode: ArenaMode) => void;
}

export const BattleHomeDashboard: React.FC<BattleHomeDashboardProps> = ({
  overview,
  onSelectTab,
  onQuickArena,
}) => {
  const modes: ArenaMode[] = ['1v1', '2v2', '4v4'];
  const countryDef = getCountryByCode(overview.userCountry.code);

  return (
    <div className="space-y-6">
      {overview.suspension.suspended && (
        <div className="p-4 rounded-2xl bg-[#FF5263]/10 border border-[#FF5263]/45 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#FF5263] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-[#FF5263] uppercase tracking-wider">
              Competitive Play Suspended
            </p>
            <p className="text-[#F5F7FA]">
              {overview.suspension.reason ||
                'Your account is temporarily restricted from competitive matchmaking and tournaments.'}
            </p>
          </div>
        </div>
      )}

      {/* Top Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[#111A24] border border-[#1C2935]">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#687586] block">
            Battle Coins
          </span>
          <div className="mt-1.5 flex items-center gap-2">
            <Coins className="w-5 h-5 text-[#FFB547]" />
            <span className="text-2xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tabular-nums">
              {overview.battleCoins.toLocaleString()}
            </span>
          </div>
          <span className="text-[11px] text-[#A3AFBF] mt-1 block">Cosmetic rewards currency</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#111A24] border border-[#1C2935]">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#687586] block">
            Country Team
          </span>
          <div className="mt-1.5 flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#00E5FF]" />
            <span className="text-lg font-black font-['Space_Grotesk'] text-[#F5F7FA] truncate">
              {countryDef ? `${countryDef.code} · ${countryDef.name}` : 'Unassigned'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('tournaments')}
            className="text-[11px] font-semibold text-[#00E5FF] hover:underline mt-1 cursor-pointer"
          >
            {countryDef ? 'Open Country Tournaments →' : 'Select Country Team →'}
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-[#111A24] border border-[#1C2935]">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#687586] block">
            Arena Wins
          </span>
          <div className="mt-1.5 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#A3FF12]" />
            <span className="text-2xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tabular-nums">
              {overview.lifetimeStats.arenaWins}
            </span>
            <span className="text-xs text-[#687586] font-mono tabular-nums">
              / {overview.lifetimeStats.arenaMatchesPlayed} matches
            </span>
          </div>
          <span className="text-[11px] text-[#A3AFBF] mt-1 block">
            {overview.seasonName}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-[#111A24] border border-[#1C2935]">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#687586] block">
            Nation + Guild Score
          </span>
          <div className="mt-1.5 flex items-center gap-2">
            <Zap className="w-5 h-5 text-[#FF3CAC]" />
            <span className="text-2xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tabular-nums">
              {(
                overview.lifetimeStats.tournamentPointsContributed +
                overview.lifetimeStats.guildWarPointsContributed
              ).toLocaleString()}
            </span>
          </div>
          <span className="text-[11px] text-[#A3AFBF] mt-1 block">
            Verified competitive points
          </span>
        </div>
      </div>

      {/* Primary Three Competitive Pillars + Quick Launch */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. Featured Country Tournament */}
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-[#00E5FF] flex items-center gap-1.5">
                <Globe className="w-4 h-4" />
                Country Tournament
              </span>
              {overview.featuredTournament && (
                <span className="text-[11px] font-mono text-[#A3FF12] uppercase">
                  {overview.featuredTournament.stage.replace(/_/g, ' ')}
                </span>
              )}
            </div>
            <div>
              <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA]">
                {overview.featuredTournament?.title || 'No Active Tournament'}
              </h3>
              <p className="text-xs text-[#A3AFBF] mt-1">
                {overview.featuredTournament?.subtitle ||
                  'Upcoming country tournaments will appear here as scheduled.'}
              </p>
            </div>

            {overview.topCountryStandings.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {overview.topCountryStandings.slice(0, 4).map(row => (
                  <div
                    key={row.countryCode}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-[#0B1018] border border-[#1C2935]"
                  >
                    <span className="font-semibold text-[#F5F7FA] tabular-nums">
                      #{row.rank} · {row.countryCode} {row.countryName}
                    </span>
                    <span className="font-mono text-[#00E5FF] tabular-nums">
                      {row.points.toLocaleString()} pts
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs text-[#687586]">
                No verified nation scores logged yet. Be the first to represent your country.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('tournaments')}
            className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#15202B] border border-[#00E5FF]/40 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF] hover:text-[#050609] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            Enter Country Tournaments
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Guild Wars Snapshot */}
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-[#A3FF12] flex items-center gap-1.5">
                <Flag className="w-4 h-4" />
                Guild Wars
              </span>
              {overview.activeGuildWar && (
                <span className="text-[11px] font-mono text-[#FFB547] uppercase">
                  {overview.activeGuildWar.format} · {overview.activeGuildWar.status}
                </span>
              )}
            </div>

            {overview.activeGuildWar ? (
              <div className="space-y-3">
                <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA]">
                  {overview.activeGuildWar.title}
                </h3>
                <div className="p-3.5 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#00E5FF]">
                      [{overview.activeGuildWar.challengerGuildTag}]{' '}
                      {overview.activeGuildWar.challengerGuildName}
                    </span>
                    <span className="font-mono text-[#F5F7FA] tabular-nums">
                      {overview.activeGuildWar.challengerScore}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#FF3CAC]">
                      {overview.activeGuildWar.defenderGuildName
                        ? `[${overview.activeGuildWar.defenderGuildTag}] ${overview.activeGuildWar.defenderGuildName}`
                        : 'Open Guild Bracket'}
                    </span>
                    <span className="font-mono text-[#F5F7FA] tabular-nums">
                      {overview.activeGuildWar.defenderScore}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA]">
                  Guild vs Guild Warfare
                </h3>
                <p className="text-xs text-[#A3AFBF] mt-1">
                  Declare Open, Rival, Territory, or Championship wars and compete for Battle Coins and map sectors.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('guild_wars')}
            className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#15202B] border border-[#A3FF12]/40 text-xs font-bold text-[#A3FF12] hover:bg-[#A3FF12] hover:text-[#050609] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            Open Guild Wars
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* 3. Live Arena PvP Quick Match */}
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-[#FF3CAC] flex items-center gap-1.5">
                <Swords className="w-4 h-4" />
                Live Arena PvP
              </span>
              <span className="text-[11px] font-mono text-[#A3AFBF]">1v1 · 2v2 · 4v4</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {modes.map(m => {
                const ladder = overview.arenaLadders[m];
                const accent = getDivisionAccent(ladder.division);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onQuickArena(m)}
                    className="p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] hover:border-[#00E5FF] transition-colors text-left cursor-pointer"
                  >
                    <span className="text-[11px] font-mono text-[#A3AFBF] block">{m} Ladder</span>
                    <span
                      className="text-sm font-black font-['Space_Grotesk'] block mt-0.5"
                      style={{ color: accent }}
                    >
                      {ladder.division}
                    </span>
                    <span className="text-xs font-mono text-[#F5F7FA] tabular-nums block">
                      {ladder.rating} MMR
                    </span>
                    <span className="text-[10px] font-mono text-[#687586] tabular-nums">
                      {ladder.wins}W-{ladder.losses}L
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-[#A3AFBF]">
              Separate ladders per queue. All live duels enforce identical challenge rules and camera pose tracking.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('arena')}
            className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#FF3CAC] text-[#050609] font-bold text-xs uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
          >
            Launch Arena Matchmaking
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Upcoming Schedule & Recent Match Results */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#00E5FF]" />
            UPCOMING &amp; ACTIVE COMPETITION SCHEDULE
          </h4>
          {overview.upcomingSchedule.length === 0 ? (
            <p className="text-xs text-[#687586] py-4">
              No scheduled tournaments or wars on the calendar right now.
            </p>
          ) : (
            <div className="space-y-2">
              {overview.upcomingSchedule.map(ev => (
                <div
                  key={ev.id}
                  className="p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#F5F7FA] truncate">{ev.title}</p>
                    <p className="text-[11px] font-mono text-[#00E5FF] mt-0.5">{ev.status}</p>
                  </div>
                  <span className="text-[11px] font-mono text-[#A3AFBF] shrink-0 tabular-nums">
                    Ends {new Date(ev.endsAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#A3FF12]" />
            RECENT ARENA RESULTS
          </h4>
          {overview.recentArenaMatches.length === 0 ? (
            <p className="text-xs text-[#687586] py-4">
              No completed Arena battles yet. Queue for 1v1, 2v2, or 4v4 to establish your division rank.
            </p>
          ) : (
            <div className="space-y-2">
              {overview.recentArenaMatches.slice(0, 5).map(m => (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#F5F7FA]">
                      {m.mode.toUpperCase()} {m.queueType} · {m.exercise.name}
                    </p>
                    <p className="text-[11px] font-mono text-[#A3AFBF] tabular-nums mt-0.5">
                      Alpha {m.alphaScore} — Bravo {m.bravoScore}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono uppercase text-[#00E5FF]">
                    {m.status === 'voided' ? 'Voided' : m.winnerTeam ? `${m.winnerTeam} win` : m.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
