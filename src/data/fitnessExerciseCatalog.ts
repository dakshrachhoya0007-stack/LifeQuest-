import type {
  ExerciseCatalogItem,
  ExerciseType,
  FitnessEquipmentTag,
  FitnessExerciseCategory,
  FitnessGoalType,
  FitnessMuscleGroup,
} from '../types/game.ts';

export const FITNESS_GOAL_LABELS: Record<FitnessGoalType, string> = {
  muscle_building: 'Muscle Building',
  strength: 'Max Strength',
  endurance: 'Cardio & Endurance',
  general_fitness: 'General Fitness',
  weight_management: 'Body Composition & Health',
  flexibility_mobility: 'Flexibility & Mobility',
  bodyweight: 'Bodyweight Mastery',
};

export const FITNESS_EQUIPMENT_LABELS: Record<FitnessEquipmentTag, string> = {
  none: 'Bodyweight / No Equipment',
  dumbbells: 'Dumbbells',
  barbell: 'Barbell & Plates',
  kettlebell: 'Kettlebell',
  pullup_bar: 'Pull-up Bar',
  bench: 'Weight Bench',
  resistance_bands: 'Resistance Bands',
  machines: 'Gym Machines / Cables',
  cardio_machine: 'Treadmill / Bike / Rower',
  yoga_mat: 'Exercise / Yoga Mat',
};

export const FITNESS_MUSCLE_LABELS: Record<FitnessMuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  core: 'Core',
  quads: 'Quadriceps',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  full_body: 'Full Body',
  cardiorespiratory: 'Cardiorespiratory',
};

export const FITNESS_CATEGORY_LABELS: Record<FitnessExerciseCategory, string> = {
  strength_weighted: 'Weighted Strength',
  bodyweight: 'Bodyweight',
  cardio: 'Cardio',
  endurance: 'Endurance',
  mobility: 'Mobility & Recovery',
};

