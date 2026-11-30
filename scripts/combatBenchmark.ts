import type { DungeonDifficultyTier, DungeonEncounterState } from '../src/types/game.ts';
import { getBossSpecForDungeonLevel, getDungeonDifficultyConfig, getShadowArmorById } from '../src/data/shadowDungeonData.ts';
import { generateRoomsForDungeonFloor } from '../server/dungeonService.ts';
import { buildPlayerCombatProfile } from '../src/components/Combat/ShadowDungeon/fitnessEquipmentBridge.ts';
import {
  createArenaSimulation,
  createEmptyInputFrame,
  stepArenaSimulation,
  type ArenaInputFrame,
  type ArenaSimulationState,
} from '../src/components/Combat/ShadowDungeon/combatSimulation.ts';
import { GROUND_Y, type FighterEntity } from '../src/components/Combat/ShadowDungeon/types.ts';

type BotBehavior =
  | 'light_spam'
  | 'heavy_spam'
  | 'stand_still'
  | 'dodge_spam'
  | 'block_only'
  | 'attack_no_def'
  | 'skilled_reactive';

interface RunResult {
  label: string;
  outcome: 'victory' | 'defeat' | 'timeout';
  durationSec: number;
  damageDealt: number;
  damageTaken: number;
  playerHitRatePct: number;
  enemyAttacksAttempted: number;
  enemyAttacksPerMin: number;
  enemyAttacksLanded: number;
  enemyHitRatePct: number;
  dodgeRatePct: number;
  blocksTriggered: number;
  perfectParries: number;
  playerInterrupted: number;
  bossPhasesReached: number;
  remainingHpPct: number;
}

function makeTestProfile(dungeonLevel: number, tier: 'starter' | 'mid' = 'mid') {
  const heroLevel = tier === 'starter' ? 1 : 10;
  const attrs =
    tier === 'starter'
      ? { strength: 10, discipline: 10, intelligence: 10, vitality: 10, agility: 10, resilience: 10 }
      : { strength: 25, discipline: 20, intelligence: 16, vitality: 22, agility: 20, resilience: 20 };

  const weaponId = tier === 'starter' ? 'shadow_gauntlets' : 'dusk_katana';
  const armorId = tier === 'starter' ? 'initiate_shroud' : 'vanguard_plate';
  const armor = getShadowArmorById(armorId);
  const serverMaxHp = Math.round(
    (165 + heroLevel * 12 + attrs.resilience * 2.2 + attrs.vitality * 1.8 + dungeonLevel * 7) *
      (1 + armor.defenseBonusPct * 0.004)
  );

  return buildPlayerCombatProfile({
    heroId: 'aether_blade',
    heroLevel,
    dungeonLevel,
    rpgAttributes: attrs,
    equippedWeaponId: weaponId,
    equippedArmorId: armorId,
    serverMaxHp,
  });
}

function makeEncounter(
  dungeonLevel: number,
  difficultyTier: DungeonDifficultyTier,
  roomIndex: number,
  profileMaxHp: number
): DungeonEncounterState {
  const encounterId = `sim_${dungeonLevel}_${difficultyTier}_r${roomIndex}`;
  const spec = getBossSpecForDungeonLevel(dungeonLevel, difficultyTier);
  const rooms = generateRoomsForDungeonFloor(encounterId, dungeonLevel, difficultyTier);
  return {
    encounterId,
    level: dungeonLevel,
    bossId: spec.template.bossId,
    bossName: spec.template.bossName,
    bossTitle: spec.template.bossTitle,
    realmName: spec.template.realmName,
    artworkKey: spec.template.artworkKey,
    difficulty: spec.template.difficulty,
    difficultyTier,
    element: spec.template.element,
    tierNumber: spec.tierNumber,
    tierRangeLabel: spec.tierRangeLabel,
    bossHp: spec.bossMaxHp,
    bossMaxHp: spec.bossMaxHp,
    bossAtk: spec.bossAtk,
    bossDef: spec.bossDef,
    playerHp: profileMaxHp,
    playerMaxHp: profileMaxHp,
    playerStamina: 100,
    equippedWeaponId: 'shadow_gauntlets',
    equippedArmorId: 'initiate_shroud',
    rooms,
    currentRoomIndex: roomIndex,
    clearedRoomIndices: [],
    roomStartedAt: Date.now(),
    turnCount: 1,
    comboCount: 0,
    telegraphActive: false,
    telegraphText: null,
    phase: 1,
    adaptedStrike: null,
    bossGuarding: false,
    status: 'active',
    startedAt: new Date().toISOString(),
    rewardXp: spec.rewardXp,
    rewardGold: spec.rewardGold,
  };
}

