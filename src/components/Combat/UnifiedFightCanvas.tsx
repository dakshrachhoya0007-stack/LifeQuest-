import React, { useEffect, useRef } from 'react';
import type { DungeonCombatAction } from '../../types/game';

export type FighterPose = 'idle' | 'punch' | 'leg' | 'defence' | 'hit' | 'victory' | 'defeat';
export type OpponentPose = 'idle' | 'hit' | 'attack' | 'victory' | 'defeat';

export interface UnifiedFightCanvasProps {
  mode: 'dungeon' | 'rivals';
  arenaTheme?: string;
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
  bossPhase?: 1 | 2;
  adaptedStrike?: DungeonCombatAction | null;
  status: 'active' | 'victory' | 'defeat';
  lastOutcome?: {
    playerDamage: number;
    bossDamage: number;
    isCrit?: boolean;
    isDefended?: boolean;
    isCountered?: boolean;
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

const PLAYER_POSES: Record<FighterPose, JointAngles> = {
  idle: {
    xOffset: 0,
    yOffset: 0,
    torsoLean: 0.12,
    headTilt: 0.04,
    frontShoulder: -0.75,
    frontElbow: -1.1,
    backShoulder: 0.35,
    backElbow: -1.25,
    frontHip: -0.45,
    frontKnee: 0.45,
    backHip: 0.42,
    backKnee: 0.25,
  },
  punch: {
    xOffset: 108,
    yOffset: 4,
    torsoLean: 0.36,
    headTilt: 0.08,
    frontShoulder: -1.52,
    frontElbow: -0.08,
    backShoulder: 0.72,
    backElbow: -1.4,
    frontHip: -0.75,
    frontKnee: 0.65,
    backHip: 0.65,
    backKnee: 0.14,
  },
  leg: {
    xOffset: 118,
    yOffset: -24,
    torsoLean: -0.34,
    headTilt: 0.14,
    frontShoulder: -0.45,
    frontElbow: -1.15,
    backShoulder: 0.68,
    backElbow: -0.9,
    frontHip: -1.68,
    frontKnee: 0.06,
    backHip: 0.32,
    backKnee: 0.22,
  },
  defence: {
    xOffset: -42,
    yOffset: 6,
    torsoLean: -0.06,
    headTilt: 0.06,
    frontShoulder: -1.15,
    frontElbow: -1.35,
    backShoulder: -0.78,
    backElbow: -1.45,
    frontHip: -0.58,
    frontKnee: 0.58,
    backHip: 0.48,
    backKnee: 0.36,
  },
  hit: {
    xOffset: -28,
    yOffset: 4,
    torsoLean: -0.32,
    headTilt: -0.24,
    frontShoulder: -0.2,
    frontElbow: -0.45,
    backShoulder: 0.85,
    backElbow: -0.5,
    frontHip: -0.28,
    frontKnee: 0.42,
    backHip: 0.52,
    backKnee: 0.34,
  },
  victory: {
    xOffset: 16,
    yOffset: -4,
    torsoLean: -0.05,
    headTilt: -0.1,
    frontShoulder: -2.65,
    frontElbow: -0.22,
    backShoulder: 0.48,
    backElbow: -0.95,
    frontHip: -0.26,
    frontKnee: 0.2,
    backHip: 0.26,
    backKnee: 0.15,
  },
  defeat: {
    xOffset: -36,
    yOffset: 48,
    torsoLean: 0.58,
    headTilt: 0.45,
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

const OPPONENT_POSES: Record<OpponentPose, JointAngles> = {
  idle: {
    xOffset: 0,
    yOffset: 0,
    torsoLean: 0.1,
    headTilt: 0.05,
    frontShoulder: -0.7,
    frontElbow: -1.0,
    backShoulder: 0.38,
    backElbow: -1.15,
    frontHip: -0.42,
    frontKnee: 0.4,
    backHip: 0.4,
    backKnee: 0.24,
  },
  attack: {
    xOffset: -102,
    yOffset: -6,
    torsoLean: 0.4,
    headTilt: 0.1,
    frontShoulder: -1.55,
    frontElbow: -0.06,
    backShoulder: 0.65,
    backElbow: -1.35,
    frontHip: -0.7,
    frontKnee: 0.55,
    backHip: 0.62,
    backKnee: 0.16,
  },
  hit: {
    xOffset: 30,
    yOffset: 4,
    torsoLean: -0.34,
    headTilt: -0.22,
    frontShoulder: -0.15,
    frontElbow: -0.4,
    backShoulder: 0.85,
    backElbow: -0.5,
    frontHip: -0.26,
    frontKnee: 0.42,
    backHip: 0.52,
    backKnee: 0.34,
  },
  victory: {
    xOffset: -14,
    yOffset: -4,
    torsoLean: -0.06,
    headTilt: -0.08,
    frontShoulder: -2.55,
    frontElbow: -0.25,
    backShoulder: 0.45,
    backElbow: -0.9,
    frontHip: -0.24,
    frontKnee: 0.2,
    backHip: 0.24,
    backKnee: 0.14,
  },
  defeat: {
    xOffset: 38,
    yOffset: 48,
    torsoLean: 0.56,
    headTilt: 0.42,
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

export const UnifiedFightCanvas: React.FC<UnifiedFightCanvasProps> = ({
  mode,
  arenaTheme = 'void_stalker',
  playerName,
  opponentName,
  playerClass = 'Warrior',
  playerPose,
  opponentPose,
  telegraphActive = false,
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
    playerName,
    opponentName,
    playerClass,
    playerPose,
    opponentPose,
    telegraphActive,
    bossPhase,
    adaptedStrike,
    status,
  });

  propsRef.current = {
    mode,
    arenaTheme,
    playerName,
    opponentName,
    playerClass,
    playerPose,
    opponentPose,
    telegraphActive,
    bossPhase,
    adaptedStrike,
    status,
  };

  const vfxRef = useRef<{
    particles: Particle[];
    rings: ShockRing[];
    texts: FloatingText[];
    shake: number;
    slashArc: { active: boolean; type: 'punch' | 'leg' | 'boss'; progress: number };
    lastSeq: number;
    size: { w: number; h: number };
  }>({
    particles: [],
    rings: [],
    texts: [],
    shake: 0,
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
    const playerImpactX = w * 0.34;
    const oppImpactX = w * 0.64;
    const midY = floorY - Math.min(115, h * 0.34);

    if (lastOutcome.isDefended) {
      if (lastOutcome.isCountered && lastOutcome.playerDamage > 0) {
        vfxRef.current.texts.push({
          x: oppImpactX,
          y: midY - 26,
          vy: -0.9,
          text: `COUNTER -${lastOutcome.playerDamage}`,
          color: '#FCD34D',
          alpha: 1,
          scale: 1.15,
        });
        vfxRef.current.rings.push({
          x: oppImpactX,
          y: midY,
          radius: 10,
          maxRadius: 72,
          alpha: 0.9,
          color: '#38D9F5',
        });
      }
      vfxRef.current.texts.push({
        x: playerImpactX,
        y: midY - 20,
        vy: -0.75,
        text: lastOutcome.bossDamage > 0 ? `GUARD -${lastOutcome.bossDamage}` : 'EVADED!',
        color: '#38D9F5',
        alpha: 1,
        scale: 1.0,
      });
      vfxRef.current.rings.push({
        x: playerImpactX + 26,
        y: midY,
        radius: 12,
        maxRadius: 56,
        alpha: 0.85,
        color: '#00D9FF',
      });
    } else {
      if (lastOutcome.playerDamage > 0) {
        const isLeg = propsRef.current.playerPose === 'leg';
        vfxRef.current.slashArc = {
          active: true,
          type: isLeg ? 'leg' : 'punch',
          progress: 0,
        };
        vfxRef.current.texts.push({
          x: oppImpactX,
          y: midY - 30,
          vy: -0.95,
          text: `${lastOutcome.isCrit ? 'CRIT! ' : ''}-${lastOutcome.playerDamage}`,
          color: lastOutcome.isCrit ? '#FBBF24' : '#38D9F5',
          alpha: 1,
          scale: lastOutcome.isCrit ? 1.25 : 1.05,
        });
        vfxRef.current.rings.push({
          x: oppImpactX - 18,
          y: midY,
          radius: 8,
          maxRadius: lastOutcome.isCrit ? 86 : 58,
          alpha: 0.95,
          color: lastOutcome.isCrit ? '#FBBF24' : '#00D9FF',
        });

        if (!reducedMotion) {
          vfxRef.current.shake = lastOutcome.isCrit ? 9 : 5;
          const sparkCount = lastOutcome.isCrit ? 18 : 11;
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
              color: lastOutcome.isCrit ? '#FCD34D' : '#38D9F5',
            });
          }
        }
      }

      if (lastOutcome.bossDamage > 0) {
        vfxRef.current.texts.push({
          x: playerImpactX,
          y: midY - 12,
          vy: -0.85,
          text: `-${lastOutcome.bossDamage}`,
          color: '#FB7185',
          alpha: 1,
          scale: 1.05,
        });
        if (!reducedMotion) {
          vfxRef.current.shake = Math.max(vfxRef.current.shake, 5);
          for (let i = 0; i < 9; i += 1) {
            const angle = Math.PI + (Math.random() - 0.5) * 1.8;
            const speed = 1.8 + Math.random() * 3.8;
            vfxRef.current.particles.push({
              x: playerImpactX + 12,
              y: midY,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 0.5,
              radius: 1.6 + Math.random() * 2.2,
              alpha: 1,
              decay: 0.034,
              color: propsRef.current.bossPhase === 2 ? '#F59E0B' : '#FB7185',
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

    let currentPlayerJoints: JointAngles = { ...PLAYER_POSES.idle };
    let currentOppJoints: JointAngles = { ...OPPONENT_POSES.idle };
    let animFrame = 0;
    let startTime = performance.now();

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
        phase2: boolean;
        pose: FighterPose | OpponentPose;
        breathPhase: number;
      }
    ) => {
      const { bodyColor, rimColor, eyeColor, scarfColor, isBoss, phase2, pose, breathPhase } =
        options;
      ctx.save();
      ctx.translate(baseX + joints.xOffset * facing * scale, floorY + joints.yOffset * scale);
      ctx.scale(facing * scale, scale);

      // Floor contact shadow
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 34, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const idleBob = pose === 'idle' && !reducedMotion ? Math.sin(breathPhase) * 2.5 : 0;
      const hipX = 0;
      const hipY = -68 + idleBob;

      const drawLeg = (hipAngle: number, kneeAngle: number, isFront: boolean) => {
        const thighLen = 36;
        const shinLen = 36;
        const kneeX = hipX + Math.sin(hipAngle) * thighLen;
        const kneeY = hipY + Math.cos(hipAngle) * thighLen;
        const footAngle = hipAngle + kneeAngle;
        const footX = kneeX + Math.sin(footAngle) * shinLen;
        const footY = kneeY + Math.cos(footAngle) * shinLen;
        const shade = isFront ? bodyColor : '#030914';
        const rim = isFront ? rimColor : undefined;
        drawCapsuleLimb(ctx, hipX, hipY, kneeX, kneeY, isBoss ? 14 : 12, shade, rim);
        drawCapsuleLimb(ctx, kneeX, kneeY, footX, footY, isBoss ? 11.5 : 10, shade, rim);
        // Boot tip
        drawCapsuleLimb(ctx, footX, footY, footX + 10, footY + 1, isBoss ? 9 : 8, shade, rim);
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
        const shade = isFront ? bodyColor : '#030914';
        const rim = isFront ? rimColor : undefined;
        drawCapsuleLimb(ctx, shoulderX, shoulderY, elbowX, elbowY, isBoss ? 12 : 10, shade, rim);
        drawCapsuleLimb(ctx, elbowX, elbowY, handX, handY, isBoss ? 10.5 : 9, shade, rim);

        // Gauntlet glow / boss blade silhouette
        if (isFront) {
          ctx.save();
          ctx.fillStyle = rimColor;
          ctx.beginPath();
          ctx.arc(handX, handY, isBoss ? 5.5 : 4.5, 0, Math.PI * 2);
          ctx.fill();
          if (isBoss) {
            ctx.strokeStyle = phase2 ? '#FBBF24' : '#FB7185';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(handX, handY);
            ctx.lineTo(handX + 16, handY + 12);
            ctx.stroke();
          }
          ctx.restore();
        }
      };

      // Back limbs behind torso
      drawLeg(joints.backHip, joints.backKnee, false);

      const torsoLen = 46;
      const shoulderX = hipX + Math.sin(joints.torsoLean) * torsoLen;
      const shoulderY = hipY - Math.cos(joints.torsoLean) * torsoLen;

      drawArm(shoulderX, shoulderY, joints.backShoulder, joints.backElbow, false);

      // Flowing Shadow-Fight scarf / cape banner
      ctx.save();
      const sway = reducedMotion ? 0 : Math.sin(breathPhase * 1.4) * 7;
      ctx.strokeStyle = scarfColor;
      ctx.lineWidth = isBoss ? 6 : 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(shoulderX - 4, shoulderY + 2);
      ctx.quadraticCurveTo(shoulderX - 24, shoulderY + 10 + sway, shoulderX - 44, shoulderY + 22 - sway * 0.6);
      ctx.stroke();
      ctx.restore();

      // Torso silhouette + glowing chest trim
      drawCapsuleLimb(ctx, hipX, hipY, shoulderX, shoulderY, isBoss ? 22 : 18, bodyColor, rimColor);

      // Head / Helm
      const headX = shoulderX + Math.sin(joints.torsoLean + joints.headTilt) * 18;
      const headY = shoulderY - Math.cos(joints.torsoLean + joints.headTilt) * 18;
      ctx.save();
      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(headX, headY, isBoss ? 14 : 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Crown horns for dungeon boss OR combat visor slit for hero/rival
      if (isBoss) {
        ctx.fillStyle = phase2 ? '#F59E0B' : '#F43F5E';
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
      } else {
        // Headband / crest tail
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(headX - 10, headY - 3);
        ctx.lineTo(headX - 24, headY - 7 + (reducedMotion ? 0 : Math.sin(breathPhase * 2) * 3));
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

      // Active Defence Shield Barrier
      if (!isBoss && pose === 'defence') {
        ctx.save();
        const shieldGrad = ctx.createLinearGradient(12, -110, 48, -20);
        shieldGrad.addColorStop(0, 'rgba(0, 217, 255, 0.55)');
        shieldGrad.addColorStop(0.5, 'rgba(22, 119, 255, 0.25)');
        shieldGrad.addColorStop(1, 'rgba(0, 217, 255, 0.05)');
        ctx.strokeStyle = '#38D9F5';
        ctx.lineWidth = 3;
        ctx.fillStyle = shieldGrad;
        ctx.beginPath();
        ctx.arc(22, -68, 56, -Math.PI * 0.44, Math.PI * 0.44);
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
        playerPose: targetPlayerPose,
        opponentPose: targetOppPose,
        telegraphActive: isTelegraph,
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

      const blendSpeed = reducedMotion ? 0.5 : 0.22;
      currentPlayerJoints = lerpPose(currentPlayerJoints, PLAYER_POSES[effectivePlayerPose], blendSpeed);
      currentOppJoints = lerpPose(currentOppJoints, OPPONENT_POSES[effectiveOppPose], blendSpeed);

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

      // 1. Atmospheric Side-View Arena Sky & Horizon Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      if (activePhase === 2) {
        skyGrad.addColorStop(0, '#070F22');
        skyGrad.addColorStop(0.55, '#19143A');
        skyGrad.addColorStop(1, '#040914');
      } else if (activeMode === 'rivals') {
        skyGrad.addColorStop(0, '#051126');
        skyGrad.addColorStop(0.6, '#0B234A');
        skyGrad.addColorStop(1, '#040B19');
      } else {
        skyGrad.addColorStop(0, '#041022');
        skyGrad.addColorStop(0.62, '#092044');
        skyGrad.addColorStop(1, '#030A17');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Distant moon / coliseum halo
      const moonX = activeMode === 'rivals' ? w * 0.5 : w * 0.72;
      const moonY = h * 0.28;
      const haloGrad = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, h * 0.42);
      haloGrad.addColorStop(
        0,
        activePhase === 2 ? 'rgba(245, 158, 11, 0.28)' : 'rgba(0, 217, 255, 0.22)'
      );
      haloGrad.addColorStop(0.45, 'rgba(22, 119, 255, 0.10)');
      haloGrad.addColorStop(1, 'rgba(6, 18, 37, 0)');
      ctx.fillStyle = haloGrad;
      ctx.fillRect(0, 0, w, h);

      // Moon / Core disk
      ctx.save();
      ctx.fillStyle =
        activePhase === 2 ? 'rgba(251, 191, 36, 0.18)' : 'rgba(56, 217, 245, 0.14)';
      ctx.beginPath();
      ctx.arc(moonX, moonY, Math.min(48, h * 0.15), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const floorY = h * 0.82;

      // Silhouette background architecture (Temple ruins for Dungeon vs Coliseum arches for Rivals)
      ctx.save();
      ctx.fillStyle = 'rgba(4, 12, 26, 0.72)';
      if (activeMode === 'dungeon') {
        const pillars = [0.08, 0.22, 0.48, 0.76, 0.91];
        pillars.forEach((pxRatio, idx) => {
          const px = w * pxRatio;
          const pw = 24 + (idx % 2) * 10;
          const ph = h * (0.46 + (idx % 3) * 0.11);
          ctx.fillRect(px - pw / 2, floorY - ph, pw, ph);
          ctx.fillRect(px - pw * 0.75, floorY - ph, pw * 1.5, 9);
        });
        // Jagged mountain/void silhouette ridge
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(w * 0.15, floorY - 52);
        ctx.lineTo(w * 0.34, floorY - 26);
        ctx.lineTo(w * 0.56, floorY - 68);
        ctx.lineTo(w * 0.79, floorY - 34);
        ctx.lineTo(w, floorY - 60);
        ctx.lineTo(w, floorY);
        ctx.closePath();
        ctx.fill();
      } else {
        // Cyber-Coliseum Archways
        const archCount = 5;
        const archWidth = w / archCount;
        for (let i = 0; i < archCount; i += 1) {
          const ax = i * archWidth;
          ctx.fillRect(ax, floorY - h * 0.54, 14, h * 0.54);
          ctx.strokeStyle = 'rgba(56, 217, 245, 0.12)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ax + archWidth * 0.5, floorY - h * 0.35, archWidth * 0.34, Math.PI, 0);
          ctx.stroke();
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
        ctx.lineTo(cx + 90, floorY);
        ctx.lineTo(cx - 90, floorY);
        ctx.closePath();
        ctx.fill();
      };
      drawSpotlight(w * 0.29, 'rgba(0, 217, 255, 0.10)');
      drawSpotlight(
        w * 0.71,
        activePhase === 2 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(244, 63, 94, 0.10)'
      );

      // 2. Arena Reflective Perspective Floor
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
      floorGrad.addColorStop(0, '#0B2347');
      floorGrad.addColorStop(1, '#030915');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, w, h - floorY);

      ctx.strokeStyle = activePhase === 2 ? 'rgba(251, 191, 36, 0.35)' : 'rgba(56, 217, 245, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();

      // Perspective floor grid lines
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

      // Boss Telegraph / Phase 2 Warning Aura around Opponent
      const fighterScale = Math.min(1.18, Math.max(0.84, h / 310));
      const playerBaseX = w * 0.30;
      const oppBaseX = w * 0.70;

      if (isTelegraph && fightStatus === 'active') {
        const pulse = reducedMotion ? 0.45 : 0.25 + Math.abs(Math.sin(elapsed * 6)) * 0.35;
        const aura = ctx.createRadialGradient(
          oppBaseX,
          floorY - 72 * fighterScale,
          10,
          oppBaseX,
          floorY - 72 * fighterScale,
          86 * fighterScale
        );
        aura.addColorStop(0, `rgba(251, 191, 36, ${pulse})`);
        aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(oppBaseX, floorY - 72 * fighterScale, 86 * fighterScale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ambient Phase 2 Crimson/Amber Embers
      if (activePhase === 2 && !reducedMotion && Math.random() < 0.35) {
        vfxRef.current.particles.push({
          x: oppBaseX + (Math.random() - 0.5) * 90,
          y: floorY - Math.random() * 20,
          vx: (Math.random() - 0.5) * 0.6,
          vy: -1.1 - Math.random() * 1.4,
          radius: 1.5 + Math.random() * 2,
          alpha: 0.85,
          decay: 0.018,
          color: Math.random() > 0.45 ? '#F59E0B' : '#F43F5E',
        });
      }

      // 3. Draw Player Fighter (Left, Facing Right)
      drawFighter(playerBaseX, floorY, fighterScale, 1, currentPlayerJoints, {
        bodyColor: '#050E1E',
        rimColor: '#38D9F5',
        eyeColor: '#00D9FF',
        scarfColor: '#1677FF',
        isBoss: false,
        phase2: false,
        pose: effectivePlayerPose,
        breathPhase: elapsed * 2.8,
      });

      // 4. Draw Opponent / Boss Fighter (Right, Facing Left)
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
        : '#A855F7';

      drawFighter(
        oppBaseX,
        floorY,
        isDungeonBoss ? fighterScale * 1.12 : fighterScale,
        -1,
        currentOppJoints,
        {
          bodyColor: '#070914',
          rimColor: oppRim,
          eyeColor: activePhase === 2 ? '#FBBF24' : '#FB7185',
          scarfColor: activePhase === 2 ? '#F59E0B' : isDungeonBoss ? '#E11D48' : '#7E22CE',
          isBoss: isDungeonBoss,
          phase2: activePhase === 2,
          pose: effectiveOppPose,
          breathPhase: elapsed * 2.5 + 1.1,
        }
      );

      // 5. Draw Active Slash / Kick Arc Trail
      if (vfxRef.current.slashArc.active) {
        const s = vfxRef.current.slashArc;
        s.progress += reducedMotion ? 0.14 : 0.085;
        if (s.progress >= 1) {
          s.active = false;
        } else {
          ctx.save();
          const cx = w * 0.56;
          const cy = floorY - (s.type === 'leg' ? 88 : 74) * fighterScale;
          ctx.strokeStyle = `rgba(56, 217, 245, ${1 - s.progress})`;
          ctx.lineWidth = (1 - s.progress) * 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          if (s.type === 'leg') {
            ctx.arc(cx, cy, 56 * fighterScale, -Math.PI * 0.65, Math.PI * 0.15);
          } else {
            ctx.moveTo(cx - 48, cy + 6);
            ctx.quadraticCurveTo(cx, cy - 16, cx + 48, cy - 2);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // 6. Shockwave Rings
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

      // 7. Particles / Sparks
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

      // 8. Floating Combat Damage & Guard Popups
      for (let i = vfxRef.current.texts.length - 1; i >= 0; i -= 1) {
        const ft = vfxRef.current.texts[i];
        ft.y += ft.vy;
        ft.alpha -= 0.017;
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

      {/* Subtle Bottom Fighter Ground Labels (Uncluttered HUD) */}
      <div className="pointer-events-none absolute inset-x-4 bottom-2.5 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider">
        <span className="text-cyan-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {playerName} · {playerClass}
        </span>
        <span className="text-rose-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {opponentName}
          {bossPhase === 2 ? ' · PHASE 2 ENRAGE' : ''}
        </span>
      </div>

      {/* Subtle Anti-Spam Adaptation Notice when Boss Adapts */}
      {adaptedStrike && status === 'active' && (
        <div className="pointer-events-none absolute right-4 top-3 rounded-lg border border-amber-400/40 bg-[#061225]/80 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
          Boss Adapted vs {adaptedStrike === 'leg_attack' ? 'Leg Attack' : 'Punch'} — Mix Attacks!
        </div>
      )}
    </div>
  );
};
