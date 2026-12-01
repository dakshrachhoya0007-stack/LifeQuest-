import type {
  FeedbackAdminNotificationItem,
  FeedbackReportRecord,
  FeedbackReportStatus,
  FeedbackSubmissionType,
} from '../types/game';
import { getLifequestAuthHeaders } from './unifiedBackendService';

export const GENERAL_FEEDBACK_OPTIONS = [
  'Suggestions',
  'Feature requests',
  'Improvement ideas',
  'General comments',
] as const;

export const BUG_REPORT_OPTIONS = [
  'Gameplay bugs',
  'Incorrect XP or rewards',
  'Dungeon issues',
  'AI Vision problems',
  'Login and account problems',
  'UI/UX problems',
  'Other technical issues',
] as const;

export interface SubmitFeedbackParams {
  userId?: string;
  username?: string;
  submissionType: FeedbackSubmissionType;
  category: string;
  title: string;
  description: string;
  attachmentDataUrl?: string | null;
  attachmentFilename?: string | null;
}

export interface SubmitFeedbackResult {
  success: boolean;
  report?: FeedbackReportRecord;
  emailDelivered?: boolean;
  emailStatus?: 'sent' | 'failed' | 'not_configured' | 'pending';
  emailNotice?: string;
  error?: string;
}

export async function submitFeedbackReport(
  params: SubmitFeedbackParams
): Promise<SubmitFeedbackResult> {
  try {
    const headers = await getLifequestAuthHeaders(params.userId, true);
    const res = await fetch('/api/feedback/submit', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        submissionType: params.submissionType,
        category: params.category,
        title: params.title,
        description: params.description,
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

export async function fetchMyFeedbackReports(userId?: string): Promise<{
  success: boolean;
  reports: FeedbackReportRecord[];
  error?: string;
}> {
  try {
    const headers = await getLifequestAuthHeaders(userId, false);
    const res = await fetch('/api/feedback/my', { headers });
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

async function getAdminHeaders(userId?: string, adminKey?: string, includeJson = false) {
  const base = await getLifequestAuthHeaders(userId, includeJson);
  const next: Record<string, string> = { ...(base as Record<string, string>) };
  if (adminKey && adminKey.trim()) {
    next['x-lifequest-admin-key'] = adminKey.trim();
  }
  return next;
}

export async function fetchAdminFeedbackList(params: {
  userId?: string;
  adminKey?: string;
  submissionType?: string;
  status?: string;
}): Promise<{
  success: boolean;
  reports: FeedbackReportRecord[];
  unreadNotificationsCount: number;
  emailConfigured: boolean;
  statusCode?: number;
  error?: string;
}> {
  try {
    const headers = await getAdminHeaders(params.userId, params.adminKey, false);
    const qs = new URLSearchParams();
    if (params.submissionType) qs.set('submissionType', params.submissionType);
    if (params.status) qs.set('status', params.status);
    const url = `/api/feedback/admin/list${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        reports: [],
        unreadNotificationsCount: 0,
        emailConfigured: false,
        statusCode: res.status,
        error: data?.error || 'Admin access required.',
      };
    }
    return {
      success: true,
      reports: Array.isArray(data.reports) ? data.reports : [],
      unreadNotificationsCount: Number(data.unreadNotificationsCount || 0),
      emailConfigured: Boolean(data.emailConfigured),
    };
  } catch (err: any) {
    return {
      success: false,
      reports: [],
      unreadNotificationsCount: 0,
      emailConfigured: false,
      error: err?.message || 'Unable to load admin reports.',
    };
  }
}

export async function updateAdminFeedbackStatus(params: {
  userId?: string;
  adminKey?: string;
  reportId: string;
  status: FeedbackReportStatus;
  adminNotes?: string;
}): Promise<{ success: boolean; report?: FeedbackReportRecord; error?: string }> {
  try {
    const headers = await getAdminHeaders(params.userId, params.adminKey, true);
    const res = await fetch('/api/feedback/admin/status', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        reportId: params.reportId,
        status: params.status,
        adminNotes: params.adminNotes,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return { success: false, error: data?.error || 'Could not update report status.' };
    }
    return { success: true, report: data.report };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unable to update report status.' };
  }
}

export async function fetchAdminFeedbackNotifications(params: {
  userId?: string;
  adminKey?: string;
}): Promise<{
  success: boolean;
  notifications: FeedbackAdminNotificationItem[];
  unreadCount: number;
  error?: string;
}> {
  try {
    const headers = await getAdminHeaders(params.userId, params.adminKey, false);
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
  adminKey?: string;
  notificationId?: string;
  markAll?: boolean;
}): Promise<{ success: boolean; unreadCount?: number; error?: string }> {
  try {
    const headers = await getAdminHeaders(params.userId, params.adminKey, true);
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
