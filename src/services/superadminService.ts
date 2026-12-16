import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import type {
  CommunityTestingAnnouncement,
  FeedbackPriority,
  FeedbackReportRecord,
  FeedbackReportStatus,
  PremiumPriceGuaranteeMode,
  PremiumRegionalPricingConfig,
  SuperadminAccountStatus,
  SuperadminAnalyticsPayload,
  SuperadminAuditLogEntry,
  SuperadminOverviewPayload,
  SuperadminPremiumAnalyticsPayload,
  SuperadminSystemHealthPayload,
  SuperadminUserRecord,
  SuperadminBattleOverviewResponse,
  CountryTournament,
  CountryTournamentStage,
  CountryTournamentTier,
  BattleContinent,
  ArenaTeamSide,
} from '../types/game';
import { PREMIUM_CAMPAIGN_KEY } from '../data/premiumPricingData';

export interface SuperadminSessionResult {
  authorized: boolean;
  statusCode: number;
  userId: string | null;
  email: string | null;
  role: string | null;
  error?: string;
}

async function getFreshSuperadminBearer(forceRefresh: boolean = false): Promise<{
  token: string | null;
  userId: string | null;
  email: string | null;
  appRole: string | null;
  supabase: NonNullable<ReturnType<typeof getSupabase>> | null;
}> {
  const supabase = getSupabase();
  if (!supabase) {
    return { token: null, userId: null, email: null, appRole: null, supabase: null };
  }

  let session = null;
  if (forceRefresh) {
    const refreshed = await supabase.auth.refreshSession().catch(() => ({ data: { session: null } }));
    session = refreshed?.data?.session ?? null;
  }
  if (!session) {
    const current = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    session = current?.data?.session ?? null;
  }

  if (!session?.access_token || !session?.user?.id) {
    return { token: null, userId: null, email: null, appRole: null, supabase };
  }

  // Only inspect trusted server-signed app_metadata.role (never user_metadata)
  const rawRole = (session.user.app_metadata as Record<string, unknown> | undefined)?.role;
  const appRole = typeof rawRole === 'string' && rawRole.trim() ? rawRole.trim().toLowerCase() : null;

  return {
    token: session.access_token,
    userId: session.user.id,
    email: session.user.email || null,
    appRole,
    supabase,
  };
}

function mapRpcFeedbackRow(row: any): FeedbackReportRecord {
  const createdAt = String(row.createdAt || row.created_at || new Date().toISOString());
  const resolvedAt = row.resolvedAt ?? row.resolved_at ?? null;
  const c = Date.parse(createdAt);
  const r = resolvedAt ? Date.parse(resolvedAt) : NaN;
  return {
    id: String(row.id),
    ticketNumber: String(row.ticketNumber || row.ticket_number || ''),
    userId: row.userId ?? row.user_id ?? null,
    username: row.username ?? null,
    userEmail: row.userEmail ?? row.user_email ?? null,
    submissionType:
      row.submissionType === 'bug_report' || row.submission_type === 'bug_report'
        ? 'bug_report'
        : 'general_feedback',
    category: String(row.category || 'Other'),
    priority: (row.priority || 'Medium') as FeedbackPriority,
    title: String(row.title || ''),
    description: String(row.description || ''),
    reproductionSteps: row.reproductionSteps ?? row.reproduction_steps ?? null,
    expectedBehavior: row.expectedBehavior ?? row.expected_behavior ?? null,
    actualBehavior: row.actualBehavior ?? row.actual_behavior ?? null,
    deviceInfo: row.deviceInfo ?? row.device_info ?? null,
    attachmentPath: row.attachmentPath ?? row.attachment_path ?? null,
    attachmentUrl: null,
    attachmentName: row.attachmentName ?? row.attachment_name ?? null,
    attachmentMime: null,
    attachmentSizeBytes: null,
    status: (row.status || 'Pending') as FeedbackReportStatus,
    adminNotes: row.adminNotes ?? row.admin_notes ?? null,
    adminResponse: row.adminResponse ?? row.admin_response ?? null,
    adminRespondedAt: row.adminRespondedAt ?? row.admin_responded_at ?? null,
    adminResponderId: row.adminResponderId ?? row.admin_responder_id ?? null,
    isPublicApproved: Boolean(row.isPublicApproved ?? row.is_public_approved),
    publicApprovedAt: row.publicApprovedAt ?? row.public_approved_at ?? null,
    duplicateOfId: row.duplicateOfId ?? row.duplicate_of_id ?? null,
    duplicateOfTicketNumber: row.duplicateOfTicketNumber ?? null,
    resolvedAt,
    resolutionMinutes:
      Number.isFinite(c) && Number.isFinite(r) ? Math.max(0, Math.round((r - c) / 60000)) : null,
    replies: Array.isArray(row.replies) ? row.replies : [],
    voteCount: typeof row.voteCount === 'number' ? row.voteCount : undefined,
    emailStatus: (row.emailStatus || row.email_status || 'disabled') as FeedbackReportRecord['emailStatus'],
    emailError: row.emailError ?? row.email_error ?? null,
    createdAt,
    updatedAt: String(row.updatedAt || row.updated_at || createdAt),
  };
}

