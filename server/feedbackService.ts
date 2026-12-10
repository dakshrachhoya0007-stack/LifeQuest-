import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import nodemailer from 'nodemailer';
import {
  isSupabaseAuthConfigured,
  resolveOptionalViewerId,
  resolveVerifiedAdmin,
  resolveVerifiedCaller,
  resolveVerifiedTesterOrAdmin,
  resolveVerifiedUserRole,
  type SuperAdminTokenVerifier,
} from './authGuard.ts';
import {
  getLocalUserRole,
  listLocalTesterProgress,
  listLocalTestingAnnouncements,
  upsertLocalTesterProgress,
} from './testingHubStore.ts';
import { recordSuperadminRuntimeError } from './superadminService.ts';
import type {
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
} from '../src/types/game.ts';

export const FEEDBACK_RECIPIENT_EMAIL = 'Darkforgestudio@gmail.com';
export const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024; // 2 MB
export const FEEDBACK_RATE_LIMIT_MAX = 5;
export const FEEDBACK_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const FEEDBACK_DUPLICATE_WINDOW_MS = 60 * 1000;
export const ATTACHMENT_URL_TTL_MS = 15 * 60 * 1000;

export const FEEDBACK_CATEGORIES: readonly FeedbackCategory[] = [
  'Bug Report',
  'Feature Request',
  'Gameplay Feedback',
  'UI/UX Feedback',
  'Performance Issue',
  'Account Problem',
  'Other',
];

export const FEEDBACK_PRIORITIES: readonly FeedbackPriority[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

export const FEEDBACK_STATUSES: readonly FeedbackReportStatus[] = [
  'Pending',
  'Reviewing',
  'Resolved',
  'Submitted',
  'Under Review',
  'In Progress',
  'Closed',
  'Rejected',
];

const VALID_CATEGORIES = new Set<string>(FEEDBACK_CATEGORIES);
const VALID_PRIORITIES = new Set<string>(FEEDBACK_PRIORITIES);
const VALID_STATUSES = new Set<string>(FEEDBACK_STATUSES);

const BUG_TYPE_CATEGORIES = new Set<string>([
  'Bug Report',
  'Performance Issue',
  'Account Problem',
]);

interface FeedbackLedgerFile {
  nextTicketSeq: number;
  reports: FeedbackReportRecord[];
  replies: FeedbackReplyRecord[];
  votes: Record<string, string[]>; // suggestionId -> userId[]
  feedbackNotifications: FeedbackNotificationItem[];
  adminNotifications: FeedbackAdminNotificationItem[];
  rateBuckets: Record<string, number[]>;
}

export interface FeedbackEmailDispatchPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachment?: {
    filename: string;
    content: Buffer;
    contentType: string;
  } | null;
}

export interface FeedbackEmailDispatchResult {
  delivered: boolean;
  status: 'disabled' | 'sent' | 'failed' | 'not_configured';
  provider?: 'smtp' | 'resend' | 'custom';
  error?: string;
}

export interface FeedbackServiceDeps {
  onNotifyUser?: (params: {
    userId: string;
    eventKey: string;
    title: string;
    body: string;
    actionTab?: string;
    payload?: Record<string, any>;
  }) => Promise<any>;
  onNotifyAdminUser?: (params: {
    userId: string;
    eventKey: string;
    title: string;
    body: string;
    actionTab?: string;
    payload?: Record<string, any>;
  }) => Promise<any>;
  sendEmail?: (payload: FeedbackEmailDispatchPayload) => Promise<FeedbackEmailDispatchResult>;
  verifyBearerUser?: SuperAdminTokenVerifier;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeaderLine(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 180);
}

function sanitizeFilename(raw: unknown, fallbackExt: string): string {
  const base = path
    .basename(String(raw || `screenshot.${fallbackExt}`))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 64);
  if (!base || base === '.' || base === '..') return `screenshot.${fallbackExt}`;
  return base;
}

function isMeaninglessSpam(text: string, minMeaningfulChars: number): boolean {
  const trimmed = text.trim();
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length < minMeaningfulChars) return true;
  // Reject repeated single character spam like "aaaaaaaaaa" or ".........."
  if (/^(.)\1+$/u.test(compact)) return true;
  // Require at least some alphanumeric / unicode letter/number content
  const meaningfulCount = (compact.match(/[\p{L}\p{N}]/gu) || []).length;
  return meaningfulCount < Math.min(minMeaningfulChars, 3);
}

function sanitizeOptionalText(raw: unknown, maxLen: number): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function sanitizeDeviceInfo(raw: unknown): FeedbackDeviceInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const out: FeedbackDeviceInfo = {};
  if (typeof src.browser === 'string' && src.browser.trim()) {
    out.browser = src.browser.trim().slice(0, 120);
  }
  if (typeof src.platform === 'string' && src.platform.trim()) {
    out.platform = src.platform.trim().slice(0, 80);
  }
  if (typeof src.viewport === 'string' && src.viewport.trim()) {
    out.viewport = src.viewport.trim().slice(0, 40);
  }
  if (typeof src.language === 'string' && src.language.trim()) {
    out.language = src.language.trim().slice(0, 32);
  }
  if (typeof src.userAgent === 'string' && src.userAgent.trim()) {
    out.userAgent = src.userAgent.trim().slice(0, 260);
  }
  return Object.keys(out).length > 0 ? out : null;
}

function deriveSubmissionType(category: FeedbackCategory, rawType?: unknown): FeedbackSubmissionType {
  if (rawType === 'bug_report' || rawType === 'general_feedback') {
    if (category === 'Feature Request') return 'general_feedback';
    if (BUG_TYPE_CATEGORIES.has(category)) return 'bug_report';
    return rawType;
  }
  return BUG_TYPE_CATEGORIES.has(category) ? 'bug_report' : 'general_feedback';
}

/**
 * Validates optional base64 screenshot data URL strictly:
 * - Only image/png, image/jpeg, image/webp allowed
 * - Verifies decoded magic bytes match PNG/JPEG/WEBP (blocks disguised SVG/HTML/JS)
 * - Caps decoded binary size at 2 MB
 */
export function validateScreenshotDataUrl(
  rawUrl: unknown,
  rawFilename?: unknown
):
  | {
      ok: true;
      dataUrl: string | null;
      buffer: Buffer | null;
      mimeType: string | null;
      filename: string | null;
      ext: string | null;
    }
  | { ok: false; error: string } {
  if (rawUrl === undefined || rawUrl === null || String(rawUrl).trim() === '') {
    return {
      ok: true,
      dataUrl: null,
      buffer: null,
      mimeType: null,
      filename: null,
      ext: null,
    };
  }

  const trimmed = String(rawUrl).trim();
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Invalid screenshot format. Only PNG, JPEG, or WebP images up to 2 MB are supported.',
    };
  }

  const declaredMime =
    match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Body = match[2];

  if (base64Body.length > Math.ceil((MAX_SCREENSHOT_BYTES * 4) / 3) + 16) {
    return {
      ok: false,
      error: 'Screenshot exceeds the maximum allowed size of 2 MB.',
    };
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64Body, 'base64');
  } catch {
    return { ok: false, error: 'Malformed base64 screenshot payload.' };
  }

  if (buffer.length === 0 || buffer.length > MAX_SCREENSHOT_BYTES) {
    return {
      ok: false,
      error: 'Screenshot must be a non-empty image up to 2 MB.',
    };
  }

  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  const magicValid =
    (declaredMime === 'image/png' && isPng) ||
    (declaredMime === 'image/jpeg' && isJpeg) ||
    (declaredMime === 'image/webp' && isWebp);

  if (!magicValid) {
    return {
      ok: false,
      error: 'Screenshot file contents do not match the declared PNG/JPEG/WebP image format.',
    };
  }

  const ext = declaredMime === 'image/png' ? 'png' : declaredMime === 'image/webp' ? 'webp' : 'jpg';
  return {
    ok: true,
    dataUrl: `data:${declaredMime};base64,${buffer.toString('base64')}`,
    buffer,
    mimeType: declaredMime,
    filename: sanitizeFilename(rawFilename, ext),
    ext,
  };
}

export function isFeedbackEmailConfigured(): boolean {
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  return Boolean((smtpHost && smtpUser && smtpPass) || resendKey);
}

export function isFeedbackEmailEnabled(): boolean {
  const raw = String(process.env.FEEDBACK_EMAIL_ENABLED || '').trim().toLowerCase();
  return raw === 'true' && isFeedbackEmailConfigured();
}

async function defaultSendFeedbackEmail(
  payload: FeedbackEmailDispatchPayload
): Promise<FeedbackEmailDispatchResult> {
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpSecure =
    String(process.env.SMTP_SECURE || '').trim().toLowerCase() === 'true' || smtpPort === 465;
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const fromEmail = (
    process.env.FEEDBACK_FROM_EMAIL ||
    smtpUser ||
    'noreply@lifequest.local'
  ).trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(smtpPort) && smtpPort > 0 ? smtpPort : 587,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: fromEmail,
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        attachments: payload.attachment
          ? [
              {
                filename: payload.attachment.filename,
                content: payload.attachment.content,
                contentType: payload.attachment.contentType,
              },
            ]
          : undefined,
      });

      return { delivered: true, status: 'sent', provider: 'smtp' };
    } catch (err: any) {
      return {
        delivered: false,
        status: 'failed',
        provider: 'smtp',
        error: String(err?.message || 'SMTP delivery failed.').slice(0, 220),
      };
    }
  }

  if (resendKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [payload.to],
            subject: payload.subject,
            text: payload.text,
            html: payload.html,
            attachments: payload.attachment
              ? [
                  {
                    filename: payload.attachment.filename,
                    content: payload.attachment.content.toString('base64'),
                  },
                ]
              : undefined,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          return {
            delivered: false,
            status: 'failed',
            provider: 'resend',
            error: `Resend HTTP ${res.status}${errText ? `: ${errText.slice(0, 160)}` : ''}`,
          };
        }
        return { delivered: true, status: 'sent', provider: 'resend' };
      } finally {
        clearTimeout(timer);
      }
    } catch (err: any) {
      return {
        delivered: false,
        status: 'failed',
        provider: 'resend',
        error: String(err?.message || 'Resend API request failed.').slice(0, 220),
      };
    }
  }

  return {
    delivered: false,
    status: 'not_configured',
    error: 'Email delivery credentials (SMTP or RESEND_API_KEY) are not configured on the server.',
  };
}

