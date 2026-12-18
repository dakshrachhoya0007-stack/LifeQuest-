import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import {
  ACTIVITY_TO_ATTRIBUTE_MAP,
  SKILL_ATTRIBUTE_IDS,
  calculateSafeVerifiedActivityXp,
  computeAttributeProgress,
  evaluateSkillNodeStatus,
  getSkillMilestoneById,
  getSkillNodeById,
  type VerifiedActivityMetadata,
} from '../src/data/skillTreeData.ts';
import {
  buildConstellationProgressSummary,
  computeLegacySkillPointSnapshot,
  CONSTELLATION_NODES,
  evaluateConstellationNode,
  getConstellationNodeById,
  SKILL_POINT_EXCHANGE_PACKS,
} from '../src/data/constellationSkillTree.ts';
import type {
  PlayerAttributeProgress,
  PlayerSkillTreeState,
  PlayerWalletState,
  SkillActivityLedgerEntry,
  SkillActivityType,
  SkillAttributeId,
  SkillPointTransaction,
  SkillTreeAnalyticsPayload,
  SkillTreeDailyPoint,
  UnifiedFitnessAttributesSummary,
} from '../src/types/game.ts';

export interface SkillTreeEconomyBridge {
  getWalletSummarySync: (userId: string) => PlayerWalletState;
  spendGold: (
    userId: string,
    amount: number,
    source: string,
    idempotencyKey?: string
  ) => Promise<{
    ok: boolean;
    alreadyProcessed?: boolean;
    wallet?: PlayerWalletState;
    error?: string;
  }>;
  creditGold: (
    userId: string,
    amount: number,
    source: string,
    idempotencyKey?: string
  ) => Promise<PlayerWalletState | null>;
}

interface StoredAttributeRecord {
  xp: number;
  totalActivities: number;
  lastActivityAt: string | null;
}

interface StoredDailyBucketRecord {
  totalXp: number;
  strength: number;
  endurance: number;
  discipline: number;
  focus: number;
  resilience: number;
  vitality: number;
  activitiesCount: number;
}

interface StoredUserSkillTree {
  attributes: Record<SkillAttributeId, StoredAttributeRecord>;
  unlockedNodeIds: string[];
  claimedMilestoneIds: string[];
  events: SkillActivityLedgerEntry[];
  processedKeys?: string[];
  dailyHistory?: Record<string, StoredDailyBucketRecord>;
  constellationNodeLevels?: Record<string, number>;
  constellationSpentPoints?: number;
  legacyPreservedSkillPoints?: number;
  legacySnapshotInitialized?: boolean;
  purchasedSkillPoints?: number;
  pointTransactions?: SkillPointTransaction[];
}

interface SkillTreeLedgerFile {
  users: Record<string, StoredUserSkillTree>;
}

const VALID_ACTIVITY_TYPES: ReadonlySet<string> = new Set([
  'strength_workout',
  'cardio_workout',
  'habit_completion',
  'study_session',
  'comeback_activity',
  'recovery_habit',
]);

const getBucketForDate = (dateInput: Date | string, timezone?: string): string => {
  const dateObj = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const tz = typeof timezone === 'string' && timezone.trim() ? timezone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(validDate);
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    const d = parts.find(p => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback to UTC
  }
  return validDate.toISOString().slice(0, 10);
};

const getTodayBucket = (timezone?: string): string => getBucketForDate(new Date(), timezone);

const createEmptyDailyBucket = (): StoredDailyBucketRecord => ({
  totalXp: 0,
  strength: 0,
  endurance: 0,
  discipline: 0,
  focus: 0,
  resilience: 0,
  vitality: 0,
  activitiesCount: 0,
});

const createEmptyUserRecord = (): StoredUserSkillTree => {
  const attributes = {} as Record<SkillAttributeId, StoredAttributeRecord>;
  for (const attrId of SKILL_ATTRIBUTE_IDS) {
    attributes[attrId] = { xp: 0, totalActivities: 0, lastActivityAt: null };
  }
  return {
    attributes,
    unlockedNodeIds: [],
    claimedMilestoneIds: [],
    events: [],
    processedKeys: [],
    dailyHistory: {},
    constellationNodeLevels: {},
    constellationSpentPoints: 0,
    legacyPreservedSkillPoints: 0,
    legacySnapshotInitialized: true,
    purchasedSkillPoints: 0,
    pointTransactions: [],
  };
};

const buildDailySeries = (
  dailyHistory: Record<string, StoredDailyBucketRecord>,
  todayBucket: string,
  days: number
): SkillTreeDailyPoint[] => {
  const endMs = Date.parse(`${todayBucket}T00:00:00Z`) || Date.now();
  const points: SkillTreeDailyPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(endMs - i * 86400000);
    const dateKey = dt.toISOString().slice(0, 10);
    const b = dailyHistory[dateKey];
    points.push({
      date: dateKey,
      totalXp: b?.totalXp || 0,
      strength: b?.strength || 0,
      endurance: b?.endurance || 0,
      discipline: b?.discipline || 0,
      focus: b?.focus || 0,
      resilience: b?.resilience || 0,
      vitality: b?.vitality || 0,
      activitiesCount: b?.activitiesCount || 0,
    });
  }
  return points;
};

