import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { isSupabaseAuthConfigured, resolveVerifiedCaller } from './authGuard.ts';
import type {
  DungeonCombatAction,
  DungeonDifficultyTier,
  DungeonEncounterState,
  ShadowDungeonEnemySpec,
  ShadowDungeonRoomSpec,
  ShadowEnemyArchetype,
} from '../src/types/game.ts';
import {
  DUNGEON_BOSS_TIERS,
  MAX_DAILY_DUNGEON_COMPLETIONS,
  SHADOW_ARMORS,
  SHADOW_WEAPONS,
  computeDungeonBossMaxHp,
  getBossSpecForDungeonLevel,
  getBossTierSummaries,
  getDungeonDifficultyConfig,
  getRequiredStrengthForFloor,
  getShadowArmorById,
  getShadowWeaponById,
  isArmorUnlockedForProgress,
  isWeaponUnlockedForProgress,
  normalizeDungeonDifficulty,
} from '../src/data/shadowDungeonData.ts';

export {
  DUNGEON_BOSS_TIERS,
  MAX_DAILY_DUNGEON_COMPLETIONS,
  computeDungeonBossMaxHp,
  getBossSpecForDungeonLevel,
  getRequiredStrengthForFloor,
  normalizeDungeonDifficulty,
};

interface PlayerDungeonRecord {
  userId: string;
  dungeonLevel: number;
  highestClearedLevel: number;
  totalWins: number;
  totalEnemiesDefeated: number;
  totalBossesDefeated: number;
  dailyCompletionsDate: string;
  dailyCompletionsCount: number;
  difficultyTier: DungeonDifficultyTier;
  equippedWeaponId: string;
  equippedArmorId: string;
  claimedEncounterIds: string[];
  activeEncounter: DungeonEncounterState | null;
  updatedAt: string;
}

interface DungeonLedgerFile {
  players: Record<string, PlayerDungeonRecord>;
}

const MIN_ROOM_CLEAR_DURATION_MS = 2800;

export function getDateKeyInTimezone(date: Date, timezone?: string): string {
  const tz = typeof timezone === 'string' && timezone.trim() ? timezone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    const d = parts.find(p => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback to UTC date
  }
  return date.toISOString().slice(0, 10);
}

function makeEnemySpec(
  encounterId: string,
  roomIndex: number,
  slotIndex: number,
  archetype: ShadowEnemyArchetype,
  level: number,
  tierNumber: number,
  realmName: string,
  difficultyTier: DungeonDifficultyTier = 'normal',
  options?: { isMiniBoss?: boolean; spawnWave?: 1 | 2 }
): ShadowDungeonEnemySpec {
  const diffCfg = getDungeonDifficultyConfig(difficultyTier);
  const levelScale = 1 + (level - 1) * 0.14 + (tierNumber - 1) * 0.25;
  const miniHpMult = options?.isMiniBoss ? 1.32 : 1;
  const miniAtkMult = options?.isMiniBoss ? 1.18 : 1;
  const miniDefMult = options?.isMiniBoss ? 1.15 : 1;
  const id = `${encounterId}_r${roomIndex}_e${slotIndex}`;
  const hpMult = levelScale * Math.max(1, diffCfg.enemyHpMult) * miniHpMult;
  const atkMult = levelScale * diffCfg.enemyAtkMult * miniAtkMult;
  const defScale = diffCfg.enemyDefMult * miniDefMult;
  const spdMult = diffCfg.enemySpeedMult;

  switch (archetype) {
    case 'fast_assassin':
      return {
        id,
        name: options?.isMiniBoss ? 'Nightblade Stalker' : 'Umbral Assassin',
        title: `${options?.isMiniBoss ? 'Mini-Boss · ' : ''}Shade Stalker · ${realmName}`,
        archetype,
        maxHp: Math.round(98 * hpMult),
        atk: Math.round(14 * atkMult),
        def: Math.round((5 + level * 0.6) * defScale),
        speed: Math.round(290 * spdMult),
        isBoss: false,
        isMiniBoss: options?.isMiniBoss,
        spawnWave: options?.spawnWave ?? 1,
      };
    case 'heavy_brute':
      return {
        id,
        name: options?.isMiniBoss ? 'Crag Juggernaut' : 'Obsidian Brute',
        title: `${options?.isMiniBoss ? 'Mini-Boss · ' : ''}Crag Enforcer · ${realmName}`,
        archetype,
        maxHp: Math.round(196 * hpMult),
        atk: Math.round(21 * atkMult),
        def: Math.round((10 + level * 0.95) * defScale),
        speed: Math.round(152 * spdMult),
        isBoss: false,
        isMiniBoss: options?.isMiniBoss,
        spawnWave: options?.spawnWave ?? 1,
      };
    case 'defensive_guardian':
      return {
        id,
        name: options?.isMiniBoss ? 'Aegis Commander' : 'Bastion Warden',
        title: `${options?.isMiniBoss ? 'Mini-Boss · ' : ''}Shield Sentinel · ${realmName}`,
        archetype,
        maxHp: Math.round(162 * hpMult),
        atk: Math.round(15 * atkMult),
        def: Math.round((13 + level * 1.1) * defScale),
        speed: Math.round(170 * spdMult),
        isBoss: false,
        isMiniBoss: options?.isMiniBoss,
        spawnWave: options?.spawnWave ?? 1,
      };
    case 'ranged_shadow':
      return {
        id,
        name: 'Rift Channeler',
        title: `Void Caster · ${realmName}`,
        archetype,
        maxHp: Math.round(94 * hpMult),
        atk: Math.round(17 * atkMult),
        def: Math.round((5 + level * 0.55) * defScale),
        speed: Math.round(180 * spdMult),
        isBoss: false,
        isMiniBoss: options?.isMiniBoss,
        spawnWave: options?.spawnWave ?? 1,
      };
    case 'elite_shadow':
      return {
        id,
        name: options?.isMiniBoss ? 'Sanctum Executioner' : 'Eclipse Duelist',
        title: `${options?.isMiniBoss ? 'Mini-Boss · ' : ''}Sanctum Champion · ${realmName}`,
        archetype,
        maxHp: Math.round(224 * hpMult),
        atk: Math.round(22 * atkMult),
        def: Math.round((11 + level * 1.0) * defScale),
        speed: Math.round(248 * spdMult),
        isBoss: false,
        isMiniBoss: options?.isMiniBoss,
        spawnWave: options?.spawnWave ?? 1,
      };
    case 'basic_warrior':
    default:
      return {
        id,
        name: 'Shadow Vanguard',
        title: `Oathbound Husk · ${realmName}`,
        archetype: 'basic_warrior',
        maxHp: Math.round(122 * hpMult),
        atk: Math.round(15 * atkMult),
        def: Math.round((6 + level * 0.7) * defScale),
        speed: Math.round(200 * spdMult),
        isBoss: false,
        isMiniBoss: options?.isMiniBoss,
        spawnWave: options?.spawnWave ?? 1,
      };
  }
}

