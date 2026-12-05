import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { createFeedbackService } from '../server/feedbackService.ts';
import { createNotificationService } from '../server/notificationService.ts';

function withLocalAuthEnv<T>(fn: () => Promise<T>): Promise<T> {
  const prevUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  const prevSrvUrl = process.env.SUPABASE_URL;
  const prevSrvKey = process.env.SUPABASE_ANON_KEY;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;

  return fn().finally(() => {
    if (prevUrl !== undefined) process.env.VITE_SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    if (prevSrvUrl !== undefined) process.env.SUPABASE_URL = prevSrvUrl;
    if (prevSrvKey !== undefined) process.env.SUPABASE_ANON_KEY = prevSrvKey;
  });
}

async function startTempServer(configure: (app: express.Express) => void) {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  configure(app);
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  };
}

// 1x1 valid PNG
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test('Advanced Feedback Centre: complete workflow, security, attachments, replies, internal notes, suggestions & voting', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-adv-feedback-'));
    const prevAdminKey = process.env.LIFEQUEST_ADMIN_KEY;
    process.env.LIFEQUEST_ADMIN_KEY = 'adv-fc-test-secret';

    const notificationService = createNotificationService(tmpDir);
    const feedbackService = createFeedbackService(tmpDir, {
      sendEmail: async () => ({ delivered: true, status: 'sent', provider: 'custom' }),
      onNotifyUser: async params => {
        await notificationService.emitNotification({
          userId: params.userId,
          category: 'player_progression',
          preferenceKey: 'achievement',
          eventKey: params.eventKey,
          type: 'feedback_status_update',
          title: params.title,
          body: params.body,
          actionTab: 'feedback',
          payload: params.payload,
          bypassPreferences: true,
        });
      },
    });

    const srv = await startTempServer(app => {
      notificationService.registerRoutes(app);
      feedbackService.registerRoutes(app);
    });

    try {
      const playerA = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'player-alpha',
      };
      const playerB = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'player-beta',
      };
      const adminHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-admin-key': 'adv-fc-test-secret',
      };

      // 1. Session check never grants admin to ordinary players
      const sessionPlayer = await fetch(`${srv.baseUrl}/api/feedback/session`, {
        headers: playerA,
      }).then(r => r.json());
      assert.equal(sessionPlayer.authenticated, true);
      assert.equal(sessionPlayer.isAdmin, false);

      const sessionAdmin = await fetch(`${srv.baseUrl}/api/feedback/session`, {
        headers: adminHeaders,
      }).then(r => r.json());
      assert.equal(sessionAdmin.isAdmin, true);

      // 2. Validation blocks meaningless spam, short descriptions, and bad attachments
      const spamRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: playerA,
        body: JSON.stringify({
          category: 'Bug Report',
          title: 'aaa',
          description: 'aaaaaaaaaaaaaa',
        }),
      });
      assert.equal(spamRes.status, 400);

      const badCatRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: playerA,
        body: JSON.stringify({
          category: 'Nonexistent Category',
          title: 'Valid looking title',
          description: 'Valid looking detailed description for testing.',
        }),
      });
      assert.equal(badCatRes.status, 400);

      const spoofedPngRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: playerA,
        body: JSON.stringify({
          category: 'Bug Report',
          title: 'Spoofed mime attachment test',
          description: 'Trying to upload plain text disguised with image/png data URL header.',
          attachmentDataUrl: `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`,
        }),
      });
      assert.equal(spoofedPngRes.status, 400);

      // 3. Submit Bug Report with valid screenshot, reproduction steps & device context
      const bugRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: playerA,
        body: JSON.stringify({
          category: 'Bug Report',
          priority: 'Critical',
          title: 'Shadow boss parry window closes prematurely on mobile',
          description: 'When parrying the Floor 5 boss on iOS Safari, the block frame terminates early.',
          reproductionSteps: '1. Enter Floor 5\n2. Tap Parry right as telegraph glows',
          expectedBehavior: 'Parry connects cleanly for 300ms.',
          actualBehavior: 'Hero takes full damage instead.',
          deviceInfo: {
            browser: 'Safari',
            platform: 'iPhone',
            viewport: '390x844',
            language: 'en-US',
          },
          username: 'Kaelen',
          attachmentDataUrl: VALID_PNG_DATA_URL,
          attachmentFilename: 'parry-frame.png',
        }),
      });
      assert.equal(bugRes.status, 201);
      const bugJson = await bugRes.json();
      const bugId = bugJson.report.id;
      assert.match(bugJson.ticketNumber, /^LQ-\d{4}-1001$/);
      assert.equal(bugJson.report.status, 'Submitted');
      assert.equal(bugJson.report.priority, 'Critical');
      assert.ok(bugJson.report.attachmentUrl.startsWith('/api/feedback/attachment/'));

      // Verify private attachment exists on disk outside public/ and signed URL works
      const privateDir = path.join(tmpDir, '.lifequest_feedback_attachments');
      assert.ok(fs.existsSync(privateDir));

      const signedFetch = await fetch(`${srv.baseUrl}${bugJson.report.attachmentUrl}`);
      assert.equal(signedFetch.status, 200);
      assert.equal(signedFetch.headers.get('content-type'), 'image/png');
      assert.equal(signedFetch.headers.get('x-content-type-options'), 'nosniff');

      // Tampered signature -> 403
      const tamperedUrl = bugJson.report.attachmentUrl.slice(0, -4) + '0000';
      const tamperedFetch = await fetch(`${srv.baseUrl}${tamperedUrl}`);
      assert.equal(tamperedFetch.status, 403);

      // Unsigned request by unauthenticated caller -> 401; by another player -> 403; by owner -> 200
      const unsignedAnon = await fetch(`${srv.baseUrl}/api/feedback/attachment/${bugId}`);
      assert.equal(unsignedAnon.status, 401);

      const unsignedOther = await fetch(`${srv.baseUrl}/api/feedback/attachment/${bugId}`, {
        headers: playerB,
      });
      assert.equal(unsignedOther.status, 403);

      const unsignedOwner = await fetch(`${srv.baseUrl}/api/feedback/attachment/${bugId}`, {
        headers: playerA,
      });
      assert.equal(unsignedOwner.status, 200);

      // 4. Submit Feature Request (initially private, NOT visible in Community Suggestions)
      const featRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: playerA,
        body: JSON.stringify({
          category: 'Feature Request',
          priority: 'Medium',
          title: 'Add weekly clan endurance raid ladder',
          description: 'Allow guilds to compete on weekly endurance sets and cumulative shadow clears.',
          username: 'Kaelen',
        }),
      });
      assert.equal(featRes.status, 201);
      const featJson = await featRes.json();
      const featId = featJson.report.id;
      assert.match(featJson.ticketNumber, /^LQ-\d{4}-1002$/);

      const publicBeforeApprove = await fetch(`${srv.baseUrl}/api/feedback/suggestions`, {
        headers: playerB,
      }).then(r => r.json());
      assert.equal(publicBeforeApprove.suggestions.length, 0);

      // Attempting to vote on unapproved suggestion fails cleanly
      const voteUnapproved = await fetch(`${srv.baseUrl}/api/feedback/suggestions/${featId}/vote`, {
        method: 'POST',
        headers: playerB,
      });
      assert.equal(voteUnapproved.status, 404);

      // 5. Ordinary player cannot access admin routes
      const playerAdminList = await fetch(`${srv.baseUrl}/api/feedback/admin/list`, {
        headers: playerA,
      });
      assert.equal(playerAdminList.status, 403);

      // 6. Admin posts internal note (HIDDEN from player) AND public reply (VISIBLE to player)
      const internalReplyRes = await fetch(`${srv.baseUrl}/api/feedback/admin/reply`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          reportId: bugId,
          isInternal: true,
          message: 'SECRET INTERNAL NOTE: Check iOS touch-end handler delta time.',
        }),
      });
      assert.equal(internalReplyRes.status, 201);

      const publicReplyRes = await fetch(`${srv.baseUrl}/api/feedback/admin/reply`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          reportId: bugId,
          isInternal: false,
          message: 'Thanks Kaelen! We reproduced this on iOS Safari and queued a fix.',
        }),
      });
      assert.equal(publicReplyRes.status, 201);

      // Player A inspects /api/feedback/my -> sees public reply ONLY, NEVER sees internal note
      const myReportsA = await fetch(`${srv.baseUrl}/api/feedback/my`, {
        headers: playerA,
      }).then(r => r.json());
      const bugForPlayer = myReportsA.reports.find((r: any) => r.id === bugId);
      assert.equal(bugForPlayer.replies.length, 1);
      assert.equal(bugForPlayer.replies[0].isInternal, false);
      assert.ok(!JSON.stringify(myReportsA).includes('SECRET INTERNAL NOTE'));

      // Player B sees 0 reports
      const myReportsB = await fetch(`${srv.baseUrl}/api/feedback/my`, {
        headers: playerB,
      }).then(r => r.json());
      assert.equal(myReportsB.reports.length, 0);

      // 7. Admin moves status through Under Review -> Resolved -> Reopen -> Closed, tracking resolution time
      await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ reportId: bugId, status: 'Under Review' }),
      });

      const resolvedUpdate = await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ reportId: bugId, status: 'Resolved' }),
      }).then(r => r.json());
      assert.equal(resolvedUpdate.report.status, 'Resolved');
      assert.ok(resolvedUpdate.report.resolvedAt);
      assert.equal(typeof resolvedUpdate.report.resolutionMinutes, 'number');

      // Reopen clears resolvedAt
      const reopenUpdate = await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ reportId: bugId, status: 'In Progress' }),
      }).then(r => r.json());
      assert.equal(reopenUpdate.report.status, 'In Progress');
      assert.equal(reopenUpdate.report.resolvedAt, null);

      // Close & check duplicate linking
      const dupTicketRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: playerB,
        body: JSON.stringify({
          category: 'Account Problem',
          priority: 'Low',
          title: 'Same parry issue reported by beta user',
          description: 'Duplicate ticket referencing the Floor 5 mobile parry bug.',
        }),
      }).then(r => r.json());
      const dupId = dupTicketRes.report.id;

      const linkedDup = await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({
          reportId: dupId,
          status: 'Closed',
          duplicateOfId: bugJson.ticketNumber,
        }),
      }).then(r => r.json());
      assert.equal(linkedDup.report.duplicateOfId, bugId);
      assert.equal(linkedDup.report.duplicateOfTicketNumber, bugJson.ticketNumber);

      // Admin cannot publicly approve a Bug Report / Account Problem
      const approveBugAttempt = await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ reportId: bugId, isPublicApproved: true }),
      });
      assert.equal(approveBugAttempt.status, 400);

      // 8. Admin approves Feature Request -> becomes visible in Community Suggestions without leaking private data
      const approveFeatRes = await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ reportId: featId, isPublicApproved: true, status: 'Under Review' }),
      }).then(r => r.json());
      assert.equal(approveFeatRes.report.isPublicApproved, true);

      const publicSuggestions = await fetch(`${srv.baseUrl}/api/feedback/suggestions`, {
        headers: playerB,
      }).then(r => r.json());
      assert.equal(publicSuggestions.suggestions.length, 1);
      assert.equal(publicSuggestions.suggestions[0].id, featId);
      assert.equal(publicSuggestions.suggestions[0].userEmail, undefined);
      assert.equal(publicSuggestions.suggestions[0].deviceInfo, undefined);
      assert.equal(publicSuggestions.suggestions[0].attachmentUrl, undefined);

      // 9. Single-vote-per-user toggle enforcement
      const v1 = await fetch(`${srv.baseUrl}/api/feedback/suggestions/${featId}/vote`, {
        method: 'POST',
        headers: playerB,
      }).then(r => r.json());
      assert.equal(v1.voteCount, 1);
      assert.equal(v1.viewerHasVoted, true);

      // Player B clicking again removes vote (prevents multiple votes per user)
      const v1ToggleOff = await fetch(`${srv.baseUrl}/api/feedback/suggestions/${featId}/vote`, {
        method: 'POST',
        headers: playerB,
      }).then(r => r.json());
      assert.equal(v1ToggleOff.voteCount, 0);
      assert.equal(v1ToggleOff.viewerHasVoted, false);

      // Player B votes again (1), Player A votes (2)
      await fetch(`${srv.baseUrl}/api/feedback/suggestions/${featId}/vote`, {
        method: 'POST',
        headers: playerB,
      });
      const v2 = await fetch(`${srv.baseUrl}/api/feedback/suggestions/${featId}/vote`, {
        method: 'POST',
        headers: playerA,
      }).then(r => r.json());
      assert.equal(v2.voteCount, 2);

      // 10. Player feedback notifications received, deduplicated & mark-read works
      const notifsA = await fetch(`${srv.baseUrl}/api/feedback/notifications`, {
        headers: playerA,
      }).then(r => r.json());
      assert.ok(notifsA.unreadCount >= 4);
      // Confirm no internal note text leaked into notifications
      assert.ok(!JSON.stringify(notifsA).includes('SECRET INTERNAL NOTE'));

      const readRes = await fetch(`${srv.baseUrl}/api/feedback/notifications/read`, {
        method: 'POST',
        headers: playerA,
        body: JSON.stringify({ markAll: true }),
      }).then(r => r.json());
      assert.equal(readRes.unreadCount, 0);

      // Admin KPI stats verify accurately
      const adminList = await fetch(`${srv.baseUrl}/api/feedback/admin/list`, {
        headers: adminHeaders,
      }).then(r => r.json());
      assert.equal(adminList.stats.totalSubmissions, 3);
      assert.equal(adminList.stats.criticalBugs, 1);
      assert.equal(adminList.stats.resolvedReports, 1);
    } finally {
      if (prevAdminKey === undefined) delete process.env.LIFEQUEST_ADMIN_KEY;
      else process.env.LIFEQUEST_ADMIN_KEY = prevAdminKey;
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Feedback Centre free mode: disables email by default without SMTP/Resend and stores reports + in-app alerts cleanly', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-free-feedback-'));
    const prevAdminKey = process.env.LIFEQUEST_ADMIN_KEY;
    const prevEmailFlag = process.env.FEEDBACK_EMAIL_ENABLED;
    const prevSmtp = process.env.SMTP_HOST;
    const prevResend = process.env.RESEND_API_KEY;

    delete process.env.FEEDBACK_EMAIL_ENABLED;
    delete process.env.SMTP_HOST;
    delete process.env.RESEND_API_KEY;
    process.env.LIFEQUEST_ADMIN_KEY = 'free-mode-admin-secret';

    const notificationService = createNotificationService(tmpDir);
    const feedbackService = createFeedbackService(tmpDir, {
      onNotifyUser: async params => {
        await notificationService.emitNotification({
          userId: params.userId,
          category: 'player_progression',
          preferenceKey: 'achievement',
          eventKey: params.eventKey,
          type: 'feedback_status_update',
          title: params.title,
          body: params.body,
          actionTab: 'feedback',
          payload: params.payload,
          bypassPreferences: true,
        });
      },
    });

    const srv = await startTempServer(app => {
      notificationService.registerRoutes(app);
      feedbackService.registerRoutes(app);
    });

    try {
      const playerHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'free-mode-player',
      };
      const adminHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-admin-key': 'free-mode-admin-secret',
      };

      const submitRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: playerHeaders,
        body: JSON.stringify({
          category: 'Bug Report',
          priority: 'High',
          title: 'Quest progress ring lags after boss victory',
          description: 'Submitting without any email config should succeed and trigger in-app notifications.',
        }),
      });
      assert.equal(submitRes.status, 201);
      const submitJson = await submitRes.json();
      assert.equal(submitJson.success, true);
      assert.equal(submitJson.emailDelivered, false);
      assert.equal(submitJson.emailStatus, 'disabled');
      assert.equal(submitJson.report.emailStatus, 'disabled');
      assert.equal(submitJson.report.emailError, null);

      // Player received in-app confirmation notification
      const playerNotifs = await fetch(`${srv.baseUrl}/api/notifications/state`, {
        headers: playerHeaders,
      }).then(r => r.json());
      assert.ok(
        playerNotifs.notifications.some(
          (n: any) => n.type === 'feedback_status_update' && n.actionTab === 'feedback'
        )
      );

      // Admin inbox has unread report alert and reports emailConfigured: false
      const adminList = await fetch(`${srv.baseUrl}/api/feedback/admin/list`, {
        headers: adminHeaders,
      }).then(r => r.json());
      assert.equal(adminList.emailConfigured, false);
      assert.equal(adminList.unreadNotificationsCount, 1);
      assert.equal(adminList.reports.length, 1);
    } finally {
      if (prevAdminKey === undefined) delete process.env.LIFEQUEST_ADMIN_KEY;
      else process.env.LIFEQUEST_ADMIN_KEY = prevAdminKey;
      if (prevEmailFlag === undefined) delete process.env.FEEDBACK_EMAIL_ENABLED;
      else process.env.FEEDBACK_EMAIL_ENABLED = prevEmailFlag;
      if (prevSmtp === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = prevSmtp;
      if (prevResend === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResend;
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Feedback Centre audit checks: Pending/Reviewing/Resolved lifecycle, subject/message aliases, private adminNotes, and guest isolation', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-audit-feedback-'));
    const prevAdminKey = process.env.LIFEQUEST_ADMIN_KEY;
    process.env.LIFEQUEST_ADMIN_KEY = 'audit-admin-secret';

    const feedbackService = createFeedbackService(tmpDir);
    const srv = await startTempServer(app => {
      feedbackService.registerRoutes(app);
    });

    try {
      const playerHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'audit-player-1',
      };
      const otherHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-user-id': 'audit-player-2',
      };
      const adminHeaders = {
        'Content-Type': 'application/json',
        'x-lifequest-admin-key': 'audit-admin-secret',
      };

      // 1. Authenticated submit using subject/message aliases and status: Pending
      const authSubmit = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: playerHeaders,
        body: JSON.stringify({
          category: 'Gameplay Feedback',
          subject: 'Floor 3 elite stagger pacing',
          message: 'Stagger window recovers slightly too quickly after heavy parry.',
          status: 'Pending',
          username: 'Valkyrie',
        }),
      });
      assert.equal(authSubmit.status, 201);
      const authJson = await authSubmit.json();
      assert.equal(authJson.success, true);
      assert.equal(authJson.report.status, 'Pending');
      assert.equal(authJson.report.userId, 'audit-player-1');
      assert.equal(authJson.report.title, 'Floor 3 elite stagger pacing');
      assert.ok(authJson.report.id);
      assert.ok(authJson.report.createdAt);

      // 2. Admin moves Pending -> Reviewing -> Resolved and stores private adminNotes
      const reviewingRes = await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({
          reportId: authJson.report.id,
          status: 'Reviewing',
          adminNotes: 'INTERNAL TRIAGE SECRET: adjust stagger ms from 450 to 650.',
        }),
      }).then(r => r.json());
      assert.equal(reviewingRes.success, true);
      assert.equal(reviewingRes.report.status, 'Reviewing');
      assert.equal(
        reviewingRes.report.adminNotes,
        'INTERNAL TRIAGE SECRET: adjust stagger ms from 450 to 650.'
      );

      const resolvedRes = await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({
          reportId: authJson.report.id,
          status: 'Resolved',
        }),
      }).then(r => r.json());
      assert.equal(resolvedRes.success, true);
      assert.equal(resolvedRes.report.status, 'Resolved');
      assert.ok(resolvedRes.report.resolvedAt);

      // Player cannot see adminNotes on own ticket
      const myRes = await fetch(`${srv.baseUrl}/api/feedback/my`, {
        headers: playerHeaders,
      }).then(r => r.json());
      assert.equal(myRes.reports.length, 1);
      assert.equal(myRes.reports[0].adminNotes, null);
      assert.ok(!JSON.stringify(myRes).includes('INTERNAL TRIAGE SECRET'));

      // 3. Optional unauthenticated guest submission persists with userId: null
      const guestSubmit = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'UI/UX Feedback',
          subject: 'Mobile menu contrast adjustment',
          message: 'Gold borders look great; sidebar text could be brighter on OLED screens.',
          status: 'Pending',
        }),
      });
      assert.equal(guestSubmit.status, 201);
      const guestJson = await guestSubmit.json();
      assert.equal(guestJson.success, true);
      assert.equal(guestJson.report.userId, null);
      assert.equal(guestJson.report.status, 'Pending');

      // 4. Unauthorized users cannot read guest or other users' submissions
      const unauthRead = await fetch(`${srv.baseUrl}/api/feedback/my`);
      assert.equal(unauthRead.status, 401);

      const otherRead = await fetch(`${srv.baseUrl}/api/feedback/my`, {
        headers: otherHeaders,
      }).then(r => r.json());
      assert.equal(otherRead.reports.length, 0);

      // 5. Admin dashboard sees both authenticated and guest submissions + persisted adminNotes
      const adminList = await fetch(`${srv.baseUrl}/api/feedback/admin/list`, {
        headers: adminHeaders,
      }).then(r => r.json());
      assert.equal(adminList.reports.length, 2);
      const adminAuthReport = adminList.reports.find((r: any) => r.id === authJson.report.id);
      const adminGuestReport = adminList.reports.find((r: any) => r.id === guestJson.report.id);
      assert.ok(adminAuthReport);
      assert.equal(
        adminAuthReport.adminNotes,
        'INTERNAL TRIAGE SECRET: adjust stagger ms from 450 to 650.'
      );
      assert.ok(adminGuestReport);
      assert.equal(adminGuestReport.userId, null);
    } finally {
      if (prevAdminKey === undefined) delete process.env.LIFEQUEST_ADMIN_KEY;
      else process.env.LIFEQUEST_ADMIN_KEY = prevAdminKey;
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test('Feedback Centre Supabase mode: persists directly to Supabase feedback_submissions and fails honestly on DB error', async () => {
  const prevUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  const prevSrvUrl = process.env.SUPABASE_URL;
  const prevSrvKey = process.env.SUPABASE_ANON_KEY;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-sb-feedback-'));

  const dbRows: any[] = [];
  let seq = 1001;
  let simulateDbFailure = false;

  const mockSupabaseSrv = await startTempServer(app => {
    app.get('/auth/v1/user', (req, res) => {
      const authHeader = String(req.headers.authorization || '');
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      if (token === 'token-player-1') {
        res.json({
          id: '11111111-1111-4111-8111-111111111111',
          email: 'player1@lifequest.test',
          app_metadata: { role: 'player' },
        });
        return;
      }
      if (token === 'token-admin-1') {
        res.json({
          id: '22222222-2222-4222-8222-222222222222',
          email: 'admin@lifequest.test',
          app_metadata: { role: 'super_admin' },
        });
        return;
      }
      res.status(401).json({ message: 'Invalid JWT' });
    });

    app.post('/rest/v1/feedback_submissions', (req, res) => {
      if (simulateDbFailure) {
        res.status(500).json({ message: 'Simulated database outage' });
        return;
      }
      const nowIso = new Date().toISOString();
      const row = {
        id: `33333333-3333-4333-8333-${String(seq).padStart(12, '0')}`,
        ticket_number: `LQ-2026-${seq++}`,
        user_id: req.body.user_id ?? null,
        username: req.body.username ?? null,
        submission_type: req.body.submission_type || 'bug_report',
        category: req.body.category,
        priority: req.body.priority || 'Medium',
        title: req.body.title,
        description: req.body.description,
        reproduction_steps: req.body.reproduction_steps ?? null,
        expected_behavior: req.body.expected_behavior ?? null,
        actual_behavior: req.body.actual_behavior ?? null,
        device_info: req.body.device_info ?? {},
        status: req.body.status || 'Pending',
        admin_notes: null,
        is_public_approved: false,
        public_approved_at: null,
        duplicate_of_id: null,
        resolved_at: null,
        email_status: 'disabled',
        email_error: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      dbRows.unshift(row);
      res.status(201).json([row]);
    });

    app.get('/rest/v1/feedback_submissions', (req, res) => {
      const userFilter = String(req.query.user_id || '').replace(/^eq\./, '');
      const matching = userFilter ? dbRows.filter(r => r.user_id === userFilter) : [];
      res.json(matching);
    });

    app.post('/rest/v1/rpc/rpc_submit_feedback_submission', (req, res) => {
      if (simulateDbFailure) {
        res.status(500).json({ message: 'Simulated RPC outage' });
        return;
      }
      const nowIso = new Date().toISOString();
      const row = {
        id: `44444444-4444-4444-8444-${String(seq).padStart(12, '0')}`,
        ticket_number: `LQ-2026-${seq++}`,
        user_id: null,
        username: req.body.p_username ?? null,
        submission_type: req.body.p_submission_type || 'general_feedback',
        category: req.body.p_category,
        priority: req.body.p_priority || 'Medium',
        title: req.body.p_title,
        description: req.body.p_description,
        status: 'Pending',
        is_public_approved: false,
        email_status: 'disabled',
        created_at: nowIso,
        updated_at: nowIso,
      };
      dbRows.unshift(row);
      res.json({ success: true, report: row });
    });

    app.post('/rest/v1/rpc/rpc_list_admin_feedback_submissions', (req, res) => {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.includes('token-admin-1')) {
        res.status(403).json({ message: 'Forbidden' });
        return;
      }
      res.json(dbRows);
    });

    app.post('/rest/v1/rpc/rpc_get_feedback_admin_stats', (_req, res) => {
      res.json({
        totalSubmissions: dbRows.length,
        openBugs: dbRows.filter(r => r.status === 'Pending' || r.status === 'Reviewing').length,
        criticalBugs: 0,
        pendingFeatureRequests: 0,
        resolvedReports: dbRows.filter(r => r.status === 'Resolved').length,
        avgResolutionHours: null,
      });
    });

    app.post('/rest/v1/rpc/rpc_admin_update_feedback_submission', (req, res) => {
      const target = dbRows.find(r => r.id === req.body.p_report_id);
      if (!target) {
        res.status(404).json({ success: false, error: 'Not found' });
        return;
      }
      if (req.body.p_status) target.status = req.body.p_status;
      if (req.body.p_update_admin_notes) target.admin_notes = req.body.p_admin_notes;
      target.updated_at = new Date().toISOString();
      res.json({ success: true, report: target });
    });
  });

  process.env.VITE_SUPABASE_URL = mockSupabaseSrv.baseUrl;
  process.env.VITE_SUPABASE_ANON_KEY = 'mock-anon-key-with-sufficient-length';
  process.env.SUPABASE_URL = mockSupabaseSrv.baseUrl;
  process.env.SUPABASE_ANON_KEY = 'mock-anon-key-with-sufficient-length';

  const feedbackService = createFeedbackService(tmpDir);
  const srv = await startTempServer(app => {
    feedbackService.registerRoutes(app);
  });

  try {
    // 1. Authenticated submit routes straight to Supabase feedback_submissions
    const authRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-player-1',
      },
      body: JSON.stringify({
        category: 'Bug Report',
        subject: 'Quest tracker sync check',
        message: 'Testing direct persistence into Supabase feedback_submissions table.',
        status: 'Pending',
        username: 'Aria',
      }),
    });
    assert.equal(authRes.status, 201);
    const authJson = await authRes.json();
    assert.equal(authJson.storageBackend, 'supabase');
    assert.equal(authJson.report.status, 'Pending');
    assert.equal(dbRows.length, 1);
    assert.equal(fs.existsSync(path.join(tmpDir, '.lifequest_feedback.json')), false);

    // 2. Unauthenticated guest submit routes through rpc_submit_feedback_submission
    const guestRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'Other',
        subject: 'Guest feedback submission',
        message: 'Submitting feedback without being authenticated stores user_id as null.',
        status: 'Pending',
      }),
    });
    assert.equal(guestRes.status, 201);
    const guestJson = await guestRes.json();
    assert.equal(guestJson.storageBackend, 'supabase');
    assert.equal(guestJson.report.userId, null);
    assert.equal(dbRows.length, 2);

    // 3. Ordinary player is denied admin dashboard
    const playerAdminAttempt = await fetch(`${srv.baseUrl}/api/feedback/admin/list`, {
      headers: { Authorization: 'Bearer token-player-1' },
    });
    assert.equal(playerAdminAttempt.status, 403);

    // 4. Super admin reads submissions from Supabase and updates status -> Resolved + admin_notes
    const adminList = await fetch(`${srv.baseUrl}/api/feedback/admin/list`, {
      headers: { Authorization: 'Bearer token-admin-1' },
    }).then(r => r.json());
    assert.equal(adminList.success, true);
    assert.equal(adminList.reports.length, 2);

    const updateRes = await fetch(`${srv.baseUrl}/api/feedback/admin/update`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-admin-1',
      },
      body: JSON.stringify({
        reportId: authJson.report.id,
        status: 'Resolved',
        adminNotes: 'Verified fix in Supabase feedback_submissions',
      }),
    }).then(r => r.json());
    assert.equal(updateRes.success, true);
    assert.equal(updateRes.report.status, 'Resolved');
    assert.equal(updateRes.report.adminNotes, 'Verified fix in Supabase feedback_submissions');

    // 5. Simulated DB failure returns explicit error and NEVER pretends success or falls back to local JSON
    simulateDbFailure = true;
    const failedRes = await fetch(`${srv.baseUrl}/api/feedback/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-player-1',
      },
      body: JSON.stringify({
        category: 'Bug Report',
        subject: 'Should fail honestly',
        message: 'When database insert fails, user must see an error instead of fake confirmation.',
        status: 'Pending',
      }),
    });
    assert.equal(failedRes.ok, false);
    const failedJson = await failedRes.json();
    assert.equal(failedJson.success, false);
    assert.ok(failedJson.error);
    assert.equal(fs.existsSync(path.join(tmpDir, '.lifequest_feedback.json')), false);
  } finally {
    if (prevUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
    else process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    if (prevSrvUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevSrvUrl;
    if (prevSrvKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = prevSrvKey;
    await srv.close();
    await mockSupabaseSrv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

