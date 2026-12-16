import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { createBattleService } from '../server/battleService.ts';
import { createRecordsMuseumService } from '../server/recordsMuseumService.ts';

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

test('Live Rival mode is retired (404) while archival Records Vault history and Battle Arena remain intact', async () => {
  await withLocalAuthEnv(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-rivals-retired-'));
    const battleSvc = createBattleService(tmpDir);
    const museumSvc = createRecordsMuseumService(tmpDir);

    const app = express();
    app.use(express.json());
    battleSvc.registerRoutes(app);
    museumSvc.registerRoutes(app);

    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. Live Rival routes must NOT exist
      for (const route of ['/api/rivals/state', '/api/rivals/quick-match/join']) {
        const method = route.includes('state') ? 'GET' : 'POST';
        const res = await fetch(`${baseUrl}${route}`, {
          method,
          headers: { 'Content-Type': 'application/json', 'x-lifequest-user-id': 'hero-1' },
          body: method === 'POST' ? '{}' : undefined,
        });
        assert.equal(res.status, 404, `${route} should be retired (404)`);
      }

      // 2. Battle Arena 1v1 matchmaking & state remain fully operational
      const arenaRes = await fetch(`${baseUrl}/api/battle/arena/state?mode=1v1`, {
        headers: { 'x-lifequest-user-id': 'hero-1' },
      });
      assert.equal(arenaRes.status, 200);
      const arenaBody = await arenaRes.json();
      assert.equal(arenaBody.success, true);

      // 3. Archival rivalry museum record preserves historical data
      await museumSvc.archiveDirectMilestone({
        userId: 'hero-1',
        idempotencyKey: 'legacy_rivalry:test_1',
        category: 'rivalry',
        metricKey: 'legacy_rivalry_wins',
        title: 'Legacy Match Record',
        description: 'Historical duel record preserved in Records Vault.',
        numericValue: 42,
        displayValue: '42 reps',
        trackAsPersonalBest: false,
        sourceActivityRef: 'legacy_rivalry:test_1',
        rarity: 'Rare',
      });
      const museumRes = await fetch(`${baseUrl}/api/museum/records?category=rivalry`, {
        headers: { 'x-lifequest-user-id': 'hero-1' },
      });
      assert.equal(museumRes.status, 200);
      const museumState = await museumRes.json();
      assert.ok(
        Array.isArray(museumState.records) &&
          museumState.records.some((r: any) => r.category === 'rivalry'),
        'Historical rivalry category remains readable in Records Museum'
      );
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
