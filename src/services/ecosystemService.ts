import type { VerifiedActivityMetadata } from '../data/skillTreeData';
import { fetchWithTimeout, getLifequestAuthHeaders } from './unifiedBackendService';
import type {
  CharacterClass,
  CommunityEventPlayerState,
  MentorChatMessage,
  MentorRecommendedQuest,
  MentorWeeklyAnalysis,
  MuseumCategory,
  MuseumRecord,
  RivalryArenaStateResponse,
  RivalryBattle,
  RivalryBattleEvent,
  RivalryExerciseId,
  RivalryRewardClaimInfo,
  RivalryVerificationMode,
  SkillActivityType,
  SkillAttributeId,
  WeeklyBossStatePayload,
} from '../types/game';

const safeJson = async (res: Response) => {
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

// --- PHASE 2: WEEKLY BOSS BATTLES ---

export const fetchWeeklyBossStateServer = async (
  userId: string,
  page: number = 1,
  limit: number = 10,
  timezone?: string
): Promise<{ ok: boolean; data?: WeeklyBossStatePayload; error?: string }> => {
  try {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      ...(timezone ? { timezone } : {}),
    });
    const headers = await getLifequestAuthHeaders(userId, false);
    const res = await fetchWithTimeout(`/api/weekly-boss/state?${qs.toString()}`, {
      headers,
    }, 15000);
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Failed to load Weekly Boss.' };
    return { ok: true, data: parsed.data as WeeklyBossStatePayload };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error loading Weekly Boss.' };
  }
};

export const claimWeeklyBossRewardServer = async (params: {
  userId: string;
  claimType: 'mission' | 'milestone' | 'participation' | 'defeat' | 'top_contributor';
  claimId: string;
  timezone?: string;
}): Promise<{
  ok: boolean;
  rewards?: { xp: number; gold: number };
  state?: WeeklyBossStatePayload;
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/weekly-boss/claim',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          claimType: params.claimType,
          claimId: params.claimId,
          timezone: params.timezone,
        }),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) {
      return { ok: false, error: parsed.data?.error || 'Could not claim boss reward.' };
    }
    return {
      ok: true,
      rewards: parsed.data?.rewards,
      state: parsed.data as WeeklyBossStatePayload,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error claiming boss reward.' };
  }
};

// --- REAL-TIME 1V1 FITNESS BATTLE ARENA ---

export type RivalsStateResponse = RivalryArenaStateResponse;

export const fetchRivalsArenaStateServer = async (params: {
  userId: string;
  username?: string;
  characterClass?: CharacterClass;
  level?: number;
}): Promise<{ ok: boolean; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const qs = new URLSearchParams();
    if (params.username) qs.set('username', params.username);
    if (params.characterClass) qs.set('characterClass', params.characterClass);
    if (typeof params.level === 'number') qs.set('level', String(params.level));
    const headers = await getLifequestAuthHeaders(params.userId, false);
    const res = await fetchWithTimeout(`/api/rivals/state?${qs.toString()}`, { headers }, 12000);
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Failed to load Rivals Arena.' };
    return { ok: true, data: parsed.data as RivalryArenaStateResponse };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error loading Rivals Arena.' };
  }
};

export const fetchRivalsStateServer = async (
  userId: string
): Promise<{ ok: boolean; data?: RivalryArenaStateResponse; error?: string }> => {
  return fetchRivalsArenaStateServer({ userId });
};

export const challengeFriendRivalServer = async (params: {
  userId: string;
  challengerName: string;
  characterClass?: CharacterClass;
  level?: number;
  opponentId: string;
  opponentName: string;
}): Promise<{ ok: boolean; battle?: RivalryBattle; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/challenge-friend',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          challengerName: params.challengerName,
          characterClass: params.characterClass,
          level: params.level,
          opponentId: params.opponentId,
          opponentName: params.opponentName,
        }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not send challenge.' };
    return {
      ok: true,
      battle: parsed.data?.battle as RivalryBattle,
      data: parsed.data as RivalryArenaStateResponse,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error sending challenge.' };
  }
};

export const joinRivalryQuickMatchServer = async (params: {
  userId: string;
  username?: string;
  characterClass?: CharacterClass;
  level?: number;
}): Promise<{
  ok: boolean;
  matched?: boolean;
  battle?: RivalryBattle | null;
  data?: RivalryArenaStateResponse;
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/quick-match/join',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          username: params.username,
          characterClass: params.characterClass,
          level: params.level,
        }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not join Quick Match.' };
    return {
      ok: true,
      matched: Boolean(parsed.data?.matched),
      battle: (parsed.data?.battle as RivalryBattle) || null,
      data: parsed.data as RivalryArenaStateResponse,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error joining Quick Match.' };
  }
};

