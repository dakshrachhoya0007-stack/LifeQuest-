import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import { resolveUnifiedCombatTurn } from '../src/utils/combatEngine.ts';

export type DungeonCombatAction = 'punch' | 'leg_attack' | 'defence_step_back';

export interface DungeonBossTierTemplate {
  tierIndex: number; // 0 = Lv 1-10, 1 = Lv 11-20, etc.
  bossId: string;
  bossName: string;
  bossTitle: string;
  realmName: string;
  artworkKey: 'void_stalker' | 'mountain_titan' | 'abyssal_hydra' | 'dune_sovereign' | 'void_sovereign';
  difficulty: 'Novice' | 'Challenging' | 'Heroic' | 'Nightmare' | 'Mythic';
  element: 'Shadow' | 'Earth' | 'Water' | 'Sand' | 'Void';
  baseHp: number;
  hpPerLevel: number;
  baseAtk: number;
  atkPerLevel: number;
  baseDef: number;
  defPerLevel: number;
  signatureName: string;
  signatureTelegraph: string;
  lore: string;
}

export const DUNGEON_BOSS_TIERS: DungeonBossTierTemplate[] = [
  {
    tierIndex: 0,
    bossId: 'dungeon-boss-1',
    bossName: 'Void Beast Mal’Drak',
    bossTitle: 'Scourge of the Ancient Roots',
    realmName: 'Forest of Discipline',
    artworkKey: 'void_stalker',
    difficulty: 'Novice',
    element: 'Shadow',
    baseHp: 260,
    hpPerLevel: 42,
    baseAtk: 18,
    atkPerLevel: 3,
    baseDef: 5,
    defPerLevel: 1,
    signatureName: 'Shadow Web Pounce',
    signatureTelegraph: 'Mal’Drak crouches low, coiling venomous shadow threads — brace or step back!',
    lore: 'Rules Dungeon Levels 1–10. Born from neglected intentions beneath the Elder Grove.',
  },
  {
    tierIndex: 1,
    bossId: 'dungeon-boss-2',
    bossName: 'Titan Ignar-Golgoth',
    bossTitle: 'Colossus of the Shattered Crag',
    realmName: 'Mountain of Strength',
    artworkKey: 'mountain_titan',
    difficulty: 'Challenging',
    element: 'Earth',
    baseHp: 740,
    hpPerLevel: 68,
    baseAtk: 42,
    atkPerLevel: 4,
    baseDef: 14,
    defPerLevel: 2,
    signatureName: 'Earthshatter Slam',
    signatureTelegraph: 'Ignar hoists both molten basalt fists overhead — step back before impact!',
    lore: 'Rules Dungeon Levels 11–20. An obsidian sentinel forged inside magma vents.',
  },
  {
    tierIndex: 2,
    bossId: 'dungeon-boss-3',
    bossName: 'Abyssal Hydra Thalassos',
    bossTitle: 'Blight of the Crystal Tide',
    realmName: 'Ocean of Balance',
    artworkKey: 'abyssal_hydra',
    difficulty: 'Heroic',
    element: 'Water',
    baseHp: 1480,
    hpPerLevel: 92,
    baseAtk: 68,
    atkPerLevel: 5,
    baseDef: 24,
    defPerLevel: 2,
    signatureName: 'Tsunami Triple Snap',
    signatureTelegraph: 'All three serpent heads hiss as tidal whirlpools spin — guard or step back!',
    lore: 'Rules Dungeon Levels 21–30. Guards the Sunken Sanctum with relentless surges.',
  },
  {
    tierIndex: 3,
    bossId: 'dungeon-boss-4',
    bossName: 'Dune Sovereign Skar’Koth',
    bossTitle: 'Lord of Shifting Sands',
    realmName: 'Desert of Resilience',
    artworkKey: 'dune_sovereign',
    difficulty: 'Nightmare',
    element: 'Sand',
    baseHp: 2450,
    hpPerLevel: 120,
    baseAtk: 96,
    atkPerLevel: 6,
    baseDef: 36,
    defPerLevel: 3,
    signatureName: 'Sandstorm Ambush',
    signatureTelegraph: 'Skar’Koth dives beneath the dunes as tremors shake the floor — step back!',
    lore: 'Rules Dungeon Levels 31–40. An armored desert leviathan testing pure grit.',
  },
  {
    tierIndex: 4,
    bossId: 'dungeon-boss-5',
    bossName: 'Void Sovereign Malakor',
    bossTitle: 'Heart of the Eclipse Rift',
    realmName: 'Citadel of Champions',
    artworkKey: 'void_sovereign',
    difficulty: 'Mythic',
    element: 'Void',
    baseHp: 3750,
    hpPerLevel: 155,
    baseAtk: 128,
    atkPerLevel: 8,
    baseDef: 48,
    defPerLevel: 3,
    signatureName: 'Eclipse Nova Cataclysm',
    signatureTelegraph: 'A dark cosmic singularity gathers above Malakor — defend & step back!',
    lore: 'Rules Dungeon Levels 41–50. Supreme warden of the mid-citadel rift.',
  },
  {
    tierIndex: 5,
    bossId: 'dungeon-boss-6',
    bossName: 'Umbral Stalker Nyx’Vael',
    bossTitle: 'Blade of the Endless Dusk',
    realmName: 'Obsidian Canopy',
    artworkKey: 'void_stalker',
    difficulty: 'Mythic',
    element: 'Shadow',
    baseHp: 5400,
    hpPerLevel: 190,
    baseAtk: 175,
    atkPerLevel: 10,
    baseDef: 64,
    defPerLevel: 4,
    signatureName: 'Phantom Lunge Flurry',
    signatureTelegraph: 'Nyx’Vael vanishes into twilight mist — prepare to guard & step back!',
    lore: 'Rules Dungeon Levels 51–60. A shadow duelist who punishes reckless swings.',
  },
  {
    tierIndex: 6,
    bossId: 'dungeon-boss-7',
    bossName: 'Magma Warden Vaelgor',
    bossTitle: 'Anvil of the Deep Core',
    realmName: 'Caldera of Iron',
    artworkKey: 'mountain_titan',
    difficulty: 'Mythic',
    element: 'Earth',
    baseHp: 7450,
    hpPerLevel: 230,
    baseAtk: 225,
    atkPerLevel: 12,
    baseDef: 82,
    defPerLevel: 4,
    signatureName: 'Volcanic Meteor Crush',
    signatureTelegraph: 'Molten runes erupt across Vaelgor’s gauntlets — evade or brace!',
    lore: 'Rules Dungeon Levels 61–70. Forged in the tectonic crucible beneath Aetheria.',
  },
  {
    tierIndex: 7,
    bossId: 'dungeon-boss-8',
    bossName: 'Maelstrom Leviathan Koryx',
    bossTitle: 'Tempest of the Trench',
    realmName: 'Abyssal Trench',
    artworkKey: 'abyssal_hydra',
    difficulty: 'Mythic',
    element: 'Water',
    baseHp: 9900,
    hpPerLevel: 275,
    baseAtk: 280,
    atkPerLevel: 14,
    baseDef: 102,
    defPerLevel: 5,
    signatureName: 'Riptide Vortex Fang',
    signatureTelegraph: 'A crushing whirlpool charges around Koryx — step back cleanly!',
    lore: 'Rules Dungeon Levels 71–80. Unrelenting sea sovereign of the sunken abyss.',
  },
  {
    tierIndex: 8,
    bossId: 'dungeon-boss-9',
    bossName: 'Chrono-Scarab Aethel-Ra',
    bossTitle: 'Keeper of Obsidian Hourglasses',
    realmName: 'Sunken Sun Spire',
    artworkKey: 'dune_sovereign',
    difficulty: 'Mythic',
    element: 'Sand',
    baseHp: 12800,
    hpPerLevel: 325,
    baseAtk: 340,
    atkPerLevel: 16,
    baseDef: 124,
    defPerLevel: 5,
    signatureName: 'Sands of Entropy',
    signatureTelegraph: 'Golden temporal shards swirl around Aethel-Ra — guard against the blast!',
    lore: 'Rules Dungeon Levels 81–90. Guards the high spire where discipline meets eternity.',
  },
  {
    tierIndex: 9,
    bossId: 'dungeon-boss-10',
    bossName: 'Astral Overlord Vesperon',
    bossTitle: 'Apex Sovereign of Level 100',
    realmName: 'Throne of the Eclipse Zenith',
    artworkKey: 'void_sovereign',
    difficulty: 'Mythic',
    element: 'Void',
    baseHp: 16200,
    hpPerLevel: 420,
    baseAtk: 410,
    atkPerLevel: 20,
    baseDef: 150,
    defPerLevel: 6,
    signatureName: 'Singularity Judgment',
    signatureTelegraph: 'Vesperon ignites cosmic thunder across the Throne — defend & counter!',
    lore: 'Rules Dungeon Levels 91–100. The ultimate 2D Shadow-Realm Trial.',
  },
];

