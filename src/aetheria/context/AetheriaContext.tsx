import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  AetheriaSettingsState,
  AetheriaSubView,
  AetheriaTab,
  FoodCatalogItem,
  GameStateData,
  HabitItem,
  HeroProfileRecord,
  MealSlot,
  StatKey,
} from '../data/aetheriaTypes';
import {
  getDateKeyOffset,
  INITIAL_GAME_STATE,
  INITIAL_HERO_PROFILE,
  INITIAL_SETTINGS_STATE,
} from '../data/initialAetheriaData';

export type AppFlowRoute = 'splash' | 'auth' | 'onboarding' | 'app';

export interface ToastItem {
  id: string;
  title: string;
  subtitle?: string;
  tone: 'violet' | 'gold' | 'success' | 'danger';
}

export interface FloatingXpItem {
  id: string;
  xp: number;
  forgeXp: number;
}

export interface LevelUpPayload {
  newLevel: number;
  xpOverflow: number;
}

interface AetheriaContextValue {
  route: AppFlowRoute;
  setRoute: (r: AppFlowRoute) => void;
  activeTab: AetheriaTab;
  setActiveTab: (t: AetheriaTab) => void;
  subView: AetheriaSubView;
  setSubView: (s: AetheriaSubView) => void;
  profile: HeroProfileRecord;
  game: GameStateData;
  settings: AetheriaSettingsState;
  isQuickLogOpen: boolean;
  setQuickLogOpen: (open: boolean) => void;
  isNotificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  isOffline: boolean;
  setIsOffline: (v: boolean) => void;
  isLoadingSkeleton: boolean;
  triggerLoadingPreview: () => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  floatingXp: FloatingXpItem[];
  levelUpEvent: LevelUpPayload | null;
  dismissLevelUp: () => void;
  startLoginAsDemo: () => void;
  completeAuthLogin: (email: string) => void;
  startSignUpOnboarding: (email: string, username: string) => void;
  finishCharacterCreation: (nextProfile: Partial<HeroProfileRecord>) => void;
  grantRewards: (params: {
    xp: number;
    forgeXp?: number;
    stat?: StatKey;
    statDelta?: number;
    title: string;
    bossDamage?: number;
  }) => void;
  completeWorkoutSession: (params: {
    title: string;
    durationSec: number;
    volumeKg: number;
    caloriesBurned: number;
    xpEarned: number;
    forgeXpEarned: number;
    bossDamageDealt: number;
  }) => void;
  logMeal: (dateKey: string, slot: MealSlot, food: FoodCatalogItem, servings: number) => void;
  addWaterGlass: (dateKey: string) => void;
  toggleHabit: (habitId: string) => void;
  addHabit: (input: {
    name: string;
    icon: HabitItem['icon'];
    frequency: HabitItem['frequency'];
    reminderTime: string;
  }) => void;
  acceptQuest: (questId: string) => void;
  completeQuest: (questId: string) => void;
  buyArmoryItem: (itemId: string) => { ok: boolean; error?: string };
  equipArmoryItem: (itemId: string) => void;
  selectKingdom: (kingdomId: string) => void;
  strikeBoss: (kingdomId: string, damage: number, label: string) => { victory: boolean; defeat: boolean };
  recoverHeroHp: () => void;
  resetBossFight: (kingdomId: string) => void;
  acceptFriendRequest: (reqId: string) => void;
  declineFriendRequest: (reqId: string) => void;
  addFriendByUsername: (username: string) => boolean;
  sendGuildChatMessage: (text: string) => void;
  toggleGuildMembership: () => void;
  markAllNotificationsRead: () => void;
  dismissTutorial: () => void;
  updateProfile: (patch: Partial<HeroProfileRecord>) => void;
  updateSettings: (patch: Partial<AetheriaSettingsState>) => void;
  resetDemoState: () => void;
  logout: () => void;
  deleteAccount: () => void;
}

const STORAGE_KEY = 'lifequest_aetheria_prototype_v1';

const AetheriaContext = createContext<AetheriaContextValue | null>(null);

function computeRankFromAether(points: number): string {
  if (points >= 4000) return 'Mythic I';
  if (points >= 3200) return 'Platinum II';
  if (points >= 2500) return 'Gold I';
  if (points >= 2100) return 'Gold III';
  if (points >= 1900) return 'Silver II';
  return 'Silver III';
}