function pickNearestEnemy(sim: ArenaSimulationState): FighterEntity | null {
  const alive = sim.enemies.filter(e => e.hp > 0 && e.animState !== 'death');
  if (alive.length === 0) return null;
  alive.sort((a, b) => Math.abs(a.x - sim.player.x) - Math.abs(b.x - sim.player.x));
  return alive[0];
}

function computeBotInput(
  behavior: BotBehavior,
  sim: ArenaSimulationState,
  frameIdx: number
): ArenaInputFrame {
  const input = createEmptyInputFrame();
  const p = sim.player;
  const target = pickNearestEnemy(sim);
  if (!target) return input;

  const dx = target.x - p.x;
  const absDx = Math.abs(dx);
  const dirToTarget = dx >= 0 ? 'moveRight' : 'moveLeft';
  const dirAway = dx >= 0 ? 'moveLeft' : 'moveRight';

  switch (behavior) {
    case 'stand_still':
      return input;

    case 'dodge_spam':
      input.held[frameIdx % 120 < 60 ? dirAway : dirToTarget] = true;
      if (frameIdx % 4 === 0) input.justPressed.add('dodge');
      return input;

    case 'block_only':
      if (p.facing !== (dx >= 0 ? 1 : -1)) {
        input.held[dirToTarget] = true;
      } else {
        input.held.block = true;
      }
      return input;

    case 'light_spam':
      if (absDx > 78) input.held[dirToTarget] = true;
      if (absDx <= 110 && frameIdx % 4 === 0) input.justPressed.add('lightAttack');
      return input;

    case 'heavy_spam':
      if (absDx > 86) input.held[dirToTarget] = true;
      if (absDx <= 125 && frameIdx % 6 === 0) input.justPressed.add('heavyAttack');
      return input;

    case 'attack_no_def':
      if (absDx > 82) input.held[dirToTarget] = true;
      if (absDx <= 135) {
        if (p.specialCooldown <= 0 && p.stamina >= 40) {
          input.justPressed.add('specialAttack');
        } else if (frameIdx % 26 === 0 && p.stamina >= 35) {
          input.justPressed.add('heavyAttack');
        } else if (frameIdx % 5 === 0) {
          input.justPressed.add('lightAttack');
        }
      }
      return input;

    case 'skilled_reactive': {
      // 1. Evade imminent ground hazards (jump groundOnly shockwaves/rifts, dodge non-ground hazards)
      const dangerousHaz = sim.hazards.find(
        h => !h.detonated && Math.abs(p.x - h.x) <= h.radius + 26 && h.warningSec - h.elapsedSec < 0.28
      );
      if (dangerousHaz) {
        if (dangerousHaz.groundOnly && p.y >= GROUND_Y - 1 && p.stamina >= 10) {
          input.justPressed.add('jump');
        } else if (p.dodgeCooldown <= 0 && p.stamina >= 16) {
          const safeDir = p.x >= dangerousHaz.x && p.x < 840 ? 'moveRight' : p.x > 120 ? 'moveLeft' : 'moveRight';
          input.held[safeDir] = true;
          input.justPressed.add('dodge');
        } else if (p.y >= GROUND_Y - 1 && p.stamina >= 10) {
          input.justPressed.add('jump');
        }
        return input;
      }

      // 2. React to incoming enemy projectiles
      const threatProj = sim.projectiles.find(
        pr => !pr.ownerIsPlayer && Math.abs(pr.x - p.x) < 115 && Math.sign(pr.vx) === Math.sign(p.x - pr.x)
      );
      if (threatProj) {
        if (threatProj.isUnblockable || threatProj.breaksGuard) {
          if (p.dodgeCooldown <= 0 && p.stamina >= 16) {
            input.held[dirToTarget] = true;
            input.justPressed.add('dodge');
          } else if (p.y >= GROUND_Y - 1 && p.stamina >= 10) {
            input.justPressed.add('jump');
          }
        } else if (p.y >= GROUND_Y - 1 && p.stamina >= 10 && Math.abs(threatProj.x - p.x) < 75) {
          input.justPressed.add('jump');
        } else if (p.stamina >= 16) {
          if (p.facing !== (dx >= 0 ? 1 : -1)) input.held[dirToTarget] = true;
          else input.held.block = true;
        }
        return input;
      }

      // 3. React to the most imminent nearby threatening enemy attack
      const threatCandidates = sim.enemies
        .filter(e => {
          if (e.hp <= 0) return false;
          const d = Math.abs(e.x - p.x);
          if (d > 195) return false;
          if (e.aiIntent === 'windup' && e.pendingEnemyAttack) return e.stateTimer <= 0.16;
          if (e.currentAttack && e.attackElapsed <= e.currentAttack.startupSec + e.currentAttack.activeSec) return true;
          return false;
        })
        .sort((a, b) => {
          const ta = a.currentAttack ? a.currentAttack.startupSec - a.attackElapsed : a.stateTimer + 0.07;
          const tb = b.currentAttack ? b.currentAttack.startupSec - b.attackElapsed : b.stateTimer + 0.07;
          return ta - tb;
        });
      const threatEnemy = threatCandidates[0];

      if (threatEnemy) {
        const incoming = threatEnemy.pendingEnemyAttack || threatEnemy.currentAttack;
        const mustDodge = Boolean(incoming?.isUnblockable || incoming?.breaksGuard);
        const enemyFacingPlayer = threatEnemy.facing === (p.x >= threatEnemy.x ? 1 : -1);
        const timeToActive = threatEnemy.currentAttack
          ? threatEnemy.currentAttack.startupSec - threatEnemy.attackElapsed
          : threatEnemy.stateTimer + 0.07;
        if (enemyFacingPlayer && timeToActive <= 0.16) {
          if (mustDodge) {
            if (timeToActive <= 0.13 && p.dodgeCooldown <= 0 && p.stamina >= 16) {
              const crossDir =
                threatEnemy.x > p.x && threatEnemy.x < 840
                  ? 'moveRight'
                  : threatEnemy.x < p.x && threatEnemy.x > 120
                  ? 'moveLeft'
                  : threatEnemy.x >= p.x
                  ? 'moveLeft'
                  : 'moveRight';
              input.held[crossDir] = true;
              input.justPressed.add('dodge');
              return input;
            } else if (timeToActive <= 0.14 && p.y >= GROUND_Y - 1 && p.stamina >= 10) {
              input.held[threatEnemy.x >= p.x ? 'moveLeft' : 'moveRight'] = true;
              input.justPressed.add('jump');
              return input;
            }
          } else if (
            timeToActive <= 0.095 &&
            p.parryLockoutTimer <= 0 &&
            p.stamina >= 6
          ) {
            if (p.facing !== (threatEnemy.x >= p.x ? 1 : -1)) {
              input.held[threatEnemy.x >= p.x ? 'moveRight' : 'moveLeft'] = true;
            } else {
              input.held.block = true;
            }
            return input;
          } else if (!mustDodge && p.parryLockoutTimer <= 0 && timeToActive > 0.095) {
            return input;
          } else if (p.dodgeCooldown <= 0 && p.stamina >= 16) {
            input.held[threatEnemy.x >= p.x ? 'moveLeft' : 'moveRight'] = true;
            input.justPressed.add('dodge');
            return input;
          } else if (p.stamina >= 16) {
            if (p.facing !== (threatEnemy.x >= p.x ? 1 : -1)) {
              input.held[threatEnemy.x >= p.x ? 'moveRight' : 'moveLeft'] = true;
            } else {
              input.held.block = true;
            }
            return input;
          }
        }
      }

      // 4. Check if ANY nearby enemy is about to strike (within 0.16s) or if standing in hazard
      const anyNearbyAttacking = sim.enemies.some(e => {
        if (e.hp <= 0 || Math.abs(e.x - p.x) > 152) return false;
        if (e.currentAttack) {
          return e.attackElapsed <= e.currentAttack.startupSec + e.currentAttack.activeSec;
        }
        return e.aiIntent === 'windup' && e.stateTimer <= 0.16;
      });
      const standingInImminentHaz = sim.hazards.find(
        h => !h.detonated && Math.abs(p.x - h.x) <= h.radius + 18 && h.warningSec - h.elapsedSec < 0.65
      );

      // 5. Offense & strict stamina reserve (always keep >= 16-18 stamina for dodge/parry!)
      if (standingInImminentHaz) {
        const safeDir =
          p.x >= standingInImminentHaz.x && p.x < 840
            ? 'moveRight'
            : p.x > 120
            ? 'moveLeft'
            : 'moveRight';
        input.held[safeDir] = true;
      } else if (absDx > 92) {
        input.held[dirToTarget] = true;
      } else if (anyNearbyAttacking) {
        return input;
      } else if (target.animState === 'block') {
        if (p.stamina >= 40) input.justPressed.add('heavyAttack');
      } else if (
        p.stamina >= 26 ||
        ((target.vulnerabilityTimer >= 0.3 || target.animState === 'stagger') && p.stamina >= 20)
      ) {
        if (p.specialCooldown <= 0 && p.stamina >= 42 && !target.hyperArmor) {
          input.justPressed.add('specialAttack');
        } else if (
          (target.vulnerabilityTimer >= 0.44 || target.animState === 'stagger') &&
          p.stamina >= 40 &&
          p.comboCooldownTimer <= 0
        ) {
          input.justPressed.add('heavyAttack');
        } else if (p.comboCooldownTimer <= 0 && frameIdx % 3 === 0) {
          input.justPressed.add('lightAttack');
        }
      } else if (absDx < 135 && p.facing === (dx >= 0 ? 1 : -1)) {
        return input;
      }
      return input;
    }
  }
}

