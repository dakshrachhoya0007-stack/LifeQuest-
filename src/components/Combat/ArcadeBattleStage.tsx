import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  Coins,
  Dumbbell,
  Flame,
  Footprints,
  Hand,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import type { DungeonCombatAction } from '../../types/game';

export interface ArcadeFighterVisual {
  name: string;
  subtitle: string;
  badgeText: string;
  levelLabel?: string;
  imageUrl: string;
  hp: number;
  maxHp: number;
  stamina?: number;
  maxStamina?: number;
}

export interface ArcadeProgressionRewards {
  xp?: number;
  gold?: number;
  levelCleared?: number;
  nextLevelUnlocked?: number;
  firstTimeLevelClear?: boolean;
  maxCombo?: number;
  totalTurns?: number;
  bonusNote?: string;
}

export interface ArcadeFloatPopup {
  id: number;
  target: 'player' | 'opponent';
  text: string;
  tone: 'damage' | 'crit' | 'guard' | 'heal';
}

type PlayerPose = 'idle' | 'punch' | 'kick' | 'defence' | 'hit';
type OpponentPose = 'idle' | 'hit' | 'attack';
type ImpactFxType = 'none' | 'punch' | 'kick' | 'counter' | 'boss_slash' | 'guard_block';

interface ArcadeBattleStageProps {
  arenaLabel: string;
  roundOrLevelBadge: string;
  player: ArcadeFighterVisual;
  opponent: ArcadeFighterVisual;
  turnCount: number;
  comboCount?: number;
  telegraphActive?: boolean;
  telegraphText?: string | null;
  status: 'ready' | 'active' | 'victory' | 'defeat';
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
  readyActionLabel?: string;
  onReadyAction?: () => void;
  victoryActionLabel?: string;
  onVictoryAction?: () => void;
  defeatActionLabel?: string;
  onDefeatAction?: () => void;
  secondaryDefeatLabel?: string;
  onSecondaryDefeatAction?: () => void;
  onReset?: () => void;
  rewardBanner?: string | null;
  progressionRewards?: ArcadeProgressionRewards | null;
}

/**
 * Stylized 2D Fighter Figure combining dynamic martial-arts / boss stance poses
 * with the fighter's portrait crest so the arena reads immediately as a 2D arcade game.
 */
