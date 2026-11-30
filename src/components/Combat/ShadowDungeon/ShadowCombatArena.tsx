import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DungeonDifficultyTier,
  DungeonEncounterState,
  ShadowDungeonEnemySpec,
  ShadowRoomClearResult,
} from '../../../types/game';
import {
  ENEMY_ARCHETYPE_META,
  getDungeonDifficultyConfig,
  getShadowArmorById,
  getShadowWeaponById,
  normalizeDungeonDifficulty,
} from '../../../data/shadowDungeonData';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  GROUND_Y,
  formatKeyCodeLabel,
  loadKeyBindings,
  saveKeyBindings,
  type ActiveAttackSpec,
  type AfterimageGhost,
  type ControlActionKey,
  type FighterEntity,
  type FloatingCombatText,
  type KeyBindingsMap,
  type PlayerCombatProfile,
  type ShadowHazardZone,
  type ShadowParticle,
  type ShadowProjectile,
  type SlashArcEffect,
} from './types';
import { combatAudio } from './combatAudio';
import { stepEnemyAI } from './enemyAI';
import { renderShadowCombatFrame, type AmbushPortalVisual } from './shadowRenderer';
import { KeybindSettingsModal } from './KeybindSettingsModal';
import { MobileTouchControls } from './MobileTouchControls';

interface ShadowCombatArenaProps {
  encounter: DungeonEncounterState;
  playerName: string;
  profile: PlayerCombatProfile;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRoomClear: (payload: {
    encounterId: string;
    roomIndex: number;
    defeatedEnemyIds: string[];
    remainingHp: number;
    damageDealt: number;
  }) => Promise<ShadowRoomClearResult>;
  onEncounterDefeat: (encounterId: string) => Promise<void>;
  onAdvanceNextFloor: (nextLevel: number) => void;
  onRetryFloor: (level: number) => void;
  onExitArena: () => void;
}

interface HudSnapshot {
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  playerMaxStamina: number;
  specialCd: number;
  specialMaxCd: number;
  comboCount: number;
  roomIndex: number;
  roomName: string;
  enemiesAlive: number;
  enemiesTotal: number;
  featuredEnemyName: string;
  featuredEnemyRole: string;
  featuredEnemyHp: number;
  featuredEnemyMaxHp: number;
  featuredEnemyIsBoss: boolean;
  bossPhase: 1 | 2 | 3;
  difficultyTier: DungeonDifficultyTier;
  telegraphBanner: string | null;
  elapsedSec: number;
}

const GRAVITY = 1580;