function runScenario(params: {
  label: string;
  dungeonLevel: number;
  difficulty: DungeonDifficultyTier;
  roomIndex: number;
  behavior: BotBehavior;
  profileTier?: 'starter' | 'mid';
  bossStartHpPct?: number;
  maxSec?: number;
}): RunResult {
  const profile = makeTestProfile(params.dungeonLevel, params.profileTier ?? 'mid');
  const encounter = makeEncounter(params.dungeonLevel, params.difficulty, params.roomIndex, profile.maxHp);
  const sim = createArenaSimulation({
    encounter,
    playerName: 'AuditBot',
    profile,
    headless: true,
  });

  if (params.bossStartHpPct !== undefined) {
    const boss = sim.enemies.find(e => e.isBoss);
    if (boss) {
      boss.hp = Math.max(1, Math.round(boss.maxHp * params.bossStartHpPct));
    }
  }

  const dt = 1 / 60;
  const maxFrames = Math.round((params.maxSec ?? 60) * 60);
  let frame = 0;

  while (frame < maxFrames && sim.outcomePhase === 'fighting') {
    const input = computeBotInput(params.behavior, sim, frame);
    stepArenaSimulation({ sim, encounter, profile, input, dt });
    frame += 1;
  }

  const m = sim.metrics;
  const outcome =
    sim.outcomePhase === 'room_clearing' || sim.outcomePhase === 'victory'
      ? 'victory'
      : sim.outcomePhase === 'defeat'
      ? 'defeat'
      : 'timeout';

  const durationSec = Math.max(0.1, sim.totalElapsedSec);
  return {
    label: params.label,
    outcome,
    durationSec: Number(durationSec.toFixed(1)),
    damageDealt: Math.round(m.damageDealt),
    damageTaken: Math.round(m.damageTaken),
    playerHitRatePct:
      m.playerAttacksAttempted > 0
        ? Math.round((m.playerAttacksLanded / m.playerAttacksAttempted) * 100)
        : 0,
    enemyAttacksAttempted: m.enemyAttacksAttempted,
    enemyAttacksPerMin: Number(((m.enemyAttacksAttempted / durationSec) * 60).toFixed(1)),
    enemyAttacksLanded: m.enemyAttacksLanded,
    enemyHitRatePct:
      m.enemyAttacksAttempted > 0
        ? Math.round((m.enemyAttacksLanded / m.enemyAttacksAttempted) * 100)
        : 0,
    dodgeRatePct:
      m.dodgesAttempted > 0 ? Math.round((m.dodgesEvaded / m.dodgesAttempted) * 100) : 0,
    blocksTriggered: m.blocksTriggered,
    perfectParries: m.perfectParries,
    playerInterrupted: m.playerInterruptedCount,
    bossPhasesReached: m.bossPhasesReached,
    remainingHpPct: Math.round((sim.player.hp / Math.max(1, sim.player.maxHp)) * 100),
  };
}

