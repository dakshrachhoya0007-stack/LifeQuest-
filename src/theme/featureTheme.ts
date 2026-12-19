export type FeatureThemeId =
  | 'dashboard'
  | 'fitness'
  | 'skill-tree'
  | 'quests'
  | 'achievements'
  | 'boss-battles'
  | 'battle'
  | 'store'
  | 'social'
  | 'events'
  | 'mentor'
  | 'museum'
  | 'character'
  | 'premium';

export interface FeatureTheme {
  id: FeatureThemeId;
  name: string;
  paletteLabel: string;
  primaryHex: string;
  primaryRgb: string;
  secondaryHex: string;
  secondaryRgb: string;
  accentTextHex: string;
  secondaryTextHex: string;
  contrastTextHex: string;
}

export const GLOBAL_BRAND = {
  bgBase: '#07090F',
  bgSecondary: '#0D111A',
  bgSurface: '#131926',
  bgElevated: '#161E2E',
  bgInteractive: '#192233',
  borderSubtle: '#222B3B',
  bgDeepNavy: '#192233',
  bgDeepPurple: '#1E1B3A',
  bgRecessed: '#07090F',
  brandPrimary: '#3B82F6',
  brandBright: '#60A5FA',
  brandSecondary: '#10B981',
  brandGold: '#F59E0B',
  brandGoldGlow: '#FBBF24',
  accentCyan: '#06B6D4',
  accentCyanSoft: '#22D3EE',
  accentEmerald: '#10B981',
  accentViolet: '#8B5CF6',
  accentMagenta: '#A855F7',
  accentRuby: '#EF4444',
  accentOrange: '#F97316',
  accentAmber: '#F59E0B',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
} as const;

export const FEATURE_THEMES: Record<FeatureThemeId, FeatureTheme> = {
  dashboard: {
    id: 'dashboard',
    name: 'Control Panel',
    paletteLabel: 'Electric Blue + Cyan',
    primaryHex: '#3B82F6',
    primaryRgb: '59, 130, 246',
    secondaryHex: '#60A5FA',
    secondaryRgb: '96, 165, 250',
    accentTextHex: '#60A5FA',
    secondaryTextHex: '#CBD5E1',
    contrastTextHex: '#FFFFFF',
  },
  fitness: {
    id: 'fitness',
    name: 'Performance & Vitality',
    paletteLabel: 'Emerald Green + Cyan',
    primaryHex: '#10B981',
    primaryRgb: '16, 185, 129',
    secondaryHex: '#06B6D4',
    secondaryRgb: '6, 182, 212',
    accentTextHex: '#34D399',
    secondaryTextHex: '#22D3EE',
    contrastTextHex: '#07090F',
  },
  'skill-tree': {
    id: 'skill-tree',
    name: 'Skill Tree',
    paletteLabel: 'Emerald Green + Cyan',
    primaryHex: '#10B981',
    primaryRgb: '16, 185, 129',
    secondaryHex: '#06B6D4',
    secondaryRgb: '6, 182, 212',
    accentTextHex: '#34D399',
    secondaryTextHex: '#22D3EE',
    contrastTextHex: '#07090F',
  },
  quests: {
    id: 'quests',
    name: 'Missions & Quests',
    paletteLabel: 'Emerald Green + Electric Blue',
    primaryHex: '#10B981',
    primaryRgb: '16, 185, 129',
    secondaryHex: '#3B82F6',
    secondaryRgb: '59, 130, 246',
    accentTextHex: '#34D399',
    secondaryTextHex: '#60A5FA',
    contrastTextHex: '#07090F',
  },
  achievements: {
    id: 'achievements',
    name: 'Achievements & Milestones',
    paletteLabel: 'Gold + Amber',
    primaryHex: '#F59E0B',
    primaryRgb: '245, 158, 11',
    secondaryHex: '#FBBF24',
    secondaryRgb: '251, 191, 36',
    accentTextHex: '#FBBF24',
    secondaryTextHex: '#CBD5E1',
    contrastTextHex: '#07090F',
  },
  'boss-battles': {
    id: 'boss-battles',
    name: 'Dungeons',
    paletteLabel: 'Violet + Purple',
    primaryHex: '#8B5CF6',
    primaryRgb: '139, 92, 246',
    secondaryHex: '#A855F7',
    secondaryRgb: '168, 85, 247',
    accentTextHex: '#A78BFA',
    secondaryTextHex: '#C084FC',
    contrastTextHex: '#FFFFFF',
  },
  battle: {
    id: 'battle',
    name: 'Battle Arena',
    paletteLabel: 'Crimson + Orange',
    primaryHex: '#EF4444',
    primaryRgb: '239, 68, 68',
    secondaryHex: '#F97316',
    secondaryRgb: '249, 115, 22',
    accentTextHex: '#F87171',
    secondaryTextHex: '#FB923C',
    contrastTextHex: '#FFFFFF',
  },
  store: {
    id: 'store',
    name: 'Store & Vault',
    paletteLabel: 'Gold + Amber',
    primaryHex: '#F59E0B',
    primaryRgb: '245, 158, 11',
    secondaryHex: '#FBBF24',
    secondaryRgb: '251, 191, 36',
    accentTextHex: '#FBBF24',
    secondaryTextHex: '#FDE68A',
    contrastTextHex: '#07090F',
  },
  social: {
    id: 'social',
    name: 'Social & Guilds',
    paletteLabel: 'Purple + Electric Blue',
    primaryHex: '#A855F7',
    primaryRgb: '168, 85, 247',
    secondaryHex: '#3B82F6',
    secondaryRgb: '59, 130, 246',
    accentTextHex: '#C084FC',
    secondaryTextHex: '#60A5FA',
    contrastTextHex: '#FFFFFF',
  },
  events: {
    id: 'events',
    name: 'Live Events',
    paletteLabel: 'Violet + Gold',
    primaryHex: '#8B5CF6',
    primaryRgb: '139, 92, 246',
    secondaryHex: '#F59E0B',
    secondaryRgb: '245, 158, 11',
    accentTextHex: '#A78BFA',
    secondaryTextHex: '#FBBF24',
    contrastTextHex: '#FFFFFF',
  },
  mentor: {
    id: 'mentor',
    name: 'AI Fitness Mentor',
    paletteLabel: 'Cyan + Electric Blue',
    primaryHex: '#06B6D4',
    primaryRgb: '6, 182, 212',
    secondaryHex: '#3B82F6',
    secondaryRgb: '59, 130, 246',
    accentTextHex: '#22D3EE',
    secondaryTextHex: '#60A5FA',
    contrastTextHex: '#07090F',
  },
  museum: {
    id: 'museum',
    name: 'Personal Records Vault',
    paletteLabel: 'Gold + Cyan',
    primaryHex: '#F59E0B',
    primaryRgb: '245, 158, 11',
    secondaryHex: '#06B6D4',
    secondaryRgb: '6, 182, 212',
    accentTextHex: '#FBBF24',
    secondaryTextHex: '#22D3EE',
    contrastTextHex: '#07090F',
  },
  character: {
    id: 'character',
    name: 'Player Profile',
    paletteLabel: 'Electric Blue + Violet',
    primaryHex: '#3B82F6',
    primaryRgb: '59, 130, 246',
    secondaryHex: '#8B5CF6',
    secondaryRgb: '139, 92, 246',
    accentTextHex: '#60A5FA',
    secondaryTextHex: '#A78BFA',
    contrastTextHex: '#FFFFFF',
  },
  premium: {
    id: 'premium',
    name: 'LIFEQUEST Premium',
    paletteLabel: 'Purple + Gold',
    primaryHex: '#A855F7',
    primaryRgb: '168, 85, 247',
    secondaryHex: '#F59E0B',
    secondaryRgb: '245, 158, 11',
    accentTextHex: '#C084FC',
    secondaryTextHex: '#FBBF24',
    contrastTextHex: '#FFFFFF',
  },
};

