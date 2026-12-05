import type { Express, Request, Response } from 'express';
import {
  isSupabaseAuthConfigured,
  resolveVerifiedSuperAdmin,
  type SuperAdminTokenVerifier,
} from './authGuard.ts';

const ALLOWED_FEEDBACK_STATUSES = new Set([
  'Pending',
  'Reviewing',
  'Resolved',
  'Rejected',
  'Submitted',
  'Under Review',
  'In Progress',
  'Closed',
]);

const ALLOWED_FEEDBACK_PRIORITIES = new Set(['Low', 'Medium', 'High', 'Critical']);
const ALLOWED_ACCOUNT_STATUSES = new Set(['active', 'flagged', 'suspended']);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface RuntimeErrorEventRecord {
  id: string;
  source: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  message: string;
  context: Record<string, unknown>;
  userId?: string | null;
  createdAt: string;
}

export interface SupabaseRpcResult {
  ok: boolean;
  status: number;
  data: any;
  error?: string;
}

export interface SuperadminServiceDeps {
  verifyBearerUser?: SuperAdminTokenVerifier;
  callSupabaseRpc?: (
    rpcName: string,
    bearerToken: string,
    payload?: Record<string, any>
  ) => Promise<SupabaseRpcResult>;
}

const serverErrorRingBuffer: RuntimeErrorEventRecord[] = [];