const FighterSprite2D: React.FC<{
  side: 'player' | 'opponent';
  imageUrl: string;
  name: string;
  pose: PlayerPose | OpponentPose;
  telegraph?: boolean;
  ko?: boolean;
}> = ({ side, imageUrl, name, pose, telegraph = false, ko = false }) => {
  const isPlayer = side === 'player';
  const accent = isPlayer ? '#00D9FF' : '#F43F5E';
  const secondary = isPlayer ? '#1677FF' : '#F59E0B';
  const gradId = isPlayer ? 'player-body-grad' : 'boss-body-grad';

  // Limb & torso vectors shift noticeably per pose for crisp 2D silhouette action
  const isPunch = isPlayer && pose === 'punch';
  const isKick = isPlayer && pose === 'kick';
  const isDefence = isPlayer && pose === 'defence';
  const isBossAttack = !isPlayer && pose === 'attack';
  const isHit = pose === 'hit';

  return (
    <div className={`relative flex flex-col items-center select-none ${ko ? 'opacity-40 grayscale-[50%]' : ''}`}>
      {/* Circular Portrait Emblem Head */}
      <div
        className={`relative z-10 h-20 w-20 overflow-hidden rounded-full border-2 bg-[#07152B] transition-all duration-150 sm:h-24 sm:w-24 ${
          isHit
            ? 'border-white shadow-[0_0_24px_rgba(255,255,255,0.85)]'
            : telegraph && !isPlayer
            ? 'border-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.75)]'
            : isPlayer
            ? 'border-cyan-300 shadow-[0_0_22px_rgba(0,217,255,0.45)]'
            : 'border-rose-400 shadow-[0_0_22px_rgba(244,63,94,0.45)]'
        }`}
      >
        <img src={imageUrl} alt={name} className="h-full w-full object-cover object-top" />
        {isHit && <div className="absolute inset-0 bg-white/45 mix-blend-screen" />}
      </div>

      {/* Stylized 2D Martial Arts / Boss Stance Silhouette */}
      <svg
        viewBox="0 0 180 150"
        className={`-mt-4 h-32 w-40 overflow-visible sm:h-36 sm:w-44 ${
          !isPlayer ? '-scale-x-100' : ''
        }`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.95" />
            <stop offset="100%" stopColor={secondary} stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Ground energy aura ring */}
        <ellipse
          cx="86"
          cy="138"
          rx={isKick || isPunch || isBossAttack ? 58 : 46}
          ry="9"
          fill={accent}
          fillOpacity={telegraph && !isPlayer ? 0.32 : 0.16}
        />

        {/* Boss horned shoulder spikes for distinct monster silhouette */}
        {!isPlayer && (
          <path
            d="M54 36 L34 10 L68 28 M112 36 L136 8 L100 28"
            fill="none"
            stroke={telegraph ? '#FBBF24' : '#FB7185'}
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Back Leg */}
        <path
          d={
            isKick
              ? 'M80 76 L58 110 L46 135'
              : isDefence
              ? 'M78 78 L54 108 L44 134'
              : 'M78 78 L60 108 L52 135'
          }
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Front / Striking Leg */}
        <path
          d={
            isKick
              ? 'M94 74 L132 58 L174 44' // High sweeping kick!
              : isDefence
              ? 'M90 78 L104 108 L102 135'
              : isPunch || isBossAttack
              ? 'M92 78 L118 106 L124 135'
              : 'M92 78 L110 108 L114 135'
          }
          fill="none"
          stroke={isKick ? '#38D9F5' : `url(#${gradId})`}
          strokeWidth={isKick ? '14' : '13'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Torso / Gi / Armor */}
        <path
          d={
            isPunch || isBossAttack
              ? 'M70 28 L106 30 L100 82 L72 80 Z'
              : isDefence
              ? 'M64 30 L96 30 L92 82 L66 80 Z'
              : 'M68 28 L102 28 L97 82 L73 80 Z'
          }
          fill={`url(#${gradId})`}
          stroke="#061225"
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* Energy belt / core sash */}
        <path
          d="M72 68 L98 68"
          stroke={isPlayer ? '#FBBF24' : '#38D9F5'}
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Back Arm */}
        <path
          d={
            isPunch
              ? 'M70 36 L48 54 L60 66'
              : isDefence
              ? 'M68 38 L88 26 L104 38'
              : 'M70 38 L52 56 L66 64'
          }
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Lead / Striking Arm */}
        <path
          d={
            isPunch
              ? 'M100 36 L142 34 L172 34' // Extended punch jab!
              : isBossAttack
              ? 'M102 36 L144 26 L170 46' // Heavy downward claw strike!
              : isDefence
              ? 'M94 40 L114 32 L112 58' // Raised guard stance!
              : isKick
              ? 'M98 38 L122 46 L112 60'
              : 'M100 38 L122 50 L132 40' // Boxing guard stance
          }
          fill="none"
          stroke={isPunch ? '#7CF0FF' : `url(#${gradId})`}
          strokeWidth={isPunch || isBossAttack ? '12' : '10'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Glowing Strike Fist / Impact Accent */}
        {(isPunch || isBossAttack) && (
          <circle
            cx="172"
            cy={isPunch ? 34 : 46}
            r="10"
            fill={isPlayer ? '#7CF0FF' : '#FB7185'}
            fillOpacity="0.9"
          />
        )}
        {isKick && (
          <circle cx="174" cy="44" r="10" fill="#FBBF24" fillOpacity="0.9" />
        )}
      </svg>
    </div>
  );
};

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
  readyActionLabel = 'FIGHT!',
  onReadyAction,
  victoryActionLabel = 'Next Level',
  onVictoryAction,
  defeatActionLabel = 'Retry Bout',
  onDefeatAction,
  secondaryDefeatLabel,
  onSecondaryDefeatAction,
  onReset,
  rewardBanner,
  progressionRewards,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [playerPose, setPlayerPose] = useState<PlayerPose>('idle');
  const [opponentPose, setOpponentPose] = useState<OpponentPose>('idle');
  const [impactFx, setImpactFx] = useState<ImpactFxType>('none');
  const [stageShake, setStageShake] = useState<boolean>(false);
  const [popups, setPopups] = useState<ArcadeFloatPopup[]>([]);

  const playerHpPct = Math.max(0, Math.min(100, (player.hp / Math.max(1, player.maxHp)) * 100));
  const oppHpPct = Math.max(0, Math.min(100, (opponent.hp / Math.max(1, opponent.maxHp)) * 100));

  // Delayed damage-drain trail bars for classic 2D arcade HP feedback
  const [playerTrailPct, setPlayerTrailPct] = useState<number>(playerHpPct);
  const [oppTrailPct, setOppTrailPct] = useState<number>(oppHpPct);
  const lastSeqRef = useRef<number>(-1);

  useEffect(() => {
    if (playerHpPct > playerTrailPct) {
      setPlayerTrailPct(playerHpPct);
      return;
    }
    const t = setTimeout(() => setPlayerTrailPct(playerHpPct), 320);
    return () => clearTimeout(t);
  }, [playerHpPct, playerTrailPct]);

  useEffect(() => {
    if (oppHpPct > oppTrailPct) {
      setOppTrailPct(oppHpPct);
      return;
    }
    const t = setTimeout(() => setOppTrailPct(oppHpPct), 320);
    return () => clearTimeout(t);
  }, [oppHpPct, oppTrailPct]);

  // Trigger combat animations when a new turn outcome arrives
  useEffect(() => {
    if (!lastOutcome || lastOutcome.seq === lastSeqRef.current) return;
    lastSeqRef.current = lastOutcome.seq;

    const seq = lastOutcome.seq;
    const nextPopups: ArcadeFloatPopup[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];

    if (lastOutcome.isDefended) {
      setPlayerPose('defence');
      setImpactFx(lastOutcome.isCountered ? 'counter' : 'guard_block');
      if (lastOutcome.isCountered && lastOutcome.playerDamage > 0) {
        setOpponentPose('hit');
        setStageShake(true);
        nextPopups.push({
          id: seq * 10 + 1,
          target: 'opponent',
          text: `COUNTER -${lastOutcome.playerDamage}`,
          tone: 'crit',
        });
      } else if (lastOutcome.bossDamage > 0) {
        timers.push(setTimeout(() => setOpponentPose('attack'), 120));
      }
      nextPopups.push({
        id: seq * 10 + 2,
        target: 'player',
        text: lastOutcome.bossDamage > 0 ? `GUARDED -${lastOutcome.bossDamage}` : 'EVADED!',
        tone: 'guard',
      });
    } else {
      const isKick = lastAction === 'leg_attack';
      setPlayerPose(isKick ? 'kick' : 'punch');
      setImpactFx(isKick ? 'kick' : 'punch');
      if (isKick || lastOutcome.isCrit) {
        setStageShake(true);
      }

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
        timers.push(
          setTimeout(() => {
            setOpponentPose('attack');
            setImpactFx('boss_slash');
            setPlayerPose('hit');
          }, 230)
        );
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

    timers.push(setTimeout(() => setStageShake(false), 260));
    timers.push(
      setTimeout(() => {
        setPlayerPose('idle');
        setOpponentPose('idle');
        setImpactFx('none');
      }, 620)
    );
    timers.push(
      setTimeout(() => {
        setPopups(prev => prev.filter(p => !nextPopups.some(np => np.id === p.id)));
      }, 1100)
    );

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [lastOutcome, lastAction]);

  // Arcade keyboard hotkeys: [1]/[J] PUNCH, [2]/[K] KICK, [3]/[L] DEFENCE / STEP BACK
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (busy || status !== 'active') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === '1' || key === 'j') {
        e.preventDefault();
        onAction('punch');
      } else if (key === '2' || key === 'k') {
        e.preventDefault();
        onAction('leg_attack');
      } else if (key === '3' || key === 'l') {
        e.preventDefault();
        onAction('defence_step_back');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, status, onAction]);

  const stamina = Math.max(0, Math.min(100, player.stamina ?? 100));
  const maxStamina = player.maxStamina ?? 100;
  const staminaPct = Math.max(0, Math.min(100, (stamina / Math.max(1, maxStamina)) * 100));
  const actionsDisabled = busy || status !== 'active';

  const hasStructuredRewards =
    progressionRewards &&
    (progressionRewards.xp ||
      progressionRewards.gold ||
      progressionRewards.levelCleared ||
      progressionRewards.nextLevelUnlocked ||
      progressionRewards.bonusNote);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-cyan-400/30 bg-[#050F21] shadow-[0_24px_60px_rgba(2,8,23,0.85)]">
      {/* TOP SYMMETRICAL 2D ARCADE FIGHTER HUD */}
      <div className="relative z-20 border-b border-cyan-400/20 bg-gradient-to-b from-[#0C1F3E] to-[#08152B] px-4 py-3 sm:px-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-widest text-cyan-300 ring-1 ring-cyan-400/30">
              {arenaLabel}
            </span>
            <span className="font-semibold text-white">{roundOrLevelBadge}</span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-slate-300">
            <span className="rounded bg-white/5 px-2 py-0.5 font-bold text-slate-200">
              ROUND {Math.max(1, turnCount)}
            </span>
            {comboCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-400/15 px-2 py-0.5 font-black text-amber-300 ring-1 ring-amber-400/35">
                <Flame className="h-3 w-3" /> {comboCount}x COMBO
              </span>
            )}
            {onReset && status !== 'ready' && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1 text-slate-400 transition hover:text-cyan-300"
                title="Reset Bout"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
          {/* PLAYER HEALTH & STAMINA HUD */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 truncate">
                <span className="font-black tracking-wide text-white">{player.name}</span>
                <span className="rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  {player.levelLabel || player.badgeText}
                </span>
              </div>
              <span className="font-mono text-xs font-black text-emerald-300">
                {player.hp} / {player.maxHp} HP
              </span>
            </div>

            {/* Slanted Arcade HP Bar with Delayed Damage Ghost Trail */}
            <div className="relative h-4 w-full -skew-x-12 overflow-hidden rounded-sm border border-cyan-400/35 bg-[#040B17] shadow-inner">
              <motion.div
                className="absolute inset-y-0 left-0 bg-amber-300/75"
                initial={false}
                animate={{ width: `${playerTrailPct}%` }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.4 }}
              />
              <motion.div
                className="relative h-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-blue-500"
                initial={false}
                animate={{ width: `${playerHpPct}%` }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
              />
            </div>

            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                <Zap className="h-3 w-3" /> Stamina · {player.subtitle}
              </span>
              <span className="font-mono text-[11px] font-bold text-cyan-200">
                {stamina} / {maxStamina}
              </span>
            </div>
            <div className="mt-0.5 h-1.5 w-full -skew-x-12 overflow-hidden rounded-sm bg-[#040B17] ring-1 ring-white/10">
              <motion.div
                className="h-full bg-gradient-to-r from-[#1677FF] to-[#00D9FF]"
                initial={false}
                animate={{ width: `${staminaPct}%` }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              />
            </div>
          </div>

          {/* CENTER ARCADE VS / TURN EMBLEM */}
          <div className="hidden flex-col items-center justify-center px-1 md:flex">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 font-mono text-xs font-black tracking-widest transition ${
                telegraphActive
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.45)]'
                  : 'border-cyan-400/45 bg-[#061225] text-cyan-300 shadow-[0_0_16px_rgba(0,217,255,0.2)]'
              }`}
            >
              VS
            </div>
          </div>

          {/* BOSS / OPPONENT HEALTH HUD */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2 text-xs">
              <span className="font-mono text-xs font-black text-rose-300">
                {opponent.hp} / {opponent.maxHp} HP
              </span>
              <div className="flex items-center gap-2 truncate">
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  {opponent.levelLabel || opponent.badgeText}
                </span>
                <span className="font-black tracking-wide text-white">{opponent.name}</span>
              </div>
            </div>

            {/* Right-aligned Slanted Arcade HP Bar with Delayed Damage Ghost Trail */}
            <div className="relative h-4 w-full skew-x-12 overflow-hidden rounded-sm border border-rose-400/35 bg-[#040B17] shadow-inner">
              <motion.div
                className="absolute inset-y-0 right-0 bg-amber-300/75"
                initial={false}
                animate={{ width: `${oppTrailPct}%` }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.4 }}
              />
              <motion.div
                className="relative ml-auto h-full bg-gradient-to-l from-rose-500 via-orange-500 to-amber-400"
                initial={false}
                animate={{ width: `${oppHpPct}%` }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
              />
            </div>

            <div className="mt-1.5 flex items-center justify-end gap-2 text-right text-[11px] text-slate-400">
              <span className="truncate">{opponent.subtitle}</span>
              <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300/90">
                {opponent.badgeText}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2D ARCADE BATTLE ARENA CANVAS */}
      <motion.div
        animate={
          stageShake && !prefersReducedMotion
            ? { x: [0, -7, 7, -4, 4, 0], y: [0, 2, -2, 0] }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.24 }}
        className="relative min-h-[330px] overflow-hidden bg-gradient-to-b from-[#071630] via-[#0B2247] to-[#040C1A] px-4 py-6 sm:min-h-[365px] sm:px-10"
      >
        {/* Atmospheric Arcade Horizon & Arena Perspective Floor */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_24%_32%,rgba(22,119,255,0.24),transparent_46%),radial-gradient(circle_at_76%_32%,rgba(244,63,94,0.18),transparent_46%),radial-gradient(circle_at_50%_62%,rgba(0,217,255,0.12),transparent_55%)]" />
        <div className="pointer-events-none absolute inset-x-0 top-10 flex justify-around opacity-20">
          <div className="h-40 w-px bg-gradient-to-b from-transparent via-cyan-300 to-transparent" />
          <div className="h-44 w-px bg-gradient-to-b from-transparent via-blue-400 to-transparent" />
          <div className="h-40 w-px bg-gradient-to-b from-transparent via-rose-400 to-transparent" />
        </div>
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 border-t border-cyan-400/25 bg-gradient-to-b from-cyan-500/12 to-[#030914]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(56,217,245,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,217,245,0.09) 1px, transparent 1px)',
            backgroundSize: '44px 22px',
          }}
        />

        {/* Boss Telegraph Alert Strip */}
        <AnimatePresence>
          {telegraphActive && status === 'active' && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="relative z-20 mx-auto mb-3 flex max-w-xl items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/15 px-4 py-2 text-center text-xs font-bold text-amber-200 shadow-[0_0_24px_rgba(251,191,36,0.2)] backdrop-blur-sm"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {telegraphText || 'Heavy strike telegraphed — press DEFENCE / STEP BACK to evade & counter!'}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* CENTER STAGE FIGHTERS + ACTIVE ATTACK / DEFENCE VFX */}
        <div className="relative z-10 mx-auto flex max-w-4xl items-end justify-between gap-2 pt-4 sm:px-4 sm:pt-6">
          {/* LEFT: PLAYER 2D FIGHTER */}
          <div className="relative flex w-1/2 max-w-[240px] flex-col items-center">
            {/* Player Popups */}
            <div className="pointer-events-none absolute -top-7 left-1/2 z-30 -translate-x-1/2 space-y-1">
              <AnimatePresence>
                {popups
                  .filter(p => p.target === 'player')
                  .map(p => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 14, scale: 0.85 }}
                      animate={{ opacity: 1, y: -16, scale: 1.08 }}
                      exit={{ opacity: 0, y: -32 }}
                      className={`whitespace-nowrap font-mono text-sm font-black drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] ${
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

            {/* Step-Back Afterimage Ghost when Defending */}
            <AnimatePresence>
              {playerPose === 'defence' && !prefersReducedMotion && (
                <motion.div
                  initial={{ opacity: 0.65, x: 16 }}
                  animate={{ opacity: 0, x: -24 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="pointer-events-none absolute left-2 top-4 h-36 w-28 rounded-full bg-cyan-400/20 blur-md"
                />
              )}
            </AnimatePresence>

            <motion.div
              animate={
                prefersReducedMotion
                  ? {}
                  : status === 'defeat'
                  ? { opacity: 0.45, y: 18, rotate: -10, scale: 0.92 }
                  : playerPose === 'punch'
                  ? { x: [0, 86, 0], rotate: [0, 7, 0], scale: [1, 1.08, 1] }
                  : playerPose === 'kick'
                  ? { x: [0, 96, 0], y: [0, -24, 0], rotate: [0, -8, 0], scale: [1, 1.1, 1] }
                  : playerPose === 'defence'
                  ? { x: [0, -36, -12, 0], scale: [1, 0.96, 1] }
                  : playerPose === 'hit'
                  ? { x: [0, -16, 10, -8, 0] }
                  : { y: [0, -5, 0] }
              }
              transition={
                playerPose === 'idle' && status !== 'defeat'
                  ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.44, ease: 'easeOut' }
              }
              className="relative"
            >
              {/* Cyan Guard Barrier Dome on DEFENCE / STEP BACK */}
              <AnimatePresence>
                {playerPose === 'defence' && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1.05 }}
                    exit={{ opacity: 0, scale: 1.15 }}
                    className="pointer-events-none absolute -right-5 top-2 bottom-2 z-20 w-16 rounded-r-full border-r-4 border-cyan-300 bg-gradient-to-l from-cyan-400/35 to-transparent shadow-[0_0_28px_rgba(0,217,255,0.65)]"
                  />
                )}
              </AnimatePresence>

              <FighterSprite2D
                side="player"
                imageUrl={player.imageUrl}
                name={player.name}
                pose={playerPose}
                ko={status === 'defeat'}
              />
            </motion.div>
            <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-cyan-200/90">
              {player.name} · {player.levelLabel || player.badgeText}
            </div>
          </div>

          {/* CENTER COLLISION & ATTACK ANIMATION VFX */}
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <AnimatePresence>
              {impactFx === 'punch' && (
                <motion.div
                  key="fx-punch"
                  initial={{ opacity: 0, scale: 0.5, x: 24 }}
                  animate={{ opacity: [0, 1, 0], scale: [0.6, 1.35, 1.6], x: 56 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.36 }}
                  className="relative"
                >
                  <svg viewBox="0 0 120 120" className="h-28 w-28">
                    <circle cx="60" cy="60" r="34" fill="none" stroke="#00D9FF" strokeWidth="6" />
                    <path
                      d="M12 60 L44 60 M60 18 L60 40 M60 80 L60 102 M26 32 L46 48 M26 88 L46 72 M78 44 L104 28 M78 76 L104 92"
                      stroke="#7CF0FF"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </motion.div>
              )}

              {impactFx === 'kick' && (
                <motion.div
                  key="fx-kick"
                  initial={{ opacity: 0, scale: 0.6, rotate: -25, x: 20 }}
                  animate={{ opacity: [0, 1, 0], scale: [0.7, 1.45, 1.65], rotate: 18, x: 64 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.42 }}
                  className="relative"
                >
                  <svg viewBox="0 0 140 140" className="h-36 w-36">
                    <path
                      d="M22 106 Q72 22 122 36"
                      fill="none"
                      stroke="#00D9FF"
                      strokeWidth="10"
                      strokeLinecap="round"
                    />
                    <path
                      d="M34 116 Q82 36 128 52"
                      fill="none"
                      stroke="#FBBF24"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                  </svg>
                </motion.div>
              )}

              {impactFx === 'counter' && (
                <motion.div
                  key="fx-counter"
                  initial={{ opacity: 0, scale: 0.6, x: 10 }}
                  animate={{ opacity: [0, 1, 0], scale: [0.75, 1.4, 1.55], x: 58 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.44 }}
                >
                  <svg viewBox="0 0 140 140" className="h-32 w-32">
                    <path
                      d="M20 24 L118 114 M118 24 L20 114"
                      stroke="#FBBF24"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    <circle cx="70" cy="70" r="38" fill="none" stroke="#00D9FF" strokeWidth="4" />
                  </svg>
                </motion.div>
              )}

              {impactFx === 'boss_slash' && (
                <motion.div
                  key="fx-boss"
                  initial={{ opacity: 0, scale: 0.7, x: -20 }}
                  animate={{ opacity: [0, 1, 0], scale: [0.8, 1.3, 1.45], x: -64 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.36 }}
                >
                  <svg viewBox="0 0 140 140" className="h-32 w-32">
                    <path
                      d="M112 22 L28 106 M124 44 L44 120"
                      stroke="#FB7185"
                      strokeWidth="8"
                      strokeLinecap="round"
                    />
                  </svg>
                </motion.div>
              )}

              {impactFx === 'guard_block' && (
                <motion.div
                  key="fx-guard"
                  initial={{ opacity: 0, scale: 0.7, x: -34 }}
                  animate={{ opacity: [0, 1, 0], scale: [0.85, 1.25, 1.4], x: -46 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4 }}
                >
                  <svg viewBox="0 0 120 120" className="h-24 w-24">
                    <polygon
                      points="60,12 104,36 104,84 60,108 16,84 16,36"
                      fill="rgba(0,217,255,0.18)"
                      stroke="#38D9F5"
                      strokeWidth="5"
                    />
                  </svg>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* RIGHT: BOSS / RIVAL 2D FIGHTER */}
          <div className="relative flex w-1/2 max-w-[240px] flex-col items-center">
            {/* Opponent Popups */}
            <div className="pointer-events-none absolute -top-7 left-1/2 z-30 -translate-x-1/2 space-y-1">
              <AnimatePresence>
                {popups
                  .filter(p => p.target === 'opponent')
                  .map(p => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 14, scale: 0.85 }}
                      animate={{ opacity: 1, y: -18, scale: p.tone === 'crit' ? 1.25 : 1.08 }}
                      exit={{ opacity: 0, y: -34 }}
                      className={`whitespace-nowrap font-mono text-base font-black drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] ${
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
                prefersReducedMotion
                  ? {}
                  : status === 'victory'
                  ? { opacity: 0.35, y: 20, rotate: 10, scale: 0.9 }
                  : opponentPose === 'hit'
                  ? { x: [0, 22, -10, 8, 0], scale: [1, 0.95, 1] }
                  : opponentPose === 'attack'
                  ? { x: [0, -76, 0], scale: [1, 1.09, 1] }
                  : telegraphActive
                  ? { y: [0, -6, 0], scale: [1, 1.03, 1] }
                  : { y: [0, -5, 0] }
              }
              transition={
                opponentPose === 'idle' && status !== 'victory'
                  ? { duration: telegraphActive ? 1.2 : 2.7, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.44, ease: 'easeOut' }
              }
              className="relative"
            >
              <FighterSprite2D
                side="opponent"
                imageUrl={opponent.imageUrl}
                name={opponent.name}
                pose={opponentPose}
                telegraph={telegraphActive && status === 'active'}
                ko={status === 'victory'}
              />
            </motion.div>
            <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-rose-200/90">
              {opponent.name} · {opponent.levelLabel || opponent.badgeText}
            </div>
          </div>
        </div>

        {/* PRE-FIGHT READY OVERLAY */}
        <AnimatePresence>
          {status === 'ready' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#040D1E]/75 p-4 backdrop-blur-[2px]"
            >
              <div className="max-w-md text-center">
                <span className="inline-block rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-0.5 font-mono text-[11px] font-black uppercase tracking-widest text-cyan-300">
                  {roundOrLevelBadge}
                </span>
                <h3 className="mt-2 font-['Cinzel'] text-2xl font-black tracking-wide text-white sm:text-3xl">
                  {player.name} VS {opponent.name}
                </h3>
                <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                  Win using PUNCH, KICK, or DEFENCE / STEP BACK to clear this stage.
                </p>
                {hasStructuredRewards && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-3 font-mono text-xs font-bold text-amber-200">
                    {progressionRewards?.xp ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-cyan-200">
                        <Sparkles className="h-3.5 w-3.5" /> +{progressionRewards.xp} XP
                      </span>
                    ) : null}
                    {progressionRewards?.gold ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-amber-200">
                        <Coins className="h-3.5 w-3.5" /> +{progressionRewards.gold} Gold
                      </span>
                    ) : null}
                  </div>
                )}
                {onReadyAction && (
                  <div className="mt-5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onReadyAction}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-8 py-3 font-mono text-sm font-black uppercase tracking-wider text-white shadow-[0_0_28px_rgba(0,217,255,0.45)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                    >
                      <Swords className="h-4 w-4" />
                      {readyActionLabel}
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* VICTORY / DEFEAT ARCADE END SCREEN */}
        <AnimatePresence>
          {(status === 'victory' || status === 'defeat') && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#040D1E]/88 p-4 backdrop-blur-sm"
            >
              <div className="w-full max-w-lg text-center">
                <div
                  className={`mx-auto mb-2.5 inline-flex h-14 w-14 items-center justify-center rounded-2xl border-2 ${
                    status === 'victory'
                      ? 'border-cyan-300 bg-cyan-500/20 text-cyan-300 shadow-[0_0_28px_rgba(0,217,255,0.35)]'
                      : 'border-rose-400/70 bg-rose-500/20 text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.3)]'
                  }`}
                >
                  {status === 'victory' ? <Trophy className="h-7 w-7" /> : <RotateCcw className="h-7 w-7" />}
                </div>

                <div className="font-mono text-[11px] font-black uppercase tracking-[0.28em] text-cyan-300">
                  {status === 'victory' ? 'K.O. · STAGE CLEARED' : 'K.O. · BATTLE LOST'}
                </div>
                <h3 className="mt-1 font-['Cinzel'] text-3xl font-black tracking-tight text-white">
                  {status === 'victory' ? 'VICTORY!' : 'DEFEATED'}
                </h3>
                <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">{combatLog}</p>

                {/* Progression Rewards Showcase on Victory */}
                {status === 'victory' && (hasStructuredRewards || rewardBanner) && (
                  <div className="mt-4 rounded-xl border border-cyan-400/30 bg-[#0A1930]/90 p-3.5">
                    <div className="mb-2 flex items-center justify-center gap-1.5 font-mono text-[10px] font-black uppercase tracking-widest text-amber-300">
                      <Award className="h-3.5 w-3.5" /> Progression Rewards
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 font-mono text-xs font-bold">
                      {progressionRewards?.xp ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-cyan-200 ring-1 ring-cyan-400/30">
                          <Sparkles className="h-3.5 w-3.5" /> +{progressionRewards.xp} XP
                        </span>
                      ) : null}
                      {progressionRewards?.gold ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-amber-200 ring-1 ring-amber-400/30">
                          <Coins className="h-3.5 w-3.5" /> +{progressionRewards.gold} Gold
                        </span>
                      ) : null}
                      {progressionRewards?.nextLevelUnlocked ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-emerald-200 ring-1 ring-emerald-400/30">
                          <Trophy className="h-3.5 w-3.5" /> Level {progressionRewards.nextLevelUnlocked} Unlocked
                        </span>
                      ) : null}
                      {!progressionRewards?.xp && !progressionRewards?.gold && rewardBanner && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-amber-200 ring-1 ring-amber-400/30">
                          <Sparkles className="h-3.5 w-3.5" /> {rewardBanner}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-center gap-4 font-mono text-[11px] text-slate-400">
                      <span>Turns: {progressionRewards?.totalTurns ?? turnCount}</span>
                      <span>·</span>
                      <span>Max Combo: {Math.max(comboCount, progressionRewards?.maxCombo ?? 0)}x</span>
                    </div>
                  </div>
                )}

                {status === 'defeat' && (
                  <div className="mt-3 text-[11px] text-slate-400">
                    Tip: Watch for boss telegraphs and trigger <strong className="text-emerald-300">DEFENCE / STEP BACK</strong> to evade &amp; counter.
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {status === 'victory' && onVictoryAction && (
                    <button
                      type="button"
                      onClick={onVictoryAction}
                      className="rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-6 py-2.5 font-mono text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110"
                    >
                      {victoryActionLabel}
                    </button>
                  )}
                  {status === 'defeat' && onDefeatAction && (
                    <button
                      type="button"
                      onClick={onDefeatAction}
                      className="rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-6 py-2.5 font-mono text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110"
                    >
                      {defeatActionLabel}
                    </button>
                  )}
                  {status === 'defeat' && secondaryDefeatLabel && onSecondaryDefeatAction && (
                    <button
                      type="button"
                      onClick={onSecondaryDefeatAction}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-[#0A1930] px-4 py-2.5 text-xs font-bold text-cyan-200 transition hover:border-cyan-300 hover:text-white"
                    >
                      <Dumbbell className="h-3.5 w-3.5" />
                      {secondaryDefeatLabel}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ARCADE COMMAND DECK — STRICTLY ONLY 3 COMBAT OPTIONS */}
      <div className="border-t border-cyan-400/20 bg-[#071428] px-4 py-4 sm:px-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* 1. PUNCH */}
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('punch')}
            className="group relative flex items-center justify-between overflow-hidden rounded-xl border-2 border-blue-400/45 bg-gradient-to-b from-[#132E57] to-[#0B1E3B] px-4 py-3 text-left shadow-[0_4px_0_#0A162B] transition hover:border-cyan-300 hover:from-[#17396B] active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-45"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-blue-400/35 bg-blue-500/20 text-cyan-300 transition group-hover:scale-105 group-hover:bg-cyan-500/25">
                <Hand className="h-5 w-5" />
              </div>
              <div>
                <div className="font-mono text-sm font-black tracking-wider text-white">PUNCH</div>
                <div className="text-[11px] text-cyan-200/80">Fast strike · +16 Stamina</div>
              </div>
            </div>
            <span className="rounded border border-white/15 bg-[#061225] px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
              1
            </span>
          </button>

          {/* 2. KICK */}
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('leg_attack')}
            className="group relative flex items-center justify-between overflow-hidden rounded-xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#13345D] to-[#0B203E] px-4 py-3 text-left shadow-[0_4px_0_#0A162B] transition hover:border-amber-300 hover:from-[#184072] active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-45"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-400/35 bg-cyan-500/20 text-amber-300 transition group-hover:scale-105 group-hover:bg-amber-400/20">
                <Footprints className="h-5 w-5" />
              </div>
              <div>
                <div className="font-mono text-sm font-black tracking-wider text-white">KICK</div>
                <div className="text-[11px] text-slate-300">
                  Power arc · {stamina >= 18 ? '18 Stamina' : 'Low Stamina'}
                </div>
              </div>
            </div>
            <span className="rounded border border-white/15 bg-[#061225] px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
              2
            </span>
          </button>

          {/* 3. DEFENCE / STEP BACK */}
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => onAction('defence_step_back')}
            className={`group relative flex items-center justify-between overflow-hidden rounded-xl border-2 bg-gradient-to-b from-[#0F3346] to-[#091F2D] px-4 py-3 text-left shadow-[0_4px_0_#081620] transition active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-45 ${
              telegraphActive && status === 'active'
                ? 'border-emerald-300 ring-2 ring-emerald-400/40'
                : 'border-emerald-400/45 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-400/35 bg-emerald-500/20 text-emerald-300 transition group-hover:scale-105 group-hover:bg-emerald-400/30">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="font-mono text-sm font-black tracking-wide text-white">
                  DEFENCE / STEP BACK
                </div>
                <div className="text-[11px] text-emerald-200/85">
                  Guard &amp; counter · +24 Stamina
                </div>
              </div>
            </div>
            <span className="rounded border border-white/15 bg-[#061225] px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              3
            </span>
          </button>
        </div>

        {/* Sleek Arcade Announcer Bar */}
        <div className="mt-3 flex flex-col gap-0.5 border-t border-white/10 pt-2.5 text-xs">
          <div className="font-medium text-cyan-100">{combatLog}</div>
          {recentLogs.length > 1 && (
            <div className="truncate font-mono text-[11px] text-slate-500">
              Prev: {recentLogs[1]}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
