import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import nodemailer from 'nodemailer';
import { resolveVerifiedAdmin, resolveVerifiedCaller } from './authGuard.ts';
import type {
  FeedbackAdminNotificationItem,
  FeedbackReportRecord,
  FeedbackReportStatus,
  FeedbackSubmissionType,
} from '../src/types/game.ts';

export const FEEDBACK_RECIPIENT_EMAIL = 'Darkforgestudio@gmail.com';
export const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024; // 2 MB
export const FEEDBACK_RATE_LIMIT_MAX = 5;
export const FEEDBACK_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const FEEDBACK_DUPLICATE_WINDOW_MS = 60 * 1000;

export const GENERAL_FEEDBACK_CATEGORIES = [
  'Suggestions',
  'Feature requests',
  'Improvement ideas',
  'General comments',
] as const;

export const BUG_REPORT_CATEGORIES = [
  'Gameplay bugs',
  'Incorrect XP or rewards',
  'Dungeon issues',
  'AI Vision problems',
  'Login and account problems',
  'UI/UX problems',
  'Other technical issues',
] as const;

export const FEEDBACK_STATUSES: readonly FeedbackReportStatus[] = [
  'New',
  'Under Review',
  'In Progress',
  'Resolved',
  'Closed',
];

const VALID_GENERAL_CATS = new Set<string>(GENERAL_FEEDBACK_CATEGORIES);
const VALID_BUG_CATS = new Set<string>(BUG_REPORT_CATEGORIES);
const VALID_STATUSES = new Set<string>(FEEDBACK_STATUSES);

interface FeedbackLedgerFile {
  reports: FeedbackReportRecord[];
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
  status: 'sent' | 'failed' | 'not_configured';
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
  const base = String(raw || `screenshot.${fallbackExt}`)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 64);
  if (!base) return `screenshot.${fallbackExt}`;
  return base;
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
  | { ok: true; dataUrl: string | null; buffer: Buffer | null; mimeType: string | null; filename: string | null }
  | { ok: false; error: string } {
  if (rawUrl === undefined || rawUrl === null || String(rawUrl).trim() === '') {
    return { ok: true, dataUrl: null, buffer: null, mimeType: null, filename: null };
  }

  const trimmed = String(rawUrl).trim();
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Invalid screenshot format. Only PNG, JPEG, or WebP images up to 2 MB are supported.',
    };
  }

  const declaredMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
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
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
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
  };
}