export function generateRoomsForDungeonFloor(
  encounterId: string,
  level: number,
  difficulty?: DungeonDifficultyTier | string | null
): ShadowDungeonRoomSpec[] {
  const difficultyTier = normalizeDungeonDifficulty(difficulty);
  const diffCfg = getDungeonDifficultyConfig(difficultyTier);
  const spec = getBossSpecForDungeonLevel(level, difficultyTier);
  const realm = spec.template.realmName;

  // Room 1: Vanguard Skirmish
  const room1Enemies: ShadowDungeonEnemySpec[] = [
    makeEnemySpec(encounterId, 0, 0, 'basic_warrior', level, spec.tierNumber, realm, difficultyTier),
    makeEnemySpec(
      encounterId,
      0,
      1,
      level >= 3 || difficultyTier !== 'normal'
        ? level % 2 === 0
          ? 'fast_assassin'
          : 'ranged_shadow'
        : 'basic_warrior',
      level,
      spec.tierNumber,
      realm,
      difficultyTier
    ),
  ];
  if (difficultyTier === 'hard' || difficultyTier === 'nightmare' || difficultyTier === 'hell') {
    room1Enemies.push(
      makeEnemySpec(
        encounterId,
        0,
        2,
        difficultyTier === 'hell' ? 'fast_assassin' : 'basic_warrior',
        level,
        spec.tierNumber,
        realm,
        difficultyTier,
        { spawnWave: difficultyTier === 'nightmare' || difficultyTier === 'hell' ? 2 : 1 }
      )
    );
  }

  // Room 2: Tactical Elite / Mini-Boss & Ambush Chamber
  const hasMiniBoss = difficultyTier !== 'normal' || level >= 5;
  const room2Enemies: ShadowDungeonEnemySpec[] = [
    makeEnemySpec(
      encounterId,
      1,
      0,
      level % 3 === 0 ? 'heavy_brute' : 'defensive_guardian',
      level,
      spec.tierNumber,
      realm,
      difficultyTier
    ),
    makeEnemySpec(
      encounterId,
      1,
      1,
      level >= 8 || difficultyTier !== 'normal' ? 'elite_shadow' : 'fast_assassin',
      level,
      spec.tierNumber,
      realm,
      difficultyTier,
      { isMiniBoss: hasMiniBoss }
    ),
  ];
  if (level >= 4 || difficultyTier !== 'normal') {
    room2Enemies.push(
      makeEnemySpec(encounterId, 1, 2, 'ranged_shadow', level, spec.tierNumber, realm, difficultyTier)
    );
  }
  if (diffCfg.ambushEnabled) {
    room2Enemies.push(
      makeEnemySpec(
        encounterId,
        1,
        3,
        difficultyTier === 'hell' ? 'elite_shadow' : 'fast_assassin',
        level,
        spec.tierNumber,
        realm,
        difficultyTier,
        { spawnWave: 2 }
      )
    );
  }

  // Room 3: Boss Sanctum — exponential 8.36x boss HP
  const bossEnemy: ShadowDungeonEnemySpec = {
    id: `${encounterId}_r2_boss`,
    name: spec.template.bossName,
    title: spec.template.bossTitle,
    archetype: 'dungeon_boss',
    maxHp: spec.bossMaxHp,
    atk: spec.bossAtk,
    def: spec.bossDef,
    speed: Math.round((222 + Math.min(44, spec.tierNumber * 4)) * diffCfg.enemySpeedMult),
    isBoss: true,
    spawnWave: 1,
    signatureName: spec.template.signatureName,
    signatureTelegraph: spec.template.signatureTelegraph,
    phase2Threshold: 0.65,
    phase3Threshold: diffCfg.bossMaxPhases >= 3 ? 0.3 : undefined,
  };

  const bossRoomEnemies: ShadowDungeonEnemySpec[] = [bossEnemy];
  if (
    difficultyTier === 'nightmare' ||
    difficultyTier === 'hell' ||
    (level >= 15 && level % 5 === 0)
  ) {
    bossRoomEnemies.push(
      makeEnemySpec(
        encounterId,
        2,
        1,
        difficultyTier === 'hell' ? 'elite_shadow' : 'ranged_shadow',
        Math.max(1, level - 2),
        spec.tierNumber,
        realm,
        difficultyTier,
        { spawnWave: 2 }
      )
    );
  }

  return [
    {
      roomIndex: 0,
      roomType: 'combat',
      roomName: 'Outer Threshold',
      subtitle: `${realm} · ${diffCfg.label} Vanguard`,
      enemies: room1Enemies,
      hazardsEnabled: difficultyTier === 'nightmare' || difficultyTier === 'hell',
      ambushWarningText:
        difficultyTier === 'nightmare' || difficultyTier === 'hell'
          ? 'Shadow Ambush incoming — watch both flanks!'
          : undefined,
      cleared: false,
    },
    {
      roomIndex: 1,
      roomType: 'elite',
      roomName: 'Sanctum Gauntlet',
      subtitle: `${realm} · ${hasMiniBoss ? 'Mini-Boss & Ambush' : 'Guarded Ambush'}`,
      enemies: room2Enemies,
      hazardsEnabled: diffCfg.hazardsEnabled || level >= 6,
      ambushWarningText: diffCfg.ambushEnabled
        ? 'Sanctum Reinforcement Portal detected!'
        : undefined,
      cleared: false,
    },
    {
      roomIndex: 2,
      roomType: 'boss',
      roomName: 'Throne Chamber',
      subtitle: `${spec.template.bossName} Awaits (${diffCfg.label})`,
      enemies: bossRoomEnemies,
      hazardsEnabled: true,
      ambushWarningText:
        bossRoomEnemies.length > 1
          ? `${spec.template.bossName} summons a Shadow Escort!`
          : undefined,
      cleared: false,
    },
  ];
}