export function createFeedbackService(rootDir: string, deps: FeedbackServiceDeps = {}) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_feedback.json');
  const ATTACHMENTS_DIR = path.resolve(rootDir, '.lifequest_feedback_attachments');
  const ephemeralSecret = crypto.randomBytes(32).toString('hex');
  let queue: Promise<void> = Promise.resolve();

  const getSigningSecret = (): string => {
    const envSecret = (
      process.env.FEEDBACK_SIGNING_SECRET ||
      process.env.LIFEQUEST_ADMIN_KEY ||
      ''
    ).trim();
    return envSecret || ephemeralSecret;
  };

  const signAttachmentToken = (reportId: string, expMs: number): string => {
    return crypto
      .createHmac('sha256', getSigningSecret())
      .update(`${reportId}:${expMs}`)
      .digest('hex');
  };

  const verifyAttachmentSignature = (reportId: string, expRaw: unknown, sigRaw: unknown): boolean => {
    const expMs = Number(expRaw);
    const sig = String(sigRaw || '').trim();
    if (!Number.isFinite(expMs) || expMs < Date.now() || !/^[a-f0-9]{64}$/i.test(sig)) {
      return false;
    }
    const expected = signAttachmentToken(reportId, expMs);
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(sig.toLowerCase(), 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  };

  const buildSignedAttachmentUrl = (report: FeedbackReportRecord): string | null => {
    if (!report.attachmentPath && !report.attachmentUrl) return null;
    const expMs = Date.now() + ATTACHMENT_URL_TTL_MS;
    const sig = signAttachmentToken(report.id, expMs);
    return `/api/feedback/attachment/${encodeURIComponent(report.id)}?exp=${expMs}&sig=${sig}`;
  };

  const ensureAttachmentsDir = () => {
    if (!fs.existsSync(ATTACHMENTS_DIR)) {
      fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true, mode: 0o700 });
    }
  };

  const writePrivateAttachment = (
    reportId: string,
    ext: string,
    buffer: Buffer
  ): string => {
    ensureAttachmentsDir();
    const safeFile = `${path.basename(reportId).replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
    const fullPath = path.resolve(ATTACHMENTS_DIR, safeFile);
    if (!fullPath.startsWith(ATTACHMENTS_DIR + path.sep)) {
      throw new Error('Invalid attachment path resolution.');
    }
    fs.writeFileSync(fullPath, buffer, { mode: 0o600 });
    return safeFile;
  };

  const readPrivateAttachmentBuffer = (attachmentPath: string): Buffer | null => {
    try {
      const safeFile = path.basename(attachmentPath);
      const fullPath = path.resolve(ATTACHMENTS_DIR, safeFile);
      if (!fullPath.startsWith(ATTACHMENTS_DIR + path.sep) || !fs.existsSync(fullPath)) {
        return null;
      }
      return fs.readFileSync(fullPath);
    } catch {
      return null;
    }
  };

  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = queue;
    queue = new Promise<void>(resolve => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const normalizeLoadedReport = (raw: any): FeedbackReportRecord => {
    const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString();
    const statusRaw = String(raw.status || 'Submitted');
    const normalizedStatus: FeedbackReportStatus =
      statusRaw === 'New'
        ? 'Pending'
        : VALID_STATUSES.has(statusRaw)
        ? (statusRaw as FeedbackReportStatus)
        : 'Submitted';
    const category = String(raw.category || 'Other');
    const priority: FeedbackPriority = VALID_PRIORITIES.has(String(raw.priority || ''))
      ? (raw.priority as FeedbackPriority)
      : 'Medium';
    return {
      id: String(raw.id),
      ticketNumber: String(raw.ticketNumber || `LQ-${new Date(createdAt).getUTCFullYear()}-${String(raw.id).slice(-4).toUpperCase()}`),
      userId: raw.userId ? String(raw.userId) : null,
      username: raw.username ?? null,
      userEmail: raw.userEmail ?? null,
      submissionType:
        raw.submissionType === 'bug_report' || raw.submissionType === 'general_feedback'
          ? raw.submissionType
          : BUG_TYPE_CATEGORIES.has(category)
          ? 'bug_report'
          : 'general_feedback',
      category,
      priority,
      title: String(raw.title || ''),
      description: String(raw.description || ''),
      reproductionSteps: raw.reproductionSteps ?? null,
      expectedBehavior: raw.expectedBehavior ?? null,
      actualBehavior: raw.actualBehavior ?? null,
      deviceInfo: raw.deviceInfo ?? null,
      attachmentPath: raw.attachmentPath ?? null,
      attachmentUrl: raw.attachmentUrl ?? null,
      attachmentName: raw.attachmentName ?? null,
      attachmentMime: raw.attachmentMime ?? null,
      attachmentSizeBytes: raw.attachmentSizeBytes ?? null,
      status: normalizedStatus,
      adminNotes: raw.adminNotes ?? null,
      isPublicApproved: Boolean(raw.isPublicApproved),
      publicApprovedAt: raw.publicApprovedAt ?? null,
      duplicateOfId: raw.duplicateOfId ?? null,
      duplicateOfTicketNumber: raw.duplicateOfTicketNumber ?? null,
      resolvedAt: raw.resolvedAt ?? null,
      resolutionMinutes:
        typeof raw.resolutionMinutes === 'number' ? raw.resolutionMinutes : null,
      emailStatus: raw.emailStatus || 'disabled',
      emailError: raw.emailError ?? null,
      createdAt,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt,
    };
  };

  const readLedger = (): FeedbackLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          const reports = Array.isArray(parsed.reports)
            ? parsed.reports.map(normalizeLoadedReport)
            : [];
          return {
            nextTicketSeq:
              typeof parsed.nextTicketSeq === 'number' && parsed.nextTicketSeq >= 1001
                ? parsed.nextTicketSeq
                : 1001 + reports.length,
            reports,
            replies: Array.isArray(parsed.replies) ? parsed.replies : [],
            votes:
              parsed.votes && typeof parsed.votes === 'object' ? parsed.votes : {},
            feedbackNotifications: Array.isArray(parsed.feedbackNotifications)
              ? parsed.feedbackNotifications
              : [],
            adminNotifications: Array.isArray(parsed.adminNotifications)
              ? parsed.adminNotifications
              : [],
            rateBuckets:
              parsed.rateBuckets && typeof parsed.rateBuckets === 'object'
                ? parsed.rateBuckets
                : {},
          };
        }
      }
    } catch {
      // fallback to empty store
    }
    return {
      nextTicketSeq: 1001,
      reports: [],
      replies: [],
      votes: {},
      feedbackNotifications: [],
      adminNotifications: [],
      rateBuckets: {},
    };
  };

  const writeLedger = (data: FeedbackLedgerFile) => {
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(data, null, 2), 'utf8');
  };

  const nextTicketNumber = (ledger: FeedbackLedgerFile, createdAtIso: string): string => {
    const year = new Date(createdAtIso).getUTCFullYear();
    const seq = ledger.nextTicketSeq;
    ledger.nextTicketSeq += 1;
    return `LQ-${year}-${String(seq).padStart(4, '0')}`;
  };

  const addDeduplicatedFeedbackNotification = (
    ledger: FeedbackLedgerFile,
    params: {
      userId: string;
      submissionId: string;
      ticketNumber: string;
      eventKey: string;
      message: string;
    }
  ): FeedbackNotificationItem | null => {
    const exists = ledger.feedbackNotifications.some(
      n => n.userId === params.userId && n.eventKey === params.eventKey
    );
    if (exists) return null;
    const item: FeedbackNotificationItem = {
      id: `fbn_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      userId: params.userId,
      submissionId: params.submissionId,
      ticketNumber: params.ticketNumber,
      eventKey: params.eventKey,
      message: params.message.slice(0, 500),
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    ledger.feedbackNotifications.unshift(item);
    if (ledger.feedbackNotifications.length > 2000) {
      ledger.feedbackNotifications = ledger.feedbackNotifications.slice(0, 2000);
    }
    return item;
  };

  const sanitizeReportForPlayer = (
    report: FeedbackReportRecord,
    ledger: FeedbackLedgerFile
  ): FeedbackReportRecord => {
    const publicReplies = ledger.replies
      .filter(r => r.submissionId === report.id && !r.isInternal)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const voteCount = (ledger.votes[report.id] || []).length;
    return {
      ...report,
      attachmentPath: null,
      attachmentUrl: buildSignedAttachmentUrl(report),
      adminNotes: null, // Never expose internal admin notes to players
      replies: publicReplies,
      voteCount,
    };
  };

  const serializeReportForAdmin = (
    report: FeedbackReportRecord,
    ledger: FeedbackLedgerFile
  ): FeedbackReportRecord => {
    const allReplies = ledger.replies
      .filter(r => r.submissionId === report.id)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const voteCount = (ledger.votes[report.id] || []).length;
    return {
      ...report,
      attachmentUrl: buildSignedAttachmentUrl(report),
      replies: allReplies,
      voteCount,
    };
  };

  const computeAdminStats = (reports: FeedbackReportRecord[]): FeedbackAdminStats => {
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
    const resolutionMinutesList = reports
      .map(r => r.resolutionMinutes)
      .filter((m): m is number => typeof m === 'number' && Number.isFinite(m) && m >= 0);
    const avgResolutionHours =
      resolutionMinutesList.length > 0
        ? Math.round(
            (resolutionMinutesList.reduce((acc, m) => acc + m, 0) /
              resolutionMinutesList.length /
              60) *
              10
          ) / 10
        : null;

    return {
      totalSubmissions: reports.length,
      openBugs,
      criticalBugs,
      pendingFeatureRequests,
      resolvedReports,
      avgResolutionHours,
    };
  };

  const sendAdminAuthorizationFailure = async (req: Request, res: Response) => {
    const hasAttemptedAdminCred =
      Boolean(String(req.headers['x-lifequest-admin-key'] || '').trim()) ||
      Boolean(String(req.headers['authorization'] || '').trim());
    if (hasAttemptedAdminCred) {
      res.status(403).json({
        success: false,
        error: 'Forbidden: caller does not hold admin permissions for the Feedback Centre.',
      });
      return;
    }
    const caller = await resolveVerifiedCaller(req).catch(() => ({ ok: false as const }));
    if (caller.ok) {
      res.status(403).json({
        success: false,
        error: 'Forbidden: caller does not hold admin permissions for the Feedback Centre.',
      });
      return;
    }
    res.status(401).json({
      success: false,
      error: 'Admin authorization required. Sign in with an admin account.',
    });
  };

  const buildEmailPayload = (
    report: FeedbackReportRecord,
    attachment: { filename: string; content: Buffer; contentType: string } | null
  ): FeedbackEmailDispatchPayload => {
    const subject = sanitizeHeaderLine(
      `[LIFEQUEST ${report.ticketNumber}] [${report.priority}] ${report.category}: ${report.title}`
    );

    const attachmentSummary = attachment
      ? `Attached screenshot (${attachment.filename}, ${Math.round(attachment.content.length / 1024)} KB, ${attachment.contentType})`
      : report.attachmentName
      ? `Screenshot attached (${report.attachmentName})`
      : 'None';

    const text = [
      `LIFEQUEST FEEDBACK CENTRE NOTIFICATION`,
      `--------------------------------------------------`,
      `Ticket Number : ${report.ticketNumber}`,
      `Submission ID : ${report.id}`,
      `Category      : ${report.category}`,
      `Priority      : ${report.priority}`,
      `Title         : ${report.title}`,
      `Timestamp     : ${report.createdAt}`,
      `User ID       : ${report.userId || 'Guest (unauthenticated)'}`,
      ...(report.username ? [`Username      : ${report.username}`] : []),
      ...(report.userEmail ? [`User Email    : ${report.userEmail}`] : []),
      `Status        : ${report.status}`,
      `Attachment    : ${attachmentSummary}`,
      ``,
      `Description:`,
      report.description,
      ...(report.reproductionSteps
        ? [``, `Steps to Reproduce:`, report.reproductionSteps]
        : []),
      ...(report.expectedBehavior
        ? [``, `Expected Behaviour:`, report.expectedBehavior]
        : []),
      ...(report.actualBehavior ? [``, `Actual Behaviour:`, report.actualBehavior] : []),
    ].join('\n');

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;background:#100D1C;color:#F2ECFF;padding:24px;border-radius:12px;border:1px solid #6638B8;max-width:640px;">
        <h2 style="margin:0 0 12px;color:#E7B94F;">LIFEQUEST Feedback · ${escapeHtml(report.ticketNumber)}</h2>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <tr><td style="padding:4px 8px;color:#B8A8D8;">Category</td><td style="padding:4px 8px;">${escapeHtml(report.category)}</td></tr>
          <tr><td style="padding:4px 8px;color:#B8A8D8;">Priority</td><td style="padding:4px 8px;">${escapeHtml(report.priority)}</td></tr>
          <tr><td style="padding:4px 8px;color:#B8A8D8;">Title</td><td style="padding:4px 8px;font-weight:bold;color:#FFFFFF;">${escapeHtml(report.title)}</td></tr>
          <tr><td style="padding:4px 8px;color:#B8A8D8;">Champion</td><td style="padding:4px 8px;">${escapeHtml(report.username || report.userId || 'Guest')}</td></tr>
          <tr><td style="padding:4px 8px;color:#B8A8D8;">Timestamp</td><td style="padding:4px 8px;">${escapeHtml(report.createdAt)}</td></tr>
          <tr><td style="padding:4px 8px;color:#B8A8D8;">Attachment</td><td style="padding:4px 8px;">${escapeHtml(attachmentSummary)}</td></tr>
        </table>
        <div style="background:#1A1330;border:1px solid #4A2B82;border-radius:8px;padding:12px;">
          <div style="font-size:11px;text-transform:uppercase;color:#E7B94F;margin-bottom:6px;">Description</div>
          <div style="white-space:pre-wrap;line-height:1.5;color:#F8FAFC;">${escapeHtml(report.description)}</div>
        </div>
      </div>
    `;

    return {
      to: FEEDBACK_RECIPIENT_EMAIL,
      subject,
      text,
      html,
      attachment,
    };
  };

  const getSupabaseEnv = () => {
    const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
    return { supabaseUrl, anonKey };
  };

  const extractBearerToken = (req: Request): string => {
    const raw = String(req.headers['authorization'] || '').trim();
    return raw.toLowerCase().startsWith('bearer ') ? raw.slice(7).trim() : '';
  };

  const mapSupabaseRestRow = (
    row: any,
    extras?: { includeAdminNotes?: boolean; replies?: FeedbackReplyRecord[] }
  ): FeedbackReportRecord => {
    const createdAt = String(row.created_at || new Date().toISOString());
    const resolvedAt = row.resolved_at ?? null;
    const c = Date.parse(createdAt);
    const r = resolvedAt ? Date.parse(resolvedAt) : NaN;
    return {
      id: String(row.id),
      ticketNumber: String(row.ticket_number || ''),
      userId: row.user_id ? String(row.user_id) : null,
      username: row.username ?? null,
      userEmail: null,
      submissionType: deriveSubmissionType(String(row.category || 'Other') as FeedbackCategory, row.submission_type),
      category: String(row.category || 'Other'),
      priority: (row.priority || 'Medium') as FeedbackPriority,
      title: String(row.title || ''),
      description: String(row.description || ''),
      reproductionSteps: row.reproduction_steps ?? null,
      expectedBehavior: row.expected_behavior ?? null,
      actualBehavior: row.actual_behavior ?? null,
      deviceInfo: row.device_info && Object.keys(row.device_info).length > 0 ? row.device_info : null,
      attachmentPath: extras?.includeAdminNotes ? row.attachment_path ?? null : null,
      attachmentUrl: null,
      attachmentName: row.attachment_name ?? null,
      attachmentMime: row.attachment_mime ?? null,
      attachmentSizeBytes:
        typeof row.attachment_size_bytes === 'number' ? row.attachment_size_bytes : null,
      status: (row.status || 'Pending') as FeedbackReportStatus,
      adminNotes: extras?.includeAdminNotes ? row.admin_notes ?? null : null,
      adminResponse: row.admin_response ?? null,
      adminRespondedAt: row.admin_responded_at ?? null,
      adminResponderId: row.admin_responder_id ?? null,
      isPublicApproved: Boolean(row.is_public_approved),
      publicApprovedAt: row.public_approved_at ?? null,
      duplicateOfId: row.duplicate_of_id ?? null,
      duplicateOfTicketNumber: row.duplicate_of_ticket_number ?? null,
      resolvedAt,
      resolutionMinutes:
        Number.isFinite(c) && Number.isFinite(r) ? Math.max(0, Math.round((r - c) / 60000)) : null,
      replies: extras?.replies,
      voteCount: typeof row.vote_count === 'number' || typeof row.vote_count === 'string' ? Number(row.vote_count) : undefined,
      emailStatus: (row.email_status || 'disabled') as FeedbackReportRecord['emailStatus'],
      emailError: row.email_error ?? null,
      createdAt,
      updatedAt: String(row.updated_at || createdAt),
    };
  };

  const registerRoutes = (app: Express) => {
    // 0. Session & Server-Verified 3-Tier RBAC Role Check (never trusts client state)
    app.get('/api/feedback/session', async (req: Request, res: Response) => {
      const roleCtx = await resolveVerifiedUserRole(req, {
        customVerifier: deps.verifyBearerUser,
        localRoleResolver: uid => getLocalUserRole(rootDir, uid),
      }).catch(() => ({
        authenticated: false,
        userId: null,
        role: 'player' as const,
        isAdmin: false,
        isCommunityTester: false,
      }));
      const admin = await resolveVerifiedAdmin(req).catch(() => ({
        ok: false,
        method: undefined,
      }));
      const isAdmin = Boolean(admin.ok || roleCtx.isAdmin);
      const isCommunityTester = Boolean(roleCtx.isCommunityTester || isAdmin);
      res.json({
        success: true,
        authenticated: roleCtx.authenticated,
        userId: roleCtx.userId,
        role: isAdmin && roleCtx.role === 'player' ? 'admin' : roleCtx.role,
        isAdmin,
        isCommunityTester,
        adminMethod: admin.ok ? admin.method : undefined,
        supabaseConfigured: isSupabaseAuthConfigured(),
        emailConfigured: isFeedbackEmailEnabled(),
      });
    });

    // 0b. Community Testing Hub Summary (Strictly community_tester or super_admin; regular players get 403)
    app.get('/api/feedback/tester-hub', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedTesterOrAdmin(req, {
        customVerifier: deps.verifyBearerUser,
        localRoleResolver: uid => getLocalUserRole(rootDir, uid),
      });
      if (!auth.ok) {
        res.status(auth.status).json({ success: false, error: auth.error });
        return;
      }

      if (isSupabaseAuthConfigured() && auth.bearerToken) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/rpc_get_tester_hub_summary`, {
            method: 'POST',
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${auth.bearerToken}`,
              'Content-Type': 'application/json',
            },
            body: '{}',
          });
          const payload = await rpcRes.json().catch(() => ({}));
          if (rpcRes.ok && payload?.success !== false) {
            const announcements = Array.isArray(payload.announcements)
              ? payload.announcements.map((a: any) => ({
                  id: String(a.id),
                  title: String(a.title || ''),
                  body: String(a.body || ''),
                  focusArea: String(a.focus_area || 'General Testing'),
                  versionTag: String(a.version_tag || 'v1.0'),
                  isPinned: Boolean(a.is_pinned),
                  isActive: a.is_active !== false,
                  createdBy: a.created_by ?? null,
                  createdAt: String(a.created_at),
                  updatedAt: String(a.updated_at || a.created_at),
                }))
              : [];
            const progress = Array.isArray(payload.progress)
              ? payload.progress.map((p: any) => ({
                  id: String(p.id),
                  userId: String(p.user_id),
                  taskKey: String(p.task_key),
                  taskTitle: String(p.task_title),
                  status: p.status === 'in_progress' ? 'in_progress' : 'completed',
                  notes: p.notes ?? null,
                  completedAt: String(p.completed_at),
                }))
              : [];
            const recentSubmissions = Array.isArray(payload.recentSubmissions)
              ? payload.recentSubmissions.map((r: any) => mapSupabaseRestRow(r, { replies: [] }))
              : [];
            res.json({
              success: true,
              role: auth.role,
              canAccessTestingHub: true,
              canAccessAdmin: auth.isAdmin,
              announcements,
              progress,
              recentSubmissions,
            });
            return;
          }
          res.status(rpcRes.status >= 400 ? rpcRes.status : 403).json({
            success: false,
            error: payload?.message || payload?.error || 'Could not load Community Testing Hub.',
          });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase request failed.' });
          return;
        }
      }

      const ledger = readLedger();
      const recentSubmissions = ledger.reports
        .filter(r => r.userId === auth.userId)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, 30)
        .map(r => sanitizeReportForPlayer(r, ledger));

      res.json({
        success: true,
        role: auth.role,
        canAccessTestingHub: true,
        canAccessAdmin: auth.isAdmin,
        announcements: listLocalTestingAnnouncements(rootDir, false),
        progress: listLocalTesterProgress(rootDir, auth.userId!),
        recentSubmissions,
      });
    });

    // 0c. Record Community Tester Testing Participation Progress (Strictly community_tester or super_admin)
    app.post('/api/feedback/tester-hub/progress', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedTesterOrAdmin(req, {
        customVerifier: deps.verifyBearerUser,
        localRoleResolver: uid => getLocalUserRole(rootDir, uid),
      });
      if (!auth.ok) {
        res.status(auth.status).json({ success: false, error: auth.error });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const taskKey = String(body.taskKey || '').trim().slice(0, 80);
      const taskTitle = String(body.taskTitle || '').trim().slice(0, 160);
      const status = body.status === 'in_progress' ? 'in_progress' : 'completed';
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 600) : null;

      if (taskKey.length < 3 || taskTitle.length < 3) {
        res.status(400).json({
          success: false,
          error: 'taskKey and taskTitle (at least 3 characters) are required.',
        });
        return;
      }

      if (isSupabaseAuthConfigured() && auth.bearerToken) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const sbRes = await fetch(
            `${supabaseUrl}/rest/v1/community_tester_progress?on_conflict=user_id,task_key`,
            {
              method: 'POST',
              headers: {
                apikey: anonKey,
                Authorization: `Bearer ${auth.bearerToken}`,
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates,return=representation',
              },
              body: JSON.stringify({
                user_id: auth.userId,
                task_key: taskKey,
                task_title: taskTitle,
                status,
                notes,
                completed_at: new Date().toISOString(),
              }),
            }
          );
          const rows = await sbRes.json().catch(() => []);
          if (!sbRes.ok) {
            res.status(sbRes.status).json({
              success: false,
              error: rows?.message || 'Could not record testing progress.',
            });
            return;
          }
          const r = Array.isArray(rows) ? rows[0] : rows;
          res.status(201).json({
            success: true,
            entry: {
              id: String(r.id),
              userId: String(r.user_id),
              taskKey: String(r.task_key),
              taskTitle: String(r.task_title),
              status: r.status === 'in_progress' ? 'in_progress' : 'completed',
              notes: r.notes ?? null,
              completedAt: String(r.completed_at),
            },
          });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase request failed.' });
          return;
        }
      }

      const entry = upsertLocalTesterProgress(rootDir, {
        userId: auth.userId!,
        taskKey,
        taskTitle,
        status,
        notes,
      });
      res.status(201).json({ success: true, entry });
    });

    // 1. Submit Feedback or Bug Report (Authenticated OR optional guest if no credentials provided)
    app.post('/api/feedback/submit', async (req: Request, res: Response) => {
      const bearerToken = extractBearerToken(req);
      const headerUid = String(req.headers['x-lifequest-user-id'] || '').trim();
      const hasAnyAuthAttempt = Boolean(bearerToken || headerUid);

      let authenticatedUserId: string | null = null;
      let authenticatedEmail: string | null = null;

      if (hasAnyAuthAttempt) {
        const auth = await resolveVerifiedCaller(req);
        if (!auth.ok || !auth.userId) {
          res
            .status(auth.status || 401)
            .json({ success: false, error: auth.error || 'Authentication required.' });
          return;
        }
        authenticatedUserId = auth.userId;
        authenticatedEmail = auth.email || null;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const categoryRaw = String(body.category || '').trim();
      if (!VALID_CATEGORIES.has(categoryRaw)) {
        res.status(400).json({
          success: false,
          error: `Invalid category "${categoryRaw}". Allowed categories: ${FEEDBACK_CATEGORIES.join(', ')}.`,
        });
        return;
      }
      const category = categoryRaw as FeedbackCategory;

      const priorityRaw =
        body.priority === undefined || body.priority === null || String(body.priority).trim() === ''
          ? 'Medium'
          : String(body.priority).trim();
      if (!VALID_PRIORITIES.has(priorityRaw)) {
        res.status(400).json({
          success: false,
          error: `Invalid priority "${priorityRaw}". Allowed priorities: ${FEEDBACK_PRIORITIES.join(', ')}.`,
        });
        return;
      }
      const priority = priorityRaw as FeedbackPriority;

      const submissionType = deriveSubmissionType(category, body.submissionType);

      const title = String(body.title ?? body.subject ?? '').trim();
      if (title.length < 3 || title.length > 140 || isMeaninglessSpam(title, 3)) {
        res.status(400).json({
          success: false,
          error: 'Please enter a meaningful subject between 3 and 140 characters.',
        });
        return;
      }

      const description = String(body.description ?? body.message ?? '').trim();
      if (description.length < 10 || description.length > 4000 || isMeaninglessSpam(description, 8)) {
        res.status(400).json({
          success: false,
          error: 'Detailed message must contain meaningful details (10 to 4000 characters).',
        });
        return;
      }

      const screenshotCheck = validateScreenshotDataUrl(
        body.attachmentDataUrl ?? body.attachmentUrl,
        body.attachmentFilename
      );
      if (!screenshotCheck.ok) {
        res.status(400).json({ success: false, error: screenshotCheck.error });
        return;
      }

      const initialStatusRaw = typeof body.status === 'string' ? body.status.trim() : '';
      const initialStatus: FeedbackReportStatus =
        initialStatusRaw === 'Pending' ? 'Pending' : 'Submitted';

      const reproductionSteps = sanitizeOptionalText(body.reproductionSteps, 3000);
      const expectedBehavior = sanitizeOptionalText(body.expectedBehavior, 1500);
      const actualBehavior = sanitizeOptionalText(body.actualBehavior, 1500);
      const deviceInfo = sanitizeDeviceInfo(body.deviceInfo);

      const username =
        typeof body.username === 'string' && body.username.trim()
          ? body.username.trim().slice(0, 60)
          : undefined;

      // If Supabase Auth + PostgREST are configured on the server, persist directly to Supabase public.feedback_submissions
      if (isSupabaseAuthConfigured()) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          if (bearerToken && authenticatedUserId) {
            const insertPayload: Record<string, any> = {
              user_id: authenticatedUserId,
              username: username || null,
              submission_type: submissionType,
              category,
              priority,
              title,
              description,
              reproduction_steps: reproductionSteps,
              expected_behavior: expectedBehavior,
              actual_behavior: actualBehavior,
              device_info: deviceInfo || {},
              status: initialStatus,
              is_public_approved: false,
              duplicate_of_id: null,
              email_status: 'disabled',
            };
            let sbRes = await fetch(`${supabaseUrl}/rest/v1/feedback_submissions`, {
              method: 'POST',
              headers: {
                apikey: anonKey,
                Authorization: `Bearer ${bearerToken}`,
                'Content-Type': 'application/json',
                Prefer: 'return=representation',
              },
              body: JSON.stringify(insertPayload),
            });

            if (!sbRes.ok && initialStatus === 'Pending') {
              const errBody = await sbRes.text().catch(() => '');
              if (errBody.includes('status') || errBody.includes('23514')) {
                insertPayload.status = 'Submitted';
                sbRes = await fetch(`${supabaseUrl}/rest/v1/feedback_submissions`, {
                  method: 'POST',
                  headers: {
                    apikey: anonKey,
                    Authorization: `Bearer ${bearerToken}`,
                    'Content-Type': 'application/json',
                    Prefer: 'return=representation',
                  },
                  body: JSON.stringify(insertPayload),
                });
              } else {
                res.status(sbRes.status >= 400 ? sbRes.status : 500).json({
                  success: false,
                  error: errBody || 'Failed to persist feedback in Supabase feedback_submissions.',
                });
                return;
              }
            }

            if (!sbRes.ok) {
              const errJson = await sbRes.json().catch(() => ({}));
              res.status(sbRes.status >= 400 ? sbRes.status : 500).json({
                success: false,
                error: errJson?.message || errJson?.error || 'Failed to persist feedback in Supabase.',
              });
              return;
            }

            const rows = await sbRes.json().catch(() => []);
            const row = Array.isArray(rows) ? rows[0] : rows;
            if (!row?.id) {
              res.status(500).json({
                success: false,
                error: 'Supabase did not return a saved feedback_submissions record.',
              });
              return;
            }
            const mapped = mapSupabaseRestRow(row, { replies: [] });
            res.status(201).json({
              success: true,
              storageBackend: 'supabase',
              report: mapped,
              ticketNumber: mapped.ticketNumber,
              emailDelivered: false,
              emailStatus: 'disabled',
              emailNotice: `Ticket ${mapped.ticketNumber} saved safely in Supabase with in-app notifications.`,
            });
            return;
          }

          // Unauthenticated guest path in Supabase mode -> call RPC (user_id stored as NULL)
          const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/rpc_submit_feedback_submission`, {
            method: 'POST',
            headers: {
              apikey: anonKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              p_category: category,
              p_title: title,
              p_description: description,
              p_priority: priority,
              p_submission_type: submissionType,
              p_username: username || null,
              p_reproduction_steps: reproductionSteps,
              p_expected_behavior: expectedBehavior,
              p_actual_behavior: actualBehavior,
              p_device_info: deviceInfo || {},
            }),
          });
          const rpcPayload = await rpcRes.json().catch(() => ({}));
          if (!rpcRes.ok || rpcPayload?.success === false || !rpcPayload?.report?.id) {
            res.status(rpcRes.status >= 400 ? rpcRes.status : 500).json({
              success: false,
              error:
                rpcPayload?.error ||
                rpcPayload?.message ||
                'Could not save feedback submission to Supabase.',
            });
            return;
          }
          const mapped = mapSupabaseRestRow(rpcPayload.report, { replies: [] });
          res.status(201).json({
            success: true,
            storageBackend: 'supabase',
            report: mapped,
            ticketNumber: mapped.ticketNumber,
            emailDelivered: false,
            emailStatus: 'disabled',
            emailNotice: `Ticket ${mapped.ticketNumber} saved safely in Supabase.`,
          });
          return;
        } catch (err: any) {
          recordSuperadminRuntimeError({
            source: 'feedback_submit',
            severity: 'error',
            message: err?.message || 'Supabase feedback submission failed.',
            userId: authenticatedUserId,
          });
          res.status(502).json({
            success: false,
            error: err?.message || 'Supabase database request failed.',
          });
          return;
        }
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const rateBucketKey = authenticatedUserId || `guest:${req.ip || 'anonymous'}`;

      const savedStep = await withLock(() => {
        const ledger = readLedger();

        // Rate limit per authenticated user or guest IP
        const prevTimestamps = (ledger.rateBuckets[rateBucketKey] || []).filter(
          ts => nowMs - ts < FEEDBACK_RATE_LIMIT_WINDOW_MS
        );
        if (prevTimestamps.length >= FEEDBACK_RATE_LIMIT_MAX) {
          return {
            ok: false as const,
            status: 429,
            error: `Submission rate limit reached (max ${FEEDBACK_RATE_LIMIT_MAX} reports per 15 minutes). Please wait before submitting again.`,
          };
        }

        // Duplicate submission prevention within 60s
        if (authenticatedUserId) {
          const duplicate = ledger.reports.find(
            r =>
              r.userId === authenticatedUserId &&
              r.category === category &&
              r.title.toLowerCase() === title.toLowerCase() &&
              r.description.toLowerCase() === description.toLowerCase() &&
              nowMs - Date.parse(r.createdAt) < FEEDBACK_DUPLICATE_WINDOW_MS
          );
          if (duplicate) {
            return {
              ok: false as const,
              status: 409,
              error: `Duplicate submission detected (${duplicate.ticketNumber}). Your previous report was already recorded.`,
            };
          }
        }

        const reportId = `fb_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
        const ticketNumber = nextTicketNumber(ledger, nowIso);

        let attachmentPath: string | null = null;
        if (screenshotCheck.buffer && screenshotCheck.ext) {
          attachmentPath = writePrivateAttachment(reportId, screenshotCheck.ext, screenshotCheck.buffer);
        }

        const report: FeedbackReportRecord = {
          id: reportId,
          ticketNumber,
          userId: authenticatedUserId,
          username: username || (authenticatedUserId ? null : 'Guest'),
          userEmail: authenticatedEmail,
          submissionType,
          category,
          priority,
          title,
          description,
          reproductionSteps,
          expectedBehavior,
          actualBehavior,
          deviceInfo,
          attachmentPath,
          attachmentUrl: null, // Generated per response via HMAC signed URL
          attachmentName: screenshotCheck.filename,
          attachmentMime: screenshotCheck.mimeType,
          attachmentSizeBytes: screenshotCheck.buffer ? screenshotCheck.buffer.length : null,
          status: initialStatus,
          adminNotes: null,
          isPublicApproved: false,
          publicApprovedAt: null,
          duplicateOfId: null,
          duplicateOfTicketNumber: null,
          resolvedAt: null,
          resolutionMinutes: null,
          emailStatus: deps.sendEmail || isFeedbackEmailEnabled() ? 'pending' : 'disabled',
          emailError: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const adminNotification: FeedbackAdminNotificationItem = {
          id: `fb_notif_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
          reportId: report.id,
          ticketNumber: report.ticketNumber,
          submissionType,
          category,
          priority,
          title,
          userId: authenticatedUserId || 'guest',
          username: username || (authenticatedUserId ? null : 'Guest'),
          readAt: null,
          createdAt: nowIso,
        };

        if (authenticatedUserId) {
          addDeduplicatedFeedbackNotification(ledger, {
            userId: authenticatedUserId,
            submissionId: report.id,
            ticketNumber: report.ticketNumber,
            eventKey: `fb_submitted:${report.id}`,
            message: `Ticket ${report.ticketNumber} ("${report.title}") was received under ${report.category}.`,
          });
        }

        ledger.reports.unshift(report);
        if (ledger.reports.length > 4000) {
          ledger.reports = ledger.reports.slice(0, 4000);
        }
        ledger.adminNotifications.unshift(adminNotification);
        if (ledger.adminNotifications.length > 1000) {
          ledger.adminNotifications = ledger.adminNotifications.slice(0, 1000);
        }
        prevTimestamps.push(nowMs);
        ledger.rateBuckets[rateBucketKey] = prevTimestamps;

        writeLedger(ledger);
        return { ok: true as const, report, adminNotification };
      });

      if (!savedStep.ok) {
        res.status(savedStep.status).json({ success: false, error: savedStep.error });
        return;
      }

      // Confirmation notification in global LIFEQUEST notification center
      if (deps.onNotifyUser && authenticatedUserId) {
        await deps
          .onNotifyUser({
            userId: authenticatedUserId,
            eventKey: `fb_submitted:${savedStep.report.id}`,
            title: `Ticket Received: ${savedStep.report.ticketNumber}`,
            body: `Your ${category} submission "${title}" has been logged with status ${initialStatus}.`,
            actionTab: 'feedback',
            payload: {
              reportId: savedStep.report.id,
              ticketNumber: savedStep.report.ticketNumber,
              status: initialStatus,
            },
          })
          .catch(() => {});
      }

      // Optional independent in-app notifications hook if provided
      const adminUserIdsRaw = String(process.env.LIFEQUEST_ADMIN_USER_IDS || '').trim();
      if (adminUserIdsRaw && deps.onNotifyAdminUser) {
        const adminIds = adminUserIdsRaw
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
        for (const adminUid of adminIds) {
          await deps
            .onNotifyAdminUser({
              userId: adminUid,
              eventKey: `fb_arrival:${savedStep.report.id}:${adminUid}`,
              title: `[${savedStep.report.ticketNumber}] ${category}: ${title}`,
              body: `Priority ${priority} submitted by ${username || authenticatedUserId || 'Guest'}.`,
              actionTab: 'feedback',
              payload: {
                reportId: savedStep.report.id,
                ticketNumber: savedStep.report.ticketNumber,
                category,
                priority,
              },
            })
            .catch(() => {});
        }
      }

      // Email dispatch is disabled by default for free in-app operation; only run when opted-in
      let dispatchRes: FeedbackEmailDispatchResult;
      if (deps.sendEmail || isFeedbackEmailEnabled()) {
        const attachmentObj =
          screenshotCheck.buffer && screenshotCheck.mimeType && screenshotCheck.filename
            ? {
                filename: screenshotCheck.filename,
                content: screenshotCheck.buffer,
                contentType: screenshotCheck.mimeType,
              }
            : null;
        const emailPayload = buildEmailPayload(savedStep.report, attachmentObj);
        const dispatcher = deps.sendEmail || defaultSendFeedbackEmail;
        try {
          dispatchRes = await dispatcher(emailPayload);
        } catch (err: any) {
          dispatchRes = {
            delivered: false,
            status: 'failed',
            error: String(err?.message || 'Unexpected email dispatch error.').slice(0, 220),
          };
        }
      } else {
        dispatchRes = {
          delivered: false,
          status: 'disabled',
        };
      }

      const finalReport = await withLock(() => {
        const ledger = readLedger();
        const target = ledger.reports.find(r => r.id === savedStep.report.id);
        const nextEmailError =
          dispatchRes.status === 'disabled'
            ? null
            : dispatchRes.delivered
            ? null
            : dispatchRes.error || 'Delivery failed';
        if (target) {
          target.emailStatus = dispatchRes.status;
          target.emailError = nextEmailError;
          writeLedger(ledger);
          return sanitizeReportForPlayer(target, ledger);
        }
        return sanitizeReportForPlayer(
          {
            ...savedStep.report,
            emailStatus: dispatchRes.status,
            emailError: nextEmailError,
          },
          ledger
        );
      });

      res.status(201).json({
        success: true,
        storageBackend: 'local_ledger',
        report: finalReport,
        ticketNumber: finalReport.ticketNumber,
        emailDelivered: dispatchRes.delivered,
        emailStatus: dispatchRes.status,
        ...(isFeedbackEmailEnabled() ? { emailRecipient: FEEDBACK_RECIPIENT_EMAIL } : {}),
        emailNotice: dispatchRes.delivered
          ? `Ticket ${finalReport.ticketNumber} saved and notification dispatched.`
          : `Ticket ${finalReport.ticketNumber} saved safely in your Feedback Centre with in-app notifications.`,
      });
    });

    // 2. Authenticated User View Own Submission History (strict ownership isolation)
    app.get('/api/feedback/my', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req, {
        expectedOwnerId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
      });
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const categoryFilter = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const priorityFilter = typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const bearerToken = extractBearerToken(req);
      if (isSupabaseAuthConfigured() && bearerToken) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const params = new URLSearchParams({
            select:
              'id,ticket_number,user_id,submission_type,category,priority,title,description,reproduction_steps,expected_behavior,actual_behavior,device_info,attachment_name,attachment_mime,attachment_size_bytes,status,is_public_approved,public_approved_at,duplicate_of_id,resolved_at,email_status,email_error,created_at,updated_at',
            user_id: `eq.${auth.userId}`,
            order: 'created_at.desc',
          });
          if (statusFilter) params.set('status', `eq.${statusFilter}`);
          if (categoryFilter) params.set('category', `eq.${categoryFilter}`);
          if (priorityFilter) params.set('priority', `eq.${priorityFilter}`);

          const sbRes = await fetch(`${supabaseUrl}/rest/v1/feedback_submissions?${params.toString()}`, {
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${bearerToken}`,
            },
          });
          if (!sbRes.ok) {
            const errJson = await sbRes.json().catch(() => ({}));
            res.status(sbRes.status).json({
              success: false,
              error: errJson?.message || 'Could not load your feedback history from Supabase.',
            });
            return;
          }
          const rawRows: any[] = await sbRes.json().catch(() => []);
          const filtered = rawRows
            .filter(r =>
              q
                ? `${r.ticket_number} ${r.title} ${r.category} ${r.description}`
                    .toLowerCase()
                    .includes(q)
                : true
            )
            .map(r => mapSupabaseRestRow(r, { includeAdminNotes: false, replies: [] }));
          res.json({ success: true, reports: filtered });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase fetch failed.' });
          return;
        }
      }

      const reports = await withLock(() => {
        const ledger = readLedger();
        return ledger.reports
          .filter(r => Boolean(r.userId) && r.userId === auth.userId)
          .filter(r => {
            if (statusFilter && r.status !== statusFilter) return false;
            if (categoryFilter && r.category !== categoryFilter) return false;
            if (priorityFilter && r.priority !== priorityFilter) return false;
            if (q) {
              const hay = `${r.ticketNumber} ${r.title} ${r.category} ${r.description}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
          .map(r => sanitizeReportForPlayer(r, ledger));
      });

      res.json({ success: true, reports });
    });

    // 3. Player Feedback Notifications List & Mark Read
    app.get('/api/feedback/notifications', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const payload = await withLock(() => {
        const ledger = readLedger();
        const items = ledger.feedbackNotifications
          .filter(n => n.userId === auth.userId)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        return {
          success: true,
          notifications: items,
          unreadCount: items.filter(n => !n.isRead).length,
        };
      });

      res.json(payload);
    });

    app.post('/api/feedback/notifications/read', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const notificationId = String(req.body?.notificationId || '').trim();
      const markAll = Boolean(req.body?.markAll);

      const payload = await withLock(() => {
        const ledger = readLedger();
        let updatedCount = 0;
        for (const item of ledger.feedbackNotifications) {
          if (item.userId !== auth.userId || item.isRead) continue;
          if (markAll || (notificationId && item.id === notificationId)) {
            item.isRead = true;
            updatedCount += 1;
          }
        }
        if (updatedCount > 0) writeLedger(ledger);
        const unreadCount = ledger.feedbackNotifications.filter(
          n => n.userId === auth.userId && !n.isRead
        ).length;
        return { success: true, updatedCount, unreadCount };
      });

      res.json(payload);
    });

    // 4. Community Feature Requests (ONLY admin-approved Feature Request items; zero private leakage)
    app.get('/api/feedback/suggestions', async (req: Request, res: Response) => {
      const viewerId = await resolveOptionalViewerId(req);
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';

      const suggestions = await withLock(() => {
        const ledger = readLedger();
        const approved = ledger.reports.filter(
          r => r.category === 'Feature Request' && r.isPublicApproved === true
        );
        const mapped: PublicFeatureSuggestion[] = approved
          .filter(r => {
            if (statusFilter && r.status !== statusFilter) return false;
            if (q) {
              const hay = `${r.ticketNumber} ${r.title} ${r.description}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .map(r => {
            const voters = ledger.votes[r.id] || [];
            return {
              id: r.id,
              ticketNumber: r.ticketNumber,
              title: r.title,
              description: r.description,
              priority: r.priority,
              status: r.status,
              authorName: r.username || 'Champion',
              voteCount: voters.length,
              viewerHasVoted: Boolean(viewerId && voters.includes(viewerId)),
              createdAt: r.createdAt,
              updatedAt: r.updatedAt,
            };
          })
          .sort((a, b) => {
            if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
            return Date.parse(b.createdAt) - Date.parse(a.createdAt);
          });
        return mapped;
      });

      res.json({ success: true, suggestions });
    });

    // 5. Toggle Upvote on an Admin-Approved Feature Request (1 vote per user)
    app.post('/api/feedback/suggestions/:id/vote', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required to vote.' });
        return;
      }

      const suggestionId = String(req.params.id || '').trim();
      if (!suggestionId) {
        res.status(400).json({ success: false, error: 'Missing suggestion ID.' });
        return;
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const target = ledger.reports.find(r => r.id === suggestionId);
        if (!target || target.category !== 'Feature Request' || !target.isPublicApproved) {
          return {
            status: 404,
            payload: {
              success: false,
              error: 'Approved feature suggestion not found.',
            },
          };
        }

        const currentVotes = new Set<string>(ledger.votes[suggestionId] || []);
        let viewerHasVoted: boolean;
        if (currentVotes.has(auth.userId!)) {
          currentVotes.delete(auth.userId!);
          viewerHasVoted = false;
        } else {
          currentVotes.add(auth.userId!);
          viewerHasVoted = true;
        }
        ledger.votes[suggestionId] = Array.from(currentVotes);
        writeLedger(ledger);
        return {
          status: 200,
          payload: {
            success: true,
            suggestionId,
            voteCount: ledger.votes[suggestionId].length,
            viewerHasVoted,
          },
        };
      });

      res.status(result.status).json(result.payload);
    });

    // 6. Private Signed / Authorized Attachment Retrieval (blocks public enumeration)
    app.get('/api/feedback/attachment/:id', async (req: Request, res: Response) => {
      const reportId = String(req.params.id || '').trim();
      if (!reportId) {
        res.status(400).json({ success: false, error: 'Invalid attachment reference.' });
        return;
      }

      const hasSignedQuery =
        typeof req.query.exp === 'string' || typeof req.query.sig === 'string';
      const signedValid = hasSignedQuery
        ? verifyAttachmentSignature(reportId, req.query.exp, req.query.sig)
        : false;

      if (hasSignedQuery && !signedValid) {
        res.status(403).json({
          success: false,
          error: 'Attachment link signature is invalid or expired.',
        });
        return;
      }

      let authorizedCallerId: string | null = null;
      let callerIsAdmin = false;

      if (!signedValid) {
        const admin = await resolveVerifiedAdmin(req);
        if (admin.ok) {
          callerIsAdmin = true;
        } else {
          const caller = await resolveVerifiedCaller(req);
          if (!caller.ok || !caller.userId) {
            res.status(caller.status || 401).json({
              success: false,
              error: 'Authentication or a valid signed URL is required to access attachments.',
            });
            return;
          }
          authorizedCallerId = caller.userId;
        }
      }

      const lookup = await withLock(() => {
        const ledger = readLedger();
        return ledger.reports.find(r => r.id === reportId) || null;
      });

      if (!lookup) {
        res.status(404).json({ success: false, error: 'Attachment record not found.' });
        return;
      }

      if (!signedValid && !callerIsAdmin && lookup.userId !== authorizedCallerId) {
        res.status(403).json({
          success: false,
          error: 'Forbidden: you do not have permission to view this attachment.',
        });
        return;
      }

      if (lookup.attachmentPath) {
        const buf = readPrivateAttachmentBuffer(lookup.attachmentPath);
        if (buf) {
          res.setHeader('Content-Type', lookup.attachmentMime || 'application/octet-stream');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'private, max-age=300');
          res.setHeader(
            'Content-Disposition',
            `inline; filename="${sanitizeFilename(lookup.attachmentName, 'png')}"`
          );
          res.send(buf);
          return;
        }
      }

      // Fallback for legacy inline base64 attachments migrated into ledger
      if (lookup.attachmentUrl && lookup.attachmentUrl.startsWith('data:image/')) {
        const parsed = validateScreenshotDataUrl(lookup.attachmentUrl, lookup.attachmentName);
        if (parsed.ok && parsed.buffer && parsed.mimeType) {
          res.setHeader('Content-Type', parsed.mimeType);
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'private, max-age=300');
          res.send(parsed.buffer);
          return;
        }
      }

      res.status(404).json({ success: false, error: 'Attachment file is not available.' });
    });

    // 7. Admin: View All Reports, Filters & Resolution Metrics
    app.get('/api/feedback/admin/list', async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        await sendAdminAuthorizationFailure(req, res);
        return;
      }

      const typeFilter =
        typeof req.query.submissionType === 'string' ? req.query.submissionType.trim() : '';
      const categoryFilter =
        typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const priorityFilter =
        typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const bearerToken = extractBearerToken(req);
      if (isSupabaseAuthConfigured() && bearerToken) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const [listRes, statsRes] = await Promise.all([
            fetch(`${supabaseUrl}/rest/v1/rpc/rpc_list_admin_feedback_submissions`, {
              method: 'POST',
              headers: {
                apikey: anonKey,
                Authorization: `Bearer ${bearerToken}`,
                'Content-Type': 'application/json',
              },
              body: '{}',
            }),
            fetch(`${supabaseUrl}/rest/v1/rpc/rpc_get_feedback_admin_stats`, {
              method: 'POST',
              headers: {
                apikey: anonKey,
                Authorization: `Bearer ${bearerToken}`,
                'Content-Type': 'application/json',
              },
              body: '{}',
            }),
          ]);
          if (!listRes.ok) {
            const errJson = await listRes.json().catch(() => ({}));
            res.status(listRes.status).json({
              success: false,
              error: errJson?.message || 'Unable to load Supabase admin feedback list.',
            });
            return;
          }
          const rawRows: any[] = await listRes.json().catch(() => []);
          const allMapped = rawRows.map(r => mapSupabaseRestRow(r, { includeAdminNotes: true, replies: [] }));
          const filtered = allMapped.filter(r => {
            if (typeFilter && r.submissionType !== typeFilter) return false;
            if (categoryFilter && r.category !== categoryFilter) return false;
            if (priorityFilter && r.priority !== priorityFilter) return false;
            if (statusFilter && r.status !== statusFilter) return false;
            if (q) {
              const hay = `${r.ticketNumber} ${r.title} ${r.category} ${r.username || ''} ${r.userId || ''} ${r.description}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });
          const stats = statsRes.ok
            ? await statsRes.json().catch(() => computeAdminStats(allMapped))
            : computeAdminStats(allMapped);
          res.json({
            success: true,
            reports: filtered,
            stats,
            unreadNotificationsCount: 0,
            emailConfigured: isFeedbackEmailEnabled(),
          });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase admin fetch failed.' });
          return;
        }
      }

      const payload = await withLock(() => {
        const ledger = readLedger();
        const stats = computeAdminStats(ledger.reports);
        const filtered = ledger.reports
          .filter(r => {
            if (typeFilter && r.submissionType !== typeFilter) return false;
            if (categoryFilter && r.category !== categoryFilter) return false;
            if (priorityFilter && r.priority !== priorityFilter) return false;
            if (statusFilter && r.status !== statusFilter) return false;
            if (q) {
              const hay = `${r.ticketNumber} ${r.title} ${r.category} ${r.username || ''} ${r.userId || ''} ${r.description}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
          .map(r => serializeReportForAdmin(r, ledger));

        const unreadNotificationsCount = ledger.adminNotifications.filter(n => !n.readAt).length;
        return {
          success: true,
          reports: filtered,
          stats,
          unreadNotificationsCount,
          emailConfigured: isFeedbackEmailEnabled(),
          ...(isFeedbackEmailEnabled() ? { recipientEmail: FEEDBACK_RECIPIENT_EMAIL } : {}),
        };
      });

      res.json(payload);
    });

    // 8. Admin: Update Status, Priority, Approval, Duplicate Link, Resolution Time & Notes
    const handleAdminUpdate = async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        await sendAdminAuthorizationFailure(req, res);
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const reportId = String(body.reportId || '').trim();
      if (!reportId) {
        res.status(400).json({ success: false, error: 'reportId is required.' });
        return;
      }

      const nextStatusRaw =
        body.status !== undefined && body.status !== null
          ? String(body.status).trim()
          : undefined;
      if (nextStatusRaw !== undefined && !VALID_STATUSES.has(nextStatusRaw)) {
        res.status(400).json({
          success: false,
          error: `Invalid status "${nextStatusRaw}". Allowed statuses: ${FEEDBACK_STATUSES.join(', ')}.`,
        });
        return;
      }

      const nextPriorityRaw =
        body.priority !== undefined && body.priority !== null
          ? String(body.priority).trim()
          : undefined;
      if (nextPriorityRaw !== undefined && !VALID_PRIORITIES.has(nextPriorityRaw)) {
        res.status(400).json({
          success: false,
          error: `Invalid priority "${nextPriorityRaw}". Allowed priorities: ${FEEDBACK_PRIORITIES.join(', ')}.`,
        });
        return;
      }

      const adminNotesRaw =
        body.adminNotes === undefined
          ? undefined
          : body.adminNotes === null
          ? null
          : String(body.adminNotes).trim().slice(0, 2000);

      const hasApprovalField = typeof body.isPublicApproved === 'boolean';
      const hasDuplicateField = body.duplicateOfId !== undefined;
      const duplicateOfIdRaw =
        body.duplicateOfId === null || String(body.duplicateOfId || '').trim() === ''
          ? null
          : String(body.duplicateOfId).trim();

      const bearerToken = extractBearerToken(req);
      if (isSupabaseAuthConfigured() && bearerToken) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/rpc_admin_update_feedback_submission`, {
            method: 'POST',
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${bearerToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              p_report_id: reportId,
              p_status: nextStatusRaw ?? null,
              p_priority: nextPriorityRaw ?? null,
              p_is_public_approved: hasApprovalField ? Boolean(body.isPublicApproved) : null,
              p_duplicate_of: duplicateOfIdRaw,
              p_clear_duplicate: hasDuplicateField && duplicateOfIdRaw === null,
              p_admin_notes: adminNotesRaw ?? null,
              p_update_admin_notes: adminNotesRaw !== undefined,
            }),
          });
          const payload = await rpcRes.json().catch(() => ({}));
          if (!rpcRes.ok || payload?.success === false || !payload?.report) {
            res.status(rpcRes.status >= 400 ? rpcRes.status : 400).json({
              success: false,
              error: payload?.error || payload?.message || 'Could not update Supabase submission.',
            });
            return;
          }
          res.json({
            success: true,
            report: mapSupabaseRestRow(payload.report, { includeAdminNotes: true }),
          });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase update failed.' });
          return;
        }
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const report = ledger.reports.find(r => r.id === reportId);
        if (!report) {
          return {
            status: 404,
            payload: { success: false, error: 'Feedback submission not found.' },
          };
        }

        const previousStatus = report.status;
        const previousApproved = report.isPublicApproved;
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();

        if (nextStatusRaw) {
          const nextStatus = nextStatusRaw as FeedbackReportStatus;
          report.status = nextStatus;
          const isTerminalResolved = nextStatus === 'Resolved' || nextStatus === 'Closed';
          const wasTerminalResolved =
            previousStatus === 'Resolved' || previousStatus === 'Closed';
          if (isTerminalResolved && !wasTerminalResolved) {
            report.resolvedAt = nowIso;
            const createdMs = Date.parse(report.createdAt);
            report.resolutionMinutes = Number.isFinite(createdMs)
              ? Math.max(0, Math.round((nowMs - createdMs) / 60000))
              : 0;
          } else if (!isTerminalResolved && wasTerminalResolved) {
            // Reopened
            report.resolvedAt = null;
            report.resolutionMinutes = null;
          }
        }

        if (nextPriorityRaw) {
          report.priority = nextPriorityRaw as FeedbackPriority;
        }

        if (adminNotesRaw !== undefined) {
          report.adminNotes = adminNotesRaw || null;
        }

        if (hasApprovalField) {
          if (body.isPublicApproved && report.category !== 'Feature Request') {
            return {
              status: 400,
              payload: {
                success: false,
                error: 'Only Feature Request submissions can be approved for Community Suggestions.',
              },
            };
          }
          report.isPublicApproved = Boolean(body.isPublicApproved);
          report.publicApprovedAt = report.isPublicApproved
            ? report.publicApprovedAt || nowIso
            : null;
        }

        if (hasDuplicateField) {
          if (duplicateOfIdRaw === null) {
            report.duplicateOfId = null;
            report.duplicateOfTicketNumber = null;
          } else {
            if (duplicateOfIdRaw === report.id) {
              return {
                status: 400,
                payload: { success: false, error: 'A report cannot be marked duplicate of itself.' },
              };
            }
            const targetDup = ledger.reports.find(
              r => r.id === duplicateOfIdRaw || r.ticketNumber.toLowerCase() === duplicateOfIdRaw.toLowerCase()
            );
            if (!targetDup) {
              return {
                status: 404,
                payload: { success: false, error: 'Target duplicate ticket not found.' },
              };
            }
            report.duplicateOfId = targetDup.id;
            report.duplicateOfTicketNumber = targetDup.ticketNumber;
          }
        }

        report.updatedAt = nowIso;

        const emittedEvents: Array<{ eventKey: string; title: string; body: string }> = [];

        if (report.userId && nextStatusRaw && previousStatus !== report.status) {
          const eventKey = `fb_status:${report.id}:${report.status}:${nowMs}`;
          const message = `Ticket ${report.ticketNumber} ("${report.title}") moved to ${report.status}.`;
          addDeduplicatedFeedbackNotification(ledger, {
            userId: report.userId,
            submissionId: report.id,
            ticketNumber: report.ticketNumber,
            eventKey,
            message,
          });
          emittedEvents.push({
            eventKey,
            title: `Ticket ${report.ticketNumber}: ${report.status}`,
            body: message,
          });
        }

        if (report.userId && !previousApproved && report.isPublicApproved) {
          const eventKey = `fb_approved:${report.id}`;
          const message = `Your Feature Request ${report.ticketNumber} ("${report.title}") was approved for Community Voting!`;
          const inserted = addDeduplicatedFeedbackNotification(ledger, {
            userId: report.userId,
            submissionId: report.id,
            ticketNumber: report.ticketNumber,
            eventKey,
            message,
          });
          if (inserted) {
            emittedEvents.push({
              eventKey,
              title: `Feature Request Approved: ${report.ticketNumber}`,
              body: message,
            });
          }
        }

        writeLedger(ledger);
        return {
          status: 200,
          report: serializeReportForAdmin(report, ledger),
          stats: computeAdminStats(ledger.reports),
          emittedEvents,
          payload: {
            success: true,
            report: serializeReportForAdmin(report, ledger),
            stats: computeAdminStats(ledger.reports),
          },
        };
      });

      if (result.status !== 200 || !('report' in result) || !result.report) {
        res.status(result.status).json(result.payload);
        return;
      }

      if (deps.onNotifyUser && result.report.userId && result.emittedEvents.length > 0) {
        for (const ev of result.emittedEvents) {
          await deps
            .onNotifyUser({
              userId: result.report.userId,
              eventKey: ev.eventKey,
              title: ev.title,
              body: ev.body,
              actionTab: 'feedback',
              payload: {
                reportId: result.report.id,
                ticketNumber: result.report.ticketNumber,
                status: result.report.status,
              },
            })
            .catch(() => {});
        }
      }

      res.json(result.payload);
    };

    app.patch('/api/feedback/admin/update', handleAdminUpdate);
    app.patch('/api/feedback/admin/status', handleAdminUpdate);

    // 9. Admin: Post Public Reply OR Internal Admin Note
    app.post('/api/feedback/admin/reply', async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        await sendAdminAuthorizationFailure(req, res);
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const reportId = String(body.reportId || body.submissionId || '').trim();
      const message = String(body.message || '').trim();
      const isInternal = Boolean(body.isInternal);
      const senderName =
        typeof body.senderName === 'string' && body.senderName.trim()
          ? body.senderName.trim().slice(0, 60)
          : admin.email || 'LIFEQUEST Moderator';

      if (!reportId || message.length < 1 || message.length > 3000) {
        res.status(400).json({
          success: false,
          error: 'reportId and a reply message (1 to 3000 characters) are required.',
        });
        return;
      }

      const bearerToken = extractBearerToken(req);
      if (isSupabaseAuthConfigured() && bearerToken && admin.userId) {
        const { supabaseUrl, anonKey } = getSupabaseEnv();
        try {
          const sbRes = await fetch(`${supabaseUrl}/rest/v1/feedback_replies`, {
            method: 'POST',
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${bearerToken}`,
              'Content-Type': 'application/json',
              Prefer: 'return=representation',
            },
            body: JSON.stringify({
              submission_id: reportId,
              sender_id: admin.userId,
              sender_role: 'admin',
              message,
              is_internal: isInternal,
            }),
          });
          if (!sbRes.ok) {
            const errJson = await sbRes.json().catch(() => ({}));
            res.status(sbRes.status).json({
              success: false,
              error: errJson?.message || 'Could not post Supabase reply.',
            });
            return;
          }
          const rows = await sbRes.json().catch(() => []);
          const row = Array.isArray(rows) ? rows[0] : rows;
          res.status(201).json({
            success: true,
            reply: {
              id: String(row.id),
              submissionId: String(row.submission_id),
              senderId: String(row.sender_id),
              senderName,
              senderRole: 'admin',
              message: String(row.message),
              isInternal: Boolean(row.is_internal),
              createdAt: String(row.created_at),
            },
          });
          return;
        } catch (err: any) {
          res.status(502).json({ success: false, error: err?.message || 'Supabase reply failed.' });
          return;
        }
      }

      const step = await withLock(() => {
        const ledger = readLedger();
        const report = ledger.reports.find(r => r.id === reportId);
        if (!report) {
          return {
            status: 404,
            payload: { success: false, error: 'Feedback submission not found.' },
          };
        }

        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const reply: FeedbackReplyRecord = {
          id: `fbr_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
          submissionId: report.id,
          senderId: admin.userId || 'admin',
          senderName,
          senderRole: 'admin',
          message,
          isInternal,
          createdAt: nowIso,
        };

        ledger.replies.push(reply);
        report.updatedAt = nowIso;

        // Only public replies trigger player notifications (NEVER leak internal notes)
        let notifEvent: { eventKey: string; title: string; body: string } | null = null;
        if (!isInternal && report.userId) {
          const eventKey = `fb_reply:${reply.id}`;
          const notifBody = `Admin replied on ${report.ticketNumber} ("${report.title}"): ${message.slice(0, 140)}`;
          addDeduplicatedFeedbackNotification(ledger, {
            userId: report.userId,
            submissionId: report.id,
            ticketNumber: report.ticketNumber,
            eventKey,
            message: notifBody,
          });
          notifEvent = {
            eventKey,
            title: `New Reply on ${report.ticketNumber}`,
            body: notifBody,
          };
        }

        writeLedger(ledger);
        return {
          status: 201,
          reply,
          report: serializeReportForAdmin(report, ledger),
          notifEvent,
          payload: {
            success: true,
            reply,
            report: serializeReportForAdmin(report, ledger),
          },
        };
      });

      if (step.status !== 201 || !('report' in step) || !step.report) {
        res.status(step.status).json(step.payload);
        return;
      }

      if (deps.onNotifyUser && step.report.userId && step.notifEvent) {
        await deps
          .onNotifyUser({
            userId: step.report.userId,
            eventKey: step.notifEvent.eventKey,
            title: step.notifEvent.title,
            body: step.notifEvent.body,
            actionTab: 'feedback',
            payload: {
              reportId: step.report.id,
              ticketNumber: step.report.ticketNumber,
              replyId: step.reply.id,
            },
          })
          .catch(() => {});
      }

      res.status(201).json(step.payload);
    });

    // 10. Admin: List Admin Notifications (Read / Unread)
    app.get('/api/feedback/admin/notifications', async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        await sendAdminAuthorizationFailure(req, res);
        return;
      }

      const payload = await withLock(() => {
        const ledger = readLedger();
        const notifications = [...ledger.adminNotifications].sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
        );
        return {
          success: true,
          notifications,
          unreadCount: notifications.filter(n => !n.readAt).length,
        };
      });

      res.json(payload);
    });

    // 11. Admin: Mark Admin Notification(s) Read
    app.post('/api/feedback/admin/notifications/read', async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        await sendAdminAuthorizationFailure(req, res);
        return;
      }

      const notificationId = String(req.body?.notificationId || '').trim();
      const markAll = Boolean(req.body?.markAll);

      const payload = await withLock(() => {
        const ledger = readLedger();
        const nowIso = new Date().toISOString();
        let updatedCount = 0;
        for (const item of ledger.adminNotifications) {
          if (item.readAt) continue;
          if (markAll || (notificationId && item.id === notificationId)) {
            item.readAt = nowIso;
            updatedCount += 1;
          }
        }
        if (updatedCount > 0) writeLedger(ledger);
        return {
          success: true,
          updatedCount,
          unreadCount: ledger.adminNotifications.filter(n => !n.readAt).length,
        };
      });

      res.json(payload);
    });
  };

  return { registerRoutes };
}
