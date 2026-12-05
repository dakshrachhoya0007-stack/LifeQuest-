import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import http from 'node:http';
import {
  createSuperadminService,
  recordSuperadminRuntimeError,
} from '../server/superadminService.ts';

interface SimUser {
  userId: string;
  email: string;
  appRole?: string;
}

function buildTestHarness() {
  const tokenDirectory = new Map<string, SimUser>([
    ['token-superadmin-a', { userId: '11111111-1111-4111-8111-111111111111', email: 'superadmin@lifequest.test', appRole: 'super_admin' }],
    ['token-player-b', { userId: '22222222-2222-4222-8222-222222222222', email: 'player@lifequest.test', appRole: 'player' }],
    ['token-spoof-usermeta', { userId: '33333333-3333-4333-8333-333333333333', email: 'spoof@lifequest.test', appRole: undefined }],
  ]);

  const dbFeedback: any[] = [
    {
      id: 'aaaa1111-1111-4111-8111-111111111111',
      ticketNumber: 'LQ-2026-1001',
      userId: '22222222-2222-4222-8222-222222222222',
      username: 'PlayerBravo',
      userEmail: 'player@lifequest.test',
      submissionType: 'bug_report',
      category: 'Bug Report',
      priority: 'High',
      title: 'Timer drift on dungeon boss room 2',
      description: 'Boss attack timer drifts by 1 second on slower devices.',
      status: 'Pending',
      adminNotes: null,
      adminResponse: null,
      adminRespondedAt: null,
      adminResponderId: null,
      isPublicApproved: false,
      resolvedAt: null,
      emailStatus: 'disabled',
      emailError: null,
      createdAt: '2026-12-05T10:00:00.000Z',
      updatedAt: '2026-12-05T10:00:00.000Z',
      replies: [],
    },
  ];

  const dbUsers: any[] = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      username: 'ArchonAdmin',
      email: 'superadmin@lifequest.test',
      characterClass: 'Paladin',
      level: 42,
      totalXp: 95000,
      aetherRank: 'Archon',
      currentStreak: 19,
      totalWorkoutsCompleted: 80,
      accountStatus: 'active',
      moderationNote: null,
      isOnboarded: true,
      feedbackCount: 0,
      appRole: 'super_admin',
      lastActiveAt: '2026-12-05T10:30:00.000Z',
      createdAt: '2026-11-01T10:00:00.000Z',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      username: 'PlayerBravo',
      email: 'player@lifequest.test',
      characterClass: 'Warrior',
      level: 7,
      totalXp: 2450,
      aetherRank: 'Vanguard',
      currentStreak: 3,
      totalWorkoutsCompleted: 12,
      accountStatus: 'active',
      moderationNote: null,
      isOnboarded: true,
      feedbackCount: 1,
      appRole: null,
      lastActiveAt: '2026-12-05T10:15:00.000Z',
      createdAt: '2026-12-01T08:00:00.000Z',
    },
  ];

  const dbAuditLogs: any[] = [];
  const dbErrorEvents: any[] = [];

  const service = createSuperadminService({
    verifyBearerUser: async (token: string) => {
      const found = tokenDirectory.get(token);
      if (!found) return null;
      return { userId: found.userId, email: found.email, appRole: found.appRole };
    },
    callSupabaseRpc: async (rpcName: string, bearerToken: string, payload: Record<string, any> = {}) => {
      const caller = tokenDirectory.get(bearerToken);
      // Simulated PostgreSQL RLS / is_super_admin() enforcement
      if (!caller || caller.appRole !== 'super_admin') {
        return {
          ok: false,
          status: 403,
          data: null,
          error: 'Forbidden: super_admin role required.',
        };
      }

      if (rpcName === 'rpc_superadmin_check') {
        return { ok: true, status: 200, data: true };
      }

      if (rpcName === 'rpc_superadmin_get_overview') {
        return {
          ok: true,
          status: 200,
          data: {
            metrics: {
              totalUsers: dbUsers.length,
              activeUsers7d: 2,
              feedbackTotal: dbFeedback.length,
              feedbackPending: dbFeedback.filter(f => f.status === 'Pending').length,
              feedbackReviewing: dbFeedback.filter(f => f.status === 'Reviewing').length,
              feedbackResolved: dbFeedback.filter(f => f.status === 'Resolved').length,
              feedbackRejected: dbFeedback.filter(f => f.status === 'Rejected').length,
              auditEventsTotal: dbAuditLogs.length,
              errorEvents24h: dbErrorEvents.length,
              failedFeedbackCount: 0,
            },
            recentFeedback: dbFeedback.slice(0, 6).map(f => ({
              id: f.id,
              ticket_number: f.ticketNumber,
              user_id: f.userId,
              username: f.username,
              category: f.category,
              priority: f.priority,
              title: f.title,
              status: f.status,
              created_at: f.createdAt,
            })),
            recentAuditLogs: dbAuditLogs.slice(0, 6),
          },
        };
      }

      if (rpcName === 'rpc_superadmin_list_feedback') {
        const filtered = dbFeedback.filter(f => {
          if (payload.p_status && f.status !== payload.p_status) return false;
          if (payload.p_category && f.category !== payload.p_category) return false;
          if (payload.p_search) {
            const q = String(payload.p_search).toLowerCase();
            if (!`${f.title} ${f.description} ${f.ticketNumber}`.toLowerCase().includes(q)) return false;
          }
          return true;
        });
        return { ok: true, status: 200, data: { reports: filtered } };
      }

      if (rpcName === 'rpc_superadmin_update_feedback') {
        const row = dbFeedback.find(f => f.id === payload.p_report_id);
        if (!row) return { ok: true, status: 200, data: { success: false, error: 'Not found' } };
        const prevStatus = row.status;
        if (payload.p_status) row.status = payload.p_status;
        if (payload.p_priority) row.priority = payload.p_priority;
        if (payload.p_admin_notes !== undefined && payload.p_admin_notes !== null) {
          row.adminNotes = payload.p_admin_notes || null;
        }
        if (payload.p_admin_response) {
          row.adminResponse = payload.p_admin_response;
          row.adminRespondedAt = new Date().toISOString();
          row.adminResponderId = caller.userId;
          row.replies.push({
            id: `rep-${dbAuditLogs.length + 1}`,
            submissionId: row.id,
            senderId: caller.userId,
            senderRole: 'admin',
            message: payload.p_admin_response,
            isInternal: false,
            createdAt: row.adminRespondedAt,
          });
        }
        if (row.status === 'Resolved') {
          row.resolvedAt = row.resolvedAt || new Date().toISOString();
        }
        dbAuditLogs.unshift({
          id: `aud-${dbAuditLogs.length + 1}`,
          adminId: caller.userId,
          adminEmail: caller.email,
          action: 'feedback.update',
          targetTable: 'feedback_submissions',
          targetId: row.id,
          details: { previousStatus: prevStatus, newStatus: row.status, responseAdded: Boolean(payload.p_admin_response) },
          createdAt: new Date().toISOString(),
        });
        return { ok: true, status: 200, data: { success: true, report: row } };
      }

      if (rpcName === 'rpc_superadmin_list_users') {
        const q = String(payload.p_search || '').toLowerCase();
        const filtered = q
          ? dbUsers.filter(u => `${u.username} ${u.email} ${u.id}`.toLowerCase().includes(q))
          : dbUsers;
        return { ok: true, status: 200, data: { users: filtered, total: filtered.length } };
      }

      if (rpcName === 'rpc_superadmin_update_user_status') {
        if (payload.p_target_user_id === caller.userId && payload.p_account_status === 'suspended') {
          return { ok: true, status: 200, data: { success: false, error: 'You cannot suspend your own superadmin account.' } };
        }
        const target = dbUsers.find(u => u.id === payload.p_target_user_id);
        if (!target) return { ok: true, status: 200, data: { success: false, error: 'User not found.' } };
        const prev = target.accountStatus;
        target.accountStatus = payload.p_account_status;
        target.moderationNote = payload.p_reason || null;
        dbAuditLogs.unshift({
          id: `aud-${dbAuditLogs.length + 1}`,
          adminId: caller.userId,
          adminEmail: caller.email,
          action: 'user.account_status_update',
          targetTable: 'profiles',
          targetId: target.id,
          details: { previousStatus: prev, newStatus: target.accountStatus, reason: target.moderationNote },
          createdAt: new Date().toISOString(),
        });
        return {
          ok: true,
          status: 200,
          data: {
            success: true,
            userId: target.id,
            accountStatus: target.accountStatus,
            moderationNote: target.moderationNote,
          },
        };
      }

      if (rpcName === 'rpc_superadmin_get_analytics') {
        return {
          ok: true,
          status: 200,
          data: {
            totalFeedback: dbFeedback.length,
            resolvedFeedback: dbFeedback.filter(f => f.status === 'Resolved').length,
            resolutionRatePct: dbFeedback.length ? 100 : 0,
            avgResolutionHours: 0.1,
            byStatus: [{ label: dbFeedback[0].status, count: 1 }],
            byCategory: [{ label: 'Bug Report', count: 1 }],
            byPriority: [{ label: 'High', count: 1 }],
            dailyActivity: [{ day: '2026-12-05', feedbackCount: 1, newUsers: 1 }],
          },
        };
      }

      if (rpcName === 'rpc_superadmin_get_system_health') {
        return {
          ok: true,
          status: 200,
          data: {
            databaseOk: true,
            errorCount24h: dbErrorEvents.length,
            failedFeedbackSubmissions: [],
            recentErrorEvents: dbErrorEvents,
          },
        };
      }

      if (rpcName === 'rpc_superadmin_list_audit_logs') {
        return { ok: true, status: 200, data: { logs: dbAuditLogs } };
      }

      return { ok: false, status: 404, data: null, error: 'Unknown RPC' };
    },
  });

  const app = express();
  app.use(express.json());
  service.registerRoutes(app);

  return { app, tokenDirectory, dbFeedback, dbAuditLogs };
}

