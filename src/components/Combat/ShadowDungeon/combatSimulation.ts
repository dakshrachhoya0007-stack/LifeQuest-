import type {
  DungeonDifficultyTier,
  DungeonEncounterState,
  ShadowDungeonEnemySpec,
} from '../../../types/game';
import {
  ENEMY_ARCHETYPE_META,
  getDungeonDifficultyConfig,
  normalizeDungeonDifficulty,
} from '../../../data/shadowDungeonData';
import {
  ARENA_WIDTH,
  GROUND_Y,
  type ActiveAttackSpec,
  type AfterimageGhost,
  type ControlActionKey,
  type FighterEntity,
  type FloatingCombatText,
  type PlayerCombatProfile,
  type ShadowHazardZone,
  type ShadowParticle,
  type ShadowProjectile,
  type SlashArcEffect,
} from './types';
import { combatAudio } from './combatAudio';
import { getEnemyBasePoise, stepEnemyAI } from './enemyAI';

export const GRAVITY = 1580;

export interface CombatBox {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

export interface CombatTelemetry {
  damageDealt: number;
  damageTaken: number;
  playerAttacksAttempted: number;
  playerAttacksLanded: number;
  enemyAttacksAttempted: number;
  enemyAttacksLanded: number;
  dodgesAttempted: number;
  dodgesEvaded: number;
  blocksTriggered: number;
  perfectParries: number;
  playerInterruptedCount: number;
  enemiesDefeated: number;
  bossPhasesReached: number;
}

export interface ArenaInputFrame {
  held: Record<ControlActionKey, boolean>;
  justPressed: Set<ControlActionKey>;
  touchAxis: number;
}

export interface ArenaSimulationState {
  encounterId: string;
  roomIndex: number;
  player: FighterEntity;
  enemies: FighterEntity[];
  pendingAmbushSpecs: ShadowDungeonEnemySpec[];
  ambushTriggered: boolean;
  ambushPortals: Array<{
    spec: ShadowDungeonEnemySpec;
    x: number;
    remainingSec: number;
    maxSec: number;
    color: string;
  }>;
  ambushBanner: string | null;
  ambushBannerTimer: number;
  hazards: ShadowHazardZone[];
  ambientHazardTimer: number;
  playerLightSpamCount: number;
  playerSpamDecayTimer: number;
  projectiles: ShadowProjectile[];
  particles: ShadowParticle[];
  slashArcs: SlashArcEffect[];
  afterimages: AfterimageGhost[];
  floatingTexts: FloatingCombatText[];
  shakeIntensity: number;
  hitStopTimer: number;
  roomTransitionAlpha: number;
  timeSec: number;
  roomElapsedSec: number;
  totalElapsedSec: number;
  damageDealtInRoom: number;
  totalDamageDealt: number;
  comboHitStreak: number;
  comboResetTimer: number;
  outcomePhase: 'fighting' | 'room_clearing' | 'victory' | 'defeat';
  outcomeDelayTimer: number;
  roomClearSubmitted: boolean;
  defeatSubmitted: boolean;
  headless: boolean;
  metrics: CombatTelemetry;
}

export function createEmptyInputFrame(): ArenaInputFrame {
  return {
    held: {
      moveLeft: false,
      moveRight: false,
      jump: false,
      crouch: false,
      lightAttack: false,
      heavyAttack: false,
      specialAttack: false,
      block: false,
      dodge: false,
    },
    justPressed: new Set<ControlActionKey>(),
    touchAxis: 0,
  };
}

export function createFighterFromSpec(
  encounter: DungeonEncounterState,
  spec: ShadowDungeonEnemySpec,
  idx: number,
  spawnX?: number
): FighterEntity {
  const meta = ENEMY_ARCHETYPE_META[spec.archetype] || ENEMY_ARCHETYPE_META.basic_warrior;
  const difficultyTier = normalizeDungeonDifficulty(encounter.difficultyTier);
  const bossTierTint =
    spec.isBoss && encounter.element === 'Earth'
      ? '#F97316'
      : spec.isBoss && encounter.element === 'Water'
      ? '#00D9FF'
      : spec.isBoss && encounter.element === 'Sand'
      ? '#FBBF24'
      : spec.isBoss && encounter.element === 'Void'
      ? '#E879F9'
      : spec.isMiniBoss
      ? '#FBBF24'
      : meta.rimHex;

  const scale = spec.isMiniBoss ? meta.scale * 1.12 : meta.scale;
  const maxPoise = getEnemyBasePoise(spec.archetype, spec.isBoss, spec.isMiniBoss);

  return {
    id: spec.id,
    name: spec.name,
    title: spec.title,
    isPlayer: false,
    archetype: spec.archetype,
    isBoss: spec.isBoss,
    isMiniBoss: spec.isMiniBoss,
    spawnWave: spec.spawnWave ?? 1,
    difficultyTier,
    x: spawnX ?? ARENA_WIDTH - 150 - idx * 105,
    y: GROUND_Y - 110 - idx * 24,
    vx: 0,
    vy: 0,
    facing: -1,
    width: 46 * scale,
    height: 98 * scale,
    scale,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    atk: spec.atk,
    def: spec.def,
    stamina: 100,
    maxStamina: 100,
    speed: spec.speed,
    animState: 'fall',
    animTime: 0,
    stateTimer: 0,
    currentAttack: null,
    attackElapsed: 0,
    attackHitIds: new Set<string>(),
    comboStep: 0,
    comboQueueTimer: 0,
    queuedNextLight: false,
    specialCooldown: 1.15 + idx * 0.4,
    dodgeCooldown: 0.7,
    iframeTimer: 0,
    blockStaminaDrain: 0,
    blockStartTimer: 0,
    guardMeter: 100,
    hitFlashTimer: 0,
    hyperArmor: false,
    vulnerabilityTimer: 0,
    poiseHealth: maxPoise,
    maxPoise,
    poiseRegenDelay: 0,
    staminaRegenDelay: 0,
    parryLockoutTimer: 0,
    blockLockTimer: 0,
    consecutiveHurtHits: 0,
    antiStunlockTimer: 0,
    attackCooldownTimer: 0,
    phase: 1,
    aiThinkTimer: 0.22 + idx * 0.14,
    aiIntent: 'idle',
    telegraphText: spec.isBoss
      ? `${spec.name} enters the Throne Chamber (${difficultyTier.toUpperCase()})!`
      : spec.isMiniBoss
      ? `Mini-Boss ${spec.name} blocks the Sanctum!`
      : null,
    telegraphTimer: spec.isBoss ? 1.8 : spec.isMiniBoss ? 1.4 : 0,
    pendingEnemyAttack: null,
    spawnDropTimer: 0.24 + idx * 0.1,
    comboStepRemaining: 0,
    nextComboKind: null,
    lastBlockedHits: 0,
    aiPatternIndex: idx,
    weaponStyle: meta.weaponStyle,
    armorStyle: spec.isBoss
      ? 'sovereign_mail'
      : spec.archetype === 'defensive_guardian' || spec.isMiniBoss
      ? 'citadel_plate'
      : 'light_shroud',
    rimHex: bossTierTint,
    eyeHex: meta.eyeHex,
    auraHex: bossTierTint,
  };
}

export function splitRoomWaveEnemies(
  encounter: DungeonEncounterState,
  roomIndex: number
): {
  wave1: FighterEntity[];
  wave2Specs: ShadowDungeonEnemySpec[];
} {
  const room = encounter.rooms[roomIndex];
  if (!room) return { wave1: [], wave2Specs: [] };
  const wave1Specs = room.enemies.filter(e => e.spawnWave !== 2);
  const wave2Specs = room.enemies.filter(e => e.spawnWave === 2);
  const initialSpecs = wave1Specs.length > 0 ? wave1Specs : room.enemies;
  return {
    wave1: initialSpecs.map((spec, idx) => createFighterFromSpec(encounter, spec, idx)),
    wave2Specs: wave1Specs.length > 0 ? wave2Specs : [],
  };
}

export function createPlayerEntity(
  playerName: string,
  profile: PlayerCombatProfile,
  hp: number
): FighterEntity {
  const basePoise = 28 + Math.round(profile.poise * 0.6);
  return {
    id: 'player',
    name: playerName,
    isPlayer: true,
    isBoss: false,
    x: 170,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing: 1,
    width: 46,
    height: 98,
    scale: 1,
    hp: Math.max(1, Math.min(profile.maxHp, hp)),
    maxHp: profile.maxHp,
    atk: profile.baseLightDamage,
    def: 0,
    stamina: profile.maxStamina,
    maxStamina: profile.maxStamina,
    speed: profile.moveSpeed,
    animState: 'idle',
    animTime: 0,
    stateTimer: 0,
    currentAttack: null,
    attackElapsed: 0,
    attackHitIds: new Set<string>(),
    comboStep: 0,
    comboQueueTimer: 0,
    queuedNextLight: false,
    specialCooldown: 0,
    dodgeCooldown: 0,
    iframeTimer: 0,
    blockStaminaDrain: 0,
    blockStartTimer: 0,
    guardMeter: 100,
    hitFlashTimer: 0,
    hyperArmor: false,
    vulnerabilityTimer: 0,
    poiseHealth: basePoise,
    maxPoise: basePoise,
    poiseRegenDelay: 0,
    staminaRegenDelay: 0,
    parryLockoutTimer: 0,
    blockLockTimer: 0,
    consecutiveHurtHits: 0,
    antiStunlockTimer: 0,
    attackCooldownTimer: 0,
    phase: 1,
    aiThinkTimer: 0,
    aiIntent: 'idle',
    telegraphText: null,
    telegraphTimer: 0,
    pendingEnemyAttack: null,
    spawnDropTimer: 0,
    comboStepRemaining: 0,
    nextComboKind: null,
    lastBlockedHits: 0,
    aiPatternIndex: 0,
    weaponStyle: profile.weapon.style,
    armorStyle: profile.armor.style,
    rimHex: profile.rimHex,
    eyeHex: profile.eyeHex,
    auraHex: profile.auraHex,
  };
}

export function createArenaSimulation(params: {
  encounter: DungeonEncounterState;
  playerName: string;
  profile: PlayerCombatProfile;
  headless?: boolean;
}): ArenaSimulationState {
  const { encounter, playerName, profile, headless = false } = params;
  const split = splitRoomWaveEnemies(encounter, encounter.currentRoomIndex);
  return {
    encounterId: encounter.encounterId,
    roomIndex: encounter.currentRoomIndex,
    player: createPlayerEntity(playerName, profile, encounter.playerHp),
    enemies: split.wave1,
    pendingAmbushSpecs: split.wave2Specs,
    ambushTriggered: false,
    ambushPortals: [],
    ambushBanner: null,
    ambushBannerTimer: 0,
    hazards: [],
    ambientHazardTimer: 2.6,
    playerLightSpamCount: 0,
    playerSpamDecayTimer: 0,
    projectiles: [],
    particles: [],
    slashArcs: [],
    afterimages: [],
    floatingTexts: [],
    shakeIntensity: 0,
    hitStopTimer: 0,
    roomTransitionAlpha: headless ? 0 : 0.75,
    timeSec: 0,
    roomElapsedSec: 0,
    totalElapsedSec: 0,
    damageDealtInRoom: 0,
    totalDamageDealt: 0,
    comboHitStreak: 0,
    comboResetTimer: 0,
    outcomePhase:
      encounter.status === 'victory'
        ? 'victory'
        : encounter.status === 'defeat'
        ? 'defeat'
        : 'fighting',
    outcomeDelayTimer: 0,
    roomClearSubmitted: false,
    defeatSubmitted: false,
    headless,
    metrics: {
      damageDealt: 0,
      damageTaken: 0,
      playerAttacksAttempted: 0,
      playerAttacksLanded: 0,
      enemyAttacksAttempted: 0,
      enemyAttacksLanded: 0,
      dodgesAttempted: 0,
      dodgesEvaded: 0,
      blocksTriggered: 0,
      perfectParries: 0,
      playerInterruptedCount: 0,
      enemiesDefeated: 0,
      bossPhasesReached: 1,
    },
  };
}

export function computeFighterHurtbox(f: FighterEntity): CombatBox {
  const halfW = f.width * 0.5;
  const topY = f.animState === 'crouch' ? f.y - f.height * 0.56 : f.y - f.height;
  return {
    x1: f.x - halfW,
    x2: f.x + halfW,
    y1: topY,
    y2: f.y,
  };
}

export function computeAttackHitbox(f: FighterEntity, atk: ActiveAttackSpec): CombatBox {
  const reach = atk.reachPx * (f.isPlayer ? 1 : Math.max(0.96, f.scale * 0.94));
  const backPad = 10 * f.scale;
  const x1 = f.facing === 1 ? f.x - backPad : f.x + backPad - reach;
  const x2 = f.facing === 1 ? f.x - backPad + reach : f.x + backPad;
  const halfH = atk.heightPx * 0.5 * (f.isPlayer ? 1 : Math.max(1, f.scale * 0.96));
  const centerY = f.y + atk.yOffsetPx * (f.isPlayer ? 1 : Math.max(1, f.scale * 0.95));
  return {
    x1,
    x2,
    y1: centerY - halfH,
    y2: centerY + halfH,
  };
}

export function boxesOverlap(a: CombatBox, b: CombatBox): boolean {
  return a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;
}

export function buildPlayerAttack(
  sim: ArenaSimulationState,
  profile: PlayerCombatProfile,
  kind: 'light' | 'heavy' | 'special' | 'jump' | 'crouch'
): ActiveAttackSpec {
  const w = profile.weapon;
  const spd = 1 / w.speedMult;

  if (kind === 'special') {
    return {
      kind: 'special',
      animState: 'special_attack',
      startupSec: 0.19 * spd,
      activeSec: 0.2,
      recoverySec: 0.32 * spd,
      reachPx: w.reachPx + 54,
      heightPx: 110,
      yOffsetPx: -54,
      damageMult: profile.baseSpecialDamage / Math.max(1, profile.baseLightDamage),
      staminaCost: 30,
      knockbackX: 340,
      knockbackY: -210,
      staggerSec: 0.45,
      poiseDamage: 65,
      breaksGuard: true,
      hasHyperArmor: false,
      lungeVx: w.style === 'sword' || w.style === 'dual_blades' ? 300 : 175,
      trailColor: w.accentHex,
    };
  }
  if (kind === 'heavy') {
    return {
      kind: 'heavy',
      animState: 'heavy_attack',
      startupSec: 0.26 * spd,
      activeSec: 0.14,
      recoverySec: 0.36 * spd,
      reachPx: w.reachPx + 22,
      heightPx: 92,
      yOffsetPx: -48,
      damageMult: profile.baseHeavyDamage / Math.max(1, profile.baseLightDamage),
      staminaCost: 24,
      knockbackX: 280,
      knockbackY: -135,
      staggerSec: 0.34,
      poiseDamage: 48,
      breaksGuard: true,
      hasHyperArmor: false,
      lungeVx: 140,
      trailColor: '#F59E0B',
    };
  }
  if (kind === 'jump') {
    return {
      kind: 'jump_attack',
      animState: 'combo_attack',
      startupSec: 0.09 * spd,
      activeSec: 0.16,
      recoverySec: 0.18 * spd,
      reachPx: w.reachPx + 12,
      heightPx: 86,
      yOffsetPx: -34,
      damageMult: 1.18,
      staminaCost: 13,
      knockbackX: 185,
      knockbackY: -85,
      staggerSec: 0.2,
      poiseDamage: 22,
      breaksGuard: false,
      lungeVx: 85,
      trailColor: profile.eyeHex,
    };
  }
  if (kind === 'crouch') {
    return {
      kind: 'crouch_attack',
      animState: 'light_attack',
      startupSec: 0.09 * spd,
      activeSec: 0.13,
      recoverySec: 0.2 * spd,
      reachPx: w.reachPx + 10,
      heightPx: 46,
      yOffsetPx: -20,
      damageMult: 0.94,
      staminaCost: 11,
      knockbackX: 135,
      knockbackY: -130,
      staggerSec: 0.18,
      poiseDamage: 16,
      breaksGuard: false,
      lungeVx: 120,
      trailColor: profile.rimHex,
    };
  }

  // Light combo chain (1 -> 2 -> 3 -> optional 4) with real recovery commitment
  const step = ((sim.player.comboStep - 1 + w.comboMax) % w.comboMax) + 1;
  const isFinisher = step === w.comboMax;
  return {
    kind: step === 1 ? 'light_1' : step === 2 ? 'light_2' : step === 3 ? 'light_3' : 'light_4',
    animState: step % 2 === 0 ? 'combo_attack' : 'light_attack',
    startupSec: (isFinisher ? 0.12 : 0.09) * spd,
    activeSec: 0.11,
    recoverySec: (isFinisher ? 0.34 : 0.2) * spd,
    reachPx: w.reachPx + (isFinisher ? 16 : 0),
    heightPx: 74,
    yOffsetPx: -46,
    damageMult: isFinisher ? 1.32 : 1 + (step - 1) * 0.12,
    staminaCost: isFinisher ? 13 : 10,
    knockbackX: isFinisher ? 225 : 85,
    knockbackY: isFinisher ? -110 : -30,
    staggerSec: isFinisher ? 0.22 : 0.13,
    poiseDamage: isFinisher ? 24 : 12,
    breaksGuard: false,
    lungeVx: isFinisher ? 145 : 82,
    trailColor: isFinisher ? w.accentHex : profile.eyeHex,
  };
}

function spawnFloatingText(
  sim: ArenaSimulationState,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1
) {
  if (sim.headless) return;
  sim.floatingTexts.push({
    id: `ft_${Math.random().toString(36).slice(2, 8)}`,
    x: x + (Math.random() - 0.5) * 20,
    y,
    vy: -56,
    text,
    color,
    scale,
    life: 0.85,
    maxLife: 0.85,
  });
}

function spawnHitParticles(
  sim: ArenaSimulationState,
  x: number,
  y: number,
  color: string,
  count: number
) {
  if (sim.headless) return;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 90 + Math.random() * 230;
    sim.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 45,
      size: 2.2 + Math.random() * 3.2,
      color,
      alpha: 1,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
      kind: 'spark',
    });
  }
}

