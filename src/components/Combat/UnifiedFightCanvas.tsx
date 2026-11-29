import React, { useEffect, useRef } from 'react';
import type { DungeonCombatAction } from '../../types/game';

export type FighterPose =
  | 'idle'
  | 'walk_forward'
  | 'walk_backward'
  | 'punch'
  | 'leg'
  | 'defence'
  | 'hit'
  | 'victory'
  | 'defeat';

export type OpponentPose =
  | 'idle'
  | 'walk_forward'
  | 'walk_backward'
  | 'attack'
  | 'defence'
  | 'special'
  | 'hit'
  | 'victory'
  | 'defeat';

export interface UnifiedFightCanvasProps {
  mode: 'dungeon' | 'rivals';
  arenaTheme?: string;
  tierNumber?: number;
  dungeonLevel?: number;
  playerName: string;
  opponentName: string;
  playerClass?: string;
  playerHp: number;
  playerMaxHp: number;
  opponentHp: number;
  opponentMaxHp: number;
  playerPose: FighterPose;
  opponentPose: OpponentPose;
  telegraphActive?: boolean;
  bossGuarding?: boolean;
  bossPhase?: 1 | 2;
  adaptedStrike?: DungeonCombatAction | null;
  status: 'active' | 'victory' | 'defeat';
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
}

interface JointAngles {
  xOffset: number;
  yOffset: number;
  torsoLean: number;
  headTilt: number;
  frontShoulder: number;
  frontElbow: number;
  backShoulder: number;
  backElbow: number;
  frontHip: number;
  frontKnee: number;
  backHip: number;
  backKnee: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  decay: number;
  color: string;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  alpha: number;
  scale: number;
}

const PLAYER_BASE_POSES: Record<Exclude<FighterPose, 'walk_forward' | 'walk_backward'>, JointAngles> = {
  idle: {
    xOffset: 0,
    yOffset: 0,
    torsoLean: 0.14,
    headTilt: 0.04,
    frontShoulder: -0.78,
    frontElbow: -1.12,
    backShoulder: 0.34,
    backElbow: -1.28,
    frontHip: -0.45,
    frontKnee: 0.45,
    backHip: 0.42,
    backKnee: 0.24,
  },
  punch: {
    xOffset: 118,
    yOffset: 3,
    torsoLean: 0.38,
    headTilt: 0.08,
    frontShoulder: -1.56,
    frontElbow: -0.05,
    backShoulder: 0.74,
    backElbow: -1.42,
    frontHip: -0.78,
    frontKnee: 0.66,
    backHip: 0.66,
    backKnee: 0.14,
  },
  leg: {
    xOffset: 124,
    yOffset: -26,
    torsoLean: -0.36,
    headTilt: 0.15,
    frontShoulder: -0.44,
    frontElbow: -1.18,
    backShoulder: 0.72,
    backElbow: -0.92,
    frontHip: -1.72,
    frontKnee: 0.04,
    backHip: 0.32,
    backKnee: 0.22,
  },
  defence: {
    xOffset: -46,
    yOffset: 6,
    torsoLean: -0.08,
    headTilt: 0.06,
    frontShoulder: -1.2,
    frontElbow: -1.4,
    backShoulder: -0.82,
    backElbow: -1.48,
    frontHip: -0.6,
    frontKnee: 0.58,
    backHip: 0.5,
    backKnee: 0.36,
  },
  hit: {
    xOffset: -30,
    yOffset: 5,
    torsoLean: -0.35,
    headTilt: -0.26,
    frontShoulder: -0.2,
    frontElbow: -0.45,
    backShoulder: 0.88,
    backElbow: -0.5,
    frontHip: -0.28,
    frontKnee: 0.44,
    backHip: 0.54,
    backKnee: 0.34,
  },
  victory: {
    xOffset: 18,
    yOffset: -4,
    torsoLean: -0.06,
    headTilt: -0.1,
    frontShoulder: -2.68,
    frontElbow: -0.2,
    backShoulder: 0.48,
    backElbow: -0.95,
    frontHip: -0.26,
    frontKnee: 0.2,
    backHip: 0.26,
    backKnee: 0.15,
  },
  defeat: {
    xOffset: -38,
    yOffset: 48,
    torsoLean: 0.6,
    headTilt: 0.46,
    frontShoulder: 0.45,
    frontElbow: -0.35,
    backShoulder: 0.65,
    backElbow: -0.45,
    frontHip: -0.95,
    frontKnee: 1.45,
    backHip: 0.65,
    backKnee: 1.25,
  },
};

const OPPONENT_BASE_POSES: Record<
  Exclude<OpponentPose, 'walk_forward' | 'walk_backward'>,
  JointAngles
> = {
  idle: {
    xOffset: 0,
    yOffset: 0,
    torsoLean: 0.12,
    headTilt: 0.05,
    frontShoulder: -0.72,
    frontElbow: -1.02,
    backShoulder: 0.38,
    backElbow: -1.16,
    frontHip: -0.42,
    frontKnee: 0.4,
    backHip: 0.4,
    backKnee: 0.24,
  },
  attack: {
    xOffset: -112,
    yOffset: -6,
    torsoLean: 0.42,
    headTilt: 0.1,
    frontShoulder: -1.58,
    frontElbow: -0.05,
    backShoulder: 0.68,
    backElbow: -1.36,
    frontHip: -0.72,
    frontKnee: 0.56,
    backHip: 0.64,
    backKnee: 0.16,
  },
  special: {
    xOffset: -124,
    yOffset: -22,
    torsoLean: 0.52,
    headTilt: 0.14,
    frontShoulder: -2.1,
    frontElbow: -0.1,
    backShoulder: -1.45,
    backElbow: -0.2,
    frontHip: -0.88,
    frontKnee: 0.42,
    backHip: 0.72,
    backKnee: 0.2,
  },
  defence: {
    xOffset: 24,
    yOffset: 6,
    torsoLean: -0.06,
    headTilt: 0.05,
    frontShoulder: -1.25,
    frontElbow: -1.42,
    backShoulder: -0.8,
    backElbow: -1.45,
    frontHip: -0.54,
    frontKnee: 0.54,
    backHip: 0.46,
    backKnee: 0.34,
  },
  hit: {
    xOffset: 32,
    yOffset: 4,
    torsoLean: -0.36,
    headTilt: -0.24,
    frontShoulder: -0.15,
    frontElbow: -0.4,
    backShoulder: 0.88,
    backElbow: -0.5,
    frontHip: -0.26,
    frontKnee: 0.44,
    backHip: 0.54,
    backKnee: 0.34,
  },
  victory: {
    xOffset: -14,
    yOffset: -4,
    torsoLean: -0.06,
    headTilt: -0.08,
    frontShoulder: -2.58,
    frontElbow: -0.24,
    backShoulder: 0.45,
    backElbow: -0.9,
    frontHip: -0.24,
    frontKnee: 0.2,
    backHip: 0.24,
    backKnee: 0.14,
  },
  defeat: {
    xOffset: 40,
    yOffset: 48,
    torsoLean: 0.58,
    headTilt: 0.44,
    frontShoulder: 0.4,
    frontElbow: -0.3,
    backShoulder: 0.65,
    backElbow: -0.45,
    frontHip: -0.9,
    frontKnee: 1.4,
    backHip: 0.62,
    backKnee: 1.25,
  },
};

