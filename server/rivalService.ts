import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import type {
  CharacterClass,
  PresenceStatus,
  RivalryArenaStateResponse,
  RivalryBattle,
  RivalryBattleCandidate,
  RivalryBattleEvent,
  RivalryBattlePlayerInfo,
  RivalryExerciseId,
  RivalryExerciseRule,
  RivalryMatchHistoryItem,
  RivalryQuickMatchEntry,
  RivalryRecord,
  RivalryRewardClaimInfo,
  RivalryRewardConfig,
  RivalryVerificationMode,
  SkillActivityType,
} from '../src/types/game.ts';

export const RIVALRY_EXERCISE_RULES: RivalryExerciseRule[] = [
  {
    id: 'pushup',
    name: 'Push-ups',
    pointsPerRep: 2,
    cameraSupported: true,
    minMsPerRep: 420,
    maxRepsPerSubmission: 15,
    maxRepsPerMin: 70,
    description: 'Chest to floor, full elbow lockout at the top.',
  },
  {
    id: 'squat',
    name: 'Squats',
    pointsPerRep: 1,
    cameraSupported: true,
    minMsPerRep: 450,
    maxRepsPerSubmission: 15,
    maxRepsPerMin: 65,
    description: 'Crease below parallel, stand tall to complete rep.',
  },
  {
    id: 'jumping_jack',
    name: 'Jumping Jacks',
    pointsPerRep: 1,
    cameraSupported: true,
    minMsPerRep: 320,
    maxRepsPerSubmission: 25,
    maxRepsPerMin: 95,
    description: 'Full overhead arm clap and wide stance jump.',
  },
  {
    id: 'situp',
    name: 'Sit-ups',
    pointsPerRep: 2,
    cameraSupported: false,
    minMsPerRep: 500,
    maxRepsPerSubmission: 15,
    maxRepsPerMin: 60,
    description: 'Shoulders off floor to upright torso.',
  },
  {
    id: 'burpee',
    name: 'Burpees',
    pointsPerRep: 4,
    cameraSupported: false,
    minMsPerRep: 1200,
    maxRepsPerSubmission: 8,
    maxRepsPerMin: 35,
    description: 'Plank drop, push-up, and explosive vertical jump.',
  },
  {
    id: 'lunge',
    name: 'Lunges (per leg)',
    pointsPerRep: 1,
    cameraSupported: true,
    minMsPerRep: 450,
    maxRepsPerSubmission: 15,
    maxRepsPerMin: 65,
    description: 'Controlled 90-degree front & rear knee drop.',
  },
];

export const RIVALRY_DEFAULT_REWARD_CONFIG: RivalryRewardConfig = {
  winner: { xp: 100, coins: 50 },
  loser: { xp: 40, coins: 15 },
  draw: { xp: 60, coins: 30 },
  defaultDurationSeconds: 300,
  countdownSeconds: 5,
};

const VALID_EXERCISE_MAP = new Map<RivalryExerciseId, RivalryExerciseRule>(
  RIVALRY_EXERCISE_RULES.map(r => [r.id, r])
);

const FORBIDDEN_TAMPER_FIELDS = [
  'score',
  'points',
  'pointsAwarded',
  'player1Score',
  'player2Score',
  'winnerId',
  'isDraw',
  'xpEarned',
  'coinsEarned',
];

interface StoredPlayerProfile {
  userId: string;
  username: string;
  characterClass: CharacterClass;
  level: number;
  updatedAt: string;
}

interface BlockEntry {
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

interface RivalNotificationEvent {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  battleId: string;
  createdAt: string;
}

interface RivalsLedgerFile {
  version: number;
  profiles: Record<string, StoredPlayerProfile>;
  battles: RivalryBattle[];
  events: RivalryBattleEvent[];
  queue: RivalryQuickMatchEntry[];
  blocks: BlockEntry[];
  notifications: RivalNotificationEvent[];
  // Compatibility projection for identityService & socialEngagementService
  matches?: Array<{
    id: string;
    challengerId: string;
    opponentId: string;
    winnerId: string | null;
    isTie: boolean;
    status: string;
    challengerRatingDelta?: number;
    opponentRatingDelta?: number;
    endsAt?: string;
    resolvedAt?: string | null;
  }>;
}

export interface RivalScoreUpdateResult {
  updatedCount: number;
  pointsAwardedTotal: number;
  resolvedRivalries: RivalryRecord[];
  resolvedMatches: unknown[];
}

export interface CreateRivalServiceOptions {
  nowProvider?: () => number;
  defaultDurationSeconds?: number;
  countdownSeconds?: number;
  disconnectGraceMs?: number;
  inviteExpireMs?: number;
  broadcastDomainEvent?: (eventType: string, payload: unknown, targetUserIds?: string[]) => void;
  getPresenceStatus?: (targetUserId: string, viewerId: string | null) => PresenceStatus;
  getKnownUserIds?: () => string[];
  getProfileSnapshot?: (userId: string) => {
    id: string;
    username?: string;
    characterName?: string;
    characterClass?: string;
    level?: number;
  } | null;
  isFriendsWith?: (userA: string, userB: string) => boolean;
  creditGold?: (
    userId: string,
    amount: number,
    source: string,
    idempotencyKey?: string
  ) => Promise<any>;
  onEmitNotification?: (params: {
    userId: string;
    eventKey: string;
    type: string;
    title: string;
    body: string;
  }) => Promise<void> | void;
  onRivalryCompleted?: (rivalry: RivalryRecord) => Promise<void> | void;
  onFriendDuelSettled?: (params: {
    challengerId: string;
    opponentId: string;
    matchId: string;
    challengeTitle: string;
  }) => Promise<void> | void;
}

const isBotOrPlaceholderId = (userId: string): boolean => {
  const lower = userId.trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.startsWith('bot-') ||
    lower.startsWith('ai-') ||
    lower.includes('sentinel') ||
    lower.includes('simulated')
  );
};

