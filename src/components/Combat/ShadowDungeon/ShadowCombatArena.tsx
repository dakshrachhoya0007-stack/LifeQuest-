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
  ShadowRoomClearResult,
} from '../../../types/game';
import {
  ENEMY_ARCHETYPE_META,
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
  type ControlActionKey,
  type KeyBindingsMap,
  type PlayerCombatProfile,
} from './types';
import { combatAudio } from './combatAudio';
import {
  createArenaSimulation,
  splitRoomWaveEnemies,
  stepArenaSimulation,
  type ArenaSimulationState,
} from './combatSimulation';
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
  const simRef = useRef<ArenaSimulationState>(
    createArenaSimulation({
      encounter,
      playerName,
      profile,
      headless: false,
    })
  );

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
      simRef.current = createArenaSimulation({
        encounter,
        playerName,
        profile,
        headless: false,
      });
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
      sim.player.staminaRegenDelay = 0;
      sim.player.parryLockoutTimer = 0;
      sim.player.poiseHealth = sim.player.maxPoise;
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

    const tick = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(0.033, Math.max(0.001, rawDt));

      if (!isPaused && !controlsOpen) {
        const sim = simRef.current;
        stepArenaSimulation({
          sim,
          encounter,
          profile,
          input: {
            held: heldActionsRef.current,
            justPressed: justPressedRef.current,
            touchAxis: touchAxisRef.current,
          },
          dt,
        });

        // Handle Room Clear & Defeat server persistence transitions
        if (sim.outcomePhase === 'room_clearing' && !sim.roomClearSubmitted) {
          sim.outcomeDelayTimer -= dt;
          if (sim.outcomeDelayTimer <= 0) {
            sim.roomClearSubmitted = true;
            const defeatedIds = sim.enemies.map(e => e.id);
            const payload = {
              encounterId: sim.encounterId,
              roomIndex: sim.roomIndex,
              defeatedEnemyIds: defeatedIds,
              remainingHp: Math.max(1, Math.round(sim.player.hp)),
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
