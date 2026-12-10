import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import {
  isSupabaseAuthConfigured,
  resolveVerifiedSuperAdmin,
  type SuperAdminTokenVerifier,
} from './authGuard.ts';
import {
  deleteLocalTestingAnnouncement,
  listLocalTestingAnnouncements,
  setLocalUserRole,
  upsertLocalTestingAnnouncement,
} from './testingHubStore.ts';
import type {
  AnnouncementCategory,
  AnnouncementPriority,
  AnnouncementStatus,
  CommunityReportRecord,
  OfficialAnnouncement,
  SuperadminAuditLogEntry,
  SuperadminCommunityOverviewPayload,
} from '../src/types/game.ts';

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

export interface SuperadminCommunityBridge {
  getCommunityOverviewSync: () => SuperadminCommunityOverviewPayload;
  listCommunityReportsSync: (statusFilter?: string) => CommunityReportRecord[];
  resolveCommunityReport: (
    reportId: string,
    action: 'dismiss' | 'hide_post' | 'delete_post',
    adminId: string,
    note?: string
  ) => Promise<{ ok: boolean; status?: string; postId?: string; error?: string }>;
  listAnnouncementsSync: () => OfficialAnnouncement[];
  upsertAnnouncement: (
    input: {
      id?: string;
      title: string;
      body: string;
      category: AnnouncementCategory;
      priority: AnnouncementPriority;
      status: AnnouncementStatus;
      isPinned: boolean;
      notifyPlayers: boolean;
      scheduledAt?: string | null;
      expiresAt?: string | null;
    },
    adminId: string
  ) => Promise<{ ok: boolean; announcement?: OfficialAnnouncement; error?: string }>;
  deleteAnnouncement: (id: string) => Promise<{ ok: boolean; error?: string }>;
}

export interface SuperadminServiceDeps {
  rootDir?: string;
  feedService?: SuperadminCommunityBridge;
  notifyAllPlayers?: (params: {
    eventKey: string;
    title: string;
    body: string;
    actionTab?: string;
  }) => Promise<void>;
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
  const LOCAL_AUDIT_PATH = deps.rootDir
    ? path.join(deps.rootDir, '.lifequest_superadmin_audit.json')
    : null;

