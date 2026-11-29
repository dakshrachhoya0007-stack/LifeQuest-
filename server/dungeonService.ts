import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';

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

        // Track repeated strike spam & trigger anti-spam adaptation after 3 identical offensive moves
        if (enc.lastPlayerAction === rawAction) {
          enc.consecutiveActionCount = (enc.consecutiveActionCount || 1) + 1;
        } else {
          enc.lastPlayerAction = rawAction;
          enc.consecutiveActionCount = 1;
        }
        const strikeAdapted =
          rawAction !== 'defence_step_back' && (enc.consecutiveActionCount || 0) >= 3;
        enc.adaptedStrike = strikeAdapted ? rawAction : null;
        const adaptMult = strikeAdapted ? 0.65 : 1;

        // Compute bounded player power grounded in RPG attributes & dungeon tier parity
        const basePunchDamage = Math.round(
          26 + heroLevel * 3.5 + strAttr * 1.45 + enc.level * 5.2
        );
        const legAttackCost = 18;
        let playerDamage = 0;
        let bossDamage = 0;
        let isCrit = false;
        let isDefended = false;
        let isCountered = false;
        let actionLabel = '';
        let combatLog = '';

        const critChance = Math.min(0.45, 0.14 + agiAttr * 0.004);
        const rollCrit = Math.random() < critChance;

        if (rawAction === 'punch') {
          actionLabel = 'PUNCH';
          const comboBonus = 1 + Math.min(0.3, enc.comboCount * 0.08);
          const variance = 0.92 + Math.random() * 0.16;
          isCrit = !strikeAdapted && rollCrit;
          const rawDmg = basePunchDamage * comboBonus * variance * (isCrit ? 1.45 : 1) * adaptMult;
          playerDamage = Math.max(10, Math.round(rawDmg - enc.bossDef * 0.35));
          enc.bossHp = Math.max(0, enc.bossHp - playerDamage);
          enc.playerStamina = Math.min(100, enc.playerStamina + 16);
          enc.comboCount = strikeAdapted ? 1 : Math.min(4, enc.comboCount + 1);
        } else if (rawAction === 'leg_attack') {
          actionLabel = 'LEG ATTACK';
          const hasStamina = enc.playerStamina >= legAttackCost;
          if (hasStamina) {
            enc.playerStamina = Math.max(0, enc.playerStamina - legAttackCost);
          }
          const kickMultiplier = hasStamina ? 1.52 : 0.95;
          const legCrit = !strikeAdapted && Math.random() < Math.min(0.55, critChance + 0.12);
          isCrit = legCrit;
          const rawDmg =
            (basePunchDamage + agiAttr * 0.9) *
            kickMultiplier *
            (0.94 + Math.random() * 0.14) *
            (isCrit ? 1.48 : 1) *
            adaptMult;
          playerDamage = Math.max(12, Math.round(rawDmg - enc.bossDef * 0.25));
          enc.bossHp = Math.max(0, enc.bossHp - playerDamage);
          enc.comboCount = strikeAdapted ? 1 : hasStamina ? Math.min(4, enc.comboCount + 1) : 1;
        } else {
          // defence_step_back
          actionLabel = 'DEFENCE / STEP BACK';
          isDefended = true;
          enc.playerStamina = Math.min(100, enc.playerStamina + 24);
          // Stepping back on a telegraphed strike opens a crisp counter-jab
          if (enc.telegraphActive) {
            isCountered = true;
            playerDamage = Math.max(10, Math.round(basePunchDamage * 0.65));
            enc.bossHp = Math.max(0, enc.bossHp - playerDamage);
          }
        }

        // Level 100 Final Boss Phase 2 Enrage at <= 50% HP
        let phase2TriggeredNote = '';
        if (enc.level === 100 && enc.bossHp > 0 && enc.bossHp <= enc.bossMaxHp * 0.5 && (enc.phase || 1) < 2) {
          enc.phase = 2;
          enc.bossAtk = Math.round(enc.bossAtk * 1.2);
          enc.telegraphActive = true;
          enc.telegraphText = `PHASE 2 ENRAGE! ${enc.bossName} unleashes Singularity Overdrive!`;
          phase2TriggeredNote = ` ${enc.bossName} enters PHASE 2 ENRAGE!`;
        }

        const bossDefeated = enc.bossHp <= 0;
        let rewards: { xp: number; gold: number; firstTimeLevelClear: boolean } | undefined;

        if (!bossDefeated) {
          // Boss counter-turn
          const incomingMult = enc.telegraphActive ? 1.65 : 1.0;
          const bossVariance = 0.9 + Math.random() * 0.2;
          const mitigation = Math.min(0.35, resAttr * 0.005);
          const rawIncoming = enc.bossAtk * incomingMult * bossVariance * (1 - mitigation);

          if (rawAction === 'defence_step_back') {
            bossDamage = enc.telegraphActive
              ? Math.max(2, Math.round(rawIncoming * 0.12))
              : Math.max(3, Math.round(rawIncoming * 0.24));
          } else {
            bossDamage = Math.max(6, Math.round(rawIncoming));
          }

          enc.playerHp = Math.max(0, enc.playerHp - bossDamage);

          // Set up next turn telegraph every ~3 turns (preserve Phase 2 immediate telegraph if just triggered)
          const nextTurn = enc.turnCount + 1;
          enc.turnCount = nextTurn;
          if (!phase2TriggeredNote) {
            const willTelegraphNext = nextTurn % 3 === 0;
            enc.telegraphActive = willTelegraphNext;
            enc.telegraphText = willTelegraphNext ? spec.template.signatureTelegraph : null;
          }

          if (rawAction === 'defence_step_back') {
            combatLog = isCountered
              ? `Stepped back & dodged ${enc.bossName}'s heavy attack, countering for ${playerDamage} DMG! Took only ${bossDamage} graze DMG.${phase2TriggeredNote}`
              : `Raised guard & stepped back (+24 Stamina), blocking impact down to ${bossDamage} DMG.${phase2TriggeredNote}`;
          } else {
            const adaptNote = strikeAdapted ? ' [Boss adapted to repeated strike!]' : '';
            combatLog = `${actionLabel} struck ${enc.bossName} for ${playerDamage} DMG${
              isCrit ? ' (CRIT!)' : ''
            }.${adaptNote} Boss countered for ${bossDamage} DMG.${phase2TriggeredNote}`;
          }
        } else {
          enc.status = 'victory';
          enc.telegraphActive = false;
          enc.telegraphText = null;
          const firstTimeLevelClear = enc.level > rec.highestClearedLevel;
          if (firstTimeLevelClear) {
            rec.highestClearedLevel = Math.min(100, enc.level);
          }
          rec.totalWins += 1;
          // Auto-advance frontier level up to 100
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

          combatLog = `${actionLabel} felled ${enc.bossName} at Dungeon Level ${enc.level}! Earned +${spec.rewardXp} XP and +${spec.rewardGold} Gold.`;
        }

        const playerDefeated = !bossDefeated && enc.playerHp <= 0;
        if (playerDefeated) {
          enc.status = 'defeat';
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
