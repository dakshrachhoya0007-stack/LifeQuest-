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
    description: 'Governs unarmed strike force and heavy bodyweight power.',
    realLifeSource: 'Strength training, pushups, squats & Aether Vision reps',
    accentHex: '#F43F5E',
  },
  {
    key: 'discipline',
    label: 'Discipline',
    shortLabel: 'DIS',
    description: 'Steadfast willpower that unlocks ancient vows and honor trials.',
    realLifeSource: 'Daily habit consistency, streaks & claimed quest bounties',
    accentHex: '#F59E0B',
  },
  {
    key: 'intelligence',
    label: 'Intelligence',
    shortLabel: 'INT',
    description: 'Tactical clarity and arcane perception across corrupted realms.',
    realLifeSource: 'Mindfulness, study habits & Aether Vision meal/form scans',
    accentHex: '#00E5FF',
  },
  {
    key: 'vitality',
    label: 'Vitality',
    shortLabel: 'VIT',
    description: 'Enduring life-force built through nourishment and hydration.',
    realLifeSource: 'Balanced meals logged, hydration glasses & recovery habits',
    accentHex: '#A3FF12',
  },
  {
    key: 'agility',
    label: 'Agility',
    shortLabel: 'AGI',
    description: 'Swift footwork, evade windows and critical leg-work tempo in battle.',
    realLifeSource: 'Running, walking, cycling, lunges & jumping jacks',
    accentHex: '#00E5FF',
  },
  {
    key: 'resilience',
    label: 'Resilience',
    shortLabel: 'RES',
    description: 'Unbreakable physical conditioning against Void corruption and boss strikes.',
    realLifeSource: 'Multi-day streaks, core conditioning & boss victories',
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
      'Power-focused starter look tailored for calisthenics, push/pull sets, core strength, and heavy performance trials.',
    bodyweightDisciplines: {
      conditioningStyle: 'Calisthenics & Progressive Strength',
      handsFocus: 'Controlled Push & Isometric Hold Technique',
      legsFocus: 'Deep Squat & Athletic Drive Mechanics',
    },
    attributeFocus: ['strength', 'resilience', 'discipline'],
    abilities: [
      {
        name: 'Kinetic Power Drive',
        description: 'Amplifies upper-body and core conditioning output across consecutive strength workouts.',
      },
      {
        name: 'Locked-In Form Guard',
        description: 'Converts daily habit streaks and clean form scores into higher defensive resilience.',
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
      'Fast-paced athletic starter preset focused on agility drills, cardio intervals, and high-cadence conditioning.',
    bodyweightDisciplines: {
      conditioningStyle: 'High-Tempo Intervals & Plyo',
      handsFocus: 'Fast Transition & Shadowbox Tempo',
      legsFocus: 'Explosive Sprint & Lunge Cadence',
    },
    attributeFocus: ['agility', 'intelligence', 'strength'],
    abilities: [
      {
        name: 'Velocity Interval Burst',
        description: 'Builds rapid momentum and critical precision during timed conditioning challenges.',
      },
      {
        name: 'Rapid Footwork Flow',
        description: 'Transforms brisk runs, lunges, and daily movement streaks into high evasion tempo.',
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
      'Precision-focused starter preset excelling in mindfulness, mobility, posture alignment, and consistent daily tracking.',
    bodyweightDisciplines: {
      conditioningStyle: 'Mobility Flow & Breath Control',
      handsFocus: 'Balanced Form & Posture Precision',
      legsFocus: 'Controlled Range & Joint Stability',
    },
    attributeFocus: ['intelligence', 'vitality', 'discipline'],
    abilities: [
      {
        name: 'Precision Form Focus',
        description: 'Sharpens tactical recovery and boosts workout quality through mindful execution.',
      },
      {
        name: 'Recovery Equilibrium',
        description: 'Turns hydration, balanced meals, and mobility sessions into steady stamina.',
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
      'Endurance starter preset crafted for walking, road running, cycling, and steady aerobic progression.',
    bodyweightDisciplines: {
      conditioningStyle: 'Aerobic Endurance & Leg Power',
      handsFocus: 'Pacing Rhythm & Core Posture',
      legsFocus: 'Long-Distance Stride & Squat Stamina',
    },
    attributeFocus: ['agility', 'vitality', 'resilience'],
    abilities: [
      {
        name: 'Pace Lock Surge',
        description: 'Converts consistent mileage and leg conditioning into sustained late-session drive.',
      },
      {
        name: 'Trail Endurance',
        description: 'Links daily step targets, running sessions, and clean nutrition into steady Vitality.',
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
      'Well-rounded starter preset focused on steady streaks, recovery discipline, and balanced full-body conditioning.',
    bodyweightDisciplines: {
      conditioningStyle: 'Full-Body Conditioning & Recovery',
      handsFocus: 'Steady Brace & Controlled Press',
      legsFocus: 'Grounded Balance & Functional Stability',
    },
    attributeFocus: ['resilience', 'discipline', 'vitality'],
    abilities: [
      {
        name: 'Anchor Stance',
        description: 'Channels restorative sleep and consistent streaks into dependable physical resilience.',
      },
      {
        name: 'Steady Rhythm',
        description: 'Sustains balanced energy across workouts, hydration targets, and daily check-ins.',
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