export const cancelRivalryQuickMatchServer = async (
  userId: string
): Promise<{ ok: boolean; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/quick-match/cancel',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not cancel search.' };
    return { ok: true, data: parsed.data as RivalryArenaStateResponse };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error cancelling search.' };
  }
};

export const respondRivalInviteServer = async (params: {
  userId: string;
  battleId: string;
  decision: 'accept' | 'decline';
}): Promise<{ ok: boolean; battle?: RivalryBattle; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/respond',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ battleId: params.battleId, decision: params.decision }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not respond to challenge.' };
    return {
      ok: true,
      battle: parsed.data?.battle as RivalryBattle,
      data: parsed.data as RivalryArenaStateResponse,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error responding to challenge.' };
  }
};

export const confirmRivalryReadyServer = async (params: {
  userId: string;
  battleId: string;
  ready?: boolean;
}): Promise<{ ok: boolean; battle?: RivalryBattle; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/ready',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ battleId: params.battleId, ready: params.ready !== false }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not update ready state.' };
    return {
      ok: true,
      battle: parsed.data?.battle as RivalryBattle,
      data: parsed.data as RivalryArenaStateResponse,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error updating ready state.' };
  }
};

export const submitRivalryRepsServer = async (params: {
  userId: string;
  battleId: string;
  exerciseType: RivalryExerciseId;
  reps: number;
  verificationMode: RivalryVerificationMode;
  confidence?: number | null;
  clientEventId: string;
  clientTimestamp?: string;
}): Promise<{
  ok: boolean;
  duplicate?: boolean;
  event?: RivalryBattleEvent;
  battle?: RivalryBattle;
  data?: RivalryArenaStateResponse;
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/submit-reps',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          battleId: params.battleId,
          exerciseType: params.exerciseType,
          reps: params.reps,
          verificationMode: params.verificationMode,
          confidence: params.confidence ?? null,
          clientEventId: params.clientEventId,
          clientTimestamp: params.clientTimestamp || new Date().toISOString(),
        }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) {
      return {
        ok: false,
        duplicate: Boolean(parsed.data?.duplicate),
        error: parsed.data?.error || 'Could not record exercise reps.',
      };
    }
    return {
      ok: true,
      event: parsed.data?.event as RivalryBattleEvent,
      battle: parsed.data?.battle as RivalryBattle,
      data: parsed.data as RivalryArenaStateResponse,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error recording reps.' };
  }
};

export const heartbeatRivalryBattleServer = async (params: {
  userId: string;
  battleId?: string;
  currentExercise?: RivalryExerciseId;
}): Promise<{ ok: boolean; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/heartbeat',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          battleId: params.battleId || '',
          currentExercise: params.currentExercise,
        }),
      },
      10000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Heartbeat failed.' };
    return { ok: true, data: parsed.data as RivalryArenaStateResponse };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error.' };
  }
};

export const disconnectRivalryBattleServer = async (params: {
  userId: string;
  battleId: string;
}): Promise<{ ok: boolean; battle?: RivalryBattle; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/disconnect',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ battleId: params.battleId }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not leave battle.' };
    return {
      ok: true,
      battle: parsed.data?.battle as RivalryBattle,
      data: parsed.data as RivalryArenaStateResponse,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error leaving battle.' };
  }
};

export const cancelRivalInviteServer = async (params: {
  userId: string;
  battleId: string;
}): Promise<{ ok: boolean; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/cancel',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ battleId: params.battleId }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not cancel challenge.' };
    return { ok: true, data: parsed.data as RivalryArenaStateResponse };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error.' };
  }
};

export const claimRivalryBattleRewardServer = async (params: {
  userId: string;
  battleId: string;
}): Promise<{
  ok: boolean;
  alreadyClaimed?: boolean;
  rewardClaim?: RivalryRewardClaimInfo;
  battle?: RivalryBattle;
  data?: RivalryArenaStateResponse;
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/claim-reward',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ battleId: params.battleId }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) {
      return {
        ok: false,
        alreadyClaimed: Boolean(parsed.data?.alreadyClaimed),
        rewardClaim: parsed.data?.rewardClaim as RivalryRewardClaimInfo | undefined,
        error: parsed.data?.error || 'Could not claim battle reward.',
      };
    }
    return {
      ok: true,
      rewardClaim: parsed.data?.rewardClaim as RivalryRewardClaimInfo,
      battle: parsed.data?.battle as RivalryBattle,
      data: parsed.data as RivalryArenaStateResponse,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error claiming battle reward.' };
  }
};