async function fetchSuperadminApi<T>(
  path: string,
  init: RequestInit = {},
  token: string | null
): Promise<
  | { kind: 'ok'; data: T }
  | { kind: 'auth_denied'; status: number; error: string }
  | { kind: 'api_unavailable'; status: number; error: string }
  | { kind: 'error'; status: number; error: string }
> {
  if (!token) {
    return { kind: 'auth_denied', status: 401, error: 'Authentication required.' };
  }

  try {
    const res = await fetch(path, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
    const payload = await res.json().catch(() => null);
    if (res.status === 401 || res.status === 403) {
      return {
        kind: 'auth_denied',
        status: res.status,
        error: payload?.error || 'Forbidden: super_admin role required.',
      };
    }
    if (res.status === 404 || res.status === 502 || res.status === 503) {
      return {
        kind: 'api_unavailable',
        status: res.status,
        error: payload?.error || `Endpoint unavailable (${res.status}).`,
      };
    }
    if (!res.ok || payload?.success === false) {
      return {
        kind: 'error',
        status: res.status,
        error: payload?.error || `Request failed (${res.status}).`,
      };
    }
    return { kind: 'ok', data: payload as T };
  } catch (err: any) {
    return {
      kind: 'api_unavailable',
      status: 0,
      error: err?.message || 'Backend API unreachable.',
    };
  }
}

/**
 * Revalidates session JWT claims on mount or manual refresh, then checks backend & Supabase DB.
 * Fails closed whenever role !== 'super_admin'.
 */
export async function verifySuperadminSession(
  forceRefresh: boolean = true
): Promise<SuperadminSessionResult> {
  if (!isSupabaseConfigured()) {
    return {
      authorized: false,
      statusCode: 401,
      userId: null,
      email: null,
      role: null,
      error: 'Supabase authentication must be configured for Superadmin access.',
    };
  }

  const ctx = await getFreshSuperadminBearer(forceRefresh);
  if (!ctx.token || !ctx.userId) {
    return {
      authorized: false,
      statusCode: 401,
      userId: null,
      email: null,
      role: null,
      error: 'Please sign in with an authorized super_admin account.',
    };
  }

  if (ctx.appRole !== 'super_admin') {
    return {
      authorized: false,
      statusCode: 403,
      userId: ctx.userId,
      email: ctx.email,
      role: ctx.appRole,
      error: 'Access Denied: Your account does not hold the trusted super_admin role.',
    };
  }

  // Primary server verification
  const apiRes = await fetchSuperadminApi<{
    authorized: boolean;
    userId: string;
    email: string | null;
    role: string;
  }>('/api/superadmin/session', { method: 'GET' }, ctx.token);

  if (apiRes.kind === 'ok' && apiRes.data.authorized) {
    return {
      authorized: true,
      statusCode: 200,
      userId: apiRes.data.userId || ctx.userId,
      email: apiRes.data.email || ctx.email,
      role: apiRes.data.role || 'super_admin',
    };
  }

  if (apiRes.kind === 'auth_denied') {
    return {
      authorized: false,
      statusCode: apiRes.status,
      userId: ctx.userId,
      email: ctx.email,
      role: ctx.appRole,
      error: apiRes.error,
    };
  }

  // Fallback ONLY when Express API is unreachable (static deploy) -> verify directly via Supabase RPC
  if (ctx.supabase && apiRes.kind === 'api_unavailable') {
    const sb = ctx.supabase as any;
    const rpcRes = await sb.rpc('rpc_superadmin_check');
    if (!rpcRes.error && rpcRes.data === true) {
      return {
        authorized: true,
        statusCode: 200,
        userId: ctx.userId,
        email: ctx.email,
        role: 'super_admin',
      };
    }
    return {
      authorized: false,
      statusCode: 403,
      userId: ctx.userId,
      email: ctx.email,
      role: ctx.appRole,
      error: rpcRes.error?.message || 'Database super_admin verification failed.',
    };
  }

  return {
    authorized: false,
    statusCode: apiRes.kind === 'ok' ? 403 : apiRes.status || 403,
    userId: ctx.userId,
    email: ctx.email,
    role: ctx.appRole,
    error: apiRes.kind === 'ok' ? 'Superadmin authorization denied.' : apiRes.error || 'Superadmin authorization denied.',
  };
}

export async function fetchSuperadminOverview(): Promise<{
  success: boolean;
  data?: SuperadminOverviewPayload;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<SuperadminOverviewPayload & { success: boolean }>(
    '/api/superadmin/overview',
    { method: 'GET' },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return {
      success: true,
      data: {
        metrics: apiRes.data.metrics,
        recentFeedback: apiRes.data.recentFeedback || [],
        recentAuditLogs: apiRes.data.recentAuditLogs || [],
      },
    };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_get_overview');
    if (!rpc.error && rpc.data) {
      return { success: true, data: rpc.data as SuperadminOverviewPayload };
    }
    return { success: false, statusCode: 403, error: rpc.error?.message || 'Failed to load overview.' };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function fetchSuperadminFeedback(params: {
  status?: string;
  category?: string;
  search?: string;
  sort?: 'asc' | 'desc';
}): Promise<{
  success: boolean;
  reports: FeedbackReportRecord[];
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.category) qs.set('category', params.category);
  if (params.search) qs.set('search', params.search);
  if (params.sort) qs.set('sort', params.sort);

  const apiRes = await fetchSuperadminApi<{ success: boolean; reports: any[] }>(
    `/api/superadmin/feedback${qs.toString() ? `?${qs.toString()}` : ''}`,
    { method: 'GET' },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return {
      success: true,
      reports: (apiRes.data.reports || []).map(mapRpcFeedbackRow),
    };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, reports: [], statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_list_feedback', {
      p_status: params.status || null,
      p_category: params.category || null,
      p_search: params.search || null,
      p_sort_dir: params.sort || 'desc',
    });
    if (!rpc.error && rpc.data) {
      return {
        success: true,
        reports: Array.isArray(rpc.data.reports) ? rpc.data.reports.map(mapRpcFeedbackRow) : [],
      };
    }
    return { success: false, reports: [], statusCode: 403, error: rpc.error?.message || 'Unable to load feedback.' };
  }
  return { success: false, reports: [], statusCode: 401, error: 'Authentication required.' };
}

