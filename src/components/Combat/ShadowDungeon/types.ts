import type {
  DungeonDifficultyTier,
  ShadowArmorDef,
  ShadowEnemyArchetype,
  ShadowFighterAnimState,
  ShadowWeaponDef,
} from '../../../types/game';

export type { ShadowFighterAnimState };

export const ARENA_WIDTH = 960;
export const ARENA_HEIGHT = 480;
export const GROUND_Y = 408;

export type ControlActionKey =
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'crouch'
  | 'lightAttack'
  | 'heavyAttack'
  | 'specialAttack'
  | 'block'
  | 'dodge';

export type KeyBindingsMap = Record<ControlActionKey, string>;

export const DEFAULT_KEY_BINDINGS: KeyBindingsMap = {
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'KeyW',
  crouch: 'KeyS',
  lightAttack: 'KeyJ',
  heavyAttack: 'KeyK',
  specialAttack: 'KeyL',
  block: 'KeyI',
  dodge: 'Space',
};

export const KEYBINDING_LABELS: Record<ControlActionKey, { label: string; hint: string }> = {
  moveLeft: { label: 'Move Left', hint: 'Also ArrowLeft' },
  moveRight: { label: 'Move Right', hint: 'Also ArrowRight' },
  jump: { label: 'Jump / Aerial Strike', hint: 'Also ArrowUp' },
  crouch: { label: 'Crouch / Low Sweep', hint: 'Also ArrowDown' },
  lightAttack: { label: 'Light Attack (Combo)', hint: 'Tap to chain 3–4 hits' },
  heavyAttack: { label: 'Heavy Attack', hint: 'Breaks Guardian shields' },
  specialAttack: { label: 'Special Technique', hint: 'Weapon signature burst' },
  block: { label: 'Block / Guard', hint: 'Reduces damage · hold' },
  dodge: { label: 'Shadow Dodge', hint: 'Invulnerability frames' },
};

const KEYBIND_STORAGE_KEY = 'lifequest_shadow_dungeon_keybinds_v1';

