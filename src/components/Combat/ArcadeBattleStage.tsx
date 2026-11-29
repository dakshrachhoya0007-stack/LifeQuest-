import React, { useEffect, useRef, useState } from 'react';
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
import { sound } from '../../utils/audio';
import {
  UnifiedFightCanvas,
  type FighterPose,
  type OpponentPose,
} from './UnifiedFightCanvas';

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

interface ArcadeBattleStageProps {
  mode?: 'dungeon' | 'rivals';
  arenaTheme?: string;
  tierNumber?: number;
  dungeonLevel?: number;
  arenaLabel: string;
  roundOrLevelBadge: string;
  player: ArcadeFighterVisual;
  opponent: ArcadeFighterVisual;
  turnCount: number;
  comboCount?: number;
  telegraphActive?: boolean;
  telegraphText?: string | null;
  bossGuarding?: boolean;
  bossPhase?: 1 | 2;
  adaptedStrike?: DungeonCombatAction | null;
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
    guardBroken?: boolean;
    bossBlocked?: boolean;
    isSpecialAttack?: boolean;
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
  mode = 'dungeon',
  arenaTheme = 'void_stalker',
  tierNumber = 1,
  dungeonLevel = 1,
  arenaLabel,
  roundOrLevelBadge,
  player,
  opponent,
  turnCount,
  comboCount = 0,
  telegraphActive = false,
  telegraphText,
  bossGuarding = false,
  bossPhase = 1,
  adaptedStrike = null,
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
  const [playerPose, setPlayerPose] = useState<FighterPose>('idle');
  const [opponentPose, setOpponentPose] = useState<OpponentPose>('idle');
  const [animLock, setAnimLock] = useState<boolean>(false);
  const lastVictorySeqRef = useRef<number>(0);

  useEffect(() => {
    if (status === 'victory' && lastOutcome && lastVictorySeqRef.current !== lastOutcome.seq) {
      lastVictorySeqRef.current = lastOutcome.seq;
      sound.playVictory();
    }
  }, [status, lastOutcome]);