export const FITNESS_EXERCISE_CATALOG: ExerciseCatalogItem[] = [
  // Weighted Strength
  {
    id: 'bench_press',
    name: 'Barbell Bench Press',
    category: 'strength_weighted',
    primaryMuscles: ['chest', 'triceps'],
    secondaryMuscles: ['shoulders'],
    equipmentRequired: ['barbell', 'bench'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['dumbbell_press', 'pushup', 'dip'],
    description: 'Horizontal barbell press targeting chest, front deltoids, and triceps.',
  },
  {
    id: 'dumbbell_press',
    name: 'Dumbbell Chest Press',
    category: 'strength_weighted',
    primaryMuscles: ['chest', 'triceps'],
    secondaryMuscles: ['shoulders'],
    equipmentRequired: ['dumbbells'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['bench_press', 'pushup', 'dip'],
    description: 'Independent arm press with balanced unilateral stability.',
  },
  {
    id: 'back_squat',
    name: 'Barbell Back Squat',
    category: 'strength_weighted',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['core', 'hamstrings'],
    equipmentRequired: ['barbell'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['goblet_squat', 'squat', 'lunge'],
    description: 'Compound lower-body strength lift building leg and core power.',
  },
  {
    id: 'goblet_squat',
    name: 'Goblet Squat',
    category: 'strength_weighted',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['core'],
    equipmentRequired: ['dumbbells', 'kettlebell'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['back_squat', 'squat', 'lunge'],
    description: 'Front-loaded dumbbell or kettlebell squat emphasizing upright posture.',
  },
  {
    id: 'deadlift',
    name: 'Conventional Deadlift',
    category: 'strength_weighted',
    primaryMuscles: ['hamstrings', 'glutes', 'back'],
    secondaryMuscles: ['core'],
    equipmentRequired: ['barbell'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['romanian_deadlift', 'glute_bridge', 'barbell_row'],
    description: 'Posterior chain hinge lift developing back, glute, and hamstring strength.',
  },
  {
    id: 'romanian_deadlift',
    name: 'Romanian Deadlift (RDL)',
    category: 'strength_weighted',
    primaryMuscles: ['hamstrings', 'glutes'],
    secondaryMuscles: ['back', 'core'],
    equipmentRequired: ['dumbbells', 'barbell'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['deadlift', 'glute_bridge'],
    description: 'Controlled hip hinge focusing on hamstring hypertrophy and glute tension.',
  },
  {
    id: 'barbell_row',
    name: 'Bent-Over Row',
    category: 'strength_weighted',
    primaryMuscles: ['back', 'biceps'],
    secondaryMuscles: ['core', 'shoulders'],
    equipmentRequired: ['barbell', 'dumbbells'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['lat_pulldown', 'pullup', 'resistance_row'],
    description: 'Horizontal pulling movement balancing pressing work and posture.',
  },
  {
    id: 'lat_pulldown',
    name: 'Lat Pulldown',
    category: 'strength_weighted',
    primaryMuscles: ['back', 'biceps'],
    secondaryMuscles: ['shoulders'],
    equipmentRequired: ['machines'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['pullup', 'barbell_row', 'resistance_row'],
    description: 'Vertical cable pull targeting lats and upper back width.',
  },
  {
    id: 'shoulder_press',
    name: 'Overhead Shoulder Press',
    category: 'strength_weighted',
    primaryMuscles: ['shoulders', 'triceps'],
    secondaryMuscles: ['core'],
    equipmentRequired: ['dumbbells', 'barbell', 'resistance_bands'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['pushup', 'dip'],
    description: 'Vertical press building deltoid stability and overhead strength.',
  },
  {
    id: 'bicep_curl',
    name: 'Bicep Curls',
    category: 'strength_weighted',
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['shoulders'],
    equipmentRequired: ['dumbbells', 'barbell', 'resistance_bands'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['pullup', 'barbell_row'],
    description: 'Strict elbow flexion isolation movement for biceps and forearms.',
  },
  {
    id: 'resistance_row',
    name: 'Banded Row',
    category: 'strength_weighted',
    primaryMuscles: ['back', 'biceps'],
    secondaryMuscles: ['shoulders'],
    equipmentRequired: ['resistance_bands'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['pullup', 'barbell_row'],
    description: 'Joint-friendly upper back row using resistance bands.',
  },

  // Bodyweight
  {
    id: 'pushup',
    name: 'Push-ups',
    category: 'bodyweight',
    primaryMuscles: ['chest', 'triceps'],
    secondaryMuscles: ['shoulders', 'core'],
    equipmentRequired: ['none'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['dumbbell_press', 'bench_press', 'dip'],
    description: 'Classic pushing movement scalable from incline/knee to full tempo reps.',
  },
  {
    id: 'squat',
    name: 'Bodyweight Squats',
    category: 'bodyweight',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['core'],
    equipmentRequired: ['none'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['goblet_squat', 'lunge', 'back_squat'],
    description: 'Foundational lower-body squat pattern for mobility and leg endurance.',
  },
  {
    id: 'lunge',
    name: 'Alternating Lunges',
    category: 'bodyweight',
    primaryMuscles: ['quads', 'glutes', 'hamstrings'],
    secondaryMuscles: ['calves', 'core'],
    equipmentRequired: ['none'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['squat', 'goblet_squat'],
    description: 'Single-leg split stance stride developing balance and lower-body symmetry.',
  },
  {
    id: 'pullup',
    name: 'Pull-ups',
    category: 'bodyweight',
    primaryMuscles: ['back', 'biceps'],
    secondaryMuscles: ['core', 'shoulders'],
    equipmentRequired: ['pullup_bar'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['lat_pulldown', 'barbell_row', 'resistance_row'],
    description: 'Bodyweight vertical pull strengthening lats, grip, and upper back.',
  },
  {
    id: 'dip',
    name: 'Bodyweight Dips',
    category: 'bodyweight',
    primaryMuscles: ['chest', 'triceps'],
    secondaryMuscles: ['shoulders'],
    equipmentRequired: ['none', 'bench'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['pushup', 'dumbbell_press'],
    description: 'Pressing movement focusing on triceps lockout and lower chest.',
  },
  {
    id: 'plank',
    name: 'Forearm Plank',
    category: 'bodyweight',
    primaryMuscles: ['core'],
    secondaryMuscles: ['shoulders', 'glutes'],
    equipmentRequired: ['none', 'yoga_mat'],
    supportsWeight: false,
    supportsReps: false,
    supportsDuration: true,
    supportsDistance: false,
    substitutions: ['glute_bridge', 'yoga'],
    description: 'Isometric core stability hold measured by duration in seconds.',
  },
  {
    id: 'glute_bridge',
    name: 'Glute Bridges',
    category: 'bodyweight',
    primaryMuscles: ['glutes', 'hamstrings'],
    secondaryMuscles: ['core'],
    equipmentRequired: ['none', 'yoga_mat'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: false,
    supportsDistance: false,
    substitutions: ['romanian_deadlift', 'lunge'],
    description: 'Posterior-chain hip extension supporting lower-back comfort.',
  },
  {
    id: 'burpee',
    name: 'Burpees',
    category: 'bodyweight',
    primaryMuscles: ['full_body', 'cardiorespiratory'],
    secondaryMuscles: ['chest', 'quads', 'core'],
    equipmentRequired: ['none'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: true,
    supportsDistance: false,
    substitutions: ['jumping_jack', 'knee_raise', 'squat'],
    description: 'High-output full-body conditioning movement.',
  },

  // Cardio & Endurance
  {
    id: 'running',
    name: 'Running',
    category: 'cardio',
    primaryMuscles: ['cardiorespiratory', 'quads', 'calves'],
    secondaryMuscles: ['hamstrings', 'glutes'],
    equipmentRequired: ['none', 'cardio_machine'],
    supportsWeight: false,
    supportsReps: false,
    supportsDuration: true,
    supportsDistance: true,
    substitutions: ['walking', 'cycling', 'rowing'],
    description: 'Aerobic and tempo running tracked by duration and distance.',
  },
  {
    id: 'walking',
    name: 'Brisk Walking',
    category: 'endurance',
    primaryMuscles: ['cardiorespiratory', 'calves'],
    secondaryMuscles: ['glutes', 'quads'],
    equipmentRequired: ['none', 'cardio_machine'],
    supportsWeight: false,
    supportsReps: false,
    supportsDuration: true,
    supportsDistance: true,
    substitutions: ['cycling', 'running'],
    description: 'Low-impact aerobic conditioning and active recovery movement.',
  },
  {
    id: 'cycling',
    name: 'Cycling',
    category: 'endurance',
    primaryMuscles: ['cardiorespiratory', 'quads'],
    secondaryMuscles: ['hamstrings', 'calves', 'glutes'],
    equipmentRequired: ['cardio_machine', 'none'],
    supportsWeight: false,
    supportsReps: false,
    supportsDuration: true,
    supportsDistance: true,
    substitutions: ['walking', 'rowing', 'running'],
    description: 'Low-impact endurance ride measured by duration and distance.',
  },
  {
    id: 'rowing',
    name: 'Rowing Ergometer',
    category: 'endurance',
    primaryMuscles: ['cardiorespiratory', 'back', 'quads'],
    secondaryMuscles: ['core', 'biceps'],
    equipmentRequired: ['cardio_machine'],
    supportsWeight: false,
    supportsReps: false,
    supportsDuration: true,
    supportsDistance: true,
    substitutions: ['cycling', 'walking'],
    description: 'Full-body aerobic power session combining leg drive and upper back pull.',
  },
  {
    id: 'jumping_jack',
    name: 'Jumping Jacks',
    category: 'cardio',
    primaryMuscles: ['cardiorespiratory', 'calves'],
    secondaryMuscles: ['shoulders', 'full_body'],
    equipmentRequired: ['none'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: true,
    supportsDistance: false,
    substitutions: ['knee_raise', 'walking'],
    description: 'Rhythmic warm-up and cardiovascular interval drill.',
  },
  {
    id: 'knee_raise',
    name: 'High Knees',
    category: 'cardio',
    primaryMuscles: ['cardiorespiratory', 'core'],
    secondaryMuscles: ['quads', 'calves'],
    equipmentRequired: ['none'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: true,
    supportsDistance: false,
    substitutions: ['jumping_jack', 'walking'],
    description: 'Brisk standing cardio and hip-flexor rhythm drill.',
  },
  {
    id: 'jump_rope',
    name: 'Jump Rope',
    category: 'cardio',
    primaryMuscles: ['cardiorespiratory', 'calves'],
    secondaryMuscles: ['shoulders', 'core'],
    equipmentRequired: ['none'],
    supportsWeight: false,
    supportsReps: true,
    supportsDuration: true,
    supportsDistance: false,
    substitutions: ['jumping_jack', 'running'],
    description: 'High-cadence footwork and aerobic conditioning.',
  },

  // Mobility & Recovery
  {
    id: 'yoga',
    name: 'Yoga & Mobility Flow',
    category: 'mobility',
    primaryMuscles: ['full_body', 'core'],
    secondaryMuscles: ['back', 'hamstrings'],
    equipmentRequired: ['none', 'yoga_mat'],
    supportsWeight: false,
    supportsReps: false,
    supportsDuration: true,
    supportsDistance: false,
    substitutions: ['mobility_flow', 'walking'],
    description: 'Guided breathing, joint range-of-motion, and recovery flow.',
  },
  {
    id: 'mobility_flow',
    name: 'Dynamic Mobility & Stretch',
    category: 'mobility',
    primaryMuscles: ['full_body'],
    secondaryMuscles: ['back', 'glutes', 'shoulders'],
    equipmentRequired: ['none', 'yoga_mat'],
    supportsWeight: false,
    supportsReps: false,
    supportsDuration: true,
    supportsDistance: false,
    substitutions: ['yoga', 'walking'],
    description: 'Joint prep and active recovery sequence between heavy training days.',
  },
  {
    id: 'gym',
    name: 'General Gym Training',
    category: 'strength_weighted',
    primaryMuscles: ['full_body'],
    secondaryMuscles: ['chest', 'back', 'quads'],
    equipmentRequired: ['dumbbells', 'machines'],
    supportsWeight: true,
    supportsReps: true,
    supportsDuration: true,
    supportsDistance: false,
    substitutions: ['goblet_squat', 'dumbbell_press', 'barbell_row'],
    description: 'Mixed resistance training session with customizable sets, reps, and weights.',
  },
];

const CATALOG_BY_ID = new Map<string, ExerciseCatalogItem>(
  FITNESS_EXERCISE_CATALOG.map(item => [item.id, item])
);

export function getCatalogExerciseById(id: string): ExerciseCatalogItem | undefined {
  return CATALOG_BY_ID.get(String(id || '').trim().toLowerCase());
}

export function mapLegacyExerciseTypeToCatalogId(
  exerciseType: ExerciseType | string,
  exerciseName?: string
): string {
  const cleanType = String(exerciseType || '').trim().toLowerCase();
  if (CATALOG_BY_ID.has(cleanType)) return cleanType;
  const cleanName = String(exerciseName || '').trim().toLowerCase();
  for (const item of FITNESS_EXERCISE_CATALOG) {
    if (item.name.toLowerCase() === cleanName || cleanName.includes(item.id.replace('_', ' '))) {
      return item.id;
    }
  }
  if (cleanType === 'workout') return 'gym';
  return 'squat';
}

export function resolveExerciseMeta(
  exerciseId: string,
  fallbackName?: string,
  fallbackCategory?: FitnessExerciseCategory
): ExerciseCatalogItem {
  const normalizedId = String(exerciseId || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  const direct = CATALOG_BY_ID.get(normalizedId);
  if (direct) return direct;

  // Try matching by name substring
  const cleanName = String(fallbackName || '').trim().toLowerCase();
  if (cleanName) {
    const byName = FITNESS_EXERCISE_CATALOG.find(
      item =>
        item.name.toLowerCase() === cleanName ||
        cleanName.includes(item.name.toLowerCase())
    );
    if (byName) return byName;
  }

  const inferredCategory: FitnessExerciseCategory =
    fallbackCategory &&
    ['strength_weighted', 'bodyweight', 'cardio', 'endurance', 'mobility'].includes(fallbackCategory)
      ? fallbackCategory
      : /run|walk|cycl|row|cardio|swim|bike|jog/.test(`${normalizedId} ${cleanName}`)
      ? 'cardio'
      : /yoga|stretch|mobility|foam/.test(`${normalizedId} ${cleanName}`)
      ? 'mobility'
      : /press|bench|deadlift|barbell|dumbbell|curl|row|pulldown|weighted/.test(`${normalizedId} ${cleanName}`)
      ? 'strength_weighted'
      : 'bodyweight';

  return {
    id: normalizedId || 'custom_exercise',
    name: String(fallbackName || normalizedId || 'Custom Exercise').trim().slice(0, 80),
    category: inferredCategory,
    primaryMuscles:
      inferredCategory === 'cardio' || inferredCategory === 'endurance'
        ? ['cardiorespiratory']
        : ['full_body'],
    secondaryMuscles: [],
    equipmentRequired: inferredCategory === 'strength_weighted' ? ['dumbbells'] : ['none'],
    supportsWeight: inferredCategory === 'strength_weighted',
    supportsReps: inferredCategory === 'strength_weighted' || inferredCategory === 'bodyweight',
    supportsDuration: inferredCategory !== 'strength_weighted',
    supportsDistance: inferredCategory === 'cardio' || inferredCategory === 'endurance',
    substitutions: [],
    description: 'Custom logged exercise.',
  };
}

export function isExerciseAvailableForEquipment(
  item: ExerciseCatalogItem,
  availableEquipment: FitnessEquipmentTag[]
): boolean {
  if (!item.equipmentRequired || item.equipmentRequired.length === 0) return true;
  if (item.equipmentRequired.includes('none')) return true;
  const avail = new Set(availableEquipment);
  return item.equipmentRequired.some(req => avail.has(req));
}