export async function updateSuperadminFeedback(params: {
  reportId: string;
  status?: FeedbackReportStatus;
  priority?: FeedbackPriority;
  adminResponse?: string;
  adminNotes?: string | null;
  isPublicApproved?: boolean;
}): Promise<{
  success: boolean;
  report?: FeedbackReportRecord;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean; report: any }>(
    `/api/superadmin/feedback/${encodeURIComponent(params.reportId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: params.status,
        priority: params.priority,
        adminResponse: params.adminResponse,
        adminNotes: params.adminNotes,
        isPublicApproved: params.isPublicApproved,
      }),
    },
    ctx.token
  );

  if (apiRes.kind === 'ok') {
    return {
      success: true,
      report: apiRes.data.report ? mapRpcFeedbackRow(apiRes.data.report) : undefined,
    };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_update_feedback', {
      p_report_id: params.reportId,
      p_status: params.status || null,
      p_admin_response: params.adminResponse?.trim() || null,
      p_admin_notes: params.adminNotes === undefined ? null : params.adminNotes || '',
      p_priority: params.priority || null,
      p_is_public_approved:
        typeof params.isPublicApproved === 'boolean' ? params.isPublicApproved : null,
    });
    if (!rpc.error && rpc.data?.success !== false) {
      return {
        success: true,
        report: rpc.data?.report ? mapRpcFeedbackRow(rpc.data.report) : undefined,
      };
    }
    return {
      success: false,
      statusCode: 403,
      error: rpc.data?.error || rpc.error?.message || 'Failed to update feedback.',
    };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function fetchSuperadminUsers(params: {
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  success: boolean;
  users: SuperadminUserRecord[];
  total: number;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));

  const apiRes = await fetchSuperadminApi<{
    success: boolean;
    users: SuperadminUserRecord[];
    total: number;
  }>(`/api/superadmin/users${qs.toString() ? `?${qs.toString()}` : ''}`, { method: 'GET' }, ctx.token);

  if (apiRes.kind === 'ok') {
    return {
      success: true,
      users: apiRes.data.users || [],
      total: Number(apiRes.data.total || 0),
    };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, users: [], total: 0, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_list_users', {
      p_search: params.search || null,
      p_limit: params.limit || 50,
      p_offset: params.offset || 0,
    });
    if (!rpc.error && rpc.data) {
      return {
        success: true,
        users: Array.isArray(rpc.data.users) ? rpc.data.users : [],
        total: Number(rpc.data.total || 0),
      };
    }
    return { success: false, users: [], total: 0, statusCode: 403, error: rpc.error?.message || 'Unable to load users.' };
  }
  return { success: false, users: [], total: 0, statusCode: 401, error: 'Authentication required.' };
}

export async function updateSuperadminUserStatus(params: {
  userId: string;
  accountStatus: SuperadminAccountStatus;
  reason?: string;
}): Promise<{
  success: boolean;
  accountStatus?: SuperadminAccountStatus;
  moderationNote?: string | null;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{
    success: boolean;
    accountStatus: SuperadminAccountStatus;
    moderationNote: string | null;
  }>(
    `/api/superadmin/users/${encodeURIComponent(params.userId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        accountStatus: params.accountStatus,
        reason: params.reason || null,
      }),
    },
    ctx.token
  );

  if (apiRes.kind === 'ok') {
    return {
      success: true,
      accountStatus: apiRes.data.accountStatus,
      moderationNote: apiRes.data.moderationNote,
    };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_update_user_status', {
      p_target_user_id: params.userId,
      p_account_status: params.accountStatus,
      p_reason: params.reason || null,
    });
    if (!rpc.error && rpc.data?.success !== false) {
      return {
        success: true,
        accountStatus: rpc.data.accountStatus,
        moderationNote: rpc.data.moderationNote ?? null,
      };
    }
    return {
      success: false,
      statusCode: 403,
      error: rpc.data?.error || rpc.error?.message || 'Unable to update user status.',
    };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function fetchSuperadminAnalytics(): Promise<{
  success: boolean;
  data?: SuperadminAnalyticsPayload;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<SuperadminAnalyticsPayload & { success: boolean }>(
    '/api/superadmin/analytics',
    { method: 'GET' },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return { success: true, data: apiRes.data };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_get_analytics');
    if (!rpc.error && rpc.data) {
      return { success: true, data: rpc.data as SuperadminAnalyticsPayload };
    }
    return { success: false, statusCode: 403, error: rpc.error?.message || 'Unable to load analytics.' };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function fetchSuperadminSystemHealth(): Promise<{
  success: boolean;
  data?: SuperadminSystemHealthPayload;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<SuperadminSystemHealthPayload & { success: boolean }>(
    '/api/superadmin/system-health',
    { method: 'GET' },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return { success: true, data: apiRes.data };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const start = performance.now();
    const rpc = await sb.rpc('rpc_superadmin_get_system_health');
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    if (!rpc.error && rpc.data) {
      return {
        success: true,
        data: {
          checkedAt: new Date().toISOString(),
          server: {
            status: 'healthy',
            uptimeSeconds: null,
            nodeVersion: null,
            supabaseConfigured: isSupabaseConfigured(),
          },
          database: {
            status: 'connected',
            latencyMs,
            errorCount24h: Number(rpc.data.errorCount24h || 0),
            failedFeedbackSubmissions: Array.isArray(rpc.data.failedFeedbackSubmissions)
              ? rpc.data.failedFeedbackSubmissions
              : [],
            recentErrorEvents: Array.isArray(rpc.data.recentErrorEvents)
              ? rpc.data.recentErrorEvents
              : [],
          },
          aiProvider: {
            provider: 'Gemini AI (@google/genai)',
            configured: false,
            status: 'unavailable',
          },
          runtimeBufferErrors: [],
        },
      };
    }
    return { success: false, statusCode: 403, error: rpc.error?.message || 'Health check failed.' };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function fetchSuperadminAuditLogs(params?: {
  action?: string;
  limit?: number;
}): Promise<{
  success: boolean;
  logs: SuperadminAuditLogEntry[];
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const qs = new URLSearchParams();
  if (params?.action) qs.set('action', params.action);
  if (params?.limit) qs.set('limit', String(params.limit));

  const apiRes = await fetchSuperadminApi<{ success: boolean; logs: SuperadminAuditLogEntry[] }>(
    `/api/superadmin/audit-logs${qs.toString() ? `?${qs.toString()}` : ''}`,
    { method: 'GET' },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return { success: true, logs: apiRes.data.logs || [] };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, logs: [], statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_list_audit_logs', {
      p_action: params?.action || null,
      p_limit: params?.limit || 100,
    });
    if (!rpc.error && rpc.data) {
      return {
        success: true,
        logs: Array.isArray(rpc.data.logs) ? rpc.data.logs : [],
      };
    }
    return { success: false, logs: [], statusCode: 403, error: rpc.error?.message || 'Unable to load audit logs.' };
  }
  return { success: false, logs: [], statusCode: 401, error: 'Authentication required.' };
}

export async function fetchSuperadminPremiumAnalytics(params?: {
  status?: string;
  countryCode?: string;
}): Promise<{
  success: boolean;
  data?: SuperadminPremiumAnalyticsPayload & { paymentsLaunched?: boolean };
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.countryCode) qs.set('country', params.countryCode);

  const apiRes = await fetchSuperadminApi<
    SuperadminPremiumAnalyticsPayload & { success: boolean; paymentsLaunched?: boolean }
  >(
    `/api/superadmin/premium/analytics${qs.toString() ? `?${qs.toString()}` : ''}`,
    { method: 'GET' },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return { success: true, data: apiRes.data };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_get_premium_prereg_analytics', {
      p_campaign_key: PREMIUM_CAMPAIGN_KEY,
      p_status: params?.status || null,
      p_country_code: params?.countryCode || null,
    });
    if (!rpc.error && rpc.data) {
      return {
        success: true,
        data: rpc.data as SuperadminPremiumAnalyticsPayload,
      };
    }
    return {
      success: false,
      statusCode: 403,
      error: rpc.error?.message || 'Unable to load Premium Pre-Registration analytics.',
    };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function upsertSuperadminPremiumPricing(input: {
  countryCode: string;
  countryName: string;
  regionGroup: string;
  currencyCode: string;
  currencySymbol: string;
  minorUnitMultiplier: number;
  monthlyAmountMinor: number;
  yearlyAmountMinor?: number | null;
  lifetimeAmountMinor?: number | null;
  isAvailable: boolean;
  isActive: boolean;
  priceGuaranteeMode: PremiumPriceGuaranteeMode;
}): Promise<{
  success: boolean;
  pricing?: PremiumRegionalPricingConfig;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{
    success: boolean;
    pricing: PremiumRegionalPricingConfig;
  }>(
    '/api/superadmin/premium/pricing',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return { success: true, pricing: apiRes.data.pricing };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_upsert_premium_pricing', {
      p_country_code: input.countryCode,
      p_country_name: input.countryName,
      p_region_group: input.regionGroup,
      p_currency_code: input.currencyCode,
      p_currency_symbol: input.currencySymbol,
      p_minor_unit_multiplier: input.minorUnitMultiplier,
      p_monthly_amount_minor: input.monthlyAmountMinor,
      p_yearly_amount_minor: input.yearlyAmountMinor ?? null,
      p_lifetime_amount_minor: input.lifetimeAmountMinor ?? null,
      p_is_available: input.isAvailable,
      p_is_active: input.isActive,
      p_price_guarantee_mode: input.priceGuaranteeMode,
    });
    if (!rpc.error && rpc.data?.success !== false) {
      return { success: true, pricing: rpc.data?.pricing };
    }
    return {
      success: false,
      statusCode: 403,
      error: rpc.data?.error || rpc.error?.message || 'Unable to update regional pricing.',
    };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function sendSuperadminPremiumLaunchNotice(input: {
  title: string;
  body: string;
}): Promise<{
  success: boolean;
  targetedUsers?: number;
  notificationsCreated?: number;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{
    success: boolean;
    targetedUsers: number;
    notificationsCreated: number;
  }>(
    '/api/superadmin/premium/notify-launch',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return {
      success: true,
      targetedUsers: apiRes.data.targetedUsers,
      notificationsCreated: apiRes.data.notificationsCreated,
    };
  }
  return {
    success: false,
    statusCode: apiRes.status,
    error: apiRes.error,
  };
}

export async function updateSuperadminUserRole(params: {
  userId: string;
  role: 'player' | 'community_tester';
  reason?: string;
}): Promise<{
  success: boolean;
  userId?: string;
  role?: 'player' | 'community_tester';
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{
    success: boolean;
    userId: string;
    role: 'player' | 'community_tester';
  }>(
    `/api/superadmin/users/${encodeURIComponent(params.userId)}/role`,
    {
      method: 'POST',
      body: JSON.stringify({
        role: params.role,
        reason: params.reason?.trim() || null,
      }),
    },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return {
      success: true,
      userId: apiRes.data.userId,
      role: apiRes.data.role,
    };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const rpc = await sb.rpc('rpc_superadmin_set_user_role', {
      p_target_user_id: params.userId,
      p_role: params.role,
      p_reason: params.reason?.trim() || null,
    });
    if (!rpc.error && rpc.data?.success !== false) {
      return {
        success: true,
        userId: rpc.data.userId || params.userId,
        role: rpc.data.role || params.role,
      };
    }
    return {
      success: false,
      statusCode: 403,
      error: rpc.data?.error || rpc.error?.message || 'Unable to assign role.',
    };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function fetchSuperadminTestingAnnouncements(): Promise<{
  success: boolean;
  announcements: CommunityTestingAnnouncement[];
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{
    success: boolean;
    announcements: CommunityTestingAnnouncement[];
  }>('/api/superadmin/testing-announcements', { method: 'GET' }, ctx.token);
  if (apiRes.kind === 'ok') {
    return {
      success: true,
      announcements: Array.isArray(apiRes.data.announcements) ? apiRes.data.announcements : [],
    };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, announcements: [], statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const { data, error } = await sb
      .from('community_testing_announcements')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });
    if (!error) {
      return {
        success: true,
        announcements: (data || []).map((r: any) => ({
          id: String(r.id),
          title: String(r.title || ''),
          body: String(r.body || ''),
          focusArea: String(r.focus_area || 'General Testing'),
          versionTag: String(r.version_tag || 'v1.0'),
          isPinned: Boolean(r.is_pinned),
          isActive: Boolean(r.is_active),
          createdBy: r.created_by ?? null,
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at || r.created_at),
        })),
      };
    }
    return { success: false, announcements: [], statusCode: 403, error: error.message };
  }
  return { success: false, announcements: [], statusCode: 401, error: 'Authentication required.' };
}

