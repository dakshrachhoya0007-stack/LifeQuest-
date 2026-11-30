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

export function getEnemyBasePoise(archetype: FighterEntity['archetype'], isBoss: boolean, isMiniBoss?: boolean): number {
  if (isBoss) return 115;
  const miniMult = isMiniBoss ? 1.35 : 1;
  switch (archetype) {
    case 'heavy_brute':
      return Math.round(92 * miniMult);
    case 'elite_shadow':
      return Math.round(64 * miniMult);
    case 'defensive_guardian':
      return Math.round(58 * miniMult);
    case 'basic_warrior':
      return Math.round(36 * miniMult);
    case 'fast_assassin':
      return Math.round(24 * miniMult);
    case 'ranged_shadow':
      return Math.round(22 * miniMult);
    default:
      return 34;
  }
}

export function buildEnemyAttackSpec(
  enemy: FighterEntity,
  kind: 'light' | 'heavy' | 'special',
  diffCfg: DungeonDifficultyConfig,
  options?: { delayedFeint?: boolean }
): ActiveAttackSpec {
  const arch = enemy.archetype || 'basic_warrior';
  const phaseDmgMult = enemy.phase === 3 ? 1.28 : enemy.phase === 2 ? 1.15 : 1;
  const phaseSpeedMult = enemy.phase === 3 ? 0.8 : enemy.phase === 2 ? 0.9 : 1;
  const miniBossMult = enemy.isMiniBoss ? 1.14 : 1;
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
      activeSec: isBoss ? 0.22 : 0.18,
      recoverySec: (isBoss ? 0.62 : isBrute ? 0.56 : 0.42) * recoveryScale,
      reachPx: isBoss ? 168 : isBrute ? 138 : 124,
      heightPx: isBoss ? 124 : 98,
      yOffsetPx: -54,
      damageMult: (isBoss ? 1.75 : isBrute ? 1.58 : 1.46) * phaseDmgMult * miniBossMult,
      staminaCost: 0,
      knockbackX: isBoss ? 380 : 300,
      knockbackY: -225,
      staggerSec: 0.42,
      poiseDamage: isBoss ? 72 : 55,
      breaksGuard: true,
      isUnblockable: isBoss && enemy.phase >= 2,
      hasHyperArmor: true,
      isDelayedFeint: delayed,
      groundShockwave: isBrute || isBoss,
      aoeRadius: isBoss ? 156 : isBrute ? 126 : undefined,
      lungeVx: isBoss ? 255 : isBrute ? 150 : 205,
      trailColor: enemy.eyeHex,
    };
  }

  if (kind === 'heavy') {
    const isBrute = arch === 'heavy_brute' || arch === 'dungeon_boss';
    const isGuardian = arch === 'defensive_guardian';
    const delayed = Boolean(options?.delayedFeint);
    return {
      kind: 'heavy',
      animState: 'heavy_attack',
      startupSec: (delayed ? 0.58 : isBrute ? 0.38 : isGuardian ? 0.28 : 0.28) * windupScale,
      activeSec: 0.16,
      recoverySec: (isBrute ? 0.48 : 0.36) * recoveryScale,
      reachPx: isBrute ? 132 : isGuardian ? 112 : 102,
      heightPx: 92,
      yOffsetPx: -48,
      damageMult: (isBrute ? 1.44 : 1.28) * phaseDmgMult * miniBossMult,
      staminaCost: 0,
      knockbackX: isBrute ? 320 : 240,
      knockbackY: -150,
      staggerSec: 0.32,
      poiseDamage: isBrute ? 52 : 38,
      breaksGuard: isBrute || isGuardian || arch === 'elite_shadow' || arch === 'dungeon_boss',
      hasHyperArmor: isBrute || isGuardian || arch === 'elite_shadow' || Boolean(enemy.isMiniBoss),
      isDelayedFeint: delayed,
      lungeVx: isBrute ? 155 : isGuardian ? 175 : 165,
      trailColor: delayed ? '#F43F5E' : enemy.rimHex,
    };
  }

  const fast = arch === 'fast_assassin' || arch === 'elite_shadow';
  const isBoss = arch === 'dungeon_boss';
  return {
    kind: 'light_1',
    animState: 'light_attack',
    startupSec: (fast ? 0.12 : isBoss ? 0.16 : 0.18) * windupScale,
    activeSec: 0.13,
    recoverySec: (fast ? 0.17 : 0.23) * recoveryScale,
    reachPx: arch === 'defensive_guardian' ? 110 : fast ? 88 : isBoss ? 112 : 96,
    heightPx: 76,
    yOffsetPx: -46,
    damageMult: (fast ? 0.94 : isBoss ? 1.04 : 0.96) * phaseDmgMult * miniBossMult,
    staminaCost: 0,
    knockbackX: 155,
    knockbackY: -55,
    staggerSec: 0.18,
    poiseDamage: isBoss ? 26 : 18,
    breaksGuard: false,
    hasHyperArmor: isBoss && enemy.phase >= 2,
    lungeVx: fast ? 210 : isBoss ? 150 : 120,
    trailColor: enemy.rimHex,
  };
}

