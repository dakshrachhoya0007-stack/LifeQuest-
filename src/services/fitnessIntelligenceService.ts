import { fetchWithTimeout, getLifequestAuthHeaders } from './unifiedBackendService';
import type {
  FitnessAiStatusMeta,
  FitnessPersonalRecord,
  FitnessProfile,
  FitnessSession,
  FitnessTimeframeFilter,
  FitnessTrainingPlan,
  MentorDailyGuidancePayload,
  MentorProgressAnalysisPayload,
  MentorWorkoutRecommendationPayload,
  StructuredWorkoutEntry,
  StructuredWorkoutSet,
  StructuredWorkoutStatus,
  WorkoutAuditLogEntry,
  FitnessAnalyticsSummary,
  FitnessPrTimelineEvent,
} from '../types/game';

export interface FitnessIntelligenceStatePayload {
  profile: FitnessProfile;
  workouts: StructuredWorkoutEntry[];
  analytics: FitnessAnalyticsSummary;
  personalRecords: FitnessPersonalRecord[];
  prTimeline: FitnessPrTimelineEvent[];
  activePlan: FitnessTrainingPlan | null;
  recentAuditLogs: WorkoutAuditLogEntry[];
}

const safeJson = async (res: Response) => {
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

export const fetchFitnessIntelligenceStateServer = async (params: {
  userId: string;
  timeframe?: FitnessTimeframeFilter;
  timezone?: string;
}): Promise<{ ok: boolean; data?: FitnessIntelligenceStatePayload; error?: string }> => {
  try {
    const qs = new URLSearchParams({
      timeframe: params.timeframe || '30d',
      timezone: params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    });
    const headers = await getLifequestAuthHeaders(params.userId, false);
    const res = await fetchWithTimeout(`/api/fitness/state?${qs.toString()}`, { headers }, 15000);
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not load fitness intelligence state.' };
    }
    return { ok: true, data: parsed.data as FitnessIntelligenceStatePayload };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error loading fitness intelligence.' };
  }
};

export const saveFitnessProfileServer = async (params: {
  userId: string;
  updates: Partial<FitnessProfile>;
}): Promise<{ ok: boolean; data?: FitnessIntelligenceStatePayload; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/fitness/profile',
      {
        method: 'PUT',
        headers,
        body: JSON.stringify(params.updates),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not save fitness profile.' };
    }
    return { ok: true, data: parsed.data as FitnessIntelligenceStatePayload };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error saving fitness profile.' };
  }
};

export const logStructuredWorkoutServer = async (params: {
  userId: string;
  exerciseId: string;
  exerciseName?: string;
  sets: StructuredWorkoutSet[];
  durationSeconds?: number;
  distanceKm?: number;
  restSeconds?: number;
  rpe?: number | null;
  notes?: string;
  status?: StructuredWorkoutStatus;
  performedAt?: string;
  timezone?: string;
  idempotencyKey?: string;
}): Promise<{
  ok: boolean;
  workout?: StructuredWorkoutEntry;
  deduplicated?: boolean;
  newlyBrokenPrs?: FitnessPersonalRecord[];
  state?: FitnessIntelligenceStatePayload;
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/fitness/workouts',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          exerciseId: params.exerciseId,
          exerciseName: params.exerciseName,
          sets: params.sets,
          durationSeconds: params.durationSeconds,
          distanceKm: params.distanceKm,
          restSeconds: params.restSeconds,
          rpe: params.rpe,
          notes: params.notes,
          status: params.status || 'completed',
          performedAt: params.performedAt,
          timezone: params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          idempotencyKey: params.idempotencyKey,
        }),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not log workout entry.' };
    }
    return {
      ok: true,
      workout: parsed.data.workout,
      deduplicated: Boolean(parsed.data.deduplicated),
      newlyBrokenPrs: parsed.data.newlyBrokenPrs || [],
      state: parsed.data as FitnessIntelligenceStatePayload,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error logging workout.' };
  }
};

