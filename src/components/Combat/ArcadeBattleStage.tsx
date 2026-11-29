import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Flame,
  Footprints,
  Hand,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type { DungeonCombatAction } from '../../types/game';

export interface ArcadeFighterVisual {
  name: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  hp: number;
  maxHp: number;
  stamina?: number;
  maxStamina?: number;
}

export interface ArcadeFloatPopup {
  id: number;
  target: 'player' | 'opponent';
  text: string;
  tone: 'damage' | 'crit' | 'guard' | 'heal';
}

interface ArcadeBattleStageProps {
  arenaLabel: string;
  roundOrLevelBadge: string;
  player: ArcadeFighterVisual;
  opponent: ArcadeFighterVisual;
  turnCount: number;
  comboCount?: number;
  telegraphActive?: boolean;
  telegraphText?: string | null;
  status: 'active' | 'victory' | 'defeat';
  busy?: boolean;
  combatLog: string;
  recentLogs?: string[];
  lastAction?: DungeonCombatAction | null;
  lastOutcome?: {
    playerDamage: number;
    bossDamage: number;
    isCrit?: boolean;
    isDefended?: boolean;
    isCountered?: boolean;
    seq: number;
  } | null;
  onAction: (action: DungeonCombatAction) => void;
  victoryActionLabel?: string;
  onVictoryAction?: () => void;
  defeatActionLabel?: string;
  onDefeatAction?: () => void;
  onReset?: () => void;
  rewardBanner?: string | null;
}

