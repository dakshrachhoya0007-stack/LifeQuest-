import {
  ARENA_WIDTH,
  GROUND_Y,
  type ActiveAttackSpec,
  type FighterEntity,
  type ShadowHazardZone,
  type ShadowParticle,
  type ShadowProjectile,
} from './types';
import type { DungeonDifficultyTier } from '../../../types/game';
import { getDungeonDifficultyConfig, type DungeonDifficultyConfig } from '../../../data/shadowDungeonData';
import { combatAudio } from './combatAudio';

export interface EnemyAIStepContext {
  dt: number;
  player: FighterEntity;
  allEnemies: FighterEntity[];
  difficultyTier?: DungeonDifficultyTier;
  playerAttackStreak?: number;
  spawnProjectile: (proj: ShadowProjectile) => void;
  spawnParticle: (p: ShadowParticle) => void;
  spawnHazard?: (hazard: ShadowHazardZone) => void;
  onBossPhaseChange?: (boss: FighterEntity, newPhase: 2 | 3) => void;
}

export function getEnemyBasePoise(
  archetype: FighterEntity['archetype'],
  isBoss: boolean,
  isMiniBoss?: boolean
): number {
  if (isBoss) return 135;
  const miniMult = isMiniBoss ? 1.32 : 1;
  switch (archetype) {
    case 'heavy_brute':
      return Math.round(105 * miniMult);
    case 'elite_shadow':
      return Math.round(74 * miniMult);
    case 'defensive_guardian':
      return Math.round(68 * miniMult);
    case 'basic_warrior':
      return Math.round(42 * miniMult);
    case 'fast_assassin':
      return Math.round(30 * miniMult);
    case 'ranged_shadow':
      return Math.round(26 * miniMult);
    default:
      return 38;
  }
}

export function buildEnemyAttackSpec(
  enemy: FighterEntity,
  kind: 'light' | 'heavy' | 'special',
  diffCfg: DungeonDifficultyConfig,
  options?: { delayedFeint?: boolean }
): ActiveAttackSpec {
  const arch = enemy.archetype || 'basic_warrior';
  const phaseDmgMult = enemy.phase === 3 ? 1.26 : enemy.phase === 2 ? 1.14 : 1;
  const phaseSpeedMult = enemy.phase === 3 ? 0.82 : enemy.phase === 2 ? 0.91 : 1;
  const miniBossMult = enemy.isMiniBoss ? 1.12 : 1;
  const windupScale = diffCfg.windupTimeMult * phaseSpeedMult;
  const recoveryScale = diffCfg.recoveryTimeMult * phaseSpeedMult;

  if (kind === 'special') {
    const isBoss = arch === 'dungeon_boss';
    const isBrute = arch === 'heavy_brute';
    const delayed = Boolean(options?.delayedFeint);
    return {
      kind: 'special',
      animState: 'special_attack',
      startupSec: (delayed ? 0.68 : isBoss ? 0.48 : isBrute ? 0.46 : 0.38) * windupScale,
      activeSec: isBoss ? 0.2 : 0.17,
      recoverySec: (isBoss ? 0.72 : isBrute ? 0.66 : 0.5) * recoveryScale,
      reachPx: isBoss ? 174 : isBrute ? 142 : 132,
      heightPx: isBoss ? 124 : 98,
      yOffsetPx: -54,
      damageMult: (isBoss ? 1.65 : isBrute ? 1.5 : 1.4) * phaseDmgMult * miniBossMult,
      staminaCost: 0,
      knockbackX: isBoss ? 350 : 280,
      knockbackY: -195,
      staggerSec: 0.35,
      poiseDamage: isBoss ? 68 : 52,
      breaksGuard: true,
      isUnblockable: isBoss && enemy.phase >= 2,
      hasHyperArmor: true,
      isDelayedFeint: delayed,
      groundShockwave: isBrute || isBoss,
      aoeRadius: isBoss ? 154 : isBrute ? 128 : undefined,
      lungeVx: isBoss ? 275 : isBrute ? 175 : 225,
      trailColor: enemy.eyeHex,
    };
  }

  if (kind === 'heavy') {
    const isBoss = arch === 'dungeon_boss';
    const isBrute = arch === 'heavy_brute';
    const isGuardian = arch === 'defensive_guardian';
    const isElite = arch === 'elite_shadow';
    const delayed = Boolean(options?.delayedFeint);
    return {
      kind: 'heavy',
      animState: 'heavy_attack',
      startupSec: (delayed ? 0.58 : isBrute || isBoss ? 0.42 : isGuardian ? 0.34 : 0.32) * windupScale,
      activeSec: 0.15,
      recoverySec: (isBrute || isBoss ? 0.56 : 0.42) * recoveryScale,
      reachPx: isBoss ? 142 : isBrute ? 136 : isGuardian ? 118 : 112,
      heightPx: 92,
      yOffsetPx: -48,
      damageMult: (isBrute || isBoss ? 1.38 : 1.24) * phaseDmgMult * miniBossMult,
      staminaCost: 0,
      knockbackX: isBrute || isBoss ? 290 : 225,
      knockbackY: -130,
      staggerSec: 0.28,
      poiseDamage: isBrute || isBoss ? 50 : 38,
      breaksGuard: isBrute || isBoss || isGuardian || isElite,
      hasHyperArmor: isBrute || isBoss || isGuardian || isElite || Boolean(enemy.isMiniBoss),
      isDelayedFeint: delayed,
      lungeVx: isBoss ? 205 : isBrute ? 175 : isGuardian ? 185 : 180,
      trailColor: delayed ? '#F43F5E' : enemy.rimHex,
    };
  }

  const fast = arch === 'fast_assassin' || arch === 'elite_shadow';
  const isBoss = arch === 'dungeon_boss';
  return {
    kind: 'light_1',
    animState: 'light_attack',
    startupSec: (fast ? 0.2 : isBoss ? 0.24 : 0.26) * windupScale,
    activeSec: 0.13,
    recoverySec: (fast ? 0.26 : 0.32) * recoveryScale,
    reachPx: arch === 'defensive_guardian' ? 114 : fast ? 98 : isBoss ? 122 : 104,
    heightPx: 78,
    yOffsetPx: -46,
    damageMult: (fast ? 0.9 : isBoss ? 1.0 : 0.94) * phaseDmgMult * miniBossMult,
    staminaCost: 0,
    knockbackX: 145,
    knockbackY: -45,
    staggerSec: 0.16,
    poiseDamage: isBoss ? 24 : 16,
    breaksGuard: false,
    hasHyperArmor: isBoss || arch === 'heavy_brute' || Boolean(enemy.isMiniBoss),
    lungeVx: fast ? 230 : isBoss ? 185 : 155,
    trailColor: enemy.rimHex,
  };
}