async function withServer<T>(app: express.Express, fn: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    return await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

test('Unauthenticated visitors receive HTTP 401 across all /api/superadmin endpoints', async () => {
  const { app } = buildTestHarness();
  await withServer(app, async baseUrl => {
    const endpoints = [
      ['GET', '/api/superadmin/session'],
      ['GET', '/api/superadmin/overview'],
      ['GET', '/api/superadmin/feedback'],
      ['PATCH', '/api/superadmin/feedback/aaaa1111-1111-4111-8111-111111111111'],
      ['GET', '/api/superadmin/users'],
      ['PATCH', '/api/superadmin/users/22222222-2222-4222-8222-222222222222/status'],
      ['GET', '/api/superadmin/analytics'],
      ['GET', '/api/superadmin/system-health'],
      ['GET', '/api/superadmin/audit-logs'],
    ] as const;

    for (const [method, url] of endpoints) {
      const res = await fetch(`${baseUrl}${url}`, {
        method,
        headers: {
          // Even if attacker passes fake headers or static key header, strict superadmin rejects 401
          'x-lifequest-user-id': '11111111-1111-4111-8111-111111111111',
          'x-lifequest-admin-key': 'spoofed-key',
        },
      });
      assert.equal(res.status, 401, `${method} ${url} should return 401`);
    }
  });
});

test('Account B (normal player) & user_metadata spoofers receive HTTP 403 across every endpoint', async () => {
  const { app } = buildTestHarness();
  await withServer(app, async baseUrl => {
    for (const token of ['token-player-b', 'token-spoof-usermeta']) {
      const checks = [
        ['GET', '/api/superadmin/session'],
        ['GET', '/api/superadmin/overview'],
        ['GET', '/api/superadmin/feedback'],
        ['PATCH', '/api/superadmin/feedback/aaaa1111-1111-4111-8111-111111111111'],
        ['GET', '/api/superadmin/users'],
        ['PATCH', '/api/superadmin/users/22222222-2222-4222-8222-222222222222/status'],
        ['GET', '/api/superadmin/analytics'],
        ['GET', '/api/superadmin/system-health'],
        ['GET', '/api/superadmin/audit-logs'],
      ] as const;

      for (const [method, url] of checks) {
        const res = await fetch(`${baseUrl}${url}`, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: method === 'PATCH' ? JSON.stringify({ status: 'Resolved', accountStatus: 'flagged' }) : undefined,
        });
        assert.equal(res.status, 403, `${token} ${method} ${url} must return 403 Forbidden`);
      }
    }
  });
});

