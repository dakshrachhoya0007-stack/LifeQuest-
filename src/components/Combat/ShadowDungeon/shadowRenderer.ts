import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  GROUND_Y,
  SHADOW_SPRITE_REGISTRY,
  type AfterimageGhost,
  type FighterEntity,
  type FloatingCombatText,
  type ShadowFighterAnimState,
  type ShadowHazardZone,
  type ShadowParticle,
  type ShadowProjectile,
  type SlashArcEffect,
} from './types';
import type { ShadowArmorStyle, ShadowWeaponStyle } from '../../../types/game';

interface BiomePalette {
  skyTop: string;
  skyBottom: string;
  farSilhouettes: string;
  pillarColor: string;
  floorTop: string;
  floorBottom: string;
  torchHex: string;
  fogHex: string;
  accentHex: string;
}

function getBiomePalette(artworkKey: string, tierNumber: number): BiomePalette {
  // Each realm has its own colour identity so floors feel like new destinations.
  switch (artworkKey) {
    case 'mountain_titan':
      return {
        skyTop: '#100907', skyBottom: '#44251B', farSilhouettes: '#21130F',
        pillarColor: '#291811', floorTop: '#3A2118', floorBottom: '#100907',
        torchHex: '#FF9A3C', fogHex: 'rgba(255, 116, 48, 0.17)', accentHex: '#FF9A3C',
      };
    case 'abyssal_hydra':
      return {
        skyTop: '#03121C', skyBottom: '#075064', farSilhouettes: '#062633',
        pillarColor: '#0A3440', floorTop: '#0B4652', floorBottom: '#03121C',
        torchHex: '#39E6E6', fogHex: 'rgba(0, 210, 220, 0.18)', accentHex: '#39E6E6',
      };
    case 'dune_sovereign':
      return {
        skyTop: '#170D1B', skyBottom: '#59351F', farSilhouettes: '#281A20',
        pillarColor: '#39251F', floorTop: '#563823', floorBottom: '#160D17',
        torchHex: '#FFC56E', fogHex: 'rgba(255, 190, 105, 0.17)', accentHex: '#FFC56E',
      };
    case 'void_sovereign':
      return {
        skyTop: '#09071B', skyBottom: '#281443', farSilhouettes: '#110D29',
        pillarColor: '#1C1436', floorTop: '#24183D', floorBottom: '#080716',
        torchHex: '#F06BFF', fogHex: 'rgba(205, 78, 255, 0.18)', accentHex: '#F06BFF',
      };
    case 'void_stalker':
    default:
      return tierNumber >= 6
        ? {
            skyTop: '#10071B', skyBottom: '#35133D', farSilhouettes: '#1A1027',
            pillarColor: '#24152F', floorTop: '#2B1937', floorBottom: '#0A0712',
            torchHex: '#FF62B0', fogHex: 'rgba(255, 70, 170, 0.17)', accentHex: '#FF62B0',
          }
        : {
            skyTop: '#07111F', skyBottom: '#17344C', farSilhouettes: '#0A1D30',
            pillarColor: '#102A3C', floorTop: '#17364A', floorBottom: '#060D18',
            torchHex: '#65D8FF', fogHex: 'rgba(75, 190, 255, 0.16)', accentHex: '#65D8FF',
          };
  }
}

interface PoseAngles {
  torsoLean: number;
  hipOffsetY: number;
  headTilt: number;
  frontShoulder: number;
  frontElbow: number;
  backShoulder: number;
  backElbow: number;
  frontHip: number;
  frontKnee: number;
  backHip: number;
  backKnee: number;
  weaponAngle: number;
}

