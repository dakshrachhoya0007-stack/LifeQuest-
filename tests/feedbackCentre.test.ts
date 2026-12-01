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
