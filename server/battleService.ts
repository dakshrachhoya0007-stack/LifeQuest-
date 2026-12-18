import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import {
  resolveVerifiedCaller,
  resolveVerifiedSuperAdmin,
  type SuperAdminTokenVerifier,
} from './authGuard.ts';
import { verifyAetherVisionProof, verifyLiveMotionTelemetry } from './aetherVisionProof.ts';
import {
  ARENA_DIVISIONS,
  ARENA_EXERCISE_TEMPLATES,
  ARENA_MAX_MATCH_DURATION_SECONDS,
  BATTLE_COUNTRY_MAP,
  BATTLE_REWARDS_CATALOG,
  COMPETITIVE_RANK_TIERS,
  GUILD_WAR_FORMAT_PRESETS,
  RANKED_SEASON_DURATION_DAYS,
  RANKED_SEASON_REWARDS,
  getCompetitiveRankDef,
  getCompetitiveRankIndex,
  getCountryByCode,
  resolveArenaDivision,
  resolveCompetitiveRank,
} from '../src/data/battleData.ts';
import { TERRITORY_BLUEPRINTS } from '../src/data/expansionData.ts';
import type {
  ArenaDivision,
  ArenaExerciseTemplate,
  ArenaLadderEntry,
  ArenaMatchParticipant,
  ArenaMatchRecord,
  ArenaMode,
  ArenaOpponentCandidate,
  ArenaQueueTicket,
  ArenaQueueType,
  ArenaTeamSide,
  BattleAdminAuditEntry,
  BattleCoinTransaction,
  BattleCompetitiveAccountStatus,
  BattleEconomyState,
  BattleMatchDispute,
  BattleOverviewResponse,
  BattleRankedStanding,
  BattleSeasonHistoryEntry,
  BattleSuspiciousReview,
  CharacterClass,
  CompetitiveRankTier,
  CountryTournament,
  CountryTournamentStage,
  CountryTournamentTier,
  GuildRankedStanding,
  GuildWarFormat,
  GuildWarRecord,
  GuildWarRuleConfig,
  PresenceStatus,
  RankedCategory,
  RankedLeaderboardEntry,
  RankedPointTransaction,
  RankedSeasonInfo,
  SuperadminBattleOverviewResponse,
} from '../src/types/game.ts';

interface BattleWalletRecord {
  userId: string;
  battleCoins: number;
  lifetimeEarned: number;
  ownedRewardIds: string[];
  equippedVictoryAnimationId: string | null;
  equippedArenaSkinId: string | null;
  equippedGuildBannerId: string | null;
  equippedCountryBadgeId: string | null;
  updatedAt: string;
}

interface BattleCompetitionConfig {
  seasonNumber: number;
  seasonName: string;
  seasonStartsAt: string;
  seasonEndsAt: string;
  arenaDefaultCoinsWinner: number;
  arenaDefaultCoinsLoser: number;
  maxArenaDurationSeconds: number;
  guildWarDailyContributionCap: number;
  rivalWarCooldownHours: number;
}

interface BattleLedgerFile {
  version: number;
  config: BattleCompetitionConfig;
  userCountries: Record<string, { code: string; name: string; updatedAt: string }>;
  tournaments: CountryTournament[];
  guildWars: GuildWarRecord[];
  arenaLadders: Record<string, ArenaLadderEntry>; // key: `${seasonNumber}:${mode}:${userId}`
  guildRankedStandings: Record<string, GuildRankedStanding>; // key: `${seasonNumber}:${guildId}`
  rankedTransactions: RankedPointTransaction[];
  seasonHistory: BattleSeasonHistoryEntry[];
  arenaQueue: ArenaQueueTicket[];
  arenaMatches: ArenaMatchRecord[];
  wallets: Record<string, BattleWalletRecord>;
  coinTransactions: BattleCoinTransaction[];
  usedIdempotencyKeys: Record<string, string>;
  suspiciousQueue: BattleSuspiciousReview[];
  disputes: BattleMatchDispute[];
  suspensions: Record<string, BattleCompetitiveAccountStatus>;
  auditLogs: BattleAdminAuditEntry[];
}

export interface CreateBattleServiceOptions {
  nowProvider?: () => number;
  broadcastDomainEvent?: (eventType: string, payload: unknown, targetUserIds?: string[]) => void;
  getKnownUserIds?: () => string[];
  getPresenceStatus?: (targetUserId: string, viewerId: string | null) => PresenceStatus;
  getAvatarUrl?: (userId: string) => string | null;
  getProfileSnapshot?: (userId: string) => {
    id: string;
    username?: string;
    characterName?: string;
    characterClass?: string;
    avatarUrl?: string | null;
    level?: number;
    guild?: Record<string, any> | null;
    friendIds?: string[];
    blockedIds?: string[];
  } | null;
  grantDirectCosmetic?: (params: {
    userId: string;
    cosmeticId: string;
    sourceRef: string;
  }) => Promise<unknown>;
  grantDirectTitle?: (params: {
    userId: string;
    titleId: string;
    sourceRef: string;
  }) => Promise<unknown>;
  onEmitNotification?: (params: {
    userId: string;
    eventKey: string;
    type: string;
    title: string;
    body: string;
    actionTab?: string;
  }) => Promise<void> | void;
  verifySuperAdminToken?: SuperAdminTokenVerifier;
}

const VALID_MODES: ArenaMode[] = ['1v1', '2v2', '4v4'];
const VALID_TOURNAMENT_STAGES: CountryTournamentStage[] = [
  'registration',
  'qualification',
  'group_stage',
  'knockout',
  'finals',
  'completed',
];
const FORBIDDEN_TAMPER_FIELDS = new Set([
  'score',
  'points',
  'pointsAwarded',
  'alphaScore',
  'bravoScore',
  'winnerId',
  'winnerTeam',
  'battleCoinsEarned',
  'ratingDelta',
  'division',
]);

const DIVISION_ORDER: ArenaDivision[] = ARENA_DIVISIONS.map(d => d.division);

function divisionRankIndex(div: ArenaDivision): number {
  const idx = DIVISION_ORDER.indexOf(div);
  return idx >= 0 ? idx : 0;
}

function teamSizeForMode(mode: ArenaMode): number {
  if (mode === '2v2') return 2;
  if (mode === '4v4') return 4;
  return 1;
}

function isBotOrPlaceholderId(userId: string): boolean {
  const lower = userId.trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.startsWith('bot-') ||
    lower.startsWith('ai-') ||
    lower.includes('sentinel') ||
    lower.includes('simulated')
  );
}