export const editStructuredWorkoutServer = async (params: {
  userId: string;
  workoutId: string;
  patch: {
    exerciseId?: string;
    exerciseName?: string;
    sets?: StructuredWorkoutSet[];
    durationSeconds?: number;
    distanceKm?: number;
    restSeconds?: number;
    rpe?: number | null;
    notes?: string;
    status?: StructuredWorkoutStatus;
    performedAt?: string;
    timezone?: string;
    editReason?: string;
  };
}): Promise<{
  ok: boolean;
  workout?: StructuredWorkoutEntry;
  auditEntry?: WorkoutAuditLogEntry;
  state?: FitnessIntelligenceStatePayload;
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      `/api/fitness/workouts/${encodeURIComponent(params.workoutId)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify(params.patch),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not edit workout entry.' };
    }
    return {
      ok: true,
      workout: parsed.data.workout,
      auditEntry: parsed.data.auditEntry,
      state: parsed.data as FitnessIntelligenceStatePayload,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error editing workout.' };
  }
};

export const deleteStructuredWorkoutServer = async (params: {
  userId: string;
  workoutId: string;
  reason?: string;
}): Promise<{ ok: boolean; state?: FitnessIntelligenceStatePayload; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      `/api/fitness/workouts/${encodeURIComponent(params.workoutId)}`,
      {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ reason: params.reason || 'Removed by player' }),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not remove workout.' };
    }
    return { ok: true, state: parsed.data as FitnessIntelligenceStatePayload };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error removing workout.' };
  }
};

export const fetchWorkoutAuditTrailServer = async (params: {
  userId: string;
  workoutId: string;
}): Promise<{ ok: boolean; logs?: WorkoutAuditLogEntry[]; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, false);
    const res = await fetchWithTimeout(
      `/api/fitness/workouts/${encodeURIComponent(params.workoutId)}/audit`,
      { headers },
      12000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not load audit trail.' };
    }
    return { ok: true, logs: parsed.data.logs || [] };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error loading audit trail.' };
  }
};

export const syncVisionWorkoutsToIntelServer = async (params: {
  userId: string;
  sessions: FitnessSession[];
  timezone?: string;
}): Promise<{ ok: boolean; data?: FitnessIntelligenceStatePayload; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/fitness/vision-sync',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessions: params.sessions,
          timezone: params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not sync vision sessions.' };
    }
    return { ok: true, data: parsed.data as FitnessIntelligenceStatePayload };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error syncing vision sessions.' };
  }
};

export const generateTrainingPlanServer = async (params: {
  userId: string;
  timezone?: string;
}): Promise<{
  ok: boolean;
  plan?: FitnessTrainingPlan;
  aiMeta?: FitnessAiStatusMeta;
  error?: string;
}> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/fitness/plan/generate',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          timezone: params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }),
      },
      30000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not generate training plan.' };
    }
    return { ok: true, plan: parsed.data.plan, aiMeta: parsed.data.aiMeta };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error generating training plan.' };
  }
};

export const updatePlannedSessionServer = async (params: {
  userId: string;
  planId: string;
  sessionId: string;
  action: 'accept' | 'complete' | 'skip' | 'reschedule' | 'replace_exercise';
  newDayIndex?: number;
  slotId?: string;
  newExerciseId?: string;
}): Promise<{ ok: boolean; plan?: FitnessTrainingPlan; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/fitness/plan/session',
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          planId: params.planId,
          sessionId: params.sessionId,
          action: params.action,
          newDayIndex: params.newDayIndex,
          slotId: params.slotId,
          newExerciseId: params.newExerciseId,
        }),
      },
      15000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not update planned session.' };
    }
    return { ok: true, plan: parsed.data.plan };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error updating planned session.' };
  }
};

export const requestMentorWorkoutRecommendationServer = async (params: {
  userId: string;
  focusHint?: string;
  timezone?: string;
}): Promise<{ ok: boolean; recommendation?: MentorWorkoutRecommendationPayload; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/mentor/workout-recommendation',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          focusHint: params.focusHint,
          timezone: params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }),
      },
      30000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not load workout recommendation.' };
    }
    return { ok: true, recommendation: parsed.data.recommendation };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error loading workout recommendation.' };
  }
};

export const requestMentorProgressAnalysisServer = async (params: {
  userId: string;
  timezone?: string;
}): Promise<{ ok: boolean; analysis?: MentorProgressAnalysisPayload; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/mentor/progress-analysis',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          timezone: params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }),
      },
      30000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not load progress analysis.' };
    }
    return { ok: true, analysis: parsed.data.analysis };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error loading progress analysis.' };
  }
};

export const requestMentorDailyGuidanceServer = async (params: {
  userId: string;
  timezone?: string;
}): Promise<{ ok: boolean; guidance?: MentorDailyGuidancePayload; error?: string }> => {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetchWithTimeout(
      '/api/mentor/daily-guidance',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          timezone: params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }),
      },
      30000
    );
    const parsed = await safeJson(res);
    if (!parsed.ok || parsed.data?.success === false) {
      return { ok: false, error: parsed.data?.error || 'Could not load daily guidance.' };
    }
    return { ok: true, guidance: parsed.data.guidance };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error loading daily guidance.' };
  }
};