  const appendLocalAuditLog = (entry: Omit<SuperadminAuditLogEntry, 'id' | 'createdAt'>) => {
    if (!LOCAL_AUDIT_PATH) return;
    try {
      let current: SuperadminAuditLogEntry[] = [];
      if (fs.existsSync(LOCAL_AUDIT_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_AUDIT_PATH, 'utf8'));
        if (Array.isArray(parsed?.logs)) current = parsed.logs;
      }
      current.unshift({
        id: `sa-aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        ...entry,
      });
      fs.writeFileSync(LOCAL_AUDIT_PATH, JSON.stringify({ logs: current.slice(0, 400) }, null, 2), 'utf8');
    } catch {
      // ignore local audit write error
    }
  };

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

    // 10. Community Management Overview
    app.get('/api/superadmin/community/overview', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      if (deps.feedService) {
        const overview = deps.feedService.getCommunityOverviewSync();
        res.json({ success: true, ...overview });
        return;
      }

      const rpc = await runRpc('rpc_superadmin_get_community_overview', auth.bearerToken, {});
      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 500).json({
          success: false,
          error: rpc.error || 'Unable to load community overview.',
        });
        return;
      }
      res.json({ success: true, ...rpc.data });
    });

    // 11. Reported Community Content Queue
    app.get('/api/superadmin/community/reports', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      if (deps.feedService) {
        const reports = deps.feedService.listCommunityReportsSync(statusFilter || undefined);
        res.json({ success: true, reports });
        return;
      }

      const rpc = await runRpc('rpc_superadmin_list_community_reports', auth.bearerToken, {
        p_status: statusFilter || null,
      });
      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 500).json({
          success: false,
          error: rpc.error || 'Unable to load community reports.',
        });
        return;
      }
      res.json({ success: true, reports: Array.isArray(rpc.data.reports) ? rpc.data.reports : [] });
    });

    app.post('/api/superadmin/community/reports/:id/resolve', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const reportId = String(req.params.id || '').trim();
      const action = String(req.body?.action || '').trim() as 'dismiss' | 'hide_post' | 'delete_post';
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : undefined;

      if (!reportId || !['dismiss', 'hide_post', 'delete_post'].includes(action)) {
        res.status(400).json({
          success: false,
          error: 'reportId and valid action (dismiss, hide_post, delete_post) are required.',
        });
        return;
      }

      if (deps.feedService) {
        const outcome = await deps.feedService.resolveCommunityReport(
          reportId,
          action,
          auth.userId,
          note
        );
        if (!outcome.ok) {
          res.status(404).json({ success: false, error: outcome.error });
          return;
        }
        appendLocalAuditLog({
          adminId: auth.userId,
          adminEmail: auth.email || null,
          action: `community_report_${action}`,
          targetTable: 'community_reports',
          targetId: reportId,
          details: { postId: outcome.postId, status: outcome.status, note: note || null },
        });
        res.json({ success: true, status: outcome.status, postId: outcome.postId });
        return;
      }

      const rpc = await runRpc('rpc_superadmin_resolve_community_report', auth.bearerToken, {
        p_report_id: reportId,
        p_action: action,
        p_note: note || null,
      });
      if (!rpc.ok || !rpc.data || rpc.data?.success === false) {
        res.status(rpc.status >= 400 ? rpc.status : 400).json({
          success: false,
          error: rpc.data?.error || rpc.error || 'Could not resolve report.',
        });
        return;
      }
      res.json({ success: true, status: rpc.data.status });
    });

    // 12. Official Announcements CRUD
    app.get('/api/superadmin/announcements', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      if (deps.feedService) {
        const announcements = deps.feedService.listAnnouncementsSync();
        res.json({ success: true, announcements });
        return;
      }

      const rpc = await runRpc('rpc_superadmin_list_announcements', auth.bearerToken, {});
      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 500).json({
          success: false,
          error: rpc.error || 'Unable to load announcements.',
        });
        return;
      }
      res.json({
        success: true,
        announcements: Array.isArray(rpc.data.announcements) ? rpc.data.announcements : [],
      });
    });

    const handleUpsertAnnouncement = async (req: Request, res: Response, existingId?: string) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const input = {
        id: existingId || (typeof body.id === 'string' && body.id.trim() ? body.id.trim() : undefined),
        title: String(body.title || '').trim(),
        body: String(body.body || '').trim(),
        category: String(body.category || 'Official News').trim() as AnnouncementCategory,
        priority: String(body.priority || 'normal').trim() as AnnouncementPriority,
        status: String(body.status || 'draft').trim() as AnnouncementStatus,
        isPinned: Boolean(body.isPinned),
        notifyPlayers: Boolean(body.notifyPlayers),
        scheduledAt: typeof body.scheduledAt === 'string' && body.scheduledAt.trim() ? body.scheduledAt.trim() : null,
        expiresAt: typeof body.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt.trim() : null,
      };

      if (deps.feedService) {
        const out = await deps.feedService.upsertAnnouncement(input, auth.userId);
        if (!out.ok || !out.announcement) {
          res.status(400).json({ success: false, error: out.error || 'Invalid announcement.' });
          return;
        }
        appendLocalAuditLog({
          adminId: auth.userId,
          adminEmail: auth.email || null,
          action: input.id ? 'announcement_updated' : 'announcement_created',
          targetTable: 'official_announcements',
          targetId: out.announcement.id,
          details: {
            title: out.announcement.title,
            category: out.announcement.category,
            priority: out.announcement.priority,
            status: out.announcement.status,
            isPinned: out.announcement.isPinned,
          },
        });
        if (out.announcement.status === 'published' && out.announcement.notifyPlayers && deps.notifyAllPlayers) {
          await deps.notifyAllPlayers({
            eventKey: `official_ann:${out.announcement.id}:${out.announcement.updatedAt}`,
            title: `[${out.announcement.category}] ${out.announcement.title}`,
            body: out.announcement.body.slice(0, 180),
            actionTab: 'activity-feed',
          });
        }
        res.json({ success: true, announcement: out.announcement });
        return;
      }

      const rpc = await runRpc('rpc_superadmin_upsert_announcement', auth.bearerToken, {
        p_id: input.id || null,
        p_title: input.title,
        p_body: input.body,
        p_category: input.category,
        p_priority: input.priority,
        p_status: input.status,
        p_is_pinned: input.isPinned,
        p_notify_players: input.notifyPlayers,
        p_scheduled_at: input.scheduledAt,
        p_expires_at: input.expiresAt,
      });
      if (!rpc.ok || !rpc.data || rpc.data?.success === false) {
        res.status(rpc.status >= 400 ? rpc.status : 400).json({
          success: false,
          error: rpc.data?.error || rpc.error || 'Could not save announcement.',
        });
        return;
      }
      res.json({ success: true, announcement: rpc.data.announcement });
    };

    app.post('/api/superadmin/announcements', (req: Request, res: Response) =>
      handleUpsertAnnouncement(req, res)
    );
    app.patch('/api/superadmin/announcements/:id', (req: Request, res: Response) =>
      handleUpsertAnnouncement(req, res, String(req.params.id || '').trim())
    );

    app.delete('/api/superadmin/announcements/:id', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ success: false, error: 'Missing announcement ID.' });
        return;
      }

      if (deps.feedService) {
        const out = await deps.feedService.deleteAnnouncement(id);
        if (!out.ok) {
          res.status(404).json({ success: false, error: out.error });
          return;
        }
        appendLocalAuditLog({
          adminId: auth.userId,
          adminEmail: auth.email || null,
          action: 'announcement_deleted',
          targetTable: 'official_announcements',
          targetId: id,
          details: {},
        });
        res.json({ success: true });
        return;
      }

      const rpc = await runRpc('rpc_superadmin_delete_announcement', auth.bearerToken, {
        p_id: id,
      });
      if (!rpc.ok || !rpc.data) {
        res.status(rpc.status >= 400 ? rpc.status : 400).json({
          success: false,
          error: rpc.error || 'Could not delete announcement.',
        });
        return;
      }
      res.json({ success: true });
    });

    // 13. Super Admin 3-Tier RBAC Role Management (community_tester <-> player; never grants super_admin)
    app.post('/api/superadmin/users/:id/role', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const targetUserId = String(req.params.id || '').trim();
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const nextRole = String(body.role || '').trim().toLowerCase();
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : null;

      if (!targetUserId) {
        res.status(400).json({ success: false, error: 'Target user ID is required.' });
        return;
      }
      if (nextRole !== 'community_tester' && nextRole !== 'player') {
        res.status(400).json({
          success: false,
          error:
            'Role assignment is restricted strictly to "community_tester" or "player". Admin privileges cannot be modified from UI endpoints.',
        });
        return;
      }

      if (isSupabaseAuthConfigured() || deps.callSupabaseRpc) {
        if (!UUID_REGEX.test(targetUserId)) {
          res.status(400).json({ success: false, error: 'Invalid target user UUID.' });
          return;
        }
        const rpc = await runRpc('rpc_superadmin_set_user_role', auth.bearerToken, {
          p_target_user_id: targetUserId,
          p_role: nextRole,
          p_reason: reason,
        });
        if (!rpc.ok || !rpc.data || rpc.data?.success === false) {
          res.status(rpc.status >= 400 ? rpc.status : 400).json({
            success: false,
            error: rpc.data?.error || rpc.error || 'Could not update user role.',
          });
          return;
        }
        res.json({
          success: true,
          userId: rpc.data.userId || targetUserId,
          role: rpc.data.role || nextRole,
        });
        return;
      }

      if (!deps.rootDir) {
        res.status(503).json({ success: false, error: 'Storage root not configured.' });
        return;
      }

      const updated = setLocalUserRole(deps.rootDir, {
        userId: targetUserId,
        role: nextRole as 'player' | 'community_tester',
        updatedBy: auth.userId,
        reason,
      });
      appendLocalAuditLog({
        adminId: auth.userId,
        adminEmail: auth.email || null,
        action: 'user_role_updated',
        targetTable: 'profiles',
        targetId: targetUserId,
        details: { newRole: nextRole, reason },
      });
      res.json({
        success: true,
        userId: updated.userId,
        role: updated.role,
      });
    });

    // 14. Super Admin Community Testing Hub Announcements CRUD
    app.get('/api/superadmin/testing-announcements', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      if (isSupabaseAuthConfigured()) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const sbRes = await fetch(
            `${supabaseUrl}/rest/v1/community_testing_announcements?order=is_pinned.desc,created_at.desc`,
            {
              headers: {
                apikey: anonKey,
                Authorization: `Bearer ${auth.bearerToken}`,
              },
            }
          );
          const rows = await sbRes.json().catch(() => []);
          if (!sbRes.ok) {
            res.status(sbRes.status).json({
              success: false,
              error: rows?.message || 'Unable to load testing announcements.',
            });
            return;
          }
          res.json({
            success: true,
            announcements: Array.isArray(rows)
              ? rows.map((r: any) => ({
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
                }))
              : [],
          });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase fetch failed.' });
          return;
        }
      }

      const announcements = deps.rootDir ? listLocalTestingAnnouncements(deps.rootDir, true) : [];
      res.json({ success: true, announcements });
    });

    app.post('/api/superadmin/testing-announcements', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const title = String(body.title || '').trim();
      const bodyText = String(body.body || '').trim();
      const focusArea = String(body.focusArea || 'General Testing').trim().slice(0, 80);
      const versionTag = String(body.versionTag || 'v1.0').trim().slice(0, 40);
      const isPinned = Boolean(body.isPinned);
      const isActive = body.isActive !== false;
      const existingId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : undefined;

      if (title.length < 3 || title.length > 160 || bodyText.length < 5 || bodyText.length > 4000) {
        res.status(400).json({
          success: false,
          error: 'Title (3-160 chars) and testing instructions body (5-4000 chars) are required.',
        });
        return;
      }

      if (isSupabaseAuthConfigured()) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const method = existingId ? 'PATCH' : 'POST';
          const url = existingId
            ? `${supabaseUrl}/rest/v1/community_testing_announcements?id=eq.${encodeURIComponent(existingId)}`
            : `${supabaseUrl}/rest/v1/community_testing_announcements`;
          const sbRes = await fetch(url, {
            method,
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${auth.bearerToken}`,
              'Content-Type': 'application/json',
              Prefer: 'return=representation',
            },
            body: JSON.stringify({
              title,
              body: bodyText,
              focus_area: focusArea,
              version_tag: versionTag,
              is_pinned: isPinned,
              is_active: isActive,
              created_by: auth.userId,
              updated_at: new Date().toISOString(),
            }),
          });
          const rows = await sbRes.json().catch(() => []);
          if (!sbRes.ok) {
            res.status(sbRes.status).json({
              success: false,
              error: rows?.message || 'Unable to save testing announcement.',
            });
            return;
          }
          const r = Array.isArray(rows) ? rows[0] : rows;
          res.status(existingId ? 200 : 201).json({
            success: true,
            announcement: {
              id: String(r.id),
              title: String(r.title || ''),
              body: String(r.body || ''),
              focusArea: String(r.focus_area || focusArea),
              versionTag: String(r.version_tag || versionTag),
              isPinned: Boolean(r.is_pinned),
              isActive: Boolean(r.is_active),
              createdBy: r.created_by ?? auth.userId,
              createdAt: String(r.created_at),
              updatedAt: String(r.updated_at || r.created_at),
            },
          });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase save failed.' });
          return;
        }
      }

      if (!deps.rootDir) {
        res.status(503).json({ success: false, error: 'Storage root not configured.' });
        return;
      }

      const saved = upsertLocalTestingAnnouncement(deps.rootDir, {
        id: existingId,
        title,
        body: bodyText,
        focusArea,
        versionTag,
        isPinned,
        isActive,
        createdBy: auth.userId,
      });
      appendLocalAuditLog({
        adminId: auth.userId,
        adminEmail: auth.email || null,
        action: existingId ? 'testing_announcement_updated' : 'testing_announcement_created',
        targetTable: 'community_testing_announcements',
        targetId: saved.id,
        details: { title: saved.title, focusArea: saved.focusArea, versionTag: saved.versionTag },
      });
      res.status(existingId ? 200 : 201).json({ success: true, announcement: saved });
    });

    app.delete('/api/superadmin/testing-announcements/:id', async (req: Request, res: Response) => {
      const auth = await requireSuperadmin(req, res);
      if (!auth) return;

      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ success: false, error: 'Announcement ID required.' });
        return;
      }

      if (isSupabaseAuthConfigured()) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const sbRes = await fetch(
            `${supabaseUrl}/rest/v1/community_testing_announcements?id=eq.${encodeURIComponent(id)}`,
            {
              method: 'DELETE',
              headers: {
                apikey: anonKey,
                Authorization: `Bearer ${auth.bearerToken}`,
              },
            }
          );
          if (!sbRes.ok) {
            res.status(sbRes.status).json({ success: false, error: 'Could not delete testing announcement.' });
            return;
          }
          res.json({ success: true });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase delete failed.' });
          return;
        }
      }

      const deleted = deps.rootDir ? deleteLocalTestingAnnouncement(deps.rootDir, id) : false;
      if (!deleted) {
        res.status(404).json({ success: false, error: 'Testing announcement not found.' });
        return;
      }
      appendLocalAuditLog({
        adminId: auth.userId,
        adminEmail: auth.email || null,
        action: 'testing_announcement_deleted',
        targetTable: 'community_testing_announcements',
        targetId: id,
        details: {},
      });
      res.json({ success: true });
    });
  };

  return { registerRoutes };
}