export async function upsertSuperadminTestingAnnouncement(input: {
  id?: string;
  title: string;
  body: string;
  focusArea: string;
  versionTag: string;
  isPinned: boolean;
  isActive: boolean;
}): Promise<{
  success: boolean;
  announcement?: CommunityTestingAnnouncement;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{
    success: boolean;
    announcement: CommunityTestingAnnouncement;
  }>(
    '/api/superadmin/testing-announcements',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return { success: true, announcement: apiRes.data.announcement };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const payload = {
      title: input.title.trim(),
      body: input.body.trim(),
      focus_area: input.focusArea.trim() || 'General Testing',
      version_tag: input.versionTag.trim() || 'v1.0',
      is_pinned: Boolean(input.isPinned),
      is_active: input.isActive !== false,
      created_by: ctx.userId,
      updated_at: new Date().toISOString(),
    };
    const res = input.id
      ? await sb
          .from('community_testing_announcements')
          .update(payload)
          .eq('id', input.id)
          .select('*')
          .single()
      : await sb.from('community_testing_announcements').insert(payload).select('*').single();

    if (!res.error && res.data) {
      const r = res.data;
      return {
        success: true,
        announcement: {
          id: String(r.id),
          title: String(r.title || ''),
          body: String(r.body || ''),
          focusArea: String(r.focus_area || 'General Testing'),
          versionTag: String(r.version_tag || 'v1.0'),
          isPinned: Boolean(r.is_pinned),
          isActive: Boolean(r.is_active),
          createdBy: r.created_by ?? null,
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at || r.created_at),
        },
      };
    }
    return {
      success: false,
      statusCode: 403,
      error: res.error?.message || 'Unable to save testing announcement.',
    };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function deleteSuperadminTestingAnnouncement(id: string): Promise<{
  success: boolean;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean }>(
    `/api/superadmin/testing-announcements/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return { success: true };
  }
  if (apiRes.kind === 'auth_denied' || apiRes.kind === 'error') {
    return { success: false, statusCode: apiRes.status, error: apiRes.error };
  }
  if (ctx.supabase && ctx.token) {
    const sb = ctx.supabase as any;
    const { error } = await sb
      .from('community_testing_announcements')
      .delete()
      .eq('id', id);
    if (!error) return { success: true };
    return { success: false, statusCode: 403, error: error.message };
  }
  return { success: false, statusCode: 401, error: 'Authentication required.' };
}

export async function fetchSuperadminBattleOverview(): Promise<{
  success: boolean;
  data?: SuperadminBattleOverviewResponse;
  error?: string;
}> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<SuperadminBattleOverviewResponse & { success: boolean }>(
    '/api/superadmin/battle/overview',
    { method: 'GET' },
    ctx.token
  );
  if (apiRes.kind === 'ok') {
    return { success: true, data: apiRes.data };
  }
  return { success: false, error: apiRes.error || 'Failed to load Battle management data.' };
}

export async function createSuperadminBattleTournament(input: {
  title: string;
  subtitle?: string;
  tier: CountryTournamentTier;
  continentFilter?: BattleContinent | null;
  rewardBattleCoins?: number;
  minLevel?: number;
  endsAt?: string;
}): Promise<{ success: boolean; tournament?: CountryTournament; error?: string }> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean; tournament: CountryTournament }>(
    '/api/superadmin/battle/tournaments',
    { method: 'POST', body: JSON.stringify(input) },
    ctx.token
  );
  if (apiRes.kind === 'ok') return { success: true, tournament: apiRes.data.tournament };
  return { success: false, error: apiRes.error || 'Failed to create tournament.' };
}

export async function updateSuperadminBattleTournamentStage(
  tournamentId: string,
  stage: CountryTournamentStage,
  status?: 'scheduled' | 'active' | 'completed' | 'cancelled'
): Promise<{ success: boolean; error?: string }> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean }>(
    `/api/superadmin/battle/tournaments/${encodeURIComponent(tournamentId)}/stage`,
    { method: 'POST', body: JSON.stringify({ stage, status }) },
    ctx.token
  );
  if (apiRes.kind === 'ok') return { success: true };
  return { success: false, error: apiRes.error || 'Failed to update tournament stage.' };
}

export async function updateSuperadminBattleConfig(input: {
  seasonName?: string;
  arenaDefaultCoinsWinner?: number;
  guildWarDailyContributionCap?: number;
  triggerSeasonReset?: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean }>(
    '/api/superadmin/battle/config',
    { method: 'POST', body: JSON.stringify(input) },
    ctx.token
  );
  if (apiRes.kind === 'ok') return { success: true };
  return { success: false, error: apiRes.error || 'Failed to update battle config.' };
}

export async function resolveSuperadminBattleSuspicious(
  id: string,
  decision: 'approve' | 'reject_void',
  note?: string
): Promise<{ success: boolean; error?: string }> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean }>(
    `/api/superadmin/battle/suspicious/${encodeURIComponent(id)}/resolve`,
    { method: 'POST', body: JSON.stringify({ decision, note }) },
    ctx.token
  );
  if (apiRes.kind === 'ok') return { success: true };
  return { success: false, error: apiRes.error || 'Failed to resolve suspicious entry.' };
}

export async function resolveSuperadminBattleDispute(
  id: string,
  decision: 'dismiss' | 'void_match' | 'award_forfeit',
  options?: { winnerTeam?: ArenaTeamSide; note?: string }
): Promise<{ success: boolean; error?: string }> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean }>(
    `/api/superadmin/battle/disputes/${encodeURIComponent(id)}/resolve`,
    { method: 'POST', body: JSON.stringify({ decision, ...options }) },
    ctx.token
  );
  if (apiRes.kind === 'ok') return { success: true };
  return { success: false, error: apiRes.error || 'Failed to resolve dispute.' };
}

export async function adjustSuperadminBattleCoins(input: {
  userId: string;
  delta: number;
  reason: string;
}): Promise<{ success: boolean; newBalance?: number; error?: string }> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean; newBalance: number }>(
    '/api/superadmin/battle/rewards/adjust',
    { method: 'POST', body: JSON.stringify(input) },
    ctx.token
  );
  if (apiRes.kind === 'ok') return { success: true, newBalance: apiRes.data.newBalance };
  return { success: false, error: apiRes.error || 'Failed to adjust Battle Coins.' };
}

export async function setSuperadminBattleSuspension(input: {
  userId: string;
  suspended: boolean;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  const ctx = await getFreshSuperadminBearer(false);
  const apiRes = await fetchSuperadminApi<{ success: boolean }>(
    `/api/superadmin/battle/users/${encodeURIComponent(input.userId)}/suspension`,
    { method: 'POST', body: JSON.stringify({ suspended: input.suspended, reason: input.reason }) },
    ctx.token
  );
  if (apiRes.kind === 'ok') return { success: true };
  return { success: false, error: apiRes.error || 'Failed to update competitive suspension.' };
}

