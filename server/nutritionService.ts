import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import type { DietaryPreference, Meal, MealType } from '../src/types/game.ts';

interface StoredMealRecord extends Meal {
  userId: string;
  periodKey: string;
  idempotencyKey?: string;
  xpAwarded: number;
  goldAwarded: number;
  aetherPointsAwarded: number;
}

interface StoredWaterDay {
  glassesCount: number;
  goalClaimed: boolean;
  updatedAt: string;
}

interface NutritionLedgerFile {
  meals: StoredMealRecord[];
  waterByUserDay: Record<string, StoredWaterDay>;
}

const MAX_REWARDED_MEALS_PER_DAY = 5;
const MEAL_XP_REWARD = 25;
const MEAL_GOLD_REWARD = 20;
const MEAL_AETHER_REWARD = 10;
const HYDRATION_GOAL_GLASSES = 8;
const HYDRATION_GOAL_XP = 30;
const HYDRATION_GOAL_GOLD = 25;

const VALID_MEAL_TYPES = new Set<MealType>(['breakfast', 'lunch', 'dinner', 'snack']);
const VALID_DIET_CATEGORIES = new Set<DietaryPreference>([
  'vegetarian',
  'vegan',
  'eggetarian',
  'non_vegetarian',
  'other',
]);

const getPeriodKey = (timezone?: string): string => {
  const tz = typeof timezone === 'string' && timezone.trim() ? timezone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    const d = parts.find(p => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback to UTC date
  }
  return new Date().toISOString().slice(0, 10);
};