function getBaseAttackCooldown(enemy: FighterEntity, diffCfg: DungeonDifficultyConfig): number {
  const arch = enemy.archetype || 'basic_warrior';
  const base =
    arch === 'dungeon_boss'
      ? enemy.phase === 3
        ? 0.9
        : enemy.phase === 2
        ? 1.08
        : 1.24
      : arch === 'fast_assassin'
      ? 1.18
      : arch === 'elite_shadow'
      ? 1.34
      : arch === 'heavy_brute'
      ? 1.62
      : arch === 'defensive_guardian'
      ? 1.4
      : arch === 'ranged_shadow'
      ? 1.85
      : 1.32;
  return Math.max(0.58, base / diffCfg.aiReactionSpeedMult);
}

function createWindupAttack(
  enemy: FighterEntity,
  atk: ActiveAttackSpec,
  windupSec: number,
  telegraph?: string,
  telegraphDur = 0.8,
  grantHyperArmor = true
): void {
  enemy.pendingEnemyAttack = atk;
  enemy.aiIntent = 'windup';
  enemy.stateTimer = Math.max(0.16, windupSec);
  enemy.hyperArmor =
    grantHyperArmor &&
    Boolean(atk.hasHyperArmor || enemy.isBoss || enemy.archetype === 'heavy_brute');
  if (telegraph) {
    enemy.telegraphText = telegraph;
    enemy.telegraphTimer = telegraphDur;
  }
  combatAudio.playTelegraph();
}

function executeImmediateAttack(
  enemy: FighterEntity,
  atk: ActiveAttackSpec,
  thinkAfterSec: number,
  diffCfg: DungeonDifficultyConfig,
  hyperArmor = false
): void {
  enemy.currentAttack = atk;
  enemy.attackElapsed = 0;
  enemy.attackHitIds.clear();
  enemy.currentAttackLanded = false;
  enemy.animState = atk.animState;
  enemy.animTime = 0;
  enemy.hyperArmor = hyperArmor || Boolean(atk.hasHyperArmor);
  enemy.vx = enemy.facing * atk.lungeVx;
  enemy.aiThinkTimer = Math.max(0.08, thinkAfterSec);
  if (enemy.comboStepRemaining <= 0) {
    enemy.attackCooldownTimer = getBaseAttackCooldown(enemy, diffCfg);
  }
  combatAudio.playSwing(atk.kind !== 'light_1');
}

function triggerEnemyDodge(
  enemy: FighterEntity,
  dir: 1 | -1,
  speed: number,
  cooldown: number
): void {
  enemy.animState = 'dodge';
  enemy.aiIntent = 'dodge';
  enemy.stateTimer = 0.22;
  enemy.iframeTimer = 0.17;
  enemy.dodgeCooldown = cooldown;
  enemy.hyperArmor = false;
  enemy.vx = dir * speed;
  combatAudio.playDodge();
}