export interface HitResolutionParams {
  sim: ArenaSimulationState;
  profile: PlayerCombatProfile;
  attacker: FighterEntity | null;
  attackerFacing: 1 | -1;
  attackerIsPlayer: boolean;
  target: FighterEntity;
  rawDamage: number;
  poiseDamage: number;
  breaksGuard: boolean;
  knockbackX: number;
  knockbackY: number;
  staggerSec: number;
  trailColor: string;
  isUnblockable?: boolean;
  isMelee?: boolean;
}

export function applyHitToTarget(params: HitResolutionParams): boolean {
  const {
    sim,
    profile,
    attacker,
    attackerFacing,
    attackerIsPlayer,
    target,
    rawDamage,
    poiseDamage,
    breaksGuard,
    knockbackX,
    knockbackY,
    staggerSec,
    trailColor,
    isUnblockable = false,
    isMelee = true,
  } = params;

  if (target.hp <= 0 || target.animState === 'death') return false;
  if (isMelee && attacker && (attacker.hp <= 0 || attacker.animState === 'death')) return false;

  if (target.iframeTimer > 0) {
    if (target.isPlayer) {
      sim.metrics.dodgesEvaded += 1;
    }
    spawnFloatingText(sim, target.x, target.y - 102, 'DODGE!', '#38D9F5', 0.95);
    return false;
  }

  const isTargetBlocking =
    target.animState === 'block' && target.facing !== attackerFacing;

  // Tight skill-based Perfect Parry (0.13s window, non-unblockable, not locked out)
  if (
    target.isPlayer &&
    isTargetBlocking &&
    !isUnblockable &&
    target.blockStartTimer <= 0.13 &&
    target.parryLockoutTimer <= 0 &&
    target.stamina >= 10
  ) {
    sim.metrics.perfectParries += 1;
    target.stamina = Math.min(target.maxStamina, target.stamina + 10);
    target.hitFlashTimer = 0.08;
    combatAudio.playGuardBreak();
    spawnHitParticles(sim, target.x + target.facing * 20, target.y - 52, '#FBBF24', 14);
    spawnFloatingText(sim, target.x, target.y - 118, 'PERFECT PARRY!', '#FBBF24', 1.15);
    sim.hitStopTimer = 0.055;
    if (attacker && !attacker.isPlayer && attacker.hp > 0 && isMelee) {
      attacker.currentAttack = null;
      attacker.pendingEnemyAttack = null;
      attacker.aiIntent = 'idle';
      attacker.hyperArmor = false;
      attacker.poiseHealth = attacker.maxPoise;
      attacker.animState = 'stagger';
      attacker.stateTimer = 0.72;
      attacker.vulnerabilityTimer = 1.05;
      attacker.vx = -attacker.facing * 185;
      spawnFloatingText(sim, attacker.x, attacker.y - 122, 'COUNTER WINDOW!', '#FDE047', 1.0);
    }
    return false;
  }

  if (isTargetBlocking && !breaksGuard && !isUnblockable) {
    if (target.isPlayer && target.stamina < 12) {
      // Out-of-stamina Guard Crush!
      target.stamina = 0;
      target.staminaRegenDelay = 0.7;
      target.animState = 'stagger';
      target.stateTimer = 0.68;
      target.vulnerabilityTimer = 0.65;
      combatAudio.playGuardBreak();
      spawnFloatingText(sim, target.x, target.y - 122, 'STAMINA BROKEN!', '#FB7185', 1.15);
    } else {
      const mitigated = Math.max(
        3,
        Math.round(rawDamage * (target.isPlayer ? 0.3 : 0.22))
      );
      target.hp = Math.max(0, target.hp - mitigated);
      target.vx = attackerFacing * knockbackX * 0.35;
      target.stamina = Math.max(0, target.stamina - (target.isPlayer ? 20 : 12));
      target.staminaRegenDelay = 0.55;
      if (target.isPlayer) {
        sim.metrics.blocksTriggered += 1;
        sim.metrics.damageTaken += mitigated;
        sim.metrics.enemyAttacksLanded += 1;
      } else if (attackerIsPlayer) {
        target.lastBlockedHits += 1;
        sim.damageDealtInRoom += mitigated;
        sim.metrics.damageDealt += mitigated;
        sim.metrics.playerAttacksLanded += 1;
      }
      combatAudio.playBlock();
      spawnHitParticles(sim, target.x - target.facing * 18, target.y - 52, '#38BDF8', 8);
      spawnFloatingText(sim, target.x, target.y - 98, `BLOCKED -${mitigated}`, '#7DD3FC', 0.92);
      if (target.hp <= 0) {
        target.animState = 'death';
        target.animTime = 0;
        target.currentAttack = null;
        target.pendingEnemyAttack = null;
        if (!target.isPlayer) sim.metrics.enemiesDefeated += 1;
      }
      return true;
    }
  }

  const guardBroken = isTargetBlocking && (breaksGuard || isUnblockable);
  if (guardBroken) {
    if (target.isPlayer) {
      target.stamina = Math.max(0, target.stamina - 30);
      target.staminaRegenDelay = 0.7;
    }
    combatAudio.playGuardBreak();
    spawnFloatingText(
      sim,
      target.x,
      target.y - 122,
      isUnblockable ? 'UNBLOCKABLE!' : 'GUARD BREAK!',
      '#FBBF24',
      1.15
    );
  }

  // Counter-hit detection: caught mid-startup or recovery
  const targetRecovering =
    target.currentAttack !== null &&
    target.attackElapsed > target.currentAttack.startupSec + target.currentAttack.activeSec;
  const targetMidSwing = target.currentAttack !== null && !target.hyperArmor;
  const isCounterHit = Boolean(target.isPlayer && (targetRecovering || targetMidSwing));

  let finalDamage = rawDamage;
  let isCrit = false;
  let isPunish = false;

  if (attackerIsPlayer) {
    isCrit = Math.random() < profile.critChance;
    if (isCrit) finalDamage = Math.round(finalDamage * profile.critMult);
    if (guardBroken) finalDamage = Math.round(finalDamage * 1.25);
    if (target.vulnerabilityTimer > 0) {
      isPunish = true;
      finalDamage = Math.round(finalDamage * 1.35);
    }
    finalDamage = Math.max(4, Math.round(finalDamage - target.def * 0.32));
  } else {
    if (guardBroken) finalDamage = Math.round(finalDamage * 1.15);
    if (isCounterHit) finalDamage = Math.round(finalDamage * 1.22);
    finalDamage = Math.max(5, Math.round(finalDamage * (1 - profile.defenseMitigation)));
  }

  target.hp = Math.max(0, target.hp - finalDamage);
  target.hitFlashTimer = 0.11;
  target.poiseRegenDelay = 1.4;

  if (attackerIsPlayer) {
    sim.damageDealtInRoom += finalDamage;
    sim.totalDamageDealt += finalDamage;
    sim.metrics.damageDealt += finalDamage;
    sim.metrics.playerAttacksLanded += 1;
    sim.comboHitStreak += 1;
    sim.comboResetTimer = 2.6;
    combatAudio.playHit(breaksGuard || isPunish, isCrit || isPunish);
  } else {
    sim.metrics.damageTaken += finalDamage;
    sim.metrics.enemyAttacksLanded += 1;
    combatAudio.playHit(breaksGuard || isCounterHit, false);
  }

  if (target.hp <= 0) {
    target.animState = 'death';
    target.animTime = 0;
    target.currentAttack = null;
    target.pendingEnemyAttack = null;
    target.hyperArmor = false;
    target.vx = attackerFacing * knockbackX * 0.9;
    target.vy = -160;
    if (!target.isPlayer) {
      sim.metrics.enemiesDefeated += 1;
    }
    sim.shakeIntensity = Math.max(sim.shakeIntensity, target.isBoss ? 14 : 8);
    sim.hitStopTimer = target.isBoss ? 0.12 : 0.05;
    spawnHitParticles(sim, target.x, target.y - 52, target.rimHex, target.isBoss ? 28 : 16);
  } else {
    // Poise & HyperArmor resolution
    target.poiseHealth = Math.max(0, target.poiseHealth - poiseDamage);
    const poiseBroken = target.poiseHealth <= 0;
    const antiStunlockActive = !target.isPlayer && target.antiStunlockTimer > 0 && !guardBroken && !poiseBroken;
    const canIgnoreFlinch = (target.hyperArmor && !guardBroken && !poiseBroken) || antiStunlockActive;

    if (!canIgnoreFlinch) {
      if (target.isPlayer && target.currentAttack) {
        sim.metrics.playerInterruptedCount += 1;
      }
      target.currentAttack = null;
      target.pendingEnemyAttack = null;
      target.aiIntent = 'idle';
      target.hyperArmor = false;
      target.animState = guardBroken || poiseBroken || staggerSec >= 0.28 ? 'stagger' : 'hurt';
      target.animTime = 0;
      target.stateTimer = poiseBroken ? 0.68 : guardBroken ? 0.56 : staggerSec;
      target.vx = attackerFacing * knockbackX;
      if (knockbackY < -100 && target.y >= GROUND_Y - 2) {
        target.vy = knockbackY * 0.65;
      }
      if (!target.isPlayer) {
        target.consecutiveHurtHits += 1;
      }
      if (poiseBroken) {
        target.poiseHealth = target.maxPoise;
        target.vulnerabilityTimer = Math.max(target.vulnerabilityTimer, 0.9);
        spawnFloatingText(sim, target.x, target.y - 122, 'POISE BROKEN!', '#FBBF24', 1.12);
      }
    } else if (poiseBroken && target.hyperArmor) {
      // Heavy/Special stripped hyper-armor poise!
      target.currentAttack = null;
      target.pendingEnemyAttack = null;
      target.aiIntent = 'idle';
      target.hyperArmor = false;
      target.poiseHealth = target.maxPoise;
      target.animState = 'stagger';
      target.animTime = 0;
      target.stateTimer = 0.72;
      target.vulnerabilityTimer = Math.max(target.vulnerabilityTimer, 0.95);
      target.vx = attackerFacing * knockbackX * 0.8;
      spawnFloatingText(sim, target.x, target.y - 122, 'POISE BROKEN!', '#FBBF24', 1.15);
    }
  }

  sim.shakeIntensity = Math.max(
    sim.shakeIntensity,
    isCrit || breaksGuard || isPunish || isCounterHit ? 7.5 : 3.5
  );
  if (isCrit || breaksGuard || isPunish || isCounterHit) {
    sim.hitStopTimer = 0.04;
  }

  spawnHitParticles(
    sim,
    target.x,
    target.y - 52,
    isCounterHit ? '#FB7185' : isPunish ? '#FDE047' : isCrit ? '#FBBF24' : trailColor,
    isCrit || isPunish || isCounterHit ? 14 : 9
  );
  spawnFloatingText(
    sim,
    target.x,
    target.y - 98 * target.scale,
    isCounterHit
      ? `${finalDamage}! COUNTER`
      : isPunish
      ? `${finalDamage}! PUNISH`
      : isCrit
      ? `${finalDamage}! CRIT`
      : `${finalDamage}`,
    isCounterHit
      ? '#FB7185'
      : isPunish
      ? '#FDE047'
      : isCrit
      ? '#FBBF24'
      : target.isPlayer
      ? '#FB7185'
      : '#F2F7FF',
    isCrit || isPunish || isCounterHit ? 1.24 : 1.0
  );
  return true;
}