function runFullDungeonRun(
  label: string,
  dungeonLevel: number,
  difficulty: DungeonDifficultyTier,
  behavior: BotBehavior,
  profileTier: 'starter' | 'mid' = 'mid'
): RunResult {
  const profile = makeTestProfile(dungeonLevel, profileTier);
  const diffCfg = getDungeonDifficultyConfig(difficulty);
  let currentHp = profile.maxHp;
  let totalDuration = 0;
  let totalDealt = 0;
  let totalTaken = 0;
  let pAtt = 0;
  let pHit = 0;
  let eAtt = 0;
  let eHit = 0;
  let dAtt = 0;
  let dEvade = 0;
  let blocks = 0;
  let parries = 0;
  let interrupted = 0;
  let maxBossPhase = 1;
  let finalOutcome: 'victory' | 'defeat' | 'timeout' = 'victory';

  for (let r = 0; r < 3; r++) {
    const enc = makeEncounter(dungeonLevel, difficulty, r, profile.maxHp);
    enc.playerHp = currentHp;
    const sim = createArenaSimulation({
      encounter: enc,
      playerName: 'DungeonBot',
      profile,
      headless: true,
    });
    const dt = 1 / 60;
    let frame = 0;
    while (frame < 3600 && sim.outcomePhase === 'fighting') {
      const input = computeBotInput(behavior, sim, frame);
      stepArenaSimulation({ sim, encounter: enc, profile, input, dt });
      frame += 1;
    }

    totalDuration += sim.totalElapsedSec;
    totalDealt += sim.metrics.damageDealt;
    totalTaken += sim.metrics.damageTaken;
    pAtt += sim.metrics.playerAttacksAttempted;
    pHit += sim.metrics.playerAttacksLanded;
    eAtt += sim.metrics.enemyAttacksAttempted;
    eHit += sim.metrics.enemyAttacksLanded;
    dAtt += sim.metrics.dodgesAttempted;
    dEvade += sim.metrics.dodgesEvaded;
    blocks += sim.metrics.blocksTriggered;
    parries += sim.metrics.perfectParries;
    interrupted += sim.metrics.playerInterruptedCount;
    maxBossPhase = Math.max(maxBossPhase, sim.metrics.bossPhasesReached);

    if (sim.outcomePhase === 'defeat') {
      finalOutcome = 'defeat';
      currentHp = 0;
      break;
    }
    if (sim.outcomePhase === 'fighting') {
      finalOutcome = 'timeout';
      currentHp = sim.player.hp;
      break;
    }
    if (r < 2) {
      currentHp = Math.min(
        profile.maxHp,
        Math.round(sim.player.hp + profile.maxHp * diffCfg.playerHealBetweenRoomsPct)
      );
    } else {
      currentHp = sim.player.hp;
    }
  }

  return {
    label,
    outcome: finalOutcome,
    durationSec: Number(totalDuration.toFixed(1)),
    damageDealt: Math.round(totalDealt),
    damageTaken: Math.round(totalTaken),
    playerHitRatePct: pAtt > 0 ? Math.round((pHit / pAtt) * 100) : 0,
    enemyAttacksAttempted: eAtt,
    enemyAttacksPerMin: Number(((eAtt / Math.max(0.1, totalDuration)) * 60).toFixed(1)),
    enemyAttacksLanded: eHit,
    enemyHitRatePct: eAtt > 0 ? Math.round((eHit / eAtt) * 100) : 0,
    dodgeRatePct: dAtt > 0 ? Math.round((dEvade / dAtt) * 100) : 0,
    blocksTriggered: blocks,
    perfectParries: parries,
    playerInterrupted: interrupted,
    bossPhasesReached: maxBossPhase,
    remainingHpPct: Math.round((currentHp / Math.max(1, profile.maxHp)) * 100),
  };
}

