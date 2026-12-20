import type { PlayableHeroDefinition, PlayableHeroId, RpgAttributeKey } from '../types/game.ts';

export const RPG_ATTRIBUTE_META: Array<{
  key: RpgAttributeKey;
  label: string;
  shortLabel: string;
  description: string;
  realLifeSource: string;
  accentHex: string;
}> = [
  {
    key: 'strength',
    label: 'Strength',
    shortLabel: 'STR',
    description: 'Strike force and bodyweight power.',
    realLifeSource: 'Push-ups, squats, lifts',
    accentHex: '#F43F5E',
  },
  {
    key: 'discipline',
    label: 'Discipline',
    shortLabel: 'DIS',
    description: 'Willpower and daily consistency.',
    realLifeSource: 'Habits, streaks, quests',
    accentHex: '#F59E0B',
  },
  {
    key: 'intelligence',
    label: 'Intelligence',
    shortLabel: 'INT',
    description: 'Focus and tactical clarity.',
    realLifeSource: 'Study, focus, vision scans',
    accentHex: '#00E5FF',
  },
  {
    key: 'vitality',
    label: 'Vitality',
    shortLabel: 'VIT',
    description: 'Energy from fueling and rest.',
    realLifeSource: 'Meals, water, recovery',
    accentHex: '#A3FF12',
  },
  {
    key: 'agility',
    label: 'Agility',
    shortLabel: 'AGI',
    description: 'Speed, evade, and leg tempo.',
    realLifeSource: 'Running, cycling, lunges',
    accentHex: '#00E5FF',
  },
  {
    key: 'resilience',
    label: 'Resilience',
    shortLabel: 'RES',
    description: 'Endurance and defense.',
    realLifeSource: 'Streaks, core, boss clears',
    accentHex: '#FF3CAC',
  },
];