export function startPlayerAttack(
  sim: ArenaSimulationState,
  profile: PlayerCombatProfile,
  diffCfg: ReturnType<typeof getDungeonDifficultyConfig>,
  spec: ActiveAttackSpec
): void {
  const p = sim.player;
  const scaledStamina = Math.round(spec.staminaCost * diffCfg.playerStaminaCostMult);
  p.currentAttack = spec;
  p.attackElapsed = 0;
  p.attackHitIds.clear();
  p.animState = spec.animState;
  p.animTime = 0;
  p.stamina = Math.max(0, p.stamina - scaledStamina);
  p.staminaRegenDelay = 0.54;
  p.vx = p.facing * spec.lungeVx;
  p.queuedNextLight = false;
  sim.metrics.playerAttacksAttempted += 1;

  if (spec.kind.startsWith('light_')) {
    sim.playerLightSpamCount += 1;
    sim.playerSpamDecayTimer = 1.5;
  } else {
    sim.playerLightSpamCount = 0;
  }

  if (spec.kind === 'special') {
    p.specialCooldown = profile.specialCooldownSec;
    combatAudio.playSpecial();
    if (!sim.headless) {
      sim.particles.push({
        x: p.x,
        y: p.y - 46,
        vx: 0,
        vy: 0,
        size: 26,
        color: spec.trailColor,
        alpha: 0.9,
        life: 0.32,
        maxLife: 0.32,
        kind: 'ring',
      });
    }
    if (profile.weapon.style === 'staff' || profile.weapon.style === 'spear') {
      sim.projectiles.push({
        id: `pproj_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        sourceId: p.id,
        ownerIsPlayer: true,
        x: p.x + p.facing * 40,
        y: p.y - 52,
        vx: p.facing * 470,
        vy: 0,
        radius: 15,
        damage: Math.round(profile.baseSpecialDamage * 0.65),
        color: spec.trailColor,
        coreColor: '#FFFFFF',
        breaksGuard: true,
        life: 1.5,
        trail: [],
      });
    }
  } else {
    combatAudio.playSwing(spec.kind === 'heavy');
  }

  if (!sim.headless) {
    sim.slashArcs.push({
      x: p.x + p.facing * 24,
      y: p.y + spec.yOffsetPx,
      facing: p.facing,
      radius: Math.max(38, spec.reachPx * 0.66),
      startAngle: spec.animState === 'combo_attack' ? 0.8 : -1.15,
      endAngle: spec.animState === 'combo_attack' ? -1.1 : 0.95,
      color: spec.trailColor,
      life: 0.18,
      maxLife: 0.18,
      thickness: spec.kind === 'special' ? 12 : spec.kind === 'heavy' ? 9 : 6,
    });
  }
}

export function stepFighterPhysics(f: FighterEntity, dt: number): void {
  f.animTime += dt;
  if (f.hitFlashTimer > 0) f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
  if (f.iframeTimer > 0) f.iframeTimer = Math.max(0, Math.min(0.32, f.iframeTimer - dt));
  if (f.specialCooldown > 0) f.specialCooldown = Math.max(0, f.specialCooldown - dt);
  if (f.dodgeCooldown > 0) f.dodgeCooldown = Math.max(0, f.dodgeCooldown - dt);
  if (f.staminaRegenDelay > 0) f.staminaRegenDelay = Math.max(0, f.staminaRegenDelay - dt);
  if (f.parryLockoutTimer > 0) f.parryLockoutTimer = Math.max(0, f.parryLockoutTimer - dt);

  if (f.y < GROUND_Y || f.vy < 0) {
    f.vy += GRAVITY * dt;
  }
  f.x += f.vx * dt;
  f.y += f.vy * dt;

  if (f.y >= GROUND_Y) {
    f.y = GROUND_Y;
    f.vy = 0;
    if (f.animState === 'jump' || f.animState === 'fall') {
      f.animState = 'idle';
    }
  } else if (
    !f.currentAttack &&
    f.animState !== 'hurt' &&
    f.animState !== 'stagger' &&
    f.animState !== 'death'
  ) {
    f.animState = f.vy < 0 ? 'jump' : 'fall';
  }

  f.x = Math.max(36, Math.min(ARENA_WIDTH - 36, f.x));
}

function separateEnemies(enemies: FighterEntity[], dt: number): void {
  const alive = enemies.filter(e => e.hp > 0 && e.animState !== 'death');
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      if (a.currentAttack || b.currentAttack || a.animState === 'dodge' || b.animState === 'dodge') {
        continue;
      }
      const dist = b.x - a.x;
      const minGap = 42;
      if (Math.abs(dist) < minGap) {
        const pushDir = dist === 0 ? (i % 2 === 0 ? -1 : 1) : Math.sign(dist);
        const shift = (minGap - Math.abs(dist)) * 4.5 * dt;
        a.x = Math.max(40, Math.min(ARENA_WIDTH - 40, a.x - pushDir * shift * 0.5));
        b.x = Math.max(40, Math.min(ARENA_WIDTH - 40, b.x + pushDir * shift * 0.5));
      }
    }
  }
}

export function stepArenaSimulation(params: {
  sim: ArenaSimulationState;
  encounter: DungeonEncounterState;
  profile: PlayerCombatProfile;
  input: ArenaInputFrame;
  dt: number;
}): void {
  const { sim, encounter, profile, input, dt } = params;
  const difficultyTier = normalizeDungeonDifficulty(encounter.difficultyTier);
  const diffCfg = getDungeonDifficultyConfig(difficultyTier);

  sim.timeSec += dt;
  if (sim.roomTransitionAlpha > 0) {
    sim.roomTransitionAlpha = Math.max(0, sim.roomTransitionAlpha - dt * 1.6);
  }
  if (sim.shakeIntensity > 0) {
    sim.shakeIntensity = Math.max(0, sim.shakeIntensity - dt * 26);
  }
  if (sim.comboResetTimer > 0) {
    sim.comboResetTimer -= dt;
    if (sim.comboResetTimer <= 0) {
      sim.comboHitStreak = 0;
    }
  }

  if (sim.hitStopTimer > 0) {
    sim.hitStopTimer = Math.max(0, sim.hitStopTimer - dt);
    return;
  }

  const p = sim.player;
  if (sim.outcomePhase === 'fighting') {
    sim.roomElapsedSec += dt;
    sim.totalElapsedSec += dt;
    if (sim.ambushBannerTimer > 0) {
      sim.ambushBannerTimer = Math.max(0, sim.ambushBannerTimer - dt);
      if (sim.ambushBannerTimer <= 0) sim.ambushBanner = null;
    }
    if (sim.playerSpamDecayTimer > 0) {
      sim.playerSpamDecayTimer = Math.max(0, sim.playerSpamDecayTimer - dt);
      if (sim.playerSpamDecayTimer <= 0) sim.playerLightSpamCount = 0;
    }
  }

  // 1. Player Controls & State Machine
  if (sim.outcomePhase === 'fighting' && p.hp > 0) {
    if (p.comboQueueTimer > 0) {
      p.comboQueueTimer = Math.max(0, p.comboQueueTimer - dt);
      if (p.comboQueueTimer <= 0) p.comboStep = 0;
    }

    if (p.poiseRegenDelay > 0) {
      p.poiseRegenDelay = Math.max(0, p.poiseRegenDelay - dt);
    } else if (p.poiseHealth < p.maxPoise) {
      p.poiseHealth = Math.min(p.maxPoise, p.poiseHealth + p.maxPoise * 0.5 * dt);
    }

    // Regenerate stamina only after staminaRegenDelay expires and not attacking/blocking/dodging
    if (
      !p.currentAttack &&
      p.animState !== 'block' &&
      p.animState !== 'dodge' &&
      p.staminaRegenDelay <= 0
    ) {
      p.stamina = Math.min(p.maxStamina, p.stamina + profile.staminaRegenPerSec * dt);
    }

    // Track parry lockout if block was released quickly
    if (p.animState === 'block' && !input.held.block && p.blockStartTimer < 0.25) {
      p.parryLockoutTimer = 0.45;
    }

    const isGrounded = p.y >= GROUND_Y - 1;
    const canAct =
      !p.currentAttack &&
      p.animState !== 'hurt' &&
      p.animState !== 'stagger' &&
      p.animState !== 'dodge' &&
      p.animState !== 'death';

    // Hurt / Stagger / Dodge recovery
    if (p.animState === 'hurt' || p.animState === 'stagger') {
      p.stateTimer -= dt;
      p.vx *= Math.pow(0.05, dt);
      p.blockStartTimer = 0;
      if (p.stateTimer <= 0) p.animState = 'idle';
    } else if (p.animState === 'dodge') {
      p.stateTimer -= dt;
      p.blockStartTimer = 0;
      if (!sim.headless && Math.random() < 0.7) {
        sim.afterimages.push({
          x: p.x,
          y: p.y,
          facing: p.facing,
          animState: 'dodge',
          animTime: p.animTime,
          scale: p.scale,
          color: profile.eyeHex,
          alpha: 0.75,
          weaponStyle: p.weaponStyle,
        });
      }
      if (p.stateTimer <= 0) {
        p.animState = 'idle';
        p.vx = 0;
      }
    }

    // Dodge cancel rules: allowed from idle/walk/run/block/crouch or LATE recovery (>0.12s after active end)
    // Heavy & Special startups/active frames CANNOT be free-canceled!
    const dodgeAllowedDuringAttack =
      !p.currentAttack ||
      (p.currentAttack.kind.startsWith('light_') &&
        p.attackElapsed >= p.currentAttack.startupSec + p.currentAttack.activeSec) ||
      p.attackElapsed >= p.currentAttack.startupSec + p.currentAttack.activeSec + 0.14;

    const dodgeCost = Math.round(18 * diffCfg.playerStaminaCostMult);
    if (
      input.justPressed.has('dodge') &&
      dodgeAllowedDuringAttack &&
      p.dodgeCooldown <= 0 &&
      p.stamina >= dodgeCost &&
      p.animState !== 'hurt' &&
      p.animState !== 'stagger' &&
      p.animState !== 'dodge'
    ) {
      p.currentAttack = null;
      p.stamina = Math.max(0, p.stamina - dodgeCost);
      p.staminaRegenDelay = 0.52;
      p.dodgeCooldown = profile.dodgeCooldownSec;
      p.iframeTimer = profile.dodgeIframesSec;
      p.animState = 'dodge';
      p.stateTimer = 0.28;
      p.blockStartTimer = 0;
      sim.playerLightSpamCount = 0;
      sim.metrics.dodgesAttempted += 1;
      const moveDir =
        input.held.moveLeft
          ? -1
          : input.held.moveRight
          ? 1
          : input.touchAxis !== 0
          ? (Math.sign(input.touchAxis) as 1 | -1)
          : p.facing;
      p.facing = moveDir;
      p.vx = moveDir * profile.dodgeSpeed;
      combatAudio.playDodge();
    }

    // Queue next combo hit only after active window begins
    if (
      input.justPressed.has('lightAttack') &&
      p.currentAttack &&
      p.currentAttack.kind.startsWith('light_') &&
      p.attackElapsed >= p.currentAttack.startupSec
    ) {
      p.queuedNextLight = true;
    }

    if (canAct) {
      const blocking = input.held.block && isGrounded && p.stamina >= 4;
      const crouching = input.held.crouch && isGrounded && !blocking;
      const specialCost = Math.round(30 * diffCfg.playerStaminaCostMult);
      const heavyCost = Math.round(24 * diffCfg.playerStaminaCostMult);
      const lightCost = Math.round(10 * diffCfg.playerStaminaCostMult);

      if (input.justPressed.has('specialAttack') && p.specialCooldown <= 0 && p.stamina >= specialCost) {
        startPlayerAttack(sim, profile, diffCfg, buildPlayerAttack(sim, profile, 'special'));
      } else if (input.justPressed.has('heavyAttack') && p.stamina >= heavyCost) {
        startPlayerAttack(sim, profile, diffCfg, buildPlayerAttack(sim, profile, 'heavy'));
      } else if (input.justPressed.has('lightAttack') && p.stamina >= lightCost) {
        if (!isGrounded) {
          startPlayerAttack(sim, profile, diffCfg, buildPlayerAttack(sim, profile, 'jump'));
        } else if (crouching) {
          startPlayerAttack(sim, profile, diffCfg, buildPlayerAttack(sim, profile, 'crouch'));
        } else {
          p.comboStep = (p.comboStep % profile.weapon.comboMax) + 1;
          p.comboQueueTimer = 0.72;
          startPlayerAttack(sim, profile, diffCfg, buildPlayerAttack(sim, profile, 'light'));
        }
      } else if (
        (input.justPressed.has('lightAttack') ||
          input.justPressed.has('heavyAttack') ||
          input.justPressed.has('specialAttack')) &&
        p.stamina < lightCost
      ) {
        spawnFloatingText(sim, p.x, p.y - 110, 'LOW STAMINA!', '#94A3B8', 0.85);
      } else if (blocking) {
        if (p.animState !== 'block') {
          p.blockStartTimer = 0;
        } else {
          p.blockStartTimer += dt;
        }
        p.animState = 'block';
        p.stamina = Math.max(0, p.stamina - 10 * diffCfg.playerStaminaCostMult * dt);
        p.staminaRegenDelay = 0.45;
        p.vx *= Math.pow(0.04, dt);
      } else if (crouching) {
        p.blockStartTimer = 0;
        p.animState = 'crouch';
        p.vx *= Math.pow(0.05, dt);
      } else {
        p.blockStartTimer = 0;
        let moveAxis = 0;
        if (input.held.moveLeft) moveAxis -= 1;
        if (input.held.moveRight) moveAxis += 1;
        if (Math.abs(input.touchAxis) > 0.15) {
          moveAxis = input.touchAxis;
        }
        if (Math.abs(moveAxis) > 0.05) {
          p.facing = moveAxis > 0 ? 1 : -1;
          p.vx = moveAxis * p.speed;
          if (isGrounded) {
            p.animState = Math.abs(moveAxis) > 0.75 && p.speed >= 275 ? 'run' : 'walk';
          }
        } else {
          p.vx *= Math.pow(0.02, dt);
          if (isGrounded && Math.abs(p.vx) < 15) p.animState = 'idle';
        }

        if ((input.justPressed.has('jump') || input.held.jump) && isGrounded) {
          p.vy = profile.jumpVelocity;
          p.y -= 2;
          p.animState = 'jump';
          combatAudio.playJump();
        }
      }
    }
  } else if (sim.outcomePhase === 'victory') {
    p.vx *= Math.pow(0.04, dt);
    if (p.y >= GROUND_Y - 1 && p.animState !== 'victory') p.animState = 'victory';
  } else {
    p.vx *= Math.pow(0.04, dt);
  }

  input.justPressed.clear();

  // 2. Advance Attack Windows & Centralized Hitbox/Hurtbox Checks (Player + Enemies)
  const allFighters: FighterEntity[] = [p, ...sim.enemies];
  for (const f of allFighters) {
    if (!f.currentAttack) continue;
    if (f.hp <= 0 || f.animState === 'death' || f.animState === 'hurt' || f.animState === 'stagger') {
      f.currentAttack = null;
      f.hyperArmor = false;
      continue;
    }

    const atk = f.currentAttack;
    if (f.attackElapsed === 0 && !f.isPlayer) {
      sim.metrics.enemyAttacksAttempted += 1;
    }
    f.attackElapsed += dt;
    f.vx *= Math.pow(0.18, dt);

    const activeStart = atk.startupSec;
    const activeEnd = atk.startupSec + atk.activeSec;
    const totalDur = activeEnd + atk.recoverySec;

    if (f.attackElapsed >= activeStart && f.attackElapsed <= activeEnd) {
      const atkBox = computeAttackHitbox(f, atk);
      const targets = f.isPlayer ? sim.enemies : [p];
      for (const t of targets) {
        if (t.hp <= 0 || t.animState === 'death' || f.attackHitIds.has(t.id)) continue;
        const hurtBox = computeFighterHurtbox(t);
        if (boxesOverlap(atkBox, hurtBox)) {
          f.attackHitIds.add(t.id);
          const rawDmg = Math.round(f.atk * atk.damageMult);
          applyHitToTarget({
            sim,
            profile,
            attacker: f,
            attackerFacing: f.facing,
            attackerIsPlayer: f.isPlayer,
            target: t,
            rawDamage,
            poiseDamage: atk.poiseDamage,
            breaksGuard: atk.breaksGuard,
            knockbackX: atk.knockbackX,
            knockbackY: atk.knockbackY,
            staggerSec: atk.staggerSec,
            trailColor: atk.trailColor,
            isUnblockable: Boolean(atk.isUnblockable),
            isMelee: true,
          });
        }
      }
    }

    if (f.attackElapsed >= totalDur) {
      const wasLight = atk.kind.startsWith('light_');
      f.currentAttack = null;
      f.hyperArmor = false;
      f.aiIntent = 'idle';
      const nextStep = (p.comboStep % profile.weapon.comboMax) + 1;
      const nextLightCost = Math.round((nextStep === profile.weapon.comboMax ? 13 : 10) * diffCfg.playerStaminaCostMult);

      if (
        f.isPlayer &&
        wasLight &&
        f.queuedNextLight &&
        f.stamina >= nextLightCost &&
        sim.outcomePhase === 'fighting'
      ) {
        p.comboStep = nextStep;
        p.comboQueueTimer = 0.72;
        startPlayerAttack(sim, profile, diffCfg, buildPlayerAttack(sim, profile, 'light'));
      } else {
        f.animState = f.y < GROUND_Y - 1 ? 'fall' : 'idle';
      }
    }
  }

  // 3. Step Enemy AI, Wave-2 Ambush Portals, Environmental Hazards & Physics
  const roomMetaCurrent = encounter.rooms[sim.roomIndex];
  if (sim.outcomePhase === 'fighting') {
    if (!sim.ambushTriggered && sim.pendingAmbushSpecs.length > 0) {
      const wave1TotalMax = sim.enemies.reduce((s, e) => s + e.maxHp, 0);
      const wave1TotalHp = sim.enemies.reduce((s, e) => s + Math.max(0, e.hp), 0);
      const bossPhaseTriggered = sim.enemies.some(e => e.isBoss && e.phase >= 2);
      if (bossPhaseTriggered || wave1TotalHp <= wave1TotalMax * 0.55) {
        sim.ambushTriggered = true;
        sim.ambushBanner =
          roomMetaCurrent?.ambushWarningText || 'SHADOW AMBUSH — Reinforcements incoming!';
        sim.ambushBannerTimer = 2.4;
        combatAudio.playTelegraph();
        sim.pendingAmbushSpecs.forEach((spec, idx) => {
          const spawnX = p.x > ARENA_WIDTH * 0.5 ? 115 + idx * 75 : ARENA_WIDTH - 115 - idx * 75;
          sim.ambushPortals.push({
            spec,
            x: spawnX,
            remainingSec: 1.35,
            maxSec: 1.35,
            color: '#F43F5E',
          });
        });
        sim.pendingAmbushSpecs = [];
      }
    }

    for (let i = sim.ambushPortals.length - 1; i >= 0; i--) {
      const portal = sim.ambushPortals[i];
      portal.remainingSec -= dt;
      if (portal.remainingSec <= 0) {
        const spawned = createFighterFromSpec(encounter, portal.spec, i + 2, portal.x);
        spawned.y = GROUND_Y - 90;
        spawned.spawnDropTimer = 0.22;
        sim.enemies.push(spawned);
        spawnHitParticles(sim, portal.x, GROUND_Y - 50, '#F43F5E', 14);
        sim.ambushPortals.splice(i, 1);
      }
    }

    if (roomMetaCurrent?.hazardsEnabled) {
      const bossInRoom = sim.enemies.find(e => e.isBoss && e.hp > 0);
      const hazardInterval = bossInRoom
        ? bossInRoom.phase === 3
          ? 2.9
          : bossInRoom.phase === 2
          ? 3.9
          : 5.8
        : diffCfg.hazardCooldownSec;
      sim.ambientHazardTimer -= dt;
      if (sim.ambientHazardTimer <= 0 && sim.enemies.some(e => e.hp > 0)) {
        sim.ambientHazardTimer = hazardInterval;
        const hazardColor =
          encounter.element === 'Earth'
            ? '#F97316'
            : encounter.element === 'Water'
            ? '#00D9FF'
            : encounter.element === 'Sand'
            ? '#FBBF24'
            : '#A855F7';
        const baseAtk = bossInRoom?.atk || sim.enemies.find(e => e.hp > 0)?.atk || 16;
        sim.hazards.push({
          id: `haz_env_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sourceId: bossInRoom?.id,
          x: Math.max(80, Math.min(ARENA_WIDTH - 80, p.x + (Math.random() - 0.5) * 80)),
          y: GROUND_Y,
          radius: 58,
          damage: Math.round(baseAtk * 1.18),
          warningSec: Math.max(0.88, 1.25 * diffCfg.windupTimeMult),
          elapsedSec: 0,
          activeSec: 0.25,
          detonated: false,
          breaksGuard: true,
          groundOnly: true,
          color: hazardColor,
          label:
            encounter.element === 'Earth'
              ? 'MAGMA ERUPTION'
              : encounter.element === 'Water'
              ? 'TIDAL GEYSER'
              : encounter.element === 'Sand'
              ? 'SAND VORTEX'
              : 'SHADOW RIFT',
        });
      }
    }

    for (let i = sim.hazards.length - 1; i >= 0; i--) {
      const haz = sim.hazards[i];
      haz.elapsedSec += dt;
      if (!haz.detonated && haz.elapsedSec >= haz.warningSec) {
        haz.detonated = true;
        sim.shakeIntensity = Math.max(sim.shakeIntensity, 6);
        spawnHitParticles(sim, haz.x, GROUND_Y - 12, haz.color, 14);
        const inRangeX = Math.abs(p.x - haz.x) <= haz.radius + p.width * 0.35;
        const onGround = !haz.groundOnly || p.y >= GROUND_Y - 24;
        if (inRangeX && onGround && p.hp > 0) {
          const sourceEnemy = haz.sourceId
            ? sim.enemies.find(e => e.id === haz.sourceId) || null
            : null;
          sim.metrics.enemyAttacksAttempted += 1;
          applyHitToTarget({
            sim,
            profile,
            attacker: sourceEnemy,
            attackerFacing: haz.x >= p.x ? -1 : 1,
            attackerIsPlayer: false,
            target: p,
            rawDamage: haz.damage,
            poiseDamage: 45,
            breaksGuard: haz.breaksGuard,
            knockbackX: 185,
            knockbackY: -155,
            staggerSec: 0.25,
            trailColor: haz.color,
            isUnblockable: true,
            isMelee: false,
          });
        }
      }
      if (haz.elapsedSec >= haz.warningSec + haz.activeSec) {
        sim.hazards.splice(i, 1);
      }
    }
  }

  for (const enemy of sim.enemies) {
    if (sim.outcomePhase === 'fighting') {
      stepEnemyAI(enemy, {
        dt,
        player: p,
        allEnemies: sim.enemies,
        difficultyTier,
        playerAttackStreak: sim.playerLightSpamCount,
        spawnProjectile: proj => {
          if (!proj.ownerIsPlayer) sim.metrics.enemyAttacksAttempted += 1;
          sim.projectiles.push(proj);
        },
        spawnParticle: pt => {
          if (!sim.headless) sim.particles.push(pt);
        },
        spawnHazard: haz => sim.hazards.push(haz),
        onBossPhaseChange: (_boss, newPhase) => {
          sim.metrics.bossPhasesReached = Math.max(sim.metrics.bossPhasesReached, newPhase);
        },
      });
    }
    stepFighterPhysics(enemy, dt);
  }
  separateEnemies(sim.enemies, dt);
  stepFighterPhysics(p, dt);

  // 4. Step Projectiles
  for (let i = sim.projectiles.length - 1; i >= 0; i--) {
    const proj = sim.projectiles[i];
    proj.life -= dt;
    if (!sim.headless) {
      proj.trail.push({ x: proj.x, y: proj.y });
      if (proj.trail.length > 7) proj.trail.shift();
    }
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;

    let hit = false;
    const targets = proj.ownerIsPlayer ? sim.enemies : [p];
    for (const t of targets) {
      if (t.hp <= 0 || t.animState === 'death') continue;
      const tTop = t.animState === 'crouch' ? t.y - t.height * 0.56 : t.y - t.height;
      if (
        Math.abs(proj.x - t.x) <= t.width * 0.5 + proj.radius &&
        proj.y >= tTop &&
        proj.y <= t.y
      ) {
        const sourceEnemy =
          !proj.ownerIsPlayer && proj.sourceId
            ? sim.enemies.find(e => e.id === proj.sourceId) || null
            : null;
        applyHitToTarget({
          sim,
          profile,
          attacker: proj.ownerIsPlayer ? p : sourceEnemy,
          attackerFacing: proj.vx >= 0 ? 1 : -1,
          attackerIsPlayer: proj.ownerIsPlayer,
          target: t,
          rawDamage: proj.damage,
          poiseDamage: proj.breaksGuard ? 36 : 18,
          breaksGuard: proj.breaksGuard,
          knockbackX: 150,
          knockbackY: -50,
          staggerSec: 0.2,
          trailColor: proj.color,
          isUnblockable: Boolean(proj.isUnblockable),
          isMelee: false,
        });
        hit = true;
        break;
      }
    }
    if (hit || proj.life <= 0 || proj.x < -30 || proj.x > ARENA_WIDTH + 30) {
      sim.projectiles.splice(i, 1);
    }
  }

  // 5. Step VFX Particles, Slash Arcs, Afterimages, Floating Texts
  if (!sim.headless) {
    for (let i = sim.particles.length - 1; i >= 0; i--) {
      const pt = sim.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'spark' || pt.kind === 'shard') {
        pt.vy += 420 * dt;
      }
      if (pt.life <= 0) sim.particles.splice(i, 1);
    }
    for (let i = sim.slashArcs.length - 1; i >= 0; i--) {
      sim.slashArcs[i].life -= dt;
      if (sim.slashArcs[i].life <= 0) sim.slashArcs.splice(i, 1);
    }
    for (let i = sim.afterimages.length - 1; i >= 0; i--) {
      sim.afterimages[i].alpha -= dt * 3.4;
      if (sim.afterimages[i].alpha <= 0) sim.afterimages.splice(i, 1);
    }
    for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
      const ft = sim.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
      if (ft.life <= 0) sim.floatingTexts.splice(i, 1);
    }

    if (Math.random() < 0.25) {
      sim.particles.push({
        x: Math.random() * ARENA_WIDTH,
        y: GROUND_Y - Math.random() * 40,
        vx: (Math.random() - 0.5) * 18,
        vy: -22 - Math.random() * 30,
        size: 1.5 + Math.random() * 1.8,
        color: encounter.element === 'Water' ? '#38D9F5' : '#F59E0B',
        alpha: 0.45,
        life: 1.6,
        maxLife: 1.6,
        kind: 'ember',
      });
    }
  }

  // 6. Check Room Clear or Player Defeat
  if (sim.outcomePhase === 'fighting') {
    const aliveCount = sim.enemies.filter(e => e.hp > 0).length;
    const pendingWave2Count = sim.pendingAmbushSpecs.length + sim.ambushPortals.length;
    if (p.hp <= 0) {
      p.hp = 0;
      p.animState = 'death';
      sim.outcomePhase = 'defeat';
      sim.outcomeDelayTimer = 0.7;
      combatAudio.playDefeat();
    } else if (aliveCount === 0 && pendingWave2Count === 0) {
      sim.outcomePhase = 'room_clearing';
      sim.outcomeDelayTimer = Math.max(0.75, 3.05 - sim.roomElapsedSec);
      combatAudio.playRoomClear();
    }
  }
}
