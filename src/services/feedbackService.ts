import type {
  CommunityTesterHubSummary,
  CommunityTesterProgressEntry,
  FeedbackAdminNotificationItem,
  FeedbackAdminStats,
  FeedbackCategory,
  FeedbackDeviceInfo,
  FeedbackNotificationItem,
  FeedbackPriority,
  FeedbackReplyRecord,
  FeedbackReportRecord,
  FeedbackReportStatus,
  FeedbackSubmissionType,
  PublicFeatureSuggestion,
  VerifiedUserRole,
} from '../types/game';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import {
  getLifequestAuthHeaders,
  isBackendSchemaMissingError,
} from './unifiedBackendService';

export const FEEDBACK_CATEGORY_OPTIONS: readonly FeedbackCategory[] = [
  'Bug Report',
  'Feature Request',
  'Gameplay Feedback',
  'UI/UX Feedback',
  'Performance Issue',
  'Account Problem',
  'Other',
] as const;

export const FEEDBACK_PRIORITY_OPTIONS: readonly FeedbackPriority[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
] as const;

export const FEEDBACK_STATUS_OPTIONS: readonly FeedbackReportStatus[] = [
  'Pending',
  'Reviewing',
  'Resolved',
  'Submitted',
  'Under Review',
  'In Progress',
  'Closed',
  'Rejected',
] as const;

const BUG_TYPE_CATEGORIES = new Set<string>([
  'Bug Report',
  'Performance Issue',
  'Account Problem',
]);

const ADMIN_DB_ROLES = new Set(['super_admin', 'admin']);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function captureDeviceInfoSnapshot(): FeedbackDeviceInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {};
  }
  const ua = navigator.userAgent || '';
  let browser = 'Unknown Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return {
    browser,
    platform: navigator.platform || 'Unknown Platform',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    language: navigator.language || 'en',
    userAgent: ua.slice(0, 240),
  };
}

export interface SubmitFeedbackParams {
  userId?: string;
  username?: string;
  submissionType?: FeedbackSubmissionType;
  category: FeedbackCategory;
  priority?: FeedbackPriority;
  status?: 'Pending' | 'Submitted';
  title: string;
  description: string;
  reproductionSteps?: string | null;
  expectedBehavior?: string | null;
  actualBehavior?: string | null;
  deviceInfo?: FeedbackDeviceInfo | null;
  attachmentDataUrl?: string | null;
  attachmentFilename?: string | null;
}

export interface SubmitFeedbackResult {
  success: boolean;
  report?: FeedbackReportRecord;
  ticketNumber?: string;
  emailDelivered?: boolean;
  emailStatus?: 'disabled' | 'sent' | 'failed' | 'not_configured' | 'pending';
  emailNotice?: string;
  error?: string;
}

interface SupabaseAuthContext {
  supabase: NonNullable<ReturnType<typeof getSupabase>>;
  sb: any;
  userId: string;
  appRole?: string;
}

async function getSupabaseAuthContext(): Promise<SupabaseAuthContext | null> {
  try {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    const session = data?.session;
    if (!session?.access_token || !session?.user?.id) return null;
    const rawAppRole = (session.user.app_metadata as Record<string, unknown> | undefined)?.role;
    return {
      supabase,
      sb: supabase as any,
      userId: session.user.id,
      appRole: typeof rawAppRole === 'string' ? rawAppRole.trim().toLowerCase() : undefined,
    };
  } catch {
    return null;
  }
}

function deriveSubmissionType(
  category: string,
  rawType?: FeedbackSubmissionType
): FeedbackSubmissionType {
  if (rawType === 'bug_report' || rawType === 'general_feedback') {
    if (category === 'Feature Request') return 'general_feedback';
    if (BUG_TYPE_CATEGORIES.has(category)) return 'bug_report';
    return rawType;
  }
  return BUG_TYPE_CATEGORIES.has(category) ? 'bug_report' : 'general_feedback';
}

function computeResolutionMinutes(createdAt: string, resolvedAt?: string | null): number | null {
  if (!resolvedAt) return null;
  const c = Date.parse(createdAt);
  const r = Date.parse(resolvedAt);
  if (!Number.isFinite(c) || !Number.isFinite(r)) return null;
  return Math.max(0, Math.round((r - c) / 60000));
}

function computeStatsFromReports(reports: FeedbackReportRecord[]): FeedbackAdminStats {
  const openStatuses = new Set<FeedbackReportStatus>([
    'Pending',
    'Reviewing',
    'Submitted',
    'Under Review',
    'In Progress',
  ]);
  const isBugLike = (r: FeedbackReportRecord) =>
    r.submissionType === 'bug_report' || BUG_TYPE_CATEGORIES.has(r.category);
  const openBugs = reports.filter(r => isBugLike(r) && openStatuses.has(r.status)).length;
  const criticalBugs = reports.filter(
    r => r.priority === 'Critical' && openStatuses.has(r.status)
  ).length;
  const pendingFeatureRequests = reports.filter(
    r => r.category === 'Feature Request' && !r.isPublicApproved && openStatuses.has(r.status)
  ).length;
  const resolvedReports = reports.filter(
    r => r.status === 'Resolved' || r.status === 'Closed'
  ).length;
  const mins = reports
    .map(r => r.resolutionMinutes)
    .filter((m): m is number => typeof m === 'number' && Number.isFinite(m) && m >= 0);
  const avgResolutionHours =
    mins.length > 0
      ? Math.round((mins.reduce((a, b) => a + b, 0) / mins.length / 60) * 10) / 10
      : null;

  return {
    totalSubmissions: reports.length,
    openBugs,
    criticalBugs,
    pendingFeatureRequests,
    resolvedReports,
    avgResolutionHours,
  };
}

function decodeBase64ImageDataUrl(dataUrl: string): {
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'png' | 'jpg' | 'webp';
} | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const mimeRaw = match[1].toLowerCase();
  const mimeType = mimeRaw === 'image/jpg' ? 'image/jpeg' : (mimeRaw as 'image/png' | 'image/jpeg' | 'image/webp');
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) {
    return null;
  }
  return { bytes, mimeType, ext };
}

