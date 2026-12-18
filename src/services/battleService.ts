import { getLifequestAuthHeaders } from './unifiedBackendService';
import type {
  ArenaExerciseTemplate,
  ArenaMatchRecord,
  ArenaMode,
  ArenaOpponentCandidate,
  ArenaQueueTicket,
  ArenaQueueType,
  BattleContinent,
  BattleEconomyState,
  BattleOverviewResponse,
  BattleSeasonHistoryEntry,
  CountryTournament,
  GuildWarFormat,
  GuildWarRecord,
  GuildWarRuleConfig,
  RankedCategory,
  RankedLeaderboardEntry,
  RankedOverviewResponse,
} from '../types/game';

function resolveFallbackUserId(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage.getItem('lifequest_local_active_user_v1') || undefined;
  } catch {
    return undefined;
  }
}

async function battleRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const authHeaders = await getLifequestAuthHeaders(resolveFallbackUserId(), true);
  const headers: Record<string, string> = {
    ...authHeaders,
    ...((init?.headers as Record<string, string> | undefined) || {}),
  };
  const resp = await fetch(url, { ...init, headers });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.success) {
    throw new Error(data?.error || `Battle API failed (${resp.status}).`);
  }
  return data as T;
}

export async function fetchBattleOverviewServer(): Promise<BattleOverviewResponse> {
  return battleRequest<BattleOverviewResponse>('/api/battle/overview');
}

export async function fetchRankedOverviewServer(): Promise<RankedOverviewResponse> {
  return battleRequest<RankedOverviewResponse>('/api/battle/ranked/overview');
}

export async function fetchRankedLeaderboardServer(params: {
  category: RankedCategory;
  scope: 'global' | 'country' | 'friends';
  limit?: number;
  countryCode?: string;
}): Promise<{
  seasonNumber: number;
  category: RankedCategory;
  scope: 'global' | 'country' | 'friends';
  myCountry: string | null;
  entries: RankedLeaderboardEntry[];
}> {
  const qs = new URLSearchParams({
    category: params.category,
    scope: params.scope,
    limit: String(params.limit ?? 100),
  });
  if (params.countryCode) qs.set('countryCode', params.countryCode);
  return battleRequest(`/api/battle/ranked/leaderboard?${qs.toString()}`);
}

export async function fetchRankedHistoryServer(userId?: string): Promise<{
  userId: string;
  seasonNumber: number;
  seasonName: string;
  currentStandings: RankedOverviewResponse['standings'];
  history: BattleSeasonHistoryEntry[];
}> {
  const path = userId
    ? `/api/battle/ranked/history/${encodeURIComponent(userId)}`
    : '/api/battle/ranked/history';
  return battleRequest(path);
}

export async function setPlayerCountryServer(countryCode: string): Promise<{
  country: { code: string; name: string; continent: BattleContinent };
}> {
  return battleRequest('/api/battle/country', {
    method: 'POST',
    body: JSON.stringify({ countryCode }),
  });
}

export async function fetchCountryTournamentsServer(): Promise<{
  tournaments: CountryTournament[];
  userCountry: { code: string; name: string } | null;
}> {
  return battleRequest('/api/battle/tournaments');
}

