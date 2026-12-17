import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import {
  FREE_PLAYABLE_HERO_IDS,
  PLAYABLE_HEROES,
  getHeroById,
  isHeroPremiumExclusive,
} from '../src/data/heroesData.ts';
import type { HeroEntitlementStatus, PlayableHeroId } from '../src/types/game.ts';

interface StoredHeroRecord {
  selectedHeroId: PlayableHeroId;
  heroLocked: boolean;
  grandfatheredHeroIds: PlayableHeroId[];
  premiumGrantedByAdmin?: boolean;
  updatedAt: string;
}

interface HeroEntitlementLedger {
  users: Record<string, StoredHeroRecord>;
}

const VALID_HERO_IDS = new Set<PlayableHeroId>(PLAYABLE_HEROES.map(h => h.id));

export function createHeroEntitlementService(
  rootDir: string,
  deps?: {
    onHeroUpdated?: (userId: string, heroId: PlayableHeroId) => void;
  }
) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_hero_entitlements.json');
  const PREMIUM_LEDGER_PATH = path.join(rootDir, '.lifequest_premium_prereg.json');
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

  const readLedger = (): HeroEntitlementLedger => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed?.users && typeof parsed.users === 'object') {
          return { users: parsed.users };
        }
      }
    } catch {
      // ignore
    }
    return { users: {} };
  };

  const writeLedger = (ledger: HeroEntitlementLedger) => {
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2), 'utf8');
  };

  const hasVerifiedPremiumEntitlement = (userId: string, ledger?: HeroEntitlementLedger): boolean => {
    const currentLedger = ledger || readLedger();
    if (currentLedger.users[userId]?.premiumGrantedByAdmin === true) {
      return true;
    }
    try {
      if (fs.existsSync(PREMIUM_LEDGER_PATH)) {
        const p = JSON.parse(fs.readFileSync(PREMIUM_LEDGER_PATH, 'utf8'));
        const activeSub = Array.isArray(p?.subscriptions)
          ? p.subscriptions.some(
              (s: any) =>
                s?.userId === userId &&
                s?.status === 'active' &&
                s?.verifiedServerSide === true
            )
          : false;
        if (activeSub) return true;

        const convertedReg = Array.isArray(p?.registrations)
          ? p.registrations.some(
              (r: any) => r?.userId === userId && r?.status === 'converted_to_paid'
            )
          : false;
        if (convertedReg) return true;
      }
    } catch {
      // ignore
    }
    return false;
  };

  const ensureUser = (ledger: HeroEntitlementLedger, userId: string): StoredHeroRecord => {
    if (!ledger.users[userId]) {
      ledger.users[userId] = {
        selectedHeroId: 'fallen_knight',
        heroLocked: false,
        grandfatheredHeroIds: [],
        updatedAt: new Date().toISOString(),
      };
    }
    const u = ledger.users[userId];
    if (!VALID_HERO_IDS.has(u.selectedHeroId)) u.selectedHeroId = 'fallen_knight';
    if (!Array.isArray(u.grandfatheredHeroIds)) u.grandfatheredHeroIds = [];
    return u;
  };

  const buildStatus = (ledger: HeroEntitlementLedger, userId: string): HeroEntitlementStatus => {
    const u = ensureUser(ledger, userId);
    const isPremium = hasVerifiedPremiumEntitlement(userId, ledger);
    const unlockedSet = new Set<PlayableHeroId>(FREE_PLAYABLE_HERO_IDS);
    for (const gh of u.grandfatheredHeroIds) {
      if (VALID_HERO_IDS.has(gh)) unlockedSet.add(gh);
    }
    if (u.heroLocked && VALID_HERO_IDS.has(u.selectedHeroId)) {
      unlockedSet.add(u.selectedHeroId);
    }
    if (isPremium) {
      for (const h of PLAYABLE_HEROES) unlockedSet.add(h.id);
    }
    return {
      userId,
      selectedHeroId: u.selectedHeroId,
      heroLocked: u.heroLocked,
      isPremium,
      unlockedHeroIds: Array.from(unlockedSet),
      grandfatheredHeroIds: [...u.grandfatheredHeroIds],
    };
  };

  // Preserve pre-existing account selection automatically without resetting
  const syncGrandfatheredSelection = async (userId: string, heroId: PlayableHeroId) => {
    if (!userId || !VALID_HERO_IDS.has(heroId)) return;
    await withLock(() => {
      const ledger = readLedger();
      const u = ensureUser(ledger, userId);
      if (!u.heroLocked) {
        u.selectedHeroId = heroId;
        u.heroLocked = true;
      }
      if (!u.grandfatheredHeroIds.includes(heroId)) {
        u.grandfatheredHeroIds.push(heroId);
      }
      u.updatedAt = new Date().toISOString();
      writeLedger(ledger);
    });
  };

  const registerRoutes = (app: Express) => {
    app.get('/api/hero/status', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const status = await withLock(() => {
        const ledger = readLedger();
        const st = buildStatus(ledger, auth.userId!);
        writeLedger(ledger);
        return st;
      });
      res.json({ success: true, status });
    });

    app.post('/api/hero/select', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      // Explicitly reject client-spoofed entitlement claims
      if ('isPremium' in body || 'bypassPremium' in body || 'forceUnlock' in body) {
        res.status(403).json({
          success: false,
          error: 'Forbidden: Premium entitlement is verified server-side only.',
        });
        return;
      }

      const heroId = String(body.heroId || '').trim() as PlayableHeroId;
      if (!VALID_HERO_IDS.has(heroId)) {
        res.status(400).json({ success: false, error: 'Invalid training archetype.' });
        return;
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const u = ensureUser(ledger, auth.userId!);
        const isPremium = hasVerifiedPremiumEntitlement(auth.userId!, ledger);
        const isGrandfathered =
          u.grandfatheredHeroIds.includes(heroId) ||
          (u.heroLocked && u.selectedHeroId === heroId);

        if (isHeroPremiumExclusive(heroId) && !isPremium && !isGrandfathered) {
          return {
            statusCode: 403,
            payload: {
              success: false,
              premiumRequired: true,
              error: `${getHeroById(heroId).name} is a Premium-exclusive training archetype.`,
              status: buildStatus(ledger, auth.userId!),
            },
          };
        }

        u.selectedHeroId = heroId;
        u.heroLocked = true;
        if (!u.grandfatheredHeroIds.includes(heroId)) {
          u.grandfatheredHeroIds.push(heroId);
        }
        u.updatedAt = new Date().toISOString();
        writeLedger(ledger);

        return {
          statusCode: 200,
          heroId,
          payload: {
            success: true,
            characterClass: getHeroById(heroId).mappedClass,
            status: buildStatus(ledger, auth.userId!),
          },
        };
      });

      if (result.statusCode === 200 && result.heroId) {
        deps?.onHeroUpdated?.(auth.userId, result.heroId);
      }
      res.status(result.statusCode).json(result.payload);
    });
  };

  return {
    registerRoutes,
    hasVerifiedPremiumEntitlement,
    syncGrandfatheredSelection,
  };
}