test('Account A (app_metadata.role = super_admin) accesses all modules, updates feedback, audits user status, and loses access immediately upon role revocation', async () => {
  const { app, tokenDirectory, dbAuditLogs } = buildTestHarness();
  recordSuperadminRuntimeError({
    source: 'unit_test_probe',
    severity: 'warning',
    message: 'Simulated transient error event',
  });

  await withServer(app, async baseUrl => {
    const authHeaders = {
      Authorization: 'Bearer token-superadmin-a',
      'Content-Type': 'application/json',
    };

    // 1. Session verified
    const sessRes = await fetch(`${baseUrl}/api/superadmin/session`, { headers: authHeaders });
    assert.equal(sessRes.status, 200);
    const sessJson = await sessRes.json();
    assert.equal(sessJson.authorized, true);
    assert.equal(sessJson.role, 'super_admin');

    // 2. Overview
    const ovRes = await fetch(`${baseUrl}/api/superadmin/overview`, { headers: authHeaders });
    assert.equal(ovRes.status, 200);
    const ovJson = await ovRes.json();
    assert.equal(ovJson.metrics.totalUsers, 2);
    assert.equal(ovJson.metrics.feedbackPending, 1);

    // 3. Feedback update + administrator response -> persists + creates audit log
    const patchFb = await fetch(
      `${baseUrl}/api/superadmin/feedback/aaaa1111-1111-4111-8111-111111111111`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'Resolved',
          adminResponse: 'Fixed boss attack telegraph interval synchronization.',
        }),
      }
    );
    assert.equal(patchFb.status, 200);
    const patchFbJson = await patchFb.json();
    assert.equal(patchFbJson.report.status, 'Resolved');
    assert.equal(
      patchFbJson.report.adminResponse,
      'Fixed boss attack telegraph interval synchronization.'
    );
    assert.ok(patchFbJson.report.resolvedAt);

    // 4. User directory & safe moderation status
    const usersRes = await fetch(`${baseUrl}/api/superadmin/users?search=PlayerBravo`, {
      headers: authHeaders,
    });
    assert.equal(usersRes.status, 200);
    const usersJson = await usersRes.json();
    assert.equal(usersJson.users.length, 1);
    assert.equal(usersJson.users[0].totalXp, 2450);

    const modRes = await fetch(
      `${baseUrl}/api/superadmin/users/22222222-2222-4222-8222-222222222222/status`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ accountStatus: 'flagged', reason: 'Manual review check' }),
      }
    );
    assert.equal(modRes.status, 200);
    const modJson = await modRes.json();
    assert.equal(modJson.accountStatus, 'flagged');

    // 5. Analytics & System Health (must never expose secret keys)
    const anRes = await fetch(`${baseUrl}/api/superadmin/analytics`, { headers: authHeaders });
    assert.equal(anRes.status, 200);
    const anJson = await anRes.json();
    assert.equal(anJson.resolvedFeedback, 1);

    const healthRes = await fetch(`${baseUrl}/api/superadmin/system-health`, {
      headers: authHeaders,
    });
    assert.equal(healthRes.status, 200);
    const healthText = await healthRes.text();
    const healthJson = JSON.parse(healthText);
    assert.equal(healthJson.database.status, 'connected');
    assert.ok(Array.isArray(healthJson.runtimeBufferErrors));
    assert.ok(!healthText.includes('AIza'), 'Never expose API key values in health response');

    // 6. Audit log persisted both updates
    const auditRes = await fetch(`${baseUrl}/api/superadmin/audit-logs`, { headers: authHeaders });
    assert.equal(auditRes.status, 200);
    const auditJson = await auditRes.json();
    assert.equal(auditJson.logs.length, 2);
    assert.equal(dbAuditLogs[0].action, 'user.account_status_update');
    assert.equal(dbAuditLogs[1].action, 'feedback.update');

    // 7. Immediate revocation when app_metadata.role is removed from Account A
    tokenDirectory.set('token-superadmin-a', {
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'superadmin@lifequest.test',
      appRole: undefined,
    });
    const revokedSess = await fetch(`${baseUrl}/api/superadmin/session`, { headers: authHeaders });
    assert.equal(revokedSess.status, 403);
    const revokedOv = await fetch(`${baseUrl}/api/superadmin/overview`, { headers: authHeaders });
    assert.equal(revokedOv.status, 403);
  });
});

test('SQL migration & frontend code enforce strict security invariants (no service role in src, no user_metadata auth, strict RLS)', () => {
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261210_superadmin_command_centre.sql'),
    'utf8'
  );
  assert.match(migrationSql, /auth\.jwt\(\)\s*->\s*'app_metadata'\s*->>\s*'role'/);
  assert.match(migrationSql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migrationSql, /CREATE TABLE IF NOT EXISTS public\.superadmin_audit_logs/);
  assert.match(migrationSql, /BEFORE UPDATE OR DELETE ON public\.superadmin_audit_logs/);

  const superadminClientSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/superadminService.ts'),
    'utf8'
  );
  assert.ok(!superadminClientSrc.includes('SERVICE_ROLE'), 'Never reference service role in frontend');
  assert.ok(!superadminClientSrc.includes('LIFEQUEST_ADMIN_KEY'), 'Never reference admin secret in frontend');
  assert.ok(!/\.\s*user_metadata|user_metadata\s*:/i.test(superadminClientSrc), 'Never access user_metadata for superadmin role');
});
