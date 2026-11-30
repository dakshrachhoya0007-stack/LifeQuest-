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

export function buildEnemyAttackSpec(
  enemy: FighterEntity,
  kind: 'light' | 'heavy' | 'special',
  diffCfg: DungeonDifficultyConfig
): ActiveAttackSpec {
  const arch = enemy.archetype || 'basic_warrior';
  const phaseDmgMult = enemy.phase === 3 ? 1.28 : enemy.phase === 2 ? 1.15 : 1;
  const phaseSpeedMult = enemy.phase === 3 ? 0.78 : enemy.phase === 2 ? 0.88 : 1;
  const miniBossMult = enemy.isMiniBoss ? 1.12 : 1;
  const windupScale = diffCfg.windupTimeMult * phaseSpeedMult;
  const recoveryScale = diffCfg.recoveryTimeMult * phaseSpeedMult;

  if (kind === 'special') {
    const isBoss = arch === 'dungeon_boss';
    const isBrute = arch === 'heavy_brute';
    return {
      kind: 'special',
      animState: 'special_attack',
      startupSec: (isBoss ? 0.52 : isBrute ? 0.5 : 0.42) * windupScale,
      activeSec: isBoss ? 0.24 : 0.18,
      recoverySec: (isBoss ? 0.55 : isBrute ? 0.52 : 0.4) * recoveryScale,
      reachPx: isBoss ? 165 : isBrute ? 136 : 122,
      heightPx: isBoss ? 124 : 98,
      yOffsetPx: -54,
      damageMult: (isBoss ? 1.72 : isBrute ? 1.56 : 1.46) * phaseDmgMult * miniBossMult,
      staminaCost: 0,
      knockbackX: isBoss ? 390 : 300,
      knockbackY: -225,
      staggerSec: 0.36,
      breaksGuard: true,
      isUnblockable: isBoss && enemy.phase >= 2,
      groundShockwave: isBrute || isBoss,
      aoeRadius: isBoss ? 155 : isBrute ? 125 : undefined,
      lungeVx: isBoss ? 240 : isBrute ? 140 : 195,
      trailColor: enemy.eyeHex,
    };
  }

  if (kind === 'heavy') {
    const isBrute = arch === 'heavy_brute' || arch === 'dungeon_boss';
    const isGuardian = arch === 'defensive_guardian';
    return {
      kind: 'heavy',
      animState: 'heavy_attack',
      startupSec: (isBrute ? 0.42 : isGuardian ? 0.32 : 0.31) * windupScale,
      activeSec: 0.18,
      recoverySec: (isBrute ? 0.44 : 0.34) * recoveryScale,
      reachPx: isBrute ? 128 : isGuardian ? 108 : 98,
      heightPx: 92,
      yOffsetPx: -48,
      damageMult: (isBrute ? 1.42 : 1.26) * phaseDmgMult * miniBossMult,
      staminaCost: 0,
      knockbackX: isBrute ? 330 : 240,
      knockbackY: -155,
      staggerSec: 0.28,
      breaksGuard: isBrute || isGuardian || arch === 'elite_shadow',
      lungeVx: isBrute ? 135 : isGuardian ? 165 : 155,
      trailColor: enemy.rimHex,
    };
  }

  const fast = arch === 'fast_assassin' || arch === 'elite_shadow';
  return {
    kind: 'light_1',
    animState: 'light_attack',
    startupSec: (fast ? 0.14 : 0.2) * windupScale,
    activeSec: 0.14,
    recoverySec: (fast ? 0.18 : 0.25) * recoveryScale,
    reachPx: arch === 'defensive_guardian' ? 108 : fast ? 84 : 92,
    heightPx: 74,
    yOffsetPx: -46,
    damageMult: (fast ? 0.94 : 0.96) * phaseDmgMult * miniBossMult,
    staminaCost: 0,
    knockbackX: 155,
    knockbackY: -60,
    staggerSec: 0.17,
    breaksGuard: false,
    lungeVx: fast ? 195 : 108,
    trailColor: enemy.rimHex,
  };
}