async function resolveSignedStorageUrl(
  ctx: SupabaseAuthContext,
  attachmentPath?: string | null
): Promise<string | null> {
  if (!attachmentPath) return null;
  try {
    const { data, error } = await ctx.supabase.storage
      .from('feedback-attachments')
      .createSignedUrl(attachmentPath, 900);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

function mapReplyRow(row: any): FeedbackReplyRecord {
  return {
    id: String(row.id),
    submissionId: String(row.submission_id),
    senderId: String(row.sender_id),
    senderName: row.sender_role === 'admin' ? 'LIFEQUEST Moderator' : 'Champion',
    senderRole: row.sender_role === 'admin' ? 'admin' : 'player',
    message: String(row.message || ''),
    isInternal: Boolean(row.is_internal),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapSubmissionRow(
  row: any,
  extras?: {
    signedUrl?: string | null;
    replies?: FeedbackReplyRecord[];
    voteCount?: number;
    includeAttachmentPath?: boolean;
    includeAdminNotes?: boolean;
  }
): FeedbackReportRecord {
  const category = String(row.category || 'Other');
  const createdAt = String(row.created_at || new Date().toISOString());
  const resolvedAt = row.resolved_at ?? null;
  return {
    id: String(row.id),
    ticketNumber: String(row.ticket_number || ''),
    userId: row.user_id ? String(row.user_id) : null,
    username: row.username ?? null,
    userEmail: null,
    submissionType: deriveSubmissionType(category, row.submission_type),
    category,
    priority: (row.priority || 'Medium') as FeedbackPriority,
    title: String(row.title || ''),
    description: String(row.description || ''),
    reproductionSteps: row.reproduction_steps ?? null,
    expectedBehavior: row.expected_behavior ?? null,
    actualBehavior: row.actual_behavior ?? null,
    deviceInfo: row.device_info && Object.keys(row.device_info).length > 0 ? row.device_info : null,
    attachmentPath: extras?.includeAttachmentPath ? row.attachment_path ?? null : null,
    attachmentUrl: extras?.signedUrl ?? null,
    attachmentName: row.attachment_name ?? null,
    attachmentMime: row.attachment_mime ?? null,
    attachmentSizeBytes:
      typeof row.attachment_size_bytes === 'number' ? row.attachment_size_bytes : null,
    status: (row.status || 'Pending') as FeedbackReportStatus,
    adminNotes: extras?.includeAdminNotes ? (row.admin_notes ?? null) : null,
    isPublicApproved: Boolean(row.is_public_approved),
    publicApprovedAt: row.public_approved_at ?? null,
    duplicateOfId: row.duplicate_of_id ?? null,
    duplicateOfTicketNumber: row.duplicate_of_ticket_number ?? null,
    resolvedAt,
    resolutionMinutes: computeResolutionMinutes(createdAt, resolvedAt),
    replies: extras?.replies,
    voteCount: extras?.voteCount ?? (typeof row.vote_count === 'number' ? Number(row.vote_count) : undefined),
    emailStatus: (row.email_status || 'disabled') as FeedbackReportRecord['emailStatus'],
    emailError: row.email_error ?? null,
    createdAt,
    updatedAt: String(row.updated_at || createdAt),
  };
}

async function checkSupabaseAdminRole(ctx: SupabaseAuthContext): Promise<boolean> {
  if (ctx.appRole && ADMIN_DB_ROLES.has(ctx.appRole)) {
    return true;
  }

  const rpcRes = await ctx.sb.rpc('rpc_check_is_feedback_admin');
  if (!rpcRes.error && rpcRes.data === true) {
    return true;
  }

  // Fallback to reading caller's own profile under RLS (supports profiles.role = 'super_admin' or is_admin = true)
  const { data: prof } = await ctx.sb
    .from('profiles')
    .select('is_admin, role')
    .eq('id', ctx.userId)
    .maybeSingle();

  if (prof?.is_admin === true) return true;
  const dbRole = typeof prof?.role === 'string' ? prof.role.trim().toLowerCase() : '';
  return ADMIN_DB_ROLES.has(dbRole);
}

async function checkSupabaseCommunityTesterRole(ctx: SupabaseAuthContext): Promise<boolean> {
  if (ctx.appRole === 'community_tester' || (ctx.appRole && ADMIN_DB_ROLES.has(ctx.appRole))) {
    return true;
  }

  const rpcRes = await ctx.sb.rpc('rpc_check_is_community_tester');
  if (!rpcRes.error && rpcRes.data === true) {
    return true;
  }

  const { data: prof } = await ctx.sb
    .from('profiles')
    .select('role')
    .eq('id', ctx.userId)
    .maybeSingle();

  const dbRole = typeof prof?.role === 'string' ? prof.role.trim().toLowerCase() : '';
  return dbRole === 'community_tester' || ADMIN_DB_ROLES.has(dbRole);
}

export async function fetchFeedbackSession(userId?: string): Promise<{
  authenticated: boolean;
  userId: string | null;
  role: VerifiedUserRole;
  isAdmin: boolean;
  isCommunityTester: boolean;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    const isAdmin = await checkSupabaseAdminRole(ctx).catch(() => false);
    const isCommunityTester = isAdmin
      ? true
      : await checkSupabaseCommunityTesterRole(ctx).catch(() => false);
    const role: VerifiedUserRole =
      ctx.appRole === 'super_admin'
        ? 'super_admin'
        : isAdmin
        ? 'admin'
        : isCommunityTester
        ? 'community_tester'
        : 'player';
    return {
      authenticated: true,
      userId: ctx.userId,
      role,
      isAdmin,
      isCommunityTester,
    };
  }

  if (isSupabaseConfigured()) {
    return {
      authenticated: false,
      userId: null,
      role: 'player',
      isAdmin: false,
      isCommunityTester: false,
    };
  }

  try {
    const headers = await getLifequestAuthHeaders(userId, false);
    const res = await fetch('/api/feedback/session', { headers });
    const data = await res.json().catch(() => ({}));
    const isAdmin = Boolean(data?.isAdmin);
    const isCommunityTester = Boolean(data?.isCommunityTester || isAdmin);
    const rawRole = typeof data?.role === 'string' ? data.role.trim().toLowerCase() : 'player';
    const role: VerifiedUserRole =
      rawRole === 'super_admin' || rawRole === 'admin' || rawRole === 'community_tester'
        ? (rawRole as VerifiedUserRole)
        : isAdmin
        ? 'admin'
        : isCommunityTester
        ? 'community_tester'
        : 'player';
    return {
      authenticated: Boolean(data?.authenticated),
      userId: data?.userId || null,
      role,
      isAdmin,
      isCommunityTester,
    };
  } catch {
    return {
      authenticated: false,
      userId: null,
      role: 'player',
      isAdmin: false,
      isCommunityTester: false,
    };
  }
}

export async function submitFeedbackReport(
  params: SubmitFeedbackParams
): Promise<SubmitFeedbackResult> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const cleanTitle = params.title.trim();
      const cleanDesc = params.description.trim();
      const compactTitle = cleanTitle.replace(/\s+/g, '');
      const compactDesc = cleanDesc.replace(/\s+/g, '');

      if (cleanTitle.length < 3 || /^(.)\1+$/u.test(compactTitle)) {
        return {
          success: false,
          error: 'Please enter a meaningful title between 3 and 140 characters.',
        };
      }
      if (cleanDesc.length < 10 || compactDesc.length < 8 || /^(.)\1+$/u.test(compactDesc)) {
        return {
          success: false,
          error: 'Detailed description must contain meaningful details (10 to 4000 characters).',
        };
      }

      let attachmentPath: string | null = null;
      let attachmentMime: string | null = null;
      let attachmentSizeBytes: number | null = null;
      const attachmentName = params.attachmentFilename
        ? params.attachmentFilename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64)
        : null;

      if (params.attachmentDataUrl) {
        const decoded = decodeBase64ImageDataUrl(params.attachmentDataUrl);
        if (!decoded) {
          return {
            success: false,
            error: 'Invalid screenshot format. Only PNG, JPEG, or WebP images up to 2 MB are supported.',
          };
        }
        const fileKey =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const objectPath = `${ctx.userId}/${fileKey}.${decoded.ext}`;
        const uploadRes = await ctx.supabase.storage
          .from('feedback-attachments')
          .upload(objectPath, decoded.bytes, {
            contentType: decoded.mimeType,
            upsert: false,
          });
        if (uploadRes.error) {
          return {
            success: false,
            error: uploadRes.error.message || 'Could not upload screenshot attachment.',
          };
        }
        attachmentPath = objectPath;
        attachmentMime = decoded.mimeType;
        attachmentSizeBytes = decoded.bytes.length;
      }

      const submissionType = deriveSubmissionType(params.category, params.submissionType);
      const initialStatus: FeedbackReportStatus = params.status || 'Pending';
      const baseInsertPayload = {
        user_id: ctx.userId,
        category: params.category,
        priority: params.priority || 'Medium',
        title: cleanTitle,
        description: cleanDesc,
        reproduction_steps: params.reproductionSteps?.trim() || null,
        expected_behavior: params.expectedBehavior?.trim() || null,
        actual_behavior: params.actualBehavior?.trim() || null,
        device_info: params.deviceInfo || {},
        attachment_path: attachmentPath,
        attachment_mime: attachmentMime,
        attachment_size_bytes: attachmentSizeBytes,
        status: initialStatus,
        is_public_approved: false,
        duplicate_of_id: null,
      };

      const extendedPayload = {
        ...baseInsertPayload,
        username: params.username?.trim() || null,
        submission_type: submissionType,
        attachment_name: attachmentName,
        email_status: 'disabled',
      };

      let insertRes = await ctx.sb
        .from('feedback_submissions')
        .insert(extendedPayload)
        .select('*')
        .single();

      // Compatibility fallback if newer columns haven't been added yet on an older schema
      if (insertRes.error && String(insertRes.error.code || '') === '42703') {
        insertRes = await ctx.sb
          .from('feedback_submissions')
          .insert(baseInsertPayload)
          .select('*')
          .single();
      }

      // Compatibility fallback if older DB check constraint only allows 'Submitted'
      if (
        insertRes.error &&
        String(insertRes.error.code || '') === '23514' &&
        initialStatus === 'Pending'
      ) {
        insertRes = await ctx.sb
          .from('feedback_submissions')
          .insert({ ...extendedPayload, status: 'Submitted' })
          .select('*')
          .single();
        if (insertRes.error && String(insertRes.error.code || '') === '42703') {
          insertRes = await ctx.sb
            .from('feedback_submissions')
            .insert({ ...baseInsertPayload, status: 'Submitted' })
            .select('*')
            .single();
        }
      }

      if (insertRes.error || !insertRes.data) {
        if (isBackendSchemaMissingError(insertRes.error)) {
          return {
            success: false,
            error:
              'Feedback Centre database tables are not applied in Supabase yet. Apply the Feedback Centre SQL migrations first.',
          };
        }
        return {
          success: false,
          error: insertRes.error?.message || 'Failed to save feedback submission.',
        };
      }

      const signedUrl = await resolveSignedStorageUrl(ctx, insertRes.data.attachment_path);
      const report = mapSubmissionRow(
        {
          ...insertRes.data,
          username: insertRes.data.username || params.username || null,
        },
        { signedUrl, replies: [], voteCount: 0 }
      );

      return {
        success: true,
        report,
        ticketNumber: report.ticketNumber,
        emailDelivered: false,
        emailStatus: 'disabled',
        emailNotice: `Ticket ${report.ticketNumber} saved safely in Supabase with in-app notifications.`,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Unable to submit feedback to Supabase.',
      };
    }
  }

  // If Supabase is configured in this build, NEVER fall back to Express local JSON ledger.
  // Route unauthenticated/guest submissions through the SECURITY DEFINER RPC into feedback_submissions.
  if (isSupabaseConfigured()) {
    const supabase = getSupabase();
    if (!supabase) {
      return {
        success: false,
        error: 'Supabase client is unavailable. Please verify your connection settings.',
      };
    }

    const cleanTitle = params.title.trim();
    const cleanDesc = params.description.trim();
    const compactTitle = cleanTitle.replace(/\s+/g, '');
    const compactDesc = cleanDesc.replace(/\s+/g, '');

    if (cleanTitle.length < 3 || /^(.)\1+$/u.test(compactTitle)) {
      return {
        success: false,
        error: 'Please enter a meaningful title between 3 and 140 characters.',
      };
    }
    if (cleanDesc.length < 10 || compactDesc.length < 8 || /^(.)\1+$/u.test(compactDesc)) {
      return {
        success: false,
        error: 'Detailed description must contain meaningful details (10 to 4000 characters).',
      };
    }
    if (params.attachmentDataUrl) {
      return {
        success: false,
        error: 'Please sign in to attach screenshots, or submit your feedback without a file.',
      };
    }

    try {
      const sb = supabase as any;
      const rpcRes = await sb.rpc('rpc_submit_feedback_submission', {
        p_category: params.category,
        p_title: cleanTitle,
        p_description: cleanDesc,
        p_priority: params.priority || 'Medium',
        p_submission_type: deriveSubmissionType(params.category, params.submissionType),
        p_reproduction_steps: params.reproductionSteps?.trim() || null,
        p_expected_behavior: params.expectedBehavior?.trim() || null,
        p_actual_behavior: params.actualBehavior?.trim() || null,
        p_device_info: params.deviceInfo || {},
        p_username: params.username?.trim() || null,
      });

      if (rpcRes.error || !rpcRes.data || rpcRes.data?.success === false) {
        if (isBackendSchemaMissingError(rpcRes.error)) {
          return {
            success: false,
            error:
              'Unauthenticated feedback submission requires the latest Feedback Centre SQL migration (20261209) in Supabase, or signing in first.',
          };
        }
        return {
          success: false,
          error:
            rpcRes.data?.error ||
            rpcRes.error?.message ||
            'Failed to save feedback submission to Supabase.',
        };
      }

      const rawSubmitted = rpcRes.data?.report || rpcRes.data;
      const report = mapSubmissionRow(rawSubmitted, { replies: [], voteCount: 0 });
      return {
        success: true,
        report,
        ticketNumber: report.ticketNumber,
        emailDelivered: false,
        emailStatus: 'disabled',
        emailNotice: `Ticket ${report.ticketNumber} saved safely in Supabase.`,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Unable to save feedback submission to Supabase.',
      };
    }
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/feedback/submit', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        submissionType: params.submissionType,
        category: params.category,
        priority: params.priority || 'Medium',
        status: params.status || 'Pending',
        title: params.title,
        description: params.description,
        reproductionSteps: params.reproductionSteps ?? undefined,
        expectedBehavior: params.expectedBehavior ?? undefined,
        actualBehavior: params.actualBehavior ?? undefined,
        deviceInfo: params.deviceInfo ?? undefined,
        username: params.username,
        attachmentDataUrl: params.attachmentDataUrl ?? undefined,
        attachmentFilename: params.attachmentFilename ?? undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        error: data?.error || `Failed to submit feedback (HTTP ${res.status}).`,
      };
    }
    return {
      success: true,
      report: data.report,
      ticketNumber: data.ticketNumber || data.report?.ticketNumber,
      emailDelivered: Boolean(data.emailDelivered),
      emailStatus: data.emailStatus,
      emailNotice: data.emailNotice,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while submitting feedback.',
    };
  }
}

