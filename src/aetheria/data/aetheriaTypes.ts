export type HeroClassId = 'warrior' | 'ranger' | 'monk';
export type HeroGoalId = 'lose_fat' | 'build_muscle' | 'stay_fit';
export type DietTypeId = 'balanced' | 'high_protein' | 'plant_forward' | 'keto';
export type QuestTier = 'daily' | 'weekly' | 'epic';
export type QuestCategory = 'workout' | 'nutrition' | 'habits';
export type QuestStatus = 'available' | 'in_progress' | 'done' | 'locked';
export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ArmoryCategory = 'weapons' | 'armor' | 'buffs' | 'cosmetics';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export type StatKey = 'strength' | 'endurance' | 'vitality' | 'discipline' | 'wisdom';

export type AetheriaTab = 'home' | 'quests' | 'kingdoms' | 'guild' | 'profile';
export type AetheriaSubView =
  | null
  | 'workout'
  | 'nutrition'
  | 'habits'
  | 'armory'
  | 'settings'
  | 'boss-fight';

export interface HeroProfileRecord {
  id: string;
  username: string;
  email: string;
  avatar_url: string;
  heroClass: HeroClassId;
  joinDate: string;
  appearance: {
    skinTone: string;
    hairStyle: string;
    outfitColor: string;
  };
  bodyGoals: {
    age: number;
    heightCm: number;
    weightKg: number;
    goal: HeroGoalId;
    workoutsPerWeek: number;
    dietType: DietTypeId;
  };
}

export interface HeroStats {
  strength: number;
  endurance: number;
  vitality: number;
  discipline: number;
  wisdom: number;
}

export interface QuestRequirement {
  id: string;
  label: string;
  completed: boolean;
}

export interface AetheriaQuest {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  tier: QuestTier;
  category: QuestCategory;
  difficulty: 1 | 2 | 3 | 4 | 5;
  xpReward: number;
  forgeXpReward: number;
  lootLabel?: string;
  progress: number;
  target: number;
  status: QuestStatus;
  expiresIn?: string;
  requirements: QuestRequirement[];
  targetSubView?: AetheriaSubView;
}

export interface ActiveBuff {
  id: string;
  name: string;
  effectLabel: string;
  statBoost: string;
  expiresIn: string;
  color: string;
}

export interface KingdomBoss {
  id: string;
  kingdomId: string;
  kingdomName: string;
  kingdomSubtitle: string;
  bossName: string;
  bossTitle: string;
  recommendedLevel: number;
  unlockedAtLevel: number;
  unlocked: boolean;
  defeated: boolean;
  hpCurrent: number;
  hpMax: number;
  rewardXp: number;
  rewardForgeXp: number;
  rewardLoot: string;
  artUrl: string;
  mapCoords: { xPct: number; yPct: number };
  description: string;
}

export interface DamageLogEntry {
  id: string;
  actor: 'hero' | 'boss';
  label: string;
  amount: number;
  timestamp: string;
}

export interface ArmoryItem {
  id: string;
  name: string;
  category: ArmoryCategory;
  rarity: ItemRarity;
  priceForgeXp: number;
  statLine: string;
  bonusText: string;
  description: string;
  owned: boolean;
  equipped: boolean;
}

export interface WorkoutExercise {
  id: string;
  name: string;
  muscleGroup: string;
  sets: number;
  reps: number;
  weightKg: number;
  cue: string;
}

export interface WorkoutProgram {
  id: string;
  title: string;
  category: 'Recommended' | 'Strength' | 'Cardio' | 'HIIT' | 'Yoga' | 'Custom';
  durationMin: number;
  xpReward: number;
  forgeXpReward: number;
  bossDamageEstimate: number;
  exercises: WorkoutExercise[];
}

export interface LoggedWorkoutSession {
  id: string;
  workout_data: {
    title: string;
    durationSec: number;
    volumeKg: number;
    caloriesBurned: number;
    bossDamageDealt: number;
    xpEarned: number;
    forgeXpEarned: number;
    completedAt: string;
  };
}

export interface FoodCatalogItem {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingLabel: string;
}

export interface LoggedMealEntry {
  id: string;
  dateKey: string;
  slot: MealSlot;
  meal_data: {
    foodId: string;
    name: string;
    servings: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    loggedAt: string;
  };
}

export interface HabitItem {
  id: string;
  name: string;
  icon: 'flame' | 'book' | 'moon' | 'droplet' | 'heart' | 'sun';
  frequency: 'daily' | 'weekdays' | 'weekends';
  reminderTime: string;
  xpReward: number;
  streak: number;
  completedToday: boolean;
  weeklyHeatmap: boolean[]; // 7 days Mon..Sun
}

export interface AetheriaAchievement {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  unlocked: boolean;
  rewardForgeXp: number;
  tier: 'silver' | 'gold' | 'arcane';
}

export interface CurrencyTransaction {
  id: string;
  title: string;
  xpDelta: number;
  forgeXpDelta: number;
  timestamp: string;
  kind: 'earned' | 'spent';
}

export interface GuildMember {
  id: string;
  username: string;
  heroClass: HeroClassId;
  level: number;
  role: 'Commander' | 'Officer' | 'Vanguard' | 'Initiate';
  weeklyXp: number;
  online: boolean;
}

export interface FriendItem {
  id: string;
  username: string;
  heroClass: HeroClassId;
  level: number;
  rank: string;
  online: boolean;
  lastActivity: string;
}

export interface FriendRequestItem {
  id: string;
  username: string;
  level: number;
  heroClass: HeroClassId;
}

export interface ChatMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  isOwn: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timeAgo: string;
  read: boolean;
}

export interface AetheriaSettingsState {
  unitsWeight: 'kg' | 'lb';
  unitsDistance: 'km' | 'mi';
  workoutReminders: boolean;
  hydrationReminders: boolean;
  habitReminderTime: string;
  publicProfile: boolean;
  showGuildActivity: boolean;
  glowIntensity: 'high' | 'subtle';
  reducedMotion: boolean;
}

export interface GameStateData {
  level: number;
  xp: number;
  xpToNext: number;
  forgeXp: number;
  aetherPoints: number;
  rankTitle: string;
  streakDays: number;
  weekStreakDots: Array<{ day: string; state: 'done' | 'today' | 'missed' }>;
  stats: HeroStats;
  heroHp: number;
  heroHpMax: number;
  quests: AetheriaQuest[];
  buffs: ActiveBuff[];
  kingdoms: KingdomBoss[];
  activeKingdomId: string;
  damageFeed: DamageLogEntry[];
  armory: ArmoryItem[];
  habits: HabitItem[];
  meals: LoggedMealEntry[];
  waterGlassesByDate: Record<string, number>;
  workoutSessions: LoggedWorkoutSession[];
  achievements: AetheriaAchievement[];
  transactions: CurrencyTransaction[];
  weightHistory: Array<{ label: string; weightKg: number }>;
  weeklyXpHistory: Array<{ day: string; xp: number }>;
  guild: {
    joined: boolean;
    name: string;
    motto: string;
    weeklyGoalXp: number;
    weeklyProgressXp: number;
    members: GuildMember[];
  };
  friends: FriendItem[];
  friendRequests: FriendRequestItem[];
  chatMessages: ChatMessageItem[];
  notifications: NotificationItem[];
  tutorialCompleted: boolean;
}