export interface FeatureRoutingContext {
  activeTab: string;
  progressionSubTab?: string;
  socialSubTab?: string;
  characterSubTab?: string;
  eventsSubTab?: string;
  guildsSubTab?: string;
}

export function resolveFeatureThemeId(ctx: FeatureRoutingContext): FeatureThemeId {
  const { activeTab, progressionSubTab } = ctx;

  if (activeTab === 'vision-training' || activeTab === 'fitness' || activeTab === 'aether-vision' || activeTab === 'fitness-intelligence' || activeTab === 'nutrition') {
    return 'fitness';
  }
  if (activeTab === 'skill-tree') {
    return 'skill-tree';
  }
  if (activeTab === 'quests') {
    return 'quests';
  }
  if (activeTab === 'achievements' || activeTab === 'hall-of-legends') {
    return 'achievements';
  }
  if (activeTab === 'store' || activeTab === 'marketplace') {
    return 'store';
  }
  if (activeTab === 'progression') {
    if (progressionSubTab === 'skill-tree') return 'skill-tree';
    if (progressionSubTab === 'achievements') return 'achievements';
    return 'quests';
  }
  if (activeTab === 'boss-battles' || activeTab === 'dungeons') {
    return 'boss-battles';
  }
  if (activeTab === 'battle' || activeTab === 'rivals') {
    return 'battle';
  }
  if (
    activeTab === 'seasons' ||
    activeTab === 'battle-pass' ||
    activeTab === 'social' ||
    activeTab === 'leaderboard' ||
    activeTab === 'friends' ||
    activeTab === 'chat' ||
    activeTab === 'activity-feed' ||
    activeTab === 'workout-parties' ||
    activeTab === 'friendships' ||
    activeTab === 'guilds' ||
    activeTab === 'territory-wars' ||
    activeTab === 'notifications'
  ) {
    return 'social';
  }
  if (activeTab === 'events' || activeTab === 'decisions') {
    return 'events';
  }
  if (activeTab === 'mentor') {
    return 'mentor';
  }
  if (activeTab === 'museum') {
    return 'museum';
  }
  if (
    activeTab === 'character' ||
    activeTab === 'customization' ||
    activeTab === 'cards' ||
    activeTab === 'trophies'
  ) {
    return 'character';
  }
  if (activeTab === 'premium') {
    return 'premium';
  }
  return 'dashboard';
}

export function resolveFeatureTheme(ctx: FeatureRoutingContext): FeatureTheme {
  return FEATURE_THEMES[resolveFeatureThemeId(ctx)];
}

export function applyFeatureThemeToDocument(theme: FeatureTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.featureTheme = theme.id;
  root.style.setProperty('--lq-accent', theme.primaryHex);
  root.style.setProperty('--lq-accent-rgb', theme.primaryRgb);
  root.style.setProperty('--lq-accent-secondary', theme.secondaryHex);
  root.style.setProperty('--lq-accent-secondary-rgb', theme.secondaryRgb);
  root.style.setProperty('--lq-accent-text', theme.accentTextHex);
  root.style.setProperty('--lq-accent-secondary-text', theme.secondaryTextHex);
  root.style.setProperty('--lq-accent-contrast', theme.contrastTextHex);
}