function createWindupAttack(
  enemy: FighterEntity,
  atk: ActiveAttackSpec,
  windupSec: number,
  telegraph?: string,
  telegraphDur = 0.85
): void {
  enemy.pendingEnemyAttack = atk;
  enemy.aiIntent = 'windup';
  enemy.stateTimer = Math.max(0.18, windupSec);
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
  enemy.hyperArmor = hyperArmor;
  enemy.vx = enemy.facing * atk.lungeVx;
  enemy.aiThinkTimer = Math.max(0.12, thinkAfterSec);
  combatAudio.playSwing(atk.kind !== 'light_1');
}

function triggerEnemyDodge(enemy: FighterEntity, dir: 1 | -1, speed: number, cooldown: number): void {
  enemy.animState = 'dodge';
  enemy.aiIntent = 'dodge';
  enemy.stateTimer = 0.22;
  enemy.iframeTimer = 0.2;
  enemy.dodgeCooldown = cooldown;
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

  // Dramatic drop-in entrance
  if (enemy.spawnDropTimer > 0) {
    enemy.spawnDropTimer = Math.max(0, enemy.spawnDropTimer - dt);
    return;
  }

  // Boss Phase 2 (<= 65% HP) & Phase 3 (<= 30% HP) Transitions
  if (enemy.isBoss) {
    if (enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.65) {
      enemy.phase = 2;
      enemy.telegraphText = `PHASE 2 AWAKENED — ${enemy.name} unlocks aerial shockwaves & hazards!`;
      enemy.telegraphTimer = 2.4;
      enemy.speed = Math.round(enemy.speed * 1.15);
      enemy.specialCooldown = Math.min(enemy.specialCooldown, 0.8);
      combatAudio.playTelegraph();
      for (let i = 0; i < 20; i++) {
        const ang = (Math.PI * 2 * i) / 20;
        spawnParticle({
          x: enemy.x,
          y: enemy.y - 54,
          vx: Math.cos(ang) * (150 + Math.random() * 140),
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
      enemy.telegraphText = `PHASE 3 ECLIPSE DESPERATION — ${enemy.name} unleashes full cataclysm!`;
      enemy.telegraphTimer = 2.6;
      enemy.speed = Math.round(enemy.speed * 1.14);
      enemy.specialCooldown = 0.5;
      combatAudio.playTelegraph();
      for (let i = 0; i < 28; i++) {
        const ang = (Math.PI * 2 * i) / 28;
        spawnParticle({
          x: enemy.x,
          y: enemy.y - 56,
          vx: Math.cos(ang) * (180 + Math.random() * 170),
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
      // Smart counter-escape after taking a combo in Hard+
      if (
        (enemy.archetype === 'fast_assassin' || enemy.archetype === 'elite_shadow' || enemy.isBoss) &&
        enemy.dodgeCooldown <= 0 &&
        Math.random() < diffCfg.counterPunishChance * 0.45
      ) {
        const awayDir = (enemy.x >= player.x ? 1 : -1) as 1 | -1;
        triggerEnemyDodge(enemy, awayDir, 440, 2.0);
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
      enemy.aiThinkTimer = 0.08;
    }
    return;
  }

  // Ongoing attack execution: handle follow-up enemy combos cleanly!
  if (enemy.currentAttack) {
    return;
  }

  // Automatic chained combo follow-up after finishing previous swing
  if (enemy.comboStepRemaining > 0 && enemy.nextComboKind) {
    const dx = player.x - enemy.x;
    const absDx = Math.abs(dx);
    enemy.facing = dx >= 0 ? 1 : -1;
    if (absDx <= 165) {
      const nextKind = enemy.nextComboKind;
      enemy.comboStepRemaining -= 1;
      enemy.nextComboKind =
        enemy.comboStepRemaining > 0 ? (enemy.phase === 3 ? 'heavy' : 'light') : null;
      const comboAtk = buildEnemyAttackSpec(enemy, nextKind, diffCfg);
      if (nextKind === 'heavy' || nextKind === 'special') {
        createWindupAttack(
          enemy,
          comboAtk,
          comboAtk.startupSec * 0.85,
          enemy.isBoss ? `${enemy.name} chains a Combo Finisher!` : undefined,
          0.65
        );
      } else {
        executeImmediateAttack(
          enemy,
          comboAtk,
          0.22 / diffCfg.aiReactionSpeedMult,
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
    enemy.facing = player.x >= enemy.x ? 1 : -1;
    if (Math.random() < 0.5) {
      spawnParticle({
        x: enemy.x + (Math.random() - 0.5) * 48,
        y: enemy.y - 45 + (Math.random() - 0.5) * 42,
        vx: (Math.random() - 0.5) * 35,
        vy: -55 - Math.random() * 65,
        size: 3.4,
        color: enemy.eyeHex,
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
        const boltSpeed = (375 + (difficultyTier === 'hell' ? 75 : difficultyTier === 'nightmare' ? 45 : 15));
        const boltCount = difficultyTier === 'hell' ? 2 : 1;
        for (let b = 0; b < boltCount; b++) {
          spawnProjectile({
            id: `proj_${Date.now()}_${b}_${Math.random().toString(36).slice(2, 6)}`,
            ownerIsPlayer: false,
            x: enemy.x + enemy.facing * 34,
            y: enemy.y - (54 + b * 24),
            vx: enemy.facing * (boltSpeed - b * 35),
            vy: b === 1 ? 18 : 0,
            radius: 12,
            damage: Math.round(enemy.atk * 1.05),
            color: enemy.rimHex,
            coreColor: enemy.eyeHex,
            breaksGuard: difficultyTier === 'hell' && b === 1,
            life: 2.5,
            trail: [],
          });
        }
        // On Hard+, Rift Channeler occasionally plants a Void Rift beneath stationary players
        if (spawnHazard && (diffCfg.hazardsEnabled || Math.random() < 0.35) && Math.random() < 0.45) {
          spawnHazard({
            id: `haz_rift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            x: Math.max(70, Math.min(ARENA_WIDTH - 70, player.x)),
            y: GROUND_Y,
            radius: 56,
            damage: Math.round(enemy.atk * 1.18),
            warningSec: Math.max(0.9, 1.35 * diffCfg.windupTimeMult),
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
        enemy.aiThinkTimer = 0.65 / diffCfg.aiReactionSpeedMult;
        return;
      }

      enemy.aiIntent = 'attack';
      enemy.currentAttack = atk;
      enemy.attackElapsed = 0;
      enemy.attackHitIds.clear();
      enemy.animState = atk.animState;
      enemy.animTime = 0;
      enemy.hyperArmor = arch === 'heavy_brute' || enemy.isBoss || Boolean(enemy.isMiniBoss);
      enemy.vx = enemy.facing * atk.lungeVx;
      combatAudio.playSwing(atk.kind !== 'light_1');

      // Punishable recovery window after Brute / Boss / Elite heavy & special strikes
      if (atk.kind === 'special' || arch === 'heavy_brute') {
        enemy.vulnerabilityTimer = enemy.isBoss && enemy.phase === 3 ? 1.15 : 0.72;
      }

      // Ground Shockwave AoE Hazard on Brute / Boss slam
      if (atk.groundShockwave && spawnHazard) {
        const slamX = Math.max(85, Math.min(ARENA_WIDTH - 85, enemy.x + enemy.facing * 95));
        spawnHazard({
          id: `haz_slam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x: slamX,
          y: GROUND_Y,
          radius: atk.aoeRadius || 125,
          damage: Math.round(enemy.atk * (enemy.isBoss ? 1.48 : 1.35)),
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
            ownerIsPlayer: false,
            x: enemy.x + enemy.facing * 44,
            y: enemy.y - (52 + w * 28),
            vx: enemy.facing * ((enemy.phase >= 2 ? 450 : 375) - w * 35),
            vy: 0,
            radius: enemy.isBoss ? 17 : 13,
            damage: Math.round(enemy.atk * (enemy.phase === 3 ? 1.24 : 1.12)),
            color: enemy.rimHex,
            coreColor: enemy.eyeHex,
            breaksGuard: w > 0 || enemy.phase === 3,
            life: 2.3,
            trail: [],
          });
        }
        combatAudio.playSpecial();
      }
    }
    return;
  }

  // Active guard state for Guardian / Elite / Boss (with Counter-Riposte if player keeps hitting shield!)
  if (enemy.aiIntent === 'block') {
    enemy.stateTimer -= dt;
    enemy.vx *= Math.pow(0.1, dt);
    enemy.facing = player.x >= enemy.x ? 1 : -1;
    enemy.animState = 'block';

    // Immediate Shield Bash Riposte if player repeatedly hits their guard!
    if (enemy.lastBlockedHits >= 1 && Math.abs(player.x - enemy.x) <= 125) {
      enemy.lastBlockedHits = 0;
      const riposte = buildEnemyAttackSpec(enemy, 'heavy', diffCfg);
      riposte.startupSec *= 0.72;
      createWindupAttack(
        enemy,
        riposte,
        0.26 * diffCfg.windupTimeMult,
        `${enemy.name} triggers a Shield Riposte!`,
        0.7
      );
      return;
    }

    if (enemy.stateTimer <= 0) {
      enemy.aiIntent = 'idle';
      enemy.animState = 'idle';
      enemy.aiThinkTimer = 0.16 / diffCfg.aiReactionSpeedMult;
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
    const isLightSpamming = playerAttackStreak >= 3;
    const roll = Math.random();
    const thinkScale = 1 / diffCfg.aiReactionSpeedMult;
    enemy.aiPatternIndex = (enemy.aiPatternIndex + 1) % 6;

    // 1. RANGED SHADOW (Rift Channeler)
    if (arch === 'ranged_shadow') {
      if (absDx < 185 && roll < 0.78) {
        if (roll < 0.45 * diffCfg.dodgeChanceMult && enemy.dodgeCooldown <= 0) {
          triggerEnemyDodge(enemy, (-enemy.facing as 1 | -1), 450, 1.65 / diffCfg.aiReactionSpeedMult);
          return;
        }
        enemy.aiIntent = 'retreat';
        enemy.aiThinkTimer = 0.36 * thinkScale;
      } else if (absDx >= 165 && enemy.specialCooldown <= 0) {
        enemy.specialCooldown = Math.max(1.25, (2.1 - diffCfg.aggression * 0.65) + Math.random() * 0.45);
        const castSpec = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        createWindupAttack(
          enemy,
          castSpec,
          0.36 * diffCfg.windupTimeMult,
          absDx < 280 ? `${enemy.name} weaves a Rift Bolt!` : undefined,
          0.6
        );
        return;
      } else {
        enemy.aiIntent = absDx > 430 ? 'approach' : 'strafe';
        enemy.aiThinkTimer = 0.32 * thinkScale;
      }
    }
    // 2. DEFENSIVE GUARDIAN & ELITE DUELIST (Mini-Boss capable)
    else if (arch === 'defensive_guardian' || arch === 'elite_shadow') {
      // Punish player light-attack spam or close-range attacks with Block or Shadow Dodge
      if (
        playerAttacking &&
        absDx < 155 &&
        roll <
          (arch === 'defensive_guardian' ? 0.58 : 0.42) *
            diffCfg.blockChanceMult *
            (isLightSpamming ? 1.35 : 1)
      ) {
        enemy.aiIntent = 'block';
        enemy.lastBlockedHits = 0;
        enemy.stateTimer = 0.65 + Math.random() * 0.35;
        enemy.animState = 'block';
        return;
      }

      if (
        arch === 'elite_shadow' &&
        playerAttacking &&
        absDx < 150 &&
        enemy.dodgeCooldown <= 0 &&
        roll < 0.44 * diffCfg.dodgeChanceMult
      ) {
        // Flank behind the player or backstep!
        const flankDir = (isLightSpamming || roll < 0.25 ? enemy.facing : -enemy.facing) as 1 | -1;
        triggerEnemyDodge(enemy, flankDir, 470, 1.65 / diffCfg.aiReactionSpeedMult);
        return;
      }

      // Punish player blocking with Guard-Breaking Heavy/Special
      if (playerBlocking && absDx <= 135 && enemy.specialCooldown <= 0) {
        enemy.specialCooldown = 3.2 * thinkScale;
        const breaker = buildEnemyAttackSpec(enemy, 'heavy', diffCfg);
        createWindupAttack(
          enemy,
          breaker,
          breaker.startupSec,
          `${enemy.name} winds up a Guard-Breaker!`,
          0.75
        );
        return;
      }

      if (absDx <= 122) {
        if (
          (roll < 0.38 * diffCfg.aggression || playerRecovering) &&
          enemy.specialCooldown <= 0
        ) {
          enemy.specialCooldown = 3.4 * thinkScale;
          const kind = arch === 'elite_shadow' && enemy.isMiniBoss ? 'special' : 'heavy';
          const atk = buildEnemyAttackSpec(enemy, kind, diffCfg);
          createWindupAttack(
            enemy,
            atk,
            atk.startupSec,
            `${enemy.name} charges a lethal ${kind === 'special' ? 'Eclipse Crescent' : 'Piercing Thrust'}!`,
            0.8
          );
          return;
        }
        // Combo chain
        const atk = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        if (Math.random() < diffCfg.comboChance) {
          enemy.comboStepRemaining = arch === 'elite_shadow' ? 2 : 1;
          enemy.nextComboKind = arch === 'elite_shadow' && Math.random() < 0.45 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, 0.45 * thinkScale, Boolean(enemy.isMiniBoss));
        return;
      }

      // Squad pacing: if 2+ allies already swinging right in front, circle/strafe slightly
      if (activeMeleeAttackers >= 2 && absDx < 200 && Math.random() < 0.45) {
        enemy.aiIntent = 'strafe';
        enemy.aiThinkTimer = 0.25 * thinkScale;
      } else {
        enemy.aiIntent = 'approach';
        enemy.aiThinkTimer = 0.24 * thinkScale;
      }
    }
    // 3. FAST ASSASSIN (Agile Flanker)
    else if (arch === 'fast_assassin') {
      if (
        playerAttacking &&
        absDx < 140 &&
        enemy.dodgeCooldown <= 0 &&
        roll < 0.56 * diffCfg.dodgeChanceMult * (isLightSpamming ? 1.3 : 1)
      ) {
        // Prefer crossing behind player for a backstab!
        const dir = (roll < 0.35 ? enemy.facing : -enemy.facing) as 1 | -1;
        triggerEnemyDodge(enemy, dir, 545, 1.45 / diffCfg.aiReactionSpeedMult);
        return;
      }

      if (absDx <= 96) {
        const useHeavy = playerBlocking || roll < 0.28 * diffCfg.aggression;
        const atk = buildEnemyAttackSpec(enemy, useHeavy ? 'heavy' : 'light', diffCfg);
        if (!useHeavy && Math.random() < diffCfg.comboChance) {
          enemy.comboStepRemaining = difficultyTier === 'hell' || difficultyTier === 'nightmare' ? 2 : 1;
          enemy.nextComboKind = Math.random() < 0.35 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, 0.32 * thinkScale, false);
        return;
      }

      // Mid-range ambush shadow dash behind player
      if (absDx > 145 && absDx < 310 && roll < 0.48 * diffCfg.aggression && enemy.dodgeCooldown <= 0) {
        triggerEnemyDodge(enemy, enemy.facing, 540, 1.6 * thinkScale);
        return;
      }

      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.2 * thinkScale;
    }
    // 4. HEAVY BRUTE (Obsidian Brute — AoE Slam + Poise + Recovery Punish)
    else if (arch === 'heavy_brute') {
      if (absDx <= 132) {
        if (enemy.specialCooldown <= 0 && (roll < 0.46 || playerBlocking)) {
          enemy.specialCooldown = 4.2 * thinkScale;
          const slam = buildEnemyAttackSpec(enemy, 'special', diffCfg);
          createWindupAttack(
            enemy,
            slam,
            slam.startupSec,
            `${enemy.name} raises both fists for an Obsidian Ground Slam — JUMP or DODGE!`,
            0.95
          );
          return;
        }
        if (roll < 0.58) {
          const cleave = buildEnemyAttackSpec(enemy, 'heavy', diffCfg);
          createWindupAttack(
            enemy,
            cleave,
            cleave.startupSec,
            `${enemy.name} winds up an Obsidian Crusher!`,
            0.75
          );
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        executeImmediateAttack(enemy, atk, 0.55 * thinkScale, true);
        return;
      }
      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.28 * thinkScale;
    }
    // 5. DUNGEON BOSS (3-Phase Adaptive Sovereign)
    else if (arch === 'dungeon_boss') {
      const p2 = enemy.phase >= 2;
      const p3 = enemy.phase === 3;

      // Punish light-spamming or aggressive pressure with reactive guard or shadow counter-step
      if (
        playerAttacking &&
        absDx < 155 &&
        roll < (p3 ? 0.38 : p2 ? 0.3 : 0.22) * diffCfg.blockChanceMult * (isLightSpamming ? 1.4 : 1)
      ) {
        if (enemy.dodgeCooldown <= 0 && isLightSpamming && Math.random() < 0.5) {
          triggerEnemyDodge(enemy, (-enemy.facing as 1 | -1), 460, 1.9 * thinkScale);
        } else {
          enemy.aiIntent = 'block';
          enemy.lastBlockedHits = 0;
          enemy.stateTimer = 0.48;
          enemy.animState = 'block';
        }
        return;
      }

      // Phase-specific Special Cataclysm + Arena Hazard
      if (enemy.specialCooldown <= 0 && absDx <= 320 && roll < (p3 ? 0.65 : p2 ? 0.52 : 0.38)) {
        enemy.specialCooldown = (p3 ? 3.2 : p2 ? 4.0 : 5.0) * thinkScale;
        const specAtk = buildEnemyAttackSpec(enemy, 'special', diffCfg);

        // Phase 2/3 spawns extra telegraphed arena hazard beneath player
        if (p2 && spawnHazard) {
          spawnHazard({
            id: `haz_boss_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            x: Math.max(80, Math.min(ARENA_WIDTH - 80, player.x)),
            y: GROUND_Y,
            radius: p3 ? 82 : 68,
            damage: Math.round(enemy.atk * (p3 ? 1.45 : 1.25)),
            warningSec: Math.max(0.85, 1.2 * diffCfg.windupTimeMult),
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
            : `${enemy.name} channels a Signature Strike — Dodge or Jump!`,
          1.05
        );
        return;
      }

      // Close-range melee & multi-hit boss combos
      if (absDx <= 138) {
        if (playerBlocking || roll < (p3 ? 0.54 : 0.44)) {
          const hvy = buildEnemyAttackSpec(enemy, 'heavy', diffCfg);
          createWindupAttack(
            enemy,
            hvy,
            hvy.startupSec,
            `${enemy.name} prepares a Guard-Crushing Cleave!`,
            0.7
          );
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light', diffCfg);
        if (Math.random() < Math.min(0.92, diffCfg.comboChance + (p2 ? 0.2 : 0))) {
          enemy.comboStepRemaining = p3 ? 2 : 1;
          enemy.nextComboKind = p2 && Math.random() < 0.55 ? 'heavy' : 'light';
        }
        executeImmediateAttack(enemy, atk, (p3 ? 0.28 : p2 ? 0.34 : 0.44) * thinkScale, p2);
        return;
      }

      // Leap Slam / Gap-closer when player tries to camp at range
      if (absDx > 245 && enemy.dodgeCooldown <= 0 && roll < (p2 ? 0.62 : 0.45)) {
        enemy.dodgeCooldown = (p3 ? 1.6 : 2.2) * thinkScale;
        enemy.vx = enemy.facing * (p3 ? 430 : 370);
        if (enemy.y >= GROUND_Y - 1) {
          enemy.vy = -460;
          enemy.animState = 'jump';
        }
        if (p2 && spawnHazard && absDx > 320) {
          spawnHazard({
            id: `haz_leap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            x: Math.max(80, Math.min(ARENA_WIDTH - 80, player.x)),
            y: GROUND_Y,
            radius: 75,
            damage: Math.round(enemy.atk * 1.18),
            warningSec: 0.95,
            elapsedSec: 0,
            activeSec: 0.24,
            detonated: false,
            breaksGuard: true,
            groundOnly: true,
            color: enemy.rimHex,
            label: 'LEAP SLAM',
          });
        }
        enemy.aiThinkTimer = 0.36 * thinkScale;
        return;
      }

      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.22 * thinkScale;
    }
    // 6. BASIC WARRIOR (Shadow Vanguard — smarter spacing + 2-hit combos + punish)
    else {
      if (
        playerAttacking &&
        absDx < 125 &&
        difficultyTier !== 'normal' &&
        roll < 0.25 * diffCfg.blockChanceMult
      ) {
        enemy.aiIntent = 'block';
        enemy.lastBlockedHits = 0;
        enemy.stateTimer = 0.45;
        enemy.animState = 'block';
        return;
      }
      if (absDx <= 98) {
        const heavyChoice = playerBlocking || roll < 0.3 * diffCfg.aggression;
        const atk = buildEnemyAttackSpec(enemy, heavyChoice ? 'heavy' : 'light', diffCfg);
        if (heavyChoice) {
          createWindupAttack(enemy, atk, atk.startupSec);
          return;
        }
        if (Math.random() < diffCfg.comboChance * 0.85) {
          enemy.comboStepRemaining = 1;
          enemy.nextComboKind = 'light';
        }
        executeImmediateAttack(enemy, atk, 0.48 * thinkScale, false);
        return;
      }
      if (activeMeleeAttackers >= 2 && absDx < 185 && Math.random() < 0.4) {
        enemy.aiIntent = 'strafe';
        enemy.aiThinkTimer = 0.28 * thinkScale;
      } else {
        enemy.aiIntent = 'approach';
        enemy.aiThinkTimer = 0.25 * thinkScale;
      }
    }
  }

  // Execute movement intent smoothly
  if (enemy.y >= GROUND_Y - 1) {
    if (enemy.aiIntent === 'approach') {
      enemy.vx = enemy.facing * enemy.speed;
      enemy.animState = enemy.speed >= 235 ? 'run' : 'walk';
    } else if (enemy.aiIntent === 'retreat') {
      enemy.vx = -enemy.facing * enemy.speed * 0.94;
      enemy.animState = 'walk';
      if (enemy.x < 85 || enemy.x > ARENA_WIDTH - 85) {
        enemy.vx = -enemy.vx;
      }
    } else if (enemy.aiIntent === 'strafe') {
      const orbitDir = Math.sin(enemy.animTime * 2.5 + enemy.aiPatternIndex) >= 0 ? 1 : -1;
      enemy.vx = orbitDir * enemy.speed * 0.62;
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
