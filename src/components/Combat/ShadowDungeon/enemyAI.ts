import {
  ARENA_WIDTH,
  GROUND_Y,
  type ActiveAttackSpec,
  type FighterEntity,
  type ShadowParticle,
  type ShadowProjectile,
} from './types';
import { combatAudio } from './combatAudio';

export interface EnemyAIStepContext {
  dt: number;
  player: FighterEntity;
  allEnemies: FighterEntity[];
  spawnProjectile: (proj: ShadowProjectile) => void;
  spawnParticle: (p: ShadowParticle) => void;
  onBossPhase2?: (boss: FighterEntity) => void;
}

function buildEnemyAttackSpec(enemy: FighterEntity, kind: 'light' | 'heavy' | 'special'): ActiveAttackSpec {
  const arch = enemy.archetype || 'basic_warrior';
  const enrageMult = enemy.phase === 2 ? 1.18 : 1;
  const speedBoost = enemy.phase === 2 ? 0.85 : 1;

  if (kind === 'special') {
    const isBoss = arch === 'dungeon_boss';
    return {
      kind: 'special',
      animState: 'special_attack',
      startupSec: (isBoss ? 0.56 : 0.45) * speedBoost,
      activeSec: isBoss ? 0.24 : 0.18,
      recoverySec: (isBoss ? 0.48 : 0.38) * speedBoost,
      reachPx: isBoss ? 155 : 118,
      heightPx: isBoss ? 120 : 96,
      yOffsetPx: -55,
      damageMult: (isBoss ? 1.68 : 1.45) * enrageMult,
      staminaCost: 0,
      knockbackX: isBoss ? 380 : 280,
      knockbackY: -220,
      staggerSec: 0.34,
      breaksGuard: true,
      isUnblockable: false,
      lungeVx: isBoss ? 220 : 180,
      trailColor: enemy.eyeHex,
    };
  }

  if (kind === 'heavy') {
    const isBrute = arch === 'heavy_brute' || arch === 'dungeon_boss';
    return {
      kind: 'heavy',
      animState: 'heavy_attack',
      startupSec: (isBrute ? 0.46 : 0.34) * speedBoost,
      activeSec: 0.18,
      recoverySec: (isBrute ? 0.42 : 0.32) * speedBoost,
      reachPx: isBrute ? 124 : 96,
      heightPx: 92,
      yOffsetPx: -48,
      damageMult: (isBrute ? 1.38 : 1.24) * enrageMult,
      staminaCost: 0,
      knockbackX: isBrute ? 320 : 220,
      knockbackY: -150,
      staggerSec: 0.26,
      breaksGuard: isBrute,
      lungeVx: isBrute ? 120 : 140,
      trailColor: enemy.rimHex,
    };
  }

  const fast = arch === 'fast_assassin' || arch === 'elite_shadow';
  return {
    kind: 'light_1',
    animState: 'light_attack',
    startupSec: (fast ? 0.16 : 0.22) * speedBoost,
    activeSec: 0.14,
    recoverySec: (fast ? 0.2 : 0.28) * speedBoost,
    reachPx: arch === 'defensive_guardian' ? 105 : fast ? 80 : 88,
    heightPx: 74,
    yOffsetPx: -46,
    damageMult: 0.92 * enrageMult,
    staminaCost: 0,
    knockbackX: 150,
    knockbackY: -60,
    staggerSec: 0.16,
    breaksGuard: false,
    lungeVx: fast ? 175 : 95,
    trailColor: enemy.rimHex,
  };
}

