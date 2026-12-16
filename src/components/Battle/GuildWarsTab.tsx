import React, { useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Crown,
  Flag,
  MapPin,
  Plus,
  ShieldAlert,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type {
  GuildWarFormat,
  GuildWarRecord,
  GuildWarScoringMode,
  GuildWarVictoryCondition,
} from '../../types/game';
import { GUILD_WAR_FORMAT_PRESETS } from '../../data/battleData';
import {
  contributeGuildWarServer,
  declareGuildWarServer,
  respondGuildWarServer,
} from '../../services/battleService';
import { BattleLiveCameraModal } from './BattleLiveCameraModal';

interface GuildWarsTabProps {
  wars: GuildWarRecord[];
  myGuild: Record<string, any> | null;
  knownGuilds: Array<{ id: string; name: string; tag: string }>;
  territories: Array<Record<string, any>>;
  seasonalChampionship: Array<{
    guildId: string;
    guildName: string;
    guildTag: string;
    wins: number;
    totalPoints: number;
  }>;
  onRefresh: () => Promise<void>;
}

export const GuildWarsTab: React.FC<GuildWarsTabProps> = ({
  wars,
  myGuild,
  knownGuilds,
  territories,
  seasonalChampionship,
  onRefresh,
}) => {
  const [showBuilder, setShowBuilder] = useState(false);
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<GuildWarFormat>('open');
  const [defenderGuildId, setDefenderGuildId] = useState('');
  const [territoryId, setTerritoryId] = useState(territories[0]?.id ? String(territories[0].id) : '');
  const [durationHours, setDurationHours] = useState(24);
  const [minEligibleMembers, setMinEligibleMembers] = useState(1);
  const [scoringMode, setScoringMode] = useState<GuildWarScoringMode>('total_verified_points');
  const [victoryCondition, setVictoryCondition] =
    useState<GuildWarVictoryCondition>('highest_points');
  const [targetPoints, setTargetPoints] = useState(500);
  const [rewardCoins, setRewardCoins] = useState(200);
  const [minLevel, setMinLevel] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [activeContribWar, setActiveContribWar] = useState<GuildWarRecord | null>(null);

  const myGuildId = myGuild?.id ? String(myGuild.id) : null;
  const opposingGuilds = knownGuilds.filter(g => g.id !== myGuildId);

  const handleFormatSelect = (f: GuildWarFormat) => {
    setFormat(f);
    const preset = GUILD_WAR_FORMAT_PRESETS[f].defaultRules;
    setDurationHours(preset.durationHours);
    setMinEligibleMembers(preset.minEligibleMembers);
    setScoringMode(preset.scoringMode);
    setVictoryCondition(preset.victoryCondition);
    setTargetPoints(preset.targetPoints || 500);
    setRewardCoins(preset.rewardBattleCoins);
    setMinLevel(preset.minPlayerLevel);
  };

  const handleDeclare = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const defGuild = opposingGuilds.find(g => g.id === defenderGuildId);
      await declareGuildWarServer({
        title: title.trim() || undefined,
        format,
        defenderGuildId: defGuild?.id || null,
        defenderGuildName: defGuild?.name || null,
        defenderGuildTag: defGuild?.tag || null,
        territoryRegionId: format === 'territory' ? territoryId : null,
        rules: {
          durationHours,
          minEligibleMembers,
          scoringMode,
          victoryCondition,
          targetPoints: victoryCondition === 'first_to_target' ? targetPoints : null,
          rewardBattleCoins: rewardCoins,
          minPlayerLevel: minLevel,
        },
      });
      await onRefresh();
      setShowBuilder(false);
      setTitle('');
      setFeedback({ kind: 'ok', text: 'Guild War declared!' });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to declare Guild War.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (warId: string, decision: 'accept' | 'reject') => {
    setBusyId(warId);
    setFeedback(null);
    try {
      await respondGuildWarServer(warId, decision);
      await onRefresh();
      setFeedback({
        kind: 'ok',
        text: decision === 'accept' ? 'Guild War challenge accepted — war is LIVE!' : 'Challenge declined.',
      });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to respond to challenge.' });
    } finally {
      setBusyId(null);
    }
  };

  const formatCountdown = (iso?: string | null) => {
    if (!iso) return 'Awaiting accept';
    const diff = Date.parse(iso) - Date.now();
    if (!Number.isFinite(diff) || diff <= 0) return 'Concluding';
    const hrs = Math.floor(diff / 3_600_000);
    const mins = Math.floor((diff % 3_600_000) / 60_000);
    return `${hrs}h ${mins}m left`;
  };

  const pendingWars = wars.filter(w => w.status === 'pending');
  const activeWars = wars.filter(w => w.status === 'active');
  const historyWars = wars.filter(w => w.status === 'completed' || w.status === 'rejected');

  return (
    <div className="space-y-6">
      {/* Guild Command Banner */}
      <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-mono uppercase tracking-wider text-[#A3FF12] flex items-center gap-1.5">
            <Flag className="w-4 h-4" />
            Guild Warfare Operations
          </span>
          <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA]">
            {myGuild?.name
              ? `[${myGuild.tag || 'GLD'}] ${myGuild.name} · Role: ${String(myGuild.role || 'member').toUpperCase()}`
              : 'Not Currently in a Guild'}
          </h3>
          <p className="text-xs text-[#A3AFBF]">
            Join or lead a guild under Guilds to declare Open, Guild Clash, Territory, or Seasonal Championship wars.
          </p>
        </div>

        <button
          type="button"
          disabled={!myGuildId}
          onClick={() => setShowBuilder(prev => !prev)}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#A3FF12] text-[#050609] font-bold text-xs uppercase tracking-wider flex items-center gap-2 hover:opacity-90 cursor-pointer disabled:opacity-40"
        >
          <Plus className="w-4 h-4" />
          {showBuilder ? 'Close Declaration Builder' : 'Declare Guild War'}
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-[#A3FF12]/10 border-[#A3FF12]/40 text-[#A3FF12]'
              : 'bg-[#FF5263]/10 border-[#FF5263]/40 text-[#FF5263]'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Declaration Form */}
      {showBuilder && (
        <form
          onSubmit={handleDeclare}
          className="p-5 rounded-2xl bg-[#111A24] border border-[#A3FF12]/40 space-y-4"
        >
          <h4 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
            CONFIGURE GUILD WAR CHALLENGE
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {(Object.keys(GUILD_WAR_FORMAT_PRESETS) as GuildWarFormat[]).map(f => {
              const info = GUILD_WAR_FORMAT_PRESETS[f];
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => handleFormatSelect(f)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    format === f
                      ? 'bg-[#15202B] border-[#A3FF12] text-[#F5F7FA]'
                      : 'bg-[#0B1018] border-[#1C2935] text-[#A3AFBF]'
                  }`}
                >
                  <span className="block text-xs font-bold">{info.label}</span>
                  <span className="block text-[11px] text-[#687586] mt-0.5">{info.tagline}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[#A3AFBF] mb-1">War Title (Optional)</label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Neon Vanguard Skirmish"
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
              />
            </div>

            {format === 'rival' && (
              <div>
                <label className="block text-[#A3AFBF] mb-1">Opposing Guild</label>
                <select
                  value={defenderGuildId}
                  onChange={e => setDefenderGuildId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
                >
                  <option value="">Open Challenge (Any Guild Can Accept)</option>
                  {opposingGuilds.map(g => (
                    <option key={g.id} value={g.id}>
                      [{g.tag}] {g.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {format === 'territory' && (
              <div>
                <label className="block text-[#A3AFBF] mb-1">Target Sector</label>
                <select
                  value={territoryId}
                  onChange={e => setTerritoryId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
                >
                  {territories.map(t => (
                    <option key={String(t.id)} value={String(t.id)}>
                      {String(t.name)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[#A3AFBF] mb-1">Duration (Hours)</label>
              <input
                type="number"
                min={2}
                max={168}
                value={durationHours}
                onChange={e => setDurationHours(Number(e.target.value || 24))}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
              />
            </div>

            <div>
              <label className="block text-[#A3AFBF] mb-1">Scoring Rule</label>
              <select
                value={scoringMode}
                onChange={e => setScoringMode(e.target.value as GuildWarScoringMode)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
              >
                <option value="total_verified_points">Total Verified Points</option>
                <option value="weighted_workouts">Weighted Intensity (+15%)</option>
                <option value="territory_control">Territory Control</option>
              </select>
            </div>

            <div>
              <label className="block text-[#A3AFBF] mb-1">Victory Condition</label>
              <select
                value={victoryCondition}
                onChange={e => setVictoryCondition(e.target.value as GuildWarVictoryCondition)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
              >
                <option value="highest_points">Highest Score at Timer End</option>
                <option value="first_to_target">First Guild to Target Score</option>
                <option value="most_territories">Sector Dominance</option>
              </select>
            </div>

            {victoryCondition === 'first_to_target' && (
              <div>
                <label className="block text-[#A3AFBF] mb-1">Target Score Threshold</label>
                <input
                  type="number"
                  min={50}
                  max={10000}
                  value={targetPoints}
                  onChange={e => setTargetPoints(Number(e.target.value || 500))}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
                />
              </div>
            )}

            <div>
              <label className="block text-[#A3AFBF] mb-1">Min Eligible Members / Level</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={minEligibleMembers}
                  onChange={e => setMinEligibleMembers(Number(e.target.value || 1))}
                  placeholder="Members"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={minLevel}
                  onChange={e => setMinLevel(Number(e.target.value || 1))}
                  placeholder="Min Lv"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA]"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="min-h-[44px] px-4 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs font-semibold text-[#A3AFBF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 rounded-xl bg-[#A3FF12] text-[#050609] font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              {submitting ? 'Declaring...' : 'Launch Declaration'}
            </button>
          </div>
        </form>
      )}

      {/* Pending Challenges Accept / Reject */}
      {pendingWars.length > 0 && (
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#FFB547]/40 space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#FFB547] flex items-center gap-2">
            <Swords className="w-4 h-4" />
            PENDING GUILD WAR DECLARATIONS ({pendingWars.length})
          </h4>
          <div className="space-y-2.5">
            {pendingWars.map(w => {
              const canRespond =
                myGuildId &&
                myGuildId !== w.challengerGuildId &&
                (!w.defenderGuildId || w.defenderGuildId === myGuildId);
              return (
                <div
                  key={w.id}
                  className="p-4 rounded-xl bg-[#0B1018] border border-[#1C2935] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#F5F7FA]">{w.title}</p>
                    <p className="text-[#A3AFBF] mt-0.5">
                      [{w.challengerGuildTag}] {w.challengerGuildName} ·{' '}
                      {w.rules.durationHours}h · Reward {w.rules.rewardBattleCoins} BC
                    </p>
                  </div>
                  {canRespond && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === w.id}
                        onClick={() => handleRespond(w.id, 'accept')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#A3FF12] text-[#050609] font-bold uppercase cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busyId === w.id}
                        onClick={() => handleRespond(w.id, 'reject')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#111A24] border border-[#FF5263]/40 text-[#FF5263] font-bold uppercase flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Wars */}
      <div className="space-y-4">
        <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
          ACTIVE GUILD WARS ({activeWars.length})
        </h4>
        {activeWars.length === 0 ? (
          <div className="p-6 rounded-2xl bg-[#111A24] border border-[#1C2935] text-center text-xs text-[#687586]">
            No active Guild Wars running. Declare a war above to mobilize your guild!
          </div>
        ) : (
          activeWars.map(w => {
            const total = Math.max(1, w.challengerScore + w.defenderScore);
            const alphaPct = Math.round((w.challengerScore / total) * 100);
            const canScore =
              myGuildId &&
              (myGuildId === w.challengerGuildId || myGuildId === w.defenderGuildId);
            const canJoinOpen =
              myGuildId && !w.defenderGuildId && myGuildId !== w.challengerGuildId;

            return (
              <div
                key={w.id}
                className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#00E5FF]">
                      <span className="uppercase">{w.format} War</span>
                      <span className="text-[#687586]">·</span>
                      <span className="flex items-center gap-1 text-[#FFB547]">
                        <Clock className="w-3.5 h-3.5" />
                        {formatCountdown(w.endsAt)}
                      </span>
                      {w.territoryRegionName && (
                        <>
                          <span className="text-[#687586]">·</span>
                          <span className="text-[#A3FF12]">{w.territoryRegionName}</span>
                        </>
                      )}
                    </div>
                    <h4 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA] mt-0.5">
                      {w.title}
                    </h4>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {canJoinOpen && (
                      <button
                        type="button"
                        onClick={() => handleRespond(w.id, 'accept')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#00E5FF] text-[#050609] font-bold text-xs uppercase cursor-pointer"
                      >
                        Enter Opposing Side
                      </button>
                    )}
                    {canScore && (
                      <button
                        type="button"
                        onClick={() => setActiveContribWar(w)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#A3FF12] text-[#050609] font-bold text-xs uppercase flex items-center gap-2 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        Log War Workout
                      </button>
                    )}
                  </div>
                </div>

                {/* GvG Tug-of-War Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#00E5FF]">
                      [{w.challengerGuildTag}] {w.challengerGuildName} ·{' '}
                      <span className="font-mono tabular-nums">{w.challengerScore} pts</span>
                    </span>
                    <span className="text-[#FF3CAC]">
                      <span className="font-mono tabular-nums">{w.defenderScore} pts</span> ·{' '}
                      {w.defenderGuildName
                        ? `[${w.defenderGuildTag}] ${w.defenderGuildName}`
                        : 'Awaiting Opposing Guild'}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-[#0B1018] border border-[#1C2935] overflow-hidden flex">
                    <div
                      className="bg-[#00E5FF] transition-all duration-300"
                      style={{ width: `${alphaPct}%` }}
                    />
                    <div className="bg-[#FF3CAC] flex-1" />
                  </div>
                </div>

                {/* Member Contributions */}
                {w.contributions.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#687586] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      Member Contributions
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {w.contributions.map(c => (
                        <div
                          key={c.userId}
                          className="px-3 py-2 rounded-lg bg-[#111A24] border border-[#1C2935] flex items-center justify-between text-xs"
                        >
                          <div className="truncate">
                            <span className="font-semibold text-[#F5F7FA]">{c.username}</span>
                            <span className="text-[11px] text-[#687586] block truncate">
                              {c.guildName}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-[#A3FF12] tabular-nums shrink-0">
                            {c.points} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Interactive Territory Map & Seasonal Guild Championship */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#00E5FF]" />
            GUILD TERRITORY CONTROL SECTORS
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {territories.map(t => (
              <div
                key={String(t.id)}
                className="p-3.5 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-1 text-xs"
              >
                <div className="flex items-center justify-between">
                  <strong className="text-[#F5F7FA]">{String(t.name)}</strong>
                  <span className="font-mono text-[10px] text-[#00E5FF]">
                    {t.activeWarId ? 'CONTESTED' : t.ownerGuildName ? 'CAPTURED' : 'UNCLAIMED'}
                  </span>
                </div>
                <p className="text-[11px] text-[#687586]">{String(t.subtitle || '')}</p>
                {t.ownerGuildName && (
                  <p className="text-[11px] font-mono text-[#A3FF12]">
                    Controlled by: {String(t.ownerGuildName)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#FFB547]" />
            SEASONAL GUILD CHAMPIONSHIP
          </h4>
          {seasonalChampionship.length === 0 ? (
            <p className="text-xs text-[#687586]">
              No seasonal guild championship points recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {seasonalChampionship.map((row, idx) => (
                <div
                  key={row.guildId}
                  className="px-3.5 py-2.5 rounded-xl bg-[#0B1018] border border-[#1C2935] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-[#F5F7FA]">
                      [{row.guildTag}] {row.guildName}
                    </span>
                  </div>
                  <div className="font-mono text-[#A3FF12] tabular-nums">
                    {row.wins}W · {row.totalPoints.toLocaleString()} pts
                  </div>
                </div>
              ))}
            </div>
          )}

          {historyWars.length > 0 && (
            <div className="pt-3 border-t border-[#1C2935] space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#687586]">
                Recent War History
              </span>
              {historyWars.slice(0, 4).map(h => (
                <div
                  key={h.id}
                  className="text-xs flex items-center justify-between text-[#A3AFBF]"
                >
                  <span className="truncate">{h.title}</span>
                  <span className="font-mono text-[#FFB547] shrink-0">
                    {h.winnerGuildName || h.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <BattleLiveCameraModal
        isOpen={Boolean(activeContribWar)}
        title={activeContribWar ? `Guild War Effort: ${activeContribWar.title}` : ''}
        subtitle="Camera-verified reps add real points to your guild war score."
        onClose={() => setActiveContribWar(null)}
        onSubmitVerified={async telemetry => {
          if (!activeContribWar) return;
          const res = await contributeGuildWarServer(activeContribWar.id, telemetry);
          await onRefresh();
          setFeedback({
            kind: 'ok',
            text: `Verified! Scored +${res.pointsAwarded} Guild War points.`,
          });
        }}
      />
    </div>
  );
};