function createInitialTournaments(nowMs: number, seasonNumber: number): CountryTournament[] {
  const nowIso = new Date(nowMs).toISOString();
  const in3Days = new Date(nowMs + 3 * 24 * 60 * 60 * 1000).toISOString();
  const in7Days = new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString();
  const in14Days = new Date(nowMs + 14 * 24 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'tourney_s1_world_championship',
      title: 'Season 1 World Nations Cup',
      subtitle: 'Global country-vs-country verified fitness championship.',
      tier: 'world',
      continentFilter: null,
      allowedCountries: [],
      stage: 'registration',
      status: 'active',
      seasonNumber,
      startsAt: nowIso,
      endsAt: in14Days,
      registrationClosesAt: in7Days,
      minLevel: 1,
      rewardBattleCoins: 500,
      rewardTitleName: 'National Vanguard',
      participants: [],
      countryScores: [],
      winnerCountryCode: null,
      winnerCountryName: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tourney_s1_weekly_clash',
      title: 'Weekly International Sprint Clash',
      subtitle: '7-day high-cadence global nations sprint.',
      tier: 'weekly',
      continentFilter: null,
      allowedCountries: [],
      stage: 'qualification',
      status: 'active',
      seasonNumber,
      startsAt: nowIso,
      endsAt: in7Days,
      registrationClosesAt: in3Days,
      minLevel: 1,
      rewardBattleCoins: 250,
      rewardTitleName: null,
      participants: [],
      countryScores: [],
      winnerCountryCode: null,
      winnerCountryName: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tourney_s1_asia_cup',
      title: 'Asia-Pacific Continental Series',
      subtitle: 'Regional qualifier for Asia-Pacific national squads.',
      tier: 'continental',
      continentFilter: 'Asia',
      allowedCountries: [],
      stage: 'registration',
      status: 'scheduled',
      seasonNumber,
      startsAt: in3Days,
      endsAt: in14Days,
      registrationClosesAt: in7Days,
      minLevel: 1,
      rewardBattleCoins: 350,
      rewardTitleName: null,
      participants: [],
      countryScores: [],
      winnerCountryCode: null,
      winnerCountryName: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function createBattleService(rootDir: string, opts: CreateBattleServiceOptions = {}) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_battle_system.json');
  const getNowMs = () => (opts.nowProvider ? opts.nowProvider() : Date.now());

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

  const defaultConfig = (): BattleCompetitionConfig => {
    const nowMs = getNowMs();
    const endsMs = nowMs + RANKED_SEASON_DURATION_DAYS * 24 * 60 * 60 * 1000;
    return {
      seasonNumber: 1,
      seasonName: 'Season 1: Kinetic Vanguard',
      seasonStartsAt: new Date(nowMs).toISOString(),
      seasonEndsAt: new Date(endsMs).toISOString(),
      arenaDefaultCoinsWinner: 40,
      arenaDefaultCoinsLoser: 15,
      maxArenaDurationSeconds: ARENA_MAX_MATCH_DURATION_SECONDS,
      guildWarDailyContributionCap: 400,
      rivalWarCooldownHours: 48,
    };
  };

  const readLedger = (): BattleLedgerFile => {
    const nowMs = getNowMs();
    const fallbackCfg = defaultConfig();
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const raw = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (raw && typeof raw === 'object') {
          return {
            version: Number(raw.version || 1),
            config: { ...fallbackCfg, ...(raw.config || {}) },
            userCountries: raw.userCountries && typeof raw.userCountries === 'object' ? raw.userCountries : {},
            tournaments: Array.isArray(raw.tournaments) ? raw.tournaments : createInitialTournaments(nowMs, 1),
            guildWars: Array.isArray(raw.guildWars) ? raw.guildWars : [],
            arenaLadders: raw.arenaLadders && typeof raw.arenaLadders === 'object' ? raw.arenaLadders : {},
            guildRankedStandings:
              raw.guildRankedStandings && typeof raw.guildRankedStandings === 'object'
                ? raw.guildRankedStandings
                : {},
            rankedTransactions: Array.isArray(raw.rankedTransactions) ? raw.rankedTransactions : [],
            seasonHistory: Array.isArray(raw.seasonHistory) ? raw.seasonHistory : [],
            arenaQueue: Array.isArray(raw.arenaQueue) ? raw.arenaQueue : [],
            arenaMatches: Array.isArray(raw.arenaMatches) ? raw.arenaMatches : [],
            wallets: raw.wallets && typeof raw.wallets === 'object' ? raw.wallets : {},
            coinTransactions: Array.isArray(raw.coinTransactions) ? raw.coinTransactions : [],
            usedIdempotencyKeys:
              raw.usedIdempotencyKeys && typeof raw.usedIdempotencyKeys === 'object'
                ? raw.usedIdempotencyKeys
                : {},
            suspiciousQueue: Array.isArray(raw.suspiciousQueue) ? raw.suspiciousQueue : [],
            disputes: Array.isArray(raw.disputes) ? raw.disputes : [],
            suspensions: raw.suspensions && typeof raw.suspensions === 'object' ? raw.suspensions : {},
            auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
          };
        }
      }
    } catch {
      // ignore corrupted read and reinitialize cleanly
    }

    return {
      version: 1,
      config: fallbackCfg,
      userCountries: {},
      tournaments: createInitialTournaments(nowMs, fallbackCfg.seasonNumber),
      guildWars: [],
      arenaLadders: {},
      guildRankedStandings: {},
      rankedTransactions: [],
      seasonHistory: [],
      arenaQueue: [],
      arenaMatches: [],
      wallets: {},
      coinTransactions: [],
      usedIdempotencyKeys: {},
      suspiciousQueue: [],
      disputes: [],
      suspensions: {},
      auditLogs: [],
    };
  };

  const writeLedger = (ledger: BattleLedgerFile) => {
    const tmp = `${LEDGER_PATH}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2), 'utf8');
    fs.renameSync(tmp, LEDGER_PATH);
  };

  const resolveUserSnapshot = (userId: string) => {
    const snap = opts.getProfileSnapshot ? opts.getProfileSnapshot(userId) : null;
    const username =
      (snap?.username && String(snap.username).trim()) ||
      (snap?.characterName && String(snap.characterName).trim()) ||
      `Athlete_${userId.slice(0, 6)}`;
    const characterClass = ((snap?.characterClass as CharacterClass) || 'Warrior') as CharacterClass;
    const level = Math.max(1, Number(snap?.level || 1));
    const avatarUrl =
      (snap?.avatarUrl && String(snap.avatarUrl).trim()) ||
      (opts.getAvatarUrl ? opts.getAvatarUrl(userId) : null) ||
      null;
    const guild = snap?.guild && typeof snap.guild === 'object' ? snap.guild : null;
    const friendIds = Array.isArray(snap?.friendIds) ? snap!.friendIds.map(String) : [];
    const blockedIds = Array.isArray(snap?.blockedIds) ? snap!.blockedIds.map(String) : [];
    return { username, characterClass, level, avatarUrl, guild, friendIds, blockedIds };
  };

  const ensureWallet = (ledger: BattleLedgerFile, userId: string): BattleWalletRecord => {
    if (!ledger.wallets[userId]) {
      ledger.wallets[userId] = {
        userId,
        battleCoins: 0,
        lifetimeEarned: 0,
        ownedRewardIds: [],
        equippedVictoryAnimationId: null,
        equippedArenaSkinId: null,
        equippedGuildBannerId: null,
        equippedCountryBadgeId: null,
        updatedAt: new Date(getNowMs()).toISOString(),
      };
    }
    return ledger.wallets[userId];
  };

  const applyBattleCoinDelta = (
    ledger: BattleLedgerFile,
    params: {
      userId: string;
      delta: number;
      source: string;
      referenceId?: string | null;
      idempotencyKey?: string;
    }
  ): { ok: boolean; balance: number; duplicate?: boolean; error?: string } => {
    if (params.idempotencyKey && ledger.usedIdempotencyKeys[params.idempotencyKey]) {
      const w = ensureWallet(ledger, params.userId);
      return { ok: true, balance: w.battleCoins, duplicate: true };
    }
    const wallet = ensureWallet(ledger, params.userId);
    const nextBalance = wallet.battleCoins + Math.round(params.delta);
    if (nextBalance < 0) {
      return { ok: false, balance: wallet.battleCoins, error: 'Insufficient Battle Coins.' };
    }
    wallet.battleCoins = nextBalance;
    if (params.delta > 0) {
      wallet.lifetimeEarned += Math.round(params.delta);
    }
    wallet.updatedAt = new Date(getNowMs()).toISOString();

    ledger.coinTransactions.unshift({
      id: `btx_${crypto.randomUUID()}`,
      userId: params.userId,
      delta: Math.round(params.delta),
      source: params.source,
      referenceId: params.referenceId ?? null,
      createdAt: wallet.updatedAt,
    });
    if (ledger.coinTransactions.length > 2000) {
      ledger.coinTransactions = ledger.coinTransactions.slice(0, 2000);
    }
    if (params.idempotencyKey) {
      ledger.usedIdempotencyKeys[params.idempotencyKey] = wallet.updatedAt;
    }
    return { ok: true, balance: wallet.battleCoins };
  };

  const modeToRankedCategory = (mode: ArenaMode): RankedCategory => {
    if (mode === '2v2') return 'team_2v2';
    if (mode === '4v4') return 'team_4v4';
    return 'solo_1v1';
  };

  const ensureArenaLadder = (
    ledger: BattleLedgerFile,
    userId: string,
    mode: ArenaMode,
    seasonNumber: number
  ): ArenaLadderEntry => {
    const key = `${seasonNumber}:${mode}:${userId}`;
    const snap = resolveUserSnapshot(userId);
    const country = ledger.userCountries[userId]?.code ?? null;
    if (!ledger.arenaLadders[key]) {
      const initialRank = resolveCompetitiveRank(0);
      ledger.arenaLadders[key] = {
        userId,
        username: snap.username,
        avatarUrl: snap.avatarUrl,
        characterClass: snap.characterClass,
        level: snap.level,
        countryCode: country,
        mode,
        seasonNumber,
        rating: 1000,
        peakRating: 1000,
        division: resolveArenaDivision(1000),
        battlePoints: 0,
        peakBattlePoints: 0,
        rankTier: initialRank.tier,
        peakRankTier: initialRank.tier,
        wins: 0,
        losses: 0,
        draws: 0,
        currentWinStreak: 0,
        bestWinStreak: 0,
        protectionMatchesRemaining: 0,
        calibrationMatchesPlayed: 0,
        updatedAt: new Date(getNowMs()).toISOString(),
      };
    } else {
      const cur = ledger.arenaLadders[key];
      cur.username = snap.username;
      cur.avatarUrl = snap.avatarUrl;
      cur.characterClass = snap.characterClass;
      cur.level = snap.level;
      cur.countryCode = country;
      if (typeof cur.battlePoints !== 'number' || !Number.isFinite(cur.battlePoints)) {
        cur.battlePoints = 0;
      }
      if (typeof cur.peakBattlePoints !== 'number' || !Number.isFinite(cur.peakBattlePoints)) {
        cur.peakBattlePoints = cur.battlePoints;
      }
      cur.rankTier = cur.rankTier || resolveCompetitiveRank(cur.battlePoints).tier;
      cur.peakRankTier = cur.peakRankTier || resolveCompetitiveRank(cur.peakBattlePoints).tier;
    }
    return ledger.arenaLadders[key];
  };

  const ensureGuildRankedStanding = (
    ledger: BattleLedgerFile,
    params: {
      guildId: string;
      guildName: string;
      guildTag?: string;
      countryCode?: string | null;
      seasonNumber?: number;
    }
  ): GuildRankedStanding => {
    const season = params.seasonNumber ?? ledger.config.seasonNumber;
    const key = `${season}:${params.guildId}`;
    if (!ledger.guildRankedStandings[key]) {
      const initial = resolveCompetitiveRank(0);
      ledger.guildRankedStandings[key] = {
        category: 'guild',
        seasonNumber: season,
        guildId: params.guildId,
        guildName: params.guildName,
        guildTag: params.guildTag || 'GLD',
        countryCode: params.countryCode ?? null,
        battlePoints: 0,
        peakBattlePoints: 0,
        rankTier: initial.tier,
        peakRankTier: initial.tier,
        wins: 0,
        losses: 0,
        draws: 0,
        winRate: 0,
        currentWinStreak: 0,
        bestWinStreak: 0,
        totalWarPoints: 0,
        contributorCount: 0,
        topContributors: [],
        updatedAt: new Date(getNowMs()).toISOString(),
      };
    } else {
      const cur = ledger.guildRankedStandings[key];
      if (params.guildName) cur.guildName = params.guildName;
      if (params.guildTag) cur.guildTag = params.guildTag;
      if (params.countryCode && !cur.countryCode) cur.countryCode = params.countryCode;
    }
    return ledger.guildRankedStandings[key];
  };

  const toRankedStanding = (entry: ArenaLadderEntry): BattleRankedStanding => {
    const bp = Math.max(0, Math.round(entry.battlePoints ?? 0));
    const peakBp = Math.max(bp, Math.round(entry.peakBattlePoints ?? bp));
    const total = entry.wins + entry.losses + entry.draws;
    const snap = resolveUserSnapshot(entry.userId);
    return {
      category: modeToRankedCategory(entry.mode),
      seasonNumber: entry.seasonNumber,
      userId: entry.userId,
      username: snap.username,
      avatarUrl: snap.avatarUrl ?? entry.avatarUrl ?? null,
      countryCode: entry.countryCode,
      level: snap.level,
      battlePoints: bp,
      peakBattlePoints: peakBp,
      rankTier: entry.rankTier || resolveCompetitiveRank(bp).tier,
      peakRankTier: entry.peakRankTier || resolveCompetitiveRank(peakBp).tier,
      wins: entry.wins,
      losses: entry.losses,
      draws: entry.draws,
      winRate: total > 0 ? Math.round((entry.wins / total) * 100) : 0,
      currentWinStreak: entry.currentWinStreak,
      bestWinStreak: entry.bestWinStreak,
      protectionMatchesRemaining: entry.protectionMatchesRemaining,
      updatedAt: entry.updatedAt,
    };
  };

  const refreshGuildContributorProjection = (
    ledger: BattleLedgerFile,
    guildId: string,
    guildName: string,
    guildTag: string,
    countryCode?: string | null
  ) => {
    const season = ledger.config.seasonNumber;
    const standing = ensureGuildRankedStanding(ledger, {
      guildId,
      guildName,
      guildTag,
      countryCode,
      seasonNumber: season,
    });
    const contribMap = new Map<string, { userId: string; username: string; points: number }>();
    let totalWarPts = 0;
    for (const w of ledger.guildWars) {
      if (w.status !== 'active' && w.status !== 'completed') continue;
      for (const c of w.contributions) {
        if (c.guildId !== guildId || c.points <= 0) continue;
        totalWarPts += c.points;
        const prev = contribMap.get(c.userId) || {
          userId: c.userId,
          username: c.username,
          points: 0,
        };
        prev.points += c.points;
        contribMap.set(c.userId, prev);
      }
    }
    standing.totalWarPoints = totalWarPts;
    standing.contributorCount = contribMap.size;
    standing.topContributors = Array.from(contribMap.values())
      .sort((a, b) => b.points - a.points)
      .slice(0, 10)
      .map(c => ({
        ...c,
        avatarUrl: resolveUserSnapshot(c.userId).avatarUrl,
      }));
    standing.updatedAt = new Date(getNowMs()).toISOString();
  };

  const recordRankedTransaction = (
    ledger: BattleLedgerFile,
    tx: Omit<RankedPointTransaction, 'id' | 'createdAt'> & { userId?: string; guildId?: string }
  ) => {
    ledger.rankedTransactions.unshift({
      id: `rtx_${crypto.randomUUID()}`,
      seasonNumber: tx.seasonNumber,
      category: tx.category,
      matchOrWarId: tx.matchOrWarId,
      outcome: tx.outcome,
      baseDelta: tx.baseDelta,
      performanceBonus: tx.performanceBonus,
      fairPlayBonus: tx.fairPlayBonus,
      totalDelta: tx.totalDelta,
      pointsBefore: tx.pointsBefore,
      pointsAfter: tx.pointsAfter,
      rankBefore: tx.rankBefore,
      rankAfter: tx.rankAfter,
      antiFarmNote: tx.antiFarmNote ?? null,
      createdAt: new Date(getNowMs()).toISOString(),
    });
    if (ledger.rankedTransactions.length > 2000) {
      ledger.rankedTransactions = ledger.rankedTransactions.slice(0, 2000);
    }
  };

  const getActiveSuspension = (
    ledger: BattleLedgerFile,
    userId: string
  ): BattleCompetitiveAccountStatus => {
    const record = ledger.suspensions[userId];
    if (!record || !record.suspended) {
      return { userId, suspended: false, reason: null, until: null, updatedAt: record?.updatedAt ?? null };
    }
    if (record.until && Date.parse(record.until) <= getNowMs()) {
      record.suspended = false;
      record.updatedAt = new Date(getNowMs()).toISOString();
      return { userId, suspended: false, reason: null, until: null, updatedAt: record.updatedAt };
    }
    return record;
  };

  const checkNotSuspended = (ledger: BattleLedgerFile, userId: string): string | null => {
    const susp = getActiveSuspension(ledger, userId);
    if (susp.suspended) {
      return `Competitive Battle access is currently suspended${susp.reason ? `: ${susp.reason}` : '.'}`;
    }
    return null;
  };

  const hasForbiddenTamperFields = (body: Record<string, unknown>): string | null => {
    for (const key of Object.keys(body)) {
      if (FORBIDDEN_TAMPER_FIELDS.has(key)) {
        return `Client-supplied competitive field "${key}" is rejected. All battle scoring is server-authoritative.`;
      }
    }
    return null;
  };

  const verifyBattleFitnessProof = (params: {
    ledger: BattleLedgerFile;
    userId: string;
    domain: 'arena' | 'country_tournament' | 'guild_war';
    referenceId: string;
    exerciseType: string;
    body: Record<string, unknown>;
  }):
    | { ok: true; exercise: string; verifiedReps: number; durationSeconds: number; points: number; cameraVerified: boolean }
    | { ok: false; status: number; error: string; flagged?: boolean } => {
    const nowMs = getNowMs();
    const exerciseType = String(params.exerciseType || params.body.exerciseType || 'squat')
      .trim()
      .toLowerCase();

    const rawTelemetry =
      params.body.telemetry && typeof params.body.telemetry === 'object'
        ? (params.body.telemetry as Record<string, unknown>)
        : params.body;

    // 1. Live camera motion telemetry verification path (preferred for Arena & live sessions)
    if (typeof rawTelemetry.liveSessionToken === 'string' && rawTelemetry.liveSessionToken.trim()) {
      const check = verifyLiveMotionTelemetry({
        exerciseType,
        repCount: Number(rawTelemetry.repCount ?? 0),
        holdSeconds: Number(rawTelemetry.holdSeconds ?? 0),
        durationSec: Number(rawTelemetry.durationSec ?? 0),
        trackedFrames: Number(rawTelemetry.trackedFrames ?? 0),
        isSandboxDemo: Boolean(rawTelemetry.isSandboxDemo),
        confidence: Number(rawTelemetry.confidence ?? 0),
        liveSessionToken: rawTelemetry.liveSessionToken,
        expectedUserId: params.userId,
        repEvents: Array.isArray(rawTelemetry.repEvents) ? (rawTelemetry.repEvents as any[]) : [],
        serverNowMs: nowMs,
      });

      if (!check.ok) {
        // Flag suspicious fast/tampered cadence into superadmin review queue
        const reason = check.error || 'Failed live motion telemetry check.';
        const shouldFlag =
          Number(rawTelemetry.repCount || 0) > 15 ||
          (Array.isArray(rawTelemetry.repEvents) && rawTelemetry.repEvents.length > 15) ||
          Boolean(rawTelemetry.isSandboxDemo);

        if (shouldFlag) {
          const snap = resolveUserSnapshot(params.userId);
          params.ledger.suspiciousQueue.unshift({
            id: `susp_${crypto.randomUUID()}`,
            userId: params.userId,
            username: snap.username,
            domain: params.domain,
            referenceId: params.referenceId,
            reason,
            telemetrySummary: {
              exerciseType,
              reportedReps: Number(rawTelemetry.repCount || 0),
              durationSec: Number(rawTelemetry.durationSec || 0),
              trackedFrames: Number(rawTelemetry.trackedFrames || 0),
            },
            status: 'pending',
            createdAt: new Date(nowMs).toISOString(),
          });
          opts.broadcastDomainEvent?.('battle:flagged_alert', {
            domain: params.domain,
            referenceId: params.referenceId,
            userId: params.userId,
            reason,
          });
        }
        return { ok: false, status: 400, error: reason, flagged: shouldFlag };
      }

      // Additional competitive anti-cheat plausibility gate (detect sustained inhuman cadence or impossible raw burst submissions)
      const durationSec = Math.max(5, Math.min(300, Number(rawTelemetry.durationSec || check.normalizedDurationMinutes * 60)));
      const rate = check.normalizedReps / Math.max(1, durationSec);
      const rawRepCount = Math.max(
        Number(rawTelemetry.repCount || 0),
        Array.isArray(rawTelemetry.repEvents) ? rawTelemetry.repEvents.length : 0
      );
      const rawRate = rawRepCount / Math.max(1, durationSec);
      const isBurstAnomaly = rawRepCount >= 15 && (rawRate > 1.5 || rawRepCount - check.normalizedReps >= 8);
      if ((check.normalizedReps >= 15 && rate > 1.02) || isBurstAnomaly) {
        const snap = resolveUserSnapshot(params.userId);
        const reason = `Anomalous repetition cadence (${rawRepCount || check.normalizedReps} reps in ${durationSec}s) flagged for review.`;
        params.ledger.suspiciousQueue.unshift({
          id: `susp_${crypto.randomUUID()}`,
          userId: params.userId,
          username: snap.username,
          domain: params.domain,
          referenceId: params.referenceId,
          reason,
          telemetrySummary: {
            exerciseType,
            reportedReps: rawRepCount,
            verifiedReps: check.normalizedReps,
            durationSec,
            cadencePerSec: Number((rawRate || rate).toFixed(2)),
          },
          status: 'pending',
          createdAt: new Date(nowMs).toISOString(),
        });
        opts.broadcastDomainEvent?.('battle:flagged_alert', {
          domain: params.domain,
          referenceId: params.referenceId,
          userId: params.userId,
          reason,
        });
        return { ok: false, status: 400, error: reason, flagged: true };
      }

      const template = ARENA_EXERCISE_TEMPLATES.find(e => e.id === check.normalizedExercise);
      const ptsPerRep = template?.pointsPerRep ?? 3;
      const points = Math.max(1, Math.min(350, check.normalizedReps * ptsPerRep));
      return {
        ok: true,
        exercise: check.normalizedExercise,
        verifiedReps: check.normalizedReps,
        durationSeconds: durationSec,
        points,
        cameraVerified: true,
      };
    }

    // 2. Signed Aether Vision Proof token path (for pre-verified workout proof in tournaments / guild wars)
    if (typeof params.body.visionProof === 'string' && params.body.visionProof.trim()) {
      const reqReps = Math.max(1, Math.round(Number(params.body.repetitions || 0)));
      const reqDurMin = Math.max(1, Math.round(Number(params.body.durationMinutes || 1)));
      const proofCheck = verifyAetherVisionProof({
        proof: params.body.visionProof,
        userId: params.userId,
        exerciseType,
        repetitions: reqReps,
        durationMinutes: reqDurMin,
      });
      if (!proofCheck.ok || !proofCheck.payload) {
        return { ok: false, status: 400, error: proofCheck.error || 'Invalid Aither Vision verification proof.' };
      }
      if (params.ledger.usedIdempotencyKeys[`vproof:${proofCheck.payload.jti}`]) {
        return { ok: false, status: 409, error: 'This verified fitness proof has already been submitted to a Battle.' };
      }
      params.ledger.usedIdempotencyKeys[`vproof:${proofCheck.payload.jti}`] = new Date(nowMs).toISOString();
      const template = ARENA_EXERCISE_TEMPLATES.find(e => e.id === exerciseType);
      const ptsPerRep = template?.pointsPerRep ?? 3;
      return {
        ok: true,
        exercise: exerciseType,
        verifiedReps: reqReps,
        durationSeconds: reqDurMin * 60,
        points: Math.max(1, Math.min(350, reqReps * ptsPerRep)),
        cameraVerified: true,
      };
    }

    return {
      ok: false,
      status: 400,
      error:
        'Live Camera motion verification is strictly required to earn Battle points. Start a live pose tracking session first.',
    };
  };

  const recomputeTournamentScores = (tourney: CountryTournament) => {
    const byCountry = new Map<
      string,
      { countryCode: string; countryName: string; continent: any; points: number; verifiedWorkouts: number; contributorsCount: number }
    >();
    for (const p of tourney.participants) {
      const countryInfo = getCountryByCode(p.countryCode);
      const existing = byCountry.get(p.countryCode) || {
        countryCode: p.countryCode,
        countryName: countryInfo?.name || p.countryName,
        continent: countryInfo?.continent || 'Asia',
        points: 0,
        verifiedWorkouts: 0,
        contributorsCount: 0,
      };
      existing.points += p.points;
      existing.verifiedWorkouts += p.verifiedWorkouts;
      if (p.points > 0 || p.verifiedWorkouts > 0) {
        existing.contributorsCount += 1;
      }
      byCountry.set(p.countryCode, existing);
    }
    const sorted = Array.from(byCountry.values()).sort(
      (a, b) => b.points - a.points || b.verifiedWorkouts - a.verifiedWorkouts || a.countryName.localeCompare(b.countryName)
    );
    tourney.countryScores = sorted.map((c, idx) => ({ ...c, rank: idx + 1 }));
    if (tourney.stage === 'completed' || tourney.status === 'completed') {
      const top = tourney.countryScores[0];
      if (top && top.points > 0) {
        tourney.winnerCountryCode = top.countryCode;
        tourney.winnerCountryName = top.countryName;
      }
    }
    tourney.updatedAt = new Date(getNowMs()).toISOString();
  };

  const settleGuildWarIfNeeded = (ledger: BattleLedgerFile, war: GuildWarRecord) => {
    if (war.status !== 'active') return;
    const nowMs = getNowMs();
    const expired = Boolean(war.endsAt && Date.parse(war.endsAt) <= nowMs);
    const targetReached =
      war.rules.victoryCondition === 'first_to_target' &&
      Number(war.rules.targetPoints || 0) > 0 &&
      (war.challengerScore >= Number(war.rules.targetPoints) ||
        war.defenderScore >= Number(war.rules.targetPoints));

    if (!expired && !targetReached) return;

    war.status = 'completed';
    war.resolvedAt = new Date(nowMs).toISOString();
    if (war.challengerScore > war.defenderScore) {
      war.winnerGuildId = war.challengerGuildId;
      war.winnerGuildName = war.challengerGuildName;
    } else if (war.defenderScore > war.challengerScore && war.defenderGuildId) {
      war.winnerGuildId = war.defenderGuildId;
      war.winnerGuildName = war.defenderGuildName;
    } else {
      war.winnerGuildId = null;
      war.winnerGuildName = null;
    }

    // Distribute Battle Coins proportionally to verified guild contributors
    for (const c of war.contributions) {
      if (c.points <= 0) continue;
      const isWinner = war.winnerGuildId && c.guildId === war.winnerGuildId;
      const reward = isWinner
        ? war.rules.rewardBattleCoins
        : Math.max(25, Math.round(war.rules.rewardBattleCoins * 0.35));
      applyBattleCoinDelta(ledger, {
        userId: c.userId,
        delta: reward,
        source: isWinner ? `Guild War Victory (${war.title})` : `Guild War Participation (${war.title})`,
        referenceId: war.id,
        idempotencyKey: `gwar_reward:${war.id}:${c.userId}`,
      });
    }

    // Settle Guild Ranked Battle Points strictly for completed head-to-head Guild Wars with verified activity
    const hasVerifiedActivity = war.challengerScore > 0 || war.defenderScore > 0;
    if (war.defenderGuildId && hasVerifiedActivity) {
      const season = ledger.config.seasonNumber;
      const challengerCountry = ledger.userCountries[war.declaredByUserId]?.code ?? null;
      const defenderCountry = war.acceptedByUserId
        ? ledger.userCountries[war.acceptedByUserId]?.code ?? null
        : null;

      refreshGuildContributorProjection(
        ledger,
        war.challengerGuildId,
        war.challengerGuildName,
        war.challengerGuildTag,
        challengerCountry
      );
      refreshGuildContributorProjection(
        ledger,
        war.defenderGuildId,
        war.defenderGuildName || 'Defender Guild',
        war.defenderGuildTag || 'DEF',
        defenderCountry
      );

      // Repeat-guild 24h anti-farm check
      const dayAgoMs = nowMs - 24 * 60 * 60 * 1000;
      const recentSameGuildWars = ledger.guildWars.filter(
        other =>
          other.id !== war.id &&
          other.status === 'completed' &&
          other.resolvedAt &&
          Date.parse(other.resolvedAt) >= dayAgoMs &&
          ((other.challengerGuildId === war.challengerGuildId && other.defenderGuildId === war.defenderGuildId) ||
            (other.challengerGuildId === war.defenderGuildId && other.defenderGuildId === war.challengerGuildId))
      ).length;
      const guildFarmCapped = recentSameGuildWars >= 3;

      const settleSide = (
        gid: string,
        gname: string,
        gtag: string,
        myScore: number,
        oppScore: number,
        countryCode: string | null
      ) => {
        const idemKey = `ranked_gwar:${war.id}:${gid}`;
        if (ledger.usedIdempotencyKeys[idemKey]) return;
        ledger.usedIdempotencyKeys[idemKey] = new Date(nowMs).toISOString();

        const standing = ensureGuildRankedStanding(ledger, {
          guildId: gid,
          guildName: gname,
          guildTag: gtag,
          countryCode,
          seasonNumber: season,
        });
        const isDraw = myScore === oppScore;
        const won = myScore > oppScore;
        const pointsBefore = standing.battlePoints;
        const rankBefore = standing.rankTier;

        let baseDelta = isDraw ? 5 : won ? 25 : -10;
        let performanceBonus = 0;
        let fairPlayBonus = 0;
        let antiFarmNote: string | null = null;

        if (guildFarmCapped && (won || isDraw)) {
          baseDelta = 0;
          antiFarmNote = 'Repeat guild war daily cap reached (max 3 ranked settlements/24h per opponent guild).';
        } else {
          const scoreGap = Math.abs(myScore - oppScore);
          const rawPerf = myScore > 0 ? Math.min(10, Math.max(1, Math.round(myScore / 40) + Math.min(4, Math.floor(scoreGap / 50)))) : 0;
          const rawFair = myScore > 0 ? 5 : 0;
          if (won || isDraw) {
            performanceBonus = rawPerf;
            fairPlayBonus = rawFair;
          } else {
            performanceBonus = Math.min(5, rawPerf);
            fairPlayBonus = Math.min(3, rawFair);
          }
        }

        const totalDelta =
          guildFarmCapped && (won || isDraw)
            ? 0
            : won || isDraw
            ? baseDelta + performanceBonus + fairPlayBonus
            : Math.min(-1, baseDelta + performanceBonus + fairPlayBonus);

        const nextBp = Math.max(0, pointsBefore + totalDelta);
        const nextRank = resolveCompetitiveRank(nextBp);

        standing.battlePoints = nextBp;
        standing.peakBattlePoints = Math.max(standing.peakBattlePoints, nextBp);
        standing.rankTier = nextRank.tier;
        if (getCompetitiveRankIndex(nextRank.tier) > getCompetitiveRankIndex(standing.peakRankTier)) {
          standing.peakRankTier = nextRank.tier;
        }
        if (isDraw) {
          standing.draws += 1;
          standing.currentWinStreak = 0;
        } else if (won) {
          standing.wins += 1;
          standing.currentWinStreak += 1;
          standing.bestWinStreak = Math.max(standing.bestWinStreak, standing.currentWinStreak);
        } else {
          standing.losses += 1;
          standing.currentWinStreak = 0;
        }
        const totalGames = standing.wins + standing.losses + standing.draws;
        standing.winRate = totalGames > 0 ? Math.round((standing.wins / totalGames) * 100) : 0;
        standing.updatedAt = new Date(nowMs).toISOString();

        recordRankedTransaction(ledger, {
          seasonNumber: season,
          category: 'guild',
          guildId: gid,
          matchOrWarId: war.id,
          outcome: isDraw ? 'draw' : won ? 'win' : 'loss',
          baseDelta,
          performanceBonus,
          fairPlayBonus,
          totalDelta: nextBp - pointsBefore,
          pointsBefore,
          pointsAfter: nextBp,
          rankBefore,
          rankAfter: nextRank.tier,
          antiFarmNote,
        });
      };

      settleSide(
        war.challengerGuildId,
        war.challengerGuildName,
        war.challengerGuildTag,
        war.challengerScore,
        war.defenderScore,
        challengerCountry
      );
      settleSide(
        war.defenderGuildId,
        war.defenderGuildName || 'Defender Guild',
        war.defenderGuildTag || 'DEF',
        war.defenderScore,
        war.challengerScore,
        defenderCountry
      );
    }
  };

  const computeRepeatOpponentCount24h = (
    ledger: BattleLedgerFile,
    userId: string,
    opponentIds: string[],
    currentMatchId: string,
    nowMs: number
  ): number => {
    if (opponentIds.length === 0) return 0;
    const oppSet = new Set(opponentIds);
    const dayAgo = nowMs - 24 * 60 * 60 * 1000;
    let count = 0;
    for (const m of ledger.arenaMatches) {
      if (m.id === currentMatchId || m.queueType !== 'ranked' || m.status !== 'completed') continue;
      if (!m.completedAt || Date.parse(m.completedAt) < dayAgo) continue;
      const meInMatch = m.participants.find(x => x.userId === userId);
      if (!meInMatch) continue;
      const facedSameOpp = m.participants.some(
        x => x.team !== meInMatch.team && oppSet.has(x.userId)
      );
      if (facedSameOpp) count += 1;
    }
    return count;
  };

  const finalizeArenaMatchInternal = (
    ledger: BattleLedgerFile,
    match: ArenaMatchRecord,
    optsFinalize?: { forceWinnerTeam?: ArenaTeamSide | 'draw' | null; voidMatch?: boolean }
  ) => {
    if (match.status === 'completed' || match.status === 'voided' || match.status === 'cancelled') {
      return;
    }
    const nowMs = getNowMs();
    const nowIso = new Date(nowMs).toISOString();

    if (optsFinalize?.voidMatch) {
      match.status = 'voided';
      match.completedAt = nowIso;
      match.winnerTeam = null;
      return;
    }

    const alphaSum = match.participants
      .filter(p => p.team === 'alpha')
      .reduce((sum, p) => sum + p.score, 0);
    const bravoSum = match.participants
      .filter(p => p.team === 'bravo')
      .reduce((sum, p) => sum + p.score, 0);

    match.alphaScore = alphaSum;
    match.bravoScore = bravoSum;

    let winnerTeam: ArenaTeamSide | 'draw' = 'draw';
    if (optsFinalize?.forceWinnerTeam) {
      winnerTeam = optsFinalize.forceWinnerTeam;
    } else if (alphaSum > bravoSum) {
      winnerTeam = 'alpha';
    } else if (bravoSum > alphaSum) {
      winnerTeam = 'bravo';
    }

    match.winnerTeam = winnerTeam;
    match.status = 'completed';
    match.completedAt = nowIso;

    const alphaMembers = match.participants.filter(p => p.team === 'alpha');
    const bravoMembers = match.participants.filter(p => p.team === 'bravo');
    const alphaAvg =
      alphaMembers.length > 0
        ? alphaMembers.reduce((s, p) => s + p.ratingBefore, 0) / alphaMembers.length
        : 1000;
    const bravoAvg =
      bravoMembers.length > 0
        ? bravoMembers.reduce((s, p) => s + p.ratingBefore, 0) / bravoMembers.length
        : 1000;
    const rankedCategory = modeToRankedCategory(match.mode);

    for (const p of match.participants) {
      const ladder = ensureArenaLadder(ledger, p.userId, match.mode, match.seasonNumber);
      const isDraw = winnerTeam === 'draw';
      const won = !isDraw && p.team === winnerTeam && !p.disconnected;
      const opponentAvg = p.team === 'alpha' ? bravoAvg : alphaAvg;
      const expected = 1 / (1 + Math.pow(10, (opponentAvg - ladder.rating) / 400));
      const actual = isDraw ? 0.5 : won ? 1 : 0;

      const kFactor = ladder.calibrationMatchesPlayed < 5 ? 42 : 24;
      let rawDelta = Math.round(kFactor * (actual - expected));
      if (won && rawDelta < 12) rawDelta = 12;
      if (!won && !isDraw && rawDelta > -8) rawDelta = -8;

      const bpBefore = Math.max(0, Math.round(ladder.battlePoints ?? 0));
      const rankBefore = ladder.rankTier || resolveCompetitiveRank(bpBefore).tier;

      if (match.queueType === 'ranked') {
        const rankedIdemKey = `ranked_match:${match.id}:${p.userId}`;
        if (!ledger.usedIdempotencyKeys[rankedIdemKey]) {
          ledger.usedIdempotencyKeys[rankedIdemKey] = nowIso;

          // Update MMR / ELO rating (preserved for matchmaking & legacy contracts)
          const prevDiv = ladder.division;
          if (!won && !isDraw && ladder.protectionMatchesRemaining > 0) {
            const floorForDiv = ARENA_DIVISIONS.find(d => d.division === prevDiv)?.minRating ?? 0;
            const candidate = ladder.rating + rawDelta;
            if (candidate < floorForDiv) {
              rawDelta = Math.max(floorForDiv - ladder.rating, -4);
            }
          }
          const teammateDisconnected =
            match.mode !== '1v1' &&
            match.participants.some(o => o.team === p.team && o.userId !== p.userId && o.disconnected);
          if (!won && !isDraw && teammateDisconnected) {
            rawDelta = Math.round(rawDelta * 0.45);
          }

          ladder.rating = Math.max(100, ladder.rating + rawDelta);
          ladder.peakRating = Math.max(ladder.peakRating, ladder.rating);
          ladder.calibrationMatchesPlayed += 1;
          ladder.division = resolveArenaDivision(ladder.rating);

          // Update 18-Tier Free Fire–style Battle Points
          const opponentIds = match.participants
            .filter(o => o.team !== p.team)
            .map(o => o.userId);
          const repeatCount = computeRepeatOpponentCount24h(
            ledger,
            p.userId,
            opponentIds,
            match.id,
            nowMs
          );
          const repeatFarmCapped = repeatCount >= 3;
          const anyFlaggedReview = ledger.suspiciousQueue.some(
            s => s.referenceId === match.id && s.userId === p.userId && s.status === 'pending'
          );

          let baseDelta = p.disconnected ? -10 : isDraw ? 5 : won ? 25 : -10;
          let performanceBonus = 0;
          let fairPlayBonus = 0;
          let antiFarmNote: string | null = null;

          if (repeatFarmCapped && (won || isDraw)) {
            baseDelta = 0;
            antiFarmNote = 'Repeat-opponent daily cap reached (max 3 ranked matches/24h vs same opponent).';
          } else if (!p.disconnected && !anyFlaggedReview) {
            const targetReps = Math.max(1, match.exercise.targetReps);
            const effortRatio = p.verifiedReps > 0 ? Math.min(1, p.verifiedReps / targetReps) : 0;
            const repPoints = p.verifiedReps > 0 ? Math.min(7, Math.max(1, Math.round(effortRatio * 7))) : 0;
            const marginPoints =
              won && p.verifiedReps > 0
                ? Math.min(3, Math.floor(Math.abs(alphaSum - bravoSum) / 25))
                : 0;
            const rawPerf = Math.min(10, repPoints + marginPoints);
            const rawFair = p.cameraVerified && p.verifiedReps > 0 ? 5 : 0;

            if (won || isDraw) {
              performanceBonus = rawPerf;
              fairPlayBonus = rawFair;
            } else {
              // Clean losing effort softens the -10 deduction while keeping losses net-negative
              performanceBonus = Math.min(5, rawPerf);
              fairPlayBonus = teammateDisconnected ? Math.min(4, rawFair) : Math.min(3, rawFair);
            }
          } else if (anyFlaggedReview) {
            antiFarmNote = 'Fair-play bonus withheld due to flagged telemetry review.';
          }

          let candidateDelta =
            repeatFarmCapped && (won || isDraw)
              ? 0
              : p.disconnected
              ? -10
              : won || isDraw
              ? baseDelta + performanceBonus + fairPlayBonus
              : Math.min(-1, baseDelta + performanceBonus + fairPlayBonus);

          let candidateBp = Math.max(0, bpBefore + candidateDelta);
          const oldRankInfo = resolveCompetitiveRank(bpBefore);

          // Rank-tier demotion protection on newly promoted division
          if (!won && !isDraw && !p.disconnected && ladder.protectionMatchesRemaining > 0) {
            if (candidateBp < oldRankInfo.def.minPoints) {
              candidateBp = oldRankInfo.def.minPoints;
              antiFarmNote = antiFarmNote || 'Rank protection shield absorbed demotion.';
            }
            ladder.protectionMatchesRemaining = Math.max(0, ladder.protectionMatchesRemaining - 1);
          }

          const newRankInfo = resolveCompetitiveRank(candidateBp);
          const promoted = newRankInfo.index > oldRankInfo.index;
          const demoted = newRankInfo.index < oldRankInfo.index;

          if (promoted) {
            ladder.protectionMatchesRemaining = newRankInfo.def.protectionMatchesAfterPromo || 1;
          }

          ladder.battlePoints = candidateBp;
          ladder.peakBattlePoints = Math.max(ladder.peakBattlePoints ?? 0, candidateBp);
          ladder.rankTier = newRankInfo.tier;
          if (
            getCompetitiveRankIndex(newRankInfo.tier) >
            getCompetitiveRankIndex(ladder.peakRankTier)
          ) {
            ladder.peakRankTier = newRankInfo.tier;
          }

          if (isDraw) {
            ladder.draws += 1;
            ladder.currentWinStreak = 0;
          } else if (won) {
            ladder.wins += 1;
            ladder.currentWinStreak += 1;
            ladder.bestWinStreak = Math.max(ladder.bestWinStreak, ladder.currentWinStreak);
          } else {
            ladder.losses += 1;
            ladder.currentWinStreak = 0;
          }
          ladder.updatedAt = nowIso;

          const actualBpDelta = candidateBp - bpBefore;
          p.ratingDelta = rawDelta;
          p.divisionAfter = ladder.division;
          p.battlePointsBefore = bpBefore;
          p.battlePointsDelta = actualBpDelta;
          p.battlePointsAfter = candidateBp;
          p.rankTierBefore = rankBefore;
          p.rankTierAfter = newRankInfo.tier;
          p.promoted = promoted;
          p.demoted = demoted;
          p.performanceBonus = performanceBonus;
          p.fairPlayBonus = fairPlayBonus;
          p.antiFarmNote = antiFarmNote;

          recordRankedTransaction(ledger, {
            seasonNumber: match.seasonNumber,
            category: rankedCategory,
            userId: p.userId,
            matchOrWarId: match.id,
            outcome: p.disconnected ? 'forfeit' : isDraw ? 'draw' : won ? 'win' : 'loss',
            baseDelta,
            performanceBonus,
            fairPlayBonus,
            totalDelta: actualBpDelta,
            pointsBefore: bpBefore,
            pointsAfter: candidateBp,
            rankBefore,
            rankAfter: newRankInfo.tier,
            antiFarmNote,
          });
        }
      } else {
        p.ratingDelta = 0;
        p.divisionAfter = ladder.division;
        p.battlePointsBefore = bpBefore;
        p.battlePointsDelta = 0;
        p.battlePointsAfter = bpBefore;
        p.rankTierBefore = rankBefore;
        p.rankTierAfter = rankBefore;
        p.promoted = false;
        p.demoted = false;
        p.performanceBonus = 0;
        p.fairPlayBonus = 0;
      }

      // Battle Coins only granted if participant has verified exercise contribution
      const hasParticipationProof = p.verifiedReps > 0 || p.score > 0;
      if (hasParticipationProof) {
        const coins = won
          ? match.battleCoinsWinner
          : isDraw
          ? Math.round((match.battleCoinsWinner + match.battleCoinsLoser) / 2)
          : match.battleCoinsLoser;
        applyBattleCoinDelta(ledger, {
          userId: p.userId,
          delta: coins,
          source: won
            ? `Arena ${match.mode} Victory`
            : isDraw
            ? `Arena ${match.mode} Draw`
            : `Arena ${match.mode} Completion`,
          referenceId: match.id,
          idempotencyKey: `arena_payout:${match.id}:${p.userId}`,
        });
      }
    }

    opts.broadcastDomainEvent?.(
      'battle:arena_update',
      { matchId: match.id, status: match.status, winnerTeam: match.winnerTeam, match },
      match.participants.map(p => p.userId)
    );
  };

  const getEligibleSeasonRewards = (peakTier: CompetitiveRankTier) => {
    const peakIdx = getCompetitiveRankIndex(peakTier);
    const out: Array<{ id: string; kind: 'badge' | 'frame' | 'title' | 'victory_fx'; name: string }> = [];
    for (const band of RANKED_SEASON_REWARDS) {
      if (peakIdx >= getCompetitiveRankIndex(band.minTier)) {
        for (const r of band.rewards) {
          out.push(r);
        }
      }
    }
    return out;
  };

  const rolloverSeasonInternal = (ledger: BattleLedgerFile, nowMs: number): boolean => {
    const endingSeason = ledger.config.seasonNumber;
    const endingName = ledger.config.seasonName;
    const archivedAt = new Date(nowMs).toISOString();

    // Archive Solo 1v1, Team 2v2, Team 4v4 per category with final leaderboard positions
    for (const mode of VALID_MODES) {
      const cat = modeToRankedCategory(mode);
      const entries = Object.values(ledger.arenaLadders)
        .filter(
          e =>
            e.seasonNumber === endingSeason &&
            e.mode === mode &&
            (e.wins + e.losses + e.draws > 0 || (e.battlePoints ?? 0) > 0)
        )
        .sort((a, b) => (b.battlePoints ?? 0) - (a.battlePoints ?? 0) || b.wins - a.wins);

      entries.forEach((entry, idx) => {
        const finalBp = Math.max(0, Math.round(entry.battlePoints ?? 0));
        const peakBp = Math.max(finalBp, Math.round(entry.peakBattlePoints ?? finalBp));
        const finalTier = entry.rankTier || resolveCompetitiveRank(finalBp).tier;
        const peakTier = entry.peakRankTier || resolveCompetitiveRank(peakBp).tier;
        const rewards = getEligibleSeasonRewards(peakTier);

        ledger.seasonHistory.unshift({
          id: `shist_${crypto.randomUUID()}`,
          seasonNumber: endingSeason,
          seasonName: endingName,
          category: cat,
          userId: entry.userId,
          guildId: null,
          guildName: null,
          finalBattlePoints: finalBp,
          peakBattlePoints: peakBp,
          finalRankTier: finalTier,
          peakRankTier: peakTier,
          finalLeaderboardPosition: idx + 1,
          wins: entry.wins,
          losses: entry.losses,
          draws: entry.draws,
          rewardsGranted: rewards,
          archivedAt,
        });

        for (const r of rewards) {
          if (r.kind === 'frame' && opts.grantDirectCosmetic) {
            void opts.grantDirectCosmetic({
              userId: entry.userId,
              cosmeticId: r.id,
              sourceRef: `season_${endingSeason}_${cat}_${r.id}`,
            });
          } else if (r.kind === 'title' && opts.grantDirectTitle) {
            void opts.grantDirectTitle({
              userId: entry.userId,
              titleId: r.id,
              sourceRef: `season_${endingSeason}_${cat}_${r.id}`,
            });
          }
        }
      });
    }

    // Archive Guild Ranked standings
    const guildEntries = Object.values(ledger.guildRankedStandings)
      .filter(
        g =>
          g.seasonNumber === endingSeason &&
          (g.wins + g.losses + g.draws > 0 || g.battlePoints > 0)
      )
      .sort((a, b) => b.battlePoints - a.battlePoints || b.wins - a.wins);

    guildEntries.forEach((g, idx) => {
      const rewards = getEligibleSeasonRewards(g.peakRankTier);
      ledger.seasonHistory.unshift({
        id: `shist_${crypto.randomUUID()}`,
        seasonNumber: endingSeason,
        seasonName: endingName,
        category: 'guild',
        userId: null,
        guildId: g.guildId,
        guildName: g.guildName,
        finalBattlePoints: g.battlePoints,
        peakBattlePoints: g.peakBattlePoints,
        finalRankTier: g.rankTier,
        peakRankTier: g.peakRankTier,
        finalLeaderboardPosition: idx + 1,
        wins: g.wins,
        losses: g.losses,
        draws: g.draws,
        rewardsGranted: rewards,
        archivedAt,
      });
    });

    if (ledger.seasonHistory.length > 3000) {
      ledger.seasonHistory = ledger.seasonHistory.slice(0, 3000);
    }

    const nextSeason = endingSeason + 1;
    const nextEnds = nowMs + RANKED_SEASON_DURATION_DAYS * 24 * 60 * 60 * 1000;
    ledger.config.seasonNumber = nextSeason;
    ledger.config.seasonName = `Season ${nextSeason}: Kinetic Vanguard`;
    ledger.config.seasonStartsAt = archivedAt;
    ledger.config.seasonEndsAt = new Date(nextEnds).toISOString();
    ledger.tournaments = [
      ...createInitialTournaments(nowMs, nextSeason),
      ...ledger.tournaments.filter(t => t.seasonNumber < nextSeason),
    ];
    return true;
  };

  const sweepTimeouts = (ledger: BattleLedgerFile): boolean => {
    let changed = false;
    const nowMs = getNowMs();

    for (const t of ledger.tournaments) {
      if (t.status === 'active' && Date.parse(t.endsAt) <= nowMs) {
        t.status = 'completed';
        t.stage = 'completed';
        recomputeTournamentScores(t);
        changed = true;
      }
    }

    for (const w of ledger.guildWars) {
      const prevStatus = w.status;
      settleGuildWarIfNeeded(ledger, w);
      if (w.status !== prevStatus) changed = true;
    }

    for (const m of ledger.arenaMatches) {
      if (m.status === 'countdown' && m.countdownEndsAt && Date.parse(m.countdownEndsAt) <= nowMs) {
        m.status = 'live';
        m.startedAt = new Date(nowMs).toISOString();
        m.endsAt = new Date(nowMs + m.durationSeconds * 1000).toISOString();
        changed = true;
      }
      if (m.status === 'live' && m.endsAt && Date.parse(m.endsAt) <= nowMs) {
        finalizeArenaMatchInternal(ledger, m);
        changed = true;
      }
      if (
        (m.status === 'inviting' || m.status === 'ready_check') &&
        m.readyDeadlineAt &&
        Date.parse(m.readyDeadlineAt) <= nowMs
      ) {
        m.status = 'cancelled';
        m.completedAt = new Date(nowMs).toISOString();
        changed = true;
      }
    }

    if (ledger.config.seasonEndsAt && Date.parse(ledger.config.seasonEndsAt) <= nowMs) {
      rolloverSeasonInternal(ledger, nowMs);
      changed = true;
    }

    return changed;
  };

  const buildOverviewPayload = (ledger: BattleLedgerFile, userId: string): BattleOverviewResponse => {
    const season = ledger.config.seasonNumber;
    const countryRec = ledger.userCountries[userId];
    const countryDef = countryRec ? getCountryByCode(countryRec.code) : null;
    const wallet = ensureWallet(ledger, userId);
    const snap = resolveUserSnapshot(userId);
    const myGuildId = snap.guild?.id ? String(snap.guild.id) : null;

    const featuredTournament =
      ledger.tournaments.find(t => t.status === 'active') ||
      ledger.tournaments.find(t => t.status === 'scheduled') ||
      ledger.tournaments[0] ||
      null;

    const activeGuildWar =
      (myGuildId
        ? ledger.guildWars.find(
            w =>
              (w.status === 'active' || w.status === 'pending') &&
              (w.challengerGuildId === myGuildId || w.defenderGuildId === myGuildId)
          )
        : null) ||
      ledger.guildWars.find(w => w.status === 'active') ||
      null;

    const ladders = {
      '1v1': ensureArenaLadder(ledger, userId, '1v1', season),
      '2v2': ensureArenaLadder(ledger, userId, '2v2', season),
      '4v4': ensureArenaLadder(ledger, userId, '4v4', season),
    };

    const userMatches = ledger.arenaMatches.filter(m =>
      m.participants.some(p => p.userId === userId)
    );
    const activeArenaMatch =
      userMatches.find(m =>
        ['ready_check', 'countdown', 'live'].includes(m.status)
      ) || null;
    const pendingArenaInvites = userMatches.filter(
      m =>
        m.status === 'inviting' &&
        m.participants.some(p => p.userId === userId && !p.inviteAccepted)
    );
    const recentArenaMatches = userMatches
      .filter(m => ['completed', 'voided', 'disputed'].includes(m.status))
      .slice(0, 8);

    const tournamentPts = ledger.tournaments.reduce(
      (sum, t) =>
        sum +
        (t.participants.find(p => p.userId === userId)?.points || 0),
      0
    );
    const guildWarPts = ledger.guildWars.reduce(
      (sum, w) =>
        sum +
        w.contributions
          .filter(c => c.userId === userId)
          .reduce((s, c) => s + c.points, 0),
      0
    );
    const arenaWins = ladders['1v1'].wins + ladders['2v2'].wins + ladders['4v4'].wins;
    const arenaMatchesPlayed =
      arenaWins +
      ladders['1v1'].losses +
      ladders['2v2'].losses +
      ladders['4v4'].losses +
      ladders['1v1'].draws +
      ladders['2v2'].draws +
      ladders['4v4'].draws;

    const upcomingSchedule = [
      ...ledger.tournaments
        .filter(t => t.status === 'active' || t.status === 'scheduled')
        .map(t => ({
          id: t.id,
          kind: 'tournament' as const,
          title: t.title,
          startsAt: t.startsAt,
          endsAt: t.endsAt,
          status: `${t.tier.toUpperCase()} · ${t.stage.replace(/_/g, ' ')}`,
        })),
      ...ledger.guildWars
        .filter(w => w.status === 'active' && w.startsAt && w.endsAt)
        .map(w => ({
          id: w.id,
          kind: 'guild_war' as const,
          title: w.title,
          startsAt: w.startsAt!,
          endsAt: w.endsAt!,
          status: `${w.format.toUpperCase()} WAR`,
        })),
    ].slice(0, 6);

    return {
      seasonNumber: season,
      seasonName: ledger.config.seasonName,
      userCountry: {
        code: countryDef?.code ?? countryRec?.code ?? null,
        name: countryDef?.name ?? countryRec?.name ?? null,
        continent: countryDef?.continent ?? null,
      },
      battleCoins: wallet.battleCoins,
      suspension: getActiveSuspension(ledger, userId),
      featuredTournament,
      topCountryStandings: featuredTournament?.countryScores.slice(0, 10) || [],
      activeGuildWar,
      arenaLadders: ladders,
      activeArenaMatch,
      pendingArenaInvites,
      recentArenaMatches,
      upcomingSchedule,
      lifetimeStats: {
        arenaMatchesPlayed,
        arenaWins,
        tournamentPointsContributed: tournamentPts,
        guildWarPointsContributed: guildWarPts,
      },
    };
  };

  const buildEconomyState = (ledger: BattleLedgerFile, userId: string): BattleEconomyState => {
    const wallet = ensureWallet(ledger, userId);
    const season = ledger.config.seasonNumber;
    const l1 = ensureArenaLadder(ledger, userId, '1v1', season);
    const l2 = ensureArenaLadder(ledger, userId, '2v2', season);
    const l4 = ensureArenaLadder(ledger, userId, '4v4', season);

    const arenaWins = l1.wins + l2.wins + l4.wins;
    const tournamentPoints = ledger.tournaments.reduce(
      (s, t) => s + (t.participants.find(p => p.userId === userId)?.points || 0),
      0
    );
    const guildWarPoints = ledger.guildWars.reduce(
      (s, w) =>
        s +
        w.contributions.filter(c => c.userId === userId).reduce((acc, c) => acc + c.points, 0),
      0
    );
    const highestRating = Math.max(l1.rating, l2.rating, l4.rating);
    const highestDivision = resolveArenaDivision(highestRating);

    return {
      battleCoins: wallet.battleCoins,
      lifetimeEarned: wallet.lifetimeEarned,
      ownedRewardIds: wallet.ownedRewardIds,
      equippedVictoryAnimationId: wallet.equippedVictoryAnimationId,
      equippedArenaSkinId: wallet.equippedArenaSkinId,
      equippedGuildBannerId: wallet.equippedGuildBannerId,
      equippedCountryBadgeId: wallet.equippedCountryBadgeId,
      transactions: ledger.coinTransactions.filter(tx => tx.userId === userId).slice(0, 30),
      rewardsCatalog: BATTLE_REWARDS_CATALOG,
      eligibilityProgress: {
        arenaWins,
        tournamentPoints,
        guildWarPoints,
        highestDivision,
      },
    };
  };

  const tryMatchQueue = (ledger: BattleLedgerFile, mode: ArenaMode, queueType: ArenaQueueType) => {
    const neededPerTeam = teamSizeForMode(mode);
    const totalNeeded = neededPerTeam * 2;
    const eligible = ledger.arenaQueue.filter(
      q => q.mode === mode && q.queueType === queueType && !isBotOrPlaceholderId(q.userId)
    );
    if (eligible.length < totalNeeded) return null;

    // Sort by skill MMR + Battle Points band so teams are evenly matched
    const sorted = [...eligible].sort((a, b) => a.rating - b.rating);
    const selected = sorted.slice(0, totalNeeded);

    // Filter mutual block lists
    for (let i = 0; i < selected.length; i++) {
      const snapA = resolveUserSnapshot(selected[i].userId);
      for (let j = i + 1; j < selected.length; j++) {
        const snapB = resolveUserSnapshot(selected[j].userId);
        if (
          snapA.blockedIds.includes(selected[j].userId) ||
          snapB.blockedIds.includes(selected[i].userId)
        ) {
          return null;
        }
      }
    }

    // Optimal balanced-average partitioning for 1v1, 2v2, and 4v4
    let alphaTickets: ArenaQueueTicket[] = [];
    let bravoTickets: ArenaQueueTicket[] = [];
    if (neededPerTeam === 1) {
      alphaTickets = [selected[0]];
      bravoTickets = [selected[1]];
    } else {
      const totalRating = selected.reduce((sum, t) => sum + t.rating, 0);
      let bestDiff = Number.POSITIVE_INFINITY;
      let bestAlphaIndices: Set<number> = new Set([0]);

      const search = (idx: number, chosen: number[], currentSum: number) => {
        if (chosen.length === neededPerTeam) {
          const alphaAvg = currentSum / neededPerTeam;
          const bravoAvg = (totalRating - currentSum) / neededPerTeam;
          const diff = Math.abs(alphaAvg - bravoAvg);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestAlphaIndices = new Set(chosen);
          }
          return;
        }
        if (idx >= selected.length) return;
        search(idx + 1, [...chosen, idx], currentSum + selected[idx].rating);
        search(idx + 1, chosen, currentSum);
      };
      // Fix player 0 into Alpha to eliminate mirror duplicates
      search(1, [0], selected[0].rating);
      selected.forEach((t, idx) => {
        if (bestAlphaIndices.has(idx)) alphaTickets.push(t);
        else bravoTickets.push(t);
      });
    }

    const exId = selected[0]?.preferredExerciseId || 'squat';
    const exercise: ArenaExerciseTemplate =
      ARENA_EXERCISE_TEMPLATES.find(e => e.id === exId) || ARENA_EXERCISE_TEMPLATES[0];

    const nowMs = getNowMs();
    const matchId = `arena_${crypto.randomUUID()}`;
    const toParticipant = (t: ArenaQueueTicket, team: ArenaTeamSide): ArenaMatchParticipant => {
      const snap = resolveUserSnapshot(t.userId);
      const ladder = ensureArenaLadder(ledger, t.userId, mode, ledger.config.seasonNumber);
      const bp = Math.max(0, Math.round(ladder.battlePoints ?? 0));
      const rank = ladder.rankTier || resolveCompetitiveRank(bp).tier;
      return {
        userId: t.userId,
        username: snap.username,
        avatarUrl: snap.avatarUrl,
        characterClass: snap.characterClass,
        level: snap.level,
        countryCode: ledger.userCountries[t.userId]?.code ?? null,
        team,
        ready: false,
        inviteAccepted: true,
        verifiedReps: 0,
        score: 0,
        submittedAt: null,
        disconnected: false,
        cameraVerified: false,
        ratingBefore: ladder.rating,
        ratingDelta: 0,
        divisionAfter: ladder.division,
        battlePointsBefore: bp,
        battlePointsDelta: 0,
        battlePointsAfter: bp,
        rankTierBefore: rank,
        rankTierAfter: rank,
      };
    };

    const match: ArenaMatchRecord = {
      id: matchId,
      mode,
      queueType,
      seasonNumber: ledger.config.seasonNumber,
      status: 'ready_check',
      exercise,
      durationSeconds: Math.min(
        ledger.config.maxArenaDurationSeconds,
        exercise.maxDurationSeconds
      ),
      createdByUserId: selected[0].userId,
      participants: [
        ...alphaTickets.map(t => toParticipant(t, 'alpha')),
        ...bravoTickets.map(t => toParticipant(t, 'bravo')),
      ],
      alphaScore: 0,
      bravoScore: 0,
      winnerTeam: null,
      battleCoinsWinner: ledger.config.arenaDefaultCoinsWinner * neededPerTeam,
      battleCoinsLoser: ledger.config.arenaDefaultCoinsLoser,
      readyDeadlineAt: new Date(nowMs + 90_000).toISOString(),
      countdownEndsAt: null,
      startedAt: null,
      endsAt: null,
      completedAt: null,
      createdAt: new Date(nowMs).toISOString(),
    };

    const usedIds = new Set(selected.map(s => s.userId));
    ledger.arenaQueue = ledger.arenaQueue.filter(q => !usedIds.has(q.userId));
    ledger.arenaMatches.unshift(match);
    if (ledger.arenaMatches.length > 500) {
      ledger.arenaMatches = ledger.arenaMatches.slice(0, 500);
    }

    opts.broadcastDomainEvent?.(
      'battle:arena_update',
      { matchId: match.id, status: match.status, match },
      match.participants.map(p => p.userId)
    );
    return match;
  };

  const requireSuperadmin = async (req: Request, res: Response) => {
    const admin = await resolveVerifiedSuperAdmin(req, opts.verifySuperAdminToken);
    if (!admin.ok || !admin.userId) {
      res.status(admin.status).json({ success: false, error: admin.error || 'Forbidden.' });
      return null;
    }
    return admin;
  };

  /**
   * Adds a persisted Aether Vision workout to every active Guild War joined by the
   * caller's current guild. This is an internal server callback; the public
   * contribution endpoint continues to require its own battle-scoped proof.
   */
  const applyVerifiedGuildWarContribution = async (params: {
    userId: string;
    idempotencyKey: string;
    exerciseType: string;
    durationMinutes: number;
    repetitions: number;
    verifiedWithAetherVision: boolean;
  }) => {
    if (!params.verifiedWithAetherVision || !params.userId || !params.idempotencyKey) {
      return { applied: false, pointsAwarded: 0, warIds: [] as string[] };
    }
    return withLock(() => {
      const ledger = readLedger();
      sweepTimeouts(ledger);
      if (checkNotSuspended(ledger, params.userId)) {
        return { applied: false, pointsAwarded: 0, warIds: [] as string[] };
      }
      const snap = resolveUserSnapshot(params.userId);
      const guild = snap.guild;
      if (!guild?.id) return { applied: false, pointsAwarded: 0, warIds: [] as string[] };
      const guildId = String(guild.id);
      const nowIso = new Date(getNowMs()).toISOString();
      const exercise = ARENA_EXERCISE_TEMPLATES.find(item => item.id === params.exerciseType);
      const reps = Math.max(0, Math.min(500, Math.round(Number(params.repetitions) || 0)));
      const minutes = Math.max(0, Math.min(180, Math.round(Number(params.durationMinutes) || 0)));
      const rawPoints = reps > 0
        ? Math.min(350, reps * (exercise?.pointsPerRep ?? 2))
        : Math.min(350, minutes * 4);
      if (rawPoints <= 0) return { applied: false, pointsAwarded: 0, warIds: [] as string[] };

      let pointsAwarded = 0;
      const warIds: string[] = [];
      for (const war of ledger.guildWars) {
        if (war.status !== 'active') continue;
        if (guildId !== war.challengerGuildId && guildId !== war.defenderGuildId) continue;
        if (snap.level < war.rules.minPlayerLevel) continue;
        const eventKey = 'guild-war-fitness:' + war.id + ':' + params.userId + ':' + params.idempotencyKey;
        if (ledger.usedIdempotencyKeys[eventKey]) continue;
        const weighted = war.rules.scoringMode === 'weighted_workouts'
          ? Math.round(rawPoints * 1.15)
          : rawPoints;
        const existing = war.contributions.find(item => item.userId === params.userId);
        const current = existing?.points ?? 0;
        const award = Math.max(0, Math.min(weighted, ledger.config.guildWarDailyContributionCap - current));
        ledger.usedIdempotencyKeys[eventKey] = nowIso;
        if (award <= 0) continue;
        if (existing) {
          existing.points += award;
          existing.verifiedSessions += 1;
          existing.lastContributedAt = nowIso;
        } else {
          war.contributions.push({
            userId: params.userId,
            username: snap.username,
            guildId,
            guildName: String(guild.name || 'Guild'),
            points: award,
            verifiedSessions: 1,
            territoryRegionId: war.territoryRegionId ?? null,
            lastContributedAt: nowIso,
          });
        }
        if (guildId === war.challengerGuildId) war.challengerScore += award;
        else war.defenderScore += award;
        refreshGuildContributorProjection(
          ledger,
          guildId,
          String(guild.name || 'Guild'),
          String(guild.tag || 'GLD'),
          ledger.userCountries[params.userId]?.code ?? null
        );
        settleGuildWarIfNeeded(ledger, war);
        pointsAwarded += award;
        warIds.push(war.id);
      }
      if (warIds.length > 0) {
        writeLedger(ledger);
        for (const warId of warIds) {
          const war = ledger.guildWars.find(item => item.id === warId);
          if (war) opts.broadcastDomainEvent?.('battle:guild_war_update', { warId, war });
        }
      }
      return { applied: pointsAwarded > 0, pointsAwarded, warIds };
    });
  };

  const registerRoutes = (app: Express) => {
    // 1. Overview & User-Controlled Country Selection
    app.get('/api/battle/overview', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const data = await withLock(() => {
        const ledger = readLedger();
        if (sweepTimeouts(ledger)) writeLedger(ledger);
        return buildOverviewPayload(ledger, auth.userId!);
      });
      res.json({ success: true, ...data });
    });

    app.post('/api/battle/country', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const code = String(body.countryCode || '').trim().toUpperCase();
      const country = BATTLE_COUNTRY_MAP.get(code);
      if (!country) {
        res.status(400).json({ success: false, error: 'Select a valid supported country code.' });
        return;
      }
      const result = await withLock(() => {
        const ledger = readLedger();
        const nowIso = new Date(getNowMs()).toISOString();
        ledger.userCountries[auth.userId!] = {
          code: country.code,
          name: country.name,
          updatedAt: nowIso,
        };
        for (const mode of VALID_MODES) {
          const k = `${ledger.config.seasonNumber}:${mode}:${auth.userId!}`;
          if (ledger.arenaLadders[k]) {
            ledger.arenaLadders[k].countryCode = country.code;
          }
        }
        writeLedger(ledger);
        return { code: country.code, name: country.name, continent: country.continent };
      });
      res.json({ success: true, country: result });
    });

    // 2. Country Tournaments
    app.get('/api/battle/tournaments', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const payload = await withLock(() => {
        const ledger = readLedger();
        if (sweepTimeouts(ledger)) writeLedger(ledger);
        return {
          tournaments: ledger.tournaments,
          userCountry: ledger.userCountries[auth.userId!] ?? null,
        };
      });
      res.json({ success: true, ...payload });
    });

    app.post('/api/battle/tournaments/:id/join', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const susp = checkNotSuspended(ledger, auth.userId!);
        if (susp) return { ok: false as const, status: 403, error: susp };

        const tourney = ledger.tournaments.find(t => t.id === req.params.id);
        if (!tourney) return { ok: false as const, status: 404, error: 'Tournament not found.' };
        if (tourney.status === 'completed' || tourney.status === 'cancelled' || tourney.stage === 'completed') {
          return { ok: false as const, status: 400, error: 'Tournament has already concluded.' };
        }

        const countryRec = ledger.userCountries[auth.userId!];
        const countryDef = countryRec ? getCountryByCode(countryRec.code) : null;
        if (!countryDef) {
          return {
            ok: false as const,
            status: 400,
            error: 'Select your country team first before joining a Country Tournament.',
          };
        }
        if (tourney.continentFilter && countryDef.continent !== tourney.continentFilter) {
          return {
            ok: false as const,
            status: 400,
            error: `This ${tourney.continentFilter} tournament only admits nations from ${tourney.continentFilter}.`,
          };
        }
        if (
          Array.isArray(tourney.allowedCountries) &&
          tourney.allowedCountries.length > 0 &&
          !tourney.allowedCountries.includes(countryDef.code)
        ) {
          return { ok: false as const, status: 400, error: 'Your selected country is not part of this tournament roster.' };
        }

        const snap = resolveUserSnapshot(auth.userId!);
        if (snap.level < tourney.minLevel) {
          return { ok: false as const, status: 400, error: `Requires Player Level ${tourney.minLevel}+.` };
        }

        const existing = tourney.participants.find(p => p.userId === auth.userId!);
        if (!existing) {
          tourney.participants.push({
            userId: auth.userId!,
            username: snap.username,
            countryCode: countryDef.code,
            countryName: countryDef.name,
            points: 0,
            verifiedWorkouts: 0,
            joinedAt: new Date(getNowMs()).toISOString(),
            lastContributionAt: null,
          });
          recomputeTournamentScores(tourney);
          writeLedger(ledger);
        }
        return { ok: true as const, tournament: tourney };
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, tournament: outcome.tournament });
    });

    app.post('/api/battle/tournaments/:id/contribute', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const tamperErr = hasForbiddenTamperFields(body);
      if (tamperErr) {
        res.status(400).json({ success: false, error: tamperErr });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const susp = checkNotSuspended(ledger, auth.userId!);
        if (susp) return { ok: false as const, status: 403, error: susp };

        const tourney = ledger.tournaments.find(t => t.id === req.params.id);
        if (!tourney) return { ok: false as const, status: 404, error: 'Tournament not found.' };
        if (tourney.status !== 'active' || tourney.stage === 'completed') {
          return { ok: false as const, status: 400, error: 'Tournament is not currently accepting active scores.' };
        }

        const participant = tourney.participants.find(p => p.userId === auth.userId!);
        if (!participant) {
          return { ok: false as const, status: 400, error: 'Join the tournament with your country team first.' };
        }

        const verified = verifyBattleFitnessProof({
          ledger,
          userId: auth.userId!,
          domain: 'country_tournament',
          referenceId: tourney.id,
          exerciseType: String(body.exerciseType || 'squat'),
          body,
        });
        if (!verified.ok) {
          if (verified.flagged) writeLedger(ledger);
          return { ok: false as const, status: verified.status, error: verified.error };
        }

        participant.points += verified.points;
        participant.verifiedWorkouts += 1;
        participant.lastContributionAt = new Date(getNowMs()).toISOString();
        recomputeTournamentScores(tourney);

        const coinsEarned = Math.max(8, Math.min(35, Math.round(verified.points * 0.2)));
        applyBattleCoinDelta(ledger, {
          userId: auth.userId!,
          delta: coinsEarned,
          source: `Country Tournament Contribution (${tourney.title})`,
          referenceId: tourney.id,
        });

        writeLedger(ledger);
        opts.broadcastDomainEvent?.('battle:tournament_update', {
          tournamentId: tourney.id,
          countryScores: tourney.countryScores,
        });
        return {
          ok: true as const,
          pointsAwarded: verified.points,
          coinsEarned,
          tournament: tourney,
        };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, ...outcome });
    });

    // 3. Guild Wars
    app.get('/api/battle/guild-wars', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const data = await withLock(() => {
        const ledger = readLedger();
        if (sweepTimeouts(ledger)) writeLedger(ledger);

        // Collect all known guilds from known profiles for opposing guild selection
        const knownGuildsMap = new Map<string, { id: string; name: string; tag: string }>();
        for (const uid of opts.getKnownUserIds?.() || []) {
          const g = resolveUserSnapshot(uid).guild;
          if (g?.id && g?.name) {
            knownGuildsMap.set(String(g.id), {
              id: String(g.id),
              name: String(g.name),
              tag: String(g.tag || 'GLD'),
            });
          }
        }

        // Seasonal guild championship leaderboard aggregated cleanly from completed & active wars
        const champMap = new Map<
          string,
          { guildId: string; guildName: string; guildTag: string; wins: number; totalPoints: number }
        >();
        for (const w of ledger.guildWars) {
          if (w.status !== 'active' && w.status !== 'completed') continue;
          const addScore = (gid: string, gname: string, gtag: string, pts: number) => {
            const cur = champMap.get(gid) || {
              guildId: gid,
              guildName: gname,
              guildTag: gtag,
              wins: 0,
              totalPoints: 0,
            };
            cur.totalPoints += pts;
            if (w.winnerGuildId === gid) cur.wins += 1;
            champMap.set(gid, cur);
          };
          addScore(w.challengerGuildId, w.challengerGuildName, w.challengerGuildTag, w.challengerScore);
          if (w.defenderGuildId && w.defenderGuildName) {
            addScore(w.defenderGuildId, w.defenderGuildName, w.defenderGuildTag || 'GLD', w.defenderScore);
          }
        }

        // Territory map control projection
        const territories = TERRITORY_BLUEPRINTS.map(bp => {
          const latestWar = ledger.guildWars.find(
            w => w.format === 'territory' && w.territoryRegionId === bp.id && w.status === 'completed'
          );
          const activeWar = ledger.guildWars.find(
            w => w.format === 'territory' && w.territoryRegionId === bp.id && w.status === 'active'
          );
          return {
            ...bp,
            ownerGuildId: latestWar?.winnerGuildId ?? null,
            ownerGuildName: latestWar?.winnerGuildName ?? null,
            activeWarId: activeWar?.id ?? null,
            activeChallenger: activeWar?.challengerGuildName ?? null,
            activeDefender: activeWar?.defenderGuildName ?? null,
          };
        });

        const snap = resolveUserSnapshot(auth.userId!);
        return {
          wars: ledger.guildWars,
          myGuild: snap.guild,
          knownGuilds: Array.from(knownGuildsMap.values()),
          territories,
          seasonalChampionship: Array.from(champMap.values()).sort(
            (a, b) => b.wins - a.wins || b.totalPoints - a.totalPoints
          ),
        };
      });
      res.json({ success: true, ...data });
    });

    app.post('/api/battle/guild-wars/declare', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const format = String(body.format || 'open').trim() as GuildWarFormat;
      if (!['open', 'rival', 'territory', 'championship'].includes(format)) {
        res.status(400).json({ success: false, error: 'Unsupported Guild War format.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const susp = checkNotSuspended(ledger, auth.userId!);
        if (susp) return { ok: false as const, status: 403, error: susp };

        const snap = resolveUserSnapshot(auth.userId!);
        const myGuild = snap.guild;
        if (!myGuild?.id) {
          return { ok: false as const, status: 400, error: 'Join or lead a guild before declaring a Guild War.' };
        }
        const role = String(myGuild.role || '').toLowerCase();
        if (role && role !== 'leader' && role !== 'officer') {
          return { ok: false as const, status: 403, error: 'Only Guild Leaders or Officers may declare Guild Wars.' };
        }

        const myGuildId = String(myGuild.id);
        const defenderGuildId = body.defenderGuildId ? String(body.defenderGuildId).trim() : null;
        if (defenderGuildId && defenderGuildId === myGuildId) {
          return { ok: false as const, status: 400, error: 'Cannot declare war against your own guild.' };
        }

        // Anti-repeat-opponent farming guard on Rival Wars (48h cooldown between same guilds)
        if (format === 'rival' && defenderGuildId) {
          const cooldownMs = ledger.config.rivalWarCooldownHours * 60 * 60 * 1000;
          const nowMs = getNowMs();
          const recentSamePair = ledger.guildWars.find(
            w =>
              ((w.challengerGuildId === myGuildId && w.defenderGuildId === defenderGuildId) ||
                (w.challengerGuildId === defenderGuildId && w.defenderGuildId === myGuildId)) &&
              nowMs - Date.parse(w.createdAt) < cooldownMs &&
              w.status !== 'rejected' &&
              w.status !== 'cancelled'
          );
          if (recentSamePair) {
            return {
              ok: false as const,
              status: 429,
              error: `Cooldown active: wait ${ledger.config.rivalWarCooldownHours}h before remaking a Rival War with the same guild.`,
            };
          }
        }

        const preset = GUILD_WAR_FORMAT_PRESETS[format].defaultRules;
        const customRules = body.rules && typeof body.rules === 'object' ? body.rules : {};
        const rules: GuildWarRuleConfig = {
          durationHours: Math.max(2, Math.min(168, Number(customRules.durationHours ?? preset.durationHours))),
          minEligibleMembers: Math.max(1, Math.min(25, Number(customRules.minEligibleMembers ?? preset.minEligibleMembers))),
          scoringMode: customRules.scoringMode || preset.scoringMode,
          victoryCondition: customRules.victoryCondition || preset.victoryCondition,
          targetPoints: customRules.targetPoints ? Math.max(50, Number(customRules.targetPoints)) : preset.targetPoints,
          rewardBattleCoins: Math.max(50, Math.min(1000, Number(customRules.rewardBattleCoins ?? preset.rewardBattleCoins))),
          minPlayerLevel: Math.max(1, Math.min(100, Number(customRules.minPlayerLevel ?? preset.minPlayerLevel))),
        };

        const territory = body.territoryRegionId
          ? TERRITORY_BLUEPRINTS.find(t => t.id === String(body.territoryRegionId))
          : TERRITORY_BLUEPRINTS[0];

        const nowMs = getNowMs();
        const nowIso = new Date(nowMs).toISOString();
        const isInstantOpen = format === 'open' || format === 'championship' || !defenderGuildId;

        const war: GuildWarRecord = {
          id: `gwar_${crypto.randomUUID()}`,
          title:
            String(body.title || '').trim() ||
            `${String(myGuild.name)} — ${GUILD_WAR_FORMAT_PRESETS[format].label}`,
          format,
          status: isInstantOpen ? 'active' : 'pending',
          challengerGuildId: myGuildId,
          challengerGuildName: String(myGuild.name || 'Challenger Guild'),
          challengerGuildTag: String(myGuild.tag || 'GLD'),
          defenderGuildId,
          defenderGuildName: body.defenderGuildName ? String(body.defenderGuildName) : null,
          defenderGuildTag: body.defenderGuildTag ? String(body.defenderGuildTag) : null,
          territoryRegionId: format === 'territory' ? territory?.id ?? null : null,
          territoryRegionName: format === 'territory' ? territory?.name ?? null : null,
          rules,
          challengerScore: 0,
          defenderScore: 0,
          winnerGuildId: null,
          winnerGuildName: null,
          declaredByUserId: auth.userId!,
          acceptedByUserId: null,
          createdAt: nowIso,
          startsAt: isInstantOpen ? nowIso : null,
          endsAt: isInstantOpen
            ? new Date(nowMs + rules.durationHours * 3600 * 1000).toISOString()
            : null,
          resolvedAt: null,
          contributions: [],
        };

        ledger.guildWars.unshift(war);
        writeLedger(ledger);
        opts.broadcastDomainEvent?.('battle:guild_war_update', { warId: war.id, war });
        return { ok: true as const, war };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.status(201).json({ success: true, war: outcome.war });
    });

    app.post('/api/battle/guild-wars/:id/respond', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const decision = String(body.decision || '').trim().toLowerCase();
      if (decision !== 'accept' && decision !== 'reject') {
        res.status(400).json({ success: false, error: 'Decision must be "accept" or "reject".' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const war = ledger.guildWars.find(w => w.id === req.params.id);
        if (!war) return { ok: false as const, status: 404, error: 'Guild War not found.' };
        if (war.status !== 'pending' && !(war.status === 'active' && !war.defenderGuildId && decision === 'accept')) {
          return { ok: false as const, status: 400, error: 'Guild War can no longer be accepted or rejected.' };
        }

        const snap = resolveUserSnapshot(auth.userId!);
        const myGuild = snap.guild;
        if (!myGuild?.id) return { ok: false as const, status: 400, error: 'Guild membership required.' };
        if (String(myGuild.id) === war.challengerGuildId) {
          return { ok: false as const, status: 400, error: 'Cannot respond to your own guild challenge.' };
        }
        if (war.defenderGuildId && String(myGuild.id) !== war.defenderGuildId) {
          return { ok: false as const, status: 403, error: 'This challenge is addressed to another guild.' };
        }

        const nowMs = getNowMs();
        if (decision === 'reject') {
          war.status = 'rejected';
          war.resolvedAt = new Date(nowMs).toISOString();
        } else {
          war.defenderGuildId = String(myGuild.id);
          war.defenderGuildName = String(myGuild.name || 'Defender Guild');
          war.defenderGuildTag = String(myGuild.tag || 'DEF');
          war.acceptedByUserId = auth.userId!;
          war.status = 'active';
          war.startsAt = war.startsAt || new Date(nowMs).toISOString();
          war.endsAt =
            war.endsAt ||
            new Date(nowMs + war.rules.durationHours * 3600 * 1000).toISOString();
        }
        writeLedger(ledger);
        opts.broadcastDomainEvent?.('battle:guild_war_update', { warId: war.id, war });
        return { ok: true as const, war };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, war: outcome.war });
    });

    app.post('/api/battle/guild-wars/:id/contribute', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const tamperErr = hasForbiddenTamperFields(body);
      if (tamperErr) {
        res.status(400).json({ success: false, error: tamperErr });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const susp = checkNotSuspended(ledger, auth.userId!);
        if (susp) return { ok: false as const, status: 403, error: susp };

        const war = ledger.guildWars.find(w => w.id === req.params.id);
        if (!war) return { ok: false as const, status: 404, error: 'Guild War not found.' };
        if (war.status !== 'active') {
          return { ok: false as const, status: 400, error: 'Guild War is not active.' };
        }

        const snap = resolveUserSnapshot(auth.userId!);
        const myGuild = snap.guild;
        if (!myGuild?.id) return { ok: false as const, status: 400, error: 'You must belong to a guild.' };
        const myGuildId = String(myGuild.id);
        if (myGuildId !== war.challengerGuildId && myGuildId !== war.defenderGuildId) {
          return {
            ok: false as const,
            status: 403,
            error: 'Your guild is not a participant in this Guild War.',
          };
        }
        if (snap.level < war.rules.minPlayerLevel) {
          return {
            ok: false as const,
            status: 400,
            error: `Requires Player Level ${war.rules.minPlayerLevel}+ to score in this war.`,
          };
        }

        const verified = verifyBattleFitnessProof({
          ledger,
          userId: auth.userId!,
          domain: 'guild_war',
          referenceId: war.id,
          exerciseType: String(body.exerciseType || 'squat'),
          body,
        });
        if (!verified.ok) {
          if (verified.flagged) writeLedger(ledger);
          return { ok: false as const, status: verified.status, error: verified.error };
        }

        const weightedPoints =
          war.rules.scoringMode === 'weighted_workouts'
            ? Math.round(verified.points * 1.15)
            : verified.points;

        const existingContrib = war.contributions.find(c => c.userId === auth.userId!);
        const curUserPts = existingContrib?.points ?? 0;
        const cap = ledger.config.guildWarDailyContributionCap;
        const awardPts = Math.max(0, Math.min(weightedPoints, cap - curUserPts));
        if (awardPts <= 0) {
          return {
            ok: false as const,
            status: 400,
            error: `Member contribution cap (${cap} pts) reached for this Guild War to prevent alt farming.`,
          };
        }

        if (existingContrib) {
          existingContrib.points += awardPts;
          existingContrib.verifiedSessions += 1;
          existingContrib.lastContributedAt = new Date(getNowMs()).toISOString();
        } else {
          war.contributions.push({
            userId: auth.userId!,
            username: snap.username,
            guildId: myGuildId,
            guildName: String(myGuild.name || 'Guild'),
            points: awardPts,
            verifiedSessions: 1,
            territoryRegionId: war.territoryRegionId ?? null,
            lastContributedAt: new Date(getNowMs()).toISOString(),
          });
        }

        if (myGuildId === war.challengerGuildId) {
          war.challengerScore += awardPts;
        } else {
          war.defenderScore += awardPts;
        }

        refreshGuildContributorProjection(
          ledger,
          myGuildId,
          String(myGuild.name || 'Guild'),
          String(myGuild.tag || 'GLD'),
          ledger.userCountries[auth.userId!]?.code ?? null
        );
        settleGuildWarIfNeeded(ledger, war);
        writeLedger(ledger);
        opts.broadcastDomainEvent?.('battle:guild_war_update', { warId: war.id, war });
        return { ok: true as const, pointsAwarded: awardPts, war };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, ...outcome });
    });

    // 4. Arena — Live Fitness PvP (1v1, 2v2, 4v4)
    app.get('/api/battle/arena/state', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const modeParam = VALID_MODES.includes(req.query.mode as ArenaMode)
        ? (req.query.mode as ArenaMode)
        : '1v1';
      const searchQ = String(req.query.search || '').trim().toLowerCase();

      const data = await withLock(() => {
        const ledger = readLedger();
        if (sweepTimeouts(ledger)) writeLedger(ledger);
        const season = ledger.config.seasonNumber;
        const mySnap = resolveUserSnapshot(auth.userId!);

        const myLadders = {
          '1v1': ensureArenaLadder(ledger, auth.userId!, '1v1', season),
          '2v2': ensureArenaLadder(ledger, auth.userId!, '2v2', season),
          '4v4': ensureArenaLadder(ledger, auth.userId!, '4v4', season),
        };

        // Leaderboard strictly isolated per mode
        const leaderboard = Object.values(ledger.arenaLadders)
          .filter(entry => entry.seasonNumber === season && entry.mode === modeParam)
          .map(entry => {
            const snap = resolveUserSnapshot(entry.userId);
            return {
              ...entry,
              username: snap.username,
              avatarUrl: snap.avatarUrl ?? entry.avatarUrl ?? null,
              battlePoints: Math.max(0, Math.round(entry.battlePoints ?? 0)),
              rankTier: entry.rankTier || resolveCompetitiveRank(entry.battlePoints ?? 0).tier,
            };
          })
          .sort((a, b) => (b.battlePoints ?? 0) - (a.battlePoints ?? 0) || b.rating - a.rating || b.wins - a.wins)
          .slice(0, 100);

        const queueTicket = ledger.arenaQueue.find(q => q.userId === auth.userId!) || null;
        const myMatches = ledger.arenaMatches.filter(m =>
          m.participants.some(p => p.userId === auth.userId!)
        );
        const activeMatch =
          myMatches.find(m => ['ready_check', 'countdown', 'live'].includes(m.status)) || null;
        const pendingInvites = myMatches.filter(
          m =>
            m.status === 'inviting' &&
            m.participants.some(p => p.userId === auth.userId! && !p.inviteAccepted)
        );
        const outgoingInvites = myMatches.filter(
          m => m.status === 'inviting' && m.createdByUserId === auth.userId!
        );
        const history = myMatches
          .filter(m => ['completed', 'voided', 'disputed', 'cancelled'].includes(m.status))
          .slice(0, 20);

        // Real non-bot, non-blocked opponents
        const candidates: ArenaOpponentCandidate[] = [];
        for (const uid of opts.getKnownUserIds?.() || []) {
          if (uid === auth.userId! || isBotOrPlaceholderId(uid)) continue;
          const other = resolveUserSnapshot(uid);
          if (mySnap.blockedIds.includes(uid) || other.blockedIds.includes(auth.userId!)) continue;
          if (getActiveSuspension(ledger, uid).suspended) continue;
          if (searchQ && !other.username.toLowerCase().includes(searchQ)) continue;
          const l1 = ensureArenaLadder(ledger, uid, '1v1', season);
          const l2 = ensureArenaLadder(ledger, uid, '2v2', season);
          const l4 = ensureArenaLadder(ledger, uid, '4v4', season);
          candidates.push({
            userId: uid,
            username: other.username,
            avatarUrl: other.avatarUrl,
            characterClass: other.characterClass,
            level: other.level,
            countryCode: ledger.userCountries[uid]?.code ?? null,
            presenceStatus: opts.getPresenceStatus
              ? opts.getPresenceStatus(uid, auth.userId!)
              : 'offline',
            ratings: {
              '1v1': {
                rating: l1.rating,
                division: l1.division,
                battlePoints: l1.battlePoints ?? 0,
                rankTier: l1.rankTier || resolveCompetitiveRank(l1.battlePoints ?? 0).tier,
                wins: l1.wins,
                losses: l1.losses,
              },
              '2v2': {
                rating: l2.rating,
                division: l2.division,
                battlePoints: l2.battlePoints ?? 0,
                rankTier: l2.rankTier || resolveCompetitiveRank(l2.battlePoints ?? 0).tier,
                wins: l2.wins,
                losses: l2.losses,
              },
              '4v4': {
                rating: l4.rating,
                division: l4.division,
                battlePoints: l4.battlePoints ?? 0,
                rankTier: l4.rankTier || resolveCompetitiveRank(l4.battlePoints ?? 0).tier,
                wins: l4.wins,
                losses: l4.losses,
              },
            },
          });
        }

        return {
          seasonNumber: season,
          mode: modeParam,
          ladders: myLadders,
          leaderboard,
          queueTicket,
          activeMatch,
          pendingInvites,
          outgoingInvites,
          history,
          opponents: candidates.slice(0, 25),
          exercises: ARENA_EXERCISE_TEMPLATES,
        };
      });

      res.json({ success: true, ...data });
    });

    app.post('/api/battle/arena/queue/join', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mode = (VALID_MODES.includes(body.mode) ? body.mode : '1v1') as ArenaMode;
      const queueType: ArenaQueueType = body.queueType === 'casual' ? 'casual' : 'ranked';
      const exId = (ARENA_EXERCISE_TEMPLATES.some(e => e.id === body.exerciseId)
        ? body.exerciseId
        : 'squat') as ArenaExerciseTemplate['id'];

      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const susp = checkNotSuspended(ledger, auth.userId!);
        if (susp) return { ok: false as const, status: 403, error: susp };

        const existingMatch = ledger.arenaMatches.find(
          m =>
            ['ready_check', 'countdown', 'live'].includes(m.status) &&
            m.participants.some(p => p.userId === auth.userId!)
        );
        if (existingMatch) {
          return { ok: false as const, status: 409, error: 'Finish or resolve your active Arena match first.' };
        }

        const ladder = ensureArenaLadder(ledger, auth.userId!, mode, ledger.config.seasonNumber);
        const snap = resolveUserSnapshot(auth.userId!);

        ledger.arenaQueue = ledger.arenaQueue.filter(q => q.userId !== auth.userId!);
        const ticket: ArenaQueueTicket = {
          id: `q_${crypto.randomUUID()}`,
          userId: auth.userId!,
          username: snap.username,
          mode,
          queueType,
          rating: ladder.rating,
          division: ladder.division,
          preferredExerciseId: exId,
          enqueuedAt: new Date(getNowMs()).toISOString(),
        };
        ledger.arenaQueue.push(ticket);

        const matched = tryMatchQueue(ledger, mode, queueType);
        writeLedger(ledger);
        return {
          ok: true as const,
          ticket: matched ? null : ticket,
          matchedMatch: matched,
        };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, ...outcome });
    });

    app.post('/api/battle/arena/queue/leave', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      await withLock(() => {
        const ledger = readLedger();
        ledger.arenaQueue = ledger.arenaQueue.filter(q => q.userId !== auth.userId!);
        writeLedger(ledger);
      });
      res.json({ success: true });
    });

    app.post('/api/battle/arena/invite', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mode = (VALID_MODES.includes(body.mode) ? body.mode : '1v1') as ArenaMode;
      const queueType: ArenaQueueType = body.queueType === 'casual' ? 'casual' : 'ranked';
      const exId = (ARENA_EXERCISE_TEMPLATES.some(e => e.id === body.exerciseId)
        ? body.exerciseId
        : 'squat') as ArenaExerciseTemplate['id'];
      const alphaInvitees: string[] = Array.isArray(body.alphaUserIds)
        ? body.alphaUserIds.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      const bravoInvitees: string[] = Array.isArray(body.bravoUserIds)
        ? body.bravoUserIds.map((s: unknown) => String(s).trim()).filter(Boolean)
        : body.opponentId
        ? [String(body.opponentId).trim()]
        : [];

      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const susp = checkNotSuspended(ledger, auth.userId!);
        if (susp) return { ok: false as const, status: 403, error: susp };

        const teamSize = teamSizeForMode(mode);
        const alphaIds: string[] = Array.from(new Set([auth.userId!, ...alphaInvitees])).slice(0, teamSize);
        const bravoIds: string[] = Array.from(new Set(bravoInvitees)).filter(id => !alphaIds.includes(id)).slice(0, teamSize);

        if (alphaIds.length !== teamSize || bravoIds.length !== teamSize) {
          return {
            ok: false as const,
            status: 400,
            error: `${mode} match requires ${teamSize} player(s) on Alpha and ${teamSize} player(s) on Bravo.`,
          };
        }

        const allIds = [...alphaIds, ...bravoIds];
        for (const id of allIds) {
          if (isBotOrPlaceholderId(id)) {
            return { ok: false as const, status: 400, error: 'Simulated or bot opponents are prohibited.' };
          }
          if (getActiveSuspension(ledger, id).suspended) {
            return { ok: false as const, status: 400, error: 'One or more invited players have a competitive suspension.' };
          }
        }

        const mySnap = resolveUserSnapshot(auth.userId!);
        for (const id of allIds) {
          if (id === auth.userId!) continue;
          const oSnap = resolveUserSnapshot(id);
          if (mySnap.blockedIds.includes(id) || oSnap.blockedIds.includes(auth.userId!)) {
            return { ok: false as const, status: 403, error: 'Cannot invite blocked users.' };
          }
        }

        const exercise =
          ARENA_EXERCISE_TEMPLATES.find(e => e.id === exId) || ARENA_EXERCISE_TEMPLATES[0];
        const durationSeconds = Math.min(
          ARENA_MAX_MATCH_DURATION_SECONDS,
          Math.max(60, Number(body.durationSeconds || exercise.maxDurationSeconds))
        );

        const mkPart = (uid: string, team: ArenaTeamSide): ArenaMatchParticipant => {
          const snap = resolveUserSnapshot(uid);
          const ladder = ensureArenaLadder(ledger, uid, mode, ledger.config.seasonNumber);
          const bp = Math.max(0, Math.round(ladder.battlePoints ?? 0));
          const rank = ladder.rankTier || resolveCompetitiveRank(bp).tier;
          return {
            userId: uid,
            username: snap.username,
            avatarUrl: snap.avatarUrl,
            characterClass: snap.characterClass,
            level: snap.level,
            countryCode: ledger.userCountries[uid]?.code ?? null,
            team,
            ready: false,
            inviteAccepted: uid === auth.userId!,
            verifiedReps: 0,
            score: 0,
            submittedAt: null,
            disconnected: false,
            cameraVerified: false,
            ratingBefore: ladder.rating,
            ratingDelta: 0,
            divisionAfter: ladder.division,
            battlePointsBefore: bp,
            battlePointsDelta: 0,
            battlePointsAfter: bp,
            rankTierBefore: rank,
            rankTierAfter: rank,
          };
        };

        const nowMs = getNowMs();
        const match: ArenaMatchRecord = {
          id: `arena_${crypto.randomUUID()}`,
          mode,
          queueType,
          seasonNumber: ledger.config.seasonNumber,
          status: 'inviting',
          exercise,
          durationSeconds,
          createdByUserId: auth.userId!,
          participants: [
            ...alphaIds.map(id => mkPart(id, 'alpha')),
            ...bravoIds.map(id => mkPart(id, 'bravo')),
          ],
          alphaScore: 0,
          bravoScore: 0,
          winnerTeam: null,
          battleCoinsWinner: ledger.config.arenaDefaultCoinsWinner * teamSize,
          battleCoinsLoser: ledger.config.arenaDefaultCoinsLoser,
          readyDeadlineAt: new Date(nowMs + 10 * 60 * 1000).toISOString(),
          countdownEndsAt: null,
          startedAt: null,
          endsAt: null,
          completedAt: null,
          rematchFromMatchId: body.rematchFromMatchId ? String(body.rematchFromMatchId) : null,
          createdAt: new Date(nowMs).toISOString(),
        };

        ledger.arenaMatches.unshift(match);
        writeLedger(ledger);
        opts.broadcastDomainEvent?.('battle:invite', { matchId: match.id, match }, allIds);
        return { ok: true as const, match };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.status(201).json({ success: true, match: outcome.match });
    });

    app.post('/api/battle/arena/invite/:id/respond', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const decision = String(req.body?.decision || '').trim().toLowerCase();
      if (decision !== 'accept' && decision !== 'decline') {
        res.status(400).json({ success: false, error: 'Decision must be "accept" or "decline".' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const match = ledger.arenaMatches.find(m => m.id === req.params.id);
        if (!match) return { ok: false as const, status: 404, error: 'Match invite not found.' };
        if (match.status !== 'inviting') {
          return { ok: false as const, status: 400, error: 'Match invite is no longer open.' };
        }
        const participant = match.participants.find(p => p.userId === auth.userId!);
        if (!participant) {
          return { ok: false as const, status: 403, error: 'You are not invited to this match.' };
        }
        if (decision === 'decline') {
          match.status = 'cancelled';
          match.completedAt = new Date(getNowMs()).toISOString();
        } else {
          participant.inviteAccepted = true;
          if (match.participants.every(p => p.inviteAccepted)) {
            match.status = 'ready_check';
            match.readyDeadlineAt = new Date(getNowMs() + 90_000).toISOString();
          }
        }
        writeLedger(ledger);
        opts.broadcastDomainEvent?.(
          'battle:arena_update',
          { matchId: match.id, status: match.status, match },
          match.participants.map(p => p.userId)
        );
        return { ok: true as const, match };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, match: outcome.match });
    });

    app.post('/api/battle/arena/match/:id/ready', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const match = ledger.arenaMatches.find(m => m.id === req.params.id);
        if (!match) return { ok: false as const, status: 404, error: 'Arena match not found.' };
        if (match.status !== 'ready_check') {
          return { ok: false as const, status: 400, error: `Cannot ready during "${match.status}" stage.` };
        }
        const participant = match.participants.find(p => p.userId === auth.userId!);
        if (!participant) {
          return { ok: false as const, status: 403, error: 'You are not in this Arena match.' };
        }
        participant.ready = true;
        if (match.participants.every(p => p.ready)) {
          const nowMs = getNowMs();
          const countdownMs = 4000;
          match.status = 'countdown';
          match.countdownEndsAt = new Date(nowMs + countdownMs).toISOString();
        }
        writeLedger(ledger);
        opts.broadcastDomainEvent?.(
          'battle:arena_update',
          { matchId: match.id, status: match.status, match },
          match.participants.map(p => p.userId)
        );
        return { ok: true as const, match };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, match: outcome.match });
    });

    app.post('/api/battle/arena/match/:id/submit', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const tamperErr = hasForbiddenTamperFields(body);
      if (tamperErr) {
        res.status(400).json({ success: false, error: tamperErr });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const susp = checkNotSuspended(ledger, auth.userId!);
        if (susp) return { ok: false as const, status: 403, error: susp };

        const match = ledger.arenaMatches.find(m => m.id === req.params.id);
        if (!match) return { ok: false as const, status: 404, error: 'Arena match not found.' };
        if (match.status === 'countdown' && match.countdownEndsAt && Date.parse(match.countdownEndsAt) <= getNowMs()) {
          match.status = 'live';
          match.startedAt = new Date(getNowMs()).toISOString();
          match.endsAt = new Date(getNowMs() + match.durationSeconds * 1000).toISOString();
        }
        if (match.status !== 'live') {
          return { ok: false as const, status: 400, error: `Match is "${match.status}" and not accepting live submissions.` };
        }

        const participant = match.participants.find(p => p.userId === auth.userId!);
        if (!participant) {
          return { ok: false as const, status: 403, error: 'You are not a participant in this match.' };
        }

        // Enforce identical challenge exercise rules across all participants
        const verified = verifyBattleFitnessProof({
          ledger,
          userId: auth.userId!,
          domain: 'arena',
          referenceId: match.id,
          exerciseType: match.exercise.id,
          body: { ...body, exerciseType: match.exercise.id },
        });
        if (!verified.ok) {
          if (verified.flagged) writeLedger(ledger);
          return { ok: false as const, status: verified.status, error: verified.error };
        }

        // Re-score strictly using match.exercise.pointsPerRep and capped duration
        const computedScore = verified.verifiedReps * match.exercise.pointsPerRep;
        participant.verifiedReps = verified.verifiedReps;
        participant.score = computedScore;
        participant.cameraVerified = verified.cameraVerified;
        participant.submittedAt = new Date(getNowMs()).toISOString();

        match.alphaScore = match.participants
          .filter(p => p.team === 'alpha')
          .reduce((s, p) => s + p.score, 0);
        match.bravoScore = match.participants
          .filter(p => p.team === 'bravo')
          .reduce((s, p) => s + p.score, 0);

        if (match.participants.every(p => Boolean(p.submittedAt))) {
          finalizeArenaMatchInternal(ledger, match);
        }

        writeLedger(ledger);
        opts.broadcastDomainEvent?.(
          'battle:arena_update',
          { matchId: match.id, status: match.status, match },
          match.participants.map(p => p.userId)
        );
        return { ok: true as const, match, verifiedReps: verified.verifiedReps, computedScore };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, ...outcome });
    });

    app.post('/api/battle/arena/match/:id/finalize', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const outcome = await withLock(() => {
        const ledger = readLedger();
        sweepTimeouts(ledger);
        const match = ledger.arenaMatches.find(m => m.id === req.params.id);
        if (!match) return { ok: false as const, status: 404, error: 'Match not found.' };
        if (!match.participants.some(p => p.userId === auth.userId!)) {
          return { ok: false as const, status: 403, error: 'Forbidden.' };
        }
        finalizeArenaMatchInternal(ledger, match);
        writeLedger(ledger);
        return { ok: true as const, match };
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, match: outcome.match });
    });

    app.post('/api/battle/arena/match/:id/forfeit', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const outcome = await withLock(() => {
        const ledger = readLedger();
        const match = ledger.arenaMatches.find(m => m.id === req.params.id);
        if (!match) return { ok: false as const, status: 404, error: 'Match not found.' };
        const me = match.participants.find(p => p.userId === auth.userId!);
        if (!me) return { ok: false as const, status: 403, error: 'Forbidden.' };
        me.disconnected = true;
        if (match.mode === '1v1') {
          finalizeArenaMatchInternal(ledger, match, {
            forceWinnerTeam: me.team === 'alpha' ? 'bravo' : 'alpha',
          });
        }
        writeLedger(ledger);
        return { ok: true as const, match };
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, match: outcome.match });
    });

    app.post('/api/battle/arena/match/:id/dispute', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const reason = String(req.body?.reason || '').trim();
      const details = String(req.body?.details || '').trim();
      if (!reason) {
        res.status(400).json({ success: false, error: 'Dispute reason is required.' });
        return;
      }
      const outcome = await withLock(() => {
        const ledger = readLedger();
        const match = ledger.arenaMatches.find(m => m.id === req.params.id);
        if (!match) return { ok: false as const, status: 404, error: 'Match not found.' };
        if (!match.participants.some(p => p.userId === auth.userId!)) {
          return { ok: false as const, status: 403, error: 'Only match participants can dispute a result.' };
        }
        const snap = resolveUserSnapshot(auth.userId!);
        const dispute: BattleMatchDispute = {
          id: `disp_${crypto.randomUUID()}`,
          matchId: match.id,
          reporterId: auth.userId!,
          reporterUsername: snap.username,
          reason: reason.slice(0, 120),
          details: details.slice(0, 600),
          status: 'open',
          createdAt: new Date(getNowMs()).toISOString(),
        };
        ledger.disputes.unshift(dispute);
        writeLedger(ledger);
        return { ok: true as const, dispute };
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.status(201).json({ success: true, dispute: outcome.dispute });
    });

    // 4B. Competitive Ranked System (18 Tiers, Isolated Ladders, Top 100 Global/Country/Friends, Season History)
    app.get('/api/battle/ranked/overview', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const data = await withLock(() => {
        const ledger = readLedger();
        if (sweepTimeouts(ledger)) writeLedger(ledger);
        const season = ledger.config.seasonNumber;
        const snap = resolveUserSnapshot(auth.userId!);
        const myGuildId = snap.guild?.id ? String(snap.guild.id) : null;

        const l1 = toRankedStanding(ensureArenaLadder(ledger, auth.userId!, '1v1', season));
        const l2 = toRankedStanding(ensureArenaLadder(ledger, auth.userId!, '2v2', season));
        const l4 = toRankedStanding(ensureArenaLadder(ledger, auth.userId!, '4v4', season));

        let guildStanding: GuildRankedStanding | null = null;
        if (myGuildId) {
          refreshGuildContributorProjection(
            ledger,
            myGuildId,
            String(snap.guild?.name || 'My Guild'),
            String(snap.guild?.tag || 'GLD'),
            ledger.userCountries[auth.userId!]?.code ?? null
          );
          guildStanding = ensureGuildRankedStanding(ledger, {
            guildId: myGuildId,
            guildName: String(snap.guild?.name || 'My Guild'),
            guildTag: String(snap.guild?.tag || 'GLD'),
            countryCode: ledger.userCountries[auth.userId!]?.code ?? null,
            seasonNumber: season,
          });
        }

        const myMatchIds = new Set(
          ledger.arenaMatches
            .filter(m => m.participants.some(p => p.userId === auth.userId!))
            .map(m => m.id)
        );
        const recentTransactions = ledger.rankedTransactions
          .filter(tx => {
            if (tx.category === 'guild') return false;
            return myMatchIds.has(tx.matchOrWarId);
          })
          .slice(0, 25);

        const seasonHistory = ledger.seasonHistory
          .filter(h => h.userId === auth.userId! || (myGuildId && h.guildId === myGuildId))
          .slice(0, 40);

        const seasonInfo: RankedSeasonInfo = {
          seasonNumber: season,
          seasonName: ledger.config.seasonName,
          seasonStartsAt: ledger.config.seasonStartsAt,
          seasonEndsAt: ledger.config.seasonEndsAt,
          durationDays: RANKED_SEASON_DURATION_DAYS,
        };

        return {
          season: seasonInfo,
          standings: {
            solo_1v1: l1,
            team_2v2: l2,
            team_4v4: l4,
            guild: guildStanding,
          },
          recentTransactions,
          seasonHistory,
          seasonalRewardTiers: RANKED_SEASON_REWARDS,
        };
      });
      res.json({ success: true, ...data });
    });

    app.get('/api/battle/ranked/leaderboard', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const catParam = String(req.query.category || 'solo_1v1').trim() as RankedCategory;
      const category: RankedCategory = ['solo_1v1', 'team_2v2', 'team_4v4', 'guild'].includes(catParam)
        ? catParam
        : 'solo_1v1';
      const scopeParam = String(req.query.scope || 'global').trim();
      const scope: 'global' | 'country' | 'friends' =
        scopeParam === 'country' || scopeParam === 'friends' ? scopeParam : 'global';
      const limit = Math.max(1, Math.min(100, Number(req.query.limit || 100)));

      const data = await withLock(() => {
        const ledger = readLedger();
        if (sweepTimeouts(ledger)) writeLedger(ledger);
        const season = ledger.config.seasonNumber;
        const mySnap = resolveUserSnapshot(auth.userId!);
        const myCountry =
          (typeof req.query.countryCode === 'string' && req.query.countryCode.trim().toUpperCase()) ||
          ledger.userCountries[auth.userId!]?.code ||
          null;
        const friendSet = new Set<string>([auth.userId!, ...mySnap.friendIds]);

        let rows: RankedLeaderboardEntry[] = [];

        if (category === 'guild') {
          const allGuilds = Object.values(ledger.guildRankedStandings).filter(
            g => g.seasonNumber === season
          );
          const friendGuildIds = new Set<string>();
          if (mySnap.guild?.id) friendGuildIds.add(String(mySnap.guild.id));
          for (const fid of friendSet) {
            const g = resolveUserSnapshot(fid).guild;
            if (g?.id) friendGuildIds.add(String(g.id));
          }

          const filtered = allGuilds.filter(g => {
            if (scope === 'country') {
              return myCountry ? g.countryCode === myCountry : true;
            }
            if (scope === 'friends') {
              return friendGuildIds.has(g.guildId);
            }
            return true;
          });

          filtered.sort(
            (a, b) =>
              b.battlePoints - a.battlePoints ||
              b.wins - a.wins ||
              b.winRate - a.winRate ||
              b.totalWarPoints - a.totalWarPoints
          );

          rows = filtered.slice(0, limit).map((g, idx) => ({
            position: idx + 1,
            category: 'guild',
            entityId: g.guildId,
            displayName: g.guildName,
            subtitleTag: `[${g.guildTag}]`,
            avatarUrl: g.topContributors[0]?.avatarUrl ?? null,
            countryCode: g.countryCode,
            battlePoints: g.battlePoints,
            rankTier: g.rankTier,
            wins: g.wins,
            losses: g.losses,
            draws: g.draws,
            winRate: g.winRate,
            currentWinStreak: g.currentWinStreak,
            contributorCount: g.contributorCount,
          }));
        } else {
          const mode: ArenaMode =
            category === 'team_2v2' ? '2v2' : category === 'team_4v4' ? '4v4' : '1v1';
          ensureArenaLadder(ledger, auth.userId!, mode, season);

          const entries = Object.values(ledger.arenaLadders)
            .filter(e => e.seasonNumber === season && e.mode === mode && !isBotOrPlaceholderId(e.userId))
            .map(e => toRankedStanding(e))
            .filter(s => {
              if (scope === 'country') {
                return myCountry ? s.countryCode === myCountry : true;
              }
              if (scope === 'friends') {
                return friendSet.has(s.userId);
              }
              return true;
            })
            .sort(
              (a, b) =>
                b.battlePoints - a.battlePoints ||
                b.wins - a.wins ||
                b.winRate - a.winRate ||
                a.username.localeCompare(b.username)
            );

          rows = entries.slice(0, limit).map((s, idx) => ({
            position: idx + 1,
            category,
            entityId: s.userId,
            displayName: s.username,
            subtitleTag: `Lv.${s.level}`,
            avatarUrl: s.avatarUrl,
            countryCode: s.countryCode,
            battlePoints: s.battlePoints,
            rankTier: s.rankTier,
            wins: s.wins,
            losses: s.losses,
            draws: s.draws,
            winRate: s.winRate,
            currentWinStreak: s.currentWinStreak,
          }));
        }

        return {
          seasonNumber: season,
          category,
          scope,
          myCountry,
          entries: rows,
        };
      });

      res.json({ success: true, ...data });
    });

    app.get('/api/battle/ranked/history/:userId?', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const targetUserId = String(req.params.userId || auth.userId).trim();
      const data = await withLock(() => {
        const ledger = readLedger();
        if (sweepTimeouts(ledger)) writeLedger(ledger);
        const season = ledger.config.seasonNumber;
        const snap = resolveUserSnapshot(targetUserId);
        const targetGuildId = snap.guild?.id ? String(snap.guild.id) : null;

        const currentStandings = {
          solo_1v1: toRankedStanding(ensureArenaLadder(ledger, targetUserId, '1v1', season)),
          team_2v2: toRankedStanding(ensureArenaLadder(ledger, targetUserId, '2v2', season)),
          team_4v4: toRankedStanding(ensureArenaLadder(ledger, targetUserId, '4v4', season)),
          guild: targetGuildId
            ? ensureGuildRankedStanding(ledger, {
                guildId: targetGuildId,
                guildName: String(snap.guild?.name || 'Guild'),
                guildTag: String(snap.guild?.tag || 'GLD'),
                countryCode: ledger.userCountries[targetUserId]?.code ?? null,
                seasonNumber: season,
              })
            : null,
        };

        const history = ledger.seasonHistory.filter(
          h => h.userId === targetUserId || (targetGuildId && h.guildId === targetGuildId)
        );

        return {
          userId: targetUserId,
          seasonNumber: season,
          seasonName: ledger.config.seasonName,
          currentStandings,
          history,
        };
      });
      res.json({ success: true, ...data });
    });

    // 5. Battle Economy (Strictly Non-P2W Rewards & Battle Coins)
    app.get('/api/battle/economy', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const state = await withLock(() => {
        const ledger = readLedger();
        return buildEconomyState(ledger, auth.userId!);
      });
      res.json({ success: true, ...state });
    });

    app.post('/api/battle/economy/claim', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const rewardId = String(req.body?.rewardId || '').trim();
      const reward = BATTLE_REWARDS_CATALOG.find(r => r.id === rewardId);
      if (!reward) {
        res.status(404).json({ success: false, error: 'Reward item not found.' });
        return;
      }

      const outcome = await withLock(async () => {
        const ledger = readLedger();
        const state = buildEconomyState(ledger, auth.userId!);
        if (state.ownedRewardIds.includes(reward.id)) {
          return { ok: false as const, status: 409, error: 'You have already unlocked this reward.' };
        }

        // Verify competitive eligibility criteria
        if (reward.minArenaWins && state.eligibilityProgress.arenaWins < reward.minArenaWins) {
          return { ok: false as const, status: 400, error: `Requires ${reward.minArenaWins} verified Arena win(s).` };
        }
        if (
          reward.minTournamentPoints &&
          state.eligibilityProgress.tournamentPoints < reward.minTournamentPoints
        ) {
          return {
            ok: false as const,
            status: 400,
            error: `Requires ${reward.minTournamentPoints}+ Country Tournament points.`,
          };
        }
        if (
          reward.minGuildWarPoints &&
          state.eligibilityProgress.guildWarPoints < reward.minGuildWarPoints
        ) {
          return {
            ok: false as const,
            status: 400,
            error: `Requires ${reward.minGuildWarPoints}+ Guild War points.`,
          };
        }
        if (
          reward.minArenaDivision &&
          divisionRankIndex(state.eligibilityProgress.highestDivision) <
            divisionRankIndex(reward.minArenaDivision)
        ) {
          return {
            ok: false as const,
            status: 400,
            error: `Requires reaching ${reward.minArenaDivision} division or higher.`,
          };
        }

        const debit = applyBattleCoinDelta(ledger, {
          userId: auth.userId!,
          delta: -reward.costBattleCoins,
          source: `Unlock Battle Reward: ${reward.name}`,
          referenceId: reward.id,
          idempotencyKey: `reward_claim:${auth.userId!}:${reward.id}`,
        });
        if (!debit.ok) {
          return { ok: false as const, status: 400, error: debit.error || 'Insufficient Battle Coins.' };
        }

        const wallet = ensureWallet(ledger, auth.userId!);
        wallet.ownedRewardIds.push(reward.id);
        if (reward.category === 'victory_animation') wallet.equippedVictoryAnimationId = reward.id;
        if (reward.category === 'arena_skin') wallet.equippedArenaSkinId = reward.id;
        if (reward.category === 'guild_banner') wallet.equippedGuildBannerId = reward.id;
        if (reward.category === 'country_badge') wallet.equippedCountryBadgeId = reward.id;

        if (reward.linkedCosmeticId && opts.grantDirectCosmetic) {
          await opts.grantDirectCosmetic({
            userId: auth.userId!,
            cosmeticId: reward.linkedCosmeticId,
            sourceRef: `battle_reward:${reward.id}`,
          });
        }
        if (reward.linkedTitleId && opts.grantDirectTitle) {
          await opts.grantDirectTitle({
            userId: auth.userId!,
            titleId: reward.linkedTitleId,
            sourceRef: `battle_reward:${reward.id}`,
          });
        }

        writeLedger(ledger);
        return { ok: true as const, economy: buildEconomyState(ledger, auth.userId!) };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, economy: outcome.economy });
    });

    app.post('/api/battle/economy/equip', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const rewardId = String(req.body?.rewardId || '').trim();
      const reward = BATTLE_REWARDS_CATALOG.find(r => r.id === rewardId);
      if (!reward) {
        res.status(404).json({ success: false, error: 'Reward item not found.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const wallet = ensureWallet(ledger, auth.userId!);
        if (!wallet.ownedRewardIds.includes(reward.id)) {
          return { ok: false as const, status: 403, error: 'Unlock this reward before equipping.' };
        }
        if (reward.category === 'victory_animation') wallet.equippedVictoryAnimationId = reward.id;
        if (reward.category === 'arena_skin') wallet.equippedArenaSkinId = reward.id;
        if (reward.category === 'guild_banner') wallet.equippedGuildBannerId = reward.id;
        if (reward.category === 'country_badge') wallet.equippedCountryBadgeId = reward.id;
        writeLedger(ledger);
        return { ok: true as const, economy: buildEconomyState(ledger, auth.userId!) };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, economy: outcome.economy });
    });

    // 6. Superadmin Battle Management APIs (app_metadata.role === 'super_admin' strictly)
    app.get('/api/superadmin/battle/overview', async (req: Request, res: Response) => {
      const admin = await requireSuperadmin(req, res);
      if (!admin) return;
      const data = await withLock((): SuperadminBattleOverviewResponse => {
        const ledger = readLedger();
        if (sweepTimeouts(ledger)) writeLedger(ledger);
        return {
          seasonNumber: ledger.config.seasonNumber,
          tournaments: ledger.tournaments,
          guildWars: ledger.guildWars,
          recentMatches: ledger.arenaMatches.slice(0, 40),
          suspiciousQueue: ledger.suspiciousQueue.slice(0, 60),
          disputes: ledger.disputes.slice(0, 60),
          suspensions: Object.values(ledger.suspensions),
          auditLogs: ledger.auditLogs.slice(0, 80),
        };
      });
      res.json({ success: true, ...data });
    });

    app.post('/api/superadmin/battle/tournaments', async (req: Request, res: Response) => {
      const admin = await requireSuperadmin(req, res);
      if (!admin) return;
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const title = String(body.title || '').trim();
      if (!title) {
        res.status(400).json({ success: false, error: 'Tournament title is required.' });
        return;
      }
      const tier = (['weekly', 'national', 'continental', 'world'].includes(body.tier)
        ? body.tier
        : 'world') as CountryTournamentTier;

      const created = await withLock(() => {
        const ledger = readLedger();
        const nowMs = getNowMs();
        const nowIso = new Date(nowMs).toISOString();
        const endsAt = body.endsAt
          ? String(body.endsAt)
          : new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString();
        const startsAt = body.startsAt ? String(body.startsAt) : nowIso;

        const tourney: CountryTournament = {
          id: `tourney_${crypto.randomUUID()}`,
          title: title.slice(0, 120),
          subtitle: String(body.subtitle || 'Official Nations Championship').slice(0, 240),
          tier,
          continentFilter: body.continentFilter || null,
          allowedCountries: Array.isArray(body.allowedCountries) ? body.allowedCountries : [],
          stage: VALID_TOURNAMENT_STAGES.includes(body.stage) ? body.stage : 'registration',
          status: body.status === 'scheduled' ? 'scheduled' : 'active',
          seasonNumber: ledger.config.seasonNumber,
          startsAt,
          endsAt,
          registrationClosesAt: body.registrationClosesAt ? String(body.registrationClosesAt) : endsAt,
          minLevel: Math.max(1, Number(body.minLevel || 1)),
          rewardBattleCoins: Math.max(50, Math.min(2000, Number(body.rewardBattleCoins || 300))),
          rewardTitleName: body.rewardTitleName ? String(body.rewardTitleName) : null,
          participants: [],
          countryScores: [],
          winnerCountryCode: null,
          winnerCountryName: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        ledger.tournaments.unshift(tourney);
        ledger.auditLogs.unshift({
          id: `baudit_${crypto.randomUUID()}`,
          adminId: admin.userId!,
          adminEmail: admin.email ?? null,
          action: 'create_tournament',
          targetId: tourney.id,
          details: { title: tourney.title, tier: tourney.tier },
          createdAt: nowIso,
        });
        writeLedger(ledger);
        return tourney;
      });
      res.status(201).json({ success: true, tournament: created });
    });

    app.post('/api/superadmin/battle/tournaments/:id/stage', async (req: Request, res: Response) => {
      const admin = await requireSuperadmin(req, res);
      if (!admin) return;
      const stage = String(req.body?.stage || '').trim() as CountryTournamentStage;
      const status = String(req.body?.status || '').trim();
      if (stage && !VALID_TOURNAMENT_STAGES.includes(stage)) {
        res.status(400).json({ success: false, error: 'Invalid tournament stage.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const t = ledger.tournaments.find(x => x.id === req.params.id);
        if (!t) return { ok: false as const, status: 404, error: 'Tournament not found.' };
        if (stage) t.stage = stage;
        if (['scheduled', 'active', 'completed', 'cancelled'].includes(status)) {
          t.status = status as CountryTournament['status'];
        }
        if (t.stage === 'completed' || t.status === 'completed') {
          t.stage = 'completed';
          t.status = 'completed';
          recomputeTournamentScores(t);
          // Award Battle Coins to winning country contributors
          if (t.winnerCountryCode) {
            for (const p of t.participants) {
              if (p.countryCode === t.winnerCountryCode && p.points > 0) {
                applyBattleCoinDelta(ledger, {
                  userId: p.userId,
                  delta: t.rewardBattleCoins,
                  source: `Tournament Victory (${t.title})`,
                  referenceId: t.id,
                  idempotencyKey: `tourney_win:${t.id}:${p.userId}`,
                });
              }
            }
          }
        }
        t.updatedAt = new Date(getNowMs()).toISOString();
        ledger.auditLogs.unshift({
          id: `baudit_${crypto.randomUUID()}`,
          adminId: admin.userId!,
          adminEmail: admin.email ?? null,
          action: 'update_tournament_stage',
          targetId: t.id,
          details: { stage: t.stage, status: t.status },
          createdAt: t.updatedAt,
        });
        writeLedger(ledger);
        return { ok: true as const, tournament: t };
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, tournament: outcome.tournament });
    });

    app.post('/api/superadmin/battle/config', async (req: Request, res: Response) => {
      const admin = await requireSuperadmin(req, res);
      if (!admin) return;
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const updated = await withLock(() => {
        const ledger = readLedger();
        if (body.seasonName) ledger.config.seasonName = String(body.seasonName).slice(0, 100);
        if (Number.isFinite(Number(body.arenaDefaultCoinsWinner))) {
          ledger.config.arenaDefaultCoinsWinner = Math.max(10, Math.min(200, Number(body.arenaDefaultCoinsWinner)));
        }
        if (Number.isFinite(Number(body.guildWarDailyContributionCap))) {
          ledger.config.guildWarDailyContributionCap = Math.max(50, Math.min(2000, Number(body.guildWarDailyContributionCap)));
        }
        if (body.triggerSeasonReset === true) {
          rolloverSeasonInternal(ledger, getNowMs());
        }
        ledger.auditLogs.unshift({
          id: `baudit_${crypto.randomUUID()}`,
          adminId: admin.userId!,
          adminEmail: admin.email ?? null,
          action: body.triggerSeasonReset ? 'season_reset' : 'update_battle_config',
          targetId: `season_${ledger.config.seasonNumber}`,
          details: { ...ledger.config },
          createdAt: new Date(getNowMs()).toISOString(),
        });
        writeLedger(ledger);
        return ledger.config;
      });
      res.json({ success: true, config: updated });
    });

    app.post('/api/superadmin/battle/suspicious/:id/resolve', async (req: Request, res: Response) => {
      const admin = await requireSuperadmin(req, res);
      if (!admin) return;
      const decision = String(req.body?.decision || '').trim();
      const note = String(req.body?.note || '').trim();
      if (decision !== 'approve' && decision !== 'reject_void') {
        res.status(400).json({ success: false, error: 'Decision must be "approve" or "reject_void".' });
        return;
      }
      const outcome = await withLock(() => {
        const ledger = readLedger();
        const item = ledger.suspiciousQueue.find(s => s.id === req.params.id);
        if (!item) return { ok: false as const, status: 404, error: 'Suspicious entry not found.' };
        const nowIso = new Date(getNowMs()).toISOString();
        item.status = decision === 'approve' ? 'approved' : 'rejected_voided';
        item.reviewedBy = admin.userId!;
        item.reviewedAt = nowIso;
        item.resolutionNote = note || null;
        ledger.auditLogs.unshift({
          id: `baudit_${crypto.randomUUID()}`,
          adminId: admin.userId!,
          adminEmail: admin.email ?? null,
          action: `resolve_suspicious_${decision}`,
          targetId: item.id,
          details: { userId: item.userId, domain: item.domain, note },
          createdAt: nowIso,
        });
        writeLedger(ledger);
        return { ok: true as const, item };
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, item: outcome.item });
    });

    app.post('/api/superadmin/battle/disputes/:id/resolve', async (req: Request, res: Response) => {
      const admin = await requireSuperadmin(req, res);
      if (!admin) return;
      const decision = String(req.body?.decision || '').trim();
      const note = String(req.body?.note || '').trim();
      const winnerTeam = req.body?.winnerTeam === 'alpha' || req.body?.winnerTeam === 'bravo'
        ? (req.body.winnerTeam as ArenaTeamSide)
        : null;

      if (!['dismiss', 'void_match', 'award_forfeit'].includes(decision)) {
        res.status(400).json({ success: false, error: 'Invalid dispute decision.' });
        return;
      }

      const outcome = await withLock(() => {
        const ledger = readLedger();
        const disp = ledger.disputes.find(d => d.id === req.params.id);
        if (!disp) return { ok: false as const, status: 404, error: 'Dispute not found.' };
        const nowIso = new Date(getNowMs()).toISOString();
        disp.resolvedBy = admin.userId!;
        disp.resolvedAt = nowIso;
        disp.resolutionNote = note || null;

        const match = ledger.arenaMatches.find(m => m.id === disp.matchId);
        if (decision === 'dismiss') {
          disp.status = 'dismissed';
        } else if (decision === 'void_match') {
          disp.status = 'voided_match';
          if (match) {
            match.status = 'voided';
            match.winnerTeam = null;
          }
        } else if (decision === 'award_forfeit') {
          disp.status = 'forfeit_awarded';
          if (match && winnerTeam) {
            match.winnerTeam = winnerTeam;
            match.status = 'completed';
          }
        }

        ledger.auditLogs.unshift({
          id: `baudit_${crypto.randomUUID()}`,
          adminId: admin.userId!,
          adminEmail: admin.email ?? null,
          action: `resolve_dispute_${decision}`,
          targetId: disp.id,
          details: { matchId: disp.matchId, winnerTeam, note },
          createdAt: nowIso,
        });
        writeLedger(ledger);
        return { ok: true as const, dispute: disp };
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, dispute: outcome.dispute });
    });

    app.post('/api/superadmin/battle/rewards/adjust', async (req: Request, res: Response) => {
      const admin = await requireSuperadmin(req, res);
      if (!admin) return;
      const targetUserId = String(req.body?.userId || '').trim();
      const delta = Math.round(Number(req.body?.delta || 0));
      const reason = String(req.body?.reason || '').trim();
      if (!targetUserId || !delta || !reason) {
        res.status(400).json({ success: false, error: 'userId, non-zero delta, and reason are required.' });
        return;
      }
      const outcome = await withLock(() => {
        const ledger = readLedger();
        const resCoin = applyBattleCoinDelta(ledger, {
          userId: targetUserId,
          delta,
          source: `Superadmin Adjustment: ${reason}`,
          referenceId: admin.userId!,
        });
        if (!resCoin.ok) return { ok: false as const, status: 400, error: resCoin.error! };
        ledger.auditLogs.unshift({
          id: `baudit_${crypto.randomUUID()}`,
          adminId: admin.userId!,
          adminEmail: admin.email ?? null,
          action: delta > 0 ? 'grant_battle_coins' : 'revoke_battle_coins',
          targetId: targetUserId,
          details: { delta, reason, newBalance: resCoin.balance },
          createdAt: new Date(getNowMs()).toISOString(),
        });
        writeLedger(ledger);
        return { ok: true as const, newBalance: resCoin.balance };
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, error: outcome.error });
        return;
      }
      res.json({ success: true, newBalance: outcome.newBalance });
    });

    app.post('/api/superadmin/battle/users/:userId/suspension', async (req: Request, res: Response) => {
      const admin = await requireSuperadmin(req, res);
      if (!admin) return;
      const targetUserId = String(req.params.userId || '').trim();
      const suspended = Boolean(req.body?.suspended);
      const reason = String(req.body?.reason || '').trim();
      const until = req.body?.until ? String(req.body.until) : null;
      if (suspended && !reason) {
        res.status(400).json({ success: false, error: 'A suspension reason is required.' });
        return;
      }

      const statusRecord = await withLock(() => {
        const ledger = readLedger();
        const nowIso = new Date(getNowMs()).toISOString();
        const rec: BattleCompetitiveAccountStatus = {
          userId: targetUserId,
          suspended,
          reason: suspended ? reason : null,
          until: suspended ? until : null,
          updatedAt: nowIso,
        };
        ledger.suspensions[targetUserId] = rec;
        if (suspended) {
          ledger.arenaQueue = ledger.arenaQueue.filter(q => q.userId !== targetUserId);
        }
        ledger.auditLogs.unshift({
          id: `baudit_${crypto.randomUUID()}`,
          adminId: admin.userId!,
          adminEmail: admin.email ?? null,
          action: suspended ? 'suspend_competitive_user' : 'reinstate_competitive_user',
          targetId: targetUserId,
          details: { suspended, reason, until },
          createdAt: nowIso,
        });
        writeLedger(ledger);
        return rec;
      });

      res.json({ success: true, suspension: statusRecord });
    });
  };

  return {
    registerRoutes,
    readLedger,
    applyVerifiedGuildWarContribution,
  };
}
