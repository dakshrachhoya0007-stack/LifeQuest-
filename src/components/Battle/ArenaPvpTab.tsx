import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Crown,
  RefreshCw,
  Search,
  ShieldAlert,
  Swords,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ArenaExerciseTemplate,
  ArenaMatchRecord,
  ArenaMode,
  ArenaQueueType,
} from '../../types/game';
import {
  createArenaInviteServer,
  disputeArenaMatchServer,
  fetchArenaStateServer,
  finalizeArenaMatchServer,
  forfeitArenaMatchServer,
  joinArenaQueueServer,
  leaveArenaQueueServer,
  markArenaReadyServer,
  respondArenaInviteServer,
  submitArenaWorkoutServer,
  type ArenaStatePayload,
} from '../../services/battleService';
import { ARENA_DIVISIONS, ARENA_EXERCISE_TEMPLATES, getDivisionAccent } from '../../data/battleData';
import { BattleLiveCameraModal } from './BattleLiveCameraModal';
import { useGame } from '../../context/GameContext';

interface ArenaPvpTabProps {
  currentUserId: string;
  initialMode?: ArenaMode;
  onBalanceChange?: () => Promise<void>;
}

export const ArenaPvpTab: React.FC<ArenaPvpTabProps> = ({
  currentUserId,
  initialMode = '1v1',
  onBalanceChange,
}) => {
  const { triggerAnimationFx } = useGame();
  const [mode, setMode] = useState<ArenaMode>(initialMode);
  const [queueType, setQueueType] = useState<ArenaQueueType>('ranked');
  const [exerciseId, setExerciseId] = useState<ArenaExerciseTemplate['id']>('squat');
  const [search, setSearch] = useState('');
  const [arenaState, setArenaState] = useState<ArenaStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [liveCameraMatch, setLiveCameraMatch] = useState<ArenaMatchRecord | null>(null);
  const [disputeMatchId, setDisputeMatchId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [selectedAlphaExtras, setSelectedAlphaExtras] = useState<string[]>([]);
  const [selectedBravoIds, setSelectedBravoIds] = useState<string[]>([]);
  const [nowTick, setNowTick] = useState(Date.now());

  const loadArena = async (targetMode = mode, targetSearch = search) => {
    try {
      const data = await fetchArenaStateServer(targetMode, targetSearch);
      setArenaState(data);
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to load Arena state.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    loadArena(mode, search);
    const interval = window.setInterval(() => loadArena(mode, search), 8000);
    return () => window.clearInterval(interval);
  }, [mode, search]);

  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const onBattleUpdate = () => {
      loadArena(mode, search);
    };
    window.addEventListener('lifequest:battle-update', onBattleUpdate);
    return () => window.removeEventListener('lifequest:battle-update', onBattleUpdate);
  }, [mode, search]);

  const handleQueueJoin = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await joinArenaQueueServer({ mode, queueType, exerciseId });
      await loadArena(mode, search);
      setFeedback({
        kind: 'ok',
        text: res.matchedMatch
          ? `Match found! Complete Ready Check for your ${mode} duel.`
          : `Queued for ${mode} ${queueType} matchmaking.`,
      });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to join matchmaking queue.' });
    } finally {
      setBusy(false);
    }
  };

  const handleQueueLeave = async () => {
    setBusy(true);
    try {
      await leaveArenaQueueServer();
      await loadArena(mode, search);
    } finally {
      setBusy(false);
    }
  };

  const neededPerTeam = mode === '4v4' ? 4 : mode === '2v2' ? 2 : 1;

  const toggleBravo = (uid: string) => {
    setSelectedAlphaExtras(prev => prev.filter(id => id !== uid));
    setSelectedBravoIds(prev =>
      prev.includes(uid)
        ? prev.filter(id => id !== uid)
        : prev.length < neededPerTeam
        ? [...prev, uid]
        : prev
    );
  };

  const toggleAlpha = (uid: string) => {
    setSelectedBravoIds(prev => prev.filter(id => id !== uid));
    setSelectedAlphaExtras(prev =>
      prev.includes(uid)
        ? prev.filter(id => id !== uid)
        : prev.length < neededPerTeam - 1
        ? [...prev, uid]
        : prev
    );
  };

  const handleSendInvite = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await createArenaInviteServer({
        mode,
        queueType,
        exerciseId,
        alphaUserIds: selectedAlphaExtras,
        bravoUserIds: selectedBravoIds,
      });
      setSelectedAlphaExtras([]);
      setSelectedBravoIds([]);
      await loadArena(mode, search);
      setFeedback({ kind: 'ok', text: `Sent ${mode} Arena match invite.` });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to send invite.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRematch = async (m: ArenaMatchRecord) => {
    setBusy(true);
    setFeedback(null);
    try {
      const alphaOthers = m.participants
        .filter(p => p.team === 'alpha' && p.userId !== currentUserId)
        .map(p => p.userId);
      const bravo = m.participants
        .filter(p => p.team === 'bravo' && p.userId !== currentUserId)
        .map(p => p.userId);
      const myTeam = m.participants.find(p => p.userId === currentUserId)?.team || 'alpha';
      await createArenaInviteServer({
        mode: m.mode,
        queueType: m.queueType,
        exerciseId: m.exercise.id,
        alphaUserIds: myTeam === 'alpha' ? alphaOthers : bravo,
        bravoUserIds: myTeam === 'alpha' ? bravo : m.participants.filter(p => p.team === 'alpha').map(p => p.userId),
        durationSeconds: m.durationSeconds,
        rematchFromMatchId: m.id,
      });
      await loadArena(mode, search);
      setFeedback({ kind: 'ok', text: 'Rematch invite transmitted.' });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to create rematch.' });
    } finally {
      setBusy(false);
    }
  };

  const formatTimer = (iso?: string | null) => {
    if (!iso) return '00:00';
    const sec = Math.max(0, Math.ceil((Date.parse(iso) - nowTick) / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const activeLadder = arenaState?.ladders[mode];
  const activeMatch = arenaState?.activeMatch;

  const arenaStepIndex = activeMatch
    ? activeMatch.status === 'live' || activeMatch.status === 'countdown'
      ? 3
      : 2
    : arenaState?.queueTicket
    ? 2
    : arenaState?.history && arenaState.history.length > 0 && feedback?.kind === 'ok' && feedback.text.includes('Result')
    ? 4
    : 1;

  return (
    <div className="space-y-6">
      {/* 4-Step Arena Flow */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-[#111A24] border border-[#1C2935] text-xs">
        {[
          { step: 1, title: 'Choose Mode', sub: '1v1 · 2v2 · 4v4' },
          { step: 2, title: 'Find Match', sub: 'Queue or Challenge' },
          { step: 3, title: 'Complete Challenge', sub: 'Verified Fitness Reps' },
          { step: 4, title: 'View Result', sub: 'Isolated Mode MMR' },
        ].map(item => {
          const isCurrent = arenaStepIndex === item.step;
          const isDone = arenaStepIndex > item.step;
          return (
            <div
              key={item.step}
              className={`px-3 py-2 rounded-xl border transition-colors ${
                isCurrent
                  ? 'bg-[#15202B] border-[#00E5FF] text-[#F5F7FA]'
                  : isDone
                  ? 'bg-[#0B1018] border-[#A3FF12]/40 text-[#A3FF12]'
                  : 'bg-[#0B1018] border-[#1C2935] text-[#687586]'
              }`}
            >
              <span className="font-mono text-[10px] uppercase tracking-wider block">
                Step {item.step}
              </span>
              <span className="font-['Space_Grotesk'] font-bold block">{item.title}</span>
              <span className="text-[10px] opacity-80 block">{item.sub}</span>
            </div>
          );
        })}
      </div>

      {/* Mode Selector + Ladder Crests */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(['1v1', '2v2', '4v4'] as ArenaMode[]).map(m => {
          const lad = arenaState?.ladders[m];
          const selected = mode === m;
          const accent = lad ? getDivisionAccent(lad.division) : '#00E5FF';
          return (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setSelectedAlphaExtras([]);
                setSelectedBravoIds([]);
              }}
              className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
                selected
                  ? 'bg-[#15202B] border-[#00E5FF]'
                  : 'bg-[#111A24] border-[#1C2935] hover:border-[#00E5FF]/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-[#A3AFBF]">
                  {m === '1v1' ? '1v1 Solo Duel' : m === '2v2' ? '2v2 Doubles' : '4v4 Squad Battle'}
                </span>
                <span className="text-xs font-mono font-bold tabular-nums" style={{ color: accent }}>
                  {lad?.division || 'Silver'}
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tabular-nums">
                  {lad?.rating ?? 1000} MMR
                </span>
                <span className="text-xs font-mono text-[#687586] tabular-nums">
                  {lad ? `${lad.wins}W · ${lad.losses}L · ${lad.currentWinStreak} Streak` : '—'}
                </span>
              </div>
            </button>
          );
        })}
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
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Pending Match Invites */}
      {arenaState && arenaState.pendingInvites.length > 0 && (
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#FF3CAC]/50 space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#FF3CAC] flex items-center gap-2">
            <Swords className="w-4 h-4" />
            INCOMING ARENA INVITATIONS
          </h4>
          {arenaState.pendingInvites.map(inv => (
            <div
              key={inv.id}
              className="p-4 rounded-xl bg-[#0B1018] border border-[#1C2935] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div>
                <p className="font-bold text-[#F5F7FA]">
                  {inv.mode} {inv.queueType.toUpperCase()} · {inv.exercise.name}
                </p>
                <p className="text-[#A3AFBF] mt-0.5">
                  Challengers: {inv.participants.map(p => p.username).join(', ')}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => respondArenaInviteServer(inv.id, 'accept').then(() => loadArena())}
                  className="min-h-[44px] px-4 rounded-xl bg-[#A3FF12] text-[#050609] font-bold uppercase cursor-pointer"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => respondArenaInviteServer(inv.id, 'decline').then(() => loadArena())}
                  className="min-h-[44px] px-4 rounded-xl bg-[#111A24] border border-[#FF5263]/40 text-[#FF5263] font-bold uppercase cursor-pointer"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Active Live / Ready Check / Countdown Arena Room */}
      {activeMatch && (
        <div className="p-6 rounded-2xl bg-[#111A24] border-2 border-[#00E5FF]/60 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#00E5FF]">
                <span className="uppercase font-bold">
                  {activeMatch.mode} {activeMatch.queueType} Arena Match
                </span>
                <span className="text-[#687586]">·</span>
                <span className="text-[#A3FF12] uppercase">{activeMatch.status.replace('_', ' ')}</span>
              </div>
              <h3 className="font-['Space_Grotesk'] font-black text-xl text-[#F5F7FA] mt-1">
                Balanced Rule: {activeMatch.exercise.name} ({activeMatch.exercise.pointsPerRep} pts/rep)
              </h3>
              <p className="text-xs text-[#A3AFBF]">{activeMatch.exercise.description}</p>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-4 py-2 rounded-xl bg-[#0B1018] border border-[#1C2935] text-center">
                <span className="text-[10px] font-mono text-[#687586] uppercase block">
                  {activeMatch.status === 'ready_check'
                    ? 'Ready Window'
                    : activeMatch.status === 'countdown'
                    ? 'Match Starts In'
                    : 'Battle Clock (Max 5m)'}
                </span>
                <span className="text-xl font-black font-['Space_Grotesk'] text-[#00E5FF] tabular-nums flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  {formatTimer(
                    activeMatch.status === 'ready_check'
                      ? activeMatch.readyDeadlineAt
                      : activeMatch.status === 'countdown'
                      ? activeMatch.countdownEndsAt
                      : activeMatch.endsAt
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Alpha vs Bravo Teams */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['alpha', 'bravo'] as const).map(side => {
              const members = activeMatch.participants.filter(p => p.team === side);
              const teamScore = side === 'alpha' ? activeMatch.alphaScore : activeMatch.bravoScore;
              return (
                <div
                  key={side}
                  className="p-4 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono font-bold uppercase ${
                        side === 'alpha' ? 'text-[#00E5FF]' : 'text-[#FF3CAC]'
                      }`}
                    >
                      Team {side}
                    </span>
                    <span className="text-xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tabular-nums">
                      {teamScore} pts
                    </span>
                  </div>
                  {members.map(m => (
                    <div
                      key={m.userId}
                      className="px-3 py-2 rounded-lg bg-[#111A24] border border-[#1C2935] flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#F5F7FA]">{m.username}</span>
                        <span className="text-[11px] font-mono text-[#687586] block">
                          {m.ratingBefore} MMR · {m.ready ? 'Ready' : 'Pending Ready'}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#A3FF12] tabular-nums">
                        {m.verifiedReps} reps · {m.score} pts
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {activeMatch.status === 'ready_check' && (
              <button
                type="button"
                onClick={() => markArenaReadyServer(activeMatch.id).then(() => loadArena())}
                className="min-h-[44px] px-5 rounded-xl bg-[#A3FF12] text-[#050609] font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Confirm Ready Check
              </button>
            )}

            {(activeMatch.status === 'live' || activeMatch.status === 'countdown') && (
              <button
                type="button"
                onClick={() => setLiveCameraMatch(activeMatch)}
                className="min-h-[44px] px-5 rounded-xl bg-[#00E5FF] text-[#050609] font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Perform &amp; Verify Exercise Reps
              </button>
            )}

            <div className="flex gap-2">
              {activeMatch.status === 'live' && (
                <button
                  type="button"
                  onClick={() =>
                    finalizeArenaMatchServer(activeMatch.id).then(async res => {
                      const settled = res?.match || activeMatch;
                      const myTeam = settled.participants.find(p => p.userId === currentUserId)?.team;
                      if (settled.winnerTeam && myTeam) {
                        if (settled.winnerTeam === myTeam) {
                          triggerAnimationFx('match_victory', `${settled.mode.toUpperCase()} Arena Victory`);
                        } else {
                          triggerAnimationFx('defeat_effect', `${settled.mode.toUpperCase()} Arena Defeat`);
                        }
                      }
                      setFeedback({
                        kind: 'ok',
                        text: `Match Result: ${
                          settled.winnerTeam ? `${settled.winnerTeam.toUpperCase()} WIN` : 'Settled'
                        } (${settled.alphaScore} – ${settled.bravoScore})`,
                      });
                      await loadArena();
                      await onBalanceChange?.();
                    })
                  }
                  className="min-h-[44px] px-4 rounded-xl bg-[#15202B] border border-[#1C2935] text-xs font-semibold text-[#F5F7FA] cursor-pointer"
                >
                  Settle Match
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  forfeitArenaMatchServer(activeMatch.id).then(async () => {
                    triggerAnimationFx('defeat_effect', 'Match Forfeited');
                    await loadArena();
                    await onBalanceChange?.();
                  })
                }
                className="min-h-[44px] px-4 rounded-xl bg-[#111A24] border border-[#FF5263]/40 text-xs font-semibold text-[#FF5263] cursor-pointer"
              >
                Forfeit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Matchmaking Queue & Direct Opponent Search */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
              <Swords className="w-4 h-4 text-[#00E5FF]" />
              QUEUE MATCHMAKING ({mode.toUpperCase()})
            </h4>
            <div className="flex rounded-xl bg-[#0B1018] border border-[#1C2935] p-1">
              {(['ranked', 'casual'] as ArenaQueueType[]).map(qt => (
                <button
                  key={qt}
                  type="button"
                  onClick={() => setQueueType(qt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                    queueType === qt ? 'bg-[#00E5FF] text-[#050609]' : 'text-[#A3AFBF]'
                  }`}
                >
                  {qt}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {ARENA_EXERCISE_TEMPLATES.map(ex => (
              <button
                key={ex.id}
                type="button"
                onClick={() => setExerciseId(ex.id)}
                className={`min-h-[44px] p-3 rounded-xl border text-left cursor-pointer ${
                  exerciseId === ex.id
                    ? 'bg-[#15202B] border-[#00E5FF] text-[#F5F7FA]'
                    : 'bg-[#0B1018] border-[#1C2935] text-[#A3AFBF]'
                }`}
              >
                <span className="block text-xs font-bold">{ex.name}</span>
                <span className="block text-[11px] font-mono text-[#00E5FF]">
                  {ex.pointsPerRep} pts/rep · {ex.maxDurationSeconds}s
                </span>
              </button>
            ))}
          </div>

          {arenaState?.queueTicket ? (
            <div className="p-4 rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF]/40 flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-bold text-[#00E5FF]">
                  Searching for {arenaState.queueTicket.mode} {arenaState.queueTicket.queueType} players...
                </p>
                <p className="text-[#A3AFBF] mt-0.5">
                  Real opponent queue active ({arenaState.queueTicket.rating} MMR). No bots are injected.
                </p>
              </div>
              <button
                type="button"
                onClick={handleQueueLeave}
                className="min-h-[44px] px-4 rounded-xl bg-[#111A24] border border-[#1C2935] text-xs font-bold text-[#F5F7FA] cursor-pointer"
              >
                Leave Queue
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleQueueJoin}
              className="min-h-[44px] w-full px-5 rounded-xl bg-[#00E5FF] text-[#050609] font-bold text-xs uppercase tracking-wider hover:opacity-90 cursor-pointer disabled:opacity-40"
            >
              Find {mode} {queueType} Match
            </button>
          )}
        </div>

        {/* Direct Opponent Search & Squad Invite */}
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#FF3CAC]" />
              DIRECT CHALLENGE &amp; SQUAD BUILDER
            </h4>
            <span className="text-[11px] font-mono text-[#A3AFBF] tabular-nums">
              Need {neededPerTeam} Bravo{neededPerTeam > 1 ? ` + ${neededPerTeam - 1} Alpha` : ''}
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#687586] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search athletes by username..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs text-[#F5F7FA]"
            />
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {loading ? (
              <p className="text-xs text-[#687586] py-4 text-center">Loading athletes...</p>
            ) : !arenaState || arenaState.opponents.length === 0 ? (
              <p className="text-xs text-[#687586] py-4 text-center">
                No matching athletes found. Invite real friends or other active players to challenge directly.
              </p>
            ) : (
              arenaState.opponents.map(op => {
                const isBravo = selectedBravoIds.includes(op.userId);
                const isAlpha = selectedAlphaExtras.includes(op.userId);
                const ratingInfo = op.ratings[mode];
                return (
                  <div
                    key={op.userId}
                    className="p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#F5F7FA] truncate">
                        {op.username}{' '}
                        {op.countryCode && (
                          <span className="text-[#00E5FF] font-mono">({op.countryCode})</span>
                        )}
                      </p>
                      <p className="text-[11px] font-mono text-[#687586] tabular-nums">
                        {ratingInfo.division} · {ratingInfo.rating} MMR · {op.presenceStatus}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {neededPerTeam > 1 && (
                        <button
                          type="button"
                          onClick={() => toggleAlpha(op.userId)}
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            isAlpha
                              ? 'bg-[#00E5FF] text-[#050609] border-[#00E5FF]'
                              : 'bg-[#111A24] text-[#00E5FF] border-[#1C2935]'
                          }`}
                        >
                          {isAlpha ? 'Ally ✓' : '+Ally'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleBravo(op.userId)}
                        className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          isBravo
                            ? 'bg-[#FF3CAC] text-[#050609] border-[#FF3CAC]'
                            : 'bg-[#111A24] text-[#FF3CAC] border-[#1C2935]'
                        }`}
                      >
                        {isBravo ? 'Opponent ✓' : '+Opponent'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <button
            type="button"
            disabled={
              busy ||
              selectedBravoIds.length !== neededPerTeam ||
              selectedAlphaExtras.length !== neededPerTeam - 1
            }
            onClick={handleSendInvite}
            className="min-h-[44px] w-full px-4 rounded-xl bg-[#FF3CAC] text-[#050609] font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40"
          >
            Send {mode} Challenge Invite
          </button>
        </div>
      </div>

      {/* Separate Ladder Leaderboard & Match History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#FFB547]" />
              SEASONAL {mode.toUpperCase()} RANKED LEADERBOARD
            </h4>
            <span className="text-[11px] font-mono text-[#687586]">
              Isolated {mode} ratings
            </span>
          </div>
          {!arenaState || arenaState.leaderboard.length === 0 ? (
            <p className="text-xs text-[#687586] py-4">No ranked placements yet for {mode}.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {arenaState.leaderboard.map((entry, idx) => (
                <div
                  key={entry.userId}
                  className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs ${
                    entry.userId === currentUserId
                      ? 'bg-[#15202B] border-[#00E5FF]/50'
                      : 'bg-[#0B1018] border-[#1C2935]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-[#F5F7FA] truncate">{entry.username}</span>
                    <span
                      className="text-[11px] font-mono"
                      style={{ color: getDivisionAccent(entry.division) }}
                    >
                      {entry.division}
                    </span>
                  </div>
                  <div className="font-mono text-[#F5F7FA] tabular-nums shrink-0">
                    {entry.rating} MMR · {entry.wins}W-{entry.losses}L
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Divisions Legend */}
          <div className="pt-2 border-t border-[#1C2935] flex flex-wrap gap-2 text-[11px] font-mono">
            {ARENA_DIVISIONS.map(d => (
              <span key={d.division} style={{ color: d.accentHex }}>
                {d.division} ({d.minRating}+)
              </span>
            ))}
          </div>
        </div>

        {/* Match History + Rematch & Dispute */}
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#A3FF12]" />
            ARENA MATCH HISTORY
          </h4>
          {!arenaState || arenaState.history.length === 0 ? (
            <p className="text-xs text-[#687586] py-4">No completed Arena matches yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {arenaState.history.map(m => {
                const me = m.participants.find(p => p.userId === currentUserId);
                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#F5F7FA]">
                        {m.mode} {m.queueType} · {m.exercise.name}
                      </span>
                      <span className="font-mono text-[#00E5FF] tabular-nums">
                        {m.alphaScore} — {m.bravoScore}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#A3AFBF]">
                      <span>
                        Result: {m.winnerTeam ? `${m.winnerTeam.toUpperCase()} WIN` : m.status.toUpperCase()}
                        {me && me.ratingDelta !== 0 && (
                          <strong className={me.ratingDelta > 0 ? 'text-[#A3FF12] ml-2' : 'text-[#FF5263] ml-2'}>
                            {me.ratingDelta > 0 ? `+${me.ratingDelta}` : me.ratingDelta} MMR
                          </strong>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRematch(m)}
                          className="text-[#00E5FF] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Rematch
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisputeMatchId(m.id)}
                          className="text-[#FFB547] hover:underline cursor-pointer"
                        >
                          Dispute
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeLadder && activeLadder.protectionMatchesRemaining > 0 && (
            <div className="p-3 rounded-xl bg-[#0B1018] border border-[#00E5FF]/30 text-xs text-[#00E5FF] flex items-center gap-2">
              <Users className="w-4 h-4 shrink-0" />
              Promotion Demotion Shield Active: {activeLadder.protectionMatchesRemaining} protected match(es) remaining.
            </div>
          )}
        </div>
      </div>

      {/* Live Arena Exercise Modal */}
      <BattleLiveCameraModal
        isOpen={Boolean(liveCameraMatch)}
        title={liveCameraMatch ? `${liveCameraMatch.mode.toUpperCase()} Arena Live Match` : ''}
        subtitle={
          liveCameraMatch
            ? `Locked Challenge: ${liveCameraMatch.exercise.name} (${liveCameraMatch.exercise.pointsPerRep} pts/rep)`
            : ''
        }
        lockedExerciseId={liveCameraMatch?.exercise.id}
        maxDurationSeconds={liveCameraMatch?.durationSeconds || 300}
        onClose={() => setLiveCameraMatch(null)}
        onSubmitVerified={async telemetry => {
          if (!liveCameraMatch) return;
          const res = await submitArenaWorkoutServer(liveCameraMatch.id, telemetry);
          await loadArena(mode, search);
          await onBalanceChange?.();
          setFeedback({
            kind: 'ok',
            text: `Verified ${res.verifiedReps} reps (${res.computedScore} pts) submitted to Arena match!`,
          });
        }}
      />

      {/* Match Dispute Modal */}
      {disputeMatchId && (
        <div className="fixed inset-0 z-50 bg-[#050609]/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#111A24] border border-[#1C2935] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                File Arena Match Dispute
              </h4>
              <button
                type="button"
                onClick={() => setDisputeMatchId(null)}
                className="p-2 text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={disputeReason}
              onChange={e => setDisputeReason(e.target.value)}
              placeholder="Reason (e.g. Suspected camera spoofing, disconnect)"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs text-[#F5F7FA]"
            />
            <textarea
              rows={3}
              value={disputeDetails}
              onChange={e => setDisputeDetails(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full p-3 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs text-[#F5F7FA]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisputeMatchId(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs text-[#A3AFBF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!disputeReason.trim()}
                onClick={async () => {
                  await disputeArenaMatchServer(disputeMatchId, disputeReason, disputeDetails);
                  setDisputeMatchId(null);
                  setDisputeReason('');
                  setDisputeDetails('');
                  setFeedback({
                    kind: 'ok',
                    text: 'Dispute submitted to Superadmin review queue.',
                  });
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#FFB547] text-[#050609] font-bold text-xs uppercase cursor-pointer disabled:opacity-40"
              >
                Submit Dispute
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