export async function joinCountryTournamentServer(tournamentId: string): Promise<{
  tournament: CountryTournament;
}> {
  return battleRequest(`/api/battle/tournaments/${encodeURIComponent(tournamentId)}/join`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function contributeCountryTournamentServer(
  tournamentId: string,
  payload: Record<string, unknown>
): Promise<{
  pointsAwarded: number;
  coinsEarned: number;
  tournament: CountryTournament;
}> {
  return battleRequest(`/api/battle/tournaments/${encodeURIComponent(tournamentId)}/contribute`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchGuildWarsServer(): Promise<{
  wars: GuildWarRecord[];
  myGuild: Record<string, any> | null;
  knownGuilds: Array<{ id: string; name: string; tag: string }>;
  territories: Array<Record<string, any>>;
  seasonalChampionship: Array<{
    guildId: string;
    guildName: string;
    guildTag: string;
    wins: number;
    totalPoints: number;
  }>;
}> {
  return battleRequest('/api/battle/guild-wars');
}

export async function declareGuildWarServer(payload: {
  title?: string;
  format: GuildWarFormat;
  defenderGuildId?: string | null;
  defenderGuildName?: string | null;
  defenderGuildTag?: string | null;
  territoryRegionId?: string | null;
  rules?: Partial<GuildWarRuleConfig>;
}): Promise<{ war: GuildWarRecord }> {
  return battleRequest('/api/battle/guild-wars/declare', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function respondGuildWarServer(
  warId: string,
  decision: 'accept' | 'reject'
): Promise<{ war: GuildWarRecord }> {
  return battleRequest(`/api/battle/guild-wars/${encodeURIComponent(warId)}/respond`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export async function contributeGuildWarServer(
  warId: string,
  payload: Record<string, unknown>
): Promise<{ pointsAwarded: number; war: GuildWarRecord }> {
  return battleRequest(`/api/battle/guild-wars/${encodeURIComponent(warId)}/contribute`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface ArenaStatePayload {
  seasonNumber: number;
  mode: ArenaMode;
  ladders: BattleOverviewResponse['arenaLadders'];
  leaderboard: BattleOverviewResponse['arenaLadders']['1v1'][];
  queueTicket: ArenaQueueTicket | null;
  activeMatch: ArenaMatchRecord | null;
  pendingInvites: ArenaMatchRecord[];
  outgoingInvites: ArenaMatchRecord[];
  history: ArenaMatchRecord[];
  opponents: ArenaOpponentCandidate[];
  exercises: ArenaExerciseTemplate[];
}

export async function fetchArenaStateServer(
  mode: ArenaMode,
  search = ''
): Promise<ArenaStatePayload> {
  const qs = new URLSearchParams({ mode });
  if (search.trim()) qs.set('search', search.trim());
  return battleRequest(`/api/battle/arena/state?${qs.toString()}`);
}

export async function joinArenaQueueServer(params: {
  mode: ArenaMode;
  queueType: ArenaQueueType;
  exerciseId: ArenaExerciseTemplate['id'];
}): Promise<{ ticket: ArenaQueueTicket | null; matchedMatch: ArenaMatchRecord | null }> {
  return battleRequest('/api/battle/arena/queue/join', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function leaveArenaQueueServer(): Promise<void> {
  await battleRequest('/api/battle/arena/queue/leave', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function createArenaInviteServer(params: {
  mode: ArenaMode;
  queueType: ArenaQueueType;
  exerciseId: ArenaExerciseTemplate['id'];
  alphaUserIds?: string[];
  bravoUserIds: string[];
  durationSeconds?: number;
  rematchFromMatchId?: string | null;
}): Promise<{ match: ArenaMatchRecord }> {
  return battleRequest('/api/battle/arena/invite', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function respondArenaInviteServer(
  matchId: string,
  decision: 'accept' | 'decline'
): Promise<{ match: ArenaMatchRecord }> {
  return battleRequest(`/api/battle/arena/invite/${encodeURIComponent(matchId)}/respond`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export async function markArenaReadyServer(
  matchId: string
): Promise<{ match: ArenaMatchRecord }> {
  return battleRequest(`/api/battle/arena/match/${encodeURIComponent(matchId)}/ready`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function submitArenaWorkoutServer(
  matchId: string,
  telemetry: Record<string, unknown>
): Promise<{ match: ArenaMatchRecord; verifiedReps: number; computedScore: number }> {
  return battleRequest(`/api/battle/arena/match/${encodeURIComponent(matchId)}/submit`, {
    method: 'POST',
    body: JSON.stringify(telemetry),
  });
}

export async function finalizeArenaMatchServer(
  matchId: string
): Promise<{ match: ArenaMatchRecord }> {
  return battleRequest(`/api/battle/arena/match/${encodeURIComponent(matchId)}/finalize`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function forfeitArenaMatchServer(
  matchId: string
): Promise<{ match: ArenaMatchRecord }> {
  return battleRequest(`/api/battle/arena/match/${encodeURIComponent(matchId)}/forfeit`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function disputeArenaMatchServer(
  matchId: string,
  reason: string,
  details: string
): Promise<void> {
  await battleRequest(`/api/battle/arena/match/${encodeURIComponent(matchId)}/dispute`, {
    method: 'POST',
    body: JSON.stringify({ reason, details }),
  });
}

export async function fetchBattleEconomyServer(): Promise<BattleEconomyState> {
  return battleRequest('/api/battle/economy');
}

export async function claimBattleRewardServer(
  rewardId: string
): Promise<{ economy: BattleEconomyState }> {
  return battleRequest('/api/battle/economy/claim', {
    method: 'POST',
    body: JSON.stringify({ rewardId }),
  });
}

export async function equipBattleRewardServer(
  rewardId: string
): Promise<{ economy: BattleEconomyState }> {
  return battleRequest('/api/battle/economy/equip', {
    method: 'POST',
    body: JSON.stringify({ rewardId }),
  });
}