export const blockRivalUserServer = async (params: {
  userId: string;
  targetUserId: string;
  unblock?: boolean;
}): Promise<{ ok: boolean; data?: RivalryArenaStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/rivals/block',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetUserId: params.targetUserId, unblock: Boolean(params.unblock) }),
      },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not update block setting.' };
    return { ok: true, data: parsed.data as RivalryArenaStateResponse };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error.' };
  }
};

// --- PHASE 4: AI FITNESS MENTOR ---

export interface AiMentorStateResponse {
  messages: MentorChatMessage[];
  recommendedQuests: MentorRecommendedQuest[];
  latestWeeklyAnalysis: MentorWeeklyAnalysis | null;
}

export const fetchAiMentorStateServer = async (
  userId: string
): Promise<{ ok: boolean; data?: AiMentorStateResponse; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(userId, false);
    const res = await fetchWithTimeout('/api/mentor/state', { headers }, 15000);
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Failed to load AI Mentor history.' };
    return { ok: true, data: parsed.data as AiMentorStateResponse };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error loading AI Mentor.' };
  }
};

export const sendAiMentorMessageServer = async (params: {
  userId: string;
  message: string;
  playerContext: Record<string, any>;
}): Promise<{
  ok: boolean;
  messages?: MentorChatMessage[];
  recommendedQuests?: MentorRecommendedQuest[];
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/mentor/chat',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: params.message,
          playerContext: params.playerContext,
        }),
      },
      30000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'AI Mentor is currently unavailable.' };
    return {
      ok: true,
      messages: parsed.data?.messages,
      recommendedQuests: parsed.data?.recommendedQuests,
    };
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      error: isTimeout
        ? 'AI Mentor request timed out. Please try again.'
        : err?.message || 'Network error reaching AI Mentor.',
    };
  }
};

export const requestMentorWeeklyAnalysisServer = async (params: {
  userId: string;
  playerContext: Record<string, any>;
}): Promise<{ ok: boolean; analysis?: MentorWeeklyAnalysis; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/mentor/weekly-analysis',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ playerContext: params.playerContext }),
      },
      30000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not generate weekly analysis.' };
    return { ok: true, analysis: parsed.data?.analysis };
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      error: isTimeout
        ? 'Weekly analysis timed out. Please try again.'
        : err?.message || 'Network error requesting analysis.',
    };
  }
};

export const acceptMentorQuestServer = async (params: {
  userId: string;
  questId: string;
}): Promise<{
  ok: boolean;
  quest?: MentorRecommendedQuest;
  recommendedQuests?: MentorRecommendedQuest[];
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/mentor/accept-quest',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ questId: params.questId }),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not accept quest.' };
    return {
      ok: true,
      quest: parsed.data?.quest,
      recommendedQuests: parsed.data?.recommendedQuests,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error.' };
  }
};

// --- PHASE 5: COMMUNITY EVENTS ---

export const fetchCommunityEventsStateServer = async (
  userId: string
): Promise<{ ok: boolean; data?: CommunityEventPlayerState; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(userId, false);
    const res = await fetchWithTimeout('/api/community-events/state', { headers }, 15000);
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Failed to load Community Event.' };
    return { ok: true, data: parsed.data as CommunityEventPlayerState };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error.' };
  }
};

export const claimCommunityMilestoneServer = async (params: {
  userId: string;
  milestoneId: string;
}): Promise<{
  ok: boolean;
  rewards?: { xp: number; gold: number };
  state?: CommunityEventPlayerState;
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/community-events/claim-milestone',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ milestoneId: params.milestoneId }),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Could not claim community milestone.' };
    return {
      ok: true,
      rewards: parsed.data?.rewards,
      state: parsed.data as CommunityEventPlayerState,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error.' };
  }
};

// --- PHASE 6: PERSONAL RECORDS MUSEUM ---

export interface MuseumQueryResponse {
  records: MuseumRecord[];
  personalBests: MuseumRecord[];
  personalBestCount: number;
  archiveCount: number;
  allowPublic: boolean;
  categoryCounts: Record<string, number>;
  totalRecords: number;
  page: number;
  totalPages: number;
}