const computeConsecutiveDailyStreak = (
  dailyHistory: Record<string, StoredDailyBucketRecord>,
  todayBucket: string
): number => {
  const todayMs = Date.parse(`${todayBucket}T00:00:00Z`) || Date.now();
  const hasDay = (offsetDays: number) => {
    const key = new Date(todayMs - offsetDays * 86400000).toISOString().slice(0, 10);
    return Number(dailyHistory[key]?.activitiesCount || 0) > 0;
  };
  let offset = hasDay(0) ? 0 : hasDay(1) ? 1 : -1;
  if (offset < 0) return 0;
  let streak = 0;
  while (hasDay(offset) && streak < 3650) {
    streak += 1;
    offset += 1;
  }
  return streak;
};

const buildPlayerStateResponse = (
  record: StoredUserSkillTree,
  todayBucket: string,
  reconciledCount?: number
): PlayerSkillTreeState => {
  const attributes = {} as Record<SkillAttributeId, PlayerAttributeProgress>;
  const dailyHistory = record.dailyHistory || {};
  const todayRow = dailyHistory[todayBucket];

  let totalSkillXp = 0;
  let totalActivities = 0;

  for (const attrId of SKILL_ATTRIBUTE_IDS) {
    const raw = record.attributes[attrId] || { xp: 0, totalActivities: 0, lastActivityAt: null };
    const dailyXp = todayRow
      ? Number(todayRow[attrId] || 0)
      : record.events
          .filter(e => e.attributeId === attrId && e.dailyBucket === todayBucket)
          .reduce((sum, e) => sum + e.xpAwarded, 0);

    const progress = computeAttributeProgress(
      attrId,
      raw.xp,
      raw.totalActivities,
      dailyXp,
      raw.lastActivityAt
    );
    attributes[attrId] = progress;
    totalSkillXp += progress.xp;
    totalActivities += progress.totalActivities;
  }

  const attributeDistribution = {} as SkillTreeAnalyticsPayload['attributeDistribution'];
  for (const attrId of SKILL_ATTRIBUTE_IDS) {
    const p = attributes[attrId];
    attributeDistribution[attrId] = {
      xp: p.xp,
      percent: totalSkillXp > 0 ? Math.round((p.xp / totalSkillXp) * 1000) / 10 : 0,
      level: p.level,
    };
  }

  const dailySeries30d = buildDailySeries(dailyHistory, todayBucket, 30);
  const activeDays30d = dailySeries30d.filter(d => d.activitiesCount > 0).length;
  const currentStreakDays = computeConsecutiveDailyStreak(dailyHistory, todayBucket);
  const consistencyScorePct = Math.min(100, Math.round((activeDays30d / 12) * 100));

  const analytics: SkillTreeAnalyticsPayload = {
    totalSkillXp,
    totalActivities,
    ...(typeof reconciledCount === 'number' ? { reconciledCount } : {}),
    attributeDistribution,
    dailySeries7d: buildDailySeries(dailyHistory, todayBucket, 7),
    dailySeries30d,
    lastUpdatedAt: new Date().toISOString(),
  };

  const unifiedAttributes: UnifiedFitnessAttributesSummary = {
    strength: attributes.strength.xp,
    endurance: attributes.endurance.xp,
    discipline: attributes.discipline.xp,
    consistency: consistencyScorePct,
    agility: Math.round(attributes.endurance.xp * 0.5 + attributes.resilience.xp * 0.3),
    intelligence: attributes.focus.xp,
    vitality: attributes.vitality.xp,
    resilience: attributes.resilience.xp,
    strengthLevel: attributes.strength.level,
    enduranceLevel: attributes.endurance.level,
    disciplineLevel: attributes.discipline.level,
    consistencyScorePct,
    workoutsLogged: totalActivities,
    currentStreakDays,
  };

  const constellation = buildConstellationProgressSummary({
    attributes,
    claimedMilestonesCount: record.claimedMilestoneIds.length,
    legacyPreservedSkillPoints: record.legacyPreservedSkillPoints || 0,
    purchasedSkillPoints: record.purchasedSkillPoints || 0,
    nodeLevels: record.constellationNodeLevels || {},
    spentSkillPoints: record.constellationSpentPoints || 0,
    recentPointTransactions: record.pointTransactions || [],
  });

  return {
    attributes,
    unlockedNodeIds: [...record.unlockedNodeIds],
    claimedMilestoneIds: [...record.claimedMilestoneIds],
    recentEvents: record.events.slice(0, 40),
    analytics,
    constellation,
    unifiedAttributes,
  };
};

const resolveAuthenticatedUserId = async (
  req: Request
): Promise<{ userId: string | null; error?: string; status?: number }> => {
  const bodyUid =
    req.body && typeof req.body === 'object' ? String(req.body.userId || '').trim() : '';
  const queryUid = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  const auth = await resolveVerifiedCaller(req, {
    expectedOwnerId: bodyUid || queryUid || undefined,
  });
  if (!auth.ok || !auth.userId) {
    return {
      userId: null,
      status: auth.status || 401,
      error: auth.error || 'Authentication required: missing verified player identity.',
    };
  }
  return { userId: auth.userId };
};

