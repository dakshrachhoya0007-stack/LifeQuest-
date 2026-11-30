import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import type {
  DungeonCombatAction,
  DungeonEncounterState,
  ShadowDungeonEnemySpec,
  ShadowDungeonRoomSpec,
  ShadowEnemyArchetype,
} from '../src/types/game.ts';
import {
  DUNGEON_BOSS_TIERS,
  SHADOW_ARMORS,
  SHADOW_WEAPONS,
  getBossSpecForDungeonLevel,
  getBossTierSummaries,
  getShadowArmorById,
  getShadowWeaponById,
  isArmorUnlockedForProgress,
  isWeaponUnlockedForProgress,
} from '../src/data/shadowDungeonData.ts';

export { DUNGEON_BOSS_TIERS, getBossSpecForDungeonLevel };

interface PlayerDungeonRecord {
  userId: string;
  dungeonLevel: number;
  highestClearedLevel: number;
  totalWins: number;
  totalEnemiesDefeated: number;
  totalBossesDefeated: number;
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

function makeEnemySpec(
  encounterId: string,
  roomIndex: number,
  slotIndex: number,
  archetype: ShadowEnemyArchetype,
  level: number,
  tierNumber: number,
  realmName: string
): ShadowDungeonEnemySpec {
  const levelScale = 1 + (level - 1) * 0.14 + (tierNumber - 1) * 0.25;
  const id = `${encounterId}_r${roomIndex}_e${slotIndex}`;
  switch (archetype) {
    case 'fast_assassin':
      return {
        id,
        name: 'Umbral Assassin',
        title: `Shade Stalker · ${realmName}`,
        archetype,
        maxHp: Math.round(92 * levelScale),
        atk: Math.round(13 * levelScale),
        def: Math.round(4 + level * 0.55),
        speed: 285,
        isBoss: false,
      };
    case 'heavy_brute':
      return {
        id,
        name: 'Obsidian Brute',
        title: `Crag Enforcer · ${realmName}`,
        archetype,
        maxHp: Math.round(185 * levelScale),
        atk: Math.round(20 * levelScale),
        def: Math.round(9 + level * 0.9),
        speed: 145,
        isBoss: false,
      };
    case 'defensive_guardian':
      return {
        id,
        name: 'Bastion Warden',
        title: `Shield Sentinel · ${realmName}`,
        archetype,
        maxHp: Math.round(150 * levelScale),
        atk: Math.round(14 * levelScale),
        def: Math.round(12 + level * 1.05),
        speed: 165,
        isBoss: false,
      };
    case 'ranged_shadow':
      return {
        id,
        name: 'Rift Channeler',
        title: `Void Caster · ${realmName}`,
        archetype,
        maxHp: Math.round(88 * levelScale),
        atk: Math.round(16 * levelScale),
        def: Math.round(4 + level * 0.5),
        speed: 175,
        isBoss: false,
      };
    case 'elite_shadow':
      return {
        id,
        name: 'Eclipse Duelist',
        title: `Sanctum Champion · ${realmName}`,
        archetype,
        maxHp: Math.round(215 * levelScale),
        atk: Math.round(21 * levelScale),
        def: Math.round(10 + level * 0.95),
        speed: 240,
        isBoss: false,
      };
    case 'basic_warrior':
    default:
      return {
        id,
        name: 'Shadow Vanguard',
        title: `Oathbound Husk · ${realmName}`,
        archetype: 'basic_warrior',
        maxHp: Math.round(115 * levelScale),
        atk: Math.round(14 * levelScale),
        def: Math.round(6 + level * 0.65),
        speed: 195,
        isBoss: false,
      };
  }
}

export function generateRoomsForDungeonFloor(
  encounterId: string,
  level: number
): ShadowDungeonRoomSpec[] {
  const spec = getBossSpecForDungeonLevel(level);
  const realm = spec.template.realmName;

  // Room 1: Vanguard Skirmish (2 enemies scaling with floor)
  const room1Enemies: ShadowDungeonEnemySpec[] = [
    makeEnemySpec(encounterId, 0, 0, 'basic_warrior', level, spec.tierNumber, realm),
    makeEnemySpec(
      encounterId,
      0,
      1,
      level >= 4 ? (level % 2 === 0 ? 'fast_assassin' : 'ranged_shadow') : 'basic_warrior',
      level,
      spec.tierNumber,
      realm
    ),
  ];

  // Room 2: Tactical Elite / Wave Chamber (2-3 enemies with Defensive Guardian / Brute / Ranged / Elite)
  const room2Enemies: ShadowDungeonEnemySpec[] = [
    makeEnemySpec(
      encounterId,
      1,
      0,
      level % 3 === 0 ? 'heavy_brute' : 'defensive_guardian',
      level,
      spec.tierNumber,
      realm
    ),
    makeEnemySpec(
      encounterId,
      1,
      1,
      level >= 10 ? 'elite_shadow' : 'fast_assassin',
      level,
      spec.tierNumber,
      realm
    ),
  ];
  if (level >= 6) {
    room2Enemies.push(
      makeEnemySpec(encounterId, 1, 2, 'ranged_shadow', level, spec.tierNumber, realm)
    );
  }

  // Room 3: Boss Sanctum
  const bossEnemy: ShadowDungeonEnemySpec = {
    id: `${encounterId}_r2_boss`,
    name: spec.template.bossName,
    title: spec.template.bossTitle,
    archetype: 'dungeon_boss',
    maxHp: spec.bossMaxHp,
    atk: spec.bossAtk,
    def: spec.bossDef,
    speed: 215 + Math.min(40, spec.tierNumber * 4),
    isBoss: true,
    signatureName: spec.template.signatureName,
    signatureTelegraph: spec.template.signatureTelegraph,
    phase2Threshold: 0.5,
  };

  const bossRoomEnemies: ShadowDungeonEnemySpec[] = [bossEnemy];
  if (level >= 25 && level % 5 === 0) {
    bossRoomEnemies.push(
      makeEnemySpec(encounterId, 2, 1, 'ranged_shadow', Math.max(1, level - 3), spec.tierNumber, realm)
    );
  }

  return [
    {
      roomIndex: 0,
      roomType: 'combat',
      roomName: 'Outer Threshold',
      subtitle: `${realm} · Vanguard Patrol`,
      enemies: room1Enemies,
      cleared: false,
    },
    {
      roomIndex: 1,
      roomType: 'elite',
      roomName: 'Sanctum Gauntlet',
      subtitle: `${realm} · Guarded Ambush`,
      enemies: room2Enemies,
      cleared: false,
    },
    {
      roomIndex: 2,
      roomType: 'boss',
      roomName: 'Throne Chamber',
      subtitle: `${spec.template.bossName} Awaits`,
      enemies: bossRoomEnemies,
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

  const ensurePlayerRecord = (ledger: DungeonLedgerFile, userId: string): PlayerDungeonRecord => {
    const existing = ledger.players[userId];
    if (existing) {
      // Hydrate fields from older ledger entries safely
      if (typeof existing.totalEnemiesDefeated !== 'number') existing.totalEnemiesDefeated = 0;
      if (typeof existing.totalBossesDefeated !== 'number') existing.totalBossesDefeated = existing.totalWins || 0;
      if (!existing.equippedWeaponId || !isWeaponUnlockedForProgress(existing.equippedWeaponId, existing.highestClearedLevel)) {
        existing.equippedWeaponId = SHADOW_WEAPONS[0].id;
      }
      if (!existing.equippedArmorId || !isArmorUnlockedForProgress(existing.equippedArmorId, existing.highestClearedLevel)) {
        existing.equippedArmorId = SHADOW_ARMORS[0].id;
      }
      if (!Array.isArray(existing.claimedEncounterIds)) {
        existing.claimedEncounterIds = [];
      }
      // Clear incompatible legacy turn-only encounters safely
      if (existing.activeEncounter && !Array.isArray((existing.activeEncounter as any).rooms)) {
        existing.activeEncounter = null;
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
      equippedWeaponId: SHADOW_WEAPONS[0].id,
      equippedArmorId: SHADOW_ARMORS[0].id,
      claimedEncounterIds: [],
      activeEncounter: null,
      updatedAt: new Date().toISOString(),
    };
    ledger.players[userId] = created;
    return created;
  };

  const buildPublicState = (rec: PlayerDungeonRecord) => {
    const clampedLevel = Math.max(1, Math.min(100, rec.dungeonLevel || 1));
    const spec = getBossSpecForDungeonLevel(clampedLevel);
    const unlockedWeaponIds = SHADOW_WEAPONS.filter(w =>
      isWeaponUnlockedForProgress(w.id, rec.highestClearedLevel)
    ).map(w => w.id);
    const unlockedArmorIds = SHADOW_ARMORS.filter(a =>
      isArmorUnlockedForProgress(a.id, rec.highestClearedLevel)
    ).map(a => a.id);

    return {
      dungeonLevel: clampedLevel,
      highestClearedLevel: Math.min(100, rec.highestClearedLevel),
      maxSelectableLevel: Math.min(100, rec.highestClearedLevel + 1),
      totalWins: rec.totalWins,
      totalEnemiesDefeated: rec.totalEnemiesDefeated,
      totalBossesDefeated: rec.totalBossesDefeated,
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
        element: spec.template.element,
        bossMaxHp: spec.bossMaxHp,
        bossAtk: spec.bossAtk,
        bossDef: spec.bossDef,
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

      const payload = await withLock(() => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!);
        writeLedger(ledger);
        return buildPublicState(rec);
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

      const result = await withLock(() => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!);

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
        writeLedger(ledger);
        return { status: 200, payload: { success: true, ...buildPublicState(rec) } };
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
      const playerPowerStats =
        body.playerStats && typeof body.playerStats === 'object' ? body.playerStats : {};
      const playerHeroLevel = Math.max(
        1,
        Math.min(200, Math.round(Number(playerPowerStats.level || 1)))
      );
      const resAttr = Math.max(5, Math.min(250, Math.round(Number(playerPowerStats.resilience || 10))));
      const vitAttr = Math.max(5, Math.min(250, Math.round(Number(playerPowerStats.vitality || 10))));

      const payload = await withLock(() => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!);
        const maxUnlocked = Math.min(100, rec.highestClearedLevel + 1);
        const targetLevel =
          Number.isFinite(requestedLevel) && requestedLevel >= 1
            ? Math.min(100, maxUnlocked, Math.floor(requestedLevel))
            : Math.min(100, rec.dungeonLevel);

        rec.dungeonLevel = targetLevel;
        const spec = getBossSpecForDungeonLevel(targetLevel);
        const encounterId = `enc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const rooms = generateRoomsForDungeonFloor(encounterId, targetLevel);

        const armor = getShadowArmorById(rec.equippedArmorId);
        const playerMaxHp = Math.round(
          (230 + playerHeroLevel * 18 + resAttr * 3 + vitAttr * 2 + targetLevel * 10) *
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
        return buildPublicState(rec);
      });

      res.json({ success: true, ...payload });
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

      if (!encounterId || !Number.isInteger(roomIndex)) {
        res.status(400).json({ success: false, error: 'Missing encounterId or roomIndex.' });
        return;
      }

      const outcome = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!);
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

        // Verify damage plausibility & clamp HP
        const minExpectedDamage = room.enemies.reduce((s, e) => s + e.maxHp, 0);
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

        const isFinalRoom = roomIndex >= enc.rooms.length - 1;
        if (!isFinalRoom) {
          // Advance to next room with small Vitality recovery breath
          const healedHp = Math.min(
            enc.playerMaxHp,
            Math.max(1, Math.round(remainingHp + enc.playerMaxHp * 0.16))
          );
          enc.playerHp = healedHp;
          enc.playerStamina = 100;
          enc.currentRoomIndex = roomIndex + 1;
          enc.roomStartedAt = Date.now();
          rec.updatedAt = new Date().toISOString();
          writeLedger(ledger);

          return {
            status: 200,
            payload: {
              success: true,
              encounterCompleted: false,
              roomIndex,
              nextRoomIndex: enc.currentRoomIndex,
              ...buildPublicState(rec),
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

        const prevHighest = rec.highestClearedLevel;
        const firstTimeLevelClear = enc.level > prevHighest;
        if (firstTimeLevelClear) {
          rec.highestClearedLevel = Math.min(100, enc.level);
        }
        rec.totalWins += 1;
        rec.totalBossesDefeated += 1;
        rec.dungeonLevel = Math.min(100, Math.max(rec.dungeonLevel, enc.level + 1));
        rec.claimedEncounterIds.push(enc.encounterId);
        if (rec.claimedEncounterIds.length > 50) {
          rec.claimedEncounterIds = rec.claimedEncounterIds.slice(-50);
        }

        enc.status = 'victory';
        enc.bossHp = 0;
        enc.playerHp = Math.min(enc.playerMaxHp, Math.max(1, Math.round(remainingHp)));

        const spec = getBossSpecForDungeonLevel(enc.level);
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
            ...buildPublicState(rec),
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

      const payload = await withLock(() => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!);
        if (rec.activeEncounter && (!encounterId || rec.activeEncounter.encounterId === encounterId)) {
          rec.activeEncounter.status = 'defeat';
          rec.activeEncounter.playerHp = 0;
          rec.updatedAt = new Date().toISOString();
          writeLedger(ledger);
        }
        return buildPublicState(rec);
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

      const payload = await withLock(() => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!);
        rec.activeEncounter = null;
        rec.updatedAt = new Date().toISOString();
        writeLedger(ledger);
        return buildPublicState(rec);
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