export const PLAYABLE_HEROES: PlayableHeroDefinition[] = [
  {
    id: 'fallen_knight',
    name: 'Marcus Vance',
    title: 'Strength & Conditioning Specialist',
    mappedClass: 'Warrior',
    archetype: 'Functional Strength Athlete',
    greatFallOrigin:
      'A disciplined functional athlete built on progressive bodyweight training, controlled tempo reps, and unbreakable daily structure.',
    roleSummary:
      'Calisthenics, push/pull sets, and core strength.',
    bodyweightDisciplines: {
      conditioningStyle: 'Calisthenics & Strength',
      handsFocus: 'Push & Isometric Holds',
      legsFocus: 'Squats & Drive',
    },
    attributeFocus: ['strength', 'resilience', 'discipline'],
    abilities: [
      {
        name: 'Kinetic Power Drive',
        description: 'Boosts upper-body and core output.',
      },
      {
        name: 'Locked-In Form Guard',
        description: 'Turns streaks and form into defense.',
      },
    ],
    strengths: [
      'Awakens +2 Strength upon your first verified workout (+2 Resilience affinity)',
      'Built for pushups, squats, planks, and structured strength sessions',
      'Customize skin tone, hairstyle, proportions, and gear anytime',
    ],
    accentHex: '#00E5FF',
    secondaryHex: '#FFB547',
    introFlourishLabel: 'Power Stance',
    isPremiumExclusive: false,
  },
  {
    id: 'shadowblade',
    name: 'Aria Chen',
    title: 'Speed & HIIT Performer',
    mappedClass: 'Ranger',
    archetype: 'High-Tempo HIIT Sprinter',
    greatFallOrigin:
      'An explosive sprint and interval performer who turns fast footwork, plyometrics, and razor-sharp focus into high-output training streaks.',
    roleSummary:
      'Agility drills, sprints, and cardio intervals.',
    bodyweightDisciplines: {
      conditioningStyle: 'Intervals & Plyo',
      handsFocus: 'Fast Shadowbox Tempo',
      legsFocus: 'Sprints & Lunges',
    },
    attributeFocus: ['agility', 'intelligence', 'strength'],
    abilities: [
      {
        name: 'Velocity Interval Burst',
        description: 'Boosts precision on timed drills.',
      },
      {
        name: 'Rapid Footwork Flow',
        description: 'Turns runs and lunges into speed.',
      },
    ],
    strengths: [
      'Awakens +2 Agility affinity once cardio or agility training is active',
      'Built for HIIT circuits, sprints, cycling, and fast daily execution',
      'Customize appearance, clothing, accessories, and build anytime',
    ],
    accentHex: '#FF3CAC',
    secondaryHex: '#00E5FF',
    introFlourishLabel: 'Sprint Ready',
    isPremiumExclusive: false,
  },
  {
    id: 'arcane_mage',
    name: 'Kenji Sato',
    title: 'Focus, Mobility & Mindfulness',
    mappedClass: 'Mage',
    archetype: 'Mobility & Flow Practitioner',
    greatFallOrigin:
      'A composed movement practitioner combining daily mobility flows, breath control, hydration discipline, and smart nutrition habits.',
    roleSummary:
      'Mindfulness, mobility, posture, and tracking.',
    bodyweightDisciplines: {
      conditioningStyle: 'Mobility & Breathwork',
      handsFocus: 'Form & Posture',
      legsFocus: 'Range & Stability',
    },
    attributeFocus: ['intelligence', 'vitality', 'discipline'],
    abilities: [
      {
        name: 'Precision Form Focus',
        description: 'Improves workout quality via focus.',
      },
      {
        name: 'Recovery Equilibrium',
        description: 'Turns hydration and mobility into stamina.',
      },
    ],
    strengths: [
      'Awakens +3 Intelligence affinity upon mindfulness or vision training',
      'Built for yoga, mobility routines, study habits, and mindful fueling',
      'Customize facial features, hair, apparel, and accessories anytime',
    ],
    accentHex: '#00E5FF',
    secondaryHex: '#A3FF12',
    introFlourishLabel: 'Focused Flow',
    isPremiumExclusive: true,
  },
  {
    id: 'ranger',
    name: 'Zara Okafor',
    title: 'Endurance & Outdoor Runner',
    mappedClass: 'Ranger',
    archetype: 'Distance & Stamina Runner',
    greatFallOrigin:
      'A relentless distance runner who converts outdoor mileage, steady nutrition, and sustained stamina into daily momentum.',
    roleSummary:
      'Walking, running, cycling, and aerobic pace.',
    bodyweightDisciplines: {
      conditioningStyle: 'Endurance & Leg Power',
      handsFocus: 'Pacing & Posture',
      legsFocus: 'Stride & Squat Stamina',
    },
    attributeFocus: ['agility', 'vitality', 'resilience'],
    abilities: [
      {
        name: 'Pace Lock Surge',
        description: 'Sustains output on long sessions.',
      },
      {
        name: 'Trail Endurance',
        description: 'Turns steps and runs into Vitality.',
      },
    ],
    strengths: [
      'Awakens +2 Agility & +1 Vitality affinity once training and fueling begin',
      'Built for outdoor steps, distance runs, cycling, and stamina drills',
      'Customize hair, skin tone, outfits, and athletic gear anytime',
    ],
    accentHex: '#A3FF12',
    secondaryHex: '#00E5FF',
    introFlourishLabel: 'Track Stride',
    isPremiumExclusive: true,
  },
  {
    id: 'paladin',
    name: 'Lucas Silva',
    title: 'All-Round Athlete & Recovery',
    mappedClass: 'Guardian',
    archetype: 'Balanced Resilience Athlete',
    greatFallOrigin:
      'An all-around calisthenics athlete pairing consistent resistance training with restorative sleep, hydration, and long-term durability.',
    roleSummary:
      'Streaks, recovery, and full-body balance.',
    bodyweightDisciplines: {
      conditioningStyle: 'Full-Body & Recovery',
      handsFocus: 'Bracing & Presses',
      legsFocus: 'Balance & Stability',
    },
    attributeFocus: ['resilience', 'discipline', 'vitality'],
    abilities: [
      {
        name: 'Anchor Stance',
        description: 'Turns sleep and streaks into defense.',
      },
      {
        name: 'Steady Rhythm',
        description: 'Balances workouts and hydration.',
      },
    ],
    strengths: [
      'Awakens +2 Resilience & +1 Discipline affinity as streaks and habits grow',
      'Built for balanced conditioning, sleep habits, and steady progression',
      'Customize appearance, build, clothing, and accessories anytime',
    ],
    accentHex: '#FFB547',
    secondaryHex: '#00E5FF',
    introFlourishLabel: 'Balanced Stance',
    isPremiumExclusive: true,
  },
];

export const FREE_PLAYABLE_HERO_IDS: PlayableHeroId[] = ['fallen_knight', 'shadowblade'];
export const PREMIUM_PLAYABLE_HERO_IDS: PlayableHeroId[] = ['arcane_mage', 'ranger', 'paladin'];

export const isHeroPremiumExclusive = (id?: PlayableHeroId | string | null): boolean => {
  if (!id) return false;
  return PREMIUM_PLAYABLE_HERO_IDS.includes(id as PlayableHeroId);
};

export const getHeroById = (id?: PlayableHeroId | string | null): PlayableHeroDefinition => {
  return PLAYABLE_HEROES.find(h => h.id === id) || PLAYABLE_HEROES[0];
};

export const mapClassToDefaultHeroId = (characterClass?: string): PlayableHeroId => {
  switch (characterClass) {
    case 'Mage':
      return 'arcane_mage';
    case 'Ranger':
      return 'ranger';
    case 'Guardian':
      return 'paladin';
    case 'Warrior':
    default:
      return 'fallen_knight';
  }
};