export function isFeedbackEmailConfigured(): boolean {
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  return Boolean((smtpHost && smtpUser && smtpPass) || resendKey);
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
  let queue: Promise<void> = Promise.resolve();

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

  const readLedger = (): FeedbackLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return {
            reports: Array.isArray(parsed.reports) ? parsed.reports : [],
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
    return { reports: [], adminNotifications: [], rateBuckets: {} };
  };

  const writeLedger = (data: FeedbackLedgerFile) => {
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(data, null, 2), 'utf8');
  };

  const sendAdminAuthorizationFailure = (req: Request, res: Response) => {
    const hasAttemptedCred =
      Boolean(String(req.headers['x-lifequest-admin-key'] || '').trim()) ||
      Boolean(String(req.headers['authorization'] || '').trim());
    if (!hasAttemptedCred) {
      res.status(401).json({
        success: false,
        error: 'Admin authorization required. Provide an admin key or authorized admin session.',
      });
      return;
    }
    res.status(403).json({
      success: false,
      error: 'Forbidden: caller does not hold admin permissions for Feedback & Bug Reports.',
    });
  };

  const buildEmailPayload = (
    report: FeedbackReportRecord,
    attachment: { filename: string; content: Buffer; contentType: string } | null
  ): FeedbackEmailDispatchPayload => {
    const typeLabel = report.submissionType === 'bug_report' ? 'Bug Report' : 'General Feedback';
    const subject = sanitizeHeaderLine(
      `[LIFEQUEST ${typeLabel}] ${report.category}: ${report.title}`
    );

    const attachmentSummary = attachment
      ? `Attached screenshot (${attachment.filename}, ${Math.round(attachment.content.length / 1024)} KB, ${attachment.contentType})`
      : report.attachmentUrl
      ? 'Screenshot attached in report record'
      : 'None';

    const text = [
      `LIFEQUEST FEEDBACK & BUG REPORT NOTIFICATION`,
      `--------------------------------------------------`,
      `Submission ID : ${report.id}`,
      `Type          : ${typeLabel}`,
      `Category      : ${report.category}`,
      `Title         : ${report.title}`,
      `Timestamp     : ${report.createdAt}`,
      `User ID       : ${report.userId}`,
      ...(report.username ? [`Username      : ${report.username}`] : []),
      ...(report.userEmail ? [`User Email    : ${report.userEmail}`] : []),
      `Status        : ${report.status}`,
      `Attachment    : ${attachmentSummary}`,
      ``,
      `Description:`,
      report.description,
    ].join('\n');

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;background:#070B18;color:#E2E8F0;padding:24px;border-radius:12px;border:1px solid #1E3A63;max-width:640px;">
        <h2 style="margin:0 0 12px;color:#38D9F5;">LIFEQUEST ${escapeHtml(typeLabel)}</h2>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <tr><td style="padding:4px 8px;color:#94A8C7;">Submission ID</td><td style="padding:4px 8px;font-family:monospace;">${escapeHtml(report.id)}</td></tr>
          <tr><td style="padding:4px 8px;color:#94A8C7;">Category</td><td style="padding:4px 8px;">${escapeHtml(report.category)}</td></tr>
          <tr><td style="padding:4px 8px;color:#94A8C7;">Title</td><td style="padding:4px 8px;font-weight:bold;color:#FFFFFF;">${escapeHtml(report.title)}</td></tr>
          <tr><td style="padding:4px 8px;color:#94A8C7;">User ID</td><td style="padding:4px 8px;font-family:monospace;">${escapeHtml(report.userId)}</td></tr>
          ${report.username ? `<tr><td style="padding:4px 8px;color:#94A8C7;">Champion</td><td style="padding:4px 8px;">${escapeHtml(report.username)}</td></tr>` : ''}
          <tr><td style="padding:4px 8px;color:#94A8C7;">Timestamp</td><td style="padding:4px 8px;">${escapeHtml(report.createdAt)}</td></tr>
          <tr><td style="padding:4px 8px;color:#94A8C7;">Attachment</td><td style="padding:4px 8px;">${escapeHtml(attachmentSummary)}</td></tr>
        </table>
        <div style="background:#0A1326;border:1px solid #1E3A63;border-radius:8px;padding:12px;">
          <div style="font-size:11px;text-transform:uppercase;color:#94A8C7;margin-bottom:6px;">Description</div>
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

  const registerRoutes = (app: Express) => {
    // 1. Authenticated User Submit Feedback or Bug Report
    app.post('/api/feedback/submit', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const submissionType = String(body.submissionType || '').trim() as FeedbackSubmissionType;
      if (submissionType !== 'general_feedback' && submissionType !== 'bug_report') {
        res.status(400).json({
          success: false,
          error: 'Invalid submission type. Choose General Feedback or Bug Report.',
        });
        return;
      }

      const category = String(body.category || '').trim();
      const validCats =
        submissionType === 'general_feedback' ? VALID_GENERAL_CATS : VALID_BUG_CATS;
      if (!validCats.has(category)) {
        res.status(400).json({
          success: false,
          error: `Invalid category "${category}" for ${
            submissionType === 'general_feedback' ? 'General Feedback' : 'Bug Report'
          }.`,
        });
        return;
      }

      const title = String(body.title || '').trim();
      if (title.length < 3 || title.length > 140) {
        res.status(400).json({
          success: false,
          error: 'Title must be between 3 and 140 characters.',
        });
        return;
      }

      const description = String(body.description || '').trim();
      if (description.length < 10 || description.length > 4000) {
        res.status(400).json({
          success: false,
          error: 'Detailed description must be between 10 and 4000 characters.',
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

      const username =
        typeof body.username === 'string' && body.username.trim()
          ? body.username.trim().slice(0, 60)
          : undefined;
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const savedStep = await withLock(() => {
        const ledger = readLedger();

        // Rate limit per authenticated user
        const prevTimestamps = (ledger.rateBuckets[auth.userId!] || []).filter(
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
        const duplicate = ledger.reports.find(
          r =>
            r.userId === auth.userId &&
            r.submissionType === submissionType &&
            r.title.toLowerCase() === title.toLowerCase() &&
            r.description.toLowerCase() === description.toLowerCase() &&
            nowMs - Date.parse(r.createdAt) < FEEDBACK_DUPLICATE_WINDOW_MS
        );
        if (duplicate) {
          return {
            ok: false as const,
            status: 409,
            error: 'Duplicate submission detected. Your previous report was already recorded.',
          };
        }

        const report: FeedbackReportRecord = {
          id: `fb_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
          userId: auth.userId!,
          username,
          userEmail: auth.email,
          submissionType,
          category,
          title,
          description,
          attachmentUrl: screenshotCheck.dataUrl,
          attachmentName: screenshotCheck.filename,
          attachmentMime: screenshotCheck.mimeType,
          attachmentSizeBytes: screenshotCheck.buffer ? screenshotCheck.buffer.length : null,
          status: 'New',
          adminNotes: null,
          emailStatus: 'pending',
          emailError: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const adminNotification: FeedbackAdminNotificationItem = {
          id: `fb_notif_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
          reportId: report.id,
          submissionType,
          category,
          title,
          userId: auth.userId!,
          username,
          readAt: null,
          createdAt: nowIso,
        };

        ledger.reports.unshift(report);
        if (ledger.reports.length > 2000) {
          ledger.reports = ledger.reports.slice(0, 2000);
        }
        ledger.adminNotifications.unshift(adminNotification);
        if (ledger.adminNotifications.length > 500) {
          ledger.adminNotifications = ledger.adminNotifications.slice(0, 500);
        }
        prevTimestamps.push(nowMs);
        ledger.rateBuckets[auth.userId!] = prevTimestamps;

        writeLedger(ledger);
        return { ok: true as const, report, adminNotification };
      });

      if (!savedStep.ok) {
        res.status(savedStep.status).json({ success: false, error: savedStep.error });
        return;
      }

      // Independent in-app notifications to any configured admin user IDs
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
              title: `New ${submissionType === 'bug_report' ? 'Bug Report' : 'Feedback'}: ${title}`,
              body: `${category} submitted by ${username || auth.userId}.`,
              actionTab: 'feedback',
              payload: { reportId: savedStep.report.id, category, submissionType },
            })
            .catch(() => {});
        }
      }

      // Attempt Email Dispatch independently (failure MUST NOT delete or fail saved submission)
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

      let dispatchRes: FeedbackEmailDispatchResult;
      try {
        dispatchRes = await dispatcher(emailPayload);
      } catch (err: any) {
        dispatchRes = {
          delivered: false,
          status: 'failed',
          error: String(err?.message || 'Unexpected email dispatch error.').slice(0, 220),
        };
      }

      const finalReport = await withLock(() => {
        const ledger = readLedger();
        const target = ledger.reports.find(r => r.id === savedStep.report.id);
        if (target) {
          target.emailStatus = dispatchRes.status;
          target.emailError = dispatchRes.delivered ? null : dispatchRes.error || 'Delivery failed';
          writeLedger(ledger);
          return target;
        }
        return {
          ...savedStep.report,
          emailStatus: dispatchRes.status,
          emailError: dispatchRes.delivered ? null : dispatchRes.error || null,
        };
      });

      res.status(201).json({
        success: true,
        report: finalReport,
        emailDelivered: dispatchRes.delivered,
        emailStatus: dispatchRes.status,
        emailRecipient: FEEDBACK_RECIPIENT_EMAIL,
        emailNotice: dispatchRes.delivered
          ? `Report saved and email alert sent to ${FEEDBACK_RECIPIENT_EMAIL}.`
          : `Report saved safely to database and admin notifications, but email dispatch could not be completed (${dispatchRes.error || 'email provider unavailable'}).`,
      });
    });

    // 2. Authenticated User View Own Submission History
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

      const reports = await withLock(() => {
        const ledger = readLedger();
        return ledger.reports
          .filter(r => r.userId === auth.userId)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      });

      res.json({ success: true, reports });
    });

    // 3. Admin: View All Reports & Unread Admin Alerts
    app.get('/api/feedback/admin/list', async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        sendAdminAuthorizationFailure(req, res);
        return;
      }

      const typeFilter = typeof req.query.submissionType === 'string' ? req.query.submissionType.trim() : '';
      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';

      const payload = await withLock(() => {
        const ledger = readLedger();
        const filtered = ledger.reports
          .filter(r => {
            if (typeFilter && r.submissionType !== typeFilter) return false;
            if (statusFilter && r.status !== statusFilter) return false;
            return true;
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

        const unreadNotificationsCount = ledger.adminNotifications.filter(n => !n.readAt).length;
        return {
          success: true,
          reports: filtered,
          unreadNotificationsCount,
          emailConfigured: isFeedbackEmailConfigured(),
          recipientEmail: FEEDBACK_RECIPIENT_EMAIL,
        };
      });

      res.json(payload);
    });

    // 4. Admin: Update Report Status & Notify Submitting User
    app.patch('/api/feedback/admin/status', async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        sendAdminAuthorizationFailure(req, res);
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const reportId = String(body.reportId || '').trim();
      const nextStatus = String(body.status || '').trim() as FeedbackReportStatus;
      const adminNotesRaw =
        body.adminNotes === undefined || body.adminNotes === null
          ? undefined
          : String(body.adminNotes).trim().slice(0, 1000);

      if (!reportId || !VALID_STATUSES.has(nextStatus)) {
        res.status(400).json({
          success: false,
          error: 'Invalid reportId or status. Allowed statuses: New, Under Review, In Progress, Resolved, Closed.',
        });
        return;
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const report = ledger.reports.find(r => r.id === reportId);
        if (!report) {
          return { status: 404, payload: { success: false, error: 'Feedback report not found.' } };
        }
        const previousStatus = report.status;
        report.status = nextStatus;
        if (adminNotesRaw !== undefined) {
          report.adminNotes = adminNotesRaw || null;
        }
        report.updatedAt = new Date().toISOString();
        writeLedger(ledger);
        return {
          status: 200,
          report,
          previousStatus,
          payload: { success: true, report },
        };
      });

      if (result.status !== 200 || !('report' in result) || !result.report) {
        res.status(result.status).json(result.payload);
        return;
      }

      // Emit in-app notification to the submitting user when status changes
      if (deps.onNotifyUser && result.previousStatus !== nextStatus) {
        await deps
          .onNotifyUser({
            userId: result.report.userId,
            eventKey: `fb_status:${result.report.id}:${nextStatus}:${Date.now()}`,
            title: `Feedback Report Updated: ${nextStatus}`,
            body: `"${result.report.title}" (${result.report.category}) is now marked as ${nextStatus}.${
              result.report.adminNotes ? ` Note: ${result.report.adminNotes}` : ''
            }`,
            actionTab: 'feedback',
            payload: {
              reportId: result.report.id,
              status: nextStatus,
            },
          })
          .catch(() => {});
      }

      res.json(result.payload);
    });

    // 5. Admin: List Admin Notifications (Read / Unread)
    app.get('/api/feedback/admin/notifications', async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        sendAdminAuthorizationFailure(req, res);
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

    // 6. Admin: Mark Admin Notification(s) Read
    app.post('/api/feedback/admin/notifications/read', async (req: Request, res: Response) => {
      const admin = await resolveVerifiedAdmin(req);
      if (!admin.ok) {
        sendAdminAuthorizationFailure(req, res);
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