export function createDungeonService(
  rootDir: string,
  deps?: {
    creditGold?: (
      userId: string,
      amount: number,
      source: string,
      idempotencyKey?: string
    ) => Promise<any>;
    getVerifiedStrength?: (userId: string) => Promise<number> | number;
  }
) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_dungeons.json');
  let queueLock: Promise<void> = Promise.resolve();

  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = queueLock;
    queueLock = new Promise<void>(resolve => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const readLedger = (): DungeonLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const raw = fs.readFileSync(LEDGER_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          players:
            parsed?.players && typeof parsed.players === 'object' ? parsed.players : {},
        };
      }
    } catch {
      // ignore corrupted file
    }
    return { players: {} };
  };

  const writeLedger = (ledger: DungeonLedgerFile) => {
    const tmp = `${LEDGER_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2), 'utf8');
    fs.renameSync(tmp, LEDGER_PATH);
  };

  const ensurePlayerRecord = (
    ledger: DungeonLedgerFile,
    userId: string,
    todayKey: string
  ): PlayerDungeonRecord => {
    const existing = ledger.players[userId];
    if (existing) {
      if (typeof existing.totalEnemiesDefeated !== 'number') existing.totalEnemiesDefeated = 0;
      if (typeof existing.totalBossesDefeated !== 'number') {
        existing.totalBossesDefeated = existing.totalWins || 0;
      }
      if (existing.dailyCompletionsDate !== todayKey) {
        existing.dailyCompletionsDate = todayKey;
        existing.dailyCompletionsCount = 0;
      } else {
        existing.dailyCompletionsCount = Math.max(
          0,
          Number(existing.dailyCompletionsCount || 0)
        );
      }
      existing.difficultyTier = normalizeDungeonDifficulty(existing.difficultyTier);
      if (
        !existing.equippedWeaponId ||
        !isWeaponUnlockedForProgress(existing.equippedWeaponId, existing.highestClearedLevel)
      ) {
        existing.equippedWeaponId = SHADOW_WEAPONS[0].id;
      }
      if (
        !existing.equippedArmorId ||
        !isArmorUnlockedForProgress(existing.equippedArmorId, existing.highestClearedLevel)
      ) {
        existing.equippedArmorId = SHADOW_ARMORS[0].id;
      }
      if (!Array.isArray(existing.claimedEncounterIds)) {
        existing.claimedEncounterIds = [];
      }
      if (existing.activeEncounter && !Array.isArray((existing.activeEncounter as any).rooms)) {
        existing.activeEncounter = null;
      }
      // Deterministically synchronize activeEncounter bossMaxHp from base formula (never re-multiply)
      if (existing.activeEncounter) {
        const enc = existing.activeEncounter;
        const spec = getBossSpecForDungeonLevel(enc.level, enc.difficultyTier);
        enc.bossMaxHp = spec.bossMaxHp;
        enc.rewardXp = spec.rewardXp;
        enc.rewardGold = spec.rewardGold;
        if (enc.status === 'active') {
          enc.bossHp = Math.max(0, Math.min(spec.bossMaxHp, Number(enc.bossHp || spec.bossMaxHp)));
        }
        const bossRoom = enc.rooms?.[2];
        const bossSpecEntry = bossRoom?.enemies?.find(e => e.isBoss);
        if (bossSpecEntry) {
          bossSpecEntry.maxHp = spec.bossMaxHp;
        }
      }
      return existing;
    }
    const created: PlayerDungeonRecord = {
      userId,
      dungeonLevel: 1,
      highestClearedLevel: 0,
      totalWins: 0,
      totalEnemiesDefeated: 0,
      totalBossesDefeated: 0,
      dailyCompletionsDate: todayKey,
      dailyCompletionsCount: 0,
      difficultyTier: 'normal',
      equippedWeaponId: SHADOW_WEAPONS[0].id,
      equippedArmorId: SHADOW_ARMORS[0].id,
      claimedEncounterIds: [],
      activeEncounter: null,
      updatedAt: new Date().toISOString(),
    };
    ledger.players[userId] = created;
    return created;
  };

  const getSupabaseRpcContext = (req: Request) => {
    const authHeader = String(req.headers['authorization'] || '').trim();
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
    const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
    if (!bearer || !supabaseUrl || !anonKey || !isSupabaseAuthConfigured()) {
      return null;
    }
    return {
      bearer,
      baseUrl: supabaseUrl.replace(/\/+$/, ''),
      anonKey,
    };
  };

  const callDungeonSupabaseRpc = async (
    ctx: { bearer: string; baseUrl: string; anonKey: string },
    fnName: string,
    payload: Record<string, any>
  ) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(`${ctx.baseUrl}/rest/v1/rpc/${fnName}`, {
        method: 'POST',
        headers: {
          apikey: ctx.anonKey,
          Authorization: `Bearer ${ctx.bearer}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!resp.ok) return null;
      return await resp.json().catch(() => null);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const persistDungeonRecordToSupabase = async (
    req: Request,
    rec: PlayerDungeonRecord,
    clearActiveEncounter: boolean = false
  ): Promise<void> => {
    const ctx = getSupabaseRpcContext(req);
    if (!ctx) return;
    await callDungeonSupabaseRpc(ctx, 'rpc_save_dungeon_progress', {
      p_difficulty_tier: rec.difficultyTier,
      p_equipped_weapon_id: rec.equippedWeaponId,
      p_equipped_armor_id: rec.equippedArmorId,
      p_active_encounter: clearActiveEncounter ? null : rec.activeEncounter,
      p_clear_active_encounter: clearActiveEncounter,
      p_active_boss_hp: rec.activeEncounter ? rec.activeEncounter.bossHp : null,
      p_player_hp: rec.activeEncounter ? rec.activeEncounter.playerHp : null,
      p_player_max_hp: rec.activeEncounter ? rec.activeEncounter.playerMaxHp : null,
      p_total_enemies_defeated: rec.totalEnemiesDefeated,
      p_dungeon_level: rec.dungeonLevel,
    });
  };

  /**
   * Authoritatively resolves player's Strength, daily completions, and restores persisted
   * dungeon floor/loadout/encounter state from Supabase when available.
   */
  const resolveAuthoritativePlayerAccess = async (params: {
    req: Request;
    userId: string;
    targetLevel: number;
    timezone: string;
    rec: PlayerDungeonRecord;
  }): Promise<{
    playerStrength: number;
    dailyCompletionsToday: number;
    dailyDateKey: string;
  }> => {
    const todayKey = getDateKeyInTimezone(new Date(), params.timezone);
    let serverStrength = Math.floor(params.rec.totalWins / 2);

    if (deps?.getVerifiedStrength) {
      try {
        const computed = await deps.getVerifiedStrength(params.userId);
        if (Number.isFinite(computed) && computed >= 0) {
          serverStrength = Math.max(serverStrength, Math.round(computed));
        }
      } catch {
        // retain baseline
      }
    }

    let dailyCount =
      params.rec.dailyCompletionsDate === todayKey ? params.rec.dailyCompletionsCount : 0;

    const ctx = getSupabaseRpcContext(params.req);
    if (ctx) {
      const fullState = await callDungeonSupabaseRpc(ctx, 'rpc_get_dungeon_state', {
        p_timezone: params.timezone || 'UTC',
      });
      if (fullState && fullState.success === true) {
        if (typeof fullState.playerStrength === 'number') {
          serverStrength = Math.max(0, Math.round(fullState.playerStrength));
        }
        if (typeof fullState.dailyCompletionsToday === 'number') {
          dailyCount = Math.max(dailyCount, Math.round(fullState.dailyCompletionsToday));
          params.rec.dailyCompletionsDate = todayKey;
          params.rec.dailyCompletionsCount = dailyCount;
        }
        if (typeof fullState.highestClearedLevel === 'number') {
          params.rec.highestClearedLevel = Math.max(
            params.rec.highestClearedLevel,
            Math.min(100, Math.max(0, Math.round(fullState.highestClearedLevel)))
          );
        }
        if (typeof fullState.dungeonLevel === 'number') {
          params.rec.dungeonLevel = Math.max(
            params.rec.dungeonLevel,
            Math.min(100, Math.max(1, Math.round(fullState.dungeonLevel)))
          );
        }
        if (typeof fullState.totalWins === 'number') {
          params.rec.totalWins = Math.max(params.rec.totalWins, Math.max(0, Math.round(fullState.totalWins)));
        }
        if (typeof fullState.totalEnemiesDefeated === 'number') {
          params.rec.totalEnemiesDefeated = Math.max(
            params.rec.totalEnemiesDefeated,
            Math.max(0, Math.round(fullState.totalEnemiesDefeated))
          );
        }
        if (typeof fullState.totalBossesDefeated === 'number') {
          params.rec.totalBossesDefeated = Math.max(
            params.rec.totalBossesDefeated,
            Math.max(0, Math.round(fullState.totalBossesDefeated))
          );
        }
        if (
          typeof fullState.difficultyTier === 'string' &&
          !params.rec.activeEncounter
        ) {
          params.rec.difficultyTier = normalizeDungeonDifficulty(fullState.difficultyTier);
        }
        if (
          typeof fullState.equippedWeaponId === 'string' &&
          isWeaponUnlockedForProgress(fullState.equippedWeaponId, params.rec.highestClearedLevel) &&
          params.rec.equippedWeaponId === SHADOW_WEAPONS[0].id
        ) {
          params.rec.equippedWeaponId = fullState.equippedWeaponId;
        }
        if (
          typeof fullState.equippedArmorId === 'string' &&
          isArmorUnlockedForProgress(fullState.equippedArmorId, params.rec.highestClearedLevel) &&
          params.rec.equippedArmorId === SHADOW_ARMORS[0].id
        ) {
          params.rec.equippedArmorId = fullState.equippedArmorId;
        }
        if (Array.isArray(fullState.claimedEncounterIds)) {
          const merged = new Set([
            ...params.rec.claimedEncounterIds,
            ...fullState.claimedEncounterIds.map(String),
          ]);
          params.rec.claimedEncounterIds = Array.from(merged).slice(-50);
        }
        if (
          !params.rec.activeEncounter &&
          fullState.activeEncounter &&
          typeof fullState.activeEncounter === 'object' &&
          Array.isArray(fullState.activeEncounter.rooms)
        ) {
          params.rec.activeEncounter = fullState.activeEncounter as DungeonEncounterState;
        }
      } else {
        const rpcData = await callDungeonSupabaseRpc(ctx, 'rpc_check_dungeon_access', {
          p_target_level: params.targetLevel,
          p_timezone: params.timezone || 'UTC',
        });
        if (rpcData && typeof rpcData.playerStrength === 'number') {
          serverStrength = Math.max(0, Math.round(rpcData.playerStrength));
        }
        if (rpcData && typeof rpcData.dailyCompletionsToday === 'number') {
          dailyCount = Math.max(dailyCount, Math.round(rpcData.dailyCompletionsToday));
          params.rec.dailyCompletionsDate = todayKey;
          params.rec.dailyCompletionsCount = dailyCount;
        }
      }
    }

    return {
      playerStrength: serverStrength,
      dailyCompletionsToday: dailyCount,
      dailyDateKey: todayKey,
    };
  };

  const buildPublicState = (
    rec: PlayerDungeonRecord,
    accessInfo?: {
      playerStrength: number;
      dailyCompletionsToday: number;
      dailyDateKey: string;
    }
  ) => {
    const clampedLevel = Math.max(1, Math.min(100, rec.dungeonLevel || 1));
    const difficultyTier = normalizeDungeonDifficulty(
      rec.activeEncounter?.difficultyTier || rec.difficultyTier
    );
    const spec = getBossSpecForDungeonLevel(clampedLevel, difficultyTier);
    const unlockedWeaponIds = SHADOW_WEAPONS.filter(w =>
      isWeaponUnlockedForProgress(w.id, rec.highestClearedLevel)
    ).map(w => w.id);
    const unlockedArmorIds = SHADOW_ARMORS.filter(a =>
      isArmorUnlockedForProgress(a.id, rec.highestClearedLevel)
    ).map(a => a.id);

    const dailyCompletionsToday = accessInfo
      ? accessInfo.dailyCompletionsToday
      : rec.dailyCompletionsCount;
    const dailyRemaining = Math.max(0, MAX_DAILY_DUNGEON_COMPLETIONS - dailyCompletionsToday);

    return {
      dungeonLevel: clampedLevel,
      highestClearedLevel: Math.min(100, rec.highestClearedLevel),
      maxSelectableLevel: Math.min(100, rec.highestClearedLevel + 1),
      totalWins: rec.totalWins,
      totalEnemiesDefeated: rec.totalEnemiesDefeated,
      totalBossesDefeated: rec.totalBossesDefeated,
      dailyCompletionsToday,
      dailyCompletionLimit: MAX_DAILY_DUNGEON_COMPLETIONS,
      dailyRemaining,
      dailyDateKey: accessInfo?.dailyDateKey || rec.dailyCompletionsDate,
      playerStrength: accessInfo?.playerStrength ?? 0,
      requiredStrength: spec.requiredStrength,
      difficultyTier,
      equippedWeaponId: rec.equippedWeaponId,
      equippedArmorId: rec.equippedArmorId,
      unlockedWeaponIds,
      unlockedArmorIds,
      bossSpec: {
        level: spec.level,
        tierNumber: spec.tierNumber,
        levelInTier: spec.levelInTier,
        tierStart: spec.tierStart,
        tierEnd: spec.tierEnd,
        tierRangeLabel: spec.tierRangeLabel,
        levelsRemainingInTier: spec.levelsRemainingInTier,
        bossId: spec.template.bossId,
        bossName: spec.template.bossName,
        bossTitle: spec.template.bossTitle,
        realmName: spec.template.realmName,
        artworkKey: spec.template.artworkKey,
        difficulty: spec.template.difficulty,
        difficultyTier: spec.difficultyTier,
        difficultyLabel: spec.difficultyLabel,
        rewardMult: spec.rewardMult,
        element: spec.template.element,
        bossMaxHp: spec.bossMaxHp,
        bossAtk: spec.bossAtk,
        bossDef: spec.bossDef,
        requiredStrength: spec.requiredStrength,
        signatureName: spec.template.signatureName,
        lore: spec.template.lore,
        rewardXp: spec.rewardXp,
        rewardGold: spec.rewardGold,
      },
      bossTiers: getBossTierSummaries(),
      activeEncounter: rec.activeEncounter,
    };
  };

  const registerRoutes = (app: Express) => {
    app.get('/api/dungeons/state', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const timezone =
        typeof req.query.timezone === 'string' && req.query.timezone.trim()
          ? req.query.timezone.trim()
          : 'UTC';
      const todayKey = getDateKeyInTimezone(new Date(), timezone);

      const payload = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!, todayKey);
        const accessInfo = await resolveAuthoritativePlayerAccess({
          req,
          userId: auth.userId!,
          targetLevel: rec.dungeonLevel,
          timezone,
          rec,
        });
        writeLedger(ledger);
        return buildPublicState(rec, accessInfo);
      });

      res.json({ success: true, ...payload });
    });

    app.post('/api/dungeons/equip', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const reqWeaponId = typeof body.weaponId === 'string' ? body.weaponId.trim() : null;
      const reqArmorId = typeof body.armorId === 'string' ? body.armorId.trim() : null;
      const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : 'UTC';
      const todayKey = getDateKeyInTimezone(new Date(), timezone);

      const result = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!, todayKey);

        if (reqWeaponId) {
          const valid = SHADOW_WEAPONS.some(w => w.id === reqWeaponId);
          if (!valid) {
            return { status: 400, payload: { success: false, error: 'Unknown shadow weapon.' } };
          }
          if (!isWeaponUnlockedForProgress(reqWeaponId, rec.highestClearedLevel)) {
            const w = getShadowWeaponById(reqWeaponId);
            return {
              status: 403,
              payload: { success: false, error: `Locked: ${w.unlockRequirementText}` },
            };
          }
          rec.equippedWeaponId = reqWeaponId;
        }

        if (reqArmorId) {
          const valid = SHADOW_ARMORS.some(a => a.id === reqArmorId);
          if (!valid) {
            return { status: 400, payload: { success: false, error: 'Unknown shadow armor.' } };
          }
          if (!isArmorUnlockedForProgress(reqArmorId, rec.highestClearedLevel)) {
            const a = getShadowArmorById(reqArmorId);
            return {
              status: 403,
              payload: { success: false, error: `Locked: ${a.unlockRequirementText}` },
            };
          }
          rec.equippedArmorId = reqArmorId;
        }

        rec.updatedAt = new Date().toISOString();
        const accessInfo = await resolveAuthoritativePlayerAccess({
          req,
          userId: auth.userId!,
          targetLevel: rec.dungeonLevel,
          timezone,
          rec,
        });
        writeLedger(ledger);
        await persistDungeonRecordToSupabase(req, rec, false);
        return { status: 200, payload: { success: true, ...buildPublicState(rec, accessInfo) } };
      });

      res.status(result.status).json(result.payload);
    });

    app.post('/api/dungeons/start', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const requestedLevel = Number(body.targetLevel);
      const requestedDifficulty = body.difficulty;
      const timezone = typeof body.timezone === 'string' && body.timezone.trim() ? body.timezone.trim() : 'UTC';
      const todayKey = getDateKeyInTimezone(new Date(), timezone);
      const playerPowerStats =
        body.playerStats && typeof body.playerStats === 'object' ? body.playerStats : {};
      const playerHeroLevel = Math.max(
        1,
        Math.min(200, Math.round(Number(playerPowerStats.level || 1)))
      );
      const resAttr = Math.max(5, Math.min(250, Math.round(Number(playerPowerStats.resilience || 10))));
      const vitAttr = Math.max(5, Math.min(250, Math.round(Number(playerPowerStats.vitality || 10))));

      const result = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!, todayKey);
        const difficultyTier = normalizeDungeonDifficulty(requestedDifficulty ?? rec.difficultyTier);
        const maxUnlocked = Math.min(100, rec.highestClearedLevel + 1);
        const targetLevel =
          Number.isFinite(requestedLevel) && requestedLevel >= 1
            ? Math.min(100, Math.floor(requestedLevel))
            : Math.min(100, rec.dungeonLevel);

        if (targetLevel > maxUnlocked) {
          return {
            status: 403,
            payload: {
              success: false,
              error: `Floor ${targetLevel} is locked. Defeat Floor ${maxUnlocked} first.`,
            },
          };
        }

        const accessInfo = await resolveAuthoritativePlayerAccess({
          req,
          userId: auth.userId!,
          targetLevel,
          timezone,
          rec,
        });

        // 1. Server-side daily completion limit enforcement (Max 2 completed dungeon levels per day)
        if (accessInfo.dailyCompletionsToday >= MAX_DAILY_DUNGEON_COMPLETIONS) {
          return {
            status: 429,
            payload: {
              success: false,
              dailyLimitReached: true,
              error: `Daily dungeon limit reached (${accessInfo.dailyCompletionsToday}/${MAX_DAILY_DUNGEON_COMPLETIONS} completed today). Rest and train until tomorrow!`,
              ...buildPublicState(rec, accessInfo),
            },
          };
        }

        // 2. Server-side progressive Strength requirement enforcement
        const requiredStrength = getRequiredStrengthForFloor(targetLevel);
        if (accessInfo.playerStrength < requiredStrength) {
          return {
            status: 403,
            payload: {
              ...buildPublicState(rec, accessInfo),
              success: false,
              strengthLocked: true,
              requiredStrength,
              playerStrength: accessInfo.playerStrength,
              error: `Insufficient Strength for Floor ${targetLevel}. Requires ${requiredStrength} STR (Your verified Strength: ${accessInfo.playerStrength} STR). Complete Aither Vision workouts to increase Strength!`,
            },
          };
        }

        rec.dungeonLevel = targetLevel;
        rec.difficultyTier = difficultyTier;
        const spec = getBossSpecForDungeonLevel(targetLevel, difficultyTier);
        const encounterId = `enc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const rooms = generateRoomsForDungeonFloor(encounterId, targetLevel, difficultyTier);

        const armor = getShadowArmorById(rec.equippedArmorId);
        const effectiveHeroLv = Math.min(25, playerHeroLevel) + Math.max(0, playerHeroLevel - 25) * 0.35;
        const playerMaxHp = Math.round(
          (185 + effectiveHeroLv * 7.5 + resAttr * 1.7 + vitAttr * 1.5 + targetLevel * 7) *
            (1 + armor.defenseBonusPct * 0.004)
        );

        rec.activeEncounter = {
          encounterId,
          level: targetLevel,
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
          playerHp: playerMaxHp,
          playerMaxHp,
          playerStamina: 100,
          equippedWeaponId: rec.equippedWeaponId,
          equippedArmorId: rec.equippedArmorId,
          rooms,
          currentRoomIndex: 0,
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
        rec.updatedAt = new Date().toISOString();
        writeLedger(ledger);
        await persistDungeonRecordToSupabase(req, rec, false);
        return {
          status: 200,
          payload: { success: true, ...buildPublicState(rec, accessInfo) },
        };
      });

      res.status(result.status).json(result.payload);
    });

    // Mid-encounter checkpointing so boss damage & player HP persist cleanly across page refreshes
    app.post('/api/dungeons/progress', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const encounterId = String(body.encounterId || '').trim();
      const timezone = typeof body.timezone === 'string' && body.timezone.trim() ? body.timezone.trim() : 'UTC';
      const todayKey = getDateKeyInTimezone(new Date(), timezone);
      const nextBossHp = Number(body.bossHp);
      const nextPlayerHp = Number(body.playerHp);

      if (!encounterId) {
        res.status(400).json({ success: false, error: 'Missing encounterId.' });
        return;
      }

      const result = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!, todayKey);
        const enc = rec.activeEncounter;
        if (!enc || enc.encounterId !== encounterId || enc.status !== 'active') {
          return { status: 404, payload: { success: false, error: 'Active encounter not found.' } };
        }

        // Boss HP can only decrease monotonically while fighting in Room 3 (never inflate bossMaxHp)
        if (enc.currentRoomIndex === 2 && Number.isFinite(nextBossHp) && nextBossHp > 0) {
          enc.bossHp = Math.min(enc.bossHp, Math.min(enc.bossMaxHp, nextBossHp));
        }
        if (Number.isFinite(nextPlayerHp) && nextPlayerHp >= 1) {
          enc.playerHp = Math.min(enc.playerMaxHp, Math.max(1, Math.round(nextPlayerHp)));
        }
        rec.updatedAt = new Date().toISOString();
        writeLedger(ledger);
        await persistDungeonRecordToSupabase(req, rec, false);
        return { status: 200, payload: { success: true, bossHp: enc.bossHp, playerHp: enc.playerHp } };
      });

      res.status(result.status).json(result.payload);
    });

    app.post('/api/dungeons/room-clear', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const encounterId = String(body.encounterId || '').trim();
      const roomIndex = Number(body.roomIndex);
      const defeatedEnemyIds = Array.isArray(body.defeatedEnemyIds)
        ? body.defeatedEnemyIds.map((x: unknown) => String(x || '').trim())
        : [];
      const remainingHp = Number(body.remainingHp);
      const damageDealt = Number(body.damageDealt || 0);
      const timezone = typeof body.timezone === 'string' && body.timezone.trim() ? body.timezone.trim() : 'UTC';
      const todayKey = getDateKeyInTimezone(new Date(), timezone);

      if (!encounterId || !Number.isInteger(roomIndex)) {
        res.status(400).json({ success: false, error: 'Missing encounterId or roomIndex.' });
        return;
      }

      const outcome = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!, todayKey);
        const enc = rec.activeEncounter;

        if (!enc || enc.encounterId !== encounterId) {
          return {
            status: 404,
            payload: { success: false, error: 'Active dungeon encounter not found.' },
          };
        }
        if (enc.status !== 'active') {
          return {
            status: 409,
            payload: { success: false, error: 'Encounter already concluded.' },
          };
        }
        if (roomIndex !== enc.currentRoomIndex) {
          return {
            status: 400,
            payload: {
              success: false,
              error: `Room sequence mismatch (expected room ${enc.currentRoomIndex + 1}).`,
            },
          };
        }
        const room = enc.rooms[roomIndex];
        if (!room) {
          return { status: 400, payload: { success: false, error: 'Invalid room index.' } };
        }

        // Anti-exploit minimum combat duration guard
        const elapsedMs = Date.now() - (enc.roomStartedAt || 0);
        if (elapsedMs < MIN_ROOM_CLEAR_DURATION_MS) {
          return {
            status: 400,
            payload: {
              success: false,
              error: 'Room combat completed too rapidly to verify.',
            },
          };
        }

        // Verify all room enemy IDs are accounted for
        const expectedIds = room.enemies.map(e => e.id);
        const providedSet = new Set(defeatedEnemyIds);
        const allEnemiesDefeated = expectedIds.every(id => providedSet.has(id));
        if (!allEnemiesDefeated) {
          return {
            status: 400,
            payload: {
              success: false,
              error: 'Cannot advance room while shadow enemies remain standing.',
            },
          };
        }

        // Verify damage plausibility (respecting persisted boss damage from prior session checkpoints)
        const minExpectedDamage = room.enemies.reduce((s, e) => {
          if (e.isBoss && enc.bossHp > 0 && enc.bossHp < e.maxHp) {
            return s + enc.bossHp;
          }
          return s + e.maxHp;
        }, 0);
        if (!Number.isFinite(damageDealt) || damageDealt < minExpectedDamage * 0.85) {
          return {
            status: 400,
            payload: {
              success: false,
              error: 'Combat damage log inconsistent with defeated enemies.',
            },
          };
        }
        if (!Number.isFinite(remainingHp) || remainingHp <= 0) {
          return {
            status: 400,
            payload: { success: false, error: 'Cannot clear room with 0 HP.' },
          };
        }

        room.cleared = true;
        if (!enc.clearedRoomIndices.includes(roomIndex)) {
          enc.clearedRoomIndices.push(roomIndex);
        }
        rec.totalEnemiesDefeated += room.enemies.length;

        const encDiffCfg = getDungeonDifficultyConfig(enc.difficultyTier);
        const isFinalRoom = roomIndex >= enc.rooms.length - 1;
        if (!isFinalRoom) {
          const healedHp = Math.min(
            enc.playerMaxHp,
            Math.max(
              1,
              Math.round(remainingHp + enc.playerMaxHp * encDiffCfg.playerHealBetweenRoomsPct)
            )
          );
          enc.playerHp = healedHp;
          enc.playerStamina = 100;
          enc.currentRoomIndex = roomIndex + 1;
          enc.roomStartedAt = Date.now();
          rec.updatedAt = new Date().toISOString();
          const accessInfo = await resolveAuthoritativePlayerAccess({
            req,
            userId: auth.userId!,
            targetLevel: enc.level,
            timezone,
            rec,
          });
          writeLedger(ledger);
          await persistDungeonRecordToSupabase(req, rec, false);

          return {
            status: 200,
            payload: {
              success: true,
              encounterCompleted: false,
              roomIndex,
              nextRoomIndex: enc.currentRoomIndex,
              ...buildPublicState(rec, accessInfo),
            },
          };
        }

        // Final Boss Room cleared — Prevent duplicate reward claims
        if (rec.claimedEncounterIds.includes(enc.encounterId)) {
          return {
            status: 409,
            payload: { success: false, error: 'Encounter rewards already claimed.' },
          };
        }

        const accessInfo = await resolveAuthoritativePlayerAccess({
          req,
          userId: auth.userId!,
          targetLevel: enc.level,
          timezone,
          rec,
        });

        // Server-side daily cap check (Max 2 completed dungeon levels per day)
        if (accessInfo.dailyCompletionsToday >= MAX_DAILY_DUNGEON_COMPLETIONS) {
          return {
            status: 429,
            payload: {
              success: false,
              dailyLimitReached: true,
              error: `Daily dungeon limit reached (${accessInfo.dailyCompletionsToday}/${MAX_DAILY_DUNGEON_COMPLETIONS} completed today). No additional dungeon completions allowed today.`,
            },
          };
        }

        // Server-side Strength gate check on completion as well
        const requiredStrength = getRequiredStrengthForFloor(enc.level);
        if (accessInfo.playerStrength < requiredStrength) {
          return {
            status: 403,
            payload: {
              success: false,
              strengthLocked: true,
              error: `Strength requirement (${requiredStrength} STR) not met for Floor ${enc.level}.`,
            },
          };
        }

        const prevHighest = rec.highestClearedLevel;
        const firstTimeLevelClear = enc.level > prevHighest;
        if (firstTimeLevelClear) {
          rec.highestClearedLevel = Math.min(100, enc.level);
        }
        rec.totalWins += 1;
        rec.totalBossesDefeated += 1;
        rec.dailyCompletionsDate = todayKey;
        rec.dailyCompletionsCount = accessInfo.dailyCompletionsToday + 1;
        rec.dungeonLevel = Math.min(100, Math.max(rec.dungeonLevel, enc.level + 1));
        rec.claimedEncounterIds.push(enc.encounterId);
        if (rec.claimedEncounterIds.length > 50) {
          rec.claimedEncounterIds = rec.claimedEncounterIds.slice(-50);
        }

        enc.status = 'victory';
        enc.bossHp = 0;
        enc.playerHp = Math.min(enc.playerMaxHp, Math.max(1, Math.round(remainingHp)));

        const spec = getBossSpecForDungeonLevel(enc.level, enc.difficultyTier);
        const newlyUnlockedWeaponIds = SHADOW_WEAPONS.filter(
          w =>
            isWeaponUnlockedForProgress(w.id, rec.highestClearedLevel) &&
            !isWeaponUnlockedForProgress(w.id, prevHighest)
        ).map(w => w.id);
        const newlyUnlockedArmorIds = SHADOW_ARMORS.filter(
          a =>
            isArmorUnlockedForProgress(a.id, rec.highestClearedLevel) &&
            !isArmorUnlockedForProgress(a.id, prevHighest)
        ).map(a => a.id);

        if (deps?.creditGold) {
          await deps.creditGold(
            auth.userId!,
            spec.rewardGold,
            `Dungeon Lv.${enc.level} Victory: ${enc.bossName}`,
            `dungeon_win:${auth.userId}:${enc.encounterId}`
          );
        }

        rec.updatedAt = new Date().toISOString();
        writeLedger(ledger);

        return {
          status: 200,
          payload: {
            success: true,
            encounterCompleted: true,
            roomIndex,
            rewards: {
              xp: spec.rewardXp,
              gold: spec.rewardGold,
              firstTimeLevelClear,
              newlyUnlockedWeaponIds,
              newlyUnlockedArmorIds,
            },
            ...buildPublicState(rec, {
              ...accessInfo,
              dailyCompletionsToday: rec.dailyCompletionsCount,
            }),
          },
        };
      });

      res.status(outcome.status).json(outcome.payload);
    });

    app.post('/api/dungeons/fail', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const encounterId = String(body.encounterId || '').trim();
      const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : 'UTC';
      const todayKey = getDateKeyInTimezone(new Date(), timezone);

      const payload = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!, todayKey);
        if (rec.activeEncounter && (!encounterId || rec.activeEncounter.encounterId === encounterId)) {
          rec.activeEncounter.status = 'defeat';
          rec.activeEncounter.playerHp = 0;
          rec.updatedAt = new Date().toISOString();
          writeLedger(ledger);
          await persistDungeonRecordToSupabase(req, rec, false);
        }
        const accessInfo = await resolveAuthoritativePlayerAccess({
          req,
          userId: auth.userId!,
          targetLevel: rec.dungeonLevel,
          timezone,
          rec,
        });
        return buildPublicState(rec, accessInfo);
      });

      res.json({ success: true, ...payload });
    });

    app.post('/api/dungeons/reset', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : 'UTC';
      const todayKey = getDateKeyInTimezone(new Date(), timezone);

      const payload = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!, todayKey);
        rec.activeEncounter = null;
        rec.updatedAt = new Date().toISOString();
        const accessInfo = await resolveAuthoritativePlayerAccess({
          req,
          userId: auth.userId!,
          targetLevel: rec.dungeonLevel,
          timezone,
          rec,
        });
        writeLedger(ledger);
        await persistDungeonRecordToSupabase(req, rec, true);
        return buildPublicState(rec, accessInfo);
      });

      res.json({ success: true, ...payload });
    });

    // Legacy compatibility stub (keeps old route path non-crashing if probed)
    app.post('/api/dungeons/turn', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const rawAction = String(req.body?.action || '').trim() as DungeonCombatAction;
      res.status(410).json({
        success: false,
        error: `Turn action "${rawAction || 'unknown'}" replaced by real-time 2D Shadow Combat.`,
      });
    });
  };

  return { registerRoutes };
}