export function createRivalService(rootDir: string, opts: CreateRivalServiceOptions = {}) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_rivals.json');
  const getNowMs = () => (opts.nowProvider ? opts.nowProvider() : Date.now());
  const defaultDurationSeconds = Math.max(
    5,
    Math.round(opts.defaultDurationSeconds ?? RIVALRY_DEFAULT_REWARD_CONFIG.defaultDurationSeconds)
  );
  const countdownSeconds = Math.max(
    0,
    Math.round(opts.countdownSeconds ?? RIVALRY_DEFAULT_REWARD_CONFIG.countdownSeconds)
  );
  const disconnectGraceMs = Math.max(5000, Number(opts.disconnectGraceMs ?? 25_000));
  const inviteExpireMs = Math.max(30_000, Number(opts.inviteExpireMs ?? 15 * 60 * 1000));

  const rewardConfig: RivalryRewardConfig = {
    ...RIVALRY_DEFAULT_REWARD_CONFIG,
    defaultDurationSeconds,
    countdownSeconds,
  };

  let lockChain: Promise<void> = Promise.resolve();
  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = lockChain;
    lockChain = new Promise<void>(resolve => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const readLedger = (): RivalsLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          const profiles: Record<string, StoredPlayerProfile> = {};
          if (parsed.profiles && typeof parsed.profiles === 'object') {
            for (const [uid, raw] of Object.entries(parsed.profiles as Record<string, any>)) {
              if (!uid || isBotOrPlaceholderId(uid)) continue;
              profiles[uid] = {
                userId: uid,
                username: String(raw?.username || 'Champion').trim().slice(0, 48) || 'Champion',
                characterClass: (raw?.characterClass || 'Warrior') as CharacterClass,
                level: Math.max(1, Number(raw?.level || 1)),
                updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
              };
            }
          }

          return {
            version: 2,
            profiles,
            battles: Array.isArray(parsed.battles) ? parsed.battles : [],
            events: Array.isArray(parsed.events) ? parsed.events : [],
            queue: Array.isArray(parsed.queue) ? parsed.queue : [],
            blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          };
        }
      }
    } catch {
      // Fall back to empty ledger if corrupted
    }
    return {
      version: 2,
      profiles: {},
      battles: [],
      events: [],
      queue: [],
      blocks: [],
      notifications: [],
    };
  };

  const buildCompatMatches = (battles: RivalryBattle[]) =>
    battles
      .filter(b => b.status === 'completed' || b.status === 'disconnected')
      .map(b => ({
        id: b.id,
        challengerId: b.player1.userId,
        opponentId: b.player2.userId,
        winnerId: b.winnerId,
        isTie: b.isDraw,
        status: 'completed',
        challengerRatingDelta: 0,
        opponentRatingDelta: 0,
        endsAt: b.endsAt || b.completedAt || b.createdAt,
        resolvedAt: b.completedAt,
      }));

  const writeLedger = (ledger: RivalsLedgerFile) => {
    const cleanData: RivalsLedgerFile = {
      version: 2,
      profiles: ledger.profiles,
      battles: ledger.battles.slice(0, 400),
      events: ledger.events.slice(0, 2000),
      queue: ledger.queue.slice(0, 200),
      blocks: ledger.blocks.slice(0, 500),
      notifications: ledger.notifications.slice(0, 300),
      matches: buildCompatMatches(ledger.battles).slice(0, 400),
    };
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(cleanData, null, 2), 'utf8');
  };

  const ensureProfile = (
    ledger: RivalsLedgerFile,
    userId: string,
    meta?: { username?: string; characterClass?: CharacterClass; level?: number }
  ): StoredPlayerProfile => {
    const snap = opts.getProfileSnapshot ? opts.getProfileSnapshot(userId) : null;
    const existing = ledger.profiles[userId];
    const resolvedUsername =
      (meta?.username && meta.username.trim() && meta.username.trim() !== 'Champion'
        ? meta.username.trim()
        : snap?.username || snap?.characterName || existing?.username || 'Champion'
      ).slice(0, 48);
    const resolvedClass = (meta?.characterClass ||
      snap?.characterClass ||
      existing?.characterClass ||
      'Warrior') as CharacterClass;
    const resolvedLevel = Math.max(
      1,
      Number(meta?.level || snap?.level || existing?.level || 1)
    );

    const updated: StoredPlayerProfile = {
      userId,
      username: resolvedUsername,
      characterClass: resolvedClass,
      level: resolvedLevel,
      updatedAt: new Date(getNowMs()).toISOString(),
    };
    ledger.profiles[userId] = updated;
    return updated;
  };

  const isPairBlocked = (ledger: RivalsLedgerFile, a: string, b: string): boolean =>
    ledger.blocks.some(
      blk =>
        (blk.blockerId === a && blk.blockedId === b) ||
        (blk.blockerId === b && blk.blockedId === a)
    );

  const makePlayerInfo = (prof: StoredPlayerProfile, nowIso: string): RivalryBattlePlayerInfo => ({
    userId: prof.userId,
    username: prof.username,
    characterClass: prof.characterClass,
    level: prof.level,
    ready: false,
    score: 0,
    totalReps: 0,
    currentExercise: 'pushup',
    exerciseCounts: {},
    connected: true,
    lastSeenAt: nowIso,
  });

  const pushNotif = (
    ledger: RivalsLedgerFile,
    userId: string,
    type: string,
    title: string,
    body: string,
    battleId: string
  ) => {
    ledger.notifications.unshift({
      id: `rnotif-${getNowMs()}-${Math.random().toString(36).slice(2, 7)}`,
      userId,
      type,
      title,
      body,
      battleId,
      createdAt: new Date(getNowMs()).toISOString(),
    });
  };

  const broadcastBattle = (battle: RivalryBattle, extraEvent?: RivalryBattleEvent) => {
    if (!opts.broadcastDomainEvent) return;
    const targets = [battle.player1.userId, battle.player2.userId];
    opts.broadcastDomainEvent(
      'rivalry:update',
      { battle, serverNow: new Date(getNowMs()).toISOString() },
      targets
    );
    if (extraEvent) {
      opts.broadcastDomainEvent(
        'rivalry:event',
        { battleId: battle.id, event: extraEvent, serverNow: new Date(getNowMs()).toISOString() },
        targets
      );
    }
  };

  const toLegacyRecord = (b: RivalryBattle): RivalryRecord => ({
    id: b.id,
    challengerId: b.player1.userId,
    challengerName: b.player1.username,
    opponentId: b.player2.userId,
    opponentName: b.player2.username,
    challengeType: 'weekly_activity_score',
    challengeTitle: '1v1 Real-Life Fitness Battle',
    status: b.status === 'completed' || b.status === 'disconnected' ? 'completed' : 'active',
    challengerScore: b.player1.score,
    opponentScore: b.player2.score,
    winnerId: b.winnerId,
    isTie: b.isDraw,
    startsAt: b.startedAt || b.createdAt,
    endsAt: b.endsAt || b.completedAt || b.createdAt,
    createdAt: b.createdAt,
    resolvedAt: b.completedAt,
  });

  const notifyCompletedBattles = async (completedBattles: RivalryBattle[]) => {
    if (completedBattles.length === 0) return;
    await Promise.all(
      completedBattles.map(async b => {
        if (opts.onRivalryCompleted) {
          await Promise.resolve(opts.onRivalryCompleted(toLegacyRecord(b))).catch(() => {});
        }
        if (
          opts.onFriendDuelSettled &&
          opts.isFriendsWith &&
          opts.isFriendsWith(b.player1.userId, b.player2.userId)
        ) {
          await Promise.resolve(
            opts.onFriendDuelSettled({
              challengerId: b.player1.userId,
              opponentId: b.player2.userId,
              matchId: b.id,
              challengeTitle: '1v1 Fitness Battle',
            })
          ).catch(() => {});
        }
      })
    );
  };

  const advanceTimedTransitions = (
    ledger: RivalsLedgerFile,
    activeUserId?: string
  ): { changed: boolean; newlyCompleted: RivalryBattle[]; updatedBattles: RivalryBattle[] } => {
    const nowMs = getNowMs();
    const nowIso = new Date(nowMs).toISOString();
    let changed = false;
    const newlyCompleted: RivalryBattle[] = [];
    const updatedBattles: RivalryBattle[] = [];

    for (const b of ledger.battles) {
      if (activeUserId && (b.status === 'active' || b.status === 'accepted' || b.status === 'ready' || b.status === 'countdown')) {
        if (b.player1.userId === activeUserId) {
          b.player1.lastSeenAt = nowIso;
          b.player1.connected = true;
        } else if (b.player2.userId === activeUserId) {
          b.player2.lastSeenAt = nowIso;
          b.player2.connected = true;
        }
      }
      // 1. Expire stale waiting friend invites
      if (b.status === 'waiting') {
        const createdMs = Date.parse(b.createdAt);
        if (!Number.isNaN(createdMs) && nowMs - createdMs >= inviteExpireMs) {
          b.status = 'cancelled';
          b.cancelReason = 'Invitation expired without response.';
          b.completedAt = nowIso;
          changed = true;
          updatedBattles.push(b);
        }
        continue;
      }

      // 2. Countdown -> Active
      if (b.status === 'countdown' && b.startedAt) {
        const startMs = Date.parse(b.startedAt);
        if (!Number.isNaN(startMs) && nowMs >= startMs) {
          b.status = 'active';
          b.player1.lastSeenAt = nowIso;
          b.player2.lastSeenAt = nowIso;
          changed = true;
          updatedBattles.push(b);
        }
      }

      // 3. Active -> Completed when timer expires
      if (b.status === 'active' && b.endsAt) {
        const endMs = Date.parse(b.endsAt);
        if (!Number.isNaN(endMs) && nowMs >= endMs) {
          b.status = 'completed';
          b.completedAt = nowIso;
          if (b.player1.score === b.player2.score) {
            b.winnerId = null;
            b.isDraw = true;
          } else if (b.player1.score > b.player2.score) {
            b.winnerId = b.player1.userId;
            b.isDraw = false;
          } else {
            b.winnerId = b.player2.userId;
            b.isDraw = false;
          }
          changed = true;
          newlyCompleted.push(b);
          updatedBattles.push(b);
          const summaryMsg = b.isDraw
            ? `1v1 Fitness Battle ended in a draw (${b.player1.score} - ${b.player2.score} pts).`
            : `${b.winnerId === b.player1.userId ? b.player1.username : b.player2.username} won (${b.player1.score} vs ${b.player2.score} pts)!`;
          pushNotif(ledger, b.player1.userId, 'rivalry_completed', '1v1 Battle Complete', summaryMsg, b.id);
          pushNotif(ledger, b.player2.userId, 'rivalry_completed', '1v1 Battle Complete', summaryMsg, b.id);
          continue;
        }

        // Check silent disconnect timeout during active battle only if one player is still heartbeating
        const p1Last = Date.parse(b.player1.lastSeenAt);
        const p2Last = Date.parse(b.player2.lastSeenAt);
        const startMs = Date.parse(b.startedAt || b.createdAt);
        if (nowMs - startMs >= disconnectGraceMs) {
          const p1Stale = !Number.isNaN(p1Last) && nowMs - p1Last >= disconnectGraceMs;
          const p2Stale = !Number.isNaN(p2Last) && nowMs - p2Last >= disconnectGraceMs;
          if (p1Stale !== p2Stale) {
            const dcUserId = p1Stale ? b.player1.userId : b.player2.userId;
            const winUserId = p1Stale ? b.player2.userId : b.player1.userId;
            if (p1Stale) b.player1.connected = false;
            else b.player2.connected = false;
            b.status = 'disconnected';
            b.disconnectUserId = dcUserId;
            b.winnerId = winUserId;
            b.isDraw = false;
            b.completedAt = nowIso;
            changed = true;
            newlyCompleted.push(b);
            updatedBattles.push(b);
          }
        }
      }
    }

    return { changed, newlyCompleted, updatedBattles };
  };

  const getPlayerLiveBattle = (ledger: RivalsLedgerFile, userId: string): RivalryBattle | null =>
    ledger.battles.find(
      b =>
        (b.player1.userId === userId || b.player2.userId === userId) &&
        (b.status === 'accepted' ||
          b.status === 'ready' ||
          b.status === 'countdown' ||
          b.status === 'active')
    ) || null;

  const computeRewardOutcomeForUser = (
    battle: RivalryBattle,
    userId: string
  ): {
    eligible: boolean;
    outcome: RivalryRewardClaimInfo['outcome'];
    xpEarned: number;
    coinsEarned: number;
  } => {
    if (battle.status === 'cancelled') {
      return { eligible: false, outcome: 'cancelled', xpEarned: 0, coinsEarned: 0 };
    }
    if (battle.status === 'disconnected') {
      if (!battle.startedAt) {
        return { eligible: false, outcome: 'cancelled', xpEarned: 0, coinsEarned: 0 };
      }
      if (battle.disconnectUserId === userId) {
        return { eligible: true, outcome: 'forfeit', xpEarned: 0, coinsEarned: 0 };
      }
      return {
        eligible: true,
        outcome: 'winner',
        xpEarned: rewardConfig.winner.xp,
        coinsEarned: rewardConfig.winner.coins,
      };
    }
    if (battle.status === 'completed') {
      if (battle.isDraw) {
        return {
          eligible: true,
          outcome: 'draw',
          xpEarned: rewardConfig.draw.xp,
          coinsEarned: rewardConfig.draw.coins,
        };
      }
      if (battle.winnerId === userId) {
        return {
          eligible: true,
          outcome: 'winner',
          xpEarned: rewardConfig.winner.xp,
          coinsEarned: rewardConfig.winner.coins,
        };
      }
      return {
        eligible: true,
        outcome: 'loser',
        xpEarned: rewardConfig.loser.xp,
        coinsEarned: rewardConfig.loser.coins,
      };
    }
    return { eligible: false, outcome: 'cancelled', xpEarned: 0, coinsEarned: 0 };
  };

  const buildCandidates = (ledger: RivalsLedgerFile, viewerId: string): RivalryBattleCandidate[] => {
    const knownIds = new Set<string>(Object.keys(ledger.profiles));
    if (opts.getKnownUserIds) {
      for (const uid of opts.getKnownUserIds()) {
        if (uid && !isBotOrPlaceholderId(uid)) knownIds.add(uid);
      }
    }

    const statsByUid = new Map<string, { wins: number; losses: number; draws: number }>();
    for (const b of ledger.battles) {
      if (b.status !== 'completed' && b.status !== 'disconnected') continue;
      for (const pid of [b.player1.userId, b.player2.userId]) {
        const cur = statsByUid.get(pid) || { wins: 0, losses: 0, draws: 0 };
        if (b.isDraw) cur.draws += 1;
        else if (b.winnerId === pid) cur.wins += 1;
        else if (b.winnerId) cur.losses += 1;
        statsByUid.set(pid, cur);
      }
    }

    const result: RivalryBattleCandidate[] = [];
    for (const uid of knownIds) {
      if (uid === viewerId || isBotOrPlaceholderId(uid)) continue;
      if (isPairBlocked(ledger, viewerId, uid)) continue;

      const snap = opts.getProfileSnapshot ? opts.getProfileSnapshot(uid) : null;
      const prof = ledger.profiles[uid];
      const username = (snap?.username || snap?.characterName || prof?.username || '').trim();
      if (!username) continue;

      const st = statsByUid.get(uid) || { wins: 0, losses: 0, draws: 0 };
      result.push({
        userId: uid,
        username,
        characterClass: ((snap?.characterClass || prof?.characterClass || 'Warrior') as CharacterClass),
        level: Math.max(1, Number(snap?.level || prof?.level || 1)),
        presenceStatus: opts.getPresenceStatus ? opts.getPresenceStatus(uid, viewerId) : undefined,
        wins: st.wins,
        losses: st.losses,
        draws: st.draws,
      });
    }

    const presenceOrder: Record<string, number> = { online: 0, away: 1, dnd: 2, offline: 3 };
    return result.sort((a, b) => {
      const pa = presenceOrder[a.presenceStatus || 'offline'] ?? 3;
      const pb = presenceOrder[b.presenceStatus || 'offline'] ?? 3;
      if (pa !== pb) return pa - pb;
      return a.username.localeCompare(b.username);
    });
  };

  const buildStatePayload = (
    ledger: RivalsLedgerFile,
    userId: string
  ): RivalryArenaStateResponse => {
    const mine = ledger.battles
      .filter(b => b.player1.userId === userId || b.player2.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const liveBattle = getPlayerLiveBattle(ledger, userId);
    const recentlyFinished =
      !liveBattle
        ? mine.find(
            b =>
              (b.status === 'completed' || b.status === 'disconnected') &&
              !b.rewardClaims[userId] &&
              b.startedAt != null
          ) || null
        : null;

    const activeBattle = liveBattle || recentlyFinished;
    const activeEvents = activeBattle
      ? ledger.events.filter(e => e.battleId === activeBattle.id).slice(0, 60)
      : [];

    const incomingInvites = mine.filter(b => b.status === 'waiting' && b.player2.userId === userId);
    const outgoingInvites = mine.filter(b => b.status === 'waiting' && b.player1.userId === userId);
    const recentBattles = mine
      .filter(
        b => b.status === 'completed' || b.status === 'disconnected' || b.status === 'cancelled'
      )
      .slice(0, 25);

    let wins = 0;
    let losses = 0;
    let draws = 0;

    const history: RivalryMatchHistoryItem[] = recentBattles.map(b => {
      const isP1 = b.player1.userId === userId;
      const me = isP1 ? b.player1 : b.player2;
      const opp = isP1 ? b.player2 : b.player1;
      const claim = b.rewardClaims[userId];
      let result: RivalryMatchHistoryItem['result'];
      if (b.status === 'cancelled') {
        result = 'cancelled';
      } else if (b.isDraw) {
        result = 'draw';
        draws += 1;
      } else if (b.winnerId === userId) {
        result = 'win';
        wins += 1;
      } else if (b.status === 'disconnected' && !b.winnerId) {
        result = 'disconnected';
      } else {
        result = 'loss';
        losses += 1;
      }

      const expected = computeRewardOutcomeForUser(b, userId);
      return {
        battleId: b.id,
        matchType: b.matchType,
        opponentId: opp.userId,
        opponentName: opp.username,
        date: b.completedAt || b.startedAt || b.createdAt,
        durationSeconds: b.durationSeconds,
        playerScore: me.score,
        opponentScore: opp.score,
        result,
        xpEarned: claim ? claim.xpEarned : 0,
        coinsEarned: claim ? claim.coinsEarned : 0,
        rewardClaimed: Boolean(claim) || !expected.eligible,
      };
    });

    const queueEntry =
      ledger.queue.find(q => q.userId === userId && q.status === 'searching') || null;
    const blockedIds = ledger.blocks.filter(b => b.blockerId === userId).map(b => b.blockedId);

    return {
      serverNow: new Date(getNowMs()).toISOString(),
      rules: RIVALRY_EXERCISE_RULES,
      rewardConfig,
      queueEntry,
      activeBattle,
      activeEvents,
      incomingInvites,
      outgoingInvites,
      recentBattles,
      history,
      candidates: buildCandidates(ledger, userId),
      blockedIds,
      stats: {
        wins,
        losses,
        draws,
        ties: draws,
        activeCount: liveBattle ? 1 : 0,
        pendingIncomingCount: incomingInvites.length,
      },
    };
  };

  const registerRoutes = (app: Express) => {
    // 1. Get Rivals Arena state
    app.get('/api/rivals/state', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const queryUid = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
      if (queryUid && queryUid !== userId) {
        res.status(403).json({ success: false, error: 'Forbidden: cannot read another player state.' });
        return;
      }

      const username = typeof req.query.username === 'string' ? req.query.username : undefined;
      const characterClass =
        typeof req.query.characterClass === 'string'
          ? (req.query.characterClass as CharacterClass)
          : undefined;
      const level = req.query.level ? Number(req.query.level) : undefined;

      const { payload, newlyCompleted, updatedBattles } = await withLock(() => {
        const ledger = readLedger();
        const { changed, newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);
        ensureProfile(ledger, userId, { username, characterClass, level });
        writeLedger(ledger);
        return {
          payload: buildStatePayload(ledger, userId),
          newlyCompleted,
          updatedBattles,
        };
      });

      for (const b of updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(newlyCompleted);
      res.json({ success: true, ...payload });
    });

    // 2. Get specific battle (participant-only isolation)
    app.get('/api/rivals/battle/:battleId', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const battleId = String(req.params.battleId || '').trim();
      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { changed, newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);
        const battle = ledger.battles.find(b => b.id === battleId);
        if (changed) writeLedger(ledger);
        if (!battle) {
          return {
            status: 404,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Battle not found.' },
          };
        }
        if (battle.player1.userId !== auth.userId && battle.player2.userId !== auth.userId) {
          return {
            status: 403,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Forbidden: you are not a participant in this battle.' },
          };
        }
        const events = ledger.events.filter(e => e.battleId === battle.id).slice(0, 60);
        return {
          status: 200,
          newlyCompleted,
          updatedBattles,
          payload: {
            success: true,
            serverNow: new Date(getNowMs()).toISOString(),
            battle,
            events,
          },
        };
      });

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    });

    // 3. Challenge Friend (or registered player)
    const handleChallengeFriend = async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const body = req.body || {};
      const opponentId = String(body.opponentId || '').trim();
      if (!opponentId || isBotOrPlaceholderId(opponentId)) {
        res.status(400).json({ success: false, error: 'Valid registered opponentId is required.' });
        return;
      }
      if (opponentId === userId) {
        res.status(400).json({ success: false, error: 'You cannot challenge yourself.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);

        if (isPairBlocked(ledger, userId, opponentId)) {
          return {
            status: 403,
            newlyCompleted,
            updatedBattles,
            battle: null as RivalryBattle | null,
            payload: { success: false, error: 'Cannot challenge a blocked player.' },
          };
        }

        const callerLive = getPlayerLiveBattle(ledger, userId);
        if (callerLive) {
          return {
            status: 409,
            newlyCompleted,
            updatedBattles,
            battle: null as RivalryBattle | null,
            payload: { success: false, error: 'Complete or leave your active battle first.' },
          };
        }

        const existingInvite = ledger.battles.find(
          b =>
            b.status === 'waiting' &&
            ((b.player1.userId === userId && b.player2.userId === opponentId) ||
              (b.player1.userId === opponentId && b.player2.userId === userId))
        );
        if (existingInvite) {
          return {
            status: 409,
            newlyCompleted,
            updatedBattles,
            battle: null as RivalryBattle | null,
            payload: { success: false, error: 'A pending challenge already exists with this player.' },
          };
        }

        const p1Prof = ensureProfile(ledger, userId, {
          username: typeof body.challengerName === 'string' ? body.challengerName : undefined,
          characterClass: body.characterClass,
          level: typeof body.level === 'number' ? body.level : undefined,
        });
        const p2Prof = ensureProfile(ledger, opponentId, {
          username: typeof body.opponentName === 'string' ? body.opponentName : undefined,
        });

        const nowIso = new Date(getNowMs()).toISOString();
        const battle: RivalryBattle = {
          id: `bat-${getNowMs()}-${Math.random().toString(36).slice(2, 8)}`,
          matchType: 'challenge_friend',
          status: 'waiting',
          durationSeconds: defaultDurationSeconds,
          player1: makePlayerInfo(p1Prof, nowIso),
          player2: makePlayerInfo(p2Prof, nowIso),
          winnerId: null,
          isDraw: false,
          disconnectUserId: null,
          cancelReason: null,
          createdAt: nowIso,
          acceptedAt: null,
          countdownStartsAt: null,
          startedAt: null,
          endsAt: null,
          completedAt: null,
          rewardClaims: {},
        };

        ledger.battles.unshift(battle);
        pushNotif(
          ledger,
          opponentId,
          'rivalry_invite',
          '1v1 Fitness Battle Challenge',
          `${p1Prof.username} challenged you to a 5-minute 1v1 exercise battle!`,
          battle.id
        );
        writeLedger(ledger);

        return {
          status: 200,
          newlyCompleted,
          updatedBattles: [...updatedBattles, battle],
          battle,
          payload: {
            success: true,
            battle,
            ...buildStatePayload(ledger, userId),
          },
        };
      });

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      if (outcome.status === 200 && outcome.battle && opts.onEmitNotification) {
        await Promise.resolve(
          opts.onEmitNotification({
            userId: opponentId,
            eventKey: `rivalry_invite:${outcome.battle.id}`,
            type: 'rivalry_invite',
            title: '1v1 Fitness Battle Challenge',
            body: `${outcome.battle.player1.username} challenged you to a real-time 1v1 fitness battle!`,
          })
        ).catch(() => {});
      }
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    };

    app.post('/api/rivals/challenge-friend', handleChallengeFriend);
    app.post('/api/rivals/challenge', handleChallengeFriend);
    app.post('/api/rivals/invite', handleChallengeFriend);

    // 4. Quick Match (FIFO real players only — ZERO AI/bots)
    const handleQuickMatchJoin = async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const body = req.body || {};

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);

        const callerLive = getPlayerLiveBattle(ledger, userId);
        if (callerLive) {
          return {
            status: 409,
            newlyCompleted,
            updatedBattles,
            matchedBattle: null as RivalryBattle | null,
            payload: { success: false, error: 'Finish or leave your active battle before queuing.' },
          };
        }

        const p1Prof = ensureProfile(ledger, userId, {
          username: typeof body.username === 'string' ? body.username : undefined,
          characterClass: body.characterClass,
          level: typeof body.level === 'number' ? body.level : undefined,
        });

        const existingEntry = ledger.queue.find(q => q.userId === userId && q.status === 'searching');
        if (existingEntry) {
          writeLedger(ledger);
          return {
            status: 200,
            newlyCompleted,
            updatedBattles,
            matchedBattle: null as RivalryBattle | null,
            payload: {
              ...buildStatePayload(ledger, userId),
              success: true,
              matched: false,
              queueEntry: existingEntry,
              battle: null,
            },
          };
        }

        // Look for earliest waiting real player (non-blocked, not self, not in active battle)
        const partnerIdx = ledger.queue.findIndex(
          q =>
            q.status === 'searching' &&
            q.userId !== userId &&
            !isBotOrPlaceholderId(q.userId) &&
            !isPairBlocked(ledger, userId, q.userId) &&
            !getPlayerLiveBattle(ledger, q.userId)
        );

        const nowIso = new Date(getNowMs()).toISOString();

        if (partnerIdx >= 0) {
          const partnerEntry = ledger.queue[partnerIdx];
          const p2Prof = ensureProfile(ledger, partnerEntry.userId, {
            username: partnerEntry.username,
            characterClass: partnerEntry.characterClass,
            level: partnerEntry.level,
          });

          const battle: RivalryBattle = {
            id: `bat-${getNowMs()}-${Math.random().toString(36).slice(2, 8)}`,
            matchType: 'quick_match',
            status: 'accepted',
            durationSeconds: defaultDurationSeconds,
            player1: makePlayerInfo(p2Prof, nowIso), // First queued player is player1
            player2: makePlayerInfo(p1Prof, nowIso),
            winnerId: null,
            isDraw: false,
            disconnectUserId: null,
            cancelReason: null,
            createdAt: nowIso,
            acceptedAt: nowIso,
            countdownStartsAt: null,
            startedAt: null,
            endsAt: null,
            completedAt: null,
            rewardClaims: {},
          };

          partnerEntry.status = 'matched';
          partnerEntry.matchedBattleId = battle.id;

          // Cancel any stale waiting friend invites between these two so lobby stays clean
          for (const b of ledger.battles) {
            if (
              b.status === 'waiting' &&
              (b.player1.userId === userId ||
                b.player2.userId === userId ||
                b.player1.userId === partnerEntry.userId ||
                b.player2.userId === partnerEntry.userId)
            ) {
              b.status = 'cancelled';
              b.cancelReason = 'Superseded by Quick Match pairing.';
              b.completedAt = nowIso;
            }
          }

          ledger.battles.unshift(battle);
          pushNotif(
            ledger,
            p2Prof.userId,
            'rivalry_matched',
            'Quick Match Found!',
            `Matched against ${p1Prof.username}. Confirm readiness to begin the 1v1 battle!`,
            battle.id
          );
          pushNotif(
            ledger,
            p1Prof.userId,
            'rivalry_matched',
            'Quick Match Found!',
            `Matched against ${p2Prof.username}. Confirm readiness to begin the 1v1 battle!`,
            battle.id
          );
          writeLedger(ledger);

          return {
            status: 200,
            newlyCompleted,
            updatedBattles: [...updatedBattles, battle],
            matchedBattle: battle,
            payload: {
              ...buildStatePayload(ledger, userId),
              success: true,
              matched: true,
              battle,
              queueEntry: null,
            },
          };
        }

        const newEntry: RivalryQuickMatchEntry = {
          id: `qm-${getNowMs()}-${Math.random().toString(36).slice(2, 7)}`,
          userId,
          username: p1Prof.username,
          characterClass: p1Prof.characterClass,
          level: p1Prof.level,
          status: 'searching',
          matchedBattleId: null,
          createdAt: nowIso,
        };
        ledger.queue.push(newEntry);
        writeLedger(ledger);

        return {
          status: 200,
          newlyCompleted,
          updatedBattles,
          matchedBattle: null as RivalryBattle | null,
          payload: {
            ...buildStatePayload(ledger, userId),
            success: true,
            matched: false,
            queueEntry: newEntry,
            battle: null,
          },
        };
      });

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    };

    app.post('/api/rivals/quick-match/join', handleQuickMatchJoin);
    app.post('/api/rivals/queue/join', handleQuickMatchJoin);

    const handleQuickMatchCancel = async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;

      const { payload, newlyCompleted, updatedBattles } = await withLock(() => {
        const ledger = readLedger();
        const { newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);
        for (const q of ledger.queue) {
          if (q.userId === userId && q.status === 'searching') {
            q.status = 'cancelled';
          }
        }
        writeLedger(ledger);
        return {
          newlyCompleted,
          updatedBattles,
          payload: { success: true, ...buildStatePayload(ledger, userId) },
        };
      });

      for (const b of updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(newlyCompleted);
      res.json(payload);
    };

    app.post('/api/rivals/quick-match/cancel', handleQuickMatchCancel);
    app.post('/api/rivals/queue/cancel', handleQuickMatchCancel);

    // 5. Respond to friend challenge (accept / decline)
    app.post('/api/rivals/respond', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const body = req.body || {};
      const battleId = String(body.battleId || body.matchId || body.rivalryId || '').trim();
      const decision = body.decision === 'accept' ? 'accept' : body.decision === 'decline' ? 'decline' : null;
      if (!battleId || !decision) {
        res.status(400).json({ success: false, error: 'battleId and decision (accept|decline) are required.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);
        const battle = ledger.battles.find(b => b.id === battleId);
        if (!battle) {
          return {
            status: 404,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Challenge not found.' },
          };
        }
        if (battle.player2.userId !== userId) {
          return {
            status: 403,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Only the challenged player can respond.' },
          };
        }
        if (battle.status !== 'waiting') {
          return {
            status: 400,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: `Challenge is already ${battle.status}.` },
          };
        }

        const nowIso = new Date(getNowMs()).toISOString();
        if (decision === 'accept') {
          if (getPlayerLiveBattle(ledger, userId) || getPlayerLiveBattle(ledger, battle.player1.userId)) {
            return {
              status: 409,
              newlyCompleted,
              updatedBattles,
              payload: { success: false, error: 'One of the players is already in another live battle.' },
            };
          }
          battle.status = 'accepted';
          battle.acceptedAt = nowIso;
          battle.player1.lastSeenAt = nowIso;
          battle.player2.lastSeenAt = nowIso;
          for (const q of ledger.queue) {
            if ((q.userId === userId || q.userId === battle.player1.userId) && q.status === 'searching') {
              q.status = 'cancelled';
            }
          }
          pushNotif(
            ledger,
            battle.player1.userId,
            'rivalry_accepted',
            'Challenge Accepted!',
            `${battle.player2.username} accepted your 1v1 battle. Confirm readiness to start!`,
            battle.id
          );
        } else {
          battle.status = 'cancelled';
          battle.cancelReason = `Declined by ${battle.player2.username}.`;
          battle.completedAt = nowIso;
          pushNotif(
            ledger,
            battle.player1.userId,
            'rivalry_declined',
            'Challenge Declined',
            `${battle.player2.username} declined your 1v1 battle challenge.`,
            battle.id
          );
        }

        writeLedger(ledger);
        return {
          status: 200,
          newlyCompleted,
          updatedBattles: [...updatedBattles, battle],
          payload: {
            success: true,
            battle,
            ...buildStatePayload(ledger, userId),
          },
        };
      });

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    });

    // 6. Dual Ready Check -> Countdown -> Active
    app.post('/api/rivals/ready', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const body = req.body || {};
      const battleId = String(body.battleId || body.matchId || '').trim();
      const ready = body.ready !== false;

      if (!battleId) {
        res.status(400).json({ success: false, error: 'battleId is required.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);
        const battle = ledger.battles.find(b => b.id === battleId);
        if (!battle) {
          return {
            status: 404,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Battle not found.' },
          };
        }
        const isP1 = battle.player1.userId === userId;
        const isP2 = battle.player2.userId === userId;
        if (!isP1 && !isP2) {
          return {
            status: 403,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Forbidden: you are not a participant in this battle.' },
          };
        }
        if (battle.status !== 'accepted' && battle.status !== 'ready') {
          return {
            status: 400,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: `Cannot change ready state while battle is ${battle.status}.` },
          };
        }

        const nowMs = getNowMs();
        const nowIso = new Date(nowMs).toISOString();
        const me = isP1 ? battle.player1 : battle.player2;
        me.ready = ready;
        me.connected = true;
        me.lastSeenAt = nowIso;

        if (battle.player1.ready && battle.player2.ready) {
          const countdownMs = countdownSeconds * 1000;
          const startMs = nowMs + countdownMs;
          const endMs = startMs + battle.durationSeconds * 1000;
          battle.countdownStartsAt = nowIso;
          battle.startedAt = new Date(startMs).toISOString();
          battle.endsAt = new Date(endMs).toISOString();
          battle.status = countdownMs === 0 ? 'active' : 'countdown';
        } else if (battle.player1.ready || battle.player2.ready) {
          battle.status = 'ready';
        } else {
          battle.status = 'accepted';
        }

        writeLedger(ledger);
        return {
          status: 200,
          newlyCompleted,
          updatedBattles: [...updatedBattles, battle],
          payload: {
            success: true,
            battle,
            ...buildStatePayload(ledger, userId),
          },
        };
      });

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    });

    // 7. Submit Verified Exercise Reps (server-authoritative scoring + anti-cheat)
    app.post('/api/rivals/submit-reps', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const body = req.body || {};

      // Reject any client attempt to forge score, points, winner, or rewards
      for (const forbidden of FORBIDDEN_TAMPER_FIELDS) {
        if (body[forbidden] !== undefined) {
          res.status(400).json({
            success: false,
            error: `Tampering rejected: client cannot supply "${forbidden}".`,
          });
          return;
        }
      }

      const battleId = String(body.battleId || '').trim();
      const exerciseType = String(body.exerciseType || '').trim() as RivalryExerciseId;
      const reps = Number(body.reps);
      const verificationMode = (body.verificationMode === 'camera_pose'
        ? 'camera_pose'
        : body.verificationMode === 'self_reported'
        ? 'self_reported'
        : null) as RivalryVerificationMode | null;
      const confidence =
        typeof body.confidence === 'number' && Number.isFinite(body.confidence)
          ? Math.max(0, Math.min(1, body.confidence))
          : null;
      const clientEventId = String(body.clientEventId || '').trim();
      const clientTimestampRaw = body.clientTimestamp;

      if (!battleId) {
        res.status(400).json({ success: false, error: 'battleId is required.' });
        return;
      }
      const rule = VALID_EXERCISE_MAP.get(exerciseType);
      if (!rule) {
        res.status(400).json({ success: false, error: 'Unsupported exerciseType.' });
        return;
      }
      if (!Number.isInteger(reps) || reps < 1 || reps > rule.maxRepsPerSubmission) {
        res.status(400).json({
          success: false,
          error: `reps must be an integer between 1 and ${rule.maxRepsPerSubmission} per submission.`,
        });
        return;
      }
      if (!verificationMode) {
        res.status(400).json({
          success: false,
          error: 'verificationMode must be "camera_pose" or "self_reported".',
        });
        return;
      }
      if (verificationMode === 'camera_pose') {
        if (!rule.cameraSupported) {
          res.status(400).json({
            success: false,
            error: `Camera pose verification is not supported for ${rule.name}; submit as self_reported.`,
          });
          return;
        }
        if (confidence === null || confidence < 0.5) {
          res.status(400).json({
            success: false,
            error: 'Camera-verified submissions require pose confidence >= 0.50.',
          });
          return;
        }
      }
      if (!clientEventId || clientEventId.length < 4 || clientEventId.length > 120) {
        res.status(400).json({
          success: false,
          error: 'A unique clientEventId (4-120 chars) is required for replay protection.',
        });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { changed, newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger, userId);
        const battle = ledger.battles.find(b => b.id === battleId);
        if (!battle) {
          if (changed) writeLedger(ledger);
          return {
            status: 404,
            newlyCompleted,
            updatedBattles,
            newEvent: null as RivalryBattleEvent | null,
            payload: { success: false, error: 'Battle not found.' },
          };
        }

        const isP1 = battle.player1.userId === userId;
        const isP2 = battle.player2.userId === userId;
        if (!isP1 && !isP2) {
          if (changed) writeLedger(ledger);
          return {
            status: 403,
            newlyCompleted,
            updatedBattles,
            newEvent: null as RivalryBattleEvent | null,
            payload: { success: false, error: 'Forbidden: you cannot submit reps to another player battle.' },
          };
        }

        if (battle.status !== 'active' || !battle.startedAt || !battle.endsAt) {
          if (changed) writeLedger(ledger);
          return {
            status: 400,
            newlyCompleted,
            updatedBattles,
            newEvent: null as RivalryBattleEvent | null,
            payload: {
              success: false,
              error: `Battle is currently ${battle.status}; reps are only accepted during an active battle.`,
            },
          };
        }

        const nowMs = getNowMs();
        const startMs = Date.parse(battle.startedAt);
        const endMs = Date.parse(battle.endsAt);

        if (clientTimestampRaw !== undefined && clientTimestampRaw !== null) {
          const tsMs =
            typeof clientTimestampRaw === 'number'
              ? clientTimestampRaw
              : Date.parse(String(clientTimestampRaw));
          if (Number.isNaN(tsMs) || tsMs < startMs - 1000 || tsMs > endMs || tsMs > nowMs + 5000) {
            return {
              status: 400,
              newlyCompleted,
              updatedBattles,
              newEvent: null as RivalryBattleEvent | null,
              payload: {
                success: false,
                error: 'Invalid submission timestamp: outside active battle window.',
              },
            };
          }
        }

        // Duplicate / replay prevention
        const duplicate = ledger.events.find(
          e => e.battleId === battle.id && e.userId === userId && e.clientEventId === clientEventId
        );
        if (duplicate) {
          return {
            status: 409,
            newlyCompleted,
            updatedBattles,
            newEvent: null as RivalryBattleEvent | null,
            payload: {
              success: false,
              duplicate: true,
              error: 'Duplicate submission ignored.',
            },
          };
        }

        // Physical cadence & rolling 60s rate limit enforcement
        const myEvents = ledger.events.filter(
          e => e.battleId === battle.id && e.userId === userId
        );
        const lastEvent = myEvents[0]; // newest first
        const refMs = lastEvent ? Date.parse(lastEvent.recordedAt) : startMs;
        const requiredElapsedMs = Math.floor(rule.minMsPerRep * reps * 0.7);
        if (!Number.isNaN(refMs) && nowMs - refMs < requiredElapsedMs) {
          return {
            status: 429,
            newlyCompleted,
            updatedBattles,
            newEvent: null as RivalryBattleEvent | null,
            payload: {
              success: false,
              error: `Cadence limit exceeded: wait at least ${requiredElapsedMs}ms before logging ${reps} ${rule.name}.`,
            },
          };
        }

        const oneMinCutoff = nowMs - 60_000;
        const recentExerciseReps = myEvents
          .filter(
            e =>
              e.exerciseType === rule.id &&
              Date.parse(e.recordedAt) >= oneMinCutoff
          )
          .reduce((sum, e) => sum + e.reps, 0);

        if (recentExerciseReps + reps > rule.maxRepsPerMin) {
          return {
            status: 429,
            newlyCompleted,
            updatedBattles,
            newEvent: null as RivalryBattleEvent | null,
            payload: {
              success: false,
              error: `Rate limit exceeded: max ${rule.maxRepsPerMin} ${rule.name} per minute.`,
            },
          };
        }

        const pointsAwarded = reps * rule.pointsPerRep;
        const nowIso = new Date(nowMs).toISOString();
        const me = isP1 ? battle.player1 : battle.player2;
        me.score += pointsAwarded;
        me.totalReps += reps;
        me.currentExercise = rule.id;
        me.exerciseCounts[rule.id] = (me.exerciseCounts[rule.id] || 0) + reps;
        me.connected = true;
        me.lastSeenAt = nowIso;

        const newEvent: RivalryBattleEvent = {
          id: `rev-${nowMs}-${Math.random().toString(36).slice(2, 8)}`,
          battleId: battle.id,
          userId,
          username: me.username,
          exerciseType: rule.id,
          exerciseName: rule.name,
          reps,
          pointsAwarded,
          verificationMode,
          confidence,
          clientEventId,
          recordedAt: nowIso,
        };
        ledger.events.unshift(newEvent);
        writeLedger(ledger);

        return {
          status: 200,
          newlyCompleted,
          updatedBattles: [...updatedBattles, battle],
          newEvent,
          payload: {
            success: true,
            event: newEvent,
            battle,
            ...buildStatePayload(ledger, userId),
          },
        };
      });

      for (const b of outcome.updatedBattles) {
        broadcastBattle(b, outcome.newEvent && b.id === outcome.newEvent.battleId ? outcome.newEvent : undefined);
      }
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    });

    // 8. Heartbeat & Current Exercise Sync
    app.post('/api/rivals/heartbeat', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const body = req.body || {};
      const battleId = String(body.battleId || '').trim();
      const exerciseRaw = typeof body.currentExercise === 'string' ? body.currentExercise.trim() : '';
      const validExercise = VALID_EXERCISE_MAP.has(exerciseRaw as RivalryExerciseId)
        ? (exerciseRaw as RivalryExerciseId)
        : null;

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { changed, newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger, userId);
        let battleChanged = changed;

        if (battleId) {
          const battle = ledger.battles.find(b => b.id === battleId);
          if (battle && (battle.player1.userId === userId || battle.player2.userId === userId)) {
            const me = battle.player1.userId === userId ? battle.player1 : battle.player2;
            const nowIso = new Date(getNowMs()).toISOString();
            me.lastSeenAt = nowIso;
            me.connected = true;
            if (validExercise && me.currentExercise !== validExercise) {
              me.currentExercise = validExercise;
              battleChanged = true;
              if (!updatedBattles.includes(battle)) updatedBattles.push(battle);
            }
          }
        }

        if (battleChanged) writeLedger(ledger);
        return {
          newlyCompleted,
          updatedBattles,
          payload: { success: true, ...buildStatePayload(ledger, userId) },
        };
      });

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.json(outcome.payload);
    });

    // 9. Disconnect / Forfeit Battle
    app.post('/api/rivals/disconnect', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const battleId = String(req.body?.battleId || req.body?.matchId || '').trim();
      if (!battleId) {
        res.status(400).json({ success: false, error: 'battleId is required.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);
        const battle = ledger.battles.find(b => b.id === battleId);
        if (!battle) {
          return {
            status: 404,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Battle not found.' },
          };
        }
        const isP1 = battle.player1.userId === userId;
        const isP2 = battle.player2.userId === userId;
        if (!isP1 && !isP2) {
          return {
            status: 403,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Forbidden: you are not a participant.' },
          };
        }
        if (
          battle.status === 'completed' ||
          battle.status === 'cancelled' ||
          battle.status === 'disconnected'
        ) {
          writeLedger(ledger);
          return {
            status: 200,
            newlyCompleted,
            updatedBattles,
            payload: { success: true, battle, ...buildStatePayload(ledger, userId) },
          };
        }

        const nowIso = new Date(getNowMs()).toISOString();
        const me = isP1 ? battle.player1 : battle.player2;
        const peer = isP1 ? battle.player2 : battle.player1;
        me.connected = false;
        battle.disconnectUserId = userId;
        battle.completedAt = nowIso;

        if (battle.status === 'active') {
          battle.status = 'disconnected';
          battle.winnerId = peer.userId;
          battle.isDraw = false;
          newlyCompleted.push(battle);
          pushNotif(
            ledger,
            peer.userId,
            'rivalry_completed',
            'Opponent Disconnected',
            `${me.username} disconnected from the battle. Victory awarded to you!`,
            battle.id
          );
        } else {
          // Pre-start disconnect cancels cleanly with zero penalties or rewards
          battle.status = 'cancelled';
          battle.cancelReason = `${me.username} left before battle start.`;
          battle.winnerId = null;
          battle.isDraw = false;
        }

        writeLedger(ledger);
        return {
          status: 200,
          newlyCompleted,
          updatedBattles: [...updatedBattles, battle],
          payload: { success: true, battle, ...buildStatePayload(ledger, userId) },
        };
      });

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    });

    // 10. Cancel Invite or Pre-Start Match
    app.post('/api/rivals/cancel', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const battleId = String(req.body?.battleId || req.body?.matchId || req.body?.rivalryId || '').trim();
      if (!battleId) {
        res.status(400).json({ success: false, error: 'battleId is required.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);
        const battle = ledger.battles.find(b => b.id === battleId);
        if (!battle) {
          return {
            status: 404,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Battle not found.' },
          };
        }
        if (battle.player1.userId !== userId && battle.player2.userId !== userId) {
          return {
            status: 403,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Forbidden.' },
          };
        }
        if (battle.status === 'active') {
          return {
            status: 400,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: 'Active battle cannot be cancelled; use /disconnect to forfeit.' },
          };
        }
        if (battle.status !== 'waiting' && battle.status !== 'accepted' && battle.status !== 'ready' && battle.status !== 'countdown') {
          return {
            status: 400,
            newlyCompleted,
            updatedBattles,
            payload: { success: false, error: `Battle is already ${battle.status}.` },
          };
        }

        battle.status = 'cancelled';
        battle.cancelReason = `Cancelled by ${battle.player1.userId === userId ? battle.player1.username : battle.player2.username}.`;
        battle.completedAt = new Date(getNowMs()).toISOString();
        writeLedger(ledger);
        return {
          status: 200,
          newlyCompleted,
          updatedBattles: [...updatedBattles, battle],
          payload: { success: true, battle, ...buildStatePayload(ledger, userId) },
        };
      });

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    });

    // 11. Idempotent Reward Claim (once per player per completed/disconnected battle)
    app.post('/api/rivals/claim-reward', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const battleId = String(req.body?.battleId || '').trim();
      if (!battleId) {
        res.status(400).json({ success: false, error: 'battleId is required.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const { newlyCompleted, updatedBattles } = advanceTimedTransitions(ledger);
        const battle = ledger.battles.find(b => b.id === battleId);
        if (!battle) {
          return {
            status: 404,
            newlyCompleted,
            updatedBattles,
            claim: null as RivalryRewardClaimInfo | null,
            payload: { success: false, error: 'Battle not found.' },
          };
        }
        if (battle.player1.userId !== userId && battle.player2.userId !== userId) {
          return {
            status: 403,
            newlyCompleted,
            updatedBattles,
            claim: null as RivalryRewardClaimInfo | null,
            payload: { success: false, error: 'Forbidden: you are not a participant in this battle.' },
          };
        }
        if (battle.rewardClaims[userId]) {
          return {
            status: 409,
            newlyCompleted,
            updatedBattles,
            claim: null as RivalryRewardClaimInfo | null,
            payload: {
              success: false,
              alreadyClaimed: true,
              error: 'Reward has already been claimed for this battle.',
              rewardClaim: battle.rewardClaims[userId],
            },
          };
        }

        const evalOutcome = computeRewardOutcomeForUser(battle, userId);
        if (!evalOutcome.eligible) {
          return {
            status: 400,
            newlyCompleted,
            updatedBattles,
            claim: null as RivalryRewardClaimInfo | null,
            payload: {
              success: false,
              error: `Battle status "${battle.status}" is not eligible for reward claim.`,
            },
          };
        }

        const claim: RivalryRewardClaimInfo = {
          userId,
          outcome: evalOutcome.outcome,
          xpEarned: evalOutcome.xpEarned,
          coinsEarned: evalOutcome.coinsEarned,
          claimedAt: new Date(getNowMs()).toISOString(),
        };
        battle.rewardClaims[userId] = claim;
        writeLedger(ledger);

        return {
          status: 200,
          newlyCompleted,
          updatedBattles: [...updatedBattles, battle],
          claim,
          payload: {
            success: true,
            rewardClaim: claim,
            battle,
            ...buildStatePayload(ledger, userId),
          },
        };
      });

      if (outcome.status === 200 && outcome.claim && outcome.claim.coinsEarned > 0 && opts.creditGold) {
        await opts
          .creditGold(
            userId,
            outcome.claim.coinsEarned,
            '1v1 Rivals Battle',
            `rivalry_battle:${battleId}:${userId}`
          )
          .catch(() => {});
      }

      for (const b of outcome.updatedBattles) broadcastBattle(b);
      await notifyCompletedBattles(outcome.newlyCompleted);
      res.status(outcome.status).json(outcome.payload);
    });

    // 12. Block / Unblock player
    app.post('/api/rivals/block', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }
      const userId = auth.userId;
      const targetUserId = String(req.body?.targetUserId || '').trim();
      const unblock = Boolean(req.body?.unblock);

      if (!targetUserId || targetUserId === userId) {
        res.status(400).json({ success: false, error: 'Invalid target user.' });
        return;
      }

      const { payload, updatedBattles } = await withLock(() => {
        const ledger = readLedger();
        const { updatedBattles } = advanceTimedTransitions(ledger);
        if (unblock) {
          ledger.blocks = ledger.blocks.filter(
            b => !(b.blockerId === userId && b.blockedId === targetUserId)
          );
        } else {
          if (!ledger.blocks.some(b => b.blockerId === userId && b.blockedId === targetUserId)) {
            ledger.blocks.push({
              blockerId: userId,
              blockedId: targetUserId,
              createdAt: new Date(getNowMs()).toISOString(),
            });
          }
          const nowIso = new Date(getNowMs()).toISOString();
          for (const b of ledger.battles) {
            if (
              (b.status === 'waiting' || b.status === 'accepted' || b.status === 'ready') &&
              ((b.player1.userId === userId && b.player2.userId === targetUserId) ||
                (b.player1.userId === targetUserId && b.player2.userId === userId))
            ) {
              b.status = 'cancelled';
              b.cancelReason = 'Player blocked.';
              b.completedAt = nowIso;
              updatedBattles.push(b);
            }
          }
        }
        writeLedger(ledger);
        return { updatedBattles, payload: { success: true, ...buildStatePayload(ledger, userId) } };
      });

      for (const b of updatedBattles) broadcastBattle(b);
      res.json(payload);
    });
  };

  // Compatibility no-op for ecosystemDispatcher.ts (battles only score from real-time battle rep submissions)
  const applyVerifiedRivalScore = async (_params: {
    userId: string;
    activityType: SkillActivityType;
    idempotencyKey: string;
    metadata?: Record<string, any>;
    timezone?: string;
  }): Promise<RivalScoreUpdateResult> => ({
    updatedCount: 0,
    pointsAwardedTotal: 0,
    resolvedRivalries: [],
    resolvedMatches: [],
  });

  return {
    registerRoutes,
    applyVerifiedRivalScore,
  };
}
