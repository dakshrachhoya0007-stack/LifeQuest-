export type FeatureThemeId =
  | 'dashboard'
  | 'fitness'
  | 'skill-tree'
  | 'quests'
  | 'achievements'
  | 'boss-battles'
  | 'rivals'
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
  bgBase: '#050609',
  bgSecondary: '#0B1018',
  bgSurface: '#111A24',
  bgElevated: '#111A24',
  bgInteractive: '#15202B',
  borderSubtle: '#1C2935',
  bgDeepNavy: '#15202B',
  bgDeepPurple: '#15202B',
  bgRecessed: '#050609',
  brandPrimary: '#00E5FF',
  brandBright: '#00E5FF',
  brandSecondary: '#A3FF12',
  brandGold: '#FFB547',
  brandGoldGlow: '#FFB547',
  accentCyan: '#00E5FF',
  accentCyanSoft: '#00E5FF',
  accentEmerald: '#A3FF12',
  accentMagenta: '#FF3CAC',
  accentRuby: '#FF5263',
  accentAmber: '#FFB547',
  textPrimary: '#F5F7FA',
  textSecondary: '#A3AFBF',
  textMuted: '#687586',
} as const;

export const FEATURE_THEMES: Record<FeatureThemeId, FeatureTheme> = {
  dashboard: {
    id: 'dashboard',
    name: 'Command Center',
    paletteLabel: 'Neon Cyan + Electric Lime',
    primaryHex: '#00E5FF',
    primaryRgb: '0, 229, 255',
    secondaryHex: '#A3FF12',
    secondaryRgb: '163, 255, 18',
    accentTextHex: '#00E5FF',
    secondaryTextHex: '#A3AFBF',
    contrastTextHex: '#050609',
  },
  fitness: {
    id: 'fitness',
    name: 'Performance & Vitality',
    paletteLabel: 'Electric Lime + Neon Cyan',
    primaryHex: '#A3FF12',
    primaryRgb: '163, 255, 18',
    secondaryHex: '#00E5FF',
    secondaryRgb: '0, 229, 255',
    accentTextHex: '#A3FF12',
    secondaryTextHex: '#00E5FF',
    contrastTextHex: '#050609',
  },
  'skill-tree': {
    id: 'skill-tree',
    name: 'Neural Skill Matrix',
    paletteLabel: 'Neon Cyan + Neon Magenta',
    primaryHex: '#00E5FF',
    primaryRgb: '0, 229, 255',
    secondaryHex: '#FF3CAC',
    secondaryRgb: '255, 60, 172',
    accentTextHex: '#00E5FF',
    secondaryTextHex: '#FF3CAC',
    contrastTextHex: '#050609',
  },
  quests: {
    id: 'quests',
    name: 'Missions & Directives',
    paletteLabel: 'Neon Cyan + Electric Lime',
    primaryHex: '#00E5FF',
    primaryRgb: '0, 229, 255',
    secondaryHex: '#A3FF12',
    secondaryRgb: '163, 255, 18',
    accentTextHex: '#00E5FF',
    secondaryTextHex: '#FFB547',
    contrastTextHex: '#050609',
  },
  achievements: {
    id: 'achievements',
    name: 'Achievements & Milestones',
    paletteLabel: 'Neon Magenta + Neon Cyan',
    primaryHex: '#FF3CAC',
    primaryRgb: '255, 60, 172',
    secondaryHex: '#00E5FF',
    secondaryRgb: '0, 229, 255',
    accentTextHex: '#FF3CAC',
    secondaryTextHex: '#A3AFBF',
    contrastTextHex: '#050609',
  },
  'boss-battles': {
    id: 'boss-battles',
    name: 'Combat Trials',
    paletteLabel: 'Combat Crimson + Neon Cyan',
    primaryHex: '#FF5263',
    primaryRgb: '255, 82, 99',
    secondaryHex: '#00E5FF',
    secondaryRgb: '0, 229, 255',
    accentTextHex: '#FF5263',
    secondaryTextHex: '#00E5FF',
    contrastTextHex: '#050609',
  },
  rivals: {
    id: 'rivals',
    name: '1v1 Rival Arena',
    paletteLabel: 'Neon Cyan + Neon Magenta',
    primaryHex: '#00E5FF',
    primaryRgb: '0, 229, 255',
    secondaryHex: '#FF3CAC',
    secondaryRgb: '255, 60, 172',
    accentTextHex: '#00E5FF',
    secondaryTextHex: '#FF3CAC',
    contrastTextHex: '#050609',
  },
  social: {
    id: 'social',
    name: 'Network & Battle Pass',
    paletteLabel: 'Neon Cyan + Electric Lime',
    primaryHex: '#00E5FF',
    primaryRgb: '0, 229, 255',
    secondaryHex: '#A3FF12',
    secondaryRgb: '163, 255, 18',
    accentTextHex: '#00E5FF',
    secondaryTextHex: '#FFB547',
    contrastTextHex: '#050609',
  },
  events: {
    id: 'events',
    name: 'Live Events',
    paletteLabel: 'Neon Cyan + Neon Amber',
    primaryHex: '#00E5FF',
    primaryRgb: '0, 229, 255',
    secondaryHex: '#FFB547',
    secondaryRgb: '255, 181, 71',
    accentTextHex: '#00E5FF',
    secondaryTextHex: '#A3AFBF',
    contrastTextHex: '#050609',
  },
  mentor: {
    id: 'mentor',
    name: 'AI Performance Mentor',
    paletteLabel: 'Neon Cyan + Electric Lime',
    primaryHex: '#00E5FF',
    primaryRgb: '0, 229, 255',
    secondaryHex: '#A3FF12',
    secondaryRgb: '163, 255, 18',
    accentTextHex: '#00E5FF',
    secondaryTextHex: '#A3AFBF',
    contrastTextHex: '#050609',
  },
  museum: {
    id: 'museum',
    name: 'Personal Records Vault',
    paletteLabel: 'Neon Amber + Neon Cyan',
    primaryHex: '#FFB547',
    primaryRgb: '255, 181, 71',
    secondaryHex: '#00E5FF',
    secondaryRgb: '0, 229, 255',
    accentTextHex: '#FFB547',
    secondaryTextHex: '#A3AFBF',
    contrastTextHex: '#050609',
  },
  character: {
    id: 'character',
    name: 'Operator Profile',
    paletteLabel: 'Neon Cyan + Neon Magenta',
    primaryHex: '#00E5FF',
    primaryRgb: '0, 229, 255',
    secondaryHex: '#FF3CAC',
    secondaryRgb: '255, 60, 172',
    accentTextHex: '#00E5FF',
    secondaryTextHex: '#A3AFBF',
    contrastTextHex: '#050609',
  },
  premium: {
    id: 'premium',
    name: 'LIFEQUEST Premium',
    paletteLabel: 'Neon Magenta + Neon Cyan',
    primaryHex: '#FF3CAC',
    primaryRgb: '255, 60, 172',
    secondaryHex: '#00E5FF',
    secondaryRgb: '0, 229, 255',
    accentTextHex: '#FF3CAC',
    secondaryTextHex: '#FFB547',
    contrastTextHex: '#050609',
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

  if (activeTab === 'vision-training' || activeTab === 'fitness' || activeTab === 'aether-vision') {
    return 'dashboard';
  }
  if (activeTab === 'fitness-intelligence' || activeTab === 'nutrition') {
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
  if (activeTab === 'progression') {
    if (progressionSubTab === 'skill-tree') return 'skill-tree';
    return 'quests';
  }
  if (activeTab === 'boss-battles' || activeTab === 'dungeons') {
    return 'boss-battles';
  }
  if (activeTab === 'rivals') {
    return 'rivals';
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
    activeTab === 'territory-wars'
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
