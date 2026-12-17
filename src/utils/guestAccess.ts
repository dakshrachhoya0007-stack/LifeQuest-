export type PendingAuthDestination = {
  tab: string;
  progressionSubTab?: 'quests' | 'skill-tree';
  questHubSubTab?: 'board' | 'achievements';
  socialSubTab?:
    | 'leaderboard'
    | 'friends'
    | 'activity-feed'
    | 'workout-parties'
    | 'friendships';
};

export const GUEST_ACCESSIBLE_TABS = new Set<string>([
  'battle',
  'guilds',
  'territory-wars',
  'control-board',
]);

export function normalizeCanonicalTab(tab: string): string {
  const t = String(tab || '').trim().toLowerCase();
  if (t === 'rivals') return 'battle';
  if (t === 'territory-wars') return 'guilds';
  if (t === 'marketplace') return 'store';
  if (t === 'dungeons') return 'boss-battles';
  if (t === 'battle-pass') return 'seasons';
  if (t === 'fitness' || t === 'aether-vision') return 'vision-training';
  if (t === 'cards' || t === 'trophies' || t === 'customization') return 'character';
  if (t === 'quests' || t === 'daily-report' || t === 'achievements' || t === 'skill-tree') {
    return 'progression';
  }
  if (
    t === 'leaderboard' ||
    t === 'friends' ||
    t === 'activity-feed' ||
    t === 'workout-parties' ||
    t === 'friendships'
  ) {
    return 'social';
  }
  if (t === 'decisions') return 'events';
  if (t === 'storyline') return 'dashboard';
  return t || 'dashboard';
}

export function isTabAccessibleInGuestMode(tab: string): boolean {
  const normalized = normalizeCanonicalTab(tab);
  return GUEST_ACCESSIBLE_TABS.has(normalized);
}

export function buildPendingDestinationFromTab(tab: string): PendingAuthDestination {
  const raw = String(tab || '').trim().toLowerCase();
  if (raw === 'quests' || raw === 'daily-report') {
    return { tab: 'progression', progressionSubTab: 'quests', questHubSubTab: 'board' };
  }
  if (raw === 'achievements') {
    return { tab: 'progression', progressionSubTab: 'quests', questHubSubTab: 'achievements' };
  }
  if (raw === 'skill-tree') {
    return { tab: 'progression', progressionSubTab: 'skill-tree' };
  }
  if (
    raw === 'leaderboard' ||
    raw === 'friends' ||
    raw === 'activity-feed' ||
    raw === 'workout-parties' ||
    raw === 'friendships'
  ) {
    return { tab: 'social', socialSubTab: raw };
  }
  return { tab: normalizeCanonicalTab(raw) };
}

const LOCKED_SECTION_LABELS: Record<string, { title: string; detail: string }> = {
  dashboard: {
    title: 'Player Dashboard',
    detail: 'Track live XP, daily quests, streaks, and your athlete telemetry.',
  },
  character: {
    title: 'Player Profile',
    detail: 'Customize your profile picture, bio, status, cosmetics, stats, and achievements.',
  },
  store: {
    title: 'Armory Store & Animation FX',
    detail: 'Unlock cosmetic entrance, victory, and XP animation effects with Gold.',
  },
  progression: {
    title: 'Quests, Achievements & Skill Tree',
    detail: 'Complete verified quests and spend Skill Points in the Neural Matrix.',
  },
  'boss-battles': {
    title: '10-Tier Dungeons',
    detail: 'Challenge scaling dungeon bosses fueled by your real-life strength.',
  },
  museum: {
    title: 'Personal Records Vault',
    detail: 'Archive verified personal bests, milestones, and historical records.',
  },
  'fitness-intelligence': {
    title: 'Fitness Intelligence',
    detail: 'Log workouts, track progressive overload, and review analytics.',
  },
  'vision-training': {
    title: 'Vision Camera Training',
    detail: 'Count verified bodyweight reps privately on-device with live form AI.',
  },
  nutrition: {
    title: 'Nutrition & Hydration',
    detail: 'Track meals, macro targets, and daily hydration rewards.',
  },
  mentor: {
    title: 'AI Fitness Mentor',
    detail: 'Get tailored workout plans and weekly training intelligence.',
  },
  social: {
    title: 'Social & Leaderboard',
    detail: 'Compete on global leaderboards, add friends, and join workout parties.',
  },
  chat: {
    title: 'Squad & Guild Chat',
    detail: 'Coordinate sessions with teammates and guildmates in real time.',
  },
  seasons: {
    title: 'Battle Pass & Seasons',
    detail: 'Advance seasonal tiers and unlock exclusive cosmetic milestones.',
  },
  events: {
    title: 'Community Events & Polls',
    detail: 'Join global community raids and shape upcoming challenges.',
  },
  'hall-of-legends': {
    title: 'Achievements & Hall of Legends',
    detail: 'Earn global legend titles and rare honor emblems.',
  },
  notifications: {
    title: 'Notifications Center',
    detail: 'Review friend requests, guild invites, and milestone alerts.',
  },
  feedback: {
    title: 'Feedback Centre',
    detail: 'Submit bug reports and vote on upcoming LIFEQUEST features.',
  },
  settings: {
    title: 'Account & Privacy Settings',
    detail: 'Manage your profile photo, country team, privacy controls, and account.',
  },
};

export function getLockedFeatureMeta(tab: string): { title: string; detail: string } {
  const canonical = normalizeCanonicalTab(tab);
  return (
    LOCKED_SECTION_LABELS[canonical] || {
      title: 'Protected Player Feature',
      detail: 'Sign in or create an account to save progress and unlock every mode.',
    }
  );
}