const PLAYER_SUBMISSION_COLUMNS_EXTENDED =
  'id, ticket_number, user_id, username, submission_type, category, priority, title, description, reproduction_steps, expected_behavior, actual_behavior, device_info, attachment_path, attachment_name, attachment_mime, attachment_size_bytes, status, is_public_approved, public_approved_at, duplicate_of_id, resolved_at, email_status, created_at, updated_at';

const PLAYER_SUBMISSION_COLUMNS_LEGACY =
  'id, ticket_number, user_id, category, priority, title, description, reproduction_steps, expected_behavior, actual_behavior, device_info, attachment_path, attachment_mime, attachment_size_bytes, status, is_public_approved, public_approved_at, duplicate_of_id, resolved_at, created_at, updated_at';

export async function fetchMyFeedbackReports(
  userId?: string,
  filters?: { q?: string; status?: string; category?: string; priority?: string }
): Promise<{
  success: boolean;
  reports: FeedbackReportRecord[];
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const runPlayerQuery = async (cols: string) => {
        let query = ctx.sb
          .from('feedback_submissions')
          .select(cols)
          .eq('user_id', ctx.userId)
          .order('created_at', { ascending: false });

        if (filters?.status) query = query.eq('status', filters.status);
        if (filters?.category) query = query.eq('category', filters.category);
        if (filters?.priority) query = query.eq('priority', filters.priority);
        return query;
      };

      let { data: rows, error } = await runPlayerQuery(PLAYER_SUBMISSION_COLUMNS_EXTENDED);
      if (error && String(error.code || '') === '42703') {
        const legacyRes = await runPlayerQuery(PLAYER_SUBMISSION_COLUMNS_LEGACY);
        rows = legacyRes.data;
        error = legacyRes.error;
      }

      if (error) {
        return {
          success: false,
          reports: [],
          error: isBackendSchemaMissingError(error)
            ? 'Feedback Centre Supabase schema is not yet applied.'
            : error.message,
        };
      }

      const rawRows: any[] = Array.isArray(rows) ? rows : [];
      const q = filters?.q?.trim().toLowerCase() || '';
      const filteredRows = q
        ? rawRows.filter(r =>
            `${r.ticket_number} ${r.title} ${r.category} ${r.description}`
              .toLowerCase()
              .includes(q)
          )
        : rawRows;

      const ids = filteredRows.map(r => r.id);
      const repliesBySub = new Map<string, FeedbackReplyRecord[]>();
      if (ids.length > 0) {
        const { data: repRows } = await ctx.sb
          .from('feedback_replies')
          .select('*')
          .in('submission_id', ids)
          .eq('is_internal', false)
          .order('created_at', { ascending: true });
        for (const r of repRows || []) {
          const mapped = mapReplyRow(r);
          const list = repliesBySub.get(mapped.submissionId) || [];
          list.push(mapped);
          repliesBySub.set(mapped.submissionId, list);
        }
      }

      const reports = await Promise.all(
        filteredRows.map(async row => {
          const signedUrl = await resolveSignedStorageUrl(ctx, row.attachment_path);
          return mapSubmissionRow(row, {
            signedUrl,
            replies: repliesBySub.get(String(row.id)) || [],
            includeAdminNotes: false,
          });
        })
      );

      return { success: true, reports };
    } catch (err: any) {
      return {
        success: false,
        reports: [],
        error: err?.message || 'Unable to load submission history.',
      };
    }
  }

  if (isSupabaseConfigured()) {
    return { success: true, reports: [] };
  }

  try {
    const headers = await getLifequestAuthHeaders(userId, false);
    const qs = new URLSearchParams();
    if (filters?.q) qs.set('q', filters.q);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.category) qs.set('category', filters.category);
    if (filters?.priority) qs.set('priority', filters.priority);
    const url = `/api/feedback/my${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        reports: [],
        error: data?.error || 'Could not load your submission history.',
      };
    }
    return {
      success: true,
      reports: Array.isArray(data.reports) ? data.reports : [],
    };
  } catch (err: any) {
    return {
      success: false,
      reports: [],
      error: err?.message || 'Unable to load submission history.',
    };
  }
}

export async function fetchFeedbackNotifications(userId?: string): Promise<{
  success: boolean;
  notifications: FeedbackNotificationItem[];
  unreadCount: number;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const { data, error } = await ctx.sb
        .from('feedback_notifications')
        .select('*')
        .eq('user_id', ctx.userId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) {
        return { success: false, notifications: [], unreadCount: 0 };
      }
      const items: FeedbackNotificationItem[] = (data || []).map((n: any) => ({
        id: String(n.id),
        userId: String(n.user_id),
        submissionId: String(n.submission_id),
        eventKey: String(n.event_key),
        message: String(n.message || ''),
        isRead: Boolean(n.is_read),
        createdAt: String(n.created_at),
      }));
      return {
        success: true,
        notifications: items,
        unreadCount: items.filter(n => !n.isRead).length,
      };
    } catch {
      return { success: false, notifications: [], unreadCount: 0 };
    }
  }

  if (isSupabaseConfigured()) {
    return { success: true, notifications: [], unreadCount: 0 };
  }

  try {
    const headers = await getLifequestAuthHeaders(userId, false);
    const res = await fetch('/api/feedback/notifications', { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return { success: false, notifications: [], unreadCount: 0 };
    }
    return {
      success: true,
      notifications: Array.isArray(data.notifications) ? data.notifications : [],
      unreadCount: Number(data.unreadCount || 0),
    };
  } catch {
    return { success: false, notifications: [], unreadCount: 0 };
  }
}

export async function markFeedbackNotificationsRead(params: {
  userId?: string;
  notificationId?: string;
  markAll?: boolean;
}): Promise<{ success: boolean; unreadCount: number }> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      let updateQuery = ctx.sb
        .from('feedback_notifications')
        .update({ is_read: true })
        .eq('user_id', ctx.userId)
        .eq('is_read', false);

      if (!params.markAll && params.notificationId) {
        updateQuery = updateQuery.eq('id', params.notificationId);
      }
      const { error } = await updateQuery;
      if (error) return { success: false, unreadCount: 0 };

      const { count } = await ctx.sb
        .from('feedback_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', ctx.userId)
        .eq('is_read', false);

      return { success: true, unreadCount: Number(count || 0) };
    } catch {
      return { success: false, unreadCount: 0 };
    }
  }

  if (isSupabaseConfigured()) {
    return { success: false, unreadCount: 0 };
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/feedback/notifications/read', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        notificationId: params.notificationId,
        markAll: params.markAll,
      }),
    });
    const data = await res.json().catch(() => ({}));
    return {
      success: Boolean(res.ok && data?.success),
      unreadCount: Number(data?.unreadCount || 0),
    };
  } catch {
    return { success: false, unreadCount: 0 };
  }
}

export async function fetchPublicSuggestions(
  userId?: string,
  filters?: { q?: string; status?: string }
): Promise<{
  success: boolean;
  suggestions: PublicFeatureSuggestion[];
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const { data, error } = await ctx.sb.rpc('rpc_list_public_feature_suggestions');
      if (error) {
        return {
          success: false,
          suggestions: [],
          error: isBackendSchemaMissingError(error)
            ? 'Feedback Centre Supabase schema is not yet applied.'
            : error.message,
        };
      }
      const q = filters?.q?.trim().toLowerCase() || '';
      const statusFilter = filters?.status?.trim() || '';
      const suggestions: PublicFeatureSuggestion[] = (data || [])
        .map((row: any) => ({
          id: String(row.id),
          ticketNumber: String(row.ticket_number || ''),
          title: String(row.title || ''),
          description: String(row.description || ''),
          priority: (row.priority || 'Medium') as FeedbackPriority,
          status: (row.status || 'Submitted') as FeedbackReportStatus,
          authorName: String(row.author_name || 'Champion'),
          voteCount: Number(row.vote_count || 0),
          viewerHasVoted: Boolean(row.viewer_has_voted),
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at || row.created_at),
        }))
        .filter((s: PublicFeatureSuggestion) => {
          if (statusFilter && s.status !== statusFilter) return false;
          if (q) {
            const hay = `${s.ticketNumber} ${s.title} ${s.description}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

      return { success: true, suggestions };
    } catch (err: any) {
      return {
        success: false,
        suggestions: [],
        error: err?.message || 'Unable to load community suggestions.',
      };
    }
  }

  if (isSupabaseConfigured()) {
    return { success: true, suggestions: [] };
  }

  try {
    const headers = await getLifequestAuthHeaders(userId, false);
    const qs = new URLSearchParams();
    if (filters?.q) qs.set('q', filters.q);
    if (filters?.status) qs.set('status', filters.status);
    const url = `/api/feedback/suggestions${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        suggestions: [],
        error: data?.error || 'Could not load community feature suggestions.',
      };
    }
    return {
      success: true,
      suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
    };
  } catch (err: any) {
    return {
      success: false,
      suggestions: [],
      error: err?.message || 'Unable to load community suggestions.',
    };
  }
}

export async function toggleSuggestionVote(params: {
  userId?: string;
  suggestionId: string;
}): Promise<{
  success: boolean;
  voteCount?: number;
  viewerHasVoted?: boolean;
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const { data: existing, error: selErr } = await ctx.sb
        .from('feedback_votes')
        .select('id')
        .eq('suggestion_id', params.suggestionId)
        .eq('user_id', ctx.userId)
        .maybeSingle();

      if (selErr) {
        return { success: false, error: selErr.message };
      }

      let viewerHasVoted: boolean;
      if (existing?.id) {
        const { error: delErr } = await ctx.sb
          .from('feedback_votes')
          .delete()
          .eq('id', existing.id)
          .eq('user_id', ctx.userId);
        if (delErr) return { success: false, error: delErr.message };
        viewerHasVoted = false;
      } else {
        const { error: insErr } = await ctx.sb.from('feedback_votes').insert({
          suggestion_id: params.suggestionId,
          user_id: ctx.userId,
        });
        if (insErr) return { success: false, error: insErr.message };
        viewerHasVoted = true;
      }

      const { count } = await ctx.sb
        .from('feedback_votes')
        .select('id', { count: 'exact', head: true })
        .eq('suggestion_id', params.suggestionId);

      return {
        success: true,
        voteCount: Number(count || 0),
        viewerHasVoted,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unable to toggle vote.' };
    }
  }

  if (isSupabaseConfigured()) {
    return { success: false, error: 'Please sign in to vote on feature suggestions.' };
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch(
      `/api/feedback/suggestions/${encodeURIComponent(params.suggestionId)}/vote`,
      {
        method: 'POST',
        headers,
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        error: data?.error || 'Could not update vote.',
      };
    }
    return {
      success: true,
      voteCount: Number(data.voteCount || 0),
      viewerHasVoted: Boolean(data.viewerHasVoted),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unable to toggle vote.' };
  }
}

async function hydrateAdminReportsSupabase(
  ctx: SupabaseAuthContext,
  rawRows: any[]
): Promise<FeedbackReportRecord[]> {
  const ids = rawRows.map(r => r.id);
  const repliesBySub = new Map<string, FeedbackReplyRecord[]>();
  const votesBySub = new Map<string, number>();

  if (ids.length > 0) {
    const [repRes, voteRes] = await Promise.all([
      ctx.sb
        .from('feedback_replies')
        .select('*')
        .in('submission_id', ids)
        .order('created_at', { ascending: true }),
      ctx.sb
        .from('feedback_votes')
        .select('suggestion_id')
        .in('suggestion_id', ids),
    ]);

    for (const r of repRes.data || []) {
      const mapped = mapReplyRow(r);
      const list = repliesBySub.get(mapped.submissionId) || [];
      list.push(mapped);
      repliesBySub.set(mapped.submissionId, list);
    }

    for (const v of voteRes.data || []) {
      const sid = String(v.suggestion_id);
      votesBySub.set(sid, (votesBySub.get(sid) || 0) + 1);
    }
  }

  return Promise.all(
    rawRows.map(async row => {
      const signedUrl = await resolveSignedStorageUrl(ctx, row.attachment_path);
      return mapSubmissionRow(row, {
        signedUrl,
        includeAttachmentPath: true,
        includeAdminNotes: true,
        replies: repliesBySub.get(String(row.id)) || [],
        voteCount:
          typeof row.vote_count === 'number' || typeof row.vote_count === 'string'
            ? Number(row.vote_count)
            : votesBySub.get(String(row.id)) || 0,
      });
    })
  );
}

export async function fetchAdminFeedbackList(params: {
  userId?: string;
  q?: string;
  category?: string;
  priority?: string;
  status?: string;
}): Promise<{
  success: boolean;
  reports: FeedbackReportRecord[];
  stats: FeedbackAdminStats | null;
  unreadNotificationsCount: number;
  emailConfigured: boolean;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const isAdmin = await checkSupabaseAdminRole(ctx);
      if (!isAdmin) {
        return {
          success: false,
          reports: [],
          stats: null,
          unreadNotificationsCount: 0,
          emailConfigured: false,
          statusCode: 403,
          error: 'Forbidden: verified super_admin or admin role in database required.',
        };
      }

      let rawRows: any[] = [];
      const rpcList = await ctx.sb.rpc('rpc_list_admin_feedback_submissions');
      if (!rpcList.error && Array.isArray(rpcList.data)) {
        rawRows = rpcList.data;
      } else if (isBackendSchemaMissingError(rpcList.error)) {
        const directRes = await ctx.sb
          .from('feedback_submissions')
          .select('*')
          .order('created_at', { ascending: false });
        if (directRes.error) {
          return {
            success: false,
            reports: [],
            stats: null,
            unreadNotificationsCount: 0,
            emailConfigured: false,
            error: directRes.error.message,
          };
        }
        rawRows = directRes.data || [];
      } else if (rpcList.error) {
        return {
          success: false,
          reports: [],
          stats: null,
          unreadNotificationsCount: 0,
          emailConfigured: false,
          statusCode: 403,
          error: rpcList.error.message,
        };
      }

      const allHydrated = await hydrateAdminReportsSupabase(ctx, rawRows);
      const statsRes = await ctx.sb.rpc('rpc_get_feedback_admin_stats');
      const stats: FeedbackAdminStats =
        !statsRes.error && statsRes.data
          ? (statsRes.data as FeedbackAdminStats)
          : computeStatsFromReports(allHydrated);

      const q = params.q?.trim().toLowerCase() || '';
      const filtered = allHydrated.filter(r => {
        if (params.category && r.category !== params.category) return false;
        if (params.priority && r.priority !== params.priority) return false;
        if (params.status && r.status !== params.status) return false;
        if (q) {
          const hay = `${r.ticketNumber} ${r.id} ${r.title} ${r.category} ${r.username || ''} ${r.userId || ''} ${r.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const { count: unreadCount } = await ctx.sb
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', ctx.userId)
        .eq('type', 'feedback_admin_alert')
        .is('read_at', null);

      return {
        success: true,
        reports: filtered,
        stats,
        unreadNotificationsCount: Number(unreadCount || 0),
        emailConfigured: false,
      };
    } catch (err: any) {
      return {
        success: false,
        reports: [],
        stats: null,
        unreadNotificationsCount: 0,
        emailConfigured: false,
        error: err?.message || 'Unable to load admin reports.',
      };
    }
  }

  if (isSupabaseConfigured()) {
    return {
      success: false,
      reports: [],
      stats: null,
      unreadNotificationsCount: 0,
      emailConfigured: false,
      statusCode: 401,
      error: 'Authenticated administrator session required.',
    };
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, false);
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.priority) qs.set('priority', params.priority);
    if (params.status) qs.set('status', params.status);
    const url = `/api/feedback/admin/list${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        reports: [],
        stats: null,
        unreadNotificationsCount: 0,
        emailConfigured: false,
        statusCode: res.status,
        error: data?.error || 'Admin access required.',
      };
    }
    return {
      success: true,
      reports: Array.isArray(data.reports) ? data.reports : [],
      stats: data.stats || null,
      unreadNotificationsCount: Number(data.unreadNotificationsCount || 0),
      emailConfigured: Boolean(data.emailConfigured),
    };
  } catch (err: any) {
    return {
      success: false,
      reports: [],
      stats: null,
      unreadNotificationsCount: 0,
      emailConfigured: false,
      error: err?.message || 'Unable to load admin reports.',
    };
  }
}

export async function updateAdminFeedbackSubmission(params: {
  userId?: string;
  reportId: string;
  status?: FeedbackReportStatus;
  priority?: FeedbackPriority;
  isPublicApproved?: boolean;
  duplicateOfId?: string | null;
  adminNotes?: string | null;
}): Promise<{
  success: boolean;
  report?: FeedbackReportRecord;
  stats?: FeedbackAdminStats;
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const patch: Record<string, any> = {};
      if (params.status !== undefined) patch.status = params.status;
      if (params.priority !== undefined) patch.priority = params.priority;
      if (params.isPublicApproved !== undefined) {
        if (params.isPublicApproved) {
          const { data: currentRow } = await ctx.sb
            .from('feedback_submissions')
            .select('category')
            .eq('id', params.reportId)
            .maybeSingle();
          if (currentRow && currentRow.category !== 'Feature Request') {
            return {
              success: false,
              error: 'Only Feature Request submissions can be approved for Community Suggestions.',
            };
          }
        }
        patch.is_public_approved = Boolean(params.isPublicApproved);
      }

      let resolvedDuplicateId: string | null = null;
      let clearDuplicate = false;

      if (params.duplicateOfId !== undefined) {
        if (params.duplicateOfId === null || params.duplicateOfId.trim() === '') {
          patch.duplicate_of_id = null;
          clearDuplicate = true;
        } else {
          const rawDup = params.duplicateOfId.trim();
          if (rawDup === params.reportId) {
            return { success: false, error: 'A report cannot be marked duplicate of itself.' };
          }
          if (UUID_REGEX.test(rawDup)) {
            patch.duplicate_of_id = rawDup;
            resolvedDuplicateId = rawDup;
          } else {
            const { data: targetRow } = await ctx.sb
              .from('feedback_submissions')
              .select('id')
              .ilike('ticket_number', rawDup)
              .maybeSingle();
            if (!targetRow?.id) {
              return { success: false, error: 'Target duplicate ticket not found.' };
            }
            if (targetRow.id === params.reportId) {
              return { success: false, error: 'A report cannot be marked duplicate of itself.' };
            }
            patch.duplicate_of_id = targetRow.id;
            resolvedDuplicateId = targetRow.id;
          }
        }
      }

      if (params.adminNotes !== undefined) {
        patch.admin_notes =
          params.adminNotes === null ? null : String(params.adminNotes).trim().slice(0, 4000) || null;
      }

      let updatedRow: any = null;
      let updateErr: any = null;

      const rpcRes = await ctx.sb.rpc('rpc_admin_update_feedback_submission', {
        p_report_id: params.reportId,
        p_status: params.status ?? null,
        p_priority: params.priority ?? null,
        p_is_public_approved:
          params.isPublicApproved === undefined ? null : Boolean(params.isPublicApproved),
        p_duplicate_of: resolvedDuplicateId,
        p_clear_duplicate: clearDuplicate,
        p_admin_notes: patch.admin_notes ?? null,
        p_update_admin_notes: params.adminNotes !== undefined,
      });

      if (!rpcRes.error && rpcRes.data) {
        if (rpcRes.data?.success === false) {
          return {
            success: false,
            error: rpcRes.data?.error || 'Could not update submission.',
          };
        }
        updatedRow = rpcRes.data?.report || rpcRes.data;
      } else if (isBackendSchemaMissingError(rpcRes.error)) {
        let directRes = await ctx.sb
          .from('feedback_submissions')
          .update(patch)
          .eq('id', params.reportId)
          .select('*')
          .single();

        if (directRes.error && String(directRes.error.code || '') === '42703' && 'admin_notes' in patch) {
          const { admin_notes: _omitNotes, ...compatPatch } = patch;
          directRes = await ctx.sb
            .from('feedback_submissions')
            .update(compatPatch)
            .eq('id', params.reportId)
            .select('*')
            .single();
        }
        updatedRow = directRes.data;
        updateErr = directRes.error;
      } else {
        updateErr = rpcRes.error;
      }

      if (updateErr || !updatedRow) {
        return { success: false, error: updateErr?.message || 'Could not update submission.' };
      }

      const [hydrated] = await hydrateAdminReportsSupabase(ctx, [updatedRow]);
      const statsRes = await ctx.sb.rpc('rpc_get_feedback_admin_stats');

      return {
        success: true,
        report: hydrated,
        stats: !statsRes.error && statsRes.data ? (statsRes.data as FeedbackAdminStats) : undefined,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unable to update submission.' };
    }
  }

  if (isSupabaseConfigured()) {
    return { success: false, error: 'Authenticated administrator session required.' };
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/feedback/admin/update', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        reportId: params.reportId,
        status: params.status,
        priority: params.priority,
        isPublicApproved: params.isPublicApproved,
        duplicateOfId: params.duplicateOfId,
        adminNotes: params.adminNotes,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return { success: false, error: data?.error || 'Could not update submission.' };
    }
    return { success: true, report: data.report, stats: data.stats };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unable to update submission.' };
  }
}

export async function postAdminFeedbackReply(params: {
  userId?: string;
  reportId: string;
  message: string;
  isInternal: boolean;
  senderName?: string;
}): Promise<{
  success: boolean;
  reply?: FeedbackReplyRecord;
  report?: FeedbackReportRecord;
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const cleanMessage = params.message.trim();
      if (!cleanMessage || cleanMessage.length > 3000) {
        return { success: false, error: 'Reply message (1 to 3000 characters) is required.' };
      }

      const { data: replyRow, error } = await ctx.sb
        .from('feedback_replies')
        .insert({
          submission_id: params.reportId,
          sender_id: ctx.userId,
          sender_role: 'admin',
          message: cleanMessage,
          is_internal: Boolean(params.isInternal),
        })
        .select('*')
        .single();

      if (error || !replyRow) {
        return { success: false, error: error?.message || 'Could not post reply.' };
      }

      const { data: subRow } = await ctx.sb
        .from('feedback_submissions')
        .select('*')
        .eq('id', params.reportId)
        .single();

      const hydratedList = subRow ? await hydrateAdminReportsSupabase(ctx, [subRow]) : [];
      const reply = mapReplyRow(replyRow);
      if (params.senderName) reply.senderName = params.senderName;

      return {
        success: true,
        reply,
        report: hydratedList[0],
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unable to post reply.' };
    }
  }

  if (isSupabaseConfigured()) {
    return { success: false, error: 'Authenticated administrator session required.' };
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/feedback/admin/reply', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        reportId: params.reportId,
        message: params.message,
        isInternal: params.isInternal,
        senderName: params.senderName,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return { success: false, error: data?.error || 'Could not post reply.' };
    }
    return { success: true, reply: data.reply, report: data.report };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unable to post reply.' };
  }
}

export async function fetchAdminFeedbackNotifications(params: {
  userId?: string;
}): Promise<{
  success: boolean;
  notifications: FeedbackAdminNotificationItem[];
  unreadCount: number;
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const { data, error } = await ctx.sb
        .from('notifications')
        .select('*')
        .eq('user_id', ctx.userId)
        .eq('type', 'feedback_admin_alert')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        return {
          success: false,
          notifications: [],
          unreadCount: 0,
          error: error.message,
        };
      }

      const items: FeedbackAdminNotificationItem[] = (data || []).map((row: any) => {
        const payload = (row.payload || {}) as Record<string, any>;
        return {
          id: String(row.id),
          reportId: String(payload.reportId || payload.submissionId || ''),
          ticketNumber: payload.ticketNumber ? String(payload.ticketNumber) : undefined,
          submissionType:
            payload.submissionType === 'bug_report' ? 'bug_report' : 'general_feedback',
          category: String(payload.category || 'Feedback'),
          priority: (payload.priority || 'Medium') as FeedbackPriority,
          title: String(payload.title || row.title || ''),
          userId: String(payload.submitterId || ''),
          username: payload.submitterUsername ? String(payload.submitterUsername) : null,
          readAt: row.read_at ?? null,
          createdAt: String(row.created_at),
        };
      });

      return {
        success: true,
        notifications: items,
        unreadCount: items.filter(i => !i.readAt).length,
      };
    } catch (err: any) {
      return {
        success: false,
        notifications: [],
        unreadCount: 0,
        error: err?.message || 'Unable to load admin notifications.',
      };
    }
  }

  if (isSupabaseConfigured()) {
    return {
      success: false,
      notifications: [],
      unreadCount: 0,
      error: 'Authenticated administrator session required.',
    };
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, false);
    const res = await fetch('/api/feedback/admin/notifications', { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        notifications: [],
        unreadCount: 0,
        error: data?.error || 'Unable to load admin notifications.',
      };
    }
    return {
      success: true,
      notifications: Array.isArray(data.notifications) ? data.notifications : [],
      unreadCount: Number(data.unreadCount || 0),
    };
  } catch (err: any) {
    return {
      success: false,
      notifications: [],
      unreadCount: 0,
      error: err?.message || 'Unable to load admin notifications.',
    };
  }
}

export async function markAdminFeedbackNotificationsRead(params: {
  userId?: string;
  notificationId?: string;
  markAll?: boolean;
}): Promise<{ success: boolean; unreadCount?: number; error?: string }> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const rpcRes = await ctx.sb.rpc('rpc_mark_admin_feedback_notifications_read', {
        p_notification_id: params.markAll ? null : params.notificationId ?? null,
      });
      if (!rpcRes.error) {
        return { success: true, unreadCount: Number(rpcRes.data ?? 0) };
      }

      if (isBackendSchemaMissingError(rpcRes.error)) {
        await ctx.sb.rpc('rpc_mark_notifications_read', {
          p_notification_id: params.markAll ? null : params.notificationId ?? null,
        });
        return { success: true, unreadCount: 0 };
      }

      return { success: false, error: rpcRes.error.message };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Could not mark notifications read.' };
    }
  }

  if (isSupabaseConfigured()) {
    return { success: false, error: 'Authenticated administrator session required.' };
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/feedback/admin/notifications/read', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        notificationId: params.notificationId,
        markAll: params.markAll,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return { success: false, error: data?.error || 'Could not mark notifications read.' };
    }
    return { success: true, unreadCount: Number(data.unreadCount || 0) };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Could not mark notifications read.' };
  }
}

export async function fetchTesterHubSummary(userId?: string): Promise<{
  success: boolean;
  summary?: CommunityTesterHubSummary;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const rpcRes = await ctx.sb.rpc('rpc_get_tester_hub_summary');
      if (rpcRes.error || !rpcRes.data || rpcRes.data?.success === false) {
        return {
          success: false,
          statusCode: rpcRes.error?.code === '42501' ? 403 : 403,
          error:
            rpcRes.data?.error ||
            rpcRes.error?.message ||
            'Community Tester or Administrator role required.',
        };
      }
      const d = rpcRes.data as Record<string, any>;
      const rawRole = typeof d.role === 'string' ? d.role.toLowerCase() : 'community_tester';
      const role: VerifiedUserRole =
        rawRole === 'super_admin' || rawRole === 'admin' || rawRole === 'community_tester'
          ? (rawRole as VerifiedUserRole)
          : 'community_tester';

      const announcements = Array.isArray(d.announcements)
        ? d.announcements.map((a: any) => ({
            id: String(a.id),
            title: String(a.title || ''),
            body: String(a.body || ''),
            focusArea: String(a.focus_area || a.focusArea || 'General Testing'),
            versionTag: String(a.version_tag || a.versionTag || 'v1.0'),
            isPinned: Boolean(a.is_pinned ?? a.isPinned),
            isActive: (a.is_active ?? a.isActive) !== false,
            createdBy: a.created_by ?? a.createdBy ?? null,
            createdAt: String(a.created_at || a.createdAt || new Date().toISOString()),
            updatedAt: String(a.updated_at || a.updatedAt || a.created_at || new Date().toISOString()),
          }))
        : [];

      const progress: CommunityTesterProgressEntry[] = Array.isArray(d.progress)
        ? d.progress.map((p: any) => ({
            id: String(p.id),
            userId: String(p.user_id || p.userId || ctx.userId),
            taskKey: String(p.task_key || p.taskKey || ''),
            taskTitle: String(p.task_title || p.taskTitle || ''),
            status: p.status === 'in_progress' ? 'in_progress' : 'completed',
            notes: p.notes ?? null,
            completedAt: String(p.completed_at || p.completedAt || new Date().toISOString()),
          }))
        : [];

      const recentSubmissions = Array.isArray(d.recentSubmissions)
        ? d.recentSubmissions.map((r: any) => mapSubmissionRow(r, { replies: [] }))
        : [];

      return {
        success: true,
        summary: {
          role,
          canAccessTestingHub: true,
          canAccessAdmin: Boolean(d.canAccessAdmin),
          announcements,
          progress,
          recentSubmissions,
        },
      };
    } catch (err: any) {
      return {
        success: false,
        statusCode: 500,
        error: err?.message || 'Unable to load Community Testing Hub.',
      };
    }
  }

  if (isSupabaseConfigured()) {
    return {
      success: false,
      statusCode: 401,
      error: 'Please sign in as a Community Tester or Super Admin.',
    };
  }

  try {
    const headers = await getLifequestAuthHeaders(userId, false);
    const res = await fetch('/api/feedback/tester-hub', { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        statusCode: res.status,
        error: data?.error || 'Community Testing Hub access denied.',
      };
    }
    return {
      success: true,
      summary: {
        role: (data.role || 'community_tester') as VerifiedUserRole,
        canAccessTestingHub: Boolean(data.canAccessTestingHub),
        canAccessAdmin: Boolean(data.canAccessAdmin),
        announcements: Array.isArray(data.announcements) ? data.announcements : [],
        progress: Array.isArray(data.progress) ? data.progress : [],
        recentSubmissions: Array.isArray(data.recentSubmissions) ? data.recentSubmissions : [],
      },
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Unable to load Community Testing Hub.',
    };
  }
}

export async function recordTesterHubProgress(params: {
  userId?: string;
  taskKey: string;
  taskTitle: string;
  status: 'in_progress' | 'completed';
  notes?: string | null;
}): Promise<{
  success: boolean;
  entry?: CommunityTesterProgressEntry;
  statusCode?: number;
  error?: string;
}> {
  const ctx = await getSupabaseAuthContext();
  if (ctx) {
    try {
      const { data: row, error } = await ctx.sb
        .from('community_tester_progress')
        .upsert(
          {
            user_id: ctx.userId,
            task_key: params.taskKey.trim().slice(0, 80),
            task_title: params.taskTitle.trim().slice(0, 160),
            status: params.status === 'in_progress' ? 'in_progress' : 'completed',
            notes: params.notes?.trim().slice(0, 600) || null,
            completed_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,task_key' }
        )
        .select('*')
        .single();

      if (error || !row) {
        return {
          success: false,
          statusCode: error?.code === '42501' ? 403 : 400,
          error: error?.message || 'Could not record testing progress.',
        };
      }

      return {
        success: true,
        entry: {
          id: String(row.id),
          userId: String(row.user_id),
          taskKey: String(row.task_key),
          taskTitle: String(row.task_title),
          status: row.status === 'in_progress' ? 'in_progress' : 'completed',
          notes: row.notes ?? null,
          completedAt: String(row.completed_at),
        },
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Unable to save testing progress.',
      };
    }
  }

  if (isSupabaseConfigured()) {
    return {
      success: false,
      statusCode: 401,
      error: 'Authentication required to record testing progress.',
    };
  }

  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/feedback/tester-hub/progress', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        taskKey: params.taskKey,
        taskTitle: params.taskTitle,
        status: params.status,
        notes: params.notes ?? null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        statusCode: res.status,
        error: data?.error || 'Could not record testing progress.',
      };
    }
    return {
      success: true,
      entry: data.entry,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Unable to save testing progress.',
    };
  }
}
