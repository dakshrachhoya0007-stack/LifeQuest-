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
    <div className="relative overflow-hidden rounded-2xl border border-[#00E5FF]/25 bg-[#050609] shadow-2xl">
      {/* Top Symmetrical Arcade HUD */}
      <div className="relative z-10 border-b border-[#1C2935] bg-[#0B1018]/95 px-4 py-3 sm:px-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#00E5FF]">
              {arenaLabel}
            </span>
            <span className="text-[#687586]">·</span>
            <span className="font-semibold text-[#F5F7FA]">{roundOrLevelBadge}</span>
            {bossPhase === 2 && (
              <>
                <span className="text-[#687586]">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-[#FFB547]">
                  <Flame className="h-3 w-3" /> Phase 2 Enrage
                </span>
              </>
            )}
            {bossGuarding && status === 'active' && (
              <>
                <span className="text-[#687586]">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-[#00E5FF]">
                  <Shield className="h-3 w-3" /> Guard Stance (Leg Breaks)
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-[#A3AFBF]">
            <span>TURN {turnCount}</span>
            {comboCount > 0 && (
              <>
                <span className="text-[#687586]">·</span>
                <span className="inline-flex items-center gap-1 font-bold text-[#00E5FF]">
                  <Flame className="h-3 w-3" /> {comboCount}x COMBO
                </span>
              </>
            )}
            {onReset && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1 text-[#A3AFBF] transition hover:text-[#F5F7FA] cursor-pointer"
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
                <span className="font-bold text-[#F5F7FA]">{player.name}</span>
                <span className="text-[11px] text-[#00E5FF]">{player.badgeText}</span>
              </div>
              <span className="font-mono font-bold tabular-nums text-[#A3FF12]">
                {player.hp} / {player.maxHp} HP
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[#050609] ring-1 ring-[#1C2935]">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-[#A3FF12] to-[#00E5FF]"
                initial={false}
                animate={{ width: `${playerHpPct}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#A3AFBF]">
              <span className="inline-flex items-center gap-1 text-[#00E5FF]">
                <Zap className="h-3 w-3" /> Stamina
              </span>
              <span className="font-mono tabular-nums">{stamina} / {maxStamina}</span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#050609]">
              <motion.div
                className="h-full rounded-full bg-[#00E5FF]"
                initial={false}
                animate={{ width: `${staminaPct}%` }}
                transition={{ duration: 0.25 }}
              />
            </div>
          </div>

          {/* VS Emblem */}
          <div className="hidden h-10 w-10 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#050609] font-mono text-xs font-black tracking-wider text-[#00E5FF] md:flex">
            VS
          </div>

          {/* Opponent Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-mono font-bold tabular-nums text-[#FF5263]">
                {opponent.hp} / {opponent.maxHp} HP
              </span>
              <div className="flex items-center gap-2 truncate">
                <span className="text-[11px] text-[#FFB547]">{opponent.badgeText}</span>
                <span className="font-bold text-[#F5F7FA]">{opponent.name}</span>
              </div>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[#050609] ring-1 ring-[#1C2935]">
              <motion.div
                className="ml-auto h-full rounded-full bg-gradient-to-l from-[#FF5263] via-[#FF3CAC] to-[#FFB547]"
                initial={false}
                animate={{ width: `${oppHpPct}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
            <p className="mt-1.5 truncate text-right text-[11px] text-[#687586]">
              {opponent.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Unified 2D Side-View Canvas Fighting Stage */}
      <div className="relative overflow-hidden bg-[#050609]">
        {/* Boss Telegraph Warning Strip */}
        <AnimatePresence>
          {telegraphActive && status === 'active' && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="pointer-events-none absolute inset-x-4 top-3 z-20 mx-auto flex max-w-xl items-center justify-center gap-2 rounded-xl border border-[#FFB547]/50 bg-[#050609]/85 px-4 py-2 text-center text-xs font-semibold text-[#FFB547] backdrop-blur-sm"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FFB547]" />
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
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#050609]/85 p-4 backdrop-blur-sm"
            >
              <div className="max-w-md text-center">
                <div
                  className={`mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl border ${
                    status === 'victory'
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-[#FF5263]/45 bg-[#FF5263]/15 text-[#FF5263]'
                  }`}
                >
                  {status === 'victory' ? <Trophy className="h-7 w-7" /> : <RotateCcw className="h-7 w-7" />}
                </div>
                <h3 className="font-['Space_Grotesk'] text-2xl font-black tracking-tight text-[#F5F7FA]">
                  {status === 'victory' ? 'VICTORY!' : 'DEFEATED'}
                </h3>
                <p className="mt-1.5 text-sm text-[#A3AFBF]">{combatLog}</p>
                {rewardBanner && status === 'victory' && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 px-3.5 py-1.5 text-xs font-bold text-[#FFB547]">
                    <Sparkles className="h-3.5 w-3.5" /> {rewardBanner}
                  </div>
                )}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {status === 'victory' && onVictoryAction && (
                    <button
                      type="button"
                      onClick={onVictoryAction}
                      className="rounded-xl bg-[#00E5FF] px-6 py-2.5 text-sm font-bold text-[#050609] shadow-lg shadow-[#00E5FF]/20 transition hover:brightness-110 cursor-pointer"
                    >
                      {victoryActionLabel}
                    </button>
                  )}
                  {status === 'defeat' && onDefeatAction && (
                    <button
                      type="button"
                      onClick={onDefeatAction}
                      className="rounded-xl bg-[#00E5FF] px-6 py-2.5 text-sm font-bold text-[#050609] shadow-lg shadow-[#00E5FF]/20 transition hover:brightness-110 cursor-pointer"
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
      <div className="border-t border-[#1C2935] bg-[#0B1018] px-4 py-4 sm:px-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('punch')}
            className="group flex items-center justify-between rounded-xl border border-[#00E5FF]/30 bg-[#111A24] px-4 py-3 text-left transition hover:border-[#00E5FF] hover:bg-[#15202B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#00E5FF]/15 text-[#00E5FF] transition group-hover:bg-[#00E5FF]/25">
                <Hand className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-wide text-[#F5F7FA]">PUNCH</div>
                <div className="text-[11px] text-[#A3AFBF]">Fast strike · +16 Stamina</div>
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#00E5FF]">HANDS</span>
          </button>

          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('leg_attack')}
            className="group flex items-center justify-between rounded-xl border border-[#FFB547]/35 bg-[#111A24] px-4 py-3 text-left transition hover:border-[#FFB547] hover:bg-[#15202B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FFB547]/15 text-[#FFB547] transition group-hover:bg-[#FFB547]/25">
                <Footprints className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-wide text-[#F5F7FA]">LEG ATTACK</div>
                <div className="text-[11px] text-[#A3AFBF]">
                  Heavy kick · {stamina >= 18 ? '18 Stamina' : 'Low Stamina'}
                </div>
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#FFB547]">HEAVY</span>
          </button>

          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('defence_step_back')}
            className="group flex items-center justify-between rounded-xl border border-[#A3FF12]/35 bg-[#111A24] px-4 py-3 text-left transition hover:border-[#A3FF12] hover:bg-[#15202B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#A3FF12]/15 text-[#A3FF12] transition group-hover:bg-[#A3FF12]/25">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-wide text-[#F5F7FA]">
                  DEFENCE / STEP BACK
                </div>
                <div className="text-[11px] text-[#A3AFBF]">Evade &amp; counter · +24 Stamina</div>
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#A3FF12]">GUARD</span>
          </button>
        </div>

        {/* Live Combat Readout */}
        <div className="mt-3 flex flex-col gap-1 border-t border-[#1C2935] pt-2.5 text-xs text-[#A3AFBF]">
          <div className="font-medium text-[#F5F7FA]">{combatLog}</div>
          {recentLogs.length > 1 && (
            <div className="truncate text-[11px] text-[#687586]">
              Prev: {recentLogs[1]}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