export const ArcadeBattleStage: React.FC<ArcadeBattleStageProps> = ({
  arenaLabel,
  roundOrLevelBadge,
  player,
  opponent,
  turnCount,
  comboCount = 0,
  telegraphActive = false,
  telegraphText,
  status,
  busy = false,
  combatLog,
  recentLogs = [],
  lastAction,
  lastOutcome,
  onAction,
  victoryActionLabel = 'Next Level',
  onVictoryAction,
  defeatActionLabel = 'Retry Bout',
  onDefeatAction,
  onReset,
  rewardBanner,
}) => {
  const [playerPose, setPlayerPose] = useState<'idle' | 'punch' | 'leg' | 'defence' | 'hit'>('idle');
  const [opponentPose, setOpponentPose] = useState<'idle' | 'hit' | 'attack'>('idle');
  const [popups, setPopups] = useState<ArcadeFloatPopup[]>([]);

  useEffect(() => {
    if (!lastOutcome) return;

    const seq = lastOutcome.seq;
    const nextPopups: ArcadeFloatPopup[] = [];

    if (lastOutcome.isDefended) {
      setPlayerPose('defence');
      if (lastOutcome.isCountered && lastOutcome.playerDamage > 0) {
        setOpponentPose('hit');
        nextPopups.push({
          id: seq * 10 + 1,
          target: 'opponent',
          text: `COUNTER -${lastOutcome.playerDamage}`,
          tone: 'crit',
        });
      }
      nextPopups.push({
        id: seq * 10 + 2,
        target: 'player',
        text: lastOutcome.bossDamage > 0 ? `GUARDED -${lastOutcome.bossDamage}` : 'EVADED!',
        tone: 'guard',
      });
    } else {
      setPlayerPose(lastAction === 'leg_attack' ? 'leg' : 'punch');
      if (lastOutcome.playerDamage > 0) {
        setOpponentPose('hit');
        nextPopups.push({
          id: seq * 10 + 1,
          target: 'opponent',
          text: `${lastOutcome.isCrit ? 'CRIT ' : ''}-${lastOutcome.playerDamage}`,
          tone: lastOutcome.isCrit ? 'crit' : 'damage',
        });
      }
      if (lastOutcome.bossDamage > 0) {
        setTimeout(() => setOpponentPose('attack'), 180);
        setTimeout(() => setPlayerPose('hit'), 260);
        nextPopups.push({
          id: seq * 10 + 2,
          target: 'player',
          text: `-${lastOutcome.bossDamage}`,
          tone: 'damage',
        });
      }
    }

    if (nextPopups.length > 0) {
      setPopups(prev => [...prev.slice(-4), ...nextPopups]);
    }

    const resetTimer = setTimeout(() => {
      setPlayerPose('idle');
      setOpponentPose('idle');
    }, 520);

    const clearPopupTimer = setTimeout(() => {
      setPopups(prev => prev.filter(p => !nextPopups.some(np => np.id === p.id)));
    }, 1050);

    return () => {
      clearTimeout(resetTimer);
      clearTimeout(clearPopupTimer);
    };
  }, [lastOutcome, lastAction]);

  const playerHpPct = Math.max(0, Math.min(100, (player.hp / Math.max(1, player.maxHp)) * 100));
  const oppHpPct = Math.max(0, Math.min(100, (opponent.hp / Math.max(1, opponent.maxHp)) * 100));
  const stamina = Math.max(0, Math.min(100, player.stamina ?? 100));
  const maxStamina = player.maxStamina ?? 100;
  const staminaPct = Math.max(0, Math.min(100, (stamina / Math.max(1, maxStamina)) * 100));
  const actionsDisabled = busy || status !== 'active';

  return (
    <div className="relative overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#061225] shadow-2xl">
      {/* Top Symmetrical Arcade HUD */}
      <div className="relative z-10 border-b border-white/10 bg-[#0A1930]/90 px-4 py-3 sm:px-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-cyan-300">
              {arenaLabel}
            </span>
            <span className="text-slate-500">·</span>
            <span className="font-semibold text-white">{roundOrLevelBadge}</span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-slate-300">
            <span>TURN {turnCount}</span>
            {comboCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded bg-cyan-500/15 px-2 py-0.5 font-bold text-cyan-300">
                <Flame className="h-3 w-3" /> {comboCount}x COMBO
              </span>
            )}
            {onReset && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1 text-slate-400 transition hover:text-white"
                title="Reset Bout"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
          {/* Player Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 truncate">
                <span className="font-bold text-white">{player.name}</span>
                <span className="text-[11px] text-cyan-300">{player.badgeText}</span>
              </div>
              <span className="font-mono font-bold text-emerald-300">
                {player.hp} / {player.maxHp} HP
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-white/10">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-blue-500"
                initial={false}
                animate={{ width: `${playerHpPct}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <Zap className="h-3 w-3" /> Stamina
              </span>
              <span className="font-mono">{stamina} / {maxStamina}</span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-300"
                initial={false}
                animate={{ width: `${staminaPct}%` }}
                transition={{ duration: 0.25 }}
              />
            </div>
          </div>

          {/* VS Emblem */}
          <div className="hidden h-10 w-10 items-center justify-center rounded-full border border-cyan-400/35 bg-[#061225] font-mono text-xs font-black tracking-wider text-cyan-300 md:flex">
            VS
          </div>

          {/* Opponent Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-mono font-bold text-rose-300">
                {opponent.hp} / {opponent.maxHp} HP
              </span>
              <div className="flex items-center gap-2 truncate">
                <span className="text-[11px] text-amber-300">{opponent.badgeText}</span>
                <span className="font-bold text-white">{opponent.name}</span>
              </div>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-white/10">
              <motion.div
                className="ml-auto h-full rounded-full bg-gradient-to-l from-rose-500 via-orange-500 to-amber-400"
                initial={false}
                animate={{ width: `${oppHpPct}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
            <p className="mt-1.5 truncate text-right text-[11px] text-slate-400">
              {opponent.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* 2D Arcade Battle Stage Canvas */}
      <div className="relative min-h-[300px] overflow-hidden bg-gradient-to-b from-[#081934] via-[#0B2246] to-[#050E1E] px-4 py-6 sm:min-h-[340px] sm:px-10">
        {/* Atmospheric Stage Spotlights & Arena Floor Perspective */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_35%,rgba(22,119,255,0.20),transparent_48%),radial-gradient(circle_at_75%_35%,rgba(0,217,255,0.16),transparent_48%)]" />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 border-t border-cyan-400/20 bg-gradient-to-b from-cyan-500/10 to-[#040B18]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(56,217,245,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,217,245,0.08) 1px, transparent 1px)',
            backgroundSize: '42px 24px',
          }}
        />

        {/* Boss Telegraph Warning Strip */}
        <AnimatePresence>
          {telegraphActive && status === 'active' && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="relative z-20 mx-auto mb-4 flex max-w-xl items-center justify-center gap-2 rounded-full border border-amber-400/50 bg-amber-500/15 px-4 py-1.5 text-center text-xs font-semibold text-amber-200 backdrop-blur-sm"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <span>{telegraphText || 'Heavy incoming strike telegraphed — DEFENCE / STEP BACK to counter!'}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Fighters Face-Off */}
        <div className="relative z-10 mx-auto flex max-w-4xl items-end justify-between gap-4 pt-3 sm:pt-5">
          {/* LEFT: Player Fighter */}
          <div className="relative flex w-1/2 max-w-[230px] flex-col items-center">
            {/* Floating Damage/Guard Popups */}
            <div className="pointer-events-none absolute -top-6 left-1/2 z-30 -translate-x-1/2 space-y-1">
              <AnimatePresence>
                {popups
                  .filter(p => p.target === 'player')
                  .map(p => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 12, scale: 0.85 }}
                      animate={{ opacity: 1, y: -14, scale: 1.05 }}
                      exit={{ opacity: 0, y: -28 }}
                      className={`whitespace-nowrap font-mono text-sm font-black drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${
                        p.tone === 'guard'
                          ? 'text-cyan-300'
                          : p.tone === 'heal'
                          ? 'text-emerald-300'
                          : 'text-rose-400'
                      }`}
                    >
                      {p.text}
                    </motion.div>
                  ))}
              </AnimatePresence>
            </div>

            <motion.div
              animate={
                playerPose === 'punch'
                  ? { x: [0, 56, 0], rotate: [0, 5, 0], scale: [1, 1.06, 1] }
                  : playerPose === 'leg'
                  ? { x: [0, 68, 0], y: [0, -16, 0], rotate: [0, -6, 0], scale: [1, 1.08, 1] }
                  : playerPose === 'defence'
                  ? { x: [0, -28, 0], scale: [1, 0.96, 1] }
                  : playerPose === 'hit'
                  ? { x: [0, -14, 10, -8, 0] }
                  : { y: [0, -4, 0] }
              }
              transition={
                playerPose === 'idle'
                  ? { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.42, ease: 'easeOut' }
              }
              className="relative"
            >
              {playerPose === 'defence' && (
                <div className="pointer-events-none absolute -inset-2 rounded-2xl border-2 border-cyan-300/80 bg-cyan-400/15 shadow-[0_0_24px_rgba(0,217,255,0.45)]" />
              )}
              <div className="relative h-36 w-36 overflow-hidden rounded-2xl border-2 border-cyan-400/50 bg-[#0A1930] shadow-[0_12px_36px_rgba(0,217,255,0.2)] sm:h-44 sm:w-44">
                <img
                  src={player.imageUrl}
                  alt={player.name}
                  className="h-full w-full object-cover object-top"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#061225] via-[#061225]/60 to-transparent" />
                <span className="absolute bottom-2 left-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  {player.subtitle}
                </span>
              </div>
            </motion.div>
            <div className="mt-2 h-3 w-32 rounded-full bg-cyan-400/20 blur-md" />
          </div>

          {/* RIGHT: Boss / Rival Fighter */}
          <div className="relative flex w-1/2 max-w-[230px] flex-col items-center">
            {/* Floating Popups */}
            <div className="pointer-events-none absolute -top-6 left-1/2 z-30 -translate-x-1/2 space-y-1">
              <AnimatePresence>
                {popups
                  .filter(p => p.target === 'opponent')
                  .map(p => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 12, scale: 0.85 }}
                      animate={{ opacity: 1, y: -16, scale: p.tone === 'crit' ? 1.2 : 1.05 }}
                      exit={{ opacity: 0, y: -30 }}
                      className={`whitespace-nowrap font-mono text-base font-black drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] ${
                        p.tone === 'crit' ? 'text-amber-300' : 'text-cyan-200'
                      }`}
                    >
                      {p.text}
                    </motion.div>
                  ))}
              </AnimatePresence>
            </div>

            <motion.div
              animate={
                status === 'victory'
                  ? { opacity: 0.35, y: 18, scale: 0.9 }
                  : opponentPose === 'hit'
                  ? { x: [0, 18, -10, 8, 0], scale: [1, 0.96, 1] }
                  : opponentPose === 'attack'
                  ? { x: [0, -52, 0], scale: [1, 1.07, 1] }
                  : { y: [0, -5, 0] }
              }
              transition={
                opponentPose === 'idle' && status !== 'victory'
                  ? { duration: 2.9, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.42, ease: 'easeOut' }
              }
              className="relative"
            >
              <div
                className={`relative h-36 w-36 overflow-hidden rounded-2xl border-2 bg-[#0A1930] sm:h-44 sm:w-44 ${
                  telegraphActive
                    ? 'border-amber-400 shadow-[0_0_32px_rgba(251,191,36,0.45)]'
                    : 'border-rose-400/45 shadow-[0_12px_36px_rgba(244,63,94,0.18)]'
                }`}
              >
                <img
                  src={opponent.imageUrl}
                  alt={opponent.name}
                  className="h-full w-full object-cover object-top"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#061225] via-[#061225]/60 to-transparent" />
                <span className="absolute bottom-2 right-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
                  {opponent.badgeText}
                </span>
              </div>
            </motion.div>
            <div className="mt-2 h-3 w-32 rounded-full bg-rose-500/20 blur-md" />
          </div>
        </div>

        {/* Victory / Defeat Overlay */}
        <AnimatePresence>
          {status !== 'active' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#061225]/82 p-4 backdrop-blur-sm"
            >
              <div className="max-w-md text-center">
                <div
                  className={`mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl border ${
                    status === 'victory'
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                      : 'border-rose-400/45 bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {status === 'victory' ? <Trophy className="h-7 w-7" /> : <RotateCcw className="h-7 w-7" />}
                </div>
                <h3 className="text-2xl font-black tracking-tight text-white">
                  {status === 'victory' ? 'VICTORY!' : 'DEFEATED'}
                </h3>
                <p className="mt-1.5 text-sm text-slate-300">{combatLog}</p>
                {rewardBanner && status === 'victory' && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1 text-xs font-bold text-amber-200">
                    <Sparkles className="h-3.5 w-3.5" /> {rewardBanner}
                  </div>
                )}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {status === 'victory' && onVictoryAction && (
                    <button
                      type="button"
                      onClick={onVictoryAction}
                      className="rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110"
                    >
                      {victoryActionLabel}
                    </button>
                  )}
                  {status === 'defeat' && onDefeatAction && (
                    <button
                      type="button"
                      onClick={onDefeatAction}
                      className="rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110"
                    >
                      {defeatActionLabel}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* STRICTLY 3 ARCADE COMBAT CONTROLS ONLY */}
      <div className="border-t border-white/10 bg-[#0A1930] px-4 py-4 sm:px-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('punch')}
            className="group flex items-center justify-between rounded-xl border border-blue-400/35 bg-[#102440] px-4 py-3 text-left transition hover:border-cyan-400 hover:bg-[#143056] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/20 text-blue-300 transition group-hover:bg-cyan-500/25 group-hover:text-cyan-200">
                <Hand className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-wide text-white">PUNCH</div>
                <div className="text-[11px] text-slate-400">Fast strike · +16 Stamina</div>
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-cyan-300">HANDS</span>
          </button>

          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('leg_attack')}
            className="group flex items-center justify-between rounded-xl border border-cyan-400/40 bg-[#102440] px-4 py-3 text-left transition hover:border-cyan-300 hover:bg-[#143056] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300 transition group-hover:bg-cyan-400/30 group-hover:text-white">
                <Footprints className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-wide text-white">LEG ATTACK</div>
                <div className="text-[11px] text-slate-400">
                  Heavy kick · {stamina >= 18 ? '18 Stamina' : 'Low Stamina'}
                </div>
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-amber-300">HEAVY</span>
          </button>

          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('defence_step_back')}
            className="group flex items-center justify-between rounded-xl border border-emerald-400/35 bg-[#102440] px-4 py-3 text-left transition hover:border-emerald-300 hover:bg-[#143056] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300 transition group-hover:bg-emerald-400/30 group-hover:text-white">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-wide text-white">
                  DEFENCE / STEP BACK
                </div>
                <div className="text-[11px] text-slate-400">Evade &amp; counter · +24 Stamina</div>
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-emerald-300">GUARD</span>
          </button>
        </div>

        {/* Live Combat Readout */}
        <div className="mt-3 flex flex-col gap-1 border-t border-white/10 pt-2.5 text-xs text-slate-300">
          <div className="font-medium text-cyan-100">{combatLog}</div>
          {recentLogs.length > 1 && (
            <div className="truncate text-[11px] text-slate-500">
              Prev: {recentLogs[1]}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