export function registerSkillTreeRoutes(
  app: Express,
  rootDir: string,
  economyBridge?: SkillTreeEconomyBridge
) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_skill_tree_ledger.json');
  let queue: Promise<void> = Promise.resolve();

  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = queue;
    queue = new Promise<void>(resolve => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const readLedger = (): SkillTreeLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.users) {
          return { users: parsed.users };
        }
      }
    } catch {
      // ignore corrupted read
    }
    return { users: {} };
  };

  const writeLedger = (data: SkillTreeLedgerFile) => {
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(data, null, 2), 'utf8');
  };

  const ensureUserRecord = (ledger: SkillTreeLedgerFile, userId: string): StoredUserSkillTree => {
    if (!ledger.users[userId]) {
      ledger.users[userId] = createEmptyUserRecord();
    }
    const u = ledger.users[userId];
    for (const attrId of SKILL_ATTRIBUTE_IDS) {
      if (!u.attributes[attrId]) {
        u.attributes[attrId] = { xp: 0, totalActivities: 0, lastActivityAt: null };
      }
    }
    if (!Array.isArray(u.unlockedNodeIds)) u.unlockedNodeIds = [];
    if (!Array.isArray(u.claimedMilestoneIds)) u.claimedMilestoneIds = [];
    if (!Array.isArray(u.events)) u.events = [];
    if (!u.constellationNodeLevels || typeof u.constellationNodeLevels !== 'object') {
      u.constellationNodeLevels = {};
    }
    if (typeof u.constellationSpentPoints !== 'number' || !Number.isFinite(u.constellationSpentPoints)) {
      u.constellationSpentPoints = 0;
    }
    if (!Array.isArray(u.pointTransactions)) u.pointTransactions = [];

    // Hydrate permanent processedKeys & dailyHistory from existing events if migrating from older ledger shape
    if (!Array.isArray(u.processedKeys)) {
      u.processedKeys = Array.from(new Set(u.events.map(e => e.idempotencyKey).filter(Boolean)));
    } else {
      const keySet = new Set(u.processedKeys);
      for (const e of u.events) {
        if (e.idempotencyKey && !keySet.has(e.idempotencyKey)) {
          keySet.add(e.idempotencyKey);
          u.processedKeys.push(e.idempotencyKey);
        }
      }
    }

    if (!u.dailyHistory || typeof u.dailyHistory !== 'object') {
      u.dailyHistory = {};
      for (const e of u.events) {
        const bKey = e.dailyBucket || String(e.createdAt || '').slice(0, 10);
        if (!bKey) continue;
        const row = u.dailyHistory[bKey] || createEmptyDailyBucket();
        row[e.attributeId] = (row[e.attributeId] || 0) + Number(e.xpAwarded || 0);
        row.totalXp += Number(e.xpAwarded || 0);
        row.activitiesCount += 1;
        u.dailyHistory[bKey] = row;
      }
    }

    if (typeof u.purchasedSkillPoints !== 'number' || !Number.isFinite(u.purchasedSkillPoints)) {
      u.purchasedSkillPoints = 0;
    }

    if (!u.legacySnapshotInitialized) {
      const hasPriorProgression =
        u.events.length > 0 ||
        u.unlockedNodeIds.length > 0 ||
        u.claimedMilestoneIds.length > 0 ||
        Object.keys(u.constellationNodeLevels).length > 0 ||
        (u.constellationSpentPoints || 0) > 0 ||
        SKILL_ATTRIBUTE_IDS.some(
          attrId =>
            (u.attributes[attrId]?.xp || 0) > 0 ||
            (u.attributes[attrId]?.totalActivities || 0) > 0
        );

      if (hasPriorProgression && typeof u.legacyPreservedSkillPoints !== 'number') {
        const computedAttrs = {} as Record<SkillAttributeId, PlayerAttributeProgress>;
        for (const attrId of SKILL_ATTRIBUTE_IDS) {
          const raw = u.attributes[attrId] || { xp: 0, totalActivities: 0, lastActivityAt: null };
          computedAttrs[attrId] = computeAttributeProgress(
            attrId,
            raw.xp,
            raw.totalActivities,
            0,
            raw.lastActivityAt
          );
        }
        const legacyAmount = computeLegacySkillPointSnapshot({
          attributes: computedAttrs,
          claimedMilestonesCount: u.claimedMilestoneIds.length,
          spentSkillPoints: u.constellationSpentPoints || 0,
        });
        u.legacyPreservedSkillPoints = legacyAmount;
        if (legacyAmount > 0) {
          u.pointTransactions.unshift({
            id: `sptx-legacy-${Date.now()}`,
            idempotencyKey: `legacy-grandfather:${userId}`,
            txType: 'legacy_grant',
            nodeId: null,
            delta: legacyAmount,
            balanceAfter: Math.max(0, 3 + legacyAmount + (u.purchasedSkillPoints || 0) - (u.constellationSpentPoints || 0)),
            description: `Preserved ${legacyAmount} legacy Skill Points from prior progression`,
            createdAt: new Date().toISOString(),
          });
        }
      } else if (typeof u.legacyPreservedSkillPoints !== 'number') {
        u.legacyPreservedSkillPoints = 0;
      }
      u.legacySnapshotInitialized = true;
    }

    return u;
  };

  const recordVerifiedEntry = (
    u: StoredUserSkillTree,
    params: {
      idempotencyKey: string;
      activityType: SkillActivityType;
      sourceType: string;
      sourceId: string;
      metadata: VerifiedActivityMetadata;
      bucket: string;
      createdAtIso?: string;
    }
  ): {
    duplicate: boolean;
    attributeId: SkillAttributeId;
    xpAwarded: number;
    safetyCapped: boolean;
    previousLevel: number;
    newLevel: number;
  } => {
    const { idempotencyKey, activityType, sourceType, sourceId, metadata, bucket } = params;
    const processedSet = new Set(u.processedKeys || []);

    if (processedSet.has(idempotencyKey)) {
      const existingEvt = u.events.find(e => e.idempotencyKey === idempotencyKey);
      const attrId = existingEvt?.attributeId || ACTIVITY_TO_ATTRIBUTE_MAP[activityType];
      const prog = computeAttributeProgress(
        attrId,
        u.attributes[attrId].xp,
        u.attributes[attrId].totalActivities,
        Number(u.dailyHistory?.[bucket]?.[attrId] || 0),
        u.attributes[attrId].lastActivityAt
      );
      return {
        duplicate: true,
        attributeId: attrId,
        xpAwarded: 0,
        safetyCapped: false,
        previousLevel: prog.level,
        newLevel: prog.level,
      };
    }

    const targetAttr = ACTIVITY_TO_ATTRIBUTE_MAP[activityType];
    const dailyHistory = u.dailyHistory || (u.dailyHistory = {});
    const currentDailyXp = Number(dailyHistory[bucket]?.[targetAttr] || 0);

    const calc = calculateSafeVerifiedActivityXp(activityType, metadata, currentDailyXp);
    const prevAttrRaw = u.attributes[targetAttr];
    const prevProgress = computeAttributeProgress(
      targetAttr,
      prevAttrRaw.xp,
      prevAttrRaw.totalActivities,
      currentDailyXp,
      prevAttrRaw.lastActivityAt
    );

    const nowIso = params.createdAtIso || new Date().toISOString();
    const entry: SkillActivityLedgerEntry = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      idempotencyKey,
      activityType,
      attributeId: calc.attributeId,
      sourceType: sourceType || 'verified_activity',
      sourceId: sourceId || idempotencyKey,
      xpAwarded: calc.xpAwarded,
      safetyCapped: calc.safetyCapped,
      dailyBucket: bucket,
      createdAt: nowIso,
    };

    u.attributes[targetAttr] = {
      xp: prevAttrRaw.xp + calc.xpAwarded,
      totalActivities: prevAttrRaw.totalActivities + 1,
      lastActivityAt:
        !prevAttrRaw.lastActivityAt || nowIso > prevAttrRaw.lastActivityAt
          ? nowIso
          : prevAttrRaw.lastActivityAt,
    };

    const row = dailyHistory[bucket] || createEmptyDailyBucket();
    row[targetAttr] = (row[targetAttr] || 0) + calc.xpAwarded;
    row.totalXp += calc.xpAwarded;
    row.activitiesCount += 1;
    dailyHistory[bucket] = row;

    u.processedKeys = u.processedKeys || [];
    u.processedKeys.push(idempotencyKey);

    u.events.unshift(entry);
    // Re-sort only if backfilling older items, cap recent events list at 500 without losing cumulative totals/dailyHistory/processedKeys!
    if (u.events.length > 500) {
      u.events = u.events.slice(0, 500);
    }

    const nextProgress = computeAttributeProgress(
      targetAttr,
      u.attributes[targetAttr].xp,
      u.attributes[targetAttr].totalActivities,
      row[targetAttr],
      u.attributes[targetAttr].lastActivityAt
    );

    return {
      duplicate: false,
      attributeId: targetAttr,
      xpAwarded: calc.xpAwarded,
      safetyCapped: calc.safetyCapped,
      previousLevel: prevProgress.level,
      newLevel: nextProgress.level,
    };
  };

  app.get('/api/skill-tree/state', async (req: Request, res: Response) => {
    const auth = await resolveAuthenticatedUserId(req);
    if (!auth.userId) {
      res.status(auth.status || 401).json({ success: false, error: auth.error });
      return;
    }
    const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : 'UTC';
    const todayBucket = getTodayBucket(timezone);

    const state = await withLock(() => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, auth.userId!);
      return buildPlayerStateResponse(userRecord, todayBucket);
    });

    res.json({ success: true, state });
  });

  app.post('/api/skill-tree/award-activity', async (req: Request, res: Response) => {
    const auth = await resolveAuthenticatedUserId(req);
    if (!auth.userId) {
      res.status(auth.status || 401).json({ success: false, error: auth.error });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};

    // Never accept untrusted frontend XP/level overrides
    if (
      'xp' in body ||
      'xpAmount' in body ||
      'xpAwarded' in body ||
      'attributeXp' in body ||
      'level' in body
    ) {
      res.status(400).json({
        success: false,
        error:
          'Untrusted XP or level overrides are rejected. Skill XP is calculated strictly on the server.',
      });
      return;
    }

    const activityType = String(body.activityType || '') as SkillActivityType;
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    const sourceType = String(body.sourceType || 'verified_activity').trim();
    const sourceId = String(body.sourceId || '').trim();
    const timezone = typeof body.timezone === 'string' ? body.timezone : 'UTC';

    if (!VALID_ACTIVITY_TYPES.has(activityType)) {
      res.status(400).json({ success: false, error: 'Invalid verified skill activity type.' });
      return;
    }

    if (idempotencyKey.length < 3) {
      res.status(400).json({ success: false, error: 'Valid idempotencyKey is required.' });
      return;
    }

    const metadata: VerifiedActivityMetadata =
      body.metadata && typeof body.metadata === 'object' ? body.metadata : {};

    if (
      (metadata.durationMinutes !== undefined && Number(metadata.durationMinutes) < 0) ||
      (metadata.repetitions !== undefined && Number(metadata.repetitions) < 0)
    ) {
      res.status(400).json({ success: false, error: 'Invalid negative activity metrics.' });
      return;
    }

    const todayBucket = getTodayBucket(timezone);

    const outcome = await withLock(() => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, auth.userId!);

      const resEntry = recordVerifiedEntry(userRecord, {
        idempotencyKey,
        activityType,
        sourceType,
        sourceId,
        metadata,
        bucket: todayBucket,
      });

      if (!resEntry.duplicate) {
        writeLedger(ledger);
      }

      const nextState = buildPlayerStateResponse(userRecord, todayBucket);

      return {
        status: 200,
        payload: {
          success: true,
          duplicate: resEntry.duplicate,
          safetyCapped: resEntry.safetyCapped,
          attributeId: resEntry.attributeId,
          xpAwarded: resEntry.xpAwarded,
          previousLevel: resEntry.previousLevel,
          newLevel: resEntry.newLevel,
          leveledUp: resEntry.newLevel > resEntry.previousLevel,
          state: nextState,
        },
      };
    });

    res.status(outcome.status).json(outcome.payload);
  });

  // Idempotent historical reconciliation endpoint from existing workouts & habit logs
  app.post('/api/skill-tree/reconcile', async (req: Request, res: Response) => {
    const auth = await resolveAuthenticatedUserId(req);
    if (!auth.userId) {
      res.status(auth.status || 401).json({ success: false, error: auth.error });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const timezone = typeof body.timezone === 'string' ? body.timezone : 'UTC';
    const todayBucket = getTodayBucket(timezone);
    const workouts = Array.isArray(body.workouts) ? body.workouts.slice(0, 250) : [];
    const habits = Array.isArray(body.habits) ? body.habits.slice(0, 250) : [];

    const outcome = await withLock(() => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, auth.userId!);
      let reconciledCount = 0;

      for (const w of workouts) {
        const wid = String(w?.id || '').trim();
        if (!wid || w?.verifiedWithAetherVision !== true) continue;
        const exType = String(w?.exerciseType || 'gym').toLowerCase();
        const durationMinutes = Math.max(0, Math.min(240, Number(w?.durationMinutes || 0)));
        const rawReps = w?.repetitions ?? w?.reps ?? 0;
        const repetitions = Math.max(0, Math.min(500, Number(rawReps || 0)));
        if (durationMinutes <= 0 && repetitions <= 0) continue;

        const activityType: SkillActivityType =
          exType === 'yoga'
            ? 'recovery_habit'
            : exType === 'running' ||
              exType === 'walking' ||
              exType === 'cycling' ||
              exType === 'jumping_jack'
            ? 'cardio_workout'
            : 'strength_workout';

        const rawTs = w?.timestamp || w?.date;
        const ts = typeof rawTs === 'string' && rawTs.trim() ? rawTs : new Date().toISOString();
        const bucket = getBucketForDate(ts, timezone);

        const rec = recordVerifiedEntry(userRecord, {
          idempotencyKey: `workout:${wid}`,
          activityType,
          sourceType: 'workout_session_reconcile',
          sourceId: wid,
          metadata: {
            durationMinutes,
            repetitions,
            verifiedWithAetherVision: Boolean(w?.verifiedWithAetherVision),
          },
          bucket,
          createdAtIso: ts,
        });
        if (!rec.duplicate) reconciledCount += 1;
      }

      for (const h of habits) {
        const habitId = String(h?.habitId || h?.id || '').trim();
        const rawTs = h?.timestamp || h?.lastCompleted;
        const ts = typeof rawTs === 'string' && rawTs.trim() ? rawTs : new Date().toISOString();
        const derivedPeriod =
          typeof h?.lastCompleted === 'string' && h.lastCompleted.trim()
            ? getBucketForDate(h.lastCompleted, timezone)
            : '';
        const periodKey = String(h?.periodKey || derivedPeriod || '').trim();
        if (!habitId || !periodKey) continue;
        const cat = String(h?.category || 'discipline').toLowerCase();
        const activityType: SkillActivityType =
          cat === 'mindfulness'
            ? 'study_session'
            : cat === 'sleep' || cat === 'nutrition'
            ? 'recovery_habit'
            : cat === 'fitness'
            ? 'strength_workout'
            : 'habit_completion';

        const bucket = /^\d{4}-\d{2}-\d{2}$/.test(periodKey)
          ? periodKey
          : getBucketForDate(ts, timezone);

        const rec = recordVerifiedEntry(userRecord, {
          idempotencyKey: `habit:${habitId}:${periodKey}`,
          activityType,
          sourceType: 'habit_completion_reconcile',
          sourceId: habitId,
          metadata: { streak: Math.max(0, Number(h?.streak || h?.completedCount || 1)) },
          bucket,
          createdAtIso: ts,
        });
        if (!rec.duplicate) reconciledCount += 1;
      }

      if (reconciledCount > 0) {
        writeLedger(ledger);
      }

      const state = buildPlayerStateResponse(userRecord, todayBucket, reconciledCount);
      return { success: true, reconciledCount, state };
    });

    res.json(outcome);
  });

  app.post('/api/skill-tree/unlock-node', async (req: Request, res: Response) => {
    const auth = await resolveAuthenticatedUserId(req);
    if (!auth.userId) {
      res.status(auth.status || 401).json({ success: false, error: auth.error });
      return;
    }

    const nodeId = String(req.body?.nodeId || '').trim();
    const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone : 'UTC';
    const node = getSkillNodeById(nodeId);
    if (!node) {
      res.status(404).json({ success: false, error: 'Skill node not found.' });
      return;
    }

    const todayBucket = getTodayBucket(timezone);

    const outcome = await withLock(() => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, auth.userId!);
      const state = buildPlayerStateResponse(userRecord, todayBucket);
      const attrProgress = state.attributes[node.attributeId];

      const evaluation = evaluateSkillNodeStatus(node, attrProgress, userRecord.unlockedNodeIds);
      if (evaluation.status === 'unlocked') {
        return {
          status: 200,
          payload: { success: true, alreadyUnlocked: true, state },
        };
      }

      if (evaluation.status === 'locked') {
        return {
          status: 400,
          payload: {
            success: false,
            error: evaluation.unmetReasons[0] || 'Skill node requirements are not yet met.',
            unmetReasons: evaluation.unmetReasons,
          },
        };
      }

      userRecord.unlockedNodeIds.push(node.id);
      writeLedger(ledger);
      return {
        status: 200,
        payload: {
          success: true,
          unlockedNodeId: node.id,
          state: buildPlayerStateResponse(userRecord, todayBucket),
        },
      };
    });

    res.status(outcome.status).json(outcome.payload);
  });

  app.post('/api/skill-tree/claim-milestone', async (req: Request, res: Response) => {
    const auth = await resolveAuthenticatedUserId(req);
    if (!auth.userId) {
      res.status(auth.status || 401).json({ success: false, error: auth.error });
      return;
    }

    const milestoneId = String(req.body?.milestoneId || '').trim();
    const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone : 'UTC';
    const milestone = getSkillMilestoneById(milestoneId);
    if (!milestone) {
      res.status(404).json({ success: false, error: 'Skill milestone not found.' });
      return;
    }

    const todayBucket = getTodayBucket(timezone);

    const outcome = await withLock(() => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, auth.userId!);
      const state = buildPlayerStateResponse(userRecord, todayBucket);
      const attrProgress = state.attributes[milestone.attributeId];

      if (userRecord.claimedMilestoneIds.includes(milestone.id)) {
        return {
          status: 200,
          payload: { success: true, alreadyClaimed: true, state },
        };
      }

      if (attrProgress.level < milestone.requiredLevel) {
        return {
          status: 400,
          payload: {
            success: false,
            error: `Requires Level ${milestone.requiredLevel} (currently Level ${attrProgress.level}).`,
          },
        };
      }

      const unlockedInAttr = userRecord.unlockedNodeIds.filter(
        nid => getSkillNodeById(nid)?.attributeId === milestone.attributeId
      ).length;
      if (
        milestone.requiredNodesUnlocked &&
        unlockedInAttr < milestone.requiredNodesUnlocked
      ) {
        return {
          status: 400,
          payload: {
            success: false,
            error: `Requires ${milestone.requiredNodesUnlocked} unlocked skill nodes (${unlockedInAttr}/${milestone.requiredNodesUnlocked}).`,
          },
        };
      }

      userRecord.claimedMilestoneIds.push(milestone.id);
      writeLedger(ledger);
      return {
        status: 200,
        payload: {
          success: true,
          claimedMilestoneId: milestone.id,
          state: buildPlayerStateResponse(userRecord, todayBucket),
        },
      };
    });

    res.status(outcome.status).json(outcome.payload);
  });

  app.post('/api/skill-tree/constellation/upgrade', async (req: Request, res: Response) => {
    const auth = await resolveAuthenticatedUserId(req);
    if (!auth.userId) {
      res.status(auth.status || 401).json({ success: false, error: auth.error });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};

    // Never accept client-submitted skill point balances, costs, levels, or XP overrides
    if (
      'skillPoints' in body ||
      'availableSkillPoints' in body ||
      'balance' in body ||
      'cost' in body ||
      'points' in body ||
      'xp' in body ||
      'level' in body ||
      'currentLevel' in body
    ) {
      res.status(400).json({
        success: false,
        error: 'Untrusted balance, cost, or level overrides are rejected. Progression is validated server-side.',
      });
      return;
    }

    const nodeId = String(body.nodeId || '').trim();
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    const timezone = typeof body.timezone === 'string' ? body.timezone : 'UTC';

    if (idempotencyKey.length < 4) {
      res.status(400).json({ success: false, error: 'Valid idempotencyKey is required.' });
      return;
    }

    const node = getConstellationNodeById(nodeId);
    if (!node) {
      res.status(404).json({ success: false, error: 'Constellation skill node not found.' });
      return;
    }

    const todayBucket = getTodayBucket(timezone);

    const outcome = await withLock(() => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, auth.userId!);
      const txs = userRecord.pointTransactions || (userRecord.pointTransactions = []);
      const existingTx = txs.find(t => t.idempotencyKey === idempotencyKey);
      if (existingTx) {
        const currentState = buildPlayerStateResponse(userRecord, todayBucket);
        return {
          status: 200,
          payload: {
            success: true,
            alreadyProcessed: true,
            action: existingTx.txType,
            nodeId: existingTx.nodeId,
            newLevel: existingTx.nodeId
              ? userRecord.constellationNodeLevels?.[existingTx.nodeId] || 1
              : 0,
            state: currentState,
          },
        };
      }

      const currentState = buildPlayerStateResponse(userRecord, todayBucket);
      const constellation = currentState.constellation!;
      const evalResult = evaluateConstellationNode(
        node,
        constellation.nodeLevels,
        currentState.attributes,
        constellation.availableSkillPoints
      );

      if (evalResult.currentLevel >= node.maxLevel) {
        return {
          status: 400,
          payload: {
            success: false,
            error: `"${node.name}" is already at maximum level (${node.maxLevel}/${node.maxLevel}).`,
          },
        };
      }

      if (!evalResult.requirementsMet) {
        return {
          status: 400,
          payload: {
            success: false,
            error: evalResult.unmetReasons[0] || 'Prerequisites or attribute mastery not yet met.',
          },
        };
      }

      if (!evalResult.canAfford) {
        return {
          status: 400,
          payload: {
            success: false,
            error: `Insufficient Skill Points: requires ${evalResult.nextCost} SP (${constellation.availableSkillPoints} available).`,
          },
        };
      }

      const branchUnlockedBefore = CONSTELLATION_NODES.filter(
        n => n.branchId === node.branchId && (userRecord.constellationNodeLevels?.[n.id] || 0) >= 1
      ).length;

      const prevLevel = evalResult.currentLevel;
      const newLevel = prevLevel + 1;
      const costSpent = node.pointCostPerLevel;
      const newBalance = Math.max(0, constellation.availableSkillPoints - costSpent);
      const action: 'unlock' | 'upgrade' = prevLevel === 0 ? 'unlock' : 'upgrade';

      userRecord.constellationNodeLevels = userRecord.constellationNodeLevels || {};
      userRecord.constellationNodeLevels[node.id] = newLevel;
      userRecord.constellationSpentPoints = (userRecord.constellationSpentPoints || 0) + costSpent;

      const tx: SkillPointTransaction = {
        id: `sptx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        idempotencyKey,
        txType: action,
        nodeId: node.id,
        delta: -costSpent,
        balanceAfter: newBalance,
        description: `${action === 'unlock' ? 'Unlocked' : 'Upgraded'} ${node.name} to Lv.${newLevel}`,
        createdAt: new Date().toISOString(),
      };
      txs.unshift(tx);
      if (txs.length > 200) {
        userRecord.pointTransactions = txs.slice(0, 200);
      }

      writeLedger(ledger);
      const updatedState = buildPlayerStateResponse(userRecord, todayBucket);

      return {
        status: 200,
        payload: {
          success: true,
          alreadyProcessed: false,
          action,
          nodeId: node.id,
          newLevel,
          costSpent,
          branchActivated: prevLevel === 0 && branchUnlockedBefore === 0,
          milestoneCompleted: Boolean(node.isMilestone && prevLevel === 0),
          state: updatedState,
        },
      };
    });

    res.status(outcome.status).json(outcome.payload);
  });

  app.get('/api/skill-points/exchange-config', async (_req: Request, res: Response) => {
    res.json({
      success: true,
      currency: 'GOLD',
      packs: SKILL_POINT_EXCHANGE_PACKS,
    });
  });

  const handlePurchaseSkillPoints = async (req: Request, res: Response) => {
    const auth = await resolveAuthenticatedUserId(req);
    if (!auth.userId) {
      res.status(auth.status || 401).json({ success: false, error: auth.error });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (
      'price' in body ||
      'gold' in body ||
      'goldCost' in body ||
      'spAmount' in body ||
      'skillPoints' in body ||
      'balance' in body ||
      'points' in body ||
      'amount' in body
    ) {
      res.status(400).json({
        success: false,
        error: 'Client-supplied pricing, balances, or SP amounts are rejected. Server determines exchange rates.',
      });
      return;
    }

    const packId = String(body.packId || '').trim();
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    const timezone = typeof body.timezone === 'string' ? body.timezone : 'UTC';
    const pack = SKILL_POINT_EXCHANGE_PACKS.find(p => p.id === packId);

    if (!pack) {
      res.status(404).json({ success: false, error: 'Skill Point Exchange bundle not found.' });
      return;
    }

    if (idempotencyKey.length < 4) {
      res.status(400).json({ success: false, error: 'A valid idempotencyKey is required.' });
      return;
    }

    if (!economyBridge) {
      res.status(503).json({ success: false, error: 'Gold wallet service unavailable.' });
      return;
    }

    const todayBucket = getTodayBucket(timezone);

    const outcome = await withLock(async () => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, auth.userId!);
      const txs = userRecord.pointTransactions || (userRecord.pointTransactions = []);
      const existingTx = txs.find(t => t.idempotencyKey === idempotencyKey);
      if (existingTx) {
        const wallet = economyBridge.getWalletSummarySync(auth.userId!);
        return {
          status: 200,
          payload: {
            success: true,
            alreadyProcessed: true,
            spGranted: Math.max(0, existingTx.delta),
            goldSpent: existingTx.goldSpent || pack.goldCost,
            pack,
            goldBalance: wallet.goldBalance,
            wallet,
            state: buildPlayerStateResponse(userRecord, todayBucket),
          },
        };
      }

      const spendRes = await economyBridge.spendGold(
        auth.userId!,
        pack.goldCost,
        `Skill Point Exchange: ${pack.label} (+${pack.spAmount} SP)`,
        `sp_exchange:${auth.userId}:${idempotencyKey}`
      );
      if (!spendRes.ok) {
        return {
          status: 400,
          payload: {
            success: false,
            error: spendRes.error || 'Insufficient Gold for Skill Point Exchange.',
            wallet: spendRes.wallet,
          },
        };
      }

      try {
        userRecord.purchasedSkillPoints = (userRecord.purchasedSkillPoints || 0) + pack.spAmount;
        const nextState = buildPlayerStateResponse(userRecord, todayBucket);
        const newAvail = nextState.constellation?.availableSkillPoints ?? pack.spAmount;

        const tx: SkillPointTransaction = {
          id: `sptx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          idempotencyKey,
          txType: 'purchase',
          nodeId: null,
          delta: pack.spAmount,
          balanceAfter: newAvail,
          goldSpent: pack.goldCost,
          description: `Exchanged ${pack.goldCost} Gold for +${pack.spAmount} Skill Points (${pack.label})`,
          createdAt: new Date().toISOString(),
        };
        txs.unshift(tx);
        if (txs.length > 200) {
          userRecord.pointTransactions = txs.slice(0, 200);
        }

        writeLedger(ledger);
        const refreshed = buildPlayerStateResponse(userRecord, todayBucket);
        return {
          status: 200,
          payload: {
            success: true,
            alreadyProcessed: false,
            spGranted: pack.spAmount,
            goldSpent: pack.goldCost,
            pack,
            goldBalance: spendRes.wallet?.goldBalance ?? 0,
            wallet: spendRes.wallet,
            state: refreshed,
          },
        };
      } catch (err: any) {
        // Automatic Gold refund rollback if SP write fails
        await economyBridge.creditGold(
          auth.userId!,
          pack.goldCost,
          `Skill Point Exchange Rollback (${pack.label})`,
          `sp_rollback:${auth.userId}:${idempotencyKey}`
        );
        return {
          status: 500,
          payload: {
            success: false,
            error: err?.message || 'Skill Point grant failed; Gold has been refunded.',
          },
        };
      }
    });

    res.status(outcome.status).json(outcome.payload);
  };

  app.post('/api/skill-tree/purchase-points', handlePurchaseSkillPoints);
  app.post('/api/economy/purchase-skill-points', handlePurchaseSkillPoints);

  const awardVerifiedActivityInternal = async (params: {
    userId: string;
    activityType: SkillActivityType;
    idempotencyKey: string;
    sourceType?: string;
    sourceId?: string;
    metadata?: VerifiedActivityMetadata;
    timezone?: string;
    createdAtIso?: string;
  }) => {
    if (!params.userId || !VALID_ACTIVITY_TYPES.has(params.activityType) || !params.idempotencyKey) {
      return null;
    }
    const tz = params.timezone && params.timezone.trim() ? params.timezone : 'UTC';
    const bucket = params.createdAtIso
      ? getBucketForDate(params.createdAtIso, tz)
      : getTodayBucket(tz);

    return withLock(() => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, params.userId);
      const resEntry = recordVerifiedEntry(userRecord, {
        idempotencyKey: params.idempotencyKey,
        activityType: params.activityType,
        sourceType: params.sourceType || 'fitness_workout',
        sourceId: params.sourceId || params.idempotencyKey,
        metadata: params.metadata || {},
        bucket,
        createdAtIso: params.createdAtIso,
      });

      if (!resEntry.duplicate) {
        writeLedger(ledger);
      }

      const nextState = buildPlayerStateResponse(userRecord, getTodayBucket(tz));
      return {
        ...resEntry,
        leveledUp: resEntry.newLevel > resEntry.previousLevel,
        state: nextState,
      };
    });
  };

  const getStateForUser = async (userId: string, timezone = 'UTC') => {
    const todayBucket = getTodayBucket(timezone);
    return withLock(() => {
      const ledger = readLedger();
      const userRecord = ensureUserRecord(ledger, userId);
      return buildPlayerStateResponse(userRecord, todayBucket);
    });
  };

  return {
    awardVerifiedActivityInternal,
    getStateForUser,
  };
}