export interface DungeonEncounterState {
  level: number;
  bossId: string;
  bossName: string;
  bossTitle: string;
  realmName: string;
  artworkKey: DungeonBossTierTemplate['artworkKey'];
  difficulty: string;
  tierNumber: number;
  tierRangeLabel: string;
  bossHp: number;
  bossMaxHp: number;
  bossAtk: number;
  bossDef: number;
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  turnCount: number;
  comboCount: number;
  telegraphActive: boolean;
  telegraphText: string | null;
  phase?: 1 | 2;
  adaptedStrike?: DungeonCombatAction | null;
  bossGuarding?: boolean;
  lastPlayerAction?: DungeonCombatAction | null;
  consecutiveActionCount?: number;
  status: 'active' | 'victory' | 'defeat';
  startedAt: string;
}

interface PlayerDungeonRecord {
  userId: string;
  dungeonLevel: number;
  highestClearedLevel: number;
  totalWins: number;
  activeEncounter: DungeonEncounterState | null;
  updatedAt: string;
}

interface DungeonLedgerFile {
  players: Record<string, PlayerDungeonRecord>;
}

export const getBossSpecForDungeonLevel = (level: number) => {
  const safeLevel = Math.max(1, Math.min(100, Math.floor(level)));
  const rawTierIndex = Math.min(DUNGEON_BOSS_TIERS.length - 1, Math.floor((safeLevel - 1) / 10));
  const template = DUNGEON_BOSS_TIERS[rawTierIndex];
  const levelInTier = ((safeLevel - 1) % 10) + 1;
  const tierStart = rawTierIndex * 10 + 1;
  const tierEnd = tierStart + 9;

  const bossMaxHp = Math.round(template.baseHp + (levelInTier - 1) * template.hpPerLevel);
  const bossAtk = Math.round(template.baseAtk + (levelInTier - 1) * template.atkPerLevel);
  const bossDef = Math.round(template.baseDef + (levelInTier - 1) * template.defPerLevel);
  const rewardXp = Math.round(70 + safeLevel * 18);
  const rewardGold = Math.round(45 + safeLevel * 12);

  return {
    level: safeLevel,
    tierNumber: rawTierIndex + 1,
    levelInTier,
    tierStart,
    tierEnd,
    tierRangeLabel: `Lv.${tierStart}–${tierEnd}`,
    levelsRemainingInTier: 10 - levelInTier,
    template,
    bossMaxHp,
    bossAtk,
    bossDef,
    rewardXp,
    rewardGold,
  };
};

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
    if (existing) return existing;
    const created: PlayerDungeonRecord = {
      userId,
      dungeonLevel: 1,
      highestClearedLevel: 0,
      totalWins: 0,
      activeEncounter: null,
      updatedAt: new Date().toISOString(),
    };
    ledger.players[userId] = created;
    return created;
  };

  const buildPublicState = (rec: PlayerDungeonRecord) => {
    const clampedLevel = Math.max(1, Math.min(100, rec.dungeonLevel || 1));
    const spec = getBossSpecForDungeonLevel(clampedLevel);
    return {
      dungeonLevel: clampedLevel,
      highestClearedLevel: Math.min(100, rec.highestClearedLevel),
      maxSelectableLevel: Math.min(100, rec.highestClearedLevel + 1),
      totalWins: rec.totalWins,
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
      bossTiers: DUNGEON_BOSS_TIERS.map((t, idx) => ({
        tierNumber: idx + 1,
        levelStart: idx * 10 + 1,
        levelEnd: (idx + 1) * 10,
        bossName: t.bossName,
        bossTitle: t.bossTitle,
        realmName: t.realmName,
        artworkKey: t.artworkKey,
        difficulty: t.difficulty,
      })),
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
      const playerPowerStats = body.playerStats && typeof body.playerStats === 'object' ? body.playerStats : {};
      const playerHeroLevel = Math.max(1, Math.min(200, Math.round(Number(playerPowerStats.level || 1))));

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
        const playerMaxHp = 220 + playerHeroLevel * 18 + targetLevel * 8;

        rec.activeEncounter = {
          level: targetLevel,
          bossId: spec.template.bossId,
          bossName: spec.template.bossName,
          bossTitle: spec.template.bossTitle,
          realmName: spec.template.realmName,
          artworkKey: spec.template.artworkKey,
          difficulty: spec.template.difficulty,
          tierNumber: spec.tierNumber,
          tierRangeLabel: spec.tierRangeLabel,
          bossHp: spec.bossMaxHp,
          bossMaxHp: spec.bossMaxHp,
          bossAtk: spec.bossAtk,
          bossDef: spec.bossDef,
          playerHp: playerMaxHp,
          playerMaxHp,
          playerStamina: 100,
          turnCount: 1,
          comboCount: 0,
          telegraphActive: false,
          telegraphText: null,
          phase: 1,
          adaptedStrike: null,
          bossGuarding: false,
          lastPlayerAction: null,
          consecutiveActionCount: 0,
          status: 'active',
          startedAt: new Date().toISOString(),
        };
        rec.updatedAt = new Date().toISOString();
        writeLedger(ledger);
        return buildPublicState(rec);
      });

      res.json({ success: true, ...payload });
    });

    app.post('/api/dungeons/turn', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const rawAction = String(body.action || '').trim() as DungeonCombatAction;
      if (
        rawAction !== 'punch' &&
        rawAction !== 'leg_attack' &&
        rawAction !== 'defence_step_back'
      ) {
        res.status(400).json({
          success: false,
          error: 'Invalid combat action. Allowed actions: punch, leg_attack, defence_step_back.',
        });
        return;
      }

      const playerAttrs = body.attributes && typeof body.attributes === 'object' ? body.attributes : {};
      const strAttr = Math.max(5, Math.min(250, Number(playerAttrs.strength || 10)));
      const agiAttr = Math.max(5, Math.min(250, Number(playerAttrs.agility || 10)));
      const resAttr = Math.max(5, Math.min(250, Number(playerAttrs.resilience || 10)));
      const heroLevel = Math.max(1, Math.min(200, Number(playerAttrs.level || 1)));

      const outcome = await withLock(async () => {
        const ledger = readLedger();
        const rec = ensurePlayerRecord(ledger, auth.userId!);
        if (!rec.activeEncounter || rec.activeEncounter.status !== 'active') {
          return {
            status: 400,
            payload: {
              success: false,
              error: 'No active dungeon encounter. Start the battle first.',
            },
          };
        }

        const enc = rec.activeEncounter;
        const spec = getBossSpecForDungeonLevel(enc.level);

        const turnRes = resolveUnifiedCombatTurn({
          action: rawAction,
          opponentName: enc.bossName,
          tierOrDifficulty: enc.tierNumber || spec.tierNumber,
          combatLevel: enc.level,
          playerHp: enc.playerHp,
          playerMaxHp: enc.playerMaxHp,
          playerStamina: enc.playerStamina,
          opponentHp: enc.bossHp,
          opponentMaxHp: enc.bossMaxHp,
          opponentAtk: enc.bossAtk,
          opponentDef: enc.bossDef,
          turnCount: enc.turnCount,
          comboCount: enc.comboCount,
          telegraphActive: enc.telegraphActive,
          telegraphText: enc.telegraphText,
          signatureTelegraphText: spec.template.signatureTelegraph,
          opponentGuarding: Boolean(enc.bossGuarding),
          phase: enc.phase || 1,
          lastPlayerAction: enc.lastPlayerAction || null,
          consecutiveActionCount: enc.consecutiveActionCount || 0,
          heroLevel,
          strAttr,
          agiAttr,
          resAttr,
          enablePhase2Enrage: enc.level === 100,
          phase2Title: `PHASE 2 ENRAGE! ${enc.bossName} unleashes Singularity Overdrive!`,
        });

        enc.bossHp = turnRes.nextOpponentHp;
        enc.bossAtk = turnRes.nextOpponentAtk;
        enc.playerHp = turnRes.nextPlayerHp;
        enc.playerStamina = turnRes.nextPlayerStamina;
        enc.turnCount = turnRes.nextTurnCount;
        enc.comboCount = turnRes.nextComboCount;
        enc.telegraphActive = turnRes.nextTelegraphActive;
        enc.telegraphText = turnRes.nextTelegraphText;
        enc.bossGuarding = turnRes.nextOpponentGuarding;
        enc.phase = turnRes.nextPhase;
        enc.adaptedStrike = turnRes.adaptedStrike;
        enc.lastPlayerAction = turnRes.nextLastPlayerAction;
        enc.consecutiveActionCount = turnRes.nextConsecutiveActionCount;

        const playerDamage = turnRes.playerDamage;
        const bossDamage = turnRes.opponentDamage;
        const isCrit = turnRes.isCrit;
        const isDefended = turnRes.isDefended;
        const isCountered = turnRes.isCountered;
        const bossDefeated = turnRes.opponentDefeated;
        const playerDefeated = turnRes.playerDefeated;
        let combatLog = turnRes.combatLog;
        let rewards: { xp: number; gold: number; firstTimeLevelClear: boolean } | undefined;

        if (bossDefeated) {
          enc.status = 'victory';
          enc.telegraphActive = false;
          enc.telegraphText = null;
          enc.bossGuarding = false;
          const firstTimeLevelClear = enc.level > rec.highestClearedLevel;
          if (firstTimeLevelClear) {
            rec.highestClearedLevel = Math.min(100, enc.level);
          }
          rec.totalWins += 1;
          rec.dungeonLevel = Math.min(100, Math.max(rec.dungeonLevel, enc.level + 1));

          rewards = {
            xp: spec.rewardXp,
            gold: spec.rewardGold,
            firstTimeLevelClear,
          };

          if (deps?.creditGold) {
            await deps.creditGold(
              auth.userId!,
              spec.rewardGold,
              `Dungeon Lv.${enc.level} Victory: ${enc.bossName}`,
              `dungeon_win:${auth.userId}:${enc.level}:${rec.totalWins}`
            );
          }

          combatLog = `${
            rawAction === 'leg_attack'
              ? 'LEG ATTACK'
              : rawAction === 'defence_step_back'
              ? 'COUNTER'
              : 'PUNCH'
          } felled ${enc.bossName} at Dungeon Level ${enc.level}! Earned +${spec.rewardXp} XP and +${spec.rewardGold} Gold.`;
        } else if (playerDefeated) {
          enc.status = 'defeat';
          enc.bossGuarding = false;
          combatLog = `You fell at Dungeon Level ${enc.level} against ${enc.bossName}. Catch your breath and challenge again!`;
        }

        rec.updatedAt = new Date().toISOString();
        writeLedger(ledger);

        return {
          status: 200,
          payload: {
            success: true,
            actionUsed: rawAction,
            playerDamage,
            bossDamage,
            isCrit,
            isDefended,
            isCountered,
            guardBroken: turnRes.guardBroken,
            bossBlocked: turnRes.opponentBlocked,
            isSpecialAttack: turnRes.isSpecialAttack,
            bossGuardingNext: turnRes.nextOpponentGuarding,
            bossDefeated,
            playerDefeated,
            combatLog,
            rewards,
            ...buildPublicState(rec),
          },
        };
      });

      res.status(outcome.status).json(outcome.payload);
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
  };

  return { registerRoutes };
}
