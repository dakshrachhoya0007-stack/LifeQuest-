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
import {
  ARENA_EXERCISE_TEMPLATES,
  COMPETITIVE_RANK_TIERS,
  getCompetitiveRankDef,
  resolveCompetitiveRank,
} from '../../data/battleData';
import { BattleLiveCameraModal } from './BattleLiveCameraModal';
import { useGame } from '../../context/GameContext';
import { Character2DAvatar } from '../Character/Character2DAvatar';
import { RankTierBadge } from './RankTierBadge';
import { RankPromotionOverlay, type RankPromotionDetails } from './RankPromotionOverlay';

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
  const [promotionModal, setPromotionModal] = useState<RankPromotionDetails | null>(null);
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
        bravoUserIds:
          myTeam === 'alpha'
            ? bravo
            : m.participants.filter(p => p.team === 'alpha').map(p => p.userId),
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
    : arenaState?.history &&
      arenaState.history.length > 0 &&
      feedback?.kind === 'ok' &&
      feedback.text.includes('Result')
    ? 4
    : 1;

  return (
    <div className="space-y-6">
      <RankPromotionOverlay promotion={promotionModal} onClose={() => setPromotionModal(null)} />

      {/* 4-Step Arena Flow */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-[#0D111A] border border-[#222B3B] text-xs">
        {[
          { step: 1, title: 'Choose Mode', sub: '1v1 · 2v2 · 4v4' },
          { step: 2, title: 'Find Match', sub: 'Queue or Challenge' },
          { step: 3, title: 'Complete Challenge', sub: 'Verified Fitness Reps' },
          { step: 4, title: 'View Result', sub: 'Isolated Mode Rank & BP' },
        ].map(item => {
          const isCurrent = arenaStepIndex === item.step;
          const isDone = arenaStepIndex > item.step;
          return (
            <div
              key={item.step}
              className={`px-3 py-2 rounded-xl border transition-colors ${
                isCurrent
                  ? 'bg-[#192233] border-[#EF4444] text-[#F8FAFC]'
                  : isDone
                  ? 'bg-[#07090F] border-[#10B981]/50 text-[#10B981]'
                  : 'bg-[#07090F] border-[#222B3B] text-[#94A3B8]'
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

      {/* Mode Selector + Isolated 18-Tier Rank Crests */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(['1v1', '2v2', '4v4'] as ArenaMode[]).map(m => {
          const lad = arenaState?.ladders[m];
          const selected = mode === m;
          const bp = lad?.battlePoints ?? 0;
          const resolved = resolveCompetitiveRank(bp);
          return (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setSelectedAlphaExtras([]);
                setSelectedBravoIds([]);
              }}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2.5 ${
                selected
                  ? 'bg-[#192233] border-[#EF4444] shadow-lg shadow-[#EF4444]/10'
                  : 'bg-[#0D111A] border-[#222B3B] hover:border-[#F97316]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono uppercase tracking-wider text-[#F97316]">
                  {m === '1v1' ? '1v1 Solo Ranked' : m === '2v2' ? '2v2 Duo Ranked' : '4v4 Squad Ranked'}
                </span>
                <RankTierBadge
                  rankTier={lad?.rankTier || resolved.tier}
                  battlePoints={bp}
                  size="xs"
                />
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-black font-['Space_Grotesk'] text-[#F8FAFC] tabular-nums">
                  {bp} BP
                </span>
                <span className="text-xs font-mono text-[#CBD5E1] tabular-nums">
                  {lad ? `${lad.wins}W-${lad.losses}L · ${lad.rating} MMR` : '0W-0L · 1000 MMR'}
                </span>
              </div>

              <div className="space-y-1">
                <div className="h-1.5 rounded-full bg-[#07090F] border border-[#222B3B] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${resolved.progressPercent}%`,
                      background: `linear-gradient(90deg, ${resolved.def.accentHex}, ${resolved.def.glowHex})`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-[#94A3B8] tabular-nums">
                  <span>{resolved.pointsInDivision} / 100 BP Division</span>
                  <span>
                    {lad ? `${lad.currentWinStreak} Streak · Peak ${lad.peakRankTier || resolved.tier}` : 'Bronze III'}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-[#10B981]/10 border-[#10B981]/45 text-[#10B981]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/45 text-[#EF4444]'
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
        <div className="p-5 rounded-2xl bg-[#0D111A] border border-[#F97316]/55 space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F97316] flex items-center gap-2">
            <Swords className="w-4 h-4" />
            INCOMING ARENA INVITATIONS
          </h4>
          {arenaState.pendingInvites.map(inv => (
            <div
              key={inv.id}
              className="p-4 rounded-xl bg-[#131926] border border-[#222B3B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div>
                <p className="font-bold text-[#F8FAFC]">
                  {inv.mode} {inv.queueType.toUpperCase()} · {inv.exercise.name}
                </p>
                <p className="text-[#CBD5E1] mt-0.5">
                  Challengers: {inv.participants.map(p => p.username).join(', ')}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => respondArenaInviteServer(inv.id, 'accept').then(() => loadArena())}
                  className="min-h-[44px] px-4 rounded-xl bg-[#10B981] text-[#07090F] font-bold uppercase cursor-pointer"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => respondArenaInviteServer(inv.id, 'decline').then(() => loadArena())}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0D111A] border border-[#EF4444]/40 text-[#EF4444] font-bold uppercase cursor-pointer"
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
        <div className="p-6 rounded-2xl bg-[#0D111A] border-2 border-[#EF4444]/70 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#F97316]">
                <span className="uppercase font-bold">
                  {activeMatch.mode} {activeMatch.queueType} Arena Match
                </span>
                <span className="text-[#94A3B8]">·</span>
                <span className="text-[#10B981] uppercase">{activeMatch.status.replace('_', ' ')}</span>
              </div>
              <h3 className="font-['Space_Grotesk'] font-black text-xl text-[#F8FAFC] mt-1">
                Balanced Rule: {activeMatch.exercise.name} ({activeMatch.exercise.pointsPerRep} pts/rep)
              </h3>
              <p className="text-xs text-[#CBD5E1]">{activeMatch.exercise.description}</p>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-4 py-2 rounded-xl bg-[#131926] border border-[#222B3B] text-center">
                <span className="text-[10px] font-mono text-[#94A3B8] uppercase block">
                  {activeMatch.status === 'ready_check'
                    ? 'Ready Window'
                    : activeMatch.status === 'countdown'
                    ? 'Match Starts In'
                    : 'Battle Clock (Max 5m)'}
                </span>
                <span className="text-xl font-black font-['Space_Grotesk'] text-[#F97316] tabular-nums flex items-center gap-1.5">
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
                  className="p-4 rounded-xl bg-[#131926] border border-[#222B3B] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono font-bold uppercase ${
                        side === 'alpha' ? 'text-[#3B82F6]' : 'text-[#EF4444]'
                      }`}
                    >
                      Team {side}
                    </span>
                    <span className="text-xl font-black font-['Space_Grotesk'] text-[#F8FAFC] tabular-nums">
                      {teamScore} pts
                    </span>
                  </div>
                  {members.map(m => (
                    <div
                      key={m.userId}
                      className="px-3 py-2 rounded-lg bg-[#0D111A] border border-[#222B3B] flex items-center justify-between text-xs gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Character2DAvatar
                          size="xs"
                          displayName={m.username}
                          customAvatarUrl={m.avatarUrl}
                        />
                        <div className="min-w-0">
                          <span className="font-bold text-[#F8FAFC] truncate block">{m.username}</span>
                          <span className="text-[11px] font-mono text-[#94A3B8] block">
                            {m.rankTierBefore || 'Bronze III'} · {m.ratingBefore} MMR ·{' '}
                            {m.ready ? 'Ready' : 'Pending Ready'}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#10B981] tabular-nums shrink-0">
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
                className="min-h-[44px] px-5 rounded-xl bg-[#10B981] text-[#07090F] font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Confirm Ready Check
              </button>
            )}

            {(activeMatch.status === 'live' || activeMatch.status === 'countdown') && (
              <button
                type="button"
                onClick={() => setLiveCameraMatch(activeMatch)}
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#EF4444] to-[#F97316] text-[#07090F] font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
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
                      const me = settled.participants.find(p => p.userId === currentUserId);
                      const myTeam = me?.team;
                      if (settled.winnerTeam && myTeam) {
                        if (settled.winnerTeam === myTeam) {
                          triggerAnimationFx('match_victory', `${settled.mode.toUpperCase()} Arena Victory`);
                        } else {
                          triggerAnimationFx('defeat_effect', `${settled.mode.toUpperCase()} Arena Defeat`);
                        }
                      }
                      const baseDelta =
                        (me?.battlePointsDelta ?? 0) -
                        (me?.performanceBonus ?? 0) -
                        (me?.fairPlayBonus ?? 0);
                      const bpSuffix =
                        settled.queueType === 'ranked' && typeof me?.battlePointsDelta === 'number'
                          ? ` · ${me.battlePointsDelta >= 0 ? `+${me.battlePointsDelta}` : me.battlePointsDelta} BP (Base ${
                              baseDelta >= 0 ? `+${baseDelta}` : baseDelta
                            } + Perf +${me.performanceBonus ?? 0} + Fair +${me.fairPlayBonus ?? 0})`
                          : '';
                      if (me?.promoted && me.rankTierBefore && me.rankTierAfter && typeof me.battlePointsAfter === 'number') {
                        const afterDef = getCompetitiveRankDef(me.rankTierAfter);
                        setPromotionModal({
                          categoryLabel: `${settled.mode.toUpperCase()} Ranked`,
                          rankBefore: me.rankTierBefore,
                          rankAfter: me.rankTierAfter,
                          pointsAfter: me.battlePointsAfter,
                          baseDelta,
                          performanceBonus: me.performanceBonus ?? 0,
                          fairPlayBonus: me.fairPlayBonus ?? 0,
                          totalDelta: me.battlePointsDelta ?? 0,
                          protectionMatches: afterDef.protectionMatchesAfterPromo,
                        });
                      }
                      setFeedback({
                        kind: 'ok',
                        text: `Match Result: ${
                          settled.winnerTeam ? `${settled.winnerTeam.toUpperCase()} WIN` : 'Settled'
                        } (${settled.alphaScore} – ${settled.bravoScore})${bpSuffix}`,
                      });
                      await loadArena();
                      await onBalanceChange?.();
                    })
                  }
                  className="min-h-[44px] px-4 rounded-xl bg-[#192233] border border-[#222B3B] text-xs font-semibold text-[#F8FAFC] cursor-pointer"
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
                className="min-h-[44px] px-4 rounded-xl bg-[#0D111A] border border-[#EF4444]/40 text-xs font-semibold text-[#EF4444] cursor-pointer"
              >
                Forfeit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Matchmaking Queue & Direct Opponent Search */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="p-5 rounded-2xl bg-[#0D111A] border border-[#222B3B] space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-['Space_Grotesk'] font-bold text-base text-[#F8FAFC] flex items-center gap-2">
              <Swords className="w-4 h-4 text-[#EF4444]" />
              QUEUE MATCHMAKING ({mode.toUpperCase()})
            </h4>
            <div className="flex rounded-xl bg-[#131926] border border-[#222B3B] p-1">
              {(['ranked', 'casual'] as ArenaQueueType[]).map(qt => (
                <button
                  key={qt}
                  type="button"
                  onClick={() => setQueueType(qt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                    queueType === qt ? 'bg-[#EF4444] text-[#07090F]' : 'text-[#CBD5E1]'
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
                    ? 'bg-[#192233] border-[#EF4444] text-[#F8FAFC]'
                    : 'bg-[#131926] border-[#222B3B] text-[#CBD5E1]'
                }`}
              >
                <span className="block text-xs font-bold">{ex.name}</span>
                <span className="block text-[11px] font-mono text-[#F97316]">
                  {ex.pointsPerRep} pts/rep · {ex.maxDurationSeconds}s
                </span>
              </button>
            ))}
          </div>

          {arenaState?.queueTicket ? (
            <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-bold text-[#F97316]">
                  Searching for {arenaState.queueTicket.mode} {arenaState.queueTicket.queueType} players...
                </p>
                <p className="text-[#CBD5E1] mt-0.5">
                  Real opponent queue active ({arenaState.queueTicket.rating} MMR). No bots are injected.
                </p>
              </div>
              <button
                type="button"
                onClick={handleQueueLeave}
                className="min-h-[44px] px-4 rounded-xl bg-[#131926] border border-[#222B3B] text-xs font-bold text-[#F8FAFC] cursor-pointer"
              >
                Leave Queue
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleQueueJoin}
              className="min-h-[44px] w-full px-5 rounded-xl bg-gradient-to-r from-[#EF4444] to-[#F97316] text-[#07090F] font-bold text-xs uppercase tracking-wider hover:brightness-110 cursor-pointer disabled:opacity-40"
            >
              Find {mode} {queueType} Match
            </button>
          )}
        </div>

        {/* Direct Opponent Search & Squad Builder */}
        <div className="p-5 rounded-2xl bg-[#0D111A] border border-[#222B3B] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-['Space_Grotesk'] font-bold text-base text-[#F8FAFC] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#F97316]" />
              DIRECT CHALLENGE &amp; SQUAD BUILDER
            </h4>
            <span className="text-[11px] font-mono text-[#CBD5E1] tabular-nums">
              Need {neededPerTeam} Bravo{neededPerTeam > 1 ? ` + ${neededPerTeam - 1} Alpha` : ''}
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search athletes by username..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#131926] border border-[#222B3B] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {loading ? (
              <p className="text-xs text-[#94A3B8] py-4 text-center">Loading athletes...</p>
            ) : !arenaState || arenaState.opponents.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-4 text-center">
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
                    className="p-3 rounded-xl bg-[#131926] border border-[#222B3B] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Character2DAvatar
                        size="xs"
                        displayName={op.username}
                        customAvatarUrl={op.avatarUrl}
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-[#F8FAFC] truncate">
                          {op.username}{' '}
                          {op.countryCode && (
                            <span className="text-[#F97316] font-mono">({op.countryCode})</span>
                          )}
                        </p>
                        <p className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                          {ratingInfo.rankTier || 'Bronze III'} · {ratingInfo.battlePoints ?? 0} BP · {op.presenceStatus}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {neededPerTeam > 1 && (
                        <button
                          type="button"
                          onClick={() => toggleAlpha(op.userId)}
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            isAlpha
                              ? 'bg-[#3B82F6] text-[#F8FAFC] border-[#3B82F6]'
                              : 'bg-[#0D111A] text-[#60A5FA] border-[#222B3B]'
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
                            ? 'bg-[#EF4444] text-[#07090F] border-[#EF4444]'
                            : 'bg-[#0D111A] text-[#EF4444] border-[#222B3B]'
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
            className="min-h-[44px] w-full px-4 rounded-xl bg-[#F97316] text-[#07090F] font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40"
          >
            Send {mode} Challenge Invite
          </button>
        </div>
      </div>

      {/* Separate Ladder Leaderboard & Match History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-2xl bg-[#0D111A] border border-[#222B3B] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F8FAFC] flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#FBBF24]" />
              SEASONAL {mode.toUpperCase()} RANKED LEADERBOARD
            </h4>
            <span className="text-[11px] font-mono text-[#94A3B8]">
              Isolated {mode} BP
            </span>
          </div>
          {!arenaState || arenaState.leaderboard.length === 0 ? (
            <p className="text-xs text-[#94A3B8] py-4">No ranked placements yet for {mode}.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {arenaState.leaderboard.map((entry, idx) => (
                <div
                  key={entry.userId}
                  className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs gap-2 ${
                    entry.userId === currentUserId
                      ? 'bg-[#192233] border-[#3B82F6]/60'
                      : 'bg-[#131926] border-[#222B3B]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-[#FBBF24] tabular-nums">
                      #{idx + 1}
                    </span>
                    <Character2DAvatar
                      size="xs"
                      displayName={entry.username}
                      customAvatarUrl={entry.avatarUrl}
                    />
                    <span className="font-bold text-[#F8FAFC] truncate">{entry.username}</span>
                    <RankTierBadge
                      rankTier={entry.rankTier || resolveCompetitiveRank(entry.battlePoints ?? 0).tier}
                      size="xs"
                      showPointsLabel={false}
                    />
                  </div>
                  <div className="font-mono text-[#F8FAFC] tabular-nums shrink-0">
                    {entry.battlePoints ?? 0} BP · {entry.wins}W-{entry.losses}L
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 18-Tier Progression Legend */}
          <div className="pt-2 border-t border-[#222B3B] flex flex-wrap gap-2 text-[10px] font-mono">
            {COMPETITIVE_RANK_TIERS.map(t => (
              <span key={t.tier} style={{ color: t.accentHex }}>
                {t.tier} ({t.minPoints}+)
              </span>
            ))}
          </div>
        </div>

        {/* Match History + Rematch & Dispute */}
        <div className="p-5 rounded-2xl bg-[#0D111A] border border-[#222B3B] space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F8FAFC] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#10B981]" />
            ARENA MATCH HISTORY
          </h4>
          {!arenaState || arenaState.history.length === 0 ? (
            <p className="text-xs text-[#94A3B8] py-4">No completed Arena matches yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {arenaState.history.map(m => {
                const me = m.participants.find(p => p.userId === currentUserId);
                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl bg-[#131926] border border-[#222B3B] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#F8FAFC]">
                        {m.mode} {m.queueType} · {m.exercise.name}
                      </span>
                      <span className="font-mono text-[#F97316] tabular-nums">
                        {m.alphaScore} — {m.bravoScore}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#CBD5E1]">
                      <span>
                        Result: {m.winnerTeam ? `${m.winnerTeam.toUpperCase()} WIN` : m.status.toUpperCase()}
                        {me && typeof me.battlePointsDelta === 'number' && m.queueType === 'ranked' && (
                          <strong className={me.battlePointsDelta >= 0 ? 'text-[#10B981] ml-2' : 'text-[#EF4444] ml-2'}>
                            {me.battlePointsDelta >= 0 ? `+${me.battlePointsDelta}` : me.battlePointsDelta} BP
                          </strong>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRematch(m)}
                          className="text-[#60A5FA] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Rematch
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisputeMatchId(m.id)}
                          className="text-[#FBBF24] hover:underline cursor-pointer"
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
            <div className="p-3 rounded-xl bg-[#131926] border border-[#3B82F6]/35 text-xs text-[#60A5FA] flex items-center gap-2">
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
        <div className="fixed inset-0 z-50 bg-[#07090F]/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0D111A] border border-[#222B3B] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-['Space_Grotesk'] font-bold text-base text-[#F8FAFC]">
                File Arena Match Dispute
              </h4>
              <button
                type="button"
                onClick={() => setDisputeMatchId(null)}
                className="p-2 text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={disputeReason}
              onChange={e => setDisputeReason(e.target.value)}
              placeholder="Reason (e.g. Suspected camera spoofing, disconnect)"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#131926] border border-[#222B3B] text-xs text-[#F8FAFC]"
            />
            <textarea
              rows={3}
              value={disputeDetails}
              onChange={e => setDisputeDetails(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full p-3 rounded-xl bg-[#131926] border border-[#222B3B] text-xs text-[#F8FAFC]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisputeMatchId(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#131926] border border-[#222B3B] text-xs text-[#CBD5E1] cursor-pointer"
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
                className="min-h-[44px] px-4 rounded-xl bg-[#FBBF24] text-[#07090F] font-bold text-xs uppercase cursor-pointer disabled:opacity-40"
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