function computeWalkPose(direction: 'forward' | 'backward', isOpponent: boolean, elapsed: number): JointAngles {
  const phase = elapsed * 14;
  const stride = Math.sin(phase);
  const lift = Math.abs(Math.cos(phase));
  const dirSign = direction === 'forward' ? 1 : -1;
  const xBase = direction === 'forward' ? (isOpponent ? -56 : 58) : isOpponent ? 22 : -22;
  return {
    xOffset: xBase,
    yOffset: -lift * 5,
    torsoLean: 0.2 * dirSign,
    headTilt: 0.05,
    frontShoulder: -0.65 + stride * 0.38,
    frontElbow: -1.1,
    backShoulder: 0.25 - stride * 0.38,
    backElbow: -1.2,
    frontHip: -0.28 + stride * 0.52,
    frontKnee: 0.32 + Math.max(0, -stride) * 0.38,
    backHip: 0.28 - stride * 0.52,
    backKnee: 0.24 + Math.max(0, stride) * 0.38,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPose(current: JointAngles, target: JointAngles, t: number): JointAngles {
  return {
    xOffset: lerp(current.xOffset, target.xOffset, t),
    yOffset: lerp(current.yOffset, target.yOffset, t),
    torsoLean: lerp(current.torsoLean, target.torsoLean, t),
    headTilt: lerp(current.headTilt, target.headTilt, t),
    frontShoulder: lerp(current.frontShoulder, target.frontShoulder, t),
    frontElbow: lerp(current.frontElbow, target.frontElbow, t),
    backShoulder: lerp(current.backShoulder, target.backShoulder, t),
    backElbow: lerp(current.backElbow, target.backElbow, t),
    frontHip: lerp(current.frontHip, target.frontHip, t),
    frontKnee: lerp(current.frontKnee, target.frontKnee, t),
    backHip: lerp(current.backHip, target.backHip, t),
    backKnee: lerp(current.backKnee, target.backKnee, t),
  };
}

function drawCapsuleLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  fill: string,
  rimColor?: string
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = fill;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  if (rimColor) {
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = Math.max(1.2, thickness * 0.16);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
}

function getBiomePalette(mode: 'dungeon' | 'rivals', tier: number, phase2: boolean) {
  if (phase2) {
    return {
      skyTop: '#070D20',
      skyMid: '#1C1138',
      skyBot: '#040814',
      halo: 'rgba(245, 158, 11, 0.30)',
      rim: 'rgba(251, 191, 36, 0.42)',
      floorTop: '#161B38',
      floorBot: '#040813',
      moonColor: 'rgba(251, 191, 36, 0.22)',
    };
  }
  if (mode === 'rivals') {
    return {
      skyTop: '#051126',
      skyMid: '#0D2650',
      skyBot: '#040B19',
      halo: 'rgba(0, 217, 255, 0.22)',
      rim: 'rgba(56, 217, 245, 0.32)',
      floorTop: '#0B2347',
      floorBot: '#030915',
      moonColor: 'rgba(56, 217, 245, 0.15)',
    };
  }
  const palettes: Record<number, { skyTop: string; skyMid: string; skyBot: string; halo: string; rim: string; floorTop: string; floorBot: string; moonColor: string }> = {
    1: { skyTop: '#041222', skyMid: '#0A2738', skyBot: '#030B14', halo: 'rgba(16, 185, 129, 0.20)', rim: 'rgba(56, 217, 245, 0.28)', floorTop: '#0A2538', floorBot: '#030A14', moonColor: 'rgba(110, 231, 183, 0.16)' },
    2: { skyTop: '#0A1022', skyMid: '#1D1B38', skyBot: '#050814', halo: 'rgba(249, 115, 22, 0.22)', rim: 'rgba(251, 146, 60, 0.32)', floorTop: '#161C34', floorBot: '#050812', moonColor: 'rgba(251, 146, 60, 0.18)' },
    3: { skyTop: '#031226', skyMid: '#082E4C', skyBot: '#020B18', halo: 'rgba(34, 211, 238, 0.24)', rim: 'rgba(34, 211, 238, 0.34)', floorTop: '#082B47', floorBot: '#030B16', moonColor: 'rgba(34, 211, 238, 0.18)' },
    4: { skyTop: '#0C1426', skyMid: '#1F2138', skyBot: '#070B16', halo: 'rgba(251, 191, 36, 0.22)', rim: 'rgba(251, 191, 36, 0.30)', floorTop: '#1A2136', floorBot: '#060A14', moonColor: 'rgba(252, 211, 77, 0.18)' },
    5: { skyTop: '#050E22', skyMid: '#10244E', skyBot: '#030816', halo: 'rgba(22, 119, 255, 0.26)', rim: 'rgba(56, 217, 245, 0.35)', floorTop: '#0C2147', floorBot: '#030816', moonColor: 'rgba(96, 165, 250, 0.18)' },
    6: { skyTop: '#040C1D', skyMid: '#0D1E3F', skyBot: '#020711', halo: 'rgba(56, 217, 245, 0.22)', rim: 'rgba(56, 217, 245, 0.30)', floorTop: '#0B1D3B', floorBot: '#030812', moonColor: 'rgba(56, 217, 245, 0.16)' },
    7: { skyTop: '#090F20', skyMid: '#1F1A36', skyBot: '#040712', halo: 'rgba(245, 158, 11, 0.24)', rim: 'rgba(245, 158, 11, 0.34)', floorTop: '#161C34', floorBot: '#040712', moonColor: 'rgba(251, 191, 36, 0.18)' },
    8: { skyTop: '#020E20', skyMid: '#072448', skyBot: '#020813', halo: 'rgba(0, 217, 255, 0.26)', rim: 'rgba(0, 217, 255, 0.35)', floorTop: '#082242', floorBot: '#020813', moonColor: 'rgba(0, 217, 255, 0.18)' },
    9: { skyTop: '#091326', skyMid: '#18244A', skyBot: '#040A16', halo: 'rgba(251, 191, 36, 0.25)', rim: 'rgba(56, 217, 245, 0.34)', floorTop: '#122242', floorBot: '#040915', moonColor: 'rgba(251, 191, 36, 0.20)' },
    10: { skyTop: '#050B1C', skyMid: '#141A44', skyBot: '#030612', halo: 'rgba(56, 217, 245, 0.28)', rim: 'rgba(0, 217, 255, 0.42)', floorTop: '#0F1C40', floorBot: '#030612', moonColor: 'rgba(0, 217, 255, 0.20)' },
  };
  return palettes[tier] || palettes[1];
}

export const UnifiedFightCanvas: React.FC<UnifiedFightCanvasProps> = ({
  mode,
  arenaTheme = 'void_stalker',
  tierNumber = 1,
  dungeonLevel = 1,
  playerName,
  opponentName,
  playerClass = 'Warrior',
  playerPose,
  opponentPose,
  telegraphActive = false,
  bossGuarding = false,
  bossPhase = 1,
  adaptedStrike = null,
  status,
  lastOutcome,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const propsRef = useRef({
    mode,
    arenaTheme,
    tierNumber,
    dungeonLevel,
    playerName,
    opponentName,
    playerClass,
    playerPose,
    opponentPose,
    telegraphActive,
    bossGuarding,
    bossPhase,
    adaptedStrike,
    status,
  });

  propsRef.current = {
    mode,
    arenaTheme,
    tierNumber,
    dungeonLevel,
    playerName,
    opponentName,
    playerClass,
    playerPose,
    opponentPose,
    telegraphActive,
    bossGuarding,
    bossPhase,
    adaptedStrike,
    status,
  };

  const vfxRef = useRef<{
    particles: Particle[];
    rings: ShockRing[];
    texts: FloatingText[];
    shake: number;
    playerFlash: number;
    oppFlash: number;
    slashArc: { active: boolean; type: 'punch' | 'leg' | 'boss_special'; progress: number };
    lastSeq: number;
    size: { w: number; h: number };
  }>({
    particles: [],
    rings: [],
    texts: [],
    shake: 0,
    playerFlash: 0,
    oppFlash: 0,
    slashArc: { active: false, type: 'punch', progress: 0 },
    lastSeq: 0,
    size: { w: 800, h: 340 },
  });

  // React to new combat turn outcomes by spawning canvas impact VFX + floating numbers
  useEffect(() => {
    if (!lastOutcome || lastOutcome.seq === vfxRef.current.lastSeq) return;
    vfxRef.current.lastSeq = lastOutcome.seq;

    const { w, h } = vfxRef.current.size;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const floorY = h * 0.82;
    const playerImpactX = w * 0.35;
    const oppImpactX = w * 0.63;
    const midY = floorY - Math.min(115, h * 0.34);

    if (lastOutcome.isDefended) {
      if (lastOutcome.isCountered && lastOutcome.playerDamage > 0) {
        vfxRef.current.oppFlash = 1;
        vfxRef.current.texts.push({
          x: oppImpactX,
          y: midY - 28,
          vy: -0.95,
          text: `COUNTER -${lastOutcome.playerDamage}`,
          color: '#FCD34D',
          alpha: 1,
          scale: 1.18,
        });
        vfxRef.current.rings.push({
          x: oppImpactX,
          y: midY,
          radius: 10,
          maxRadius: 76,
          alpha: 0.9,
          color: '#38D9F5',
        });
      }
      vfxRef.current.texts.push({
        x: playerImpactX,
        y: midY - 18,
        vy: -0.75,
        text: lastOutcome.bossDamage > 0 ? `GUARD -${lastOutcome.bossDamage}` : 'EVADED!',
        color: '#38D9F5',
        alpha: 1,
        scale: 1.0,
      });
      vfxRef.current.rings.push({
        x: playerImpactX + 28,
        y: midY,
        radius: 14,
        maxRadius: 62,
        alpha: 0.88,
        color: '#00D9FF',
      });
    } else {
      if (lastOutcome.playerDamage > 0) {
        vfxRef.current.oppFlash = lastOutcome.bossBlocked ? 0.35 : 1;
        const isLeg = propsRef.current.playerPose === 'leg';
        vfxRef.current.slashArc = {
          active: true,
          type: isLeg ? 'leg' : 'punch',
          progress: 0,
        };
        const labelPrefix = lastOutcome.guardBroken
          ? 'GUARD BREAK! '
          : lastOutcome.bossBlocked
          ? 'BLOCKED '
          : lastOutcome.isCrit
          ? 'CRIT! '
          : '';
        vfxRef.current.texts.push({
          x: oppImpactX,
          y: midY - 30,
          vy: -0.95,
          text: `${labelPrefix}-${lastOutcome.playerDamage}`,
          color: lastOutcome.guardBroken
            ? '#34D399'
            : lastOutcome.bossBlocked
            ? '#94A3B8'
            : lastOutcome.isCrit
            ? '#FBBF24'
            : '#38D9F5',
          alpha: 1,
          scale: lastOutcome.guardBroken || lastOutcome.isCrit ? 1.24 : 1.05,
        });
        vfxRef.current.rings.push({
          x: oppImpactX - 18,
          y: midY,
          radius: 8,
          maxRadius: lastOutcome.guardBroken || lastOutcome.isCrit ? 90 : 58,
          alpha: 0.95,
          color: lastOutcome.guardBroken ? '#34D399' : lastOutcome.isCrit ? '#FBBF24' : '#00D9FF',
        });

        if (!reducedMotion) {
          vfxRef.current.shake = lastOutcome.guardBroken || lastOutcome.isCrit ? 9 : 5;
          const sparkCount = lastOutcome.guardBroken || lastOutcome.isCrit ? 18 : 11;
          for (let i = 0; i < sparkCount; i += 1) {
            const angle = (Math.PI * 2 * i) / sparkCount + Math.random() * 0.35;
            const speed = 2.2 + Math.random() * 4.5;
            vfxRef.current.particles.push({
              x: oppImpactX - 14,
              y: midY,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 0.8,
              radius: 1.8 + Math.random() * 2.5,
              alpha: 1,
              decay: 0.032 + Math.random() * 0.02,
              color: lastOutcome.guardBroken ? '#34D399' : lastOutcome.isCrit ? '#FCD34D' : '#38D9F5',
            });
          }
        }
      }

      if (lastOutcome.bossDamage > 0) {
        vfxRef.current.playerFlash = 1;
        if (lastOutcome.isSpecialAttack) {
          vfxRef.current.slashArc = {
            active: true,
            type: 'boss_special',
            progress: 0,
          };
        }
        vfxRef.current.texts.push({
          x: playerImpactX,
          y: midY - 12,
          vy: -0.85,
          text: `${lastOutcome.isSpecialAttack ? 'SPECIAL! ' : ''}-${lastOutcome.bossDamage}`,
          color: lastOutcome.isSpecialAttack ? '#F59E0B' : '#FB7185',
          alpha: 1,
          scale: lastOutcome.isSpecialAttack ? 1.2 : 1.05,
        });
        if (!reducedMotion) {
          vfxRef.current.shake = Math.max(vfxRef.current.shake, lastOutcome.isSpecialAttack ? 10 : 5);
          const sparkCount = lastOutcome.isSpecialAttack ? 16 : 9;
          for (let i = 0; i < sparkCount; i += 1) {
            const angle = Math.PI + (Math.random() - 0.5) * 2.1;
            const speed = 1.8 + Math.random() * 4.2;
            vfxRef.current.particles.push({
              x: playerImpactX + 12,
              y: midY,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 0.5,
              radius: 1.6 + Math.random() * 2.4,
              alpha: 1,
              decay: 0.032,
              color: lastOutcome.isSpecialAttack || propsRef.current.bossPhase === 2 ? '#F59E0B' : '#FB7185',
            });
          }
        }
      }
    }
  }, [lastOutcome]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let currentPlayerJoints: JointAngles = { ...PLAYER_BASE_POSES.idle };
    let currentOppJoints: JointAngles = { ...OPPONENT_BASE_POSES.idle };
    let animFrame = 0;
    const startTime = performance.now();

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(280, Math.floor(rect.height));
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      vfxRef.current.size = { w: width, h: height };
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(container);

    const drawFighter = (
      baseX: number,
      floorY: number,
      scale: number,
      facing: 1 | -1,
      joints: JointAngles,
      options: {
        bodyColor: string;
        rimColor: string;
        eyeColor: string;
        scarfColor: string;
        isBoss: boolean;
        bossArtworkKey?: string;
        isLevel100?: boolean;
        playerClass?: string;
        phase2: boolean;
        pose: FighterPose | OpponentPose;
        isGuarding: boolean;
        hitFlash: number;
        breathPhase: number;
      }
    ) => {
      const {
        bodyColor,
        rimColor,
        eyeColor,
        scarfColor,
        isBoss,
        bossArtworkKey = 'void_stalker',
        isLevel100 = false,
        playerClass: heroCls = 'Warrior',
        phase2,
        pose,
        isGuarding,
        hitFlash,
        breathPhase,
      } = options;

      ctx.save();
      ctx.translate(baseX + joints.xOffset * facing * scale, floorY + joints.yOffset * scale);
      ctx.scale(facing * scale, scale);

      // Floor contact shadow
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, 4, isBoss ? 38 : 32, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const idleBob = pose === 'idle' && !reducedMotion ? Math.sin(breathPhase) * 2.5 : 0;
      const hipX = 0;
      const hipY = -68 + idleBob;
      const activeRim = hitFlash > 0.2 ? '#FFFFFF' : rimColor;

      const drawLeg = (hipAngle: number, kneeAngle: number, isFront: boolean) => {
        const thighLen = 36;
        const shinLen = 36;
        const kneeX = hipX + Math.sin(hipAngle) * thighLen;
        const kneeY = hipY + Math.cos(hipAngle) * thighLen;
        const footAngle = hipAngle + kneeAngle;
        const footX = kneeX + Math.sin(footAngle) * shinLen;
        const footY = kneeY + Math.cos(footAngle) * shinLen;
        const shade = hitFlash > 0.45 ? '#1E3A5F' : isFront ? bodyColor : '#030812';
        const rim = isFront ? activeRim : undefined;
        drawCapsuleLimb(ctx, hipX, hipY, kneeX, kneeY, isBoss ? 14.5 : 12, shade, rim);
        drawCapsuleLimb(ctx, kneeX, kneeY, footX, footY, isBoss ? 12 : 10, shade, rim);
        drawCapsuleLimb(ctx, footX, footY, footX + 10, footY + 1, isBoss ? 9.5 : 8, shade, rim);
      };

      const drawArm = (
        shoulderX: number,
        shoulderY: number,
        shoulderAngle: number,
        elbowAngle: number,
        isFront: boolean
      ) => {
        const upperLen = 28;
        const foreLen = 27;
        const elbowX = shoulderX + Math.sin(shoulderAngle) * upperLen;
        const elbowY = shoulderY + Math.cos(shoulderAngle) * upperLen;
        const handAngle = shoulderAngle + elbowAngle;
        const handX = elbowX + Math.sin(handAngle) * foreLen;
        const handY = elbowY + Math.cos(handAngle) * foreLen;
        const shade = hitFlash > 0.45 ? '#1E3A5F' : isFront ? bodyColor : '#030812';
        const rim = isFront ? activeRim : undefined;
        drawCapsuleLimb(ctx, shoulderX, shoulderY, elbowX, elbowY, isBoss ? 12.5 : 10, shade, rim);
        drawCapsuleLimb(ctx, elbowX, elbowY, handX, handY, isBoss ? 11 : 9, shade, rim);

        // Unique hand weapons / gauntlets per hero class & boss identity
        if (isFront) {
          ctx.save();
          ctx.fillStyle = activeRim;
          ctx.beginPath();
          ctx.arc(handX, handY, isBoss ? 5.5 : 4.5, 0, Math.PI * 2);
          ctx.fill();

          if (isBoss) {
            ctx.strokeStyle = phase2 ? '#FBBF24' : activeRim;
            ctx.lineWidth = isLevel100 ? 4 : 3;
            ctx.lineCap = 'round';
            if (bossArtworkKey === 'mountain_titan') {
              // Heavy basalt war-fist / mallet silhouette
              ctx.fillStyle = '#111827';
              ctx.strokeStyle = activeRim;
              ctx.fillRect(handX - 6, handY - 8, 16, 16);
              ctx.strokeRect(handX - 6, handY - 8, 16, 16);
            } else if (bossArtworkKey === 'dune_sovereign') {
              // Curved Desert Khopesh Scimitar
              ctx.beginPath();
              ctx.moveTo(handX, handY);
              ctx.quadraticCurveTo(handX + 18, handY - 12, handX + 24, handY + 14);
              ctx.stroke();
            } else if (bossArtworkKey === 'void_sovereign') {
              // Astral Greatsword (Longer & twin-edged at Lv.100)
              ctx.beginPath();
              ctx.moveTo(handX - 4, handY - 4);
              ctx.lineTo(handX + (isLevel100 ? 34 : 26), handY + (isLevel100 ? 22 : 16));
              ctx.stroke();
            } else if (bossArtworkKey === 'abyssal_hydra') {
              // Twin Abyssal Tide Crescent Blades
              ctx.beginPath();
              ctx.arc(handX + 8, handY + 4, 13, -0.6, 1.4);
              ctx.stroke();
            } else {
              // Void Stalker Twin Claws
              ctx.beginPath();
              ctx.moveTo(handX, handY - 3);
              ctx.lineTo(handX + 18, handY + 4);
              ctx.moveTo(handX, handY + 3);
              ctx.lineTo(handX + 16, handY + 11);
              ctx.stroke();
            }
          } else if (heroCls.toLowerCase().includes('assassin') || heroCls.toLowerCase().includes('shadow')) {
            // Subtle cyan wrist-blade for Shadowblade/Assassin
            ctx.strokeStyle = '#38D9F5';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(handX, handY);
            ctx.lineTo(handX + 14, handY + 5);
            ctx.stroke();
          }
          ctx.restore();
        }
      };

      // Back limbs
      drawLeg(joints.backHip, joints.backKnee, false);

      const torsoLen = 46;
      const shoulderX = hipX + Math.sin(joints.torsoLean) * torsoLen;
      const shoulderY = hipY - Math.cos(joints.torsoLean) * torsoLen;

      drawArm(shoulderX, shoulderY, joints.backShoulder, joints.backElbow, false);

      // Level 100 Final Boss Astral Eclipse Wings & Floating Shards
      if (isBoss && isLevel100) {
        ctx.save();
        const wingWave = reducedMotion ? 0 : Math.sin(breathPhase * 1.8) * 6;
        ctx.strokeStyle = phase2 ? 'rgba(251, 191, 36, 0.72)' : 'rgba(56, 217, 245, 0.65)';
        ctx.lineWidth = 2.5;
        for (let wIdx = 0; wIdx < 3; wIdx += 1) {
          ctx.beginPath();
          ctx.moveTo(shoulderX - 8, shoulderY + wIdx * 7);
          ctx.quadraticCurveTo(
            shoulderX - 42 - wIdx * 10,
            shoulderY - 18 + wIdx * 14 + wingWave,
            shoulderX - 64 - wIdx * 12,
            shoulderY + 8 + wIdx * 16 - wingWave
          );
          ctx.stroke();
        }
        ctx.restore();
      }

      // Flowing Shadow-Fight scarf / mantle
      ctx.save();
      const sway = reducedMotion ? 0 : Math.sin(breathPhase * 1.4) * 7;
      ctx.strokeStyle = scarfColor;
      ctx.lineWidth = isBoss ? 6.5 : 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(shoulderX - 4, shoulderY + 2);
      ctx.quadraticCurveTo(shoulderX - 24, shoulderY + 10 + sway, shoulderX - 46, shoulderY + 22 - sway * 0.6);
      ctx.stroke();
      ctx.restore();

      // Titan heavy shoulder armor silhouette OR torso capsule
      drawCapsuleLimb(
        ctx,
        hipX,
        hipY,
        shoulderX,
        shoulderY,
        isBoss && bossArtworkKey === 'mountain_titan' ? 26 : isBoss ? 22 : 18,
        hitFlash > 0.45 ? '#1E3A5F' : bodyColor,
        activeRim
      );

      // Head / Unique Helm Silhouette
      const headX = shoulderX + Math.sin(joints.torsoLean + joints.headTilt) * 18;
      const headY = shoulderY - Math.cos(joints.torsoLean + joints.headTilt) * 18;
      ctx.save();
      ctx.fillStyle = hitFlash > 0.45 ? '#1E3A5F' : bodyColor;
      ctx.strokeStyle = activeRim;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(headX, headY, isBoss ? 14 : 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isBoss) {
        ctx.fillStyle = phase2 ? '#F59E0B' : activeRim;
        if (bossArtworkKey === 'void_sovereign') {
          // Crowned Sovereign / Level 100 Eclipse Halo
          ctx.beginPath();
          ctx.moveTo(headX - 8, headY - 11);
          ctx.lineTo(headX - 11, headY - 26);
          ctx.lineTo(headX - 2, headY - 15);
          ctx.lineTo(headX + 2, headY - 29);
          ctx.lineTo(headX + 7, headY - 15);
          ctx.lineTo(headX + 13, headY - 24);
          ctx.lineTo(headX + 9, headY - 10);
          ctx.fill();
          if (isLevel100) {
            ctx.strokeStyle = phase2 ? '#FBBF24' : '#38D9F5';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(headX, headY - 4, 24, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (bossArtworkKey === 'abyssal_hydra') {
          // Triple serpent fin crests
          ctx.beginPath();
          ctx.moveTo(headX - 4, headY - 12);
          ctx.lineTo(headX - 18, headY - 24);
          ctx.lineTo(headX - 10, headY - 6);
          ctx.fill();
        } else {
          // Twin horned helm silhouette
          ctx.beginPath();
          ctx.moveTo(headX - 6, headY - 10);
          ctx.lineTo(headX - 15, headY - 26);
          ctx.lineTo(headX - 1, headY - 12);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(headX + 5, headY - 10);
          ctx.lineTo(headX + 14, headY - 25);
          ctx.lineTo(headX + 1, headY - 12);
          ctx.fill();
        }
      } else {
        // Player headband crest tail
        ctx.strokeStyle = activeRim;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(headX - 10, headY - 3);
        ctx.lineTo(headX - 25, headY - 7 + (reducedMotion ? 0 : Math.sin(breathPhase * 2) * 3));
        ctx.stroke();
      }

      // Glowing fighter eye slit
      ctx.fillStyle = eyeColor;
      ctx.shadowColor = eyeColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(headX + 6, headY - 1, 3.6, 1.7, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Front leg & front arm in foreground
      drawLeg(joints.frontHip, joints.frontKnee, true);
      drawArm(shoulderX, shoulderY, joints.frontShoulder, joints.frontElbow, true);

      // Active Defence Shield Barrier (for either Player Defence OR Boss/Rival Guard Stance)
      if ((!isBoss && pose === 'defence') || (isBoss && (pose === 'defence' || isGuarding))) {
        ctx.save();
        const shieldColor = isBoss ? 'rgba(251, 146, 60, 0.55)' : 'rgba(0, 217, 255, 0.55)';
        const shieldStroke = isBoss ? '#F59E0B' : '#38D9F5';
        const shieldGrad = ctx.createLinearGradient(12, -110, 48, -20);
        shieldGrad.addColorStop(0, shieldColor);
        shieldGrad.addColorStop(0.5, isBoss ? 'rgba(244, 63, 94, 0.22)' : 'rgba(22, 119, 255, 0.25)');
        shieldGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.strokeStyle = shieldStroke;
        ctx.lineWidth = 3;
        ctx.fillStyle = shieldGrad;
        ctx.beginPath();
        ctx.arc(24, -68, 56, -Math.PI * 0.44, Math.PI * 0.44);
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const {
        mode: activeMode,
        arenaTheme: theme,
        tierNumber: activeTier,
        dungeonLevel: activeLevel,
        playerClass: heroCls,
        playerPose: targetPlayerPose,
        opponentPose: targetOppPose,
        telegraphActive: isTelegraph,
        bossGuarding: isBossGuarding,
        bossPhase: activePhase,
        status: fightStatus,
      } = propsRef.current;

      const { w, h } = vfxRef.current.size;
      const effectivePlayerPose: FighterPose =
        fightStatus === 'victory'
          ? 'victory'
          : fightStatus === 'defeat'
          ? 'defeat'
          : targetPlayerPose;
      const effectiveOppPose: OpponentPose =
        fightStatus === 'victory'
          ? 'defeat'
          : fightStatus === 'defeat'
          ? 'victory'
          : targetOppPose;

      const targetPlayerJoints =
        effectivePlayerPose === 'walk_forward'
          ? computeWalkPose('forward', false, elapsed)
          : effectivePlayerPose === 'walk_backward'
          ? computeWalkPose('backward', false, elapsed)
          : PLAYER_BASE_POSES[effectivePlayerPose];

      const targetOppJoints =
        effectiveOppPose === 'walk_forward'
          ? computeWalkPose('forward', true, elapsed)
          : effectiveOppPose === 'walk_backward'
          ? computeWalkPose('backward', true, elapsed)
          : OPPONENT_BASE_POSES[effectiveOppPose];

      const blendSpeed = reducedMotion ? 0.55 : 0.25;
      currentPlayerJoints = lerpPose(currentPlayerJoints, targetPlayerJoints, blendSpeed);
      currentOppJoints = lerpPose(currentOppJoints, targetOppJoints, blendSpeed);

      vfxRef.current.playerFlash = Math.max(0, vfxRef.current.playerFlash - 0.08);
      vfxRef.current.oppFlash = Math.max(0, vfxRef.current.oppFlash - 0.08);

      ctx.save();
      ctx.clearRect(0, 0, w, h);

      // Decaying screen shake
      if (vfxRef.current.shake > 0.2 && !reducedMotion) {
        const sx = (Math.random() - 0.5) * vfxRef.current.shake;
        const sy = (Math.random() - 0.5) * vfxRef.current.shake;
        ctx.translate(sx, sy);
        vfxRef.current.shake *= 0.84;
      } else {
        vfxRef.current.shake = 0;
      }

      const isLevel100 = activeMode === 'dungeon' && activeLevel >= 100;
      const palette = getBiomePalette(activeMode, activeTier, activePhase === 2);

      // 1. Atmospheric Side-View Arena Sky & Horizon Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, palette.skyTop);
      skyGrad.addColorStop(0.6, palette.skyMid);
      skyGrad.addColorStop(1, palette.skyBot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Distant moon / eclipse portal
      const moonX = activeMode === 'rivals' ? w * 0.5 : isLevel100 ? w * 0.5 : w * 0.72;
      const moonY = h * 0.28;
      const haloGrad = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, h * 0.45);
      haloGrad.addColorStop(0, palette.halo);
      haloGrad.addColorStop(0.5, 'rgba(22, 119, 255, 0.08)');
      haloGrad.addColorStop(1, 'rgba(6, 18, 37, 0)');
      ctx.fillStyle = haloGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.fillStyle = palette.moonColor;
      ctx.beginPath();
      ctx.arc(moonX, moonY, Math.min(50, h * 0.16), 0, Math.PI * 2);
      ctx.fill();
      if (isLevel100) {
        // Rotating eclipse celestial ring behind Final Boss Throne
        ctx.strokeStyle = activePhase === 2 ? 'rgba(251, 191, 36, 0.45)' : 'rgba(56, 217, 245, 0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(moonX, moonY, Math.min(72, h * 0.23), elapsed * 0.6, elapsed * 0.6 + Math.PI * 1.8);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      const floorY = h * 0.82;

      // 2. Biome-Distinct Background Silhouettes (10 Dungeon Stages + Level 100 Throne + Rivals Coliseum)
      ctx.save();
      ctx.fillStyle = 'rgba(3, 10, 22, 0.76)';
      if (activeMode === 'rivals') {
        // Rivals Cyber-Coliseum Arches & Spectator Silhouettes
        const archCount = 5;
        const archWidth = w / archCount;
        for (let i = 0; i < archCount; i += 1) {
          const ax = i * archWidth;
          ctx.fillRect(ax, floorY - h * 0.54, 14, h * 0.54);
          ctx.strokeStyle = 'rgba(56, 217, 245, 0.14)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ax + archWidth * 0.5, floorY - h * 0.35, archWidth * 0.34, Math.PI, 0);
          ctx.stroke();
        }
      } else if (theme === 'void_stalker') {
        // Elder Grove / Obsidian Canopy Spires & Trees
        [0.08, 0.19, 0.44, 0.78, 0.91].forEach((pxR, idx) => {
          const px = w * pxR;
          const tw = 16 + (idx % 2) * 8;
          ctx.fillRect(px - tw / 2, floorY - h * 0.68, tw, h * 0.68);
          ctx.beginPath();
          ctx.moveTo(px - 46, floorY - h * 0.44);
          ctx.lineTo(px, floorY - h * 0.74);
          ctx.lineTo(px + 46, floorY - h * 0.44);
          ctx.fill();
        });
      } else if (theme === 'mountain_titan') {
        // Cragged Volcanic Peaks & Caldera Chains
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(w * 0.18, floorY - h * 0.48);
        ctx.lineTo(w * 0.36, floorY - h * 0.22);
        ctx.lineTo(w * 0.54, floorY - h * 0.58);
        ctx.lineTo(w * 0.74, floorY - h * 0.3);
        ctx.lineTo(w * 0.9, floorY - h * 0.52);
        ctx.lineTo(w, floorY);
        ctx.closePath();
        ctx.fill();
      } else if (theme === 'abyssal_hydra') {
        // Sunken Trench / Leviathan Rib Arches
        [0.14, 0.35, 0.65, 0.86].forEach((pxR, i) => {
          ctx.strokeStyle = 'rgba(4, 14, 28, 0.85)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(w * pxR, floorY + 12, h * (0.34 + (i % 2) * 0.1), Math.PI, Math.PI * 1.72);
          ctx.stroke();
        });
      } else if (theme === 'dune_sovereign') {
        // Desert Obelisks & Twin Pyramids
        ctx.beginPath();
        ctx.moveTo(w * 0.06, floorY);
        ctx.lineTo(w * 0.24, floorY - h * 0.44);
        ctx.lineTo(w * 0.42, floorY);
        ctx.moveTo(w * 0.62, floorY);
        ctx.lineTo(w * 0.8, floorY - h * 0.52);
        ctx.lineTo(w * 0.98, floorY);
        ctx.fill();
      } else {
        // Void Citadel / Level 100 Throne Pillars & Floating Monoliths
        [0.09, 0.23, 0.5, 0.77, 0.91].forEach((pxR, idx) => {
          const px = w * pxR;
          const pw = 24 + (idx % 2) * 10;
          const ph = h * (0.48 + (idx % 3) * 0.11);
          ctx.fillRect(px - pw / 2, floorY - ph, pw, ph);
          ctx.fillRect(px - pw * 0.75, floorY - ph, pw * 1.5, 9);
        });
        if (isLevel100) {
          // Floating shattered obsidian shards
          [0.28, 0.42, 0.6, 0.76].forEach((sxR, idx) => {
            const floatY = reducedMotion ? 0 : Math.sin(elapsed * 1.6 + idx) * 6;
            ctx.fillRect(w * sxR - 8, h * (0.22 + (idx % 2) * 0.12) + floatY, 16, 26);
          });
        }
      }
      ctx.restore();

      // Arena Spotlight Cones on Fighters
      const drawSpotlight = (cx: number, color: string) => {
        const cone = ctx.createLinearGradient(cx, 0, cx, floorY);
        cone.addColorStop(0, 'rgba(0,0,0,0)');
        cone.addColorStop(1, color);
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(cx - 24, 0);
        ctx.lineTo(cx + 24, 0);
        ctx.lineTo(cx + 92, floorY);
        ctx.lineTo(cx - 92, floorY);
        ctx.closePath();
        ctx.fill();
      };
      drawSpotlight(w * 0.29, 'rgba(0, 217, 255, 0.10)');
      drawSpotlight(
        w * 0.71,
        activePhase === 2 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(244, 63, 94, 0.10)'
      );

      // 3. Arena Reflective Perspective Floor
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
      floorGrad.addColorStop(0, palette.floorTop);
      floorGrad.addColorStop(1, palette.floorBot);
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, w, h - floorY);

      ctx.strokeStyle = palette.rim;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 217, 245, 0.10)';
      ctx.lineWidth = 1;
      for (let i = -4; i <= 4; i += 1) {
        const topX = w * 0.5 + i * (w * 0.09);
        const botX = w * 0.5 + i * (w * 0.18);
        ctx.beginPath();
        ctx.moveTo(topX, floorY);
        ctx.lineTo(botX, h);
        ctx.stroke();
      }

      const fighterScale = Math.min(1.18, Math.max(0.84, h / 310));
      const playerBaseX = w * 0.30;
      const oppBaseX = w * 0.70;

      // Boss Telegraph / Phase 2 Warning Aura around Opponent
      if (isTelegraph && fightStatus === 'active') {
        const pulse = reducedMotion ? 0.45 : 0.25 + Math.abs(Math.sin(elapsed * 6)) * 0.35;
        const aura = ctx.createRadialGradient(
          oppBaseX,
          floorY - 72 * fighterScale,
          10,
          oppBaseX,
          floorY - 72 * fighterScale,
          90 * fighterScale
        );
        aura.addColorStop(0, `rgba(251, 191, 36, ${pulse})`);
        aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(oppBaseX, floorY - 72 * fighterScale, 90 * fighterScale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ambient Phase 2 Crimson/Amber Embers
      if ((activePhase === 2 || isLevel100) && !reducedMotion && Math.random() < 0.32) {
        vfxRef.current.particles.push({
          x: oppBaseX + (Math.random() - 0.5) * 96,
          y: floorY - Math.random() * 22,
          vx: (Math.random() - 0.5) * 0.7,
          vy: -1.1 - Math.random() * 1.5,
          radius: 1.5 + Math.random() * 2,
          alpha: 0.85,
          decay: 0.018,
          color: activePhase === 2 ? '#F59E0B' : '#38D9F5',
        });
      }

      // 4. Draw Player Fighter (Left, Facing Right)
      drawFighter(playerBaseX, floorY, fighterScale, 1, currentPlayerJoints, {
        bodyColor: '#050E1E',
        rimColor: '#38D9F5',
        eyeColor: '#00D9FF',
        scarfColor: '#1677FF',
        isBoss: false,
        playerClass: heroCls,
        phase2: false,
        pose: effectivePlayerPose,
        isGuarding: false,
        hitFlash: vfxRef.current.playerFlash,
        breathPhase: elapsed * 2.8,
      });

      // 5. Draw Opponent / Boss Fighter (Right, Facing Left)
      const isDungeonBoss = activeMode === 'dungeon';
      const bossColorMap: Record<string, string> = {
        void_stalker: '#FB7185',
        mountain_titan: '#F59E0B',
        abyssal_hydra: '#22D3EE',
        dune_sovereign: '#FBBF24',
        void_sovereign: '#F43F5E',
      };
      const oppRim = isDungeonBoss
        ? activePhase === 2
          ? '#FBBF24'
          : bossColorMap[theme] || '#FB7185'
        : '#38D9F5';

      drawFighter(
        oppBaseX,
        floorY,
        isDungeonBoss ? fighterScale * (isLevel100 ? 1.18 : 1.12) : fighterScale,
        -1,
        currentOppJoints,
        {
          bodyColor: '#070914',
          rimColor: oppRim,
          eyeColor: activePhase === 2 ? '#FBBF24' : isDungeonBoss ? '#FB7185' : '#00D9FF',
          scarfColor: activePhase === 2 ? '#F59E0B' : isDungeonBoss ? '#E11D48' : '#1677FF',
          isBoss: isDungeonBoss,
          bossArtworkKey: theme,
          isLevel100,
          phase2: activePhase === 2,
          pose: effectiveOppPose,
          isGuarding: Boolean(isBossGuarding && fightStatus === 'active'),
          hitFlash: vfxRef.current.oppFlash,
          breathPhase: elapsed * 2.5 + 1.1,
        }
      );

      // 6. Draw Active Slash / Kick / Boss Special Arc Trail
      if (vfxRef.current.slashArc.active) {
        const s = vfxRef.current.slashArc;
        s.progress += reducedMotion ? 0.14 : 0.085;
        if (s.progress >= 1) {
          s.active = false;
        } else {
          ctx.save();
          const cx = s.type === 'boss_special' ? w * 0.42 : w * 0.56;
          const cy = floorY - (s.type === 'leg' ? 88 : 74) * fighterScale;
          ctx.strokeStyle =
            s.type === 'boss_special'
              ? `rgba(251, 191, 36, ${1 - s.progress})`
              : `rgba(56, 217, 245, ${1 - s.progress})`;
          ctx.lineWidth = (1 - s.progress) * (s.type === 'boss_special' ? 12 : 9);
          ctx.lineCap = 'round';
          ctx.beginPath();
          if (s.type === 'leg') {
            ctx.arc(cx, cy, 58 * fighterScale, -Math.PI * 0.65, Math.PI * 0.15);
          } else if (s.type === 'boss_special') {
            ctx.arc(cx, cy, 66 * fighterScale, Math.PI * 0.85, Math.PI * 1.65);
          } else {
            ctx.moveTo(cx - 48, cy + 6);
            ctx.quadraticCurveTo(cx, cy - 16, cx + 48, cy - 2);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7. Shockwave Rings
      for (let i = vfxRef.current.rings.length - 1; i >= 0; i -= 1) {
        const r = vfxRef.current.rings[i];
        r.radius += (r.maxRadius - r.radius) * 0.16;
        r.alpha -= 0.045;
        if (r.alpha <= 0.02) {
          vfxRef.current.rings.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.alpha);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Particles / Sparks
      for (let i = vfxRef.current.particles.length - 1; i >= 0; i -= 1) {
        const p = vfxRef.current.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.12;
        p.alpha -= p.decay;
        if (p.alpha <= 0.02) {
          vfxRef.current.particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 9. Floating Combat Damage & Guard Popups
      for (let i = vfxRef.current.texts.length - 1; i >= 0; i -= 1) {
        const ft = vfxRef.current.texts[i];
        ft.y += ft.vy;
        ft.alpha -= 0.016;
        if (ft.alpha <= 0.02) {
          vfxRef.current.texts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.alpha);
        ctx.font = `900 ${Math.round(16 * ft.scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(4, 11, 25, 0.92)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();
      animFrame = requestAnimationFrame(renderFrame);
    };

    animFrame = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animFrame);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative h-[280px] w-full overflow-hidden sm:h-[340px]"
      aria-label={`2D Fighting Arena: ${playerName} versus ${opponentName}`}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Clean Ground-Aligned Fighter Identity Text (Zero Pill Clutter) */}
      <div className="pointer-events-none absolute inset-x-4 bottom-2.5 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider">
        <span className="text-cyan-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {playerName} · {playerClass}
        </span>
        <span className="text-rose-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {opponentName}
          {bossPhase === 2 ? ' · PHASE 2 ENRAGE' : ''}
        </span>
      </div>

      {/* Subtle Combat Status Callouts (No Floating Pill Clutter) */}
      {status === 'active' && (adaptedStrike || bossGuarding) && (
        <div className="pointer-events-none absolute right-4 top-3 text-right font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {bossGuarding ? 'GUARD STANCE — LEG ATTACK TO BREAK' : ''}
          {bossGuarding && adaptedStrike ? ' · ' : ''}
          {adaptedStrike ? `ADAPTED VS ${adaptedStrike === 'leg_attack' ? 'LEG' : 'PUNCH'}` : ''}
        </div>
      )}
    </div>
  );
};