export function createNutritionService(
  rootDir: string,
  deps?: {
    creditGold?: (
      userId: string,
      amount: number,
      source: string,
      idempotencyKey?: string
    ) => Promise<any>;
  }
) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_nutrition.json');
  let queueLock: Promise<void> = Promise.resolve();

  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = queueLock;
    queueLock = new Promise<void>(resolve => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const readLedger = (): NutritionLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const raw = fs.readFileSync(LEDGER_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          meals: Array.isArray(parsed?.meals) ? parsed.meals : [],
          waterByUserDay:
            parsed?.waterByUserDay && typeof parsed.waterByUserDay === 'object'
              ? parsed.waterByUserDay
              : {},
        };
      }
    } catch {
      // ignore corrupted file
    }
    return { meals: [], waterByUserDay: {} };
  };

  const writeLedger = (ledger: NutritionLedgerFile) => {
    const tmp = `${LEDGER_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2), 'utf8');
    fs.renameSync(tmp, LEDGER_PATH);
  };

  const registerRoutes = (app: Express) => {
    app.get('/api/nutrition/state', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : 'UTC';
      const periodKey = getPeriodKey(timezone);
      const waterKey = `${auth.userId}:${periodKey}`;

      const state = await withLock(() => {
        const ledger = readLedger();
        const userMeals = ledger.meals
          .filter(m => m.userId === auth.userId)
          .slice(0, 60)
          .map(m => ({
            id: m.id,
            mealType: m.mealType,
            title: m.title,
            foodItems: m.foodItems,
            dietaryCategory: m.dietaryCategory,
            balancedNotes: m.balancedNotes,
            timestamp: m.timestamp,
            nutritionEstimate: m.nutritionEstimate,
          }));
        const todayMealsCount = ledger.meals.filter(
          m => m.userId === auth.userId && m.periodKey === periodKey
        ).length;
        const water = ledger.waterByUserDay[waterKey] || {
          glassesCount: 0,
          goalClaimed: false,
          updatedAt: new Date().toISOString(),
        };

        return {
          meals: userMeals,
          waterGlasses: water.glassesCount,
          hydrationGoalClaimed: water.goalClaimed,
          todayMealsCount,
          maxRewardedMealsPerDay: MAX_REWARDED_MEALS_PER_DAY,
          periodKey,
        };
      });

      res.json({ success: true, ...state });
    });

    app.post('/api/nutrition/log', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const title = String(body.title || '').trim().slice(0, 120);
      if (title.length < 2) {
        res.status(400).json({ success: false, error: 'Please enter a meal name.' });
        return;
      }

      const mealType = VALID_MEAL_TYPES.has(body.mealType) ? (body.mealType as MealType) : 'lunch';
      const dietaryCategory = VALID_DIET_CATEGORIES.has(body.dietaryCategory)
        ? (body.dietaryCategory as DietaryPreference)
        : 'vegetarian';
      const foodItems = Array.isArray(body.foodItems)
        ? body.foodItems.map((x: any) => String(x || '').trim().slice(0, 80)).filter(Boolean).slice(0, 20)
        : [];
      const balancedNotes = String(
        body.balancedNotes || 'Wholesome balanced meal fuel logged in Aetheria.'
      )
        .trim()
        .slice(0, 320);
      const timezone = typeof body.timezone === 'string' ? body.timezone : 'UTC';
      const periodKey = getPeriodKey(timezone);
      const idempotencyKey =
        typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
          ? body.idempotencyKey.trim().slice(0, 120)
          : undefined;
      const nutritionEstimate =
        body.nutritionEstimate && typeof body.nutritionEstimate === 'object'
          ? body.nutritionEstimate
          : undefined;

      const outcome = await withLock(async () => {
        const ledger = readLedger();

        if (idempotencyKey) {
          const existing = ledger.meals.find(
            m => m.userId === auth.userId && m.idempotencyKey === idempotencyKey
          );
          if (existing) {
            return {
              deduplicated: true,
              dailyCapReached: existing.xpAwarded === 0 && existing.goldAwarded === 0,
              meal: existing,
            };
          }
        }

        const todayCount = ledger.meals.filter(
          m => m.userId === auth.userId && m.periodKey === periodKey
        ).length;
        const dailyCapReached = todayCount >= MAX_REWARDED_MEALS_PER_DAY;
        const xpAwarded = dailyCapReached ? 0 : MEAL_XP_REWARD;
        const goldAwarded = dailyCapReached ? 0 : MEAL_GOLD_REWARD;
        const aetherPointsAwarded = dailyCapReached ? 0 : MEAL_AETHER_REWARD;

        const nowIso = new Date().toISOString();
        const id = `meal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        const record: StoredMealRecord = {
          id,
          userId: auth.userId!,
          periodKey,
          idempotencyKey,
          mealType,
          title,
          foodItems,
          dietaryCategory,
          balancedNotes,
          timestamp: nowIso,
          nutritionEstimate,
          xpAwarded,
          goldAwarded,
          aetherPointsAwarded,
        };

        ledger.meals.unshift(record);
        if (ledger.meals.length > 1500) {
          ledger.meals = ledger.meals.slice(0, 1500);
        }
        writeLedger(ledger);

        if (goldAwarded > 0 && deps?.creditGold) {
          await deps.creditGold(
            auth.userId!,
            goldAwarded,
            `Meal Logged: ${title}`,
            `meal_gold:${id}`
          );
        }

        return {
          deduplicated: false,
          dailyCapReached,
          meal: record,
        };
      });

      res.json({
        success: true,
        deduplicated: outcome.deduplicated,
        dailyCapReached: outcome.dailyCapReached,
        meal: {
          id: outcome.meal.id,
          mealType: outcome.meal.mealType,
          title: outcome.meal.title,
          foodItems: outcome.meal.foodItems,
          dietaryCategory: outcome.meal.dietaryCategory,
          balancedNotes: outcome.meal.balancedNotes,
          logged_at: outcome.meal.timestamp,
          xp_awarded: outcome.meal.xpAwarded,
          gold_awarded: outcome.meal.goldAwarded,
          aether_points_awarded: outcome.meal.aetherPointsAwarded,
          meal_data: {
            nutritionEstimate: outcome.meal.nutritionEstimate ?? null,
          },
        },
      });
    });

    app.delete('/api/nutrition/meal/:mealId', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const mealId = String(req.params.mealId || '').trim();
      if (!mealId) {
        res.status(400).json({ success: false, error: 'Missing meal ID.' });
        return;
      }

      const removed = await withLock(() => {
        const ledger = readLedger();
        const before = ledger.meals.length;
        ledger.meals = ledger.meals.filter(
          m => !(m.id === mealId && m.userId === auth.userId)
        );
        const changed = ledger.meals.length < before;
        if (changed) writeLedger(ledger);
        return changed;
      });

      res.json({ success: true, removed });
    });

    app.post('/api/nutrition/water', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone : 'UTC';
      const periodKey = getPeriodKey(timezone);
      const waterKey = `${auth.userId}:${periodKey}`;

      const outcome = await withLock(async () => {
        const ledger = readLedger();
        const existing = ledger.waterByUserDay[waterKey] || {
          glassesCount: 0,
          goalClaimed: false,
          updatedAt: new Date().toISOString(),
        };

        const nextGlasses = Math.min(12, existing.glassesCount + 1);
        const goalNewlyClaimed = nextGlasses >= HYDRATION_GOAL_GLASSES && !existing.goalClaimed;

        ledger.waterByUserDay[waterKey] = {
          glassesCount: nextGlasses,
          goalClaimed: existing.goalClaimed || goalNewlyClaimed,
          updatedAt: new Date().toISOString(),
        };
        writeLedger(ledger);

        if (goalNewlyClaimed && deps?.creditGold) {
          await deps.creditGold(
            auth.userId!,
            HYDRATION_GOAL_GOLD,
            'Daily Hydration Goal Reached',
            `hydration_goal:${waterKey}`
          );
        }

        return {
          glassesCount: nextGlasses,
          goalNewlyClaimed,
          xpAwarded: goalNewlyClaimed ? HYDRATION_GOAL_XP : 0,
          goldAwarded: goalNewlyClaimed ? HYDRATION_GOAL_GOLD : 0,
        };
      });

      res.json({ success: true, ...outcome });
    });

    app.post('/api/nutrition/water/reset', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res
          .status(auth.status || 401)
          .json({ success: false, error: auth.error || 'Authentication required.' });
        return;
      }

      const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone : 'UTC';
      const periodKey = getPeriodKey(timezone);
      const waterKey = `${auth.userId}:${periodKey}`;

      await withLock(() => {
        const ledger = readLedger();
        const prev = ledger.waterByUserDay[waterKey];
        ledger.waterByUserDay[waterKey] = {
          glassesCount: 0,
          goalClaimed: Boolean(prev?.goalClaimed),
          updatedAt: new Date().toISOString(),
        };
        writeLedger(ledger);
      });

      res.json({ success: true, glassesCount: 0 });
    });
  };

  return { registerRoutes };
}