function getPoseAngles(
  state: ShadowFighterAnimState,
  t: number,
  attackProgress: number
): PoseAngles {
  const breathe = Math.sin(t * 3.4);
  switch (state) {
    case 'walk': {
      const cyc = Math.sin(t * 8.5);
      return {
        torsoLean: 0.12,
        hipOffsetY: Math.abs(cyc) * -4,
        headTilt: 0.04,
        frontShoulder: -0.4 + cyc * 0.45,
        frontElbow: -0.65,
        backShoulder: -0.2 - cyc * 0.45,
        backElbow: -0.7,
        frontHip: cyc * 0.55,
        frontKnee: Math.max(0, -cyc * 0.55) + 0.18,
        backHip: -cyc * 0.55,
        backKnee: Math.max(0, cyc * 0.55) + 0.18,
        weaponAngle: -0.25 + cyc * 0.12,
      };
    }
    case 'run': {
      const cyc = Math.sin(t * 14);
      return {
        torsoLean: 0.34,
        hipOffsetY: Math.abs(cyc) * -7 - 2,
        headTilt: 0.1,
        frontShoulder: -0.7 + cyc * 0.65,
        frontElbow: -1.1,
        backShoulder: -0.5 - cyc * 0.65,
        backElbow: -1.05,
        frontHip: cyc * 0.85,
        frontKnee: Math.max(0.15, -cyc * 0.85) + 0.25,
        backHip: -cyc * 0.85,
        backKnee: Math.max(0.15, cyc * 0.85) + 0.25,
        weaponAngle: -0.65,
      };
    }
    case 'jump':
      return {
        torsoLean: 0.14,
        hipOffsetY: -6,
        headTilt: -0.08,
        frontShoulder: -1.1,
        frontElbow: -0.8,
        backShoulder: 0.5,
        backElbow: -0.9,
        frontHip: -0.75,
        frontKnee: 1.15,
        backHip: 0.35,
        backKnee: 0.75,
        weaponAngle: -0.85,
      };
    case 'fall':
      return {
        torsoLean: -0.05,
        hipOffsetY: -3,
        headTilt: 0.12,
        frontShoulder: -1.6,
        frontElbow: -0.45,
        backShoulder: -1.4,
        backElbow: -0.5,
        frontHip: -0.35,
        frontKnee: 0.75,
        backHip: 0.25,
        backKnee: 0.45,
        weaponAngle: -0.3,
      };
    case 'crouch':
      return {
        torsoLean: 0.36,
        hipOffsetY: 22,
        headTilt: 0.05,
        frontShoulder: -0.55,
        frontElbow: -1.1,
        backShoulder: 0.25,
        backElbow: -1.15,
        frontHip: -1.25,
        frontKnee: 1.65,
        backHip: 0.75,
        backKnee: 1.15,
        weaponAngle: 0.15,
      };
    case 'block':
      return {
        torsoLean: -0.08,
        hipOffsetY: 6,
        headTilt: 0.08,
        frontShoulder: -1.15,
        frontElbow: -1.25,
        backShoulder: -0.9,
        backElbow: -1.15,
        frontHip: -0.42,
        frontKnee: 0.52,
        backHip: 0.42,
        backKnee: 0.35,
        weaponAngle: -1.35,
      };
    case 'dodge':
      return {
        torsoLean: 0.58,
        hipOffsetY: 10,
        headTilt: -0.1,
        frontShoulder: 0.7,
        frontElbow: -0.5,
        backShoulder: 0.85,
        backElbow: -0.4,
        frontHip: -0.6,
        frontKnee: 0.9,
        backHip: 0.85,
        backKnee: 0.3,
        weaponAngle: 0.95,
      };
    case 'light_attack': {
      const swing = Math.sin(Math.min(1, attackProgress) * Math.PI);
      return {
        torsoLean: 0.24 * swing + 0.08,
        hipOffsetY: 4,
        headTilt: 0.04,
        frontShoulder: -1.7 + swing * 1.95,
        frontElbow: -0.9 + swing * 0.75,
        backShoulder: 0.45,
        backElbow: -1.0,
        frontHip: -0.48,
        frontKnee: 0.56,
        backHip: 0.5,
        backKnee: 0.28,
        weaponAngle: -1.3 + swing * 1.9,
      };
    }
    case 'combo_attack': {
      const swing = Math.sin(Math.min(1, attackProgress) * Math.PI);
      return {
        torsoLean: 0.3 * swing + 0.1,
        hipOffsetY: 2,
        headTilt: -0.04,
        frontShoulder: -0.25 - swing * 1.55,
        frontElbow: -0.35,
        backShoulder: -1.1 + swing * 1.35,
        backElbow: -0.45,
        frontHip: -0.58,
        frontKnee: 0.62,
        backHip: 0.6,
        backKnee: 0.24,
        weaponAngle: 0.5 - swing * 2.1,
      };
    }
    case 'heavy_attack': {
      const wind = attackProgress < 0.45 ? -attackProgress / 0.45 : (attackProgress - 0.45) / 0.55;
      return {
        torsoLean: wind < 0 ? -0.22 : 0.44 * wind,
        hipOffsetY: wind < 0 ? -4 : 10 * wind,
        headTilt: 0.05,
        frontShoulder: wind < 0 ? -2.35 : -2.35 + wind * 2.75,
        frontElbow: -0.35,
        backShoulder: wind < 0 ? -2.1 : -2.1 + wind * 2.4,
        backElbow: -0.45,
        frontHip: -0.55,
        frontKnee: 0.65,
        backHip: 0.55,
        backKnee: 0.35,
        weaponAngle: wind < 0 ? -2.1 : -2.1 + wind * 2.85,
      };
    }
    case 'special_attack': {
      const p = Math.min(1, attackProgress);
      const burst = Math.sin(p * Math.PI);
      return {
        torsoLean: 0.38 * burst,
        hipOffsetY: -10 * burst + 4,
        headTilt: -0.1,
        frontShoulder: -2.0 + burst * 2.2,
        frontElbow: -0.2,
        backShoulder: -1.7 + burst * 1.8,
        backElbow: -0.3,
        frontHip: -0.65,
        frontKnee: 0.55,
        backHip: 0.65,
        backKnee: 0.3,
        weaponAngle: -1.8 + burst * 2.6,
      };
    }
    case 'hurt':
      return {
        torsoLean: -0.35,
        hipOffsetY: 3,
        headTilt: -0.32,
        frontShoulder: -0.3,
        frontElbow: -0.5,
        backShoulder: 0.4,
        backElbow: -0.6,
        frontHip: -0.2,
        frontKnee: 0.35,
        backHip: 0.35,
        backKnee: 0.45,
        weaponAngle: 0.5,
      };
    case 'stagger':
      return {
        torsoLean: -0.48 + Math.sin(t * 22) * 0.08,
        hipOffsetY: 8,
        headTilt: 0.25,
        frontShoulder: 0.35,
        frontElbow: -0.4,
        backShoulder: 0.55,
        backElbow: -0.3,
        frontHip: -0.3,
        frontKnee: 0.6,
        backHip: 0.5,
        backKnee: 0.5,
        weaponAngle: 0.9,
      };
    case 'death':
      return {
        torsoLean: -1.42,
        hipOffsetY: 42,
        headTilt: -0.4,
        frontShoulder: 0.9,
        frontElbow: -0.2,
        backShoulder: 1.1,
        backElbow: -0.2,
        frontHip: 0.1,
        frontKnee: 0.2,
        backHip: 0.3,
        backKnee: 0.15,
        weaponAngle: 1.2,
      };
    case 'victory':
      return {
        torsoLean: -0.06,
        hipOffsetY: breathe * 1.5,
        headTilt: -0.12,
        frontShoulder: -2.2,
        frontElbow: -0.3,
        backShoulder: 0.35,
        backElbow: -0.7,
        frontHip: -0.28,
        frontKnee: 0.25,
        backHip: 0.32,
        backKnee: 0.2,
        weaponAngle: -2.05,
      };
    case 'idle':
    default:
      return {
        torsoLean: 0.08 + breathe * 0.02,
        hipOffsetY: breathe * 2.2,
        headTilt: breathe * 0.03,
        frontShoulder: -0.55 + breathe * 0.06,
        frontElbow: -1.05,
        backShoulder: 0.22 - breathe * 0.05,
        backElbow: -1.15,
        frontHip: -0.34,
        frontKnee: 0.4,
        backHip: 0.36,
        backKnee: 0.25,
        weaponAngle: -0.35 + breathe * 0.04,
      };
  }
}

function drawLimbSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w1: number,
  w2: number,
  fill: string,
  rimColor: string
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  ctx.moveTo(x1 + nx * w1, y1 + ny * w1);
  ctx.lineTo(x2 + nx * w2, y2 + ny * w2);
  ctx.arc(x2, y2, w2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  ctx.lineTo(x1 - nx * w1, y1 - ny * w1);
  ctx.arc(x1, y1, w1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Fine specular edge gives the articulated fighters a more dimensional, game-sprite finish.
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(0.7, w1 * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1 + nx * w1 * 0.48, y1 + ny * w1 * 0.48);
  ctx.lineTo(x2 + nx * w2 * 0.48, y2 + ny * w2 * 0.48);
  ctx.stroke();
  ctx.restore();
}

function drawWeaponSilhouette(
  ctx: CanvasRenderingContext2D,
  handX: number,
  handY: number,
  angle: number,
  style: ShadowWeaponStyle,
  fill: string,
  rimHex: string,
  scale: number,
  isAttacking: boolean
) {
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  if (isAttacking) {
    ctx.shadowColor = rimHex;
    ctx.shadowBlur = 12;
  }

  ctx.fillStyle = fill;
  ctx.strokeStyle = rimHex;
  ctx.lineWidth = 1.6;

  switch (style) {
    case 'gauntlets':
      ctx.beginPath();
      ctx.roundRect(-5, -8, 16, 15, 4);
      ctx.fill();
      ctx.stroke();
      // Knuckle spikes
      ctx.beginPath();
      ctx.moveTo(11, -5);
      ctx.lineTo(17, -2);
      ctx.lineTo(11, 1);
      ctx.lineTo(17, 4);
      ctx.lineTo(11, 7);
      ctx.closePath();
      ctx.fillStyle = rimHex;
      ctx.fill();
      break;

    case 'dual_blades':
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(42, -5);
      ctx.lineTo(50, 0);
      ctx.lineTo(38, 4);
      ctx.lineTo(-4, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;

    case 'greatsword':
      // Hilt + Crossguard
      ctx.fillRect(-10, -2.5, 14, 5);
      ctx.fillRect(2, -11, 5, 22);
      // Colossal blade
      ctx.beginPath();
      ctx.moveTo(7, -6);
      ctx.lineTo(74, -8);
      ctx.lineTo(86, 0);
      ctx.lineTo(74, 8);
      ctx.lineTo(7, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;

    case 'spear':
      ctx.fillRect(-26, -2, 86, 4);
      ctx.beginPath();
      ctx.moveTo(60, -7);
      ctx.lineTo(94, 0);
      ctx.lineTo(60, 7);
      ctx.lineTo(66, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;

    case 'staff':
      ctx.fillRect(-20, -2, 74, 4);
      ctx.beginPath();
      ctx.arc(62, 0, 9, 0, Math.PI * 2);
      ctx.fillStyle = rimHex;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(62, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      break;

    case 'sword':
    default:
      ctx.fillRect(-8, -2, 12, 4);
      ctx.fillRect(2, -8, 4, 16);
      ctx.beginPath();
      ctx.moveTo(6, -3.5);
      ctx.lineTo(56, -4.5);
      ctx.lineTo(66, 0);
      ctx.lineTo(54, 4);
      ctx.lineTo(6, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
  }

  ctx.restore();
}

function drawBossIdentityCrest(
  ctx: CanvasRenderingContext2D,
  fighter: FighterEntity,
  headX: number,
  headY: number,
  shoulderX: number,
  shoulderY: number,
  bodyFill: string,
  rim: string,
  isGhost: boolean
): void {
  if (!fighter.isBoss || isGhost) return;

  const identity = `${fighter.name} ${fighter.title || ''}`.toLowerCase();
  const pulse = 0.78 + Math.sin(fighter.animTime * 3.2) * 0.12;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.lineWidth = 2;
  ctx.strokeStyle = rim;
  ctx.fillStyle = bodyFill;
  ctx.shadowColor = fighter.eyeHex;
  ctx.shadowBlur = fighter.phase >= 2 ? 16 : 8;

  // Ten bosses receive distinct silhouettes rather than sharing one generic horned crown.
  if (identity.includes('mal’drak') || identity.includes('mal\'drak') || identity.includes('void beast')) {
    // Mal'Drak: branching forest-antler crown.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(headX + side * 5, headY - 6);
      ctx.lineTo(headX + side * 13, headY - 20);
      ctx.lineTo(headX + side * 21, headY - 25);
      ctx.moveTo(headX + side * 13, headY - 20);
      ctx.lineTo(headX + side * 11, headY - 31);
      ctx.stroke();
    }
  } else if (identity.includes('ignar') || identity.includes('titan')) {
    // Ignar-Golgoth: massive basalt shoulder plates and blunt crown ridge.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(shoulderX + side * 7, shoulderY + 2);
      ctx.lineTo(shoulderX + side * 22, shoulderY - 9);
      ctx.lineTo(shoulderX + side * 28, shoulderY + 7);
      ctx.lineTo(shoulderX + side * 12, shoulderY + 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(headX - 9, headY - 9);
    ctx.lineTo(headX - 5, headY - 17);
    ctx.lineTo(headX + 5, headY - 17);
    ctx.lineTo(headX + 9, headY - 9);
    ctx.stroke();
  } else if (identity.includes('thalassos') || identity.includes('hydra')) {
    // Thalassos: three swept-back fin crests.
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(headX + i * 4, headY - 7);
      ctx.quadraticCurveTo(headX + i * 12 - 5, headY - 26, headX + i * 15 - 12, headY - 34);
      ctx.quadraticCurveTo(headX + i * 8 - 2, headY - 19, headX + i * 4, headY - 7);
      ctx.fill();
      ctx.stroke();
    }
  } else if (identity.includes('skar') || identity.includes('dune sovereign')) {
    // Skar'Koth: broad desert crown with crescent side blades.
    ctx.beginPath();
    ctx.moveTo(headX - 13, headY - 6);
    ctx.lineTo(headX - 9, headY - 24);
    ctx.lineTo(headX, headY - 15);
    ctx.lineTo(headX + 9, headY - 24);
    ctx.lineTo(headX + 13, headY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(headX, headY - 10, 19, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  } else if (identity.includes('malakor') || identity.includes('void sovereign')) {
    // Malakor: eclipse halo with a broken orbit.
    ctx.beginPath();
    ctx.arc(headX, headY - 8, 21, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(headX, headY - 8, 15, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.fillStyle = fighter.eyeHex;
    ctx.beginPath();
    ctx.arc(headX, headY - 26, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (identity.includes('nyx') || identity.includes('stalker')) {
    // Nyx'Vael: narrow assassin visor and swept blade-like crest.
    ctx.beginPath();
    ctx.moveTo(headX - 12, headY - 2);
    ctx.lineTo(headX + 2, headY - 8);
    ctx.lineTo(headX + 20, headY - 25);
    ctx.lineTo(headX + 10, headY - 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(headX - 8, headY - 5);
    ctx.lineTo(headX + 9, headY - 5);
    ctx.stroke();
  } else if (identity.includes('vaelgor') || identity.includes('magma')) {
    // Vaelgor: jagged volcanic crown and glowing magma shoulder seams.
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(headX + i * 7, headY - 8);
      ctx.lineTo(headX + i * 8, headY - 25 - (i === 0 ? 10 : 0));
      ctx.lineTo(headX + i * 7 + 5, headY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#FF9A3C';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 17, shoulderY + 2);
    ctx.lineTo(shoulderX - 7, shoulderY + 8);
    ctx.moveTo(shoulderX + 7, shoulderY + 8);
    ctx.lineTo(shoulderX + 17, shoulderY + 2);
    ctx.stroke();
  } else if (identity.includes('koryx') || identity.includes('leviathan')) {
    // Koryx: swept-back aquatic horns and gill fins.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(headX + side * 5, headY - 7);
      ctx.quadraticCurveTo(headX + side * 20, headY - 28, headX + side * 27, headY - 16);
      ctx.stroke();
      for (let g = 0; g < 3; g++) {
        ctx.beginPath();
        ctx.moveTo(shoulderX + side * (12 + g * 3), shoulderY + 4 + g * 4);
        ctx.lineTo(shoulderX + side * (24 + g * 3), shoulderY + 1 + g * 4);
        ctx.stroke();
      }
    }
  } else if (identity.includes('aethel') || identity.includes('scarab')) {
    // Aethel-Ra: scarab shell dome and mandible prongs.
    ctx.beginPath();
    ctx.arc(headX, headY - 7, 15, Math.PI, Math.PI * 2);
    ctx.lineTo(headX + 12, headY - 5);
    ctx.lineTo(headX - 12, headY - 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(headX + side * 7, headY + 2);
      ctx.lineTo(headX + side * 15, headY + 12);
      ctx.stroke();
    }
  } else if (identity.includes('vesperon') || identity.includes('astral')) {
    // Vesperon: tall astral spire crown and orbiting star points.
    ctx.beginPath();
    ctx.moveTo(headX - 11, headY - 7);
    ctx.lineTo(headX, headY - 39);
    ctx.lineTo(headX + 11, headY - 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (const [sx, sy] of [[-23, -21], [23, -21], [0, -46]]) {
      ctx.beginPath();
      ctx.moveTo(headX + sx, headY + sy - 4);
      ctx.lineTo(headX + sx + 2, headY + sy);
      ctx.lineTo(headX + sx, headY + sy + 4);
      ctx.lineTo(headX + sx - 2, headY + sy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBossCinematicState(ctx: CanvasRenderingContext2D, fighter: FighterEntity): void {
  if (!fighter.isBoss) return;
  const color = fighter.phase >= 3 ? '#FF5263' : fighter.eyeHex;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;

  // Boss arrival: a vertical rift and expanding floor rings during the existing entrance callout.
  if (fighter.telegraphTimer > 0 && fighter.hp > 0) {
    const progress = Math.max(0, Math.min(1, fighter.telegraphTimer / 1.8));
    const reveal = 1 - progress;
    const pulse = 0.5 + Math.sin(fighter.animTime * 10) * 0.12;
    ctx.globalAlpha = Math.min(0.8, progress * 0.72);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -2, 28 + reveal * 44, 7 + reveal * 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha *= pulse;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, -150 - reveal * 36);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -78, 18 + reveal * 12, 58 + reveal * 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const angle = fighter.animTime * 1.4 + i * Math.PI / 3;
      const radius = 34 + reveal * 28;
      const x = Math.cos(angle) * radius;
      const y = -4 + Math.sin(angle) * 8;
      ctx.fillStyle = color;
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  // Phase break: the simulation's invulnerability timer becomes a visible shockwave.
  if (fighter.phaseTransitionTimer > 0) {
    const progress = Math.max(0, Math.min(1, fighter.phaseTransitionTimer / 1.25));
    const radius = 34 + (1 - progress) * 112;
    ctx.globalAlpha = progress * 0.82;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 + progress * 2;
    ctx.beginPath();
    ctx.ellipse(0, -48, radius, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -54, 24 + (1 - progress) * 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = progress * 0.22;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -48, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Heavy-hit reaction: a fast expanding ring makes boss impacts readable without altering combat.
  if (fighter.hitFlashTimer > 0 && fighter.hp > 0) {
    const hitProgress = Math.max(0, Math.min(1, fighter.hitFlashTimer / 0.16));
    const radius = 28 + (1 - hitProgress) * 48;
    ctx.globalAlpha = hitProgress * 0.78;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2 + hitProgress * 2;
    ctx.beginPath();
    ctx.ellipse(0, -52, radius, radius * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = hitProgress * 0.28;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -52, 18 + (1 - hitProgress) * 20, 0, Math.PI * 2);
    ctx.fill();
  }

  // Defeat: a short, readable energy collapse around the fallen boss.
  if (fighter.animState === 'death') {
    const progress = Math.max(0, Math.min(1, fighter.animTime / 1.15));
    const fade = 1 - progress;
    ctx.globalAlpha = fade * 0.72;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 * fade + 0.5;
    ctx.beginPath();
    ctx.ellipse(0, -5, 24 + progress * 74, 7 + progress * 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2 + fighter.animTime * 0.55;
      const distance = 16 + progress * (34 + (i % 3) * 12);
      const x = Math.cos(angle) * distance;
      const y = -38 + Math.sin(angle) * distance * 0.7 - progress * (12 + (i % 4) * 7);
      ctx.globalAlpha = fade * (0.25 + (i % 3) * 0.12);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 3, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 3, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBossAttackSignature(ctx: CanvasRenderingContext2D, fighter: FighterEntity): void {
  const attack = fighter.currentAttack;
  if (!fighter.isBoss || !attack || fighter.animState === 'death') return;

  const identity = fighter.name.toLowerCase();
  const isSpecial = attack.kind === 'special';
  const isHeavy = attack.kind === 'heavy';
  if (!isSpecial && !isHeavy) return;

  const total = Math.max(0.01, attack.startupSec + attack.activeSec + attack.recoverySec);
  const progress = Math.min(1, fighter.attackElapsed / total);
  const charge = Math.sin(Math.min(1, progress * 1.7) * Math.PI);
  const color = fighter.phase >= 3 ? '#FF5263' : fighter.eyeHex;
  ctx.save();
  ctx.globalAlpha = 0.35 + charge * 0.55;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = isSpecial ? 3 : 2;
  ctx.shadowColor = color;
  ctx.shadowBlur = isSpecial ? 24 : 13;

  if (identity.includes('mal’drak') || identity.includes('mal\'drak') || identity.includes('void beast')) {
    // Thorn-web charge: branching roots gather around the striking arm.
    for (let i = 0; i < 5; i++) {
      const angle = -1.1 + i * 0.55 + fighter.animTime * 0.18;
      const x = Math.cos(angle) * (24 + charge * 13);
      const y = -54 + Math.sin(angle) * (22 + charge * 12);
      ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(x, y);
      ctx.lineTo(x + Math.cos(angle + 0.7) * 9, y + Math.sin(angle + 0.7) * 9); ctx.stroke();
    }
  } else if (identity.includes('ignar') || identity.includes('titan') || identity.includes('vaelgor') || identity.includes('magma')) {
    // Molten fist: layered heat rings and falling sparks.
    ctx.beginPath(); ctx.arc(25, -34, 13 + charge * 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(25, -34, 6 + charge * 5, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const x = 12 + i * 7;
      const y = -60 - ((fighter.animTime * 24 + i * 13) % 28);
      ctx.fillRect(x, y, 2.5, 5);
    }
  } else if (identity.includes('thalassos') || identity.includes('koryx') || identity.includes('hydra') || identity.includes('leviathan')) {
    // Tidal vortex: rotating elliptical currents sweep around the torso.
    ctx.translate(0, -48);
    ctx.rotate(fighter.animTime * 1.8);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 23 + i * 8 + charge * 5, 9 + i * 3, i * 0.5, 0, Math.PI * 1.55);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(Math.cos(i * Math.PI / 2) * 34, Math.sin(i * Math.PI / 2) * 16, 3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (identity.includes('skar') || identity.includes('aethel') || identity.includes('scarab') || identity.includes('dune')) {
    // Sand and temporal shards: angular fragments orbit the boss before release.
    for (let i = 0; i < 7; i++) {
      const angle = fighter.animTime * 1.4 + (i / 7) * Math.PI * 2;
      const radius = 25 + charge * 18 + (i % 2) * 8;
      const x = Math.cos(angle) * radius;
      const y = -48 + Math.sin(angle) * radius * 0.58;
      ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill();
    }
  } else {
    // Eclipse / astral bosses: singularity core with broken orbit rings.
    ctx.beginPath(); ctx.arc(0, -54, 7 + charge * 12, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, -54, 29 + charge * 9, 12 + charge * 4, fighter.animTime * 0.9, 0.25, Math.PI * 1.72); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -54, 19 + charge * 6, 34 + charge * 7, -fighter.animTime * 0.7, 0.1, Math.PI * 1.65); ctx.stroke();
  }

  if (isSpecial && fighter.phase >= 2) {
    ctx.globalAlpha *= 0.65;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -50, 48 + Math.sin(fighter.animTime * 12) * 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawShadowFighter(
  ctx: CanvasRenderingContext2D,
  fighter: FighterEntity,
  alphaOverride?: number,
  ghostColor?: string
): void {
  const spriteKey = fighter.isPlayer ? `player:${fighter.weaponStyle}` : `enemy:${fighter.archetype}`;
  const spriteAdapter = SHADOW_SPRITE_REGISTRY[spriteKey];
  if (spriteAdapter && !ghostColor) {
    const frames = spriteAdapter.states[fighter.animState] || spriteAdapter.states.idle;
    if (frames && frames.length > 0) {
      const idx = Math.floor(fighter.animTime * spriteAdapter.fps) % frames.length;
      const f = frames[idx];
      ctx.save();
      ctx.translate(fighter.x, fighter.y);
      ctx.scale(fighter.facing * fighter.scale, fighter.scale);
      // Cinematic boss effects and signature attack charge, rendered without changing combat state.
      drawBossCinematicState(ctx, fighter);
      drawBossAttackSignature(ctx, fighter);

      ctx.drawImage(
        spriteAdapter.image,
        f.sx,
        f.sy,
        f.sw,
        f.sh,
        -(f.anchorX ?? f.sw / 2),
        -(f.anchorY ?? f.sh),
        f.sw,
        f.sh
      );
      ctx.restore();
      return;
    }
  }

  const attackProgress = fighter.currentAttack
    ? Math.min(
        1,
        fighter.attackElapsed /
          Math.max(
            0.01,
            fighter.currentAttack.startupSec +
              fighter.currentAttack.activeSec +
              fighter.currentAttack.recoverySec
          )
      )
    : 0;
  const pose = getPoseAngles(fighter.animState, fighter.animTime, attackProgress);

  const isGhost = Boolean(ghostColor);
  const bodyFill = ghostColor || (fighter.hitFlashTimer > 0 ? '#FFFFFF' : '#050609');
  const rim = ghostColor || (fighter.hitFlashTimer > 0 ? '#FFFFFF' : fighter.rimHex);
  const eyes = fighter.hitFlashTimer > 0 ? '#FFFFFF' : fighter.eyeHex;

  ctx.save();
  ctx.globalAlpha =
    alphaOverride ??
    (fighter.iframeTimer > 0 && Math.floor(fighter.animTime * 28) % 2 === 0 ? 0.45 : 1);
  ctx.translate(fighter.x, fighter.y);
  ctx.scale(fighter.facing * fighter.scale, fighter.scale);

  // Ground shadow puddle
  if (!isGhost) {
    const heightOffGround = Math.max(0, GROUND_Y - fighter.y);
    const shadowScale = Math.max(0.35, 1 - heightOffGround / 240);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, heightOffGround + 2, 30 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Boss Phase 2 / Phase 3 Aura & Mini-Boss Halo
  if (((fighter.isBoss && fighter.phase >= 2) || fighter.isMiniBoss) && !isGhost) {
    const isPhase3 = fighter.isBoss && fighter.phase === 3;
    const auraColor = isPhase3 ? '#FF5263' : fighter.eyeHex;
    const pulse = (isPhase3 ? 0.42 : 0.28) + Math.sin(fighter.animTime * (isPhase3 ? 11 : 7)) * 0.12;
    const radius = isPhase3 ? 92 : fighter.isBoss ? 78 : 58;
    const aura = ctx.createRadialGradient(0, -56, 8, 0, -56, radius);
    aura.addColorStop(0, `${auraColor}66`);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -56, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Punishable Vulnerability Window Highlight (after Parry or Heavy/Special Recovery)
  if (!fighter.isPlayer && fighter.vulnerabilityTimer > 0 && !isGhost) {
    ctx.save();
    ctx.strokeStyle = '#FFB547';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, -50, 44 + Math.sin(fighter.animTime * 16) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const hipX = 0;
  const hipY = -44 + pose.hipOffsetY;
  const shoulderX = hipX + Math.sin(pose.torsoLean) * 32;
  const shoulderY = hipY - Math.cos(pose.torsoLean) * 32;

  // Flowing shadow scarf / cloak (dynamic cloth motion)
  if (!isGhost && (fighter.isPlayer || fighter.isBoss || fighter.archetype === 'elite_shadow' || fighter.archetype === 'ranged_shadow')) {
    const cloakLen =
      fighter.armorStyle === 'umbral_cloak' || fighter.isBoss ? 52 : 34;
    const wave1 = Math.sin(fighter.animTime * 7) * 7;
    const wave2 = Math.cos(fighter.animTime * 5.5) * 9;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 4, shoulderY + 4);
    ctx.quadraticCurveTo(
      shoulderX - cloakLen * 0.6,
      shoulderY + 14 + wave1,
      shoulderX - cloakLen - Math.abs(fighter.vx) * 0.04,
      shoulderY + 26 + wave2
    );
    ctx.lineTo(shoulderX - cloakLen * 0.72, shoulderY + 34 + wave1);
    ctx.closePath();
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Limb helper
  const thighLen = 22;
  const shinLen = 22;
  const upperArmLen = 19;
  const foreArmLen = 18;

  // Back Leg
  const bKneeX = hipX + Math.sin(pose.backHip) * thighLen;
  const bKneeY = hipY + Math.cos(pose.backHip) * thighLen;
  const bFootX = bKneeX + Math.sin(pose.backHip - pose.backKnee) * shinLen;
  const bFootY = bKneeY + Math.cos(pose.backHip - pose.backKnee) * shinLen;
  drawLimbSegment(ctx, hipX, hipY, bKneeX, bKneeY, 6.2, 4.8, bodyFill, rim);
  drawLimbSegment(ctx, bKneeX, bKneeY, bFootX, bFootY, 4.5, 3.2, bodyFill, rim);

  // Back Arm
  const bElbowX = shoulderX + Math.sin(pose.backShoulder) * upperArmLen;
  const bElbowY = shoulderY + Math.cos(pose.backShoulder) * upperArmLen;
  const bHandX = bElbowX + Math.sin(pose.backShoulder - pose.backElbow) * foreArmLen;
  const bHandY = bElbowY + Math.cos(pose.backShoulder - pose.backElbow) * foreArmLen;
  drawLimbSegment(ctx, shoulderX, shoulderY, bElbowX, bElbowY, 4.8, 3.8, bodyFill, rim);
  drawLimbSegment(ctx, bElbowX, bElbowY, bHandX, bHandY, 3.8, 3.0, bodyFill, rim);

  // Dual blades offhand
  if (fighter.weaponStyle === 'dual_blades') {
    drawWeaponSilhouette(
      ctx,
      bHandX,
      bHandY,
      pose.weaponAngle * 0.7 - 0.3,
      'dual_blades',
      bodyFill,
      rim,
      0.85,
      Boolean(fighter.currentAttack)
    );
  }

  // Torso (broadened for Brute / Citadel Plate / Boss)
  const chestWidth =
    fighter.archetype === 'heavy_brute' || fighter.isBoss
      ? 12.5
      : fighter.armorStyle === 'citadel_plate' || fighter.armorStyle === 'sovereign_mail'
      ? 10.5
      : 8.8;
  drawLimbSegment(ctx, hipX, hipY, shoulderX, shoulderY, 6.8, chestWidth, bodyFill, rim);

  // Chest plate facets / athletic torso definition. Kept subtle so silhouette remains readable.
  if (!isGhost) {
    ctx.save();
    ctx.globalAlpha = fighter.isBoss ? 0.72 : 0.42;
    ctx.strokeStyle = rim;
    ctx.lineWidth = fighter.isBoss ? 2 : 1.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulderX - chestWidth * 0.55, shoulderY + 9);
    ctx.lineTo(hipX - 4, hipY - 12);
    ctx.moveTo(shoulderX + chestWidth * 0.55, shoulderY + 9);
    ctx.lineTo(hipX + 4, hipY - 12);
    ctx.moveTo(shoulderX - chestWidth * 0.58, shoulderY + 17);
    ctx.quadraticCurveTo(hipX, hipY - 2, shoulderX + chestWidth * 0.58, shoulderY + 17);
    ctx.stroke();
    if (fighter.isBoss || fighter.isMiniBoss) {
      ctx.shadowColor = fighter.eyeHex;
      ctx.shadowBlur = 9;
      ctx.fillStyle = fighter.eyeHex;
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY + 4);
      ctx.lineTo(shoulderX + 5, shoulderY + 13);
      ctx.lineTo(shoulderX, shoulderY + 21);
      ctx.lineTo(shoulderX - 5, shoulderY + 13);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Armor Pauldrons
  if (
    fighter.armorStyle === 'citadel_plate' ||
    fighter.armorStyle === 'sovereign_mail' ||
    fighter.isBoss ||
    fighter.archetype === 'defensive_guardian'
  ) {
    ctx.beginPath();
    ctx.moveTo(shoulderX - 10, shoulderY - 3);
    ctx.lineTo(shoulderX + 12, shoulderY - 6);
    ctx.lineTo(shoulderX + 15, shoulderY + 4);
    ctx.lineTo(shoulderX - 8, shoulderY + 6);
    ctx.closePath();
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Front Leg
  const fKneeX = hipX + Math.sin(pose.frontHip) * thighLen;
  const fKneeY = hipY + Math.cos(pose.frontHip) * thighLen;
  const fFootX = fKneeX + Math.sin(pose.frontHip - pose.frontKnee) * shinLen;
  const fFootY = fKneeY + Math.cos(pose.frontHip - pose.frontKnee) * shinLen;
  drawLimbSegment(ctx, hipX, hipY, fKneeX, fKneeY, 6.4, 5.0, bodyFill, rim);
  drawLimbSegment(ctx, fKneeX, fKneeY, fFootX, fFootY, 4.7, 3.3, bodyFill, rim);

  // Head + Horns / Crown / Hood
  const headX = shoulderX + Math.sin(pose.torsoLean + pose.headTilt) * 14;
  const headY = shoulderY - Math.cos(pose.torsoLean + pose.headTilt) * 14;
  ctx.beginPath();
  ctx.arc(headX, headY, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = bodyFill;
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (!isGhost && (fighter.isBoss || fighter.isMiniBoss)) {
    ctx.save();
    ctx.strokeStyle = rim;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(headX, headY, 12.5, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.restore();
  }

  if (fighter.isBoss || fighter.armorStyle === 'sovereign_mail') {
    // Sovereign Horns / Crown
    ctx.beginPath();
    ctx.moveTo(headX - 4, headY - 7);
    ctx.lineTo(headX - 12, headY - 20);
    ctx.lineTo(headX - 1, headY - 10);
    ctx.moveTo(headX + 2, headY - 8);
    ctx.lineTo(headX + 11, headY - 21);
    ctx.lineTo(headX + 6, headY - 7);
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.stroke();
  } else if (fighter.archetype === 'fast_assassin' || fighter.armorStyle === 'umbral_cloak') {
    // Hooded cowl peak
    ctx.beginPath();
    ctx.moveTo(headX - 11, headY + 2);
    ctx.lineTo(headX - 14, headY - 12);
    ctx.lineTo(headX + 4, headY - 11);
    ctx.closePath();
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.stroke();
  }

  drawBossIdentityCrest(ctx, fighter, headX, headY, shoulderX, shoulderY, bodyFill, rim, isGhost);

  // Glowing Shadow Eyes
  if (!isGhost && fighter.animState !== 'death') {
    ctx.save();
    ctx.shadowColor = eyes;
    ctx.shadowBlur = 10;
    ctx.fillStyle = eyes;
    ctx.beginPath();
    ctx.moveTo(headX + 2.5, headY - 2.2);
    ctx.lineTo(headX + 8.5, headY - 3.6);
    ctx.lineTo(headX + 6.5, headY + 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headX - 7.5, headY - 3.6);
    ctx.lineTo(headX - 2.5, headY - 2.2);
    ctx.lineTo(headX - 3.5, headY + 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Front Arm
  const fElbowX = shoulderX + Math.sin(pose.frontShoulder) * upperArmLen;
  const fElbowY = shoulderY + Math.cos(pose.frontShoulder) * upperArmLen;
  const fHandX = fElbowX + Math.sin(pose.frontShoulder - pose.frontElbow) * foreArmLen;
  const fHandY = fElbowY + Math.cos(pose.frontShoulder - pose.frontElbow) * foreArmLen;
  drawLimbSegment(ctx, shoulderX, shoulderY, fElbowX, fElbowY, 5.0, 4.0, bodyFill, rim);
  drawLimbSegment(ctx, fElbowX, fElbowY, fHandX, fHandY, 4.0, 3.2, bodyFill, rim);

  // Equipped Main Weapon
  drawWeaponSilhouette(
    ctx,
    fHandX,
    fHandY,
    pose.weaponAngle,
    fighter.weaponStyle,
    bodyFill,
    rim,
    1.0,
    Boolean(fighter.currentAttack)
  );

  // Shield Visual when blocking or Defensive Guardian
  if (fighter.animState === 'block' && !isGhost) {
    ctx.save();
    ctx.strokeStyle = '#00E5FF';
    ctx.fillStyle = 'rgba(0, 229, 255, 0.16)';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(16, -48, 34, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  // Hyper-armor / Poise shimmer during braced heavy/boss swings
  if (fighter.hyperArmor && !isGhost && fighter.animState !== 'death') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 181, 71, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -48, 28, 48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Telegraph Danger Ring & Strike Zone Cone during Windup
  if (fighter.aiIntent === 'windup' && !isGhost) {
    const pending = fighter.pendingEnemyAttack;
    const isUnblockable = Boolean(pending?.isUnblockable);
    const isDelayed = Boolean(pending?.isDelayedFeint);
    const warnColor = isUnblockable ? '#FF5263' : isDelayed ? '#FF3CAC' : pending?.breaksGuard ? '#FFB547' : fighter.eyeHex;
    const reach = (pending?.reachPx || 100) * 0.92;
    ctx.save();
    ctx.strokeStyle = warnColor;
    ctx.lineWidth = isUnblockable ? 2.8 : 2.1;
    ctx.shadowColor = warnColor;
    ctx.shadowBlur = 12;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, -48, 46 + Math.sin(fighter.animTime * 22) * 5, 0, Math.PI * 2);
    ctx.stroke();

    // Forward danger zone slash preview
    ctx.setLineDash([]);
    ctx.fillStyle = isUnblockable ? 'rgba(255, 82, 99, 0.16)' : 'rgba(255, 181, 71, 0.12)';
    ctx.beginPath();
    ctx.moveTo(8, -50);
    ctx.arc(8, -50, reach, -0.45, 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

export interface AmbushPortalVisual {
  x: number;
  remainingSec: number;
  maxSec: number;
  color: string;
}

export interface ShadowRenderFrameInput {
  ctx: CanvasRenderingContext2D;
  timeSec: number;
  artworkKey: string;
  tierNumber: number;
  player: FighterEntity;
  enemies: FighterEntity[];
  projectiles: ShadowProjectile[];
  hazards?: ShadowHazardZone[];
  ambushPortals?: AmbushPortalVisual[];
  particles: ShadowParticle[];
  slashArcs: SlashArcEffect[];
  afterimages: AfterimageGhost[];
  floatingTexts: FloatingCombatText[];
  shakeIntensity: number;
  roomTransitionAlpha: number;
}

export function renderShadowCombatFrame(input: ShadowRenderFrameInput): void {
  const {
    ctx,
    timeSec,
    artworkKey,
    tierNumber,
    player,
    enemies,
    projectiles,
    hazards = [],
    ambushPortals = [],
    particles,
    slashArcs,
    afterimages,
    floatingTexts,
    shakeIntensity,
    roomTransitionAlpha,
  } = input;

  const palette = getBiomePalette(artworkKey, tierNumber);

  ctx.save();
  if (shakeIntensity > 0.3) {
    const sx = (Math.random() - 0.5) * shakeIntensity * 2;
    const sy = (Math.random() - 0.5) * shakeIntensity * 2;
    ctx.translate(sx, sy);
  }

  // 1. Sky / Vault Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  skyGrad.addColorStop(0, palette.skyTop);
  skyGrad.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Atmospheric depth: distant stars, drifting embers and layered realm silhouettes.
  // Deterministic placement keeps the scene visually stable between frames.
  for (let i = 0; i < 54; i++) {
    const sx = (i * 137.5 + tierNumber * 31) % ARENA_WIDTH;
    const sy = 18 + ((i * 71) % 210);
    const twinkle = 0.22 + (Math.sin(timeSec * 1.7 + i * 2.4) + 1) * 0.16;
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = i % 7 === 0 ? palette.torchHex : '#DCEBFF';
    ctx.beginPath();
    ctx.arc(sx, sy, i % 9 === 0 ? 1.8 : 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Subtle Moon / Rift Halo
  const moonX = ARENA_WIDTH * 0.52;
  const moonY = 128;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 210);
  moonGlow.addColorStop(0, `${palette.accentHex}33`);
  moonGlow.addColorStop(0.55, `${palette.accentHex}12`);
  moonGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, ARENA_WIDTH, GROUND_Y);

  // 2. Parallax Distant Cathedral / Mountain Silhouettes
  const camOffset = (player.x - ARENA_WIDTH * 0.5) * 0.04;
  ctx.fillStyle = palette.farSilhouettes;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = -60; x <= ARENA_WIDTH + 60; x += 70) {
    const h = 115 + Math.sin(x * 0.015 + tierNumber) * 55 + Math.cos(x * 0.04) * 28;
    ctx.lineTo(x - camOffset * 0.5, GROUND_Y - h);
  }
  ctx.lineTo(ARENA_WIDTH, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // 3. Vaulted Dungeon Pillars & Arches + Flickering Torches
  const pillarPositions = [110, 340, 620, 850];
  pillarPositions.forEach((px, idx) => {
    const x = px - camOffset;
    ctx.fillStyle = palette.pillarColor;
    ctx.fillRect(x - 18, 30, 36, GROUND_Y - 30);

    // Pillar arch rib
    ctx.strokeStyle = `${palette.accentHex}22`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 16, 32, 32, GROUND_Y - 32);

    // Animated Wall Torch
    const torchY = 175 + (idx % 2) * 14;
    const flicker = 0.85 + Math.sin(timeSec * 14 + idx * 2.1) * 0.15;
    const torchGlow = ctx.createRadialGradient(x, torchY, 4, x, torchY, 85 * flicker);
    torchGlow.addColorStop(0, `${palette.torchHex}66`);
    torchGlow.addColorStop(0.5, `${palette.torchHex}1E`);
    torchGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = torchGlow;
    ctx.beginPath();
    ctx.arc(x, torchY, 85 * flicker, 0, Math.PI * 2);
    ctx.fill();

    // Torch Flame Core
    ctx.fillStyle = palette.torchHex;
    ctx.beginPath();
    ctx.ellipse(x, torchY - 4, 4.5 * flicker, 9 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.ellipse(x, torchY - 2, 2, 4.5 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 4. Drifting Ground Mist
  for (let i = 0; i < 4; i++) {
    const mx = ((i * 290 + timeSec * (18 + i * 5)) % (ARENA_WIDTH + 280)) - 140;
    const mist = ctx.createRadialGradient(mx, GROUND_Y - 10, 10, mx, GROUND_Y - 10, 160);
    mist.addColorStop(0, palette.fogHex);
    mist.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(mx - 160, GROUND_Y - 70, 320, 80);
  }

  // 5. Cobblestone Arena Floor + Reflective Rim
  const floorGrad = ctx.createLinearGradient(0, GROUND_Y, 0, ARENA_HEIGHT);
  floorGrad.addColorStop(0, palette.floorTop);
  floorGrad.addColorStop(1, palette.floorBottom);
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, GROUND_Y, ARENA_WIDTH, ARENA_HEIGHT - GROUND_Y);

  ctx.strokeStyle = `${palette.accentHex}55`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(ARENA_WIDTH, GROUND_Y);
  ctx.stroke();

  // Subtle tile perspective lines
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 12; i++) {
    const topX = (i / 12) * ARENA_WIDTH;
    const botX = topX + (topX - ARENA_WIDTH * 0.5) * 0.25;
    ctx.beginPath();
    ctx.moveTo(topX, GROUND_Y);
    ctx.lineTo(botX, ARENA_HEIGHT);
    ctx.stroke();
  }

  // Biome sigils carved into the arena floor, with a slow energy pulse.
  ctx.save();
  ctx.globalAlpha = 0.16 + Math.sin(timeSec * 1.35) * 0.045;
  ctx.strokeStyle = palette.accentHex;
  ctx.lineWidth = 1.4;
  ctx.shadowColor = palette.accentHex;
  ctx.shadowBlur = 9;
  for (let i = 0; i < 5; i++) {
    const runeX = 110 + i * 165 - camOffset * 0.22;
    const runeY = GROUND_Y + 34 + (i % 2) * 13;
    ctx.beginPath();
    ctx.ellipse(runeX, runeY, 35 + (i % 3) * 7, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(runeX - 11, runeY);
    ctx.lineTo(runeX, runeY - 8);
    ctx.lineTo(runeX + 11, runeY);
    ctx.lineTo(runeX, runeY + 8);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  // 6. Dodge Afterimages
  for (const ghost of afterimages) {
    const dummy: FighterEntity = {
      ...player,
      x: ghost.x,
      y: ghost.y,
      facing: ghost.facing,
      animState: ghost.animState,
      animTime: ghost.animTime,
      scale: ghost.scale,
      weaponStyle: ghost.weaponStyle,
      hitFlashTimer: 0,
      iframeTimer: 0,
      aiIntent: 'idle',
      isBoss: false,
      currentAttack: null,
    };
    drawShadowFighter(ctx, dummy, ghost.alpha * 0.55, ghost.color);
  }

  // 7. Enemies & Player Fighters
  for (const enemy of enemies) {
    drawShadowFighter(ctx, enemy);
    // Overhead mini HP + Poise bar for enemy clarity
    if (enemy.hp > 0) {
      const barW = enemy.isBoss ? 84 : 56;
      const barH = enemy.isBoss ? 6 : 5;
      const bx = enemy.x - barW / 2;
      const by = enemy.y - 118 * enemy.scale;
      ctx.fillStyle = 'rgba(5, 6, 9, 0.88)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 5);
      ctx.fillStyle = enemy.rimHex;
      ctx.fillRect(bx, by, Math.max(0, (enemy.hp / Math.max(1, enemy.maxHp)) * barW), barH);
      // Poise meter bar directly under HP
      const poiseRatio = Math.max(0, Math.min(1, enemy.poiseHealth / Math.max(1, enemy.maxPoise)));
      ctx.fillStyle = enemy.hyperArmor ? '#FFB547' : '#A3AFBF';
      ctx.fillRect(bx, by + barH + 1, poiseRatio * barW, 2.2);
    }
  }
  drawShadowFighter(ctx, player);

  // 8. Weapon Slash Arc Trails
  for (const arc of slashArcs) {
    const progress = 1 - arc.life / arc.maxLife;
    ctx.save();
    ctx.translate(arc.x, arc.y);
    ctx.scale(arc.facing, 1);
    ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = arc.thickness * (1 - progress * 0.45);
    ctx.shadowColor = arc.color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, arc.radius, arc.startAngle, arc.endAngle);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, arc.thickness * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, arc.radius * 0.94, arc.startAngle + 0.1, arc.endAngle - 0.1);
    ctx.stroke();
    ctx.restore();
  }

  // 9. Shadow Projectiles
  for (const proj of projectiles) {
    ctx.save();
    for (let i = 0; i < proj.trail.length; i++) {
      const pt = proj.trail[i];
      const frac = (i + 1) / proj.trail.length;
      ctx.globalAlpha = frac * 0.4;
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, proj.radius * frac * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = proj.color;
    ctx.shadowBlur = 18;
    ctx.fillStyle = proj.color;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = proj.coreColor;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 9b. Telegraphed Ground Hazards & AoE Shockwave Zones
  for (const haz of hazards) {
    ctx.save();
    if (!haz.detonated) {
      const chargePct = Math.min(1, haz.elapsedSec / Math.max(0.05, haz.warningSec));
      ctx.strokeStyle = haz.color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(haz.x, haz.y + 2, haz.radius, 14, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = `${haz.color}33`;
      ctx.beginPath();
      ctx.ellipse(
        haz.x,
        haz.y + 2,
        Math.max(6, haz.radius * chargePct),
        Math.max(3, 14 * chargePct),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      if (haz.label) {
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(haz.label, haz.x, haz.y - 18);
      }
    } else {
      const burstAlpha = Math.max(0, 1 - (haz.elapsedSec - haz.warningSec) / Math.max(0.08, haz.activeSec));
      ctx.globalAlpha = burstAlpha;
      const beam = ctx.createLinearGradient(haz.x, haz.y - 155, haz.x, haz.y + 6);
      beam.addColorStop(0, 'rgba(255,255,255,0)');
      beam.addColorStop(0.5, `${haz.color}AA`);
      beam.addColorStop(1, '#FFFFFF');
      ctx.fillStyle = beam;
      ctx.fillRect(haz.x - haz.radius * 0.72, haz.y - 155, haz.radius * 1.44, 160);

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(haz.x, haz.y + 2, haz.radius, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 9c. Ambush Portal Spawn Warnings
  for (const portal of ambushPortals) {
    const prog = 1 - Math.max(0, portal.remainingSec) / Math.max(0.1, portal.maxSec);
    ctx.save();
    ctx.strokeStyle = portal.color;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = portal.color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(portal.x, GROUND_Y - 46, 22 + prog * 14, 52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `${portal.color}28`;
    ctx.fill();
    ctx.font = '900 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FCA5A5';
    ctx.fillText('AMBUSH!', portal.x, GROUND_Y - 108);
    ctx.restore();
  }

  // 10. Hit Sparks, Embers, Shockwave Rings
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha * (p.life / p.maxLife));
    if (p.kind === 'ring') {
      const radius = p.size * (1.2 + (1 - p.life / p.maxLife) * 3.5);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3 * (p.life / p.maxLife);
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = p.kind === 'spark' ? 10 : 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 11. Floating Damage / Status Numbers
  for (const ft of floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.4));
    ctx.font = `900 ${Math.round(17 * ft.scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#04060D';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  // 12. Room Transition Fade Overlay
  if (roomTransitionAlpha > 0.01) {
    ctx.fillStyle = `rgba(5, 6, 9, ${Math.min(0.94, roomTransitionAlpha)})`;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  }

  // Cinematic edge falloff and biome-coloured horizon bloom.
  const horizonGlow = ctx.createRadialGradient(ARENA_WIDTH * 0.5, GROUND_Y - 24, 35, ARENA_WIDTH * 0.5, GROUND_Y - 24, ARENA_WIDTH * 0.72);
  horizonGlow.addColorStop(0, 'rgba(255,255,255,0)');
  horizonGlow.addColorStop(0.72, 'rgba(0,0,0,0.08)');
  horizonGlow.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  ctx.restore();
}