function createWindupAttack(
  enemy: FighterEntity,
  atk: ActiveAttackSpec,
  windupSec: number,
  telegraph?: string,
  telegraphDur = 0.85,
  grantHyperArmor = true
): void {
  enemy.pendingEnemyAttack = atk;
  enemy.aiIntent = 'windup';
  enemy.stateTimer = Math.max(0.16, windupSec);
  enemy.hyperArmor = grantHyperArmor && Boolean(atk.hasHyperArmor || enemy.isBoss || enemy.archetype === 'heavy_brute');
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
  hyperArmor = false
): void {
  enemy.currentAttack = atk;
  enemy.attackElapsed = 0;
  enemy.attackHitIds.clear();
  enemy.animState = atk.animState;
  enemy.animTime = 0;
  enemy.hyperArmor = hyperArmor || Boolean(atk.hasHyperArmor);
  enemy.vx = enemy.facing * atk.lungeVx;
  enemy.aiThinkTimer = Math.max(0.08, thinkAfterSec);
  combatAudio.playSwing(atk.kind !== 'light_1');
}

function triggerEnemyDodge(enemy: FighterEntity, dir: 1 | -1, speed: number, cooldown: number): void {
  enemy.animState = 'dodge';
  enemy.aiIntent = 'dodge';
  enemy.stateTimer = 0.22;
  enemy.iframeTimer = 0.18;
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

  // Regenerate poise smoothly after brief delay outside hurt/stagger
  if (enemy.poiseRegenDelay > 0) {
    enemy.poiseRegenDelay = Math.max(0, enemy.poiseRegenDelay - dt);
  } else if (enemy.animState !== 'stagger' && enemy.poiseHealth < enemy.maxPoise) {
    enemy.poiseHealth = Math.min(enemy.maxPoise, enemy.poiseHealth + enemy.maxPoise * 0.45 * dt);
  }

  // Dramatic drop-in entrance
  if (enemy.spawnDropTimer > 0) {
    enemy.spawnDropTimer = Math.max(0, enemy.spawnDropTimer - dt);
    return;
  }

  // Boss Phase 2 (<= 65% HP) & Phase 3 (<= 30% HP) Transitions
  if (enemy.isBoss) {
    if (enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.65) {
      enemy.phase = 2;
      enemy.maxPoise = Math.round(enemy.maxPoise * 1.18);
      enemy.poiseHealth = enemy.maxPoise;
      enemy.antiStunlockTimer = 0.85;
      enemy.currentAttack = null;
      enemy.pendingEnemyAttack = null;
      enemy.aiIntent = 'idle';
      enemy.aiThinkTimer = 0.2;
      enemy.telegraphText = `PHASE 2 AWAKENED — ${enemy.name} unlocks Delayed Slams & Rift Eruptions!`;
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
          radius: 135,
          damage: Math.round(enemy.atk * 1.1),
          warningSec: 0.45,
          elapsedSec: 0,
          activeSec: 0.25,
          detonated: false,
          breaksGuard: true,
          groundOnly: false,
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
    } else if (
      enemy.phase === 2 &&
      diffCfg.bossMaxPhases >= 3 &&
      enemy.hp <= enemy.maxHp * 0.3
    ) {
      enemy.phase = 3;
      enemy.maxPoise = Math.round(enemy.maxPoise * 1.15);
      enemy.poiseHealth = enemy.maxPoise;
      enemy.antiStunlockTimer = 0.95;
      enemy.currentAttack = null;
      enemy.pendingEnemyAttack = null;
      enemy.aiIntent = 'idle';
      enemy.aiThinkTimer = 0.16;
      enemy.telegraphText = `PHASE 3 ECLIPSE DESPERATION — ${enemy.name} unleashes full cataclysm!`;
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
          damage: Math.round(enemy.atk * 1.3),
          warningSec: 0.45,
          elapsedSec: 0,
          activeSec: 0.28,
          detonated: false,
          breaksGuard: true,
          groundOnly: false,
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
    }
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
      enemy.aiThinkTimer = Math.min(enemy.aiThinkTimer, 0.08);
      // Anti-stunlock reactive escape / guard / counter after sustained hits
      if (enemy.consecutiveHurtHits >= 2) {
        enemy.consecutiveHurtHits = 0;
        enemy.antiStunlockTimer = 0.9;
        if (
          (enemy.archetype === 'fast_assassin' || enemy.archetype === 'ranged_shadow' || enemy.archetype === 'elite_shadow') &&
          enemy.dodgeCooldown <= 0
        ) {
          const dir = (enemy.archetype === 'fast_assassin' ? enemy.facing : enemy.x >= player.x ? 1 : -1) as 1 | -1;
          triggerEnemyDodge(enemy, dir, 490, 1.5);
          return;
        }
        if (enemy.archetype === 'defensive_guardian' || enemy.archetype === 'elite_shadow' || enemy.isBoss) {
          enemy.aiIntent = 'block';
          enemy.lastBlockedHits = 0;
          enemy.stateTimer = 0.45;
          enemy.blockLockTimer = 0.28;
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
      enemy.aiThinkTimer = 0.05;
    }
    return;
  }

  // Ongoing attack execution is stepped in combatSimulation.ts
  if (enemy.currentAttack) {
    return;
  }

  // Automatic chained combo follow-up after finishing previous swing
  if (enemy.comboStepRemaining > 0 && enemy.nextComboKind) {
    const dx = player.x - enemy.x;
    const absDx = Math.abs(dx);
    enemy.facing = dx >= 0 ? 1 : -1;
    if (absDx <= 185) {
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
          enemy.isBoss || enemy.archetype === 'heavy_brute'
        );
      }
      return;
    } else {
      enemy.comboStepRemaining = 0;
      enemy.nextComboKind = null;
    }
  }

  // Telegraphed Windup state before Heavy / Special / Ranged / AoE
  if (enemy.aiIntent === 'windup' && enemy.pendingEnemyAttack) {
    enemy.stateTimer -= dt;
    enemy.vx *= Math.pow(0.08, dt);
    // Lock facing slightly during final half of delayed feint so clean cross-up dodges can evade!
    if (!enemy.pendingEnemyAttack.isDelayedFeint || enemy.stateTimer > 0.2) {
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
        const boltSpeed = 385 + (difficultyTier === 'hell' ? 85 : difficultyTier === 'nightmare' ? 55 : 20);
        const boltCount = difficultyTier === 'hell' || difficultyTier === 'nightmare' ? 2 : 1;
        for (let b = 0; b < boltCount; b++) {
          spawnProjectile({
            id: `proj_${Date.now()}_${b}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            ownerIsPlayer: false,
            x: enemy.x + enemy.facing * 34,
            y: enemy.y - (52 + b * 24),
            vx: enemy.facing * (boltSpeed - b * 40),
            vy: b === 1 ? 14 : 0,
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
        // Rift Channeler plants delayed Void Rift beneath stationary/blocking players
        if (spawnHazard && (diffCfg.hazardsEnabled || Math.random() < 0.45) && Math.random() < 0.55) {
          spawnHazard({
            id: `haz_rift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            x: Math.max(70, Math.min(ARENA_WIDTH - 70, player.x)),
            y: GROUND_Y,
            radius: 58,
            damage: Math.round(enemy.atk * 1.24),
            warningSec: Math.max(0.85, 1.25 * diffCfg.windupTimeMult),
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
        enemy.aiThinkTimer = 0.55 / diffCfg.aiReactionSpeedMult;
        return;
      }

      enemy.aiIntent = 'attack';
      enemy.currentAttack = atk;
      enemy.attackElapsed = 0;
      enemy.attackHitIds.clear();
      enemy.animState = atk.animState;
      enemy.animTime = 0;
      enemy.hyperArmor = Boolean(atk.hasHyperArmor || arch === 'heavy_brute' || enemy.isBoss || enemy.isMiniBoss);
      enemy.vx = enemy.facing * atk.lungeVx;
      enemy.aiThinkTimer = 0.28 / diffCfg.aiReactionSpeedMult;
      combatAudio.playSwing(atk.kind !== 'light_1');

      // Punishable recovery window after Brute / Boss / Elite heavy & special strikes
      if (atk.kind === 'special' || arch === 'heavy_brute') {
        enemy.vulnerabilityTimer = enemy.isBoss && enemy.phase === 3 ? 1.2 : 0.85;
      }

      // Ground Shockwave AoE Hazard on Brute / Boss slam
      if (atk.groundShockwave && spawnHazard) {
        const slamX = Math.max(85, Math.min(ARENA_WIDTH - 85, enemy.x + enemy.facing * 98));
        spawnHazard({
          id: `haz_slam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sourceId: enemy.id,
          x: slamX,
          y: GROUND_Y,
          radius: atk.aoeRadius || 126,
          damage: Math.round(enemy.atk * (enemy.isBoss ? 1.52 : 1.38)),
          warningSec: 0.34,
          elapsedSec: 0,
          activeSec: 0.25,
          detonated: false,
          breaksGuard: true,
          groundOnly: true,
          color: enemy.eyeHex,
          label: 'SHOCKWAVE',
        });
      }

      // Boss or Elite Special fires projectile waves
      if (atk.kind === 'special' && (enemy.isBoss || arch === 'elite_shadow')) {
        const waveCount = enemy.isBoss && enemy.phase === 3 ? 3 : enemy.isBoss && enemy.phase === 2 ? 2 : 1;
        for (let w = 0; w < waveCount; w++) {
          spawnProjectile({
            id: `proj_${Date.now()}_${w}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            ownerIsPlayer: false,
            x: enemy.x + enemy.facing * 44,
            y: enemy.y - (52 + w * 28),
            vx: enemy.facing * ((enemy.phase >= 2 ? 465 : 385) - w * 35),
            vy: 0,
            radius: enemy.isBoss ? 17 : 13,
            damage: Math.round(enemy.atk * (enemy.phase === 3 ? 1.28 : 1.15)),
            color: enemy.rimHex,
            coreColor: enemy.eyeHex,
            breaksGuard: w > 0 || enemy.phase === 3,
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

  // Active guard state for Guardian / Elite / Boss (directional facing lock allows skilled cross-up!)
  if (enemy.aiIntent === 'block') {
    enemy.stateTimer -= dt;
    enemy.vx *= Math.pow(0.1, dt);
    if (enemy.blockLockTimer <= 0) {
      enemy.facing = player.x >= enemy.x ? 1 : -1;
    }
    enemy.animState = 'block';

    // Immediate Shield Bash Riposte if player hits their shield!
    if (enemy.lastBlockedHits >= 1 && Math.abs(player.x - enemy.x) <= 132) {
      enemy.lastBlockedHits = 0;
      const riposte = buildEnemyAttackSpec(enemy, 'heavy', diffCfg);
      riposte.startupSec *= 0.65;
      createWindupAttack(
        enemy,
        riposte,
        0.22 * diffCfg.windupTimeMult,
        `${enemy.name} triggers a Shield Riposte!`,
        0.7,
        true
      );
      return;
    }

    if (enemy.stateTimer <= 0) {
      enemy.aiIntent = 'idle';
      enemy.animState = 'idle';
      enemy.aiThinkTimer = 0.12 / diffCfg.aiReactionSpeedMult;
    }
    return;
  }

  const dx = player.x - enemy.x;
  const absDx = Math.abs(dx);
  enemy.facing = dx >= 0 ? 1 : -1;

  // Squad coordination awareness
  const activeMeleeAttackers = allEnemies.filter(
    other =>
      other.id !== enemy.id &&
      other.hp > 0 &&
      other.archetype !== 'ranged_shadow' &&
      (other.currentAttack !== null || other.aiIntent === 'windup')
  ).length;

  enemy.aiThinkTimer -= dt;
  const arch = enemy.archetype || 'basic_warrior';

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
      if (absDx < 190 && roll < 0.8) {
        if (roll < 0.52 * diffCfg.dodgeChanceMult && enemy.dodgeCooldown <= 0) {
          triggerEnemyDodge(enemy, (-enemy.facing as 1 | -1), 460, 1.55 / diffCfg.aiReactionSpeedMult);
          return;
        }
        enemy.aiIntent = 'retreat';
        enemy.aiThinkTimer = 0.3 * thinkScale;
      } else if (absDx >= 155 && enemy.specialCooldown <= 0) {
        enemy.specialCooldown = Math.max(1.1, (1.85 - diffCfg.aggression * 0.65) + Math.random() * 0.35);
        const castSpec = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        createWindupAttack(
          enemy,
          castSpec,
          0.32 * diffCfg.windupTimeMult,
          absDx < 300 ? `${enemy.name} weaves a Rift Bolt!` : undefined,
          0.55,
          false
        );
        return;
      } else {
        enemy.aiIntent = absDx > 430 ? 'approach' : 'strafe';
        enemy.aiThinkTimer = 0.24 * thinkScale;
      }
    }
    // 2. DEFENSIVE GUARDIAN & ELITE DUELIST (Mini-Boss capable)
    else if (arch === 'defensive_guardian' || arch === 'elite_shadow') {
      if (
        playerAttacking &&
        absDx < 158 &&
        roll <
          (arch === 'defensive_guardian' ? 0.62 : 0.44) *
            diffCfg.blockChanceMult *
            (isLightSpamming ? 1.35 : 1)
      ) {
        enemy.aiIntent = 'block';
        enemy.lastBlockedHits = 0;
        enemy.stateTimer = 0.62 + Math.random() * 0.3;
        enemy.blockLockTimer = 0.34;
        enemy.animState = 'block';
        return;
      }

      if (
        arch === 'elite_shadow' &&
        playerAttacking &&
        absDx < 155 &&
        enemy.dodgeCooldown <= 0 &&
        roll < 0.48 * diffCfg.dodgeChanceMult
      ) {
        const flankDir = (isLightSpamming || roll < 0.32 ? enemy.facing : -enemy.facing) as 1 | -1;
        triggerEnemyDodge(enemy, flankDir, 490, 1.45 / diffCfg.aiReactionSpeedMult);
        return;
      }

      // Punish player blocking with Guard-Breaking Heavy/Special
      if (playerBlocking && absDx <= 142 && enemy.specialCooldown <= 0) {
        enemy.specialCooldown = 2.8 * thinkScale;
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

      if (absDx <= 126) {
        if (
          (roll < 0.42 * diffCfg.aggression || playerRecovering) &&
          enemy.specialCooldown <= 0
        ) {
          enemy.specialCooldown = 2.9 * thinkScale;
          const kind = arch === 'elite_shadow' && enemy.isMiniBoss ? 'special' : 'heavy';
          const atk = buildEnemyAttackSpec(enemy, kind, diffCfg);
          createWindupAttack(
            enemy,
            atk,
            atk.startupSec,
            `${enemy.name} charges a lethal ${kind === 'special' ? 'Eclipse Crescent' : 'Piercing Thrust'}!`,
            0.78,
            true
          );
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        if (Math.random() < diffCfg.comboChance) {
          enemy.comboStepRemaining = arch === 'elite_shadow' ? 2 : 1;
          enemy.nextComboKind = arch === 'elite_shadow' && Math.random() < 0.5 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, 0.3 * thinkScale, Boolean(enemy.isMiniBoss));
        return;
      }

      if (activeMeleeAttackers >= 2 && absDx < 200 && Math.random() < 0.4) {
        enemy.aiIntent = 'strafe';
        enemy.aiThinkTimer = 0.2 * thinkScale;
      } else {
        enemy.aiIntent = 'approach';
        enemy.aiThinkTimer = 0.18 * thinkScale;
      }
    }
    // 3. FAST ASSASSIN (Agile Flanker)
    else if (arch === 'fast_assassin') {
      if (
        playerAttacking &&
        absDx < 145 &&
        enemy.dodgeCooldown <= 0 &&
        roll < 0.58 * diffCfg.dodgeChanceMult * (isLightSpamming ? 1.3 : 1)
      ) {
        // Prefer crossing behind player for a flank pincer!
        const dir = (roll < 0.48 ? enemy.facing : -enemy.facing) as 1 | -1;
        triggerEnemyDodge(enemy, dir, 560, 1.3 * thinkScale);
        return;
      }

      if (absDx <= 104) {
        const useHeavy = playerBlocking || roll < 0.3 * diffCfg.aggression;
        const atk = buildEnemyAttackSpec(enemy, useHeavy ? 'heavy' : 'light', diffCfg);
        if (!useHeavy && Math.random() < diffCfg.comboChance) {
          enemy.comboStepRemaining = difficultyTier === 'hell' || difficultyTier === 'nightmare' ? 2 : 1;
          enemy.nextComboKind = Math.random() < 0.4 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, 0.24 * thinkScale, false);
        return;
      }

      if (absDx > 135 && absDx < 330 && roll < 0.55 * diffCfg.aggression && enemy.dodgeCooldown <= 0) {
        triggerEnemyDodge(enemy, enemy.facing, 555, 1.45 * thinkScale);
        return;
      }

      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.16 * thinkScale;
    }
    // 4. HEAVY BRUTE (Obsidian Brute — AoE Slam + Poise + Punish Window)
    else if (arch === 'heavy_brute') {
      if (absDx <= 138) {
        if (enemy.specialCooldown <= 0 && (roll < 0.48 || playerBlocking)) {
          enemy.specialCooldown = 3.8 * thinkScale;
          const slam = buildEnemyAttackSpec(enemy, 'special', diffCfg);
          createWindupAttack(
            enemy,
            slam,
            slam.startupSec,
            `${enemy.name} raises both fists for an Obsidian Ground Slam — JUMP or DODGE!`,
            0.92,
            true
          );
          return;
        }
        if (roll < 0.62) {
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
        executeImmediateAttack(enemy, atk, 0.4 * thinkScale, true);
        return;
      }
      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.22 * thinkScale;
    }
    // 5. DUNGEON BOSS (3-Phase Adaptive Sovereign)
    else if (arch === 'dungeon_boss') {
      const p2 = enemy.phase >= 2;
      const p3 = enemy.phase === 3;

      // Punish light-spamming or aggressive pressure with reactive guard or shadow counter-step
      if (
        playerAttacking &&
        absDx < 162 &&
        roll < (p3 ? 0.42 : p2 ? 0.34 : 0.25) * diffCfg.blockChanceMult * (isLightSpamming ? 1.4 : 1)
      ) {
        if (enemy.dodgeCooldown <= 0 && isLightSpamming && Math.random() < 0.5) {
          triggerEnemyDodge(enemy, (-enemy.facing as 1 | -1), 475, 1.65 * thinkScale);
        } else {
          enemy.aiIntent = 'block';
          enemy.lastBlockedHits = 0;
          enemy.stateTimer = 0.44;
          enemy.blockLockTimer = 0.28;
          enemy.animState = 'block';
        }
        return;
      }

      // Phase-specific Special Cataclysm + Arena Hazard
      if (enemy.specialCooldown <= 0 && absDx <= 340 && roll < (p3 ? 0.68 : p2 ? 0.56 : 0.42)) {
        enemy.specialCooldown = (p3 ? 2.8 : p2 ? 3.5 : 4.4) * thinkScale;
        const useDelayed = p2 && enemy.aiPatternIndex % 2 === 1;
        const specAtk = buildEnemyAttackSpec(enemy, 'special', diffCfg, { delayedFeint: useDelayed });

        if (p2 && spawnHazard) {
          spawnHazard({
            id: `haz_boss_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            x: Math.max(80, Math.min(ARENA_WIDTH - 80, player.x)),
            y: GROUND_Y,
            radius: p3 ? 84 : 70,
            damage: Math.round(enemy.atk * (p3 ? 1.48 : 1.28)),
            warningSec: Math.max(0.82, 1.18 * diffCfg.windupTimeMult),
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
      if (absDx <= 145) {
        if (playerBlocking || roll < (p3 ? 0.56 : 0.46)) {
          const useDelayed = p2 && Math.random() < 0.45;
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
        if (Math.random() < Math.min(0.95, diffCfg.comboChance + (p2 ? 0.22 : 0))) {
          enemy.comboStepRemaining = p3 ? 2 : 1;
          enemy.nextComboKind = p2 && Math.random() < 0.6 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, (p3 ? 0.2 : p2 ? 0.26 : 0.34) * thinkScale, true);
        return;
      }

      // Leap Slam / Gap-closer when player camps at range
      if (absDx > 235 && enemy.dodgeCooldown <= 0 && roll < (p2 ? 0.68 : 0.52)) {
        enemy.dodgeCooldown = (p3 ? 1.45 : 2.0) * thinkScale;
        enemy.vx = enemy.facing * (p3 ? 445 : 385);
        if (enemy.y >= GROUND_Y - 1) {
          enemy.vy = -465;
          enemy.animState = 'jump';
        }
        if (p2 && spawnHazard && absDx > 300) {
          spawnHazard({
            id: `haz_leap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sourceId: enemy.id,
            x: Math.max(80, Math.min(ARENA_WIDTH - 80, player.x)),
            y: GROUND_Y,
            radius: 76,
            damage: Math.round(enemy.atk * 1.22),
            warningSec: 0.92,
            elapsedSec: 0,
            activeSec: 0.24,
            detonated: false,
            breaksGuard: true,
            groundOnly: true,
            color: enemy.rimHex,
            label: 'LEAP SLAM',
          });
        }
        enemy.aiThinkTimer = 0.28 * thinkScale;
        return;
      }

      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.16 * thinkScale;
    }
    // 6. BASIC WARRIOR (Shadow Vanguard — aggressive melee + 2-hit combos + punish)
    else {
      if (
        playerAttacking &&
        absDx < 130 &&
        (difficultyTier !== 'normal' || isLightSpamming) &&
        roll < 0.34 * diffCfg.blockChanceMult
      ) {
        enemy.aiIntent = 'block';
        enemy.lastBlockedHits = 0;
        enemy.stateTimer = 0.42;
        enemy.blockLockTimer = 0.26;
        enemy.animState = 'block';
        return;
      }
      if (absDx <= 105) {
        const heavyChoice = playerBlocking || playerRecovering || roll < 0.35 * diffCfg.aggression;
        const atk = buildEnemyAttackSpec(enemy, heavyChoice ? 'heavy' : 'light', diffCfg);
        if (heavyChoice) {
          createWindupAttack(enemy, atk, atk.startupSec, undefined, 0.5, false);
          return;
        }
        if (Math.random() < diffCfg.comboChance * 0.9) {
          enemy.comboStepRemaining = 1;
          enemy.nextComboKind = Math.random() < 0.3 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, 0.32 * thinkScale, false);
        return;
      }
      if (activeMeleeAttackers >= 2 && absDx < 185 && Math.random() < 0.42) {
        enemy.aiIntent = 'strafe';
        enemy.aiThinkTimer = 0.22 * thinkScale;
      } else {
        enemy.aiIntent = 'approach';
        enemy.aiThinkTimer = 0.18 * thinkScale;
      }
    }
  }

  // Execute movement intent smoothly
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
      const orbitDir = Math.sin(enemy.animTime * 2.5 + enemy.aiPatternIndex) >= 0 ? 1 : -1;
      enemy.vx = orbitDir * enemy.speed * 0.66;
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