export const AetheriaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<AppFlowRoute>('splash');
  const [activeTab, setActiveTabState] = useState<AetheriaTab>('home');
  const [subView, setSubView] = useState<AetheriaSubView>(null);

  const [profile, setProfile] = useState<HeroProfileRecord>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.profile?.username) return parsed.profile;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_HERO_PROFILE;
  });

  const [game, setGame] = useState<GameStateData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.game?.level) return parsed.game;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_GAME_STATE;
  });

  const [settings, setSettings] = useState<AetheriaSettingsState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.settings) return { ...INITIAL_SETTINGS_STATE, ...parsed.settings };
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_SETTINGS_STATE;
  });

  const [isQuickLogOpen, setQuickLogOpen] = useState(false);
  const [isNotificationsOpen, setNotificationsOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [isLoadingSkeleton, setIsLoadingSkeleton] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [floatingXp, setFloatingXp] = useState<FloatingXpItem[]>([]);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpPayload | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ profile, game, settings }));
    } catch {
      // ignore quota errors
    }
  }, [profile, game, settings]);

  const setActiveTab = useCallback((t: AetheriaTab) => {
    setSubView(null);
    setActiveTabState(t);
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts(prev => [{ ...toast, id }, ...prev].slice(0, 3));
    setTimeout(() => {
      setToasts(prev => prev.filter(item => item.id !== id));
    }, 3200);
  }, []);

  const spawnFloatingXp = useCallback((xp: number, forgeXp: number) => {
    if (xp <= 0 && forgeXp <= 0) return;
    const id = `fx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setFloatingXp(prev => [...prev, { id, xp, forgeXp }]);
    setTimeout(() => {
      setFloatingXp(prev => prev.filter(item => item.id !== id));
    }, 1400);
  }, []);

  const triggerLoadingPreview = useCallback(() => {
    setIsLoadingSkeleton(true);
    setTimeout(() => setIsLoadingSkeleton(false), 1100);
  }, []);

  const dismissLevelUp = useCallback(() => setLevelUpEvent(null), []);

  const grantRewards = useCallback(
    (params: {
      xp: number;
      forgeXp?: number;
      stat?: StatKey;
      statDelta?: number;
      title: string;
      bossDamage?: number;
    }) => {
      const xpGain = Math.max(0, Math.round(params.xp));
      const forgeGain = Math.max(0, Math.round(params.forgeXp ?? 0));
      const dmg = Math.max(0, Math.round(params.bossDamage ?? 0));

      // Sound cue: xp_gain_ding.wav
      spawnFloatingXp(xpGain, forgeGain);

      let triggeredLevelUp: LevelUpPayload | null = null;

      setGame(prev => {
        let nextLevel = prev.level;
        let nextXp = prev.xp + xpGain;
        let nextXpToNext = prev.xpToNext;

        while (nextXp >= nextXpToNext) {
          nextXp -= nextXpToNext;
          nextLevel += 1;
          nextXpToNext = Math.round(nextXpToNext * 1.15);
          triggeredLevelUp = { newLevel: nextLevel, xpOverflow: nextXp };
        }

        const nextStats = { ...prev.stats };
        if (params.stat && params.statDelta) {
          nextStats[params.stat] = nextStats[params.stat] + params.statDelta;
        }

        const nextAether = prev.aetherPoints + Math.round(xpGain * 0.4);

        const nextKingdoms = prev.kingdoms.map(k => {
          const unlocked = nextLevel >= k.unlockedAtLevel;
          if (dmg > 0 && k.id === prev.activeKingdomId && unlocked && !k.defeated) {
            const hpLeft = Math.max(0, k.hpCurrent - dmg);
            return { ...k, unlocked, hpCurrent: hpLeft, defeated: hpLeft === 0 };
          }
          return { ...k, unlocked };
        });

        const nextFeed =
          dmg > 0
            ? [
                {
                  id: `dmg_${Date.now()}`,
                  actor: 'hero' as const,
                  label: `${params.title} dealt Boss Strike`,
                  amount: dmg,
                  timestamp: 'Just now',
                },
                ...prev.damageFeed,
              ].slice(0, 15)
            : prev.damageFeed;

        return {
          ...prev,
          level: nextLevel,
          xp: nextXp,
          xpToNext: nextXpToNext,
          forgeXp: prev.forgeXp + forgeGain,
          aetherPoints: nextAether,
          rankTitle: computeRankFromAether(nextAether),
          stats: nextStats,
          kingdoms: nextKingdoms,
          damageFeed: nextFeed,
          transactions: [
            {
              id: `tx_${Date.now()}`,
              title: params.title,
              xpDelta: xpGain,
              forgeXpDelta: forgeGain,
              timestamp: 'Just now',
              kind: 'earned' as const,
            },
            ...prev.transactions,
          ].slice(0, 30),
        };
      });

      if (triggeredLevelUp) {
        // Sound cue: level_up_fanfare.wav
        setLevelUpEvent(triggeredLevelUp);
      }
    },
    [spawnFloatingXp]
  );

  const startLoginAsDemo = useCallback(() => {
    setProfile(INITIAL_HERO_PROFILE);
    setGame(INITIAL_GAME_STATE);
    setActiveTabState('home');
    setSubView(null);
    setRoute('app');
    pushToast({
      title: 'Welcome back, Kael!',
      subtitle: 'Your 7-day flame streak is burning bright.',
      tone: 'violet',
    });
  }, [pushToast]);

  const completeAuthLogin = useCallback(
    (email: string) => {
      setProfile(prev => ({ ...prev, email }));
      setActiveTabState('home');
      setSubView(null);
      setRoute('app');
      pushToast({
        title: 'Portal Opened',
        subtitle: 'Entered World of Aetheria.',
        tone: 'violet',
      });
    },
    [pushToast]
  );

  const startSignUpOnboarding = useCallback((email: string, username: string) => {
    setProfile(prev => ({
      ...prev,
      email,
      username: username.trim() || 'AetherHero',
    }));
    setRoute('onboarding');
  }, []);

  const finishCharacterCreation = useCallback(
    (nextProfile: Partial<HeroProfileRecord>) => {
      setProfile(prev => ({ ...prev, ...nextProfile }));
      setGame(prev => ({ ...prev, tutorialCompleted: false }));
      setActiveTabState('home');
      setSubView(null);
      setRoute('app');
      pushToast({
        title: 'Hero Forged!',
        subtitle: 'Your first quest in Aetheria awaits.',
        tone: 'gold',
      });
    },
    [pushToast]
  );

  const completeWorkoutSession = useCallback(
    (params: {
      title: string;
      durationSec: number;
      volumeKg: number;
      caloriesBurned: number;
      xpEarned: number;
      forgeXpEarned: number;
      bossDamageDealt: number;
    }) => {
      setGame(prev => ({
        ...prev,
        workoutSessions: [
          {
            id: `ws_${Date.now()}`,
            workout_data: {
              ...params,
              completedAt: 'Just now',
            },
          },
          ...prev.workoutSessions,
        ],
        quests: prev.quests.map(q =>
          q.id === 'q-daily-workout'
            ? {
                ...q,
                progress: 1,
                status: 'done' as const,
                requirements: q.requirements.map(r => ({ ...r, completed: true })),
              }
            : q.id === 'q-weekly-iron'
            ? {
                ...q,
                progress: Math.min(q.target, q.progress + 1),
                status: q.progress + 1 >= q.target ? ('done' as const) : ('in_progress' as const),
              }
            : q
        ),
        weekStreakDots: prev.weekStreakDots.map(d =>
          d.state === 'today' ? { ...d, state: 'done' as const } : d
        ),
      }));

      grantRewards({
        xp: params.xpEarned,
        forgeXp: params.forgeXpEarned,
        stat: 'strength',
        statDelta: 1,
        title: `Workout: ${params.title}`,
        bossDamage: params.bossDamageDealt,
      });
    },
    [grantRewards]
  );

  const logMeal = useCallback(
    (dateKey: string, slot: MealSlot, food: FoodCatalogItem, servings: number) => {
      const mult = Math.max(0.5, servings);
      const calories = Math.round(food.calories * mult);
      const protein = Math.round(food.protein * mult);
      const carbs = Math.round(food.carbs * mult);
      const fat = Math.round(food.fat * mult);

      const nowTime = new Date().toTimeString().slice(0, 5);

      setGame(prev => {
        const nextMeals = [
          {
            id: `meal_${Date.now()}`,
            dateKey,
            slot,
            meal_data: {
              foodId: food.id,
              name: food.name,
              servings: mult,
              calories,
              protein,
              carbs,
              fat,
              loggedAt: nowTime,
            },
          },
          ...prev.meals,
        ];
        const todayProtein = nextMeals
          .filter(m => m.dateKey === getDateKeyOffset(0))
          .reduce((acc, m) => acc + m.meal_data.protein, 0);

        return {
          ...prev,
          meals: nextMeals,
          quests: prev.quests.map(q =>
            q.id === 'q-daily-nutrition'
              ? {
                  ...q,
                  progress: Math.min(q.target, todayProtein),
                  subtitle: `Nutrition · ${todayProtein} / ${q.target}g Protein`,
                  status: todayProtein >= q.target ? ('done' as const) : ('in_progress' as const),
                }
              : q
          ),
        };
      });

      grantRewards({
        xp: 45,
        forgeXp: 20,
        stat: 'vitality',
        statDelta: 1,
        title: `Logged ${food.name}`,
      });
      pushToast({
        title: `${food.name} Logged`,
        subtitle: `+${calories} kcal · +${protein}g protein · +45 XP`,
        tone: 'success',
      });
    },
    [grantRewards, pushToast]
  );

  const addWaterGlass = useCallback(
    (dateKey: string) => {
      let nextCount = 0;
      setGame(prev => {
        const current = prev.waterGlassesByDate[dateKey] ?? 0;
        nextCount = Math.min(8, current + 1);
        return {
          ...prev,
          waterGlassesByDate: { ...prev.waterGlassesByDate, [dateKey]: nextCount },
          quests: prev.quests.map(q =>
            q.id === 'q-daily-hydration' && dateKey === getDateKeyOffset(0)
              ? {
                  ...q,
                  progress: nextCount,
                  subtitle: `Hydration · ${nextCount} / 8 Glasses`,
                  status: nextCount >= 8 ? ('done' as const) : ('in_progress' as const),
                }
              : q
          ),
        };
      });
      // Sound cue: water_fill_chime.wav
      grantRewards({
        xp: 20,
        forgeXp: 10,
        stat: 'endurance',
        statDelta: 0,
        title: 'Hydration (+250ml)',
      });
      pushToast({
        title: 'Hydration Vessel Filled',
        subtitle: `${nextCount}/8 glasses today (+20 XP)`,
        tone: 'violet',
      });
    },
    [grantRewards, pushToast]
  );

  const toggleHabit = useCallback(
    (habitId: string) => {
      let habitName = '';
      let habitXp = 40;
      let becameDone = false;

      setGame(prev => {
        const nextHabits = prev.habits.map(h => {
          if (h.id !== habitId) return h;
          habitName = h.name;
          habitXp = h.xpReward;
          becameDone = !h.completedToday;
          const nextHeatmap = [...h.weeklyHeatmap];
          nextHeatmap[6] = becameDone;
          return {
            ...h,
            completedToday: becameDone,
            streak: becameDone ? h.streak + 1 : Math.max(0, h.streak - 1),
            weeklyHeatmap: nextHeatmap,
          };
        });

        const doneCount = nextHabits.filter(h => h.completedToday).length;
        return {
          ...prev,
          habits: nextHabits,
          quests: prev.quests.map(q =>
            q.id === 'q-daily-habits'
              ? {
                  ...q,
                  progress: Math.min(q.target, doneCount),
                  subtitle: `Habits · ${Math.min(q.target, doneCount)} / ${q.target} Rituals Done`,
                  status: doneCount >= q.target ? ('done' as const) : ('in_progress' as const),
                }
              : q
          ),
        };
      });

      if (becameDone && habitName) {
        grantRewards({
          xp: habitXp,
          forgeXp: 20,
          stat: 'discipline',
          statDelta: 1,
          title: `Habit: ${habitName}`,
        });
        pushToast({
          title: 'Ritual Completed!',
          subtitle: `${habitName} (+${habitXp} XP)`,
          tone: 'success',
        });
      }
    },
    [grantRewards, pushToast]
  );

  const addHabit = useCallback(
    (input: {
      name: string;
      icon: HabitItem['icon'];
      frequency: HabitItem['frequency'];
      reminderTime: string;
    }) => {
      const next: HabitItem = {
        id: `hab_${Date.now()}`,
        name: input.name.trim(),
        icon: input.icon,
        frequency: input.frequency,
        reminderTime: input.reminderTime,
        xpReward: 50,
        streak: 1,
        completedToday: false,
        weeklyHeatmap: [false, false, false, false, false, false, false],
      };
      setGame(prev => ({ ...prev, habits: [next, ...prev.habits] }));
      pushToast({
        title: 'New Habit Created',
        subtitle: `${next.name} added to your daily ritual list.`,
        tone: 'violet',
      });
    },
    [pushToast]
  );

  const acceptQuest = useCallback(
    (questId: string) => {
      setGame(prev => ({
        ...prev,
        quests: prev.quests.map(q =>
          q.id === questId && q.status === 'available' ? { ...q, status: 'in_progress' as const } : q
        ),
      }));
      pushToast({ title: 'Quest Accepted', subtitle: 'Tracked in Today’s Quests.', tone: 'violet' });
    },
    [pushToast]
  );

  const completeQuest = useCallback(
    (questId: string) => {
      const targetQuest = game.quests.find(q => q.id === questId);
      if (!targetQuest || targetQuest.status === 'done' || targetQuest.status === 'locked') return;

      setGame(prev => ({
        ...prev,
        quests: prev.quests.map(q =>
          q.id === questId
            ? {
                ...q,
                progress: q.target,
                status: 'done' as const,
                requirements: q.requirements.map(r => ({ ...r, completed: true })),
              }
            : q
        ),
      }));

      grantRewards({
        xp: targetQuest.xpReward,
        forgeXp: targetQuest.forgeXpReward,
        stat: targetQuest.category === 'workout' ? 'strength' : targetQuest.category === 'nutrition' ? 'vitality' : 'discipline',
        statDelta: 1,
        title: `Quest: ${targetQuest.title}`,
        bossDamage: targetQuest.category === 'workout' ? 280 : 120,
      });

      pushToast({
        title: 'Quest Completed!',
        subtitle: `+${targetQuest.xpReward} XP · +${targetQuest.forgeXpReward} Forge XP`,
        tone: 'gold',
      });
    },
    [game.quests, grantRewards, pushToast]
  );

  const buyArmoryItem = useCallback(
    (itemId: string) => {
      const item = game.armory.find(i => i.id === itemId);
      if (!item) return { ok: false, error: 'Item not found.' };
      if (item.owned) return { ok: false, error: 'You already own this item.' };
      if (game.forgeXp < item.priceForgeXp) {
        return {
          ok: false,
          error: `Need ${(item.priceForgeXp - game.forgeXp).toLocaleString()} more Forge XP.`,
        };
      }

      setGame(prev => {
        const isConsumeBuff = item.category === 'buffs';
        const nextBuffs = isConsumeBuff
          ? [
              {
                id: `buff_${Date.now()}`,
                name: item.name,
                effectLabel: item.statLine,
                statBoost: 'Active Consumable',
                expiresIn: '24h left',
                color: '#A78BFA',
              },
              ...prev.buffs,
            ]
          : prev.buffs;

        return {
          ...prev,
          forgeXp: prev.forgeXp - item.priceForgeXp,
          buffs: nextBuffs,
          armory: prev.armory.map(i => {
            if (i.id === itemId) return { ...i, owned: !isConsumeBuff, equipped: !isConsumeBuff };
            if (!isConsumeBuff && i.category === item.category) return { ...i, equipped: false };
            return i;
          }),
          transactions: [
            {
              id: `tx_${Date.now()}`,
              title: `Purchased ${item.name}`,
              xpDelta: 0,
              forgeXpDelta: -item.priceForgeXp,
              timestamp: 'Just now',
              kind: 'spent' as const,
            },
            ...prev.transactions,
          ],
        };
      });

      // Sound cue: purchase_sparkle.wav
      pushToast({
        title: `${item.name} Acquired!`,
        subtitle: item.category === 'buffs' ? 'Buff activated immediately.' : 'Equipped to your hero.',
        tone: 'gold',
      });
      return { ok: true };
    },
    [game.armory, game.forgeXp, pushToast]
  );

  const equipArmoryItem = useCallback(
    (itemId: string) => {
      const item = game.armory.find(i => i.id === itemId);
      if (!item || !item.owned) return;
      setGame(prev => ({
        ...prev,
        armory: prev.armory.map(i => {
          if (i.id === itemId) return { ...i, equipped: true };
          if (i.category === item.category) return { ...i, equipped: false };
          return i;
        }),
      }));
      pushToast({ title: `Equipped ${item.name}`, subtitle: item.statLine, tone: 'violet' });
    },
    [game.armory, pushToast]
  );

  const selectKingdom = useCallback((kingdomId: string) => {
    setGame(prev => ({ ...prev, activeKingdomId: kingdomId }));
  }, []);

  const strikeBoss = useCallback(
    (kingdomId: string, damage: number, label: string) => {
      let victory = false;
      let defeat = false;
      const bossObj = game.kingdoms.find(k => k.id === kingdomId);
      if (!bossObj) return { victory: false, defeat: false };

      const bossStrikeBack = Math.round(55 + bossObj.recommendedLevel * 5);

      setGame(prev => {
        const target = prev.kingdoms.find(k => k.id === kingdomId);
        if (!target || target.defeated) return prev;
        const hpLeft = Math.max(0, target.hpCurrent - damage);
        victory = hpLeft === 0;
        const nextHeroHp = victory ? prev.heroHp : Math.max(0, prev.heroHp - bossStrikeBack);
        defeat = !victory && nextHeroHp === 0;

        return {
          ...prev,
          heroHp: nextHeroHp,
          kingdoms: prev.kingdoms.map(k =>
            k.id === kingdomId ? { ...k, hpCurrent: hpLeft, defeated: victory } : k
          ),
          damageFeed: [
            {
              id: `dmg_h_${Date.now()}`,
              actor: 'hero' as const,
              label,
              amount: damage,
              timestamp: 'Just now',
            },
            ...(victory
              ? []
              : [
                  {
                    id: `dmg_b_${Date.now() + 1}`,
                    actor: 'boss' as const,
                    label: `${target.bossName} countered`,
                    amount: bossStrikeBack,
                    timestamp: 'Just now',
                  },
                ]),
            ...prev.damageFeed,
          ].slice(0, 16),
        };
      });

      if (victory) {
        grantRewards({
          xp: bossObj.rewardXp,
          forgeXp: bossObj.rewardForgeXp,
          stat: 'strength',
          statDelta: 2,
          title: `Defeated ${bossObj.bossName}`,
        });
      }
      return { victory, defeat };
    },
    [game.kingdoms, grantRewards]
  );

  const recoverHeroHp = useCallback(() => {
    setGame(prev => ({ ...prev, heroHp: prev.heroHpMax }));
    pushToast({ title: 'Hero Energy Restored', subtitle: 'Ready to re-enter the Boss Arena.', tone: 'success' });
  }, [pushToast]);

  const resetBossFight = useCallback((kingdomId: string) => {
    setGame(prev => ({
      ...prev,
      heroHp: prev.heroHpMax,
      kingdoms: prev.kingdoms.map(k =>
        k.id === kingdomId ? { ...k, hpCurrent: k.hpMax, defeated: false } : k
      ),
    }));
  }, []);

  const acceptFriendRequest = useCallback(
    (reqId: string) => {
      setGame(prev => {
        const req = prev.friendRequests.find(r => r.id === reqId);
        if (!req) return prev;
        return {
          ...prev,
          friendRequests: prev.friendRequests.filter(r => r.id !== reqId),
          friends: [
            {
              id: req.id,
              username: req.username,
              heroClass: req.heroClass,
              level: req.level,
              rank: 'Silver III',
              online: true,
              lastActivity: 'Joined your friend list · Just now',
            },
            ...prev.friends,
          ],
        };
      });
      pushToast({ title: 'Friend Added', subtitle: 'Now visible on your Friends Leaderboard.', tone: 'success' });
    },
    [pushToast]
  );

  const declineFriendRequest = useCallback((reqId: string) => {
    setGame(prev => ({
      ...prev,
      friendRequests: prev.friendRequests.filter(r => r.id !== reqId),
    }));
  }, []);

  const addFriendByUsername = useCallback(
    (username: string) => {
      const clean = username.trim();
      if (!clean) return false;
      setGame(prev => ({
        ...prev,
        friends: [
          {
            id: `fr_${Date.now()}`,
            username: clean,
            heroClass: 'ranger' as const,
            level: 11,
            rank: 'Silver II',
            online: true,
            lastActivity: 'Invited to Aetheria party · Just now',
          },
          ...prev.friends,
        ],
      }));
      pushToast({ title: `Added ${clean}`, subtitle: 'Party invite & leaderboard link active.', tone: 'violet' });
      return true;
    },
    [pushToast]
  );

  const sendGuildChatMessage = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const nowTime = new Date().toTimeString().slice(0, 5);
      setGame(prev => ({
        ...prev,
        chatMessages: [
          ...prev.chatMessages,
          {
            id: `c_${Date.now()}`,
            senderId: profile.id,
            senderName: profile.username,
            text: clean,
            timestamp: nowTime,
            isOwn: true,
          },
        ],
      }));
    },
    [profile.id, profile.username]
  );

  const toggleGuildMembership = useCallback(() => {
    setGame(prev => ({
      ...prev,
      guild: { ...prev.guild, joined: !prev.guild.joined },
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setGame(prev => ({
      ...prev,
      notifications: prev.notifications.map(n => ({ ...n, read: true })),
    }));
  }, []);

  const dismissTutorial = useCallback(() => {
    setGame(prev => ({ ...prev, tutorialCompleted: true }));
  }, []);

  const updateProfile = useCallback((patch: Partial<HeroProfileRecord>) => {
    setProfile(prev => ({ ...prev, ...patch }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AetheriaSettingsState>) => {
    setSettings(prev => ({ ...prev, ...patch }));
  }, []);

  const resetDemoState = useCallback(() => {
    setProfile(INITIAL_HERO_PROFILE);
    setGame(INITIAL_GAME_STATE);
    setSettings(INITIAL_SETTINGS_STATE);
    localStorage.removeItem(STORAGE_KEY);
    pushToast({ title: 'Demo State Reset', subtitle: 'Restored Kael Level 12 showcase data.', tone: 'violet' });
  }, [pushToast]);

  const logout = useCallback(() => {
    setSubView(null);
    setRoute('auth');
    pushToast({ title: 'Signed Out', subtitle: 'See you back in Aetheria soon.', tone: 'violet' });
  }, [pushToast]);

  const deleteAccount = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setProfile(INITIAL_HERO_PROFILE);
    setGame(INITIAL_GAME_STATE);
    setSubView(null);
    setRoute('auth');
    pushToast({ title: 'Account Cleared', subtitle: 'Local hero session removed.', tone: 'danger' });
  }, [pushToast]);

  return (
    <AetheriaContext.Provider
      value={{
        route,
        setRoute,
        activeTab,
        setActiveTab,
        subView,
        setSubView,
        profile,
        game,
        settings,
        isQuickLogOpen,
        setQuickLogOpen,
        isNotificationsOpen,
        setNotificationsOpen,
        isOffline,
        setIsOffline,
        isLoadingSkeleton,
        triggerLoadingPreview,
        toasts,
        pushToast,
        floatingXp,
        levelUpEvent,
        dismissLevelUp,
        startLoginAsDemo,
        completeAuthLogin,
        startSignUpOnboarding,
        finishCharacterCreation,
        grantRewards,
        completeWorkoutSession,
        logMeal,
        addWaterGlass,
        toggleHabit,
        addHabit,
        acceptQuest,
        completeQuest,
        buyArmoryItem,
        equipArmoryItem,
        selectKingdom,
        strikeBoss,
        recoverHeroHp,
        resetBossFight,
        acceptFriendRequest,
        declineFriendRequest,
        addFriendByUsername,
        sendGuildChatMessage,
        toggleGuildMembership,
        markAllNotificationsRead,
        dismissTutorial,
        updateProfile,
        updateSettings,
        resetDemoState,
        logout,
        deleteAccount,
      }}
    >
      {children}
    </AetheriaContext.Provider>
  );
};

export function useAetheria(): AetheriaContextValue {
  const ctx = useContext(AetheriaContext);
  if (!ctx) throw new Error('useAetheria must be used within AetheriaProvider');
  return ctx;
}
