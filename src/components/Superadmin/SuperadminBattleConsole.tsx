import React, { useCallback, useEffect, useState } from 'react';
import {
  Coins,
  Globe,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  adjustSuperadminBattleCoins,
  createSuperadminBattleTournament,
  fetchSuperadminBattleOverview,
  resolveSuperadminBattleDispute,
  resolveSuperadminBattleSuspicious,
  setSuperadminBattleSuspension,
  updateSuperadminBattleConfig,
  updateSuperadminBattleTournamentStage,
} from '../../services/superadminService';
import type {
  BattleContinent,
  CountryTournamentStage,
  CountryTournamentTier,
  SuperadminBattleOverviewResponse,
} from '../../types/game';

const STAGE_OPTIONS: CountryTournamentStage[] = [
  'registration',
  'qualification',
  'group_stage',
  'knockout',
  'finals',
  'completed',
];

export const SuperadminBattleConsole: React.FC = () => {
  const [data, setData] = useState<SuperadminBattleOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Tournament creation form
  const [tourneyTitle, setTourneyTitle] = useState('');
  const [tourneySubtitle, setTourneySubtitle] = useState('');
  const [tourneyTier, setTourneyTier] = useState<CountryTournamentTier>('world');
  const [tourneyContinent, setTourneyContinent] = useState<BattleContinent | ''>('');
  const [tourneyCoins, setTourneyCoins] = useState(300);

  // Config / Season reset
  const [seasonName, setSeasonName] = useState('Season 1: Kinetic Vanguard');
  const [arenaWinnerCoins, setArenaWinnerCoins] = useState(40);
  const [guildCap, setGuildCap] = useState(400);

  // Reward & Suspension moderation
  const [modUserId, setModUserId] = useState('');
  const [coinDelta, setCoinDelta] = useState(50);
  const [modReason, setModReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetchSuperadminBattleOverview();
    if (res.success && res.data) {
      setData(res.data);
    } else {
      setMsg({ kind: 'err', text: res.error || 'Unable to load Battle admin overview.' });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await createSuperadminBattleTournament({
      title: tourneyTitle,
      subtitle: tourneySubtitle,
      tier: tourneyTier,
      continentFilter: tourneyContinent || null,
      rewardBattleCoins: tourneyCoins,
    });
    if (res.success) {
      setTourneyTitle('');
      setTourneySubtitle('');
      await loadData();
      setMsg({ kind: 'ok', text: 'Created new Country Tournament.' });
    } else {
      setMsg({ kind: 'err', text: res.error || 'Failed to create tournament.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-['Space_Grotesk'] font-black text-xl text-[#F5F7FA] flex items-center gap-2">
            <Swords className="w-5 h-5 text-[#FF3CAC]" />
            COMPETITIVE BATTLE ADMINISTRATION
          </h2>
          <p className="text-xs text-[#A3AFBF]">
            Manage Country Tournaments, Guild Wars, Arena rules, suspicious submissions, match disputes, Battle Coins, and competitive bans.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3.5 py-2 rounded-xl border border-[#1C2935] bg-[#0B1018] text-xs font-semibold text-[#00E5FF] flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-xl border text-xs ${
            msg.kind === 'ok'
              ? 'border-[#A3FF12]/40 bg-[#A3FF12]/10 text-[#A3FF12]'
              : 'border-[#FF5263]/40 bg-[#FF5263]/10 text-[#FF5263]'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* 1. Tournament Creator + Stage Controller */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form
          onSubmit={handleCreateTournament}
          className="xl:col-span-5 rounded-xl border border-[#1C2935] bg-[#0B1018] p-5 space-y-3 text-xs"
        >
          <h3 className="font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#00E5FF] flex items-center gap-2">
            <Globe className="w-4 h-4" />
            Create / Schedule Tournament
          </h3>
          <input
            type="text"
            required
            value={tourneyTitle}
            onChange={e => setTourneyTitle(e.target.value)}
            placeholder="Tournament Title"
            className="w-full px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
          />
          <input
            type="text"
            value={tourneySubtitle}
            onChange={e => setTourneySubtitle(e.target.value)}
            placeholder="Subtitle / Scope"
            className="w-full px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              value={tourneyTier}
              onChange={e => setTourneyTier(e.target.value as CountryTournamentTier)}
              className="px-2.5 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
            >
              <option value="world">World</option>
              <option value="continental">Continental</option>
              <option value="weekly">Weekly</option>
              <option value="national">National</option>
            </select>
            <select
              value={tourneyContinent}
              onChange={e => setTourneyContinent(e.target.value as BattleContinent | '')}
              className="px-2.5 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
            >
              <option value="">All Continents</option>
              <option value="Asia">Asia</option>
              <option value="Europe">Europe</option>
              <option value="Americas">Americas</option>
              <option value="Africa">Africa</option>
              <option value="Oceania">Oceania</option>
            </select>
            <input
              type="number"
              min={50}
              max={2000}
              value={tourneyCoins}
              onChange={e => setTourneyCoins(Number(e.target.value || 300))}
              placeholder="Pool BC"
              className="px-2.5 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-[#00E5FF] text-[#050609] font-bold uppercase tracking-wider cursor-pointer"
          >
            Launch Tournament
          </button>
        </form>

        <div className="xl:col-span-7 rounded-xl border border-[#1C2935] bg-[#0B1018] p-5 space-y-3 text-xs">
          <h3 className="font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#00E5FF] flex items-center gap-2">
            <Trophy className="w-4 h-4" />
            Manage Active &amp; Scheduled Tournaments ({data?.tournaments.length || 0})
          </h3>
          <div className="space-y-2.5 max-h-72 overflow-y-auto">
            {(data?.tournaments || []).map(t => (
              <div
                key={t.id}
                className="p-3 rounded-lg bg-[#050609] border border-[#1C2935] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="font-bold text-[#F5F7FA]">{t.title}</p>
                  <p className="font-mono text-[11px] text-[#687586]">
                    {t.tier} · {t.status} · {t.participants.length} athletes
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={t.stage}
                    onChange={async e => {
                      const nextStage = e.target.value as CountryTournamentStage;
                      const nextStatus = nextStage === 'completed' ? 'completed' : 'active';
                      await updateSuperadminBattleTournamentStage(t.id, nextStage, nextStatus);
                      await loadData();
                    }}
                    className="px-2.5 py-1.5 rounded bg-[#111A24] border border-[#1C2935] text-[#00E5FF] font-mono"
                  >
                    {STAGE_OPTIONS.map(st => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Suspicious Results Review & Match Disputes */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 text-xs">
        <div className="rounded-xl border border-[#1C2935] bg-[#0B1018] p-5 space-y-3">
          <h3 className="font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#FFB547] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            Suspicious Submissions Queue ({data?.suspiciousQueue.filter(s => s.status === 'pending').length || 0} pending)
          </h3>
          {(data?.suspiciousQueue || []).length === 0 ? (
            <p className="text-[#687586] py-4">No suspicious telemetry flagged.</p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {data!.suspiciousQueue.map(item => (
                <div key={item.id} className="p-3 rounded-lg bg-[#050609] border border-[#1C2935] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#F5F7FA]">
                      {item.username} ({item.domain})
                    </span>
                    <span className="font-mono text-[11px] text-[#FFB547]">{item.status}</span>
                  </div>
                  <p className="text-[#FF5263]">{item.reason}</p>
                  {item.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveSuperadminBattleSuspicious(item.id, 'approve', 'Verified manually');
                          await loadData();
                        }}
                        className="px-3 py-1.5 rounded bg-[#A3FF12] text-[#050609] font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveSuperadminBattleSuspicious(item.id, 'reject_void', 'Rejected cheat telemetry');
                          await loadData();
                        }}
                        className="px-3 py-1.5 rounded bg-[#FF5263] text-[#050609] font-bold cursor-pointer"
                      >
                        Reject &amp; Void
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#1C2935] bg-[#0B1018] p-5 space-y-3">
          <h3 className="font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#FF3CAC] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            Arena Match Disputes ({data?.disputes.filter(d => d.status === 'open').length || 0} open)
          </h3>
          {(data?.disputes || []).length === 0 ? (
            <p className="text-[#687586] py-4">No open Arena match disputes.</p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {data!.disputes.map(disp => (
                <div key={disp.id} className="p-3 rounded-lg bg-[#050609] border border-[#1C2935] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#F5F7FA]">
                      Match {disp.matchId.slice(0, 12)} · {disp.reporterUsername}
                    </span>
                    <span className="font-mono text-[11px] text-[#00E5FF]">{disp.status}</span>
                  </div>
                  <p className="text-[#A3AFBF]">{disp.reason}</p>
                  {disp.status === 'open' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveSuperadminBattleDispute(disp.id, 'dismiss', { note: 'Result upheld' });
                          await loadData();
                        }}
                        className="px-2.5 py-1.5 rounded border border-[#1C2935] text-[#A3AFBF] cursor-pointer"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveSuperadminBattleDispute(disp.id, 'void_match', { note: 'Match voided by superadmin' });
                          await loadData();
                        }}
                        className="px-2.5 py-1.5 rounded bg-[#FFB547] text-[#050609] font-bold cursor-pointer"
                      >
                        Void Match
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveSuperadminBattleDispute(disp.id, 'award_forfeit', { winnerTeam: 'alpha' });
                          await loadData();
                        }}
                        className="px-2.5 py-1.5 rounded bg-[#00E5FF] text-[#050609] font-bold cursor-pointer"
                      >
                        Award Alpha
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Season Rules & User Rewards/Suspension Moderation */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 text-xs">
        <div className="rounded-xl border border-[#1C2935] bg-[#0B1018] p-5 space-y-3">
          <h3 className="font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#00E5FF] flex items-center gap-2">
            <Sliders className="w-4 h-4" />
            Competition Rules &amp; Season Control (Season {data?.seasonNumber || 1})
          </h3>
          <input
            type="text"
            value={seasonName}
            onChange={e => setSeasonName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
          />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-mono text-[#687586] block mb-1">Arena Winner Base BC</label>
              <input
                type="number"
                value={arenaWinnerCoins}
                onChange={e => setArenaWinnerCoins(Number(e.target.value || 40))}
                className="w-full px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono text-[#687586] block mb-1">Guild War Member Cap</label>
              <input
                type="number"
                value={guildCap}
                onChange={e => setGuildCap(Number(e.target.value || 400))}
                className="w-full px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                const res = await updateSuperadminBattleConfig({
                  seasonName,
                  arenaDefaultCoinsWinner: arenaWinnerCoins,
                  guildWarDailyContributionCap: guildCap,
                });
                if (res.success) {
                  await loadData();
                  setMsg({ kind: 'ok', text: 'Updated competition rules.' });
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050609] font-bold uppercase cursor-pointer"
            >
              Save Rules
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await updateSuperadminBattleConfig({ triggerSeasonReset: true });
                if (res.success) {
                  await loadData();
                  setMsg({ kind: 'ok', text: 'Advanced to new competitive season!' });
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#FF3CAC] text-[#050609] font-bold uppercase cursor-pointer"
            >
              Trigger Season Reset
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#1C2935] bg-[#0B1018] p-5 space-y-3">
          <h3 className="font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#FFB547] flex items-center gap-2">
            <Coins className="w-4 h-4" />
            Player Battle Coin Adjustment &amp; Competitive Suspension
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={modUserId}
              onChange={e => setModUserId(e.target.value)}
              placeholder="Target User ID"
              className="px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
            />
            <input
              type="number"
              value={coinDelta}
              onChange={e => setCoinDelta(Number(e.target.value || 0))}
              placeholder="Coin Delta (+/-)"
              className="px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
            />
          </div>
          <input
            type="text"
            value={modReason}
            onChange={e => setModReason(e.target.value)}
            placeholder="Mandatory audit reason..."
            className="w-full px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-[#F5F7FA]"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!modUserId.trim() || !modReason.trim()}
              onClick={async () => {
                const res = await adjustSuperadminBattleCoins({
                  userId: modUserId.trim(),
                  delta: coinDelta,
                  reason: modReason.trim(),
                });
                if (res.success) {
                  await loadData();
                  setMsg({ kind: 'ok', text: `Adjusted Battle Coins (New Balance: ${res.newBalance}).` });
                } else {
                  setMsg({ kind: 'err', text: res.error || 'Adjustment failed.' });
                }
              }}
              className="px-3 py-2 rounded-lg bg-[#A3FF12] text-[#050609] font-bold uppercase cursor-pointer disabled:opacity-40"
            >
              Adjust Coins
            </button>
            <button
              type="button"
              disabled={!modUserId.trim() || !modReason.trim()}
              onClick={async () => {
                const res = await setSuperadminBattleSuspension({
                  userId: modUserId.trim(),
                  suspended: true,
                  reason: modReason.trim(),
                });
                if (res.success) {
                  await loadData();
                  setMsg({ kind: 'ok', text: 'Account suspended from competitive Battle modes.' });
                }
              }}
              className="px-3 py-2 rounded-lg bg-[#FF5263] text-[#050609] font-bold uppercase cursor-pointer disabled:opacity-40"
            >
              Suspend Account
            </button>
            <button
              type="button"
              disabled={!modUserId.trim()}
              onClick={async () => {
                const res = await setSuperadminBattleSuspension({
                  userId: modUserId.trim(),
                  suspended: false,
                  reason: modReason.trim() || 'Reinstated',
                });
                if (res.success) {
                  await loadData();
                  setMsg({ kind: 'ok', text: 'Account reinstated.' });
                }
              }}
              className="px-3 py-2 rounded-lg bg-[#15202B] border border-[#1C2935] text-[#00E5FF] font-bold uppercase cursor-pointer disabled:opacity-40"
            >
              Reinstate
            </button>
          </div>
        </div>
      </div>

      {/* Audit Trail */}
      {data && data.auditLogs.length > 0 && (
        <div className="rounded-xl border border-[#1C2935] bg-[#0B1018] p-5 space-y-2 text-xs">
          <h4 className="font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#A3AFBF]">
            Recent Battle Moderation Audit Trail
          </h4>
          <div className="space-y-1.5 max-h-48 overflow-y-auto font-mono text-[11px]">
            {data.auditLogs.slice(0, 15).map(log => (
              <div key={log.id} className="flex items-center justify-between gap-2 text-[#A3AFBF]">
                <span className="truncate">
                  <strong className="text-[#00E5FF]">{log.action}</strong> → {log.targetId}
                </span>
                <span className="text-[#687586] shrink-0">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