const results: RunResult[] = [
  // 9 Core Behavioral Tests
  runScenario({ label: '1. Light-Spam vs Room1 (Normal, Starter)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 0, behavior: 'light_spam', profileTier: 'starter' }),
  runScenario({ label: '1b. Light-Spam vs Boss (Normal, Mid)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 2, behavior: 'light_spam' }),
  runScenario({ label: '2. Heavy-Spam vs Boss (Normal, Mid)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 2, behavior: 'heavy_spam' }),
  runScenario({ label: '3. Stand Still vs Room1 (Normal)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 0, behavior: 'stand_still' }),
  runScenario({ label: '4. Continuous Dodge vs Boss (Normal)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 2, behavior: 'dodge_spam' }),
  runScenario({ label: '5. Block-Only vs Boss (Normal)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 2, behavior: 'block_only' }),
  runScenario({ label: '6. Attack No-Def vs Boss (Normal)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 2, behavior: 'attack_no_def' }),
  runScenario({ label: '7. Multi-Enemy Room2 (Hard, Light-Spam)', dungeonLevel: 3, difficulty: 'hard', roomIndex: 1, behavior: 'light_spam' }),
  runScenario({ label: '8. Elite/MiniBoss Room2 (Hard, Skilled)', dungeonLevel: 3, difficulty: 'hard', roomIndex: 1, behavior: 'skilled_reactive' }),
  runScenario({ label: '9a. Boss Phase 1 (100% HP, Skilled)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 2, behavior: 'skilled_reactive', bossStartHpPct: 1.0 }),
  runScenario({ label: '9b. Boss Phase 2 (60% HP, Skilled)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 2, behavior: 'skilled_reactive', bossStartHpPct: 0.6 }),
  runScenario({ label: '9c. Boss Phase 3 (28% HP, Skilled)', dungeonLevel: 1, difficulty: 'normal', roomIndex: 2, behavior: 'skilled_reactive', bossStartHpPct: 0.28 }),

  // Full 3-Room Floor Runs across Difficulties & Behaviors
  runFullDungeonRun('Full Lv.1 Normal · Light-Spam (Mid)', 1, 'normal', 'light_spam', 'mid'),
  runFullDungeonRun('Full Lv.1 Normal · Light-Spam (Starter)', 1, 'normal', 'light_spam', 'starter'),
  runFullDungeonRun('Full Lv.1 Normal · Skilled (Starter)', 1, 'normal', 'skilled_reactive', 'starter'),
  runFullDungeonRun('Full Lv.1 Normal · Skilled (Mid)', 1, 'normal', 'skilled_reactive', 'mid'),
  runFullDungeonRun('Full Lv.1 Hard · Light-Spam (Mid)', 1, 'hard', 'light_spam', 'mid'),
  runFullDungeonRun('Full Lv.1 Hard · Skilled (Mid)', 1, 'hard', 'skilled_reactive', 'mid'),
  runFullDungeonRun('Full Lv.1 Nightmare · Skilled (Mid)', 1, 'nightmare', 'skilled_reactive', 'mid'),
  runFullDungeonRun('Full Lv.1 Hell · Skilled (Mid)', 1, 'hell', 'skilled_reactive', 'mid'),
];

console.table(
  results.map(r => ({
    Scenario: r.label,
    Result: r.outcome,
    Sec: r.durationSec,
    HP_Left: `${r.remainingHpPct}%`,
    DmgOut: r.damageDealt,
    DmgIn: r.damageTaken,
    'E.Atk/m': r.enemyAttacksPerMin,
    'E.Hit%': `${r.enemyHitRatePct}%`,
    'P.Hit%': `${r.playerHitRatePct}%`,
    Parry: r.perfectParries,
    Int: r.playerInterrupted,
    Phase: r.bossPhasesReached,
  }))
);