export function stepEnemyAI(enemy: FighterEntity, ctx: EnemyAIStepContext): void {
  const {
    dt,
    player,
    allEnemies,
    difficultyTier = enemy.difficultyTier || 'normal',
    playerAttackStreak = 0,
    spawnProjectile,
    spawnParticle,
    spawnHazard,
    onBossPhaseChange,
  } = ctx;

  const diffCfg = getDungeonDifficultyConfig(difficultyTier);

  if (enemy.hp <= 0 || enemy.animState === 'death') {
    enemy.vx *= Math.pow(0.05, dt);
    return;
  }

  if (enemy.vulnerabilityTimer > 0) {
    enemy.vulnerabilityTimer = Math.max(0, enemy.vulnerabilityTimer - dt);
  }
  if (enemy.antiStunlockTimer > 0) {
    enemy.antiStunlockTimer = Math.max(0, enemy.antiStunlockTimer - dt);
  }
  if (enemy.attackCooldownTimer > 0) {
    enemy.attackCooldownTimer = Math.max(0, enemy.attackCooldownTimer - dt);
  }
  if (enemy.blockLockTimer > 0) {
    enemy.blockLockTimer = Math.max(0, enemy.blockLockTimer - dt);
  }
  if (enemy.phaseTransitionTimer > 0) {
    enemy.phaseTransitionTimer = Math.max(0, enemy.phaseTransitionTimer - dt);
  }

  // Smooth poise regeneration outside stagger
  if (enemy.poiseRegenDelay > 0) {
    enemy.poiseRegenDelay = Math.max(0, enemy.poiseRegenDelay - dt);
  } else if (enemy.animState !== 'stagger' && enemy.poiseHealth < enemy.maxPoise) {
    enemy.poiseHealth = Math.min(enemy.maxPoise, enemy.poiseHealth + enemy.maxPoise * 0.42 * dt);
  }

  // Drop-in entrance
  if (enemy.spawnDropTimer > 0) {
    enemy.spawnDropTimer = Math.max(0, enemy.spawnDropTimer - dt);
    return;
  }

  // Boss Phase 2 (<= 65% HP) & Phase 3 (<= 30% HP) with transition lock so Phase 2 cannot be skipped
  if (enemy.isBoss && enemy.phaseTransitionTimer <= 0) {
    if (enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.65) {
      enemy.phase = 2;
      enemy.phaseTransitionTimer = 0.7;
      enemy.maxPoise = Math.round(enemy.maxPoise * 1.18);
      enemy.poiseHealth = enemy.maxPoise;
      enemy.antiStunlockTimer = 1.0;
      enemy.currentAttack = null;
      enemy.pendingEnemyAttack = null;
      enemy.pendingLandingSlam = false;
      enemy.comboStepRemaining = 0;
      enemy.nextComboKind = null;
      enemy.aiIntent = 'idle';
      enemy.animState = 'special_attack';
      enemy.animTime = 0;
      enemy.aiThinkTimer = 0.25;
      enemy.attackCooldownTimer = 0.4;
      enemy.telegraphText = `PHASE 2 AWAKENED — ${enemy.name} unlocks Delayed Cleaves & Leap Slams!`;
      enemy.telegraphTimer = 2.4;
      enemy.speed = Math.round(enemy.speed * 1.14);
      enemy.specialCooldown = Math.min(enemy.specialCooldown, 0.55);
      combatAudio.playTelegraph();
      if (spawnHazard) {
        spawnHazard({
          id: `haz_phase2_${Date.now()}`,
          sourceId: enemy.id,
          x: enemy.x,
          y: GROUND_Y,
          radius: 138,
          damage: Math.round(enemy.atk * 1.05),
          warningSec: 0.9,
          elapsedSec: 0,
          activeSec: 0.25,
          detonated: false,
          breaksGuard: true,
          groundOnly: true,
          color: enemy.eyeHex,
          label: 'PHASE SURGE',
        });
      }
      for (let i = 0; i < 22; i++) {
        const ang = (Math.PI * 2 * i) / 22;
        spawnParticle({
          x: enemy.x,
          y: enemy.y - 54,
          vx: Math.cos(ang) * (160 + Math.random() * 140),
          vy: Math.sin(ang) * (120 + Math.random() * 120) - 40,
          size: 4 + Math.random() * 4,
          color: enemy.eyeHex,
          alpha: 1,
          life: 0.55,
          maxLife: 0.55,
          kind: 'ember',
        });
      }
      onBossPhaseChange?.(enemy, 2);
      return;
    } else if (
      enemy.phase === 2 &&
      diffCfg.bossMaxPhases >= 3 &&
      enemy.hp <= enemy.maxHp * 0.3
    ) {
      enemy.phase = 3;
      enemy.phaseTransitionTimer = 0.75;
      enemy.maxPoise = Math.round(enemy.maxPoise * 1.15);
      enemy.poiseHealth = enemy.maxPoise;
      enemy.antiStunlockTimer = 1.15;
      enemy.currentAttack = null;
      enemy.pendingEnemyAttack = null;
      enemy.pendingLandingSlam = false;
      enemy.comboStepRemaining = 0;
      enemy.nextComboKind = null;
      enemy.aiIntent = 'idle';
      enemy.animState = 'special_attack';
      enemy.animTime = 0;
      enemy.aiThinkTimer = 0.2;
      enemy.attackCooldownTimer = 0.35;
      enemy.telegraphText = `PHASE 3 ECLIPSE DESPERATION — ${enemy.name} unleashes Cataclysm!`;
      enemy.telegraphTimer = 2.6;
      enemy.speed = Math.round(enemy.speed * 1.12);
      enemy.specialCooldown = 0.35;
      combatAudio.playTelegraph();
      if (spawnHazard) {
        spawnHazard({
          id: `haz_phase3_${Date.now()}`,
          sourceId: enemy.id,
          x: enemy.x,
          y: GROUND_Y,
          radius: 165,
          damage: Math.round(enemy.atk * 1.24),
          warningSec: 0.92,
          elapsedSec: 0,
          activeSec: 0.28,
          detonated: false,
          breaksGuard: true,
          groundOnly: true,
          color: '#F43F5E',
          label: 'ECLIPSE ERUPTION',
        });
      }
      for (let i = 0; i < 30; i++) {
        const ang = (Math.PI * 2 * i) / 30;
        spawnParticle({
          x: enemy.x,
          y: enemy.y - 56,
          vx: Math.cos(ang) * (190 + Math.random() * 170),
          vy: Math.sin(ang) * (150 + Math.random() * 150) - 50,
          size: 5 + Math.random() * 4,
          color: '#F43F5E',
          alpha: 1,
          life: 0.65,
          maxLife: 0.65,
          kind: 'ember',
        });
      }
      onBossPhaseChange?.(enemy, 3);
      return;
    }
  }

  if (enemy.phaseTransitionTimer > 0) {
    enemy.vx *= Math.pow(0.05, dt);
    return;
  }

  if (enemy.telegraphTimer > 0) {
    enemy.telegraphTimer = Math.max(0, enemy.telegraphTimer - dt);
    if (enemy.telegraphTimer <= 0) {
      enemy.telegraphText = null;
    }
  }

  // Hurt / stagger / dodge lockouts
  if (enemy.animState === 'hurt' || enemy.animState === 'stagger') {
    enemy.stateTimer -= dt;
    enemy.vx *= Math.pow(0.06, dt);
    if (enemy.stateTimer <= 0) {
      enemy.animState = 'idle';
      enemy.hyperArmor = false;
      enemy.aiThinkTimer = 0.04;
      // Anti-stunlock escape / guard / counter-slash after 2 hits
      if (enemy.consecutiveHurtHits >= 2) {
        enemy.consecutiveHurtHits = 0;
        enemy.antiStunlockTimer = 1.05;
        if (
          (enemy.archetype === 'fast_assassin' ||
            enemy.archetype === 'ranged_shadow' ||
            enemy.archetype === 'elite_shadow') &&
          enemy.dodgeCooldown <= 0
        ) {
          const dir = (
            enemy.archetype === 'fast_assassin' ? enemy.facing : enemy.x >= player.x ? 1 : -1
          ) as 1 | -1;
          triggerEnemyDodge(enemy, dir, 490, 1.35);
          return;
        }
        if (
          enemy.archetype === 'defensive_guardian' ||
          enemy.archetype === 'elite_shadow' ||
          enemy.archetype === 'basic_warrior' ||
          enemy.isBoss
        ) {
          enemy.aiIntent = 'block';
          enemy.lastBlockedHits = 0;
          enemy.stateTimer = 0.42;
          enemy.blockLockTimer = 0.24;
          enemy.animState = 'block';
          return;
        }
      }
    }
    return;
  }

  if (enemy.animState === 'dodge') {
    enemy.stateTimer -= dt;
    if (enemy.stateTimer <= 0) {
      enemy.animState = 'idle';
      enemy.aiIntent = 'idle';
      enemy.vx = 0;
      enemy.aiThinkTimer = 0.04;
    }
    return;
  }

  // Active melee attack is stepped by combatSimulation.ts
  if (enemy.currentAttack) {
    return;
  }

  // Wait while airborne Leap Slam completes
  if (enemy.pendingLandingSlam && enemy.y < GROUND_Y - 1) {
    return;
  }

  // Chained combo follow-up after previous swing finishes
  if (enemy.comboStepRemaining > 0 && enemy.nextComboKind) {
    const dx = player.x - enemy.x;
    const absDx = Math.abs(dx);
    enemy.facing = dx >= 0 ? 1 : -1;
    if (absDx <= 178) {
      const nextKind = enemy.nextComboKind;
      enemy.comboStepRemaining -= 1;
      const isBossP3Final = enemy.isBoss && enemy.phase === 3 && enemy.comboStepRemaining === 0;
      enemy.nextComboKind =
        enemy.comboStepRemaining > 0
          ? isBossP3Final
            ? 'special'
            : enemy.phase >= 2
            ? 'heavy'
            : 'light'
          : null;
      const useDelay = enemy.isBoss && enemy.phase >= 2 && nextKind === 'heavy';
      const comboAtk = buildEnemyAttackSpec(enemy, nextKind, diffCfg, { delayedFeint: useDelay });
      if (nextKind === 'heavy' || nextKind === 'special') {
        createWindupAttack(
          enemy,
          comboAtk,
          comboAtk.startupSec * 0.85,
          enemy.isBoss
            ? useDelay
              ? `${enemy.name} pauses overhead — DELAYED CLEAVE!`
              : `${enemy.name} chains a Combo Finisher!`
            : undefined,
          0.7,
          true
        );
      } else {
        executeImmediateAttack(
          enemy,
          comboAtk,
          0.16 / diffCfg.aiReactionSpeedMult,
          diffCfg,
          enemy.isBoss || enemy.archetype === 'heavy_brute'
        );
      }
      return;
    } else {
      enemy.comboStepRemaining = 0;
      enemy.nextComboKind = null;
    }
  }

  // Telegraphed Windup before Heavy / Special / Ranged / AoE
  if (enemy.aiIntent === 'windup' && enemy.pendingEnemyAttack) {
    enemy.stateTimer -= dt;
    enemy.vx *= Math.pow(0.08, dt);
    // Lock facing slightly earlier on delayed feints so clean cross-up dodges evade behind
    if (!enemy.pendingEnemyAttack.isDelayedFeint || enemy.stateTimer > 0.24) {
      enemy.facing = player.x >= enemy.x ? 1 : -1;
    }
    if (Math.random() < 0.55) {
      spawnParticle({
        x: enemy.x + (Math.random() - 0.5) * 48,
        y: enemy.y - 45 + (Math.random() - 0.5) * 42,
        vx: (Math.random() - 0.5) * 35,
        vy: -55 - Math.random() * 65,
        size: 3.4,
        color: enemy.pendingEnemyAttack.isUnblockable ? '#F43F5E' : enemy.eyeHex,
        alpha: 0.95,
        life: 0.28,
        maxLife: 0.28,
        kind: 'spark',
      });
    }
    if (enemy.stateTimer <= 0) {
      const atk = enemy.pendingEnemyAttack;
      const arch = enemy.archetype || 'basic_warrior';
      enemy.pendingEnemyAttack = null;

      // Ranged Shadow telegraphed cast release
      if (arch === 'ranged_shadow' && atk.kind !== 'heavy') {
        const boltSpeed =
          395 + (difficultyTier === 'hell' ? 85 : difficultyTier === 'nightmare' ? 55 : 20);
        const boltCount = difficultyTier === 'hell' || difficultyTier === 'nightmare' ? 2 : 1;
        for (let b = 0; b < boltCount; b++) {
          spawnProjectile({
            id: `proj_${Date.now()}_${b}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            ownerIsPlayer: false,
            x: enemy.x + enemy.facing * 34,
            y: enemy.y - (50 + b * 22),
            vx: enemy.facing * (boltSpeed - b * 40),
            vy: b === 1 ? 12 : 0,
            radius: 12,
            damage: Math.round(enemy.atk * 1.12),
            color: enemy.rimHex,
            coreColor: enemy.eyeHex,
            breaksGuard: difficultyTier === 'hell' && b === 1,
            isUnblockable: difficultyTier === 'hell' && b === 1,
            life: 2.5,
            trail: [],
          });
        }
        // Rift Channeler punishes stationary or turtling players with a periodic Void Rift
        if (
          spawnHazard &&
          enemy.aiPatternIndex % 2 === 0 &&
          (player.animState === 'block' || Math.abs(player.vx) < 25)
        ) {
          spawnHazard({
            id: `haz_rift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            x: Math.max(70, Math.min(ARENA_WIDTH - 70, player.x)),
            y: GROUND_Y,
            radius: 58,
            damage: Math.round(enemy.atk * 1.18),
            warningSec: Math.max(0.88, 1.25 * diffCfg.windupTimeMult),
            elapsedSec: 0,
            activeSec: 0.26,
            detonated: false,
            breaksGuard: true,
            groundOnly: true,
            color: enemy.rimHex,
            label: 'VOID RIFT',
          });
        }
        combatAudio.playSpecial();
        enemy.aiIntent = 'strafe';
        enemy.animState = 'special_attack';
        enemy.stateTimer = 0.22;
        enemy.hyperArmor = false;
        enemy.attackCooldownTimer = getBaseAttackCooldown(enemy, diffCfg);
        enemy.aiThinkTimer = 0.45 / diffCfg.aiReactionSpeedMult;
        return;
      }

      const releaseAtk: ActiveAttackSpec = {
        ...atk,
        startupSec: 0.07,
      };
      enemy.aiIntent = 'attack';
      enemy.currentAttack = releaseAtk;
      enemy.attackElapsed = 0;
      enemy.attackHitIds.clear();
      enemy.currentAttackLanded = false;
      enemy.animState = releaseAtk.animState;
      enemy.animTime = 0;
      enemy.hyperArmor = Boolean(
        releaseAtk.hasHyperArmor || arch === 'heavy_brute' || enemy.isBoss || enemy.isMiniBoss
      );
      enemy.vx = enemy.facing * releaseAtk.lungeVx;
      if (enemy.comboStepRemaining <= 0) {
        enemy.attackCooldownTimer = getBaseAttackCooldown(enemy, diffCfg);
      }
      enemy.aiThinkTimer = 0.24 / diffCfg.aiReactionSpeedMult;
      combatAudio.playSwing(releaseAtk.kind !== 'light_1');

      // Ground Shockwave AoE Hazard on Brute / Boss slam (spaced clearly after melee swing)
      if (atk.groundShockwave && spawnHazard) {
        const slamX = Math.max(85, Math.min(ARENA_WIDTH - 85, enemy.x + enemy.facing * 92));
        spawnHazard({
          id: `haz_slam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sourceId: enemy.id,
          x: slamX,
          y: GROUND_Y,
          radius: enemy.isBoss ? 128 : Math.min(112, atk.aoeRadius || 112),
          damage: Math.round(enemy.atk * (enemy.isBoss ? 1.32 : 1.24)),
          warningSec: 0.96,
          elapsedSec: 0,
          activeSec: 0.25,
          detonated: false,
          breaksGuard: true,
          groundOnly: true,
          color: enemy.eyeHex,
          label: 'SHOCKWAVE',
        });
      }

      // Boss or Elite Special fires projectile waves when not overlapping point-blank melee+shockwave
      if (
        atk.kind === 'special' &&
        (enemy.isBoss || arch === 'elite_shadow') &&
        (!atk.groundShockwave || Math.abs(player.x - enemy.x) > 145)
      ) {
        const waveCount =
          enemy.isBoss && enemy.phase === 3 ? 2 : enemy.isBoss && enemy.phase === 2 ? 2 : 1;
        for (let w = 0; w < waveCount; w++) {
          spawnProjectile({
            id: `proj_${Date.now()}_${w}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            ownerIsPlayer: false,
            x: enemy.x + enemy.facing * 44,
            y: enemy.y - (50 + w * 28),
            vx: enemy.facing * ((enemy.phase >= 2 ? 430 : 370) - w * 40),
            vy: 0,
            radius: enemy.isBoss ? 15 : 13,
            damage: Math.round(enemy.atk * (enemy.phase === 3 ? 1.2 : 1.1)),
            color: enemy.rimHex,
            coreColor: enemy.eyeHex,
            breaksGuard: enemy.phase === 3 && w === 0,
            isUnblockable: enemy.isBoss && enemy.phase === 3 && w === 0,
            life: 2.3,
            trail: [],
          });
        }
        combatAudio.playSpecial();
      }
    }
    return;
  }

  // Active guard state for Guardian / Elite / Boss / Vanguard
  if (enemy.aiIntent === 'block') {
    enemy.stateTimer -= dt;
    enemy.vx *= Math.pow(0.1, dt);
    if (enemy.blockLockTimer <= 0) {
      enemy.facing = player.x >= enemy.x ? 1 : -1;
    }
    enemy.animState = 'block';

    // Immediate Shield Bash Riposte if player hits their shield!
    if (enemy.lastBlockedHits >= 1 && Math.abs(player.x - enemy.x) <= 135) {
      enemy.lastBlockedHits = 0;
      const riposte = buildEnemyAttackSpec(enemy, 'heavy', diffCfg);
      riposte.startupSec *= 0.85;
      createWindupAttack(
        enemy,
        riposte,
        0.44 * diffCfg.windupTimeMult,
        `${enemy.name} triggers a Shield Riposte!`,
        0.75,
        true
      );
      return;
    }

    if (enemy.stateTimer <= 0) {
      enemy.aiIntent = 'idle';
      enemy.animState = 'idle';
      enemy.aiThinkTimer = 0.08 / diffCfg.aiReactionSpeedMult;
    }
    return;
  }

  const dx = player.x - enemy.x;
  const absDx = Math.abs(dx);
  enemy.facing = dx >= 0 ? 1 : -1;

  // Squad coordination awareness (prevent unavoidable multi-enemy dogpiles on Normal/Hard)
  const activeMeleeAttackers = allEnemies.filter(
    other =>
      other.id !== enemy.id &&
      other.hp > 0 &&
      other.archetype !== 'ranged_shadow' &&
      (other.currentAttack !== null || other.aiIntent === 'windup')
  ).length;
  const activeTotalAttackers = allEnemies.filter(
    other =>
      other.id !== enemy.id &&
      other.hp > 0 &&
      (other.currentAttack !== null || other.aiIntent === 'windup')
  ).length;
  const hasAliveMiniBoss = allEnemies.some(other => other.hp > 0 && other.isMiniBoss);
  const maxConcurrentMelee =
    difficultyTier === 'normal'
      ? 1
      : difficultyTier === 'hard'
      ? hasAliveMiniBoss
        ? 1
        : 2
      : 2;
  const arch = enemy.archetype || 'basic_warrior';
  const maxConcurrentTotal =
    difficultyTier === 'normal'
      ? 1
      : difficultyTier === 'hard'
      ? hasAliveMiniBoss
        ? 1
        : 2
      : 3;
  const slotAvailable =
    arch === 'ranged_shadow'
      ? activeTotalAttackers < maxConcurrentTotal
      : activeMeleeAttackers < maxConcurrentMelee && activeTotalAttackers < maxConcurrentTotal;
  const canAttackNow = enemy.attackCooldownTimer <= 0 && slotAvailable;

  enemy.aiThinkTimer -= dt;

  if (enemy.aiThinkTimer <= 0) {
    const playerAttacking = Boolean(player.currentAttack);
    const playerBlocking = player.animState === 'block';
    const playerRecovering =
      player.currentAttack !== null &&
      player.attackElapsed > player.currentAttack.startupSec + player.currentAttack.activeSec;
    const isLightSpamming = playerAttackStreak >= 2;
    const roll = Math.random();
    const thinkScale = 1 / diffCfg.aiReactionSpeedMult;
    enemy.aiPatternIndex = (enemy.aiPatternIndex + 1) % 6;

    // 1. RANGED SHADOW (Rift Channeler)
    if (arch === 'ranged_shadow') {
      if (absDx < 195 && roll < 0.85) {
        if (roll < 0.56 * diffCfg.dodgeChanceMult && enemy.dodgeCooldown <= 0) {
          triggerEnemyDodge(
            enemy,
            (-enemy.facing as 1 | -1),
            475,
            1.45 / diffCfg.aiReactionSpeedMult
          );
          return;
        }
        enemy.aiIntent = 'retreat';
        enemy.aiThinkTimer = 0.24 * thinkScale;
      } else if (absDx >= 165 && enemy.specialCooldown <= 0 && canAttackNow) {
        enemy.specialCooldown = Math.max(
          1.15,
          1.9 - diffCfg.aggression * 0.65 + Math.random() * 0.35
        );
        const castSpec = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        createWindupAttack(
          enemy,
          castSpec,
          0.34 * diffCfg.windupTimeMult,
          absDx < 320 ? `${enemy.name} weaves a Rift Bolt!` : undefined,
          0.55,
          false
        );
        return;
      } else {
        enemy.aiIntent = absDx > 420 ? 'approach' : 'strafe';
        enemy.aiThinkTimer = 0.18 * thinkScale;
      }
    }
    // 2. DEFENSIVE GUARDIAN & ELITE DUELIST
    else if (arch === 'defensive_guardian' || arch === 'elite_shadow') {
      if (
        playerAttacking &&
        absDx < 152 &&
        roll <
          (arch === 'defensive_guardian' ? 0.66 : 0.48) *
            diffCfg.blockChanceMult *
            (isLightSpamming ? 1.4 : 1)
      ) {
        enemy.aiIntent = 'block';
        enemy.lastBlockedHits = 0;
        enemy.stateTimer = 0.58 + Math.random() * 0.26;
        enemy.blockLockTimer = 0.32;
        enemy.animState = 'block';
        return;
      }

      if (
        arch === 'elite_shadow' &&
        playerAttacking &&
        absDx < 150 &&
        enemy.dodgeCooldown <= 0 &&
        roll < 0.5 * diffCfg.dodgeChanceMult
      ) {
        const flankDir = (isLightSpamming || roll < 0.4 ? enemy.facing : -enemy.facing) as 1 | -1;
        triggerEnemyDodge(enemy, flankDir, 505, 1.35 * thinkScale);
        return;
      }

      // Punish player blocking with Guard-Breaker
      if (playerBlocking && absDx <= 136 && canAttackNow && enemy.specialCooldown <= 0) {
        enemy.specialCooldown = 2.6 * thinkScale;
        const breaker = buildEnemyAttackSpec(enemy, 'heavy', diffCfg);
        createWindupAttack(
          enemy,
          breaker,
          breaker.startupSec,
          `${enemy.name} winds up a Guard-Breaker!`,
          0.75,
          true
        );
        return;
      }

      if (absDx <= 116 && canAttackNow) {
        if (
          (roll < 0.44 * diffCfg.aggression || playerRecovering) &&
          enemy.specialCooldown <= 0
        ) {
          enemy.specialCooldown = 2.8 * thinkScale;
          const kind = arch === 'elite_shadow' && enemy.isMiniBoss ? 'special' : 'heavy';
          const atk = buildEnemyAttackSpec(enemy, kind, diffCfg);
          createWindupAttack(
            enemy,
            atk,
            atk.startupSec,
            `${enemy.name} charges a ${kind === 'special' ? 'Eclipse Crescent' : 'Piercing Thrust'}!`,
            0.78,
            true
          );
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        if (Math.random() < diffCfg.comboChance) {
          enemy.comboStepRemaining = arch === 'elite_shadow' ? 2 : 1;
          enemy.nextComboKind =
            arch === 'elite_shadow' && Math.random() < 0.55 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, 0.26 * thinkScale, diffCfg, Boolean(enemy.isMiniBoss));
        return;
      }

      if (!slotAvailable && absDx < 180) {
        enemy.aiIntent = 'strafe';
        enemy.aiThinkTimer = 0.16 * thinkScale;
      } else {
        enemy.aiIntent = 'approach';
        enemy.aiThinkTimer = 0.14 * thinkScale;
      }
    }
    // 3. FAST ASSASSIN (Agile Flanker — crosses behind player!)
    else if (arch === 'fast_assassin') {
      if (
        playerAttacking &&
        absDx < 142 &&
        enemy.dodgeCooldown <= 0 &&
        roll < 0.62 * diffCfg.dodgeChanceMult * (isLightSpamming ? 1.35 : 1)
      ) {
        // Cross-up behind player!
        const dir = (roll < 0.62 ? enemy.facing : -enemy.facing) as 1 | -1;
        triggerEnemyDodge(enemy, dir, 580, 1.25 * thinkScale);
        return;
      }

      if (absDx <= 96 && canAttackNow) {
        const useHeavy = playerBlocking || roll < 0.34 * diffCfg.aggression;
        const atk = buildEnemyAttackSpec(enemy, useHeavy ? 'heavy' : 'light', diffCfg);
        if (!useHeavy && Math.random() < diffCfg.comboChance) {
          enemy.comboStepRemaining =
            difficultyTier === 'hell' || difficultyTier === 'nightmare' ? 2 : 1;
          enemy.nextComboKind = Math.random() < 0.45 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, 0.22 * thinkScale, diffCfg, false);
        return;
      }

      if (absDx > 130 && absDx < 320 && roll < 0.52 * diffCfg.aggression && enemy.dodgeCooldown <= 0) {
        triggerEnemyDodge(enemy, enemy.facing, 565, 1.35 * thinkScale);
        return;
      }

      enemy.aiIntent = !slotAvailable && absDx < 155 ? 'strafe' : 'approach';
      enemy.aiThinkTimer = 0.12 * thinkScale;
    }
    // 4. HEAVY BRUTE (Obsidian Brute — AoE Slam + Poise + Clear Punish Window)
    else if (arch === 'heavy_brute') {
      if (absDx <= 126 && canAttackNow) {
        if (enemy.specialCooldown <= 0 && (roll < 0.5 || playerBlocking)) {
          enemy.specialCooldown = 3.6 * thinkScale;
          const slam = buildEnemyAttackSpec(enemy, 'special', diffCfg);
          createWindupAttack(
            enemy,
            slam,
            slam.startupSec,
            `${enemy.name} raises both fists — Obsidian Ground Slam (JUMP or DODGE)!`,
            0.92,
            true
          );
          return;
        }
        if (roll < 0.66) {
          const cleave = buildEnemyAttackSpec(enemy, 'heavy', diffCfg);
          createWindupAttack(
            enemy,
            cleave,
            cleave.startupSec,
            `${enemy.name} winds up an Obsidian Crusher!`,
            0.72,
            true
          );
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        executeImmediateAttack(enemy, atk, 0.34 * thinkScale, diffCfg, true);
        return;
      }
      enemy.aiIntent = !slotAvailable && absDx < 170 ? 'strafe' : 'approach';
      enemy.aiThinkTimer = 0.16 * thinkScale;
    }
    // 5. DUNGEON BOSS (3-Phase Adaptive Sovereign)
    else if (arch === 'dungeon_boss') {
      const p2 = enemy.phase >= 2;
      const p3 = enemy.phase === 3;

      // Punish light-spamming, heavy-spamming, or reckless pressure with reactive guard + riposte or counter-step
      const playerHeavyWinding =
        player.currentAttack?.kind === 'heavy' &&
        player.attackElapsed < player.currentAttack.startupSec;
      const bossCounterChance =
        isLightSpamming || playerHeavyWinding
          ? 0.74
          : (p3 ? 0.56 : p2 ? 0.46 : 0.38) * diffCfg.blockChanceMult;
      if (playerAttacking && absDx < 162 && roll < bossCounterChance) {
        if (enemy.dodgeCooldown <= 0 && (isLightSpamming || playerHeavyWinding) && Math.random() < 0.44) {
          triggerEnemyDodge(enemy, (-enemy.facing as 1 | -1), 505, 1.35 * thinkScale);
        } else {
          enemy.aiIntent = 'block';
          enemy.lastBlockedHits = 0;
          enemy.stateTimer = 0.52;
          enemy.blockLockTimer = 0.28;
          enemy.animState = 'block';
        }
        return;
      }

      // Phase-specific Special Cataclysm + Arena Hazard
      if (
        enemy.attackCooldownTimer <= 0 &&
        enemy.specialCooldown <= 0 &&
        absDx <= 330 &&
        roll < (p3 ? 0.66 : p2 ? 0.55 : 0.44)
      ) {
        enemy.specialCooldown = (p3 ? 2.9 : p2 ? 3.6 : 4.4) * thinkScale;
        const useDelayed = p2 && enemy.aiPatternIndex % 2 === 1;
        const specAtk = buildEnemyAttackSpec(enemy, 'special', diffCfg, {
          delayedFeint: useDelayed,
        });

        if (p2 && spawnHazard && absDx > 165) {
          spawnHazard({
            id: `haz_boss_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            x: Math.max(80, Math.min(ARENA_WIDTH - 80, player.x)),
            y: GROUND_Y,
            radius: p3 ? 76 : 64,
            damage: Math.round(enemy.atk * (p3 ? 1.36 : 1.2)),
            warningSec: Math.max(0.92, 1.24 * diffCfg.windupTimeMult),
            elapsedSec: 0,
            activeSec: 0.28,
            detonated: false,
            breaksGuard: true,
            groundOnly: true,
            color: p3 ? '#F43F5E' : enemy.eyeHex,
            label: p3 ? 'CATACLYSM' : 'RIFT ERUPTION',
          });
        }

        createWindupAttack(
          enemy,
          specAtk,
          specAtk.startupSec,
          p3
            ? `${enemy.name} unleashes Phase 3 Cataclysm — JUMP or DODGE!`
            : useDelayed
            ? `${enemy.name} delays an Unblockable Overhead — Wait, then DODGE!`
            : `${enemy.name} channels a Signature Strike — Dodge or Jump!`,
          1.0,
          true
        );
        return;
      }

      // Close-range melee & phase-scaled boss combos
      if (absDx <= 132 && enemy.attackCooldownTimer <= 0) {
        if (playerBlocking || roll < (p3 ? 0.56 : 0.46)) {
          const useDelayed = p2 && Math.random() < 0.5;
          const hvy = buildEnemyAttackSpec(enemy, 'heavy', diffCfg, { delayedFeint: useDelayed });
          createWindupAttack(
            enemy,
            hvy,
            hvy.startupSec,
            useDelayed
              ? `${enemy.name} suspends a Delayed Heavy Cleave!`
              : `${enemy.name} prepares a Guard-Crushing Cleave!`,
            0.7,
            true
          );
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        if (Math.random() < Math.min(0.92, diffCfg.comboChance + (p2 ? 0.22 : 0))) {
          enemy.comboStepRemaining = p3 ? 2 : 1;
          enemy.nextComboKind = p2 && Math.random() < 0.62 ? 'heavy' : 'light';
        }
        executeImmediateAttack(
          enemy,
          atk,
          (p3 ? 0.18 : p2 ? 0.24 : 0.3) * thinkScale,
          diffCfg,
          true
        );
        return;
      }

      // Phase 2+ Leap Slam / Gap-closer when player camps at range
      if (absDx > 220 && enemy.dodgeCooldown <= 0 && roll < (p2 ? 0.68 : 0.48)) {
        enemy.dodgeCooldown = (p3 ? 1.55 : 2.1) * thinkScale;
        enemy.vx = enemy.facing * (p3 ? 470 : 410);
        if (enemy.y >= GROUND_Y - 1) {
          enemy.vy = -480;
          enemy.animState = 'jump';
          enemy.pendingLandingSlam = p2;
          if (p2) {
            enemy.telegraphText = `${enemy.name} leaps skyward — LEAP SLAM INCOMING!`;
            enemy.telegraphTimer = 0.85;
            combatAudio.playTelegraph();
          }
        }
        enemy.aiThinkTimer = 0.26 * thinkScale;
        return;
      }

      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.13 * thinkScale;
    }
    // 6. BASIC WARRIOR (Shadow Vanguard — aggressive melee + 2-hit combos + anti-mash guard)
    else {
      if (
        playerAttacking &&
        absDx < 132 &&
        (difficultyTier !== 'normal' || isLightSpamming) &&
        roll < (isLightSpamming ? 0.68 : 0.44 * diffCfg.blockChanceMult)
      ) {
        enemy.aiIntent = 'block';
        enemy.lastBlockedHits = 0;
        enemy.stateTimer = 0.46;
        enemy.blockLockTimer = 0.25;
        enemy.animState = 'block';
        return;
      }
      if (absDx <= 102 && canAttackNow) {
        const heavyChoice =
          playerBlocking || playerRecovering || isLightSpamming || roll < 0.38 * diffCfg.aggression;
        const atk = buildEnemyAttackSpec(enemy, heavyChoice ? 'heavy' : 'light', diffCfg);
        if (heavyChoice) {
          // Give the player a readable response window instead of an unannounced
          // heavy hit. This is especially important on mobile, where animation
          // details are harder to read than the telegraph banner.
          createWindupAttack(
            enemy,
            atk,
            atk.startupSec,
            `${enemy.name} winds up a heavy strike — BLOCK or DODGE!`,
            0.62,
            isLightSpamming
          );
          return;
        }
        if (Math.random() < diffCfg.comboChance * 0.92) {
          enemy.comboStepRemaining = 1;
          enemy.nextComboKind = Math.random() < 0.35 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, 0.26 * thinkScale, diffCfg, false);
        return;
      }
      if (!slotAvailable && absDx < 170) {
        enemy.aiIntent = 'strafe';
        enemy.aiThinkTimer = 0.16 * thinkScale;
      } else {
        enemy.aiIntent = 'approach';
        enemy.aiThinkTimer = 0.13 * thinkScale;
      }
    }
  }

  // Movement intent execution
  if (enemy.y >= GROUND_Y - 1) {
    if (enemy.aiIntent === 'approach') {
      enemy.vx = enemy.facing * enemy.speed;
      enemy.animState = enemy.speed >= 230 ? 'run' : 'walk';
    } else if (enemy.aiIntent === 'retreat') {
      enemy.vx = -enemy.facing * enemy.speed * 0.96;
      enemy.animState = 'walk';
      if (enemy.x < 85 || enemy.x > ARENA_WIDTH - 85) {
        enemy.vx = -enemy.vx;
      }
    } else if (enemy.aiIntent === 'strafe') {
      // Flankers attempt to orbit to the opposite side of the player if crowded
      const orbitDir = Math.sin(enemy.animTime * 2.8 + enemy.aiPatternIndex) >= 0 ? 1 : -1;
      enemy.vx = orbitDir * enemy.speed * 0.72;
      enemy.animState = 'walk';
      if (enemy.x < 70 || enemy.x > ARENA_WIDTH - 70) {
        enemy.vx = -enemy.vx;
      }
    } else {
      enemy.vx *= Math.pow(0.08, dt);
      if (Math.abs(enemy.vx) < 12) enemy.animState = 'idle';
    }
  }
}