  useEffect(() => {
    if (!lastOutcome) {
      setPlayerPose('idle');
      setOpponentPose('idle');
      setAnimLock(false);
      return;
    }

    setAnimLock(true);
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(fn, ms);
      timers.push(id);
    };

    if (lastOutcome.isDefended) {
      setPlayerPose('defence');
      sound.playDodge();
      if (lastOutcome.bossDamage > 0) {
        setOpponentPose('walk_forward');
        schedule(() => {
          setOpponentPose(lastOutcome.isSpecialAttack ? 'special' : 'attack');
          sound.playGuardBlock();
        }, 180);
      }
      if (lastOutcome.isCountered && lastOutcome.playerDamage > 0) {
        schedule(() => {
          setPlayerPose('punch');
          setOpponentPose('hit');
          sound.playWeaknessHit();
        }, 440);
      }
      schedule(() => {
        setPlayerPose('walk_backward');
        setOpponentPose('walk_backward');
      }, 610);
      schedule(() => {
        setPlayerPose('idle');
        setOpponentPose('idle');
        setAnimLock(false);
      }, 720);
    } else {
      setPlayerPose('walk_forward');
      sound.playAttack();

      schedule(() => {
        setPlayerPose(lastAction === 'leg_attack' ? 'leg' : 'punch');
        if (lastOutcome.bossBlocked) {
          setOpponentPose('defence');
          sound.playGuardBlock();
        } else if (lastOutcome.playerDamage > 0) {
          setOpponentPose('hit');
          if (lastOutcome.isCrit || lastOutcome.guardBroken) {
            sound.playWeaknessHit();
          } else {
            sound.playBossHit();
          }
        }
      }, 140);

      schedule(() => {
        if (lastOutcome.bossDamage > 0) {
          setOpponentPose('walk_forward');
        } else {
          setPlayerPose('walk_backward');
        }
      }, 360);

      if (lastOutcome.bossDamage > 0) {
        schedule(() => {
          setOpponentPose(lastOutcome.isSpecialAttack ? 'special' : 'attack');
          setPlayerPose('hit');
          sound.playBossHit();
        }, 460);
      }

      schedule(() => {
        setPlayerPose('walk_backward');
        setOpponentPose('walk_backward');
      }, 610);

      schedule(() => {
        setPlayerPose('idle');
        setOpponentPose('idle');
        setAnimLock(false);
      }, 720);
    }

    return () => {
      timers.forEach(clearTimeout);
      setAnimLock(false);
    };
  }, [lastOutcome, lastAction]);

  const playerHpPct = Math.max(0, Math.min(100, (player.hp / Math.max(1, player.maxHp)) * 100));
  const oppHpPct = Math.max(0, Math.min(100, (opponent.hp / Math.max(1, opponent.maxHp)) * 100));
  const stamina = Math.max(0, Math.min(100, player.stamina ?? 100));
  const maxStamina = player.maxStamina ?? 100;
  const staminaPct = Math.max(0, Math.min(100, (stamina / Math.max(1, maxStamina)) * 100));
  const actionsDisabled = busy || animLock || status !== 'active';

  return (
    <div className="relative overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#061225] shadow-2xl">
      {/* Top Symmetrical Arcade HUD */}
      <div className="relative z-10 border-b border-white/10 bg-[#0A1930]/90 px-4 py-3 sm:px-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-cyan-300">
              {arenaLabel}
            </span>
            <span className="text-slate-500">·</span>
            <span className="font-semibold text-white">{roundOrLevelBadge}</span>
            {bossPhase === 2 && (
              <>
                <span className="text-slate-500">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-amber-300">
                  <Flame className="h-3 w-3" /> Phase 2 Enrage
                </span>
              </>
            )}
            {bossGuarding && status === 'active' && (
              <>
                <span className="text-slate-500">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-cyan-200">
                  <Shield className="h-3 w-3" /> Guard Stance (Leg Breaks)
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-300">
            <span>TURN {turnCount}</span>
            {comboCount > 0 && (
              <>
                <span className="text-slate-500">·</span>
                <span className="inline-flex items-center gap-1 font-bold text-cyan-300">
                  <Flame className="h-3 w-3" /> {comboCount}x COMBO
                </span>
              </>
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
              <span className="font-mono font-bold tabular-nums text-emerald-300">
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
              <span className="font-mono tabular-nums">{stamina} / {maxStamina}</span>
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
          <div className="hidden h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/35 bg-[#061225] font-mono text-xs font-black tracking-wider text-cyan-300 md:flex">
            VS
          </div>

          {/* Opponent Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-mono font-bold tabular-nums text-rose-300">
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

      {/* Unified 2D Side-View Canvas Fighting Stage */}
      <div className="relative overflow-hidden bg-[#040D1C]">
        {/* Boss Telegraph Warning Strip */}
        <AnimatePresence>
          {telegraphActive && status === 'active' && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="pointer-events-none absolute inset-x-4 top-3 z-20 mx-auto flex max-w-xl items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-[#061225]/85 px-4 py-2 text-center text-xs font-semibold text-amber-200 backdrop-blur-sm"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <span>{telegraphText || 'Heavy incoming strike telegraphed — DEFENCE / STEP BACK to counter!'}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <UnifiedFightCanvas
          mode={mode}
          arenaTheme={arenaTheme}
          tierNumber={tierNumber}
          dungeonLevel={dungeonLevel}
          playerName={player.name}
          opponentName={opponent.name}
          playerClass={player.subtitle}
          playerHp={player.hp}
          playerMaxHp={player.maxHp}
          opponentHp={opponent.hp}
          opponentMaxHp={opponent.maxHp}
          playerPose={playerPose}
          opponentPose={opponentPose}
          telegraphActive={telegraphActive}
          bossGuarding={bossGuarding}
          bossPhase={bossPhase}
          adaptedStrike={adaptedStrike}
          status={status}
          lastOutcome={lastOutcome}
        />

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
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-1.5 text-xs font-bold text-amber-200">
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