export function recordSuperadminRuntimeError(params: {
  source: string;
  severity?: 'info' | 'warning' | 'error' | 'critical';
  message: string;
  context?: Record<string, unknown>;
  userId?: string | null;
}) {
  const cleanSource = String(params.source || 'server').trim().slice(0, 80) || 'server';
  const cleanMsg = String(params.message || 'Unknown error').trim().slice(0, 600);
  const sev = params.severity || 'error';
  serverErrorRingBuffer.unshift({
    id: `srv_err_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    source: cleanSource,
    severity: sev,
    message: cleanMsg,
    context: params.context && typeof params.context === 'object' ? params.context : {},
    userId: params.userId ?? null,
    createdAt: new Date().toISOString(),
  });
  if (serverErrorRingBuffer.length > 50) {
    serverErrorRingBuffer.length = 50;
  }
}

function getSupabaseEnv() {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  return { supabaseUrl, anonKey };
}

async function defaultCallSupabaseRpc(
  rpcName: string,
  bearerToken: string,
  payload: Record<string, any> = {}
): Promise<SupabaseRpcResult> {
  const { supabaseUrl, anonKey } = getSupabaseEnv();
  if (!supabaseUrl || !anonKey) {
    return {
      ok: false,
      status: 503,
      data: null,
      error: 'Supabase environment variables are not configured on the server.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${encodeURIComponent(rpcName)}`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const parsed = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: parsed,
        error: parsed?.message || parsed?.error || `Supabase RPC ${rpcName} failed (HTTP ${res.status}).`,
      };
    }
    return { ok: true, status: res.status, data: parsed };
  } catch (err: any) {
    const msg = err?.message || `Supabase RPC ${rpcName} request error.`;
    recordSuperadminRuntimeError({
      source: 'superadmin_rpc',
      severity: 'error',
      message: msg,
      context: { rpcName },
    });
    return {
      ok: false,
      status: 502,
      data: null,
      error: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function createSuperadminService(deps: SuperadminServiceDeps = {}) {
  const runRpc = deps.callSupabaseRpc || defaultCallSupabaseRpc;

  const requireSuperadmin = async (req: Request, res: Response) => {
    const auth = await resolveVerifiedSuperAdmin(req, deps.verifyBearerUser);
    if (!auth.ok || !auth.bearerToken) {
      res.status(auth.status).json({
        success: false,
        authorized: false,
        error: auth.error || 'Forbidden: super_admin role required.',
      });
      return null;
    }
    return auth as {
      ok: true;
      status: 200;
      userId: string;
      email?: string;
      appRole: 'super_admin';
      bearerToken: string;
    };
  };

  const registerRoutes = (app: Express) => {
    // 1. Strict Superadmin Session Check (returns 401/403 unless trusted app_metadata.role === 'super_admin')
    app.get('/api/superadmin/session', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const dbCheck = await runRpc('rpc_superadmin_check', auth.bearerToken, {});
      if (!dbCheck.ok || dbCheck.data !== true) {
        res.status(dbCheck.status === 401 || dbCheck.status === 403 ? dbCheck.status : 403).json({
          success: false,
          authorized: false,
          error:
            dbCheck.error ||
            'Database verification rejected super_admin role. Ensure migration 20261210 is applied and refresh your session.',
        });
        return;
      }

      res.json({
        success: true,
        authorized: true,
        userId: auth.userId,
        email: auth.email || null,
        role: auth.appRole,
      });
    });

    // 2. Command Centre Overview
    app.get('/api/superadmin/overview', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const rpc = await runRpc('rpc_superadmin_get_overview', auth.bearerToken, {});
      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 500).json({
          success: false,
          error: rpc.error || 'Unable to load overview metrics.',
        });
        return;
      }

      res.json({
        success: true,
        ...rpc.data,
      });
    });

    // 3. Feedback Management List
    app.get('/api/superadmin/feedback', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const sort = req.query.sort === 'asc' ? 'asc' : 'desc';

      const rpc = await runRpc('rpc_superadmin_list_feedback', auth.bearerToken, {
        p_status: status || null,
        p_category: category || null,
        p_search: search || null,
        p_sort_dir: sort,
      });

      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 500).json({
          success: false,
          error: rpc.error || 'Unable to load feedback submissions.',
        });
        return;
      }

      res.json({
        success: true,
        reports: Array.isArray(rpc.data.reports) ? rpc.data.reports : [],
      });
    });

    // 4. Feedback Status & Administrator Response Update (creates immutable audit log in DB)
    app.patch('/api/superadmin/feedback/:id', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const reportId = String(req.params.id || '').trim();
      if (!UUID_REGEX.test(reportId)) {
        res.status(400).json({ success: false, error: 'Invalid feedback report UUID.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const status =
        typeof body.status === 'string' && body.status.trim() ? body.status.trim() : null;
      const priority =
        typeof body.priority === 'string' && body.priority.trim() ? body.priority.trim() : null;
      const adminResponse =
        typeof body.adminResponse === 'string' ? body.adminResponse.trim().slice(0, 3000) : null;
      const adminNotes =
        body.adminNotes === undefined
          ? null
          : body.adminNotes === null
          ? ''
          : String(body.adminNotes).trim().slice(0, 2000);
      const isPublicApproved =
        typeof body.isPublicApproved === 'boolean' ? body.isPublicApproved : null;

      if (status && !ALLOWED_FEEDBACK_STATUSES.has(status)) {
        res.status(400).json({ success: false, error: `Unsupported status "${status}".` });
        return;
      }
      if (priority && !ALLOWED_FEEDBACK_PRIORITIES.has(priority)) {
        res.status(400).json({ success: false, error: `Unsupported priority "${priority}".` });
        return;
      }

      const rpc = await runRpc('rpc_superadmin_update_feedback', auth.bearerToken, {
        p_report_id: reportId,
        p_status: status,
        p_admin_response: adminResponse && adminResponse.length > 0 ? adminResponse : null,
        p_admin_notes: adminNotes,
        p_priority: priority,
        p_is_public_approved: isPublicApproved,
      });

      if (!rpc.ok || !rpc.data || rpc.data?.success === false) {
        res.status(rpc.status >= 400 ? rpc.status : 400).json({
          success: false,
          error: rpc.data?.error || rpc.error || 'Could not update feedback submission.',
        });
        return;
      }

      res.json({
        success: true,
        report: rpc.data.report,
      });
    });

    // 5. User Management Directory (Read-only player records + counts; no XP/role edit)
    app.get('/api/superadmin/users', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const offset = Math.max(0, Number(req.query.offset) || 0);

      const rpc = await runRpc('rpc_superadmin_list_users', auth.bearerToken, {
        p_search: search || null,
        p_limit: limit,
        p_offset: offset,
      });

      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 500).json({
          success: false,
          error: rpc.error || 'Unable to load player directory.',
        });
        return;
      }

      res.json({
        success: true,
        users: Array.isArray(rpc.data.users) ? rpc.data.users : [],
        total: Number(rpc.data.total || 0),
      });
    });

    // 6. Audited Account Moderation Flag / Suspend / Restore (never touches XP or role)
    app.patch('/api/superadmin/users/:id/status', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const targetUserId = String(req.params.id || '').trim();
      if (!UUID_REGEX.test(targetUserId)) {
        res.status(400).json({ success: false, error: 'Invalid target user UUID.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const accountStatus = String(body.accountStatus || '').trim().toLowerCase();
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : null;

      if (!ALLOWED_ACCOUNT_STATUSES.has(accountStatus)) {
        res.status(400).json({
          success: false,
          error: 'accountStatus must be one of active, flagged, suspended.',
        });
        return;
      }

      const rpc = await runRpc('rpc_superadmin_update_user_status', auth.bearerToken, {
        p_target_user_id: targetUserId,
        p_account_status: accountStatus,
        p_reason: reason,
      });

      if (!rpc.ok || !rpc.data || rpc.data?.success === false) {
        res.status(rpc.status >= 400 ? rpc.status : 400).json({
          success: false,
          error: rpc.data?.error || rpc.error || 'Unable to update account moderation status.',
        });
        return;
      }

      res.json({
        success: true,
        userId: rpc.data.userId,
        accountStatus: rpc.data.accountStatus,
        moderationNote: rpc.data.moderationNote ?? null,
      });
    });

    // 7. Reports & Analytics (Real DB Aggregations)
    app.get('/api/superadmin/analytics', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const rpc = await runRpc('rpc_superadmin_get_analytics', auth.bearerToken, {});
      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 500).json({
          success: false,
          error: rpc.error || 'Unable to load analytics.',
        });
        return;
      }

      res.json({
        success: true,
        ...rpc.data,
      });
    });

    // 8. System Health (Live DB Connectivity, AI Config Status, Real Error Logs)
    app.get('/api/superadmin/system-health', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const startedAt = Date.now();
      const dbHealth = await runRpc('rpc_superadmin_get_system_health', auth.bearerToken, {});
      const dbLatencyMs = Math.max(1, Date.now() - startedAt);
      const geminiConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());

      res.json({
        success: true,
        checkedAt: new Date().toISOString(),
        server: {
          status: 'healthy',
          uptimeSeconds: Math.round(process.uptime()),
          nodeVersion: process.version,
          supabaseConfigured: isSupabaseAuthConfigured(),
        },
        database: dbHealth.ok && dbHealth.data
          ? {
              status: 'connected',
              latencyMs: dbLatencyMs,
              errorCount24h: Number(dbHealth.data.errorCount24h || 0),
              failedFeedbackSubmissions: Array.isArray(dbHealth.data.failedFeedbackSubmissions)
                ? dbHealth.data.failedFeedbackSubmissions
                : [],
              recentErrorEvents: Array.isArray(dbHealth.data.recentErrorEvents)
                ? dbHealth.data.recentErrorEvents
                : [],
            }
          : {
              status: 'unavailable',
              latencyMs: null,
              error: dbHealth.error || 'Database health RPC unavailable.',
              errorCount24h: null,
              failedFeedbackSubmissions: [],
              recentErrorEvents: [],
            },
        aiProvider: {
          provider: 'Gemini AI (@google/genai)',
          configured: geminiConfigured,
          status: geminiConfigured ? 'configured' : 'missing',
        },
        runtimeBufferErrors: serverErrorRingBuffer.slice(0, 20),
      });
    });

    // 9. Security & Audit Logs (Append-only)
    app.get('/api/superadmin/audit-logs', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      const limit = Math.min(300, Math.max(1, Number(req.query.limit) || 100));

      const rpc = await runRpc('rpc_superadmin_list_audit_logs', auth.bearerToken, {
        p_action: action || null,
        p_limit: limit,
      });

      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 500).json({
          success: false,
          error: rpc.error || 'Unable to load security audit logs.',
        });
        return;
      }

      res.json({
        success: true,
        logs: Array.isArray(rpc.data.logs) ? rpc.data.logs : [],
      });
    });
  };

  return { registerRoutes };
}