export function stepEnemyAI(enemy: FighterEntity, ctx: EnemyAIStepContext): void {
  const { dt, player, spawnProjectile, spawnParticle, onBossPhase2 } = ctx;

  if (enemy.hp <= 0 || enemy.animState === 'death') {
    enemy.vx *= Math.pow(0.05, dt);
    return;
  }

  // Dramatic drop-in entrance
  if (enemy.spawnDropTimer > 0) {
    enemy.spawnDropTimer = Math.max(0, enemy.spawnDropTimer - dt);
    return;
  }

  // Boss Phase 2 Enrage Transition (<= 50% HP)
  if (enemy.isBoss && enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.5) {
    enemy.phase = 2;
    enemy.telegraphText = `PHASE 2 ENRAGE — ${enemy.name} unleashes full shadow power!`;
    enemy.telegraphTimer = 2.4;
    enemy.speed = Math.round(enemy.speed * 1.16);
    combatAudio.playTelegraph();
    for (let i = 0; i < 18; i++) {
      const ang = (Math.PI * 2 * i) / 18;
      spawnParticle({
        x: enemy.x,
        y: enemy.y - 54,
        vx: Math.cos(ang) * (140 + Math.random() * 140),
        vy: Math.sin(ang) * (120 + Math.random() * 120) - 40,
        size: 4 + Math.random() * 4,
        color: enemy.eyeHex,
        alpha: 1,
        life: 0.55,
        maxLife: 0.55,
        kind: 'ember',
      });
    }
    onBossPhase2?.(enemy);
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
    }
    return;
  }

  if (enemy.animState === 'dodge') {
    enemy.stateTimer -= dt;
    if (enemy.stateTimer <= 0) {
      enemy.animState = 'idle';
      enemy.vx = 0;
    }
    return;
  }

  // Ongoing melee attack execution
  if (enemy.currentAttack) {
    return;
  }

  // Telegraphed Windup state before Heavy or Special
  if (enemy.aiIntent === 'windup' && enemy.pendingEnemyAttack) {
    enemy.stateTimer -= dt;
    enemy.vx *= Math.pow(0.08, dt);
    enemy.facing = player.x >= enemy.x ? 1 : -1;
    if (Math.random() < 0.4) {
      spawnParticle({
        x: enemy.x + (Math.random() - 0.5) * 44,
        y: enemy.y - 45 + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 30,
        vy: -50 - Math.random() * 60,
        size: 3,
        color: enemy.eyeHex,
        alpha: 0.9,
        life: 0.28,
        maxLife: 0.28,
        kind: 'spark',
      });
    }
    if (enemy.stateTimer <= 0) {
      const atk = enemy.pendingEnemyAttack;
      enemy.pendingEnemyAttack = null;
      enemy.aiIntent = 'attack';
      enemy.currentAttack = atk;
      enemy.attackElapsed = 0;
      enemy.attackHitIds.clear();
      enemy.animState = atk.animState;
      enemy.animTime = 0;
      enemy.hyperArmor = enemy.archetype === 'heavy_brute' || enemy.isBoss;
      enemy.vx = enemy.facing * atk.lungeVx;
      combatAudio.playSwing(atk.kind !== 'light_1');

      // Boss or Ranged special fires projectile wave too
      if (atk.kind === 'special' && (enemy.isBoss || enemy.archetype === 'ranged_shadow')) {
        spawnProjectile({
          id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ownerIsPlayer: false,
          x: enemy.x + enemy.facing * 42,
          y: enemy.y - 54,
          vx: enemy.facing * (enemy.phase === 2 ? 430 : 360),
          vy: 0,
          radius: enemy.isBoss ? 17 : 12,
          damage: Math.round(enemy.atk * 1.15),
          color: enemy.rimHex,
          coreColor: enemy.eyeHex,
          breaksGuard: false,
          life: 2.2,
          trail: [],
        });
        combatAudio.playSpecial();
      }
    }
    return;
  }

  // Active guard state for Guardian / Elite / Boss
  if (enemy.aiIntent === 'block') {
    enemy.stateTimer -= dt;
    enemy.vx *= Math.pow(0.1, dt);
    enemy.facing = player.x >= enemy.x ? 1 : -1;
    enemy.animState = 'block';
    if (enemy.stateTimer <= 0) {
      enemy.aiIntent = 'idle';
      enemy.animState = 'idle';
      enemy.aiThinkTimer = 0.22;
    }
    return;
  }

  const dx = player.x - enemy.x;
  const absDx = Math.abs(dx);
  enemy.facing = dx >= 0 ? 1 : -1;

  enemy.aiThinkTimer -= dt;
  const arch = enemy.archetype || 'basic_warrior';

  if (enemy.aiThinkTimer <= 0) {
    // Choose next tactical behavior
    const playerAttacking = Boolean(player.currentAttack);
    const roll = Math.random();

    if (arch === 'ranged_shadow') {
      if (absDx < 175 && roll < 0.72) {
        if (roll < 0.35 && enemy.dodgeCooldown <= 0) {
          // Backstep dodge away from player
          enemy.animState = 'dodge';
          enemy.stateTimer = 0.26;
          enemy.iframeTimer = 0.2;
          enemy.dodgeCooldown = 1.9;
          enemy.vx = -enemy.facing * 420;
          combatAudio.playDodge();
          return;
        }
        enemy.aiIntent = 'retreat';
        enemy.aiThinkTimer = 0.45;
      } else if (absDx >= 165 && enemy.specialCooldown <= 0) {
        enemy.specialCooldown = 2.0 + Math.random() * 0.7;
        enemy.aiIntent = 'windup';
        enemy.pendingEnemyAttack = {
          kind: 'light_1',
          animState: 'special_attack',
          startupSec: 0.34,
          activeSec: 0.12,
          recoverySec: 0.3,
          reachPx: 40,
          heightPx: 40,
          yOffsetPx: -46,
          damageMult: 0.85,
          staminaCost: 0,
          knockbackX: 110,
          knockbackY: -40,
          staggerSec: 0.14,
          breaksGuard: false,
          lungeVx: 0,
          trailColor: enemy.eyeHex,
        };
        enemy.stateTimer = 0.28;
        enemy.animState = 'idle';
        // Shoot projectile upon release by marking ranged windup
        spawnProjectile({
          id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ownerIsPlayer: false,
          x: enemy.x + enemy.facing * 32,
          y: enemy.y - 54,
          vx: enemy.facing * 355,
          vy: 0,
          radius: 11,
          damage: Math.round(enemy.atk * 0.98),
          color: enemy.rimHex,
          coreColor: enemy.eyeHex,
          breaksGuard: false,
          life: 2.4,
          trail: [],
        });
        combatAudio.playTelegraph();
        enemy.pendingEnemyAttack = null;
        enemy.aiIntent = 'strafe';
        enemy.aiThinkTimer = 0.7;
        enemy.animState = 'light_attack';
        enemy.stateTimer = 0.25;
        return;
      } else {
        enemy.aiIntent = absDx > 390 ? 'approach' : 'strafe';
        enemy.aiThinkTimer = 0.4;
      }
    } else if (arch === 'defensive_guardian' || arch === 'elite_shadow') {
      if (playerAttacking && absDx < 150 && roll < (arch === 'defensive_guardian' ? 0.65 : 0.42)) {
        enemy.aiIntent = 'block';
        enemy.stateTimer = 0.75 + Math.random() * 0.45;
        enemy.animState = 'block';
        return;
      }
      if (arch === 'elite_shadow' && playerAttacking && absDx < 140 && enemy.dodgeCooldown <= 0 && roll < 0.38) {
        enemy.animState = 'dodge';
        enemy.stateTimer = 0.24;
        enemy.iframeTimer = 0.2;
        enemy.dodgeCooldown = 2.0;
        enemy.vx = -enemy.facing * 430;
        combatAudio.playDodge();
        return;
      }
      if (absDx <= 112) {
        if (roll < 0.35 && enemy.specialCooldown <= 0) {
          enemy.specialCooldown = 4.2;
          enemy.pendingEnemyAttack = buildEnemyAttackSpec(enemy, 'heavy');
          enemy.aiIntent = 'windup';
          enemy.stateTimer = 0.36;
          combatAudio.playTelegraph();
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light');
        enemy.currentAttack = atk;
        enemy.attackElapsed = 0;
        enemy.attackHitIds.clear();
        enemy.animState = atk.animState;
        enemy.animTime = 0;
        enemy.vx = enemy.facing * atk.lungeVx;
        combatAudio.playSwing(false);
        enemy.aiThinkTimer = 0.55;
        return;
      }
      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.32;
    } else if (arch === 'fast_assassin') {
      if (playerAttacking && absDx < 130 && enemy.dodgeCooldown <= 0 && roll < 0.52) {
        enemy.animState = 'dodge';
        enemy.stateTimer = 0.22;
        enemy.iframeTimer = 0.2;
        enemy.dodgeCooldown = 1.6;
        // Assassin dashes behind or back
        enemy.vx = (roll < 0.26 ? enemy.facing : -enemy.facing) * 520;
        combatAudio.playDodge();
        return;
      }
      if (absDx <= 88) {
        const atk = buildEnemyAttackSpec(enemy, roll < 0.3 ? 'heavy' : 'light');
        enemy.currentAttack = atk;
        enemy.attackElapsed = 0;
        enemy.attackHitIds.clear();
        enemy.animState = atk.animState;
        enemy.animTime = 0;
        enemy.vx = enemy.facing * atk.lungeVx;
        combatAudio.playSwing(atk.kind === 'heavy');
        enemy.aiThinkTimer = 0.38;
        return;
      }
      // Dash lunge if mid-range
      if (absDx > 150 && absDx < 280 && roll < 0.4 && enemy.dodgeCooldown <= 0) {
        enemy.animState = 'dodge';
        enemy.stateTimer = 0.2;
        enemy.iframeTimer = 0.14;
        enemy.dodgeCooldown = 1.8;
        enemy.vx = enemy.facing * 520;
        combatAudio.playDodge();
        return;
      }
      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.24;
    } else if (arch === 'heavy_brute') {
      if (absDx <= 118) {
        if (roll < 0.52) {
          enemy.pendingEnemyAttack = buildEnemyAttackSpec(enemy, 'heavy');
          enemy.aiIntent = 'windup';
          enemy.stateTimer = 0.48;
          enemy.telegraphText = `${enemy.name} winds up an Obsidian Crusher!`;
          enemy.telegraphTimer = 0.65;
          combatAudio.playTelegraph();
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light');
        enemy.currentAttack = atk;
        enemy.attackElapsed = 0;
        enemy.attackHitIds.clear();
        enemy.animState = atk.animState;
        enemy.animTime = 0;
        enemy.hyperArmor = true;
        enemy.vx = enemy.facing * atk.lungeVx;
        combatAudio.playSwing(true);
        enemy.aiThinkTimer = 0.68;
        return;
      }
      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.35;
    } else if (arch === 'dungeon_boss') {
      if (playerAttacking && absDx < 145 && roll < (enemy.phase === 2 ? 0.32 : 0.22)) {
        enemy.aiIntent = 'block';
        enemy.stateTimer = 0.55;
        enemy.animState = 'block';
        return;
      }
      if (enemy.specialCooldown <= 0 && absDx <= 260 && roll < (enemy.phase === 2 ? 0.55 : 0.38)) {
        enemy.specialCooldown = enemy.phase === 2 ? 3.8 : 5.2;
        enemy.pendingEnemyAttack = buildEnemyAttackSpec(enemy, 'special');
        enemy.aiIntent = 'windup';
        enemy.stateTimer = enemy.phase === 2 ? 0.45 : 0.58;
        enemy.telegraphText =
          enemy.telegraphText ||
          `${enemy.name} channels a Signature Strike — Dodge or Block!`;
        enemy.telegraphTimer = 0.9;
        combatAudio.playTelegraph();
        return;
      }
      if (absDx <= 128) {
        if (roll < 0.44) {
          enemy.pendingEnemyAttack = buildEnemyAttackSpec(enemy, 'heavy');
          enemy.aiIntent = 'windup';
          enemy.stateTimer = 0.32;
          combatAudio.playTelegraph();
          return;
        }
        const atk = buildEnemyAttackSpec(enemy, 'light');
        enemy.currentAttack = atk;
        enemy.attackElapsed = 0;
        enemy.attackHitIds.clear();
        enemy.animState = atk.animState;
        enemy.animTime = 0;
        enemy.vx = enemy.facing * atk.lungeVx;
        combatAudio.playSwing(false);
        enemy.aiThinkTimer = enemy.phase === 2 ? 0.34 : 0.48;
        return;
      }
      // Boss leap or shadow dash to close large gaps
      if (absDx > 270 && enemy.dodgeCooldown <= 0 && roll < 0.45) {
        enemy.dodgeCooldown = 2.4;
        enemy.vx = enemy.facing * 360;
        if (enemy.y >= GROUND_Y - 1) {
          enemy.vy = -440;
          enemy.animState = 'jump';
        }
        enemy.aiThinkTimer = 0.45;
        return;
      }
      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.26;
    } else {
      // basic_warrior
      if (absDx <= 92) {
        const atk = buildEnemyAttackSpec(enemy, roll < 0.25 ? 'heavy' : 'light');
        enemy.currentAttack = atk;
        enemy.attackElapsed = 0;
        enemy.attackHitIds.clear();
        enemy.animState = atk.animState;
        enemy.animTime = 0;
        enemy.vx = enemy.facing * atk.lungeVx;
        combatAudio.playSwing(atk.kind === 'heavy');
        enemy.aiThinkTimer = 0.58;
        return;
      }
      enemy.aiIntent = 'approach';
      enemy.aiThinkTimer = 0.3;
    }
  }

  // Execute movement intent
  if (enemy.y >= GROUND_Y - 1) {
    if (enemy.aiIntent === 'approach') {
      enemy.vx = enemy.facing * enemy.speed;
      enemy.animState = enemy.speed >= 240 ? 'run' : 'walk';
    } else if (enemy.aiIntent === 'retreat') {
      enemy.vx = -enemy.facing * enemy.speed * 0.92;
      enemy.animState = 'walk';
      // Keep away from edges
      if (enemy.x < 90 || enemy.x > ARENA_WIDTH - 90) {
        enemy.vx = -enemy.vx;
      }
    } else {
      enemy.vx *= Math.pow(0.08, dt);
      if (Math.abs(enemy.vx) < 12) enemy.animState = 'idle';
    }
  }
}