function createFighterFromSpec(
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
    y: GROUND_Y - 120 - idx * 30,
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
    specialCooldown: 1.35 + idx * 0.55,
    dodgeCooldown: 1.0,
    iframeTimer: 0,
    blockStaminaDrain: 0,
    blockStartTimer: 0,
    guardMeter: 100,
    hitFlashTimer: 0,
    hyperArmor: false,
    vulnerabilityTimer: 0,
    phase: 1,
    aiThinkTimer: 0.35 + idx * 0.2,
    aiIntent: 'idle',
    telegraphText: spec.isBoss
      ? `${spec.name} enters the Throne Chamber (${difficultyTier.toUpperCase()})!`
      : spec.isMiniBoss
      ? `Mini-Boss ${spec.name} blocks the Sanctum!`
      : null,
    telegraphTimer: spec.isBoss ? 1.8 : spec.isMiniBoss ? 1.4 : 0,
    pendingEnemyAttack: null,
    spawnDropTimer: 0.32 + idx * 0.12,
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

function splitRoomWaveEnemies(encounter: DungeonEncounterState, roomIndex: number): {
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

function createPlayerEntity(
  playerName: string,
  profile: PlayerCombatProfile,
  hp: number
): FighterEntity {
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

export const ShadowCombatArena: React.FC<ShadowCombatArenaProps> = ({
  encounter,
  playerName,
  profile,
  soundEnabled,
  onToggleSound,
  onRoomClear,
  onEncounterDefeat,
  onAdvanceNextFloor,
  onRetryFloor,
  onExitArena,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [bindings, setBindings] = useState<KeyBindingsMap>(() => loadKeyBindings());
  const [controlsOpen, setControlsOpen] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768 : false
  );
  const [roomClearBusy, setRoomClearBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [victoryRewards, setVictoryRewards] = useState<ShadowRoomClearResult['rewards'] | null>(null);

  const difficultyTier = normalizeDungeonDifficulty(encounter.difficultyTier);
  const initialRoom = encounter.rooms[encounter.currentRoomIndex] || encounter.rooms[0];
  const initialSplit = useMemo(
    () => splitRoomWaveEnemies(encounter, encounter.currentRoomIndex),
    [encounter.encounterId, encounter.currentRoomIndex]
  );

  const [hud, setHud] = useState<HudSnapshot>({
    playerHp: encounter.playerHp,
    playerMaxHp: profile.maxHp,
    playerStamina: profile.maxStamina,
    playerMaxStamina: profile.maxStamina,
    specialCd: 0,
    specialMaxCd: profile.specialCooldownSec,
    comboCount: 0,
    roomIndex: encounter.currentRoomIndex,
    roomName: initialRoom?.roomName || 'Outer Threshold',
    enemiesAlive: initialRoom?.enemies.length || 1,
    enemiesTotal: initialRoom?.enemies.length || 1,
    featuredEnemyName: initialRoom?.enemies[0]?.name || encounter.bossName,
    featuredEnemyRole: initialRoom?.enemies[0]?.isBoss
      ? 'Floor Boss'
      : initialRoom?.enemies[0]?.isMiniBoss
      ? 'Mini-Boss'
      : 'Shadow Vanguard',
    featuredEnemyHp: initialRoom?.enemies[0]?.maxHp || encounter.bossMaxHp,
    featuredEnemyMaxHp: initialRoom?.enemies[0]?.maxHp || encounter.bossMaxHp,
    featuredEnemyIsBoss: Boolean(initialRoom?.enemies[0]?.isBoss),
    bossPhase: 1,
    difficultyTier,
    telegraphBanner: null,
    elapsedSec: 0,
  });

  // Mutable simulation state inside ref for zero-GC 60fps loop
  const simRef = useRef<{
    encounterId: string;
    roomIndex: number;
    player: FighterEntity;
    enemies: FighterEntity[];
    pendingAmbushSpecs: ShadowDungeonEnemySpec[];
    ambushTriggered: boolean;
    ambushPortals: Array<{ spec: ShadowDungeonEnemySpec; x: number; remainingSec: number; maxSec: number; color: string }>;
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
  }>({
    encounterId: encounter.encounterId,
    roomIndex: encounter.currentRoomIndex,
    player: createPlayerEntity(playerName, profile, encounter.playerHp),
    enemies: initialSplit.wave1,
    pendingAmbushSpecs: initialSplit.wave2Specs,
    ambushTriggered: false,
    ambushPortals: [],
    ambushBanner: null,
    ambushBannerTimer: 0,
    hazards: [],
    ambientHazardTimer: 2.8,
    playerLightSpamCount: 0,
    playerSpamDecayTimer: 0,
    projectiles: [],
    particles: [],
    slashArcs: [],
    afterimages: [],
    floatingTexts: [],
    shakeIntensity: 0,
    hitStopTimer: 0,
    roomTransitionAlpha: 0.75,
    timeSec: 0,
    roomElapsedSec: 0,
    totalElapsedSec: 0,
    damageDealtInRoom: 0,
    totalDamageDealt: 0,
    comboHitStreak: 0,
    comboResetTimer: 0,
    outcomePhase:
      encounter.status === 'victory' ? 'victory' : encounter.status === 'defeat' ? 'defeat' : 'fighting',
    outcomeDelayTimer: 0,
    roomClearSubmitted: false,
    defeatSubmitted: false,
  });

  // Input state refs
  const heldActionsRef = useRef<Record<ControlActionKey, boolean>>({
    moveLeft: false,
    moveRight: false,
    jump: false,
    crouch: false,
    lightAttack: false,
    heavyAttack: false,
    specialAttack: false,
    block: false,
    dodge: false,
  });
  const justPressedRef = useRef<Set<ControlActionKey>>(new Set());
  const touchAxisRef = useRef<number>(0);

  // Sync audio flag
  useEffect(() => {
    combatAudio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  // Reset / advance simulation when encounterId or currentRoomIndex changes from server
  useEffect(() => {
    const sim = simRef.current;
    if (sim.encounterId !== encounter.encounterId) {
      const split = splitRoomWaveEnemies(encounter, encounter.currentRoomIndex);
      sim.encounterId = encounter.encounterId;
      sim.roomIndex = encounter.currentRoomIndex;
      sim.player = createPlayerEntity(playerName, profile, encounter.playerHp);
      sim.enemies = split.wave1;
      sim.pendingAmbushSpecs = split.wave2Specs;
      sim.ambushTriggered = false;
      sim.ambushPortals = [];
      sim.ambushBanner = null;
      sim.ambushBannerTimer = 0;
      sim.hazards = [];
      sim.ambientHazardTimer = 2.8;
      sim.playerLightSpamCount = 0;
      sim.playerSpamDecayTimer = 0;
      sim.projectiles = [];
      sim.particles = [];
      sim.slashArcs = [];
      sim.afterimages = [];
      sim.floatingTexts = [];
      sim.roomElapsedSec = 0;
      sim.totalElapsedSec = 0;
      sim.damageDealtInRoom = 0;
      sim.totalDamageDealt = 0;
      sim.comboHitStreak = 0;
      sim.roomTransitionAlpha = 0.85;
      sim.outcomePhase =
        encounter.status === 'victory' ? 'victory' : encounter.status === 'defeat' ? 'defeat' : 'fighting';
      sim.roomClearSubmitted = false;
      sim.defeatSubmitted = false;
      setVictoryRewards(null);
      setSyncError(null);
    } else if (sim.roomIndex !== encounter.currentRoomIndex && encounter.status === 'active') {
      const split = splitRoomWaveEnemies(encounter, encounter.currentRoomIndex);
      sim.roomIndex = encounter.currentRoomIndex;
      sim.player.x = 160;
      sim.player.y = GROUND_Y;
      sim.player.vx = 0;
      sim.player.vy = 0;
      sim.player.facing = 1;
      sim.player.hp = Math.max(1, encounter.playerHp);
      sim.player.stamina = profile.maxStamina;
      sim.player.currentAttack = null;
      sim.player.animState = 'idle';
      sim.player.blockStartTimer = 0;
      sim.enemies = split.wave1;
      sim.pendingAmbushSpecs = split.wave2Specs;
      sim.ambushTriggered = false;
      sim.ambushPortals = [];
      sim.ambushBanner = null;
      sim.ambushBannerTimer = 0;
      sim.hazards = [];
      sim.ambientHazardTimer = 2.6;
      sim.playerLightSpamCount = 0;
      sim.playerSpamDecayTimer = 0;
      sim.projectiles = [];
      sim.slashArcs = [];
      sim.roomElapsedSec = 0;
      sim.damageDealtInRoom = 0;
      sim.roomTransitionAlpha = 0.92;
      sim.outcomePhase = 'fighting';
      sim.roomClearSubmitted = false;
    }
  }, [
    encounter.encounterId,
    encounter.currentRoomIndex,
    encounter.playerHp,
    encounter.status,
    playerName,
    profile,
    encounter,
  ]);

  const clearInputs = useCallback(() => {
    (Object.keys(heldActionsRef.current) as ControlActionKey[]).forEach(k => {
      heldActionsRef.current[k] = false;
    });
    justPressedRef.current.clear();
    touchAxisRef.current = 0;
  }, []);

  // Keyboard listeners + auto-pause on blur/tab switch
  useEffect(() => {
    const codeToActions = (code: string): ControlActionKey[] => {
      const matches: ControlActionKey[] = [];
      (Object.keys(bindings) as ControlActionKey[]).forEach(k => {
        if (bindings[k] === code) matches.push(k);
      });
      // Always allow arrow keys alongside WASD for natural ergonomics
      if (code === 'ArrowLeft' && !matches.includes('moveLeft')) matches.push('moveLeft');
      if (code === 'ArrowRight' && !matches.includes('moveRight')) matches.push('moveRight');
      if (code === 'ArrowUp' && !matches.includes('jump')) matches.push('jump');
      if (code === 'ArrowDown' && !matches.includes('crouch')) matches.push('crouch');
      return matches;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (controlsOpen) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        setIsPaused(prev => !prev);
        clearInputs();
        return;
      }
      if (isPaused || simRef.current.outcomePhase !== 'fighting') return;

      const actions = codeToActions(e.code);
      if (actions.length > 0) {
        e.preventDefault();
        for (const a of actions) {
          if (!heldActionsRef.current[a]) {
            justPressedRef.current.add(a);
          }
          heldActionsRef.current[a] = true;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const actions = codeToActions(e.code);
      for (const a of actions) {
        heldActionsRef.current[a] = false;
      }
    };

    const handleBlur = () => {
      clearInputs();
    };

    const handleVisibility = () => {
      if (document.hidden) {
        clearInputs();
        setIsPaused(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [bindings, controlsOpen, isPaused, clearInputs]);

  const handleTouchAction = useCallback((action: ControlActionKey, pressed: boolean) => {
    if (isPaused || controlsOpen || simRef.current.outcomePhase !== 'fighting') return;
    if (pressed && !heldActionsRef.current[action]) {
      justPressedRef.current.add(action);
    }
    heldActionsRef.current[action] = pressed;
  }, [isPaused, controlsOpen]);

  const handleTouchAxis = useCallback((axis: number) => {
    touchAxisRef.current = axis;
  }, []);

  // Main 60fps requestAnimationFrame Physics, Combat & Rendering Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let hudSyncTimer = 0;

    const spawnFloatingText = (
      x: number,
      y: number,
      text: string,
      color: string,
      scale = 1
    ) => {
      simRef.current.floatingTexts.push({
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
    };

    const spawnHitParticles = (x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 90 + Math.random() * 230;
        simRef.current.particles.push({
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
    };

    const buildPlayerAttack = (kind: 'light' | 'heavy' | 'special' | 'jump' | 'crouch'): ActiveAttackSpec => {
      const w = profile.weapon;
      const spd = 1 / w.speedMult;
      const sim = simRef.current;

      if (kind === 'special') {
        return {
          kind: 'special',
          animState: 'special_attack',
          startupSec: 0.16 * spd,
          activeSec: 0.22,
          recoverySec: 0.24 * spd,
          reachPx: w.reachPx + 58,
          heightPx: 112,
          yOffsetPx: -54,
          damageMult: profile.baseSpecialDamage / Math.max(1, profile.baseLightDamage),
          staminaCost: 26,
          knockbackX: 360,
          knockbackY: -220,
          staggerSec: 0.42,
          breaksGuard: true,
          lungeVx: w.style === 'sword' || w.style === 'dual_blades' ? 320 : 180,
          trailColor: w.accentHex,
        };
      }
      if (kind === 'heavy') {
        return {
          kind: 'heavy',
          animState: 'heavy_attack',
          startupSec: 0.22 * spd,
          activeSec: 0.16,
          recoverySec: 0.24 * spd,
          reachPx: w.reachPx + 24,
          heightPx: 92,
          yOffsetPx: -48,
          damageMult: profile.baseHeavyDamage / Math.max(1, profile.baseLightDamage),
          staminaCost: 18,
          knockbackX: 290,
          knockbackY: -135,
          staggerSec: 0.3,
          breaksGuard: true,
          lungeVx: 145,
          trailColor: '#F59E0B',
        };
      }
      if (kind === 'jump') {
        return {
          kind: 'jump_attack',
          animState: 'combo_attack',
          startupSec: 0.08 * spd,
          activeSec: 0.18,
          recoverySec: 0.15 * spd,
          reachPx: w.reachPx + 14,
          heightPx: 86,
          yOffsetPx: -34,
          damageMult: 1.22,
          staminaCost: 10,
          knockbackX: 190,
          knockbackY: -90,
          staggerSec: 0.2,
          breaksGuard: false,
          lungeVx: 90,
          trailColor: profile.eyeHex,
        };
      }
      if (kind === 'crouch') {
        return {
          kind: 'crouch_attack',
          animState: 'light_attack',
          startupSec: 0.08 * spd,
          activeSec: 0.14,
          recoverySec: 0.16 * spd,
          reachPx: w.reachPx + 12,
          heightPx: 46,
          yOffsetPx: -20,
          damageMult: 0.96,
          staminaCost: 7,
          knockbackX: 140,
          knockbackY: -140,
          staggerSec: 0.18,
          breaksGuard: false,
          lungeVx: 130,
          trailColor: profile.rimHex,
        };
      }

      // Light combo chain (1 -> 2 -> 3 -> optional 4)
      const step = (sim.player.comboStep % w.comboMax) + 1;
      const isFinisher = step === w.comboMax;
      return {
        kind: step === 1 ? 'light_1' : step === 2 ? 'light_2' : step === 3 ? 'light_3' : 'light_4',
        animState: step % 2 === 0 ? 'combo_attack' : 'light_attack',
        startupSec: (isFinisher ? 0.1 : 0.07) * spd,
        activeSec: 0.12,
        recoverySec: (isFinisher ? 0.22 : 0.13) * spd,
        reachPx: w.reachPx + (isFinisher ? 18 : 0),
        heightPx: 74,
        yOffsetPx: -46,
        damageMult: isFinisher ? 1.38 : 1 + (step - 1) * 0.14,
        staminaCost: 6,
        knockbackX: isFinisher ? 235 : 95,
        knockbackY: isFinisher ? -120 : -35,
        staggerSec: isFinisher ? 0.24 : 0.14,
        breaksGuard: false,
        lungeVx: isFinisher ? 160 : 95,
        trailColor: isFinisher ? w.accentHex : profile.eyeHex,
      };
    };

    const diffCfg = getDungeonDifficultyConfig(encounter.difficultyTier);

    const startPlayerAttack = (spec: ActiveAttackSpec) => {
      const sim = simRef.current;
      const p = sim.player;
      const scaledStamina = Math.round(spec.staminaCost * diffCfg.playerStaminaCostMult);
      p.currentAttack = spec;
      p.attackElapsed = 0;
      p.attackHitIds.clear();
      p.animState = spec.animState;
      p.animTime = 0;
      p.stamina = Math.max(0, p.stamina - scaledStamina);
      p.vx = p.facing * spec.lungeVx;
      p.queuedNextLight = false;

      if (spec.kind.startsWith('light_')) {
        sim.playerLightSpamCount += 1;
        sim.playerSpamDecayTimer = 1.35;
      } else {
        sim.playerLightSpamCount = 0;
      }

      if (spec.kind === 'special') {
        p.specialCooldown = profile.specialCooldownSec;
        combatAudio.playSpecial();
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
        // Staff or Spear special launches an energy wave projectile too
        if (profile.weapon.style === 'staff' || profile.weapon.style === 'spear') {
          sim.projectiles.push({
            id: `pproj_${Date.now()}`,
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
    };

    const applyHitToTarget = (
      attacker: FighterEntity,
      target: FighterEntity,
      rawDamage: number,
      breaksGuard: boolean,
      knockbackX: number,
      knockbackY: number,
      staggerSec: number,
      trailColor: string,
      isUnblockable = false
    ) => {
      if (target.hp <= 0 || target.animState === 'death') return;
      if (target.iframeTimer > 0) {
        spawnFloatingText(target.x, target.y - 102, 'DODGE!', '#38D9F5', 0.95);
        return;
      }

      const sim = simRef.current;
      const isTargetBlocking =
        target.animState === 'block' && target.facing !== attacker.facing;

      // Perfect Parry for Player when raising guard within 0.22s against a non-unblockable strike
      if (
        target.isPlayer &&
        isTargetBlocking &&
        !isUnblockable &&
        target.blockStartTimer <= 0.22 &&
        target.stamina >= 6
      ) {
        target.stamina = Math.min(target.maxStamina, target.stamina + 14);
        target.hitFlashTimer = 0.08;
        combatAudio.playGuardBreak();
        spawnHitParticles(target.x + target.facing * 20, target.y - 52, '#FBBF24', 14);
        spawnFloatingText(target.x, target.y - 118, 'PERFECT PARRY! +STAM', '#FBBF24', 1.15);
        sim.hitStopTimer = 0.055;
        if (attacker && !attacker.isPlayer && attacker.hp > 0) {
          attacker.currentAttack = null;
          attacker.pendingEnemyAttack = null;
          attacker.aiIntent = 'idle';
          attacker.hyperArmor = false;
          attacker.animState = 'stagger';
          attacker.stateTimer = 0.78;
          attacker.vulnerabilityTimer = 1.1;
          attacker.vx = -attacker.facing * 190;
          spawnFloatingText(attacker.x, attacker.y - 122, 'COUNTER WINDOW!', '#FDE047', 1.0);
        }
        return;
      }

      if (isTargetBlocking && !breaksGuard && !isUnblockable) {
        if (target.isPlayer && target.stamina < 10) {
          // Out-of-stamina Guard Crush!
          target.stamina = 0;
          target.animState = 'stagger';
          target.stateTimer = 0.62;
          combatAudio.playGuardBreak();
          spawnFloatingText(target.x, target.y - 122, 'STAMINA BROKEN!', '#FB7185', 1.12);
        } else {
          const mitigated = Math.max(2, Math.round(rawDamage * 0.18));
          target.hp = Math.max(0, target.hp - mitigated);
          target.vx = attacker.facing * knockbackX * 0.35;
          target.stamina = Math.max(0, target.stamina - (target.isPlayer ? 18 : 12));
          if (!target.isPlayer && attacker.isPlayer) {
            target.lastBlockedHits += 1;
            sim.damageDealtInRoom += mitigated;
          }
          combatAudio.playBlock();
          spawnHitParticles(target.x - target.facing * 18, target.y - 52, '#38BDF8', 8);
          spawnFloatingText(target.x, target.y - 98, `BLOCKED -${mitigated}`, '#7DD3FC', 0.92);
          return;
        }
      }

      const guardBroken = isTargetBlocking && (breaksGuard || isUnblockable);
      if (guardBroken) {
        if (target.isPlayer) target.stamina = Math.max(0, target.stamina - 28);
        combatAudio.playGuardBreak();
        spawnFloatingText(
          target.x,
          target.y - 122,
          isUnblockable ? 'UNBLOCKABLE!' : 'GUARD BREAK!',
          '#FBBF24',
          1.15
        );
      }

      let finalDamage = rawDamage;
      let isCrit = false;
      let isPunish = false;
      if (attacker.isPlayer) {
        isCrit = Math.random() < profile.critChance;
        if (isCrit) finalDamage = Math.round(finalDamage * profile.critMult);
        if (guardBroken) finalDamage = Math.round(finalDamage * 1.25);
        if (target.vulnerabilityTimer > 0) {
          isPunish = true;
          finalDamage = Math.round(finalDamage * 1.35);
        }
        finalDamage = Math.max(4, Math.round(finalDamage - target.def * 0.28));
      } else {
        if (guardBroken) finalDamage = Math.round(finalDamage * 1.12);
        finalDamage = Math.max(4, Math.round(finalDamage * (1 - profile.defenseMitigation)));
      }

      target.hp = Math.max(0, target.hp - finalDamage);
      target.hitFlashTimer = 0.11;

      if (attacker.isPlayer) {
        sim.damageDealtInRoom += finalDamage;
        sim.totalDamageDealt += finalDamage;
        sim.comboHitStreak += 1;
        sim.comboResetTimer = 2.6;
        combatAudio.playHit(breaksGuard || isPunish, isCrit || isPunish);
      } else {
        combatAudio.playHit(breaksGuard, false);
      }

      if (target.hp <= 0) {
        target.animState = 'death';
        target.animTime = 0;
        target.currentAttack = null;
        target.pendingEnemyAttack = null;
        target.vx = attacker.facing * knockbackX * 0.9;
        target.vy = -160;
        sim.shakeIntensity = Math.max(sim.shakeIntensity, target.isBoss ? 14 : 8);
        sim.hitStopTimer = target.isBoss ? 0.12 : 0.05;
        spawnHitParticles(target.x, target.y - 52, target.rimHex, target.isBoss ? 28 : 16);
      } else if (!target.hyperArmor || guardBroken) {
        target.currentAttack = null;
        target.pendingEnemyAttack = null;
        target.aiIntent = 'idle';
        target.animState = guardBroken || staggerSec >= 0.26 ? 'stagger' : 'hurt';
        target.animTime = 0;
        target.stateTimer = guardBroken ? 0.55 : staggerSec;
        target.vx = attacker.facing * knockbackX;
        if (knockbackY < -100 && target.y >= GROUND_Y - 2) {
          target.vy = knockbackY * 0.65;
        }
      }

      sim.shakeIntensity = Math.max(sim.shakeIntensity, isCrit || breaksGuard || isPunish ? 7.5 : 3.5);
      if (isCrit || breaksGuard || isPunish) {
        sim.hitStopTimer = 0.04;
      }

      spawnHitParticles(
        target.x,
        target.y - 52,
        isPunish ? '#FDE047' : isCrit ? '#FBBF24' : trailColor,
        isCrit || isPunish ? 14 : 9
      );
      spawnFloatingText(
        target.x,
        target.y - 98 * target.scale,
        isPunish
          ? `${finalDamage}! PUNISH`
          : isCrit
          ? `${finalDamage}! CRIT`
          : `${finalDamage}`,
        isPunish ? '#FDE047' : isCrit ? '#FBBF24' : target.isPlayer ? '#FB7185' : '#F2F7FF',
        isCrit || isPunish ? 1.24 : 1.0
      );
    };

    const stepFighterPhysics = (f: FighterEntity, dt: number) => {
      f.animTime += dt;
      if (f.hitFlashTimer > 0) f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
      if (f.iframeTimer > 0) f.iframeTimer = Math.max(0, f.iframeTimer - dt);
      if (f.specialCooldown > 0) f.specialCooldown = Math.max(0, f.specialCooldown - dt);
      if (f.dodgeCooldown > 0) f.dodgeCooldown = Math.max(0, f.dodgeCooldown - dt);

      // Gravity & Vertical motion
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
      } else if (!f.currentAttack && f.animState !== 'hurt' && f.animState !== 'stagger' && f.animState !== 'death') {
        f.animState = f.vy < 0 ? 'jump' : 'fall';
      }

      // Arena bounds
      f.x = Math.max(36, Math.min(ARENA_WIDTH - 36, f.x));
    };

    const stepSimulation = (dt: number) => {
      const sim = simRef.current;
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

        // Regenerate stamina when not attacking, blocking, or dodging
        if (!p.currentAttack && p.animState !== 'block' && p.animState !== 'dodge') {
          p.stamina = Math.min(p.maxStamina, p.stamina + profile.staminaRegenPerSec * dt);
          p.blockStartTimer = 0;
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
          if (Math.random() < 0.7) {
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

        // Handle Dodge (can cancel idle/walk/run/block/recovery)
        const dodgeCost = Math.round(14 * diffCfg.playerStaminaCostMult);
        if (
          justPressedRef.current.has('dodge') &&
          p.dodgeCooldown <= 0 &&
          p.stamina >= dodgeCost &&
          p.animState !== 'hurt' &&
          p.animState !== 'stagger' &&
          p.animState !== 'dodge'
        ) {
          p.currentAttack = null;
          p.stamina = Math.max(0, p.stamina - dodgeCost);
          p.dodgeCooldown = profile.dodgeCooldownSec;
          p.iframeTimer = profile.dodgeIframesSec;
          p.animState = 'dodge';
          p.stateTimer = 0.24;
          p.blockStartTimer = 0;
          sim.playerLightSpamCount = 0;
          const moveDir =
            heldActionsRef.current.moveLeft
              ? -1
              : heldActionsRef.current.moveRight
              ? 1
              : touchAxisRef.current !== 0
              ? (Math.sign(touchAxisRef.current) as 1 | -1)
              : p.facing;
          p.facing = moveDir;
          p.vx = moveDir * profile.dodgeSpeed;
          combatAudio.playDodge();
        }

        // Queue combo if player presses lightAttack mid-light-attack
        if (
          justPressedRef.current.has('lightAttack') &&
          p.currentAttack &&
          p.currentAttack.kind.startsWith('light_')
        ) {
          p.queuedNextLight = true;
        }

        if (canAct) {
          const blocking = heldActionsRef.current.block && isGrounded && p.stamina > 2;
          const crouching = heldActionsRef.current.crouch && isGrounded && !blocking;
          const specialCost = Math.round(22 * diffCfg.playerStaminaCostMult);
          const heavyCost = Math.round(16 * diffCfg.playerStaminaCostMult);
          const lightCost = Math.round(4 * diffCfg.playerStaminaCostMult);

          if (justPressedRef.current.has('specialAttack') && p.specialCooldown <= 0 && p.stamina >= specialCost) {
            startPlayerAttack(buildPlayerAttack('special'));
          } else if (justPressedRef.current.has('heavyAttack') && p.stamina >= heavyCost) {
            startPlayerAttack(buildPlayerAttack('heavy'));
          } else if (justPressedRef.current.has('lightAttack') && p.stamina >= lightCost) {
            if (!isGrounded) {
              startPlayerAttack(buildPlayerAttack('jump'));
            } else if (crouching) {
              startPlayerAttack(buildPlayerAttack('crouch'));
            } else {
              p.comboStep = (p.comboStep % profile.weapon.comboMax) + 1;
              p.comboQueueTimer = 0.72;
              startPlayerAttack(buildPlayerAttack('light'));
            }
          } else if (blocking) {
            if (p.animState !== 'block') {
              p.blockStartTimer = 0;
            } else {
              p.blockStartTimer += dt;
            }
            p.animState = 'block';
            p.stamina = Math.max(0, p.stamina - 8 * diffCfg.playerStaminaCostMult * dt);
            p.vx *= Math.pow(0.04, dt);
          } else if (crouching) {
            p.blockStartTimer = 0;
            p.animState = 'crouch';
            p.vx *= Math.pow(0.05, dt);
          } else {
            p.blockStartTimer = 0;
            let moveAxis = 0;
            if (heldActionsRef.current.moveLeft) moveAxis -= 1;
            if (heldActionsRef.current.moveRight) moveAxis += 1;
            if (Math.abs(touchAxisRef.current) > 0.15) {
              moveAxis = touchAxisRef.current;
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

            if ((justPressedRef.current.has('jump') || heldActionsRef.current.jump) && isGrounded) {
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

      justPressedRef.current.clear();

      // 2. Advance Attack Windows & Hitbox Checks (Player + Enemies)
      const allFighters: FighterEntity[] = [p, ...sim.enemies];
      for (const f of allFighters) {
        if (f.currentAttack) {
          const atk = f.currentAttack;
          f.attackElapsed += dt;
          f.vx *= Math.pow(0.18, dt);

          const activeStart = atk.startupSec;
          const activeEnd = atk.startupSec + atk.activeSec;
          const totalDur = activeEnd + atk.recoverySec;

          if (f.attackElapsed >= activeStart && f.attackElapsed <= activeEnd) {
            const boxX1 = f.facing === 1 ? f.x + 10 : f.x - 10 - atk.reachPx;
            const boxX2 = f.facing === 1 ? f.x + 10 + atk.reachPx : f.x - 10;
            const boxY1 = f.y + atk.yOffsetPx - atk.heightPx * 0.5;
            const boxY2 = f.y + atk.yOffsetPx + atk.heightPx * 0.5;

            const targets = f.isPlayer ? sim.enemies : [p];
            for (const t of targets) {
              if (t.hp <= 0 || f.attackHitIds.has(t.id)) continue;
              const tHalfW = t.width * 0.52;
              const tTop = t.animState === 'crouch' ? t.y - t.height * 0.58 : t.y - t.height;
              const overlapX = boxX1 <= t.x + tHalfW && boxX2 >= t.x - tHalfW;
              const overlapY = boxY1 <= t.y && boxY2 >= tTop;
              if (overlapX && overlapY) {
                f.attackHitIds.add(t.id);
                const rawDmg = Math.round(f.atk * atk.damageMult);
                applyHitToTarget(
                  f,
                  t,
                  rawDmg,
                  atk.breaksGuard,
                  atk.knockbackX,
                  atk.knockbackY,
                  atk.staggerSec,
                  atk.trailColor,
                  Boolean(atk.isUnblockable)
                );
              }
            }
          }

          if (f.attackElapsed >= totalDur) {
            const wasLight = atk.kind.startsWith('light_');
            f.currentAttack = null;
            f.hyperArmor = false;
            f.aiIntent = 'idle';
            if (
              f.isPlayer &&
              wasLight &&
              f.queuedNextLight &&
              f.stamina >= Math.round(4 * diffCfg.playerStaminaCostMult) &&
              sim.outcomePhase === 'fighting'
            ) {
              p.comboStep = (p.comboStep % profile.weapon.comboMax) + 1;
              p.comboQueueTimer = 0.72;
              startPlayerAttack(buildPlayerAttack('light'));
            } else {
              f.animState = f.y < GROUND_Y - 1 ? 'fall' : 'idle';
            }
          }
        }
      }

      // 3. Step Enemy AI, Wave-2 Ambush Portals, Environmental Hazards & Physics
      const roomMetaCurrent = encounter.rooms[sim.roomIndex];
      if (sim.outcomePhase === 'fighting') {
        // Trigger Telegraphed Wave-2 Ambush when wave-1 foes drop below 55% total HP or Boss enters Phase >= 2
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

        // Count down Ambush Portals and materialize enemies
        for (let i = sim.ambushPortals.length - 1; i >= 0; i--) {
          const portal = sim.ambushPortals[i];
          portal.remainingSec -= dt;
          if (portal.remainingSec <= 0) {
            const spawned = createFighterFromSpec(encounter, portal.spec, i + 2, portal.x);
            spawned.y = GROUND_Y - 90;
            spawned.spawnDropTimer = 0.22;
            sim.enemies.push(spawned);
            spawnHitParticles(portal.x, GROUND_Y - 50, '#F43F5E', 14);
            sim.ambushPortals.splice(i, 1);
          }
        }

        // Periodic Realm Environmental Hazards in Hazard-enabled Chambers
        if (roomMetaCurrent?.hazardsEnabled) {
          const bossInRoom = sim.enemies.find(e => e.isBoss && e.hp > 0);
          const hazardInterval = bossInRoom
            ? bossInRoom.phase === 3
              ? 3.1
              : bossInRoom.phase === 2
              ? 4.2
              : 6.2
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
              x: Math.max(80, Math.min(ARENA_WIDTH - 80, p.x + (Math.random() - 0.5) * 90)),
              y: GROUND_Y,
              radius: 58,
              damage: Math.round(baseAtk * 1.15),
              warningSec: Math.max(0.95, 1.35 * diffCfg.windupTimeMult),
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

        // Step & Detonate Hazard Zones
        for (let i = sim.hazards.length - 1; i >= 0; i--) {
          const haz = sim.hazards[i];
          haz.elapsedSec += dt;
          if (!haz.detonated && haz.elapsedSec >= haz.warningSec) {
            haz.detonated = true;
            sim.shakeIntensity = Math.max(sim.shakeIntensity, 6);
            spawnHitParticles(haz.x, GROUND_Y - 12, haz.color, 14);
            // Check player hit (Jump or Dodge avoids ground hazards!)
            const inRangeX = Math.abs(p.x - haz.x) <= haz.radius + p.width * 0.35;
            const onGround = !haz.groundOnly || p.y >= GROUND_Y - 24;
            if (inRangeX && onGround && p.hp > 0) {
              const dummyAttacker: FighterEntity = {
                ...p,
                isPlayer: false,
                facing: haz.x >= p.x ? -1 : 1,
              };
              applyHitToTarget(
                dummyAttacker,
                p,
                haz.damage,
                haz.breaksGuard,
                180,
                -150,
                0.24,
                haz.color,
                true
              );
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
            spawnProjectile: proj => sim.projectiles.push(proj),
            spawnParticle: pt => sim.particles.push(pt),
            spawnHazard: haz => sim.hazards.push(haz),
          });
        }
        stepFighterPhysics(enemy, dt);
      }
      stepFighterPhysics(p, dt);

      // 4. Step Projectiles
      for (let i = sim.projectiles.length - 1; i >= 0; i--) {
        const proj = sim.projectiles[i];
        proj.life -= dt;
        proj.trail.push({ x: proj.x, y: proj.y });
        if (proj.trail.length > 7) proj.trail.shift();
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;

        let hit = false;
        const targets = proj.ownerIsPlayer ? sim.enemies : [p];
        for (const t of targets) {
          if (t.hp <= 0) continue;
          const tTop = t.animState === 'crouch' ? t.y - t.height * 0.56 : t.y - t.height;
          if (
            Math.abs(proj.x - t.x) <= t.width * 0.5 + proj.radius &&
            proj.y >= tTop &&
            proj.y <= t.y
          ) {
            const dummyAttacker: FighterEntity = {
              ...p,
              isPlayer: proj.ownerIsPlayer,
              facing: proj.vx >= 0 ? 1 : -1,
            };
            applyHitToTarget(
              dummyAttacker,
              t,
              proj.damage,
              proj.breaksGuard,
              150,
              -50,
              0.18,
              proj.color
            );
            hit = true;
            break;
          }
        }
        if (hit || proj.life <= 0 || proj.x < -30 || proj.x > ARENA_WIDTH + 30) {
          sim.projectiles.splice(i, 1);
        }
      }

      // 5. Step VFX Particles, Slash Arcs, Afterimages, Floating Texts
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

      // Ambient floating embers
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

      // 6. Check Room Clear or Player Defeat (require Wave 1 + Ambush Wave 2 cleared!)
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
          // Ensure brief death anim + minimum server anti-exploit time window (>= 3.05s)
          sim.outcomeDelayTimer = Math.max(0.75, 3.05 - sim.roomElapsedSec);
          combatAudio.playRoomClear();
        }
      } else if (sim.outcomePhase === 'room_clearing' && !sim.roomClearSubmitted) {
        sim.outcomeDelayTimer -= dt;
        if (sim.outcomeDelayTimer <= 0) {
          sim.roomClearSubmitted = true;
          const defeatedIds = sim.enemies.map(e => e.id);
          const payload = {
            encounterId: sim.encounterId,
            roomIndex: sim.roomIndex,
            defeatedEnemyIds: defeatedIds,
            remainingHp: Math.max(1, Math.round(p.hp)),
            damageDealt: Math.max(
              sim.damageDealtInRoom,
              sim.enemies.reduce((s, e) => s + e.maxHp, 0)
            ),
          };
          setRoomClearBusy(true);
          void onRoomClear(payload).then(res => {
            setRoomClearBusy(false);
            if (!res.success) {
              setSyncError(res.error || 'Could not verify room clear.');
              return;
            }
            if (res.encounterCompleted) {
              sim.outcomePhase = 'victory';
              setVictoryRewards(res.rewards || null);
            }
          });
        }
      } else if (sim.outcomePhase === 'defeat' && !sim.defeatSubmitted) {
        sim.outcomeDelayTimer -= dt;
        if (sim.outcomeDelayTimer <= 0) {
          sim.defeatSubmitted = true;
          void onEncounterDefeat(sim.encounterId);
        }
      }
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(0.033, Math.max(0.001, rawDt));

      if (!isPaused && !controlsOpen) {
        stepSimulation(dt);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const sim = simRef.current;
          const ambushPortalVisuals: AmbushPortalVisual[] = sim.ambushPortals.map(pt => ({
            x: pt.x,
            remainingSec: pt.remainingSec,
            maxSec: pt.maxSec,
            color: pt.color,
          }));
          renderShadowCombatFrame({
            ctx,
            timeSec: sim.timeSec,
            artworkKey: encounter.artworkKey,
            tierNumber: encounter.tierNumber,
            player: sim.player,
            enemies: sim.enemies,
            projectiles: sim.projectiles,
            hazards: sim.hazards,
            ambushPortals: ambushPortalVisuals,
            particles: sim.particles,
            slashArcs: sim.slashArcs,
            afterimages: sim.afterimages,
            floatingTexts: sim.floatingTexts,
            shakeIntensity: sim.shakeIntensity,
            roomTransitionAlpha: sim.roomTransitionAlpha,
          });
        }
      }

      hudSyncTimer += dt;
      if (hudSyncTimer >= 0.08) {
        hudSyncTimer = 0;
        const sim = simRef.current;
        const aliveEnemies = sim.enemies.filter(e => e.hp > 0);
        const featured =
          aliveEnemies.find(e => e.isBoss) ||
          aliveEnemies.find(e => e.isMiniBoss) ||
          aliveEnemies[0] ||
          sim.enemies[0];
        const roomMeta = encounter.rooms[sim.roomIndex];
        const archMeta = featured?.archetype
          ? ENEMY_ARCHETYPE_META[featured.archetype]
          : null;
        const telegraph =
          sim.ambushBanner ||
          sim.enemies.find(e => e.hp > 0 && e.telegraphText)?.telegraphText ||
          null;
        const totalInRoom =
          roomMeta?.enemies.length ||
          sim.enemies.length + sim.pendingAmbushSpecs.length + sim.ambushPortals.length;

        setHud({
          playerHp: Math.max(0, Math.round(sim.player.hp)),
          playerMaxHp: sim.player.maxHp,
          playerStamina: Math.round(sim.player.stamina),
          playerMaxStamina: sim.player.maxStamina,
          specialCd: sim.player.specialCooldown,
          specialMaxCd: profile.specialCooldownSec,
          comboCount: sim.comboHitStreak,
          roomIndex: sim.roomIndex,
          roomName: roomMeta?.roomName || `Room ${sim.roomIndex + 1}`,
          enemiesAlive: aliveEnemies.length + sim.pendingAmbushSpecs.length + sim.ambushPortals.length,
          enemiesTotal: totalInRoom,
          featuredEnemyName: featured?.name || encounter.bossName,
          featuredEnemyRole: featured?.isBoss
            ? `Floor ${encounter.level} Boss`
            : featured?.isMiniBoss
            ? 'Sanctum Mini-Boss'
            : archMeta?.roleTag || 'Shadow Enemy',
          featuredEnemyHp: Math.max(0, Math.round(featured?.hp || 0)),
          featuredEnemyMaxHp: featured?.maxHp || 1,
          featuredEnemyIsBoss: Boolean(featured?.isBoss),
          bossPhase: featured?.phase || 1,
          difficultyTier,
          telegraphBanner: telegraph,
          elapsedSec: Math.floor(sim.totalElapsedSec),
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [
    isPaused,
    controlsOpen,
    encounter.artworkKey,
    encounter.tierNumber,
    encounter.element,
    encounter.bossName,
    encounter.level,
    encounter.rooms,
    profile,
    onRoomClear,
    onEncounterDefeat,
  ]);

  const playerHpPct = Math.max(0, Math.min(100, (hud.playerHp / Math.max(1, hud.playerMaxHp)) * 100));
  const staminaPct = Math.max(0, Math.min(100, (hud.playerStamina / Math.max(1, hud.playerMaxStamina)) * 100));
  const enemyHpPct = Math.max(0, Math.min(100, (hud.featuredEnemyHp / Math.max(1, hud.featuredEnemyMaxHp)) * 100));
  const specialReady = hud.specialCd <= 0.05;
  const specialFillPct = specialReady
    ? 100
    : Math.max(0, Math.min(100, ((hud.specialMaxCd - hud.specialCd) / Math.max(0.1, hud.specialMaxCd)) * 100));

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const outcome = simRef.current.outcomePhase;
  const equippedWeapon = useMemo(() => profile.weapon, [profile.weapon]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-purple-500/30 bg-[#070B18] shadow-2xl">
      {/* Top Tactical Dungeon Header & Room Progress Strip */}
      <div className="border-b border-white/10 bg-[#0A1124]/95 px-4 py-3 sm:px-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-purple-300">
              FLOOR {encounter.level}
            </span>
            <span className="text-slate-600">·</span>
            <span
              className={`font-mono text-[11px] font-black uppercase tracking-wider ${
                hud.difficultyTier === 'hell'
                  ? 'text-rose-400'
                  : hud.difficultyTier === 'nightmare'
                  ? 'text-purple-300'
                  : hud.difficultyTier === 'hard'
                  ? 'text-amber-300'
                  : 'text-cyan-300'
              }`}
            >
              {hud.difficultyTier.toUpperCase()}
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-['Cinzel'] font-bold text-white">{encounter.realmName}</span>
            <span className="text-slate-600">·</span>
            <span className="font-mono text-[11px] text-amber-300">
              {equippedWeapon.name}
            </span>
          </div>

          {/* Room Progression Map Nodes */}
          <div className="flex items-center gap-1.5">
            {encounter.rooms.map((rm, idx) => {
              const cleared = idx < hud.roomIndex || outcome === 'victory';
              const active = idx === hud.roomIndex && outcome !== 'victory';
              return (
                <React.Fragment key={rm.roomIndex}>
                  <div
                    className={`flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                      cleared
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                        : active
                        ? 'border-purple-400/60 bg-purple-500/20 text-purple-200'
                        : 'border-white/10 bg-slate-900/60 text-slate-500'
                    }`}
                  >
                    {cleared ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : rm.roomType === 'boss' ? (
                      <Skull className="h-3 w-3 text-rose-400" />
                    ) : (
                      <Swords className="h-3 w-3" />
                    )}
                    <span className="hidden sm:inline">
                      {rm.roomType === 'boss' ? 'Boss' : `Room ${idx + 1}`}
                    </span>
                    <span className="sm:hidden">{idx + 1}</span>
                  </div>
                  {idx < encounter.rooms.length - 1 && (
                    <span className="text-[10px] text-slate-600">→</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold tabular-nums text-slate-300">
              {formatClock(hud.elapsedSec)}
            </span>
            <button
              type="button"
              onClick={onToggleSound}
              className="rounded-lg border border-white/10 bg-[#060B17] p-1.5 text-slate-300 transition hover:border-purple-400/40 hover:text-white cursor-pointer"
              title={soundEnabled ? 'Mute Combat SFX' : 'Enable Combat SFX'}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                clearInputs();
                setControlsOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#060B17] px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-purple-400/45 hover:text-white cursor-pointer"
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Controls</span>
            </button>
            <button
              type="button"
              onClick={() => {
                clearInputs();
                setIsPaused(p => !p);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-purple-400/35 bg-purple-500/15 px-2.5 py-1 text-[11px] font-bold text-purple-200 transition hover:bg-purple-500/25 cursor-pointer"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          </div>
        </div>

        {/* Combatant HUD Bars */}
        <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
          {/* Player Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 truncate">
                <span className="font-bold text-white">{playerName}</span>
                <span className="font-mono text-[10px] text-cyan-300">{profile.heroName}</span>
              </div>
              <span className="font-mono font-bold tabular-nums text-emerald-300">
                {hud.playerHp} / {hud.playerMaxHp} HP
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 transition-all duration-100"
                style={{ width: `${playerHpPct}%` }}
              />
            </div>

            <div className="mt-1.5 grid grid-cols-2 gap-2 text-[10px]">
              <div>
                <div className="mb-0.5 flex items-center justify-between text-cyan-300">
                  <span>STAMINA</span>
                  <span className="font-mono tabular-nums">{hud.playerStamina}/{hud.playerMaxStamina}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-300 transition-all duration-75"
                    style={{ width: `${staminaPct}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="mb-0.5 flex items-center justify-between text-purple-300">
                  <span className="truncate">{equippedWeapon.specialName}</span>
                  <span className="font-mono tabular-nums">
                    {specialReady ? 'READY' : `${hud.specialCd.toFixed(1)}s`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                  <div
                    className={`h-full rounded-full transition-all duration-75 ${
                      specialReady
                        ? 'bg-gradient-to-r from-purple-400 to-amber-300'
                        : 'bg-purple-700/70'
                    }`}
                    style={{ width: `${specialFillPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Center Room & Combo Emblem */}
          <div className="flex flex-row items-center justify-center gap-3 md:flex-col md:gap-1">
            <div className="rounded-xl border border-purple-400/35 bg-[#060B17] px-3 py-1 text-center">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-purple-300">
                {hud.roomName}
              </div>
              <div className="font-mono text-[11px] font-bold text-white tabular-nums">
                {hud.enemiesAlive} / {hud.enemiesTotal} Foes
              </div>
            </div>
            {hud.comboCount > 1 && (
              <div className="inline-flex items-center gap-1 font-mono text-xs font-black text-amber-300 tabular-nums">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                {hud.comboCount} HIT COMBO
              </div>
            )}
          </div>

          {/* Target Enemy / Boss Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-mono font-bold tabular-nums text-rose-300">
                {hud.featuredEnemyHp} / {hud.featuredEnemyMaxHp} HP
              </span>
              <div className="flex items-center gap-2 truncate">
                {hud.bossPhase >= 2 && hud.featuredEnemyIsBoss && (
                  <span
                    className={`font-mono text-[10px] font-bold uppercase ${
                      hud.bossPhase === 3 ? 'text-rose-400' : 'text-amber-300'
                    }`}
                  >
                    PHASE {hud.bossPhase}
                  </span>
                )}
                <span className="font-mono text-[10px] text-amber-300">{hud.featuredEnemyRole}</span>
                <span className="font-bold text-white">{hud.featuredEnemyName}</span>
              </div>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-white/10">
              <div
                className="ml-auto h-full rounded-full bg-gradient-to-l from-rose-500 via-purple-500 to-amber-400 transition-all duration-100"
                style={{ width: `${enemyHpPct}%` }}
              />
            </div>
            <p className="mt-1.5 text-right text-[10px] text-slate-400">
              {profile.fitnessSummary.strBonusLabel} · {profile.fitnessSummary.agiBonusLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Real-Time 2D Canvas Stage */}
      <div className="relative bg-[#050711]">
        {hud.telegraphBanner && outcome === 'fighting' && (
          <div className="pointer-events-none absolute inset-x-4 top-3 z-20 mx-auto flex max-w-xl items-center justify-center gap-2 rounded-xl border border-amber-400/55 bg-[#090C1B]/90 px-4 py-2 text-center text-xs font-bold text-amber-200 backdrop-blur-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>{hud.telegraphBanner}</span>
          </div>
        )}

        {syncError && (
          <div className="absolute inset-x-4 top-3 z-30 mx-auto max-w-lg rounded-xl border border-rose-400/50 bg-rose-950/90 px-4 py-2 text-center text-xs font-semibold text-rose-200">
            {syncError}
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={ARENA_WIDTH}
          height={ARENA_HEIGHT}
          className="block h-auto w-full select-none"
        />

        {/* Room Transition Banner */}
        {outcome === 'room_clearing' && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#050711]/45 backdrop-blur-[2px]">
            <div className="rounded-2xl border border-emerald-400/50 bg-[#081224]/95 px-6 py-4 text-center shadow-2xl">
              <div className="font-mono text-xs font-bold uppercase tracking-widest text-emerald-300">
                Room Cleared
              </div>
              <div className="mt-1 font-['Cinzel'] text-xl font-black text-white">
                {roomClearBusy ? 'Advancing Deeper...' : 'Advancing to Next Chamber...'}
              </div>
            </div>
          </div>
        )}

        {/* Pause Overlay */}
        {isPaused && outcome === 'fighting' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#050711]/82 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-purple-400/40 bg-[#0B1224] p-6 text-center shadow-2xl">
              <Pause className="mx-auto h-8 w-8 text-purple-300" />
              <h3 className="mt-2 font-['Cinzel'] text-2xl font-black text-white">COMBAT PAUSED</h3>
              <p className="mt-1 text-xs text-slate-400">
                Floor {encounter.level} · {hud.roomName}
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPaused(false)}
                  className="rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110 cursor-pointer"
                >
                  Resume Combat
                </button>
                <button
                  type="button"
                  onClick={() => setControlsOpen(true)}
                  className="rounded-xl border border-white/15 bg-[#060C1A] px-5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-purple-400/50 cursor-pointer"
                >
                  Keybindings &amp; Audio Settings
                </button>
                <button
                  type="button"
                  onClick={onExitArena}
                  className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 cursor-pointer"
                >
                  Retreat to Dungeon Map
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Animated Victory / Defeat Overlay */}
        {(outcome === 'victory' || outcome === 'defeat') && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#050711]/85 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-purple-400/40 bg-[#0A1326] p-6 text-center shadow-2xl">
              <div
                className={`mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl border ${
                  outcome === 'victory'
                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                    : 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                }`}
              >
                {outcome === 'victory' ? <Trophy className="h-7 w-7" /> : <RotateCcw className="h-7 w-7" />}
              </div>
              <h3 className="font-['Cinzel'] text-2xl font-black tracking-wide text-white">
                {outcome === 'victory' ? 'DUNGEON CLEARED!' : 'FALLEN IN BATTLE'}
              </h3>
              <p className="mt-1.5 text-xs text-slate-300">
                {outcome === 'victory'
                  ? `You vanquished ${encounter.bossName} on Floor ${encounter.level} in ${formatClock(hud.elapsedSec)}.`
                  : `${encounter.bossName}’s forces overwhelmed you on Floor ${encounter.level}.`}
              </p>

              {outcome === 'victory' && victoryRewards && (
                <div className="mt-4 space-y-2">
                  <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200">
                    <Sparkles className="h-4 w-4" />
                    +{victoryRewards.xp} Player XP · +{victoryRewards.gold} Gold
                    {victoryRewards.firstTimeLevelClear ? ' · Next Floor Unlocked!' : ''}
                  </div>
                  {(victoryRewards.newlyUnlockedWeaponIds?.length || 0) > 0 && (
                    <div className="text-xs font-semibold text-cyan-300">
                      New Weapon Unlocked:{' '}
                      {victoryRewards.newlyUnlockedWeaponIds!
                        .map(id => getShadowWeaponById(id).name)
                        .join(', ')}
                    </div>
                  )}
                  {(victoryRewards.newlyUnlockedArmorIds?.length || 0) > 0 && (
                    <div className="text-xs font-semibold text-purple-300">
                      New Armor Unlocked:{' '}
                      {victoryRewards.newlyUnlockedArmorIds!
                        .map(id => getShadowArmorById(id).name)
                        .join(', ')}
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                {outcome === 'victory' ? (
                  <button
                    type="button"
                    onClick={() => onAdvanceNextFloor(Math.min(100, encounter.level + 1))}
                    className="rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-sm font-black text-[#061225] shadow-lg transition hover:brightness-110 cursor-pointer"
                  >
                    {encounter.level >= 100
                      ? 'Replay Floor 100'
                      : `Enter Floor ${encounter.level + 1}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRetryFloor(encounter.level)}
                    className="rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110 cursor-pointer"
                  >
                    Retry Floor {encounter.level}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExitArena}
                  className="rounded-xl border border-white/15 bg-[#060C1A] px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-white/35 cursor-pointer"
                >
                  Loadout &amp; Floor Map
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Responsive Mobile Touch Controls */}
      {showTouchControls && outcome === 'fighting' && !isPaused && (
        <MobileTouchControls
          onAxisChange={handleTouchAxis}
          onActionState={handleTouchAction}
          specialReady={specialReady}
          specialCooldownSec={hud.specialCd}
        />
      )}

      {/* Keybind Reference Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0A1124] px-4 py-2.5 text-[11px] text-slate-300">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
          <span>
            <strong className="text-white">
              {formatKeyCodeLabel(bindings.moveLeft)}/{formatKeyCodeLabel(bindings.moveRight)}
            </strong>{' '}
            Move
          </span>
          <span>
            <strong className="text-white">{formatKeyCodeLabel(bindings.jump)}</strong> Jump
          </span>
          <span>
            <strong className="text-white">{formatKeyCodeLabel(bindings.crouch)}</strong> Crouch
          </span>
          <span className="text-cyan-300">
            <strong>{formatKeyCodeLabel(bindings.lightAttack)}</strong> Light
          </span>
          <span className="text-amber-300">
            <strong>{formatKeyCodeLabel(bindings.heavyAttack)}</strong> Heavy
          </span>
          <span className="text-purple-300">
            <strong>{formatKeyCodeLabel(bindings.specialAttack)}</strong> Special
          </span>
          <span className="text-sky-300">
            <strong>{formatKeyCodeLabel(bindings.block)}</strong> Block
          </span>
          <span className="text-emerald-300">
            <strong>{formatKeyCodeLabel(bindings.dodge)}</strong> Dodge
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
            <Shield className="h-3 w-3 text-purple-300" />
            {profile.armor.name}
          </span>
          <button
            type="button"
            onClick={() => setShowTouchControls(v => !v)}
            className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:border-purple-400/40 hover:text-white cursor-pointer"
          >
            {showTouchControls ? 'Hide Touch Pad' : 'Touch Pad'}
          </button>
        </div>
      </div>

      <KeybindSettingsModal
        isOpen={controlsOpen}
        bindings={bindings}
        soundEnabled={soundEnabled}
        showTouchControls={showTouchControls}
        onToggleSound={onToggleSound}
        onToggleTouchControls={() => setShowTouchControls(v => !v)}
        onChangeBindings={next => {
          setBindings(next);
          saveKeyBindings(next);
        }}
        onClose={() => setControlsOpen(false)}
      />
    </div>
  );
};