export function loadKeyBindings(): KeyBindingsMap {
  try {
    const raw = localStorage.getItem(KEYBIND_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEY_BINDINGS };
    const parsed = JSON.parse(raw);
    const merged: KeyBindingsMap = { ...DEFAULT_KEY_BINDINGS };
    for (const k of Object.keys(DEFAULT_KEY_BINDINGS) as ControlActionKey[]) {
      if (typeof parsed?.[k] === 'string' && parsed[k].trim()) {
        merged[k] = parsed[k];
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_KEY_BINDINGS };
  }
}

export function saveKeyBindings(map: KeyBindingsMap): void {
  try {
    localStorage.setItem(KEYBIND_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function formatKeyCodeLabel(code: string): string {
  if (code === 'Space') return 'SPACE';
  if (code.startsWith('Key')) return code.slice(3).toUpperCase();
  if (code.startsWith('Arrow')) return code.slice(5).toUpperCase();
  if (code.startsWith('Digit')) return code.slice(5);
  return code.toUpperCase();
}

export type AttackKind =
  | 'light_1'
  | 'light_2'
  | 'light_3'
  | 'light_4'
  | 'jump_attack'
  | 'crouch_attack'
  | 'heavy'
  | 'special';

export interface ActiveAttackSpec {
  kind: AttackKind;
  animState: ShadowFighterAnimState;
  startupSec: number;
  activeSec: number;
  recoverySec: number;
  reachPx: number;
  heightPx: number;
  yOffsetPx: number;
  damageMult: number;
  staminaCost: number;
  knockbackX: number;
  knockbackY: number;
  staggerSec: number;
  poiseDamage: number;
  breaksGuard: boolean;
  isUnblockable?: boolean;
  hasHyperArmor?: boolean;
  isDelayedFeint?: boolean;
  aoeRadius?: number;
  groundShockwave?: boolean;
  lungeVx: number;
  trailColor: string;
}

export interface PlayerCombatProfile {
  heroId: string;
  heroName: string;
  maxHp: number;
  maxStamina: number;
  staminaRegenPerSec: number;
  moveSpeed: number;
  jumpVelocity: number;
  dodgeSpeed: number;
  dodgeIframesSec: number;
  dodgeCooldownSec: number;
  specialCooldownSec: number;
  baseLightDamage: number;
  baseHeavyDamage: number;
  baseSpecialDamage: number;
  defenseMitigation: number;
  critChance: number;
  critMult: number;
  poise: number;
  weapon: ShadowWeaponDef;
  armor: ShadowArmorDef;
  rimHex: string;
  eyeHex: string;
  auraHex: string;
  fitnessSummary: {
    strBonusLabel: string;
    agiBonusLabel: string;
    resBonusLabel: string;
    buffBonusLabel: string | null;
  };
}

export interface FighterEntity {
  id: string;
  name: string;
  title?: string;
  isPlayer: boolean;
  archetype?: ShadowEnemyArchetype;
  isBoss: boolean;
  isMiniBoss?: boolean;
  spawnWave?: 1 | 2;
  difficultyTier?: DungeonDifficultyTier;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  width: number;
  height: number;
  scale: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  stamina: number;
  maxStamina: number;
  speed: number;

  animState: ShadowFighterAnimState;
  animTime: number;
  stateTimer: number;

  // Combat action state
  currentAttack: ActiveAttackSpec | null;
  attackElapsed: number;
  attackHitIds: Set<string>;
  currentAttackLanded?: boolean;
  comboStep: number;
  comboQueueTimer: number;
  queuedNextLight: boolean;
  comboCooldownTimer: number;

  specialCooldown: number;
  dodgeCooldown: number;
  iframeTimer: number;
  blockStaminaDrain: number;
  blockStartTimer: number;
  guardMeter: number;
  hitFlashTimer: number;
  hyperArmor: boolean;
  vulnerabilityTimer: number;

  // Engine poise, stamina delay & anti-stunlock state
  poiseHealth: number;
  maxPoise: number;
  poiseRegenDelay: number;
  staminaRegenDelay: number;
  parryLockoutTimer: number;
  blockLockTimer: number;
  consecutiveHurtHits: number;
  antiStunlockTimer: number;
  attackCooldownTimer: number;

  // Boss & AI specific
  phase: 1 | 2 | 3;
  phaseTransitionTimer: number;
  pendingLandingSlam: boolean;
  aiThinkTimer: number;
  aiIntent: 'idle' | 'approach' | 'retreat' | 'strafe' | 'block' | 'windup' | 'attack' | 'dodge';
  telegraphText: string | null;
  telegraphTimer: number;
  pendingEnemyAttack: ActiveAttackSpec | null;
  spawnDropTimer: number;
  comboStepRemaining: number;
  nextComboKind: 'light' | 'heavy' | 'special' | null;
  lastBlockedHits: number;
  aiPatternIndex: number;

  // Visual style
  weaponStyle: ShadowWeaponDef['style'];
  armorStyle: ShadowArmorDef['style'];
  rimHex: string;
  eyeHex: string;
  auraHex: string;
}

export interface ShadowHazardZone {
  id: string;
  sourceId?: string;
  x: number;
  y: number;
  radius: number;
  damage: number;
  warningSec: number;
  elapsedSec: number;
  activeSec: number;
  detonated: boolean;
  breaksGuard: boolean;
  groundOnly: boolean;
  color: string;
  label?: string;
}

export interface ShadowProjectile {
  id: string;
  sourceId?: string;
  ownerIsPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  coreColor: string;
  breaksGuard: boolean;
  isUnblockable?: boolean;
  life: number;
  trail: Array<{ x: number; y: number }>;
}

export interface ShadowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'ember' | 'smoke' | 'ring' | 'shard';
}

export interface SlashArcEffect {
  x: number;
  y: number;
  facing: 1 | -1;
  radius: number;
  startAngle: number;
  endAngle: number;
  color: string;
  life: number;
  maxLife: number;
  thickness: number;
}

export interface AfterimageGhost {
  x: number;
  y: number;
  facing: 1 | -1;
  animState: ShadowFighterAnimState;
  animTime: number;
  scale: number;
  color: string;
  alpha: number;
  weaponStyle: ShadowWeaponDef['style'];
}

export interface FloatingCombatText {
  id: string;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

/**
 * Extensible Sprite Sheet Adapter Contract:
 * Allows external PNG/JSON sprite sheets to override procedural articulated silhouettes
 * for any fighter/archetype without modifying physics or combat logic.
 */
export interface SpriteSheetFrame {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  anchorX?: number;
  anchorY?: number;
}

export interface SpriteSheetAdapter {
  image: HTMLImageElement;
  fps: number;
  states: Partial<Record<ShadowFighterAnimState, SpriteSheetFrame[]>>;
}

export const SHADOW_SPRITE_REGISTRY: Record<string, SpriteSheetAdapter> = {};

export function registerShadowSpriteSheet(key: string, adapter: SpriteSheetAdapter): void {
  SHADOW_SPRITE_REGISTRY[key] = adapter;
}