export const fetchMuseumRecordsServer = async (params: {
  callerUserId: string;
  targetUserId?: string;
  category?: MuseumCategory | 'all';
  pbOnly?: boolean;
  search?: string;
  sort?: 'newest' | 'oldest' | 'rarity' | 'value';
  page?: number;
  limit?: number;
}): Promise<{ ok: boolean; data?: MuseumQueryResponse; error?: string }> => {
  try {
    const qs = new URLSearchParams({
      ...(params.targetUserId ? { userId: params.targetUserId } : {}),
      category: params.category || 'all',
      pbOnly: params.pbOnly ? 'true' : 'false',
      search: params.search || '',
      sort: params.sort || 'newest',
      page: String(params.page || 1),
      limit: String(params.limit || 12),
    });
    const headers = await getLifequestAuthHeaders(params.callerUserId, false);
    const res = await fetch(`/api/museum/records?${qs.toString()}`, { headers });
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false, error: parsed.data?.error || 'Failed to load museum records.' };
    return { ok: true, data: parsed.data as MuseumQueryResponse };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error.' };
  }
};

export const reconcileMuseumServer = async (params: {
  userId: string;
  workouts: Array<{
    id: string;
    exerciseName: string;
    exerciseType?: string;
    reps?: number;
    durationMinutes?: number;
    date?: string;
  }>;
  currentStreak: number;
}): Promise<{ ok: boolean; reconciledCount?: number; personalBestCount?: number; archiveCount?: number }> => {
  if (!params.userId) return { ok: false };
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/museum/reconcile', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        workouts: params.workouts,
        currentStreak: params.currentStreak,
      }),
    });
    const parsed = await safeJson(res);
    if (!parsed.ok) return { ok: false };
    return {
      ok: true,
      reconciledCount: Number(parsed.data?.reconciledCount || 0),
      personalBestCount: Number(parsed.data?.personalBestCount || 0),
      archiveCount: Number(parsed.data?.archiveCount || 0),
    };
  } catch {
    return { ok: false };
  }
};

export const syncMuseumPrivacyServer = async (userId: string, allowPublic: boolean) => {
  try {
    const headers = await getLifequestAuthHeaders(userId, true);
    await fetch('/api/museum/privacy', {
      method: 'POST',
      headers,
      body: JSON.stringify({ allowPublic }),
    });
  } catch {
    // non-fatal
  }
};

// --- PHASE 7: ECOSYSTEM DISPATCHER ---

export const dispatchVerifiedEcosystemActivityServer = async (params: {
  userId: string;
  username: string;
  activityType: SkillActivityType;
  idempotencyKey: string;
  sourceType: string;
  sourceId: string;
  metadata?: VerifiedActivityMetadata & { exerciseName?: string; exerciseType?: string };
  timezone?: string;
  skillLevelUp?: { attributeId: SkillAttributeId; newLevel: number };
}) => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/ecosystem/dispatch-activity',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          username: params.username,
          activityType: params.activityType,
          idempotencyKey: params.idempotencyKey,
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          metadata: params.metadata || {},
          timezone: params.timezone || 'UTC',
          skillLevelUp: params.skillLevelUp,
        }),
      },
      15000
    );
    return await safeJson(res);
  } catch {
    return { ok: false, status: 0, data: null };
  }
};

export const archiveSkillNodeMuseumServer = async (userId: string, nodeId: string) => {
  try {
    const headers = await getLifequestAuthHeaders(userId, true);
    const res = await fetch('/api/ecosystem/record-skill-node', {
      method: 'POST',
      headers,
      body: JSON.stringify({ nodeId }),
    });
    return await safeJson(res);
  } catch {
    return { ok: false, status: 0, data: null };
  }
};

export const reconcileSkillTreeServer = async (params: {
  userId: string;
  timezone?: string;
  workouts: Array<{
    id: string;
    exerciseName: string;
    exerciseType?: string;
    repetitions?: number;
    reps?: number;
    durationMinutes?: number;
    timestamp?: string;
    date?: string;
    verifiedWithAetherVision?: boolean;
  }>;
  habits: Array<{
    habitId?: string;
    id: string;
    name: string;
    category?: string;
    periodKey?: string;
    streak?: number;
    completedCount?: number;
    lastCompleted?: string | null;
    timestamp?: string;
  }>;
}): Promise<{ ok: boolean; reconciledCount?: number; state?: any; error?: string }> => {
  if (!params.userId) return { ok: false, error: 'Missing player identity.' };
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/skill-tree/reconcile', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        timezone: params.timezone || 'UTC',
        workouts: params.workouts,
        habits: params.habits,
      }),
    });
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not reconcile Skill Tree.' };
    }
    return {
      ok: true,
      reconciledCount: Number(parsed.data?.reconciledCount || 0),
      state: parsed.data?.state,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error reconciling Skill Tree.' };
  }
};
