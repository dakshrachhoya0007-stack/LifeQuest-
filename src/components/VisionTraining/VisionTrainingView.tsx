import React, { useState, useRef, useEffect, useCallback } from 'react';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { useGame } from '../../context/GameContext';
import {
  CameraTrackableExercise,
  DietaryPreference,
  ExerciseType,
  FoodVisionAnalysis,
  MealType,
  WorkoutVisionAnalysis,
} from '../../types/game';
import {
  createIdempotencyKey,
  getLifequestAuthHeaders,
  startLiveMotionSessionServer,
  verifyLiveMotionSessionServer,
} from '../../services/unifiedBackendService';
import { isMinorUser, resolveAgeGroupFromUser } from '../../utils/nutritionGuidance';
import {
  AetherMotionEngine,
  analyzeFrameLighting,
  computeBackgroundMotionStability,
  EXERCISE_DETECTION_PROFILES,
  MOTION_EXERCISE_LABELS,
  MotionEngineOutput,
  POSE_IDX,
  POSE_SKELETON_CONNECTIONS,
  PoseLandmark,
  SupportedMotionExercise,
} from '../../utils/aetherMotionEngine';
import {
  computeWorkoutRewardMetrics,
  EXERCISE_COUNTER_CATALOG,
  reconcileExerciseCounters,
  summarizeSeparateExerciseCounters,
} from '../../utils/exerciseCounters';
import { sound } from '../../utils/audio';
import confetti from 'canvas-confetti';
import { FeatureBanner, FeatureTabBar } from '../Theme/FeatureThemePrimitives';
import {
  AnimatedCounter,
  RpgModalWrapper,
  RpgSubTabTransition,
} from '../Motion/RpgMotionPrimitives';
import {
  Camera,
  CameraOff,
  Activity,
  Sparkles,
  CheckCircle2,
  Info,
  Flame,
  Zap,
  Upload,
  Video,
  Image as ImageIcon,
  Utensils,
  AlertTriangle,
  Plus,
  Trash2,
  ArrowRight,
  Coins,
  RefreshCw,
  Dumbbell,
  Target,
  Pause,
  Play,
  HeartHandshake,
} from 'lucide-react';

type VisionTrainingTab = 'workout_media' | 'live_camera' | 'food_photo';

interface ConfirmedRewardState {
  kind: 'workout' | 'meal';
  title: string;
  playerXp: number;
  gold: number;
  aetherPoints: number;
  buffActivated?: boolean;
  deduplicated?: boolean;
  dailyCapReached?: boolean;
  reps?: number;
  durationMinutes?: number;
  verifiedWithVision?: boolean;
}

const EXERCISE_OPTIONS: {
  id: ExerciseType;
  name: string;
  targetMuscles: string;
  instructions: string;
}[] = [
  {
    id: 'squat',
    name: 'Squats',
    targetMuscles: 'Quadriceps, Glutes, Core',
    instructions:
      'Stand comfortably apart (front or angled view). Lower hips smoothly until knees bend past ~122°, then return upright.',
  },
  {
    id: 'pushup',
    name: 'Push-ups',
    targetMuscles: 'Chest, Triceps, Shoulders',
    instructions:
      'Works with standard, incline, or knee push-ups. Lower chest steadily until elbows bend below ~116° and press back up.',
  },
  {
    id: 'lunge',
    name: 'Lunges',
    targetMuscles: 'Hamstrings, Glutes, Balance',
    instructions:
      'Step into a comfortable split stance, lower cleanly until knee bends below ~124°, and return smoothly to standing.',
  },
  {
    id: 'jumping_jack',
    name: 'Jumping Jacks',
    targetMuscles: 'Cardio, Calves, Deltoids',
    instructions:
      'Jump while spreading feet wide and sweeping arms cleanly overhead, then return to standing.',
  },
  {
    id: 'plank',
    name: 'Planks',
    targetMuscles: 'Core, Deep Abdominals, Spine Stability',
    instructions:
      'Hold a straight horizontal body line from shoulders through hips to ankles. Every 5 verified seconds earns an endurance point.',
  },
  {
    id: 'knee_raise',
    name: 'High Knees',
    targetMuscles: 'Hip Flexors, Core, Cardio',
    instructions:
      'Stand tall and drive alternating knees sharply toward hip height at a brisk, controlled tempo.',
  },
  {
    id: 'bicep_curl',
    name: 'Bicep Curls',
    targetMuscles: 'Biceps, Forearms, Elbow Control',
    instructions:
      'Pin elbows gently beside your torso and curl forearms up smoothly without swinging your shoulders.',
  },
  {
    id: 'shoulder_press',
    name: 'Shoulder Presses',
    targetMuscles: 'Deltoids, Triceps, Upper Back',
    instructions:
      'Start with hands racked at shoulder height and press smoothly overhead to full elbow extension, then lower with control.',
  },
  {
    id: 'walking',
    name: 'Walking',
    targetMuscles: 'Cardiovascular Endurance, Legs',
    instructions: 'Brisk, upright stride with relaxed shoulders and steady arm swing.',
  },
  {
    id: 'running',
    name: 'Running',
    targetMuscles: 'Cardio, Calves, Quads, Stamina',
    instructions: 'Balanced cadence with upright posture and controlled breathing.',
  },
  {
    id: 'cycling',
    name: 'Cycling',
    targetMuscles: 'Quads, Hamstrings, Cardiovascular',
    instructions: 'Smooth pedal cadence with neutral spine alignment.',
  },
  {
    id: 'gym',
    name: 'Strength / Gym Training',
    targetMuscles: 'Full Body / Resistance',
    instructions: 'Controlled eccentric and concentric form through comfortable range of motion.',
  },
  {
    id: 'yoga',
    name: 'Yoga & Mobility',
    targetMuscles: 'Mobility, Balance, Breath, Core',
    instructions: 'Steady nasal breathing and mindful joint alignment without forcing range.',
  },
];

const CAMERA_EXERCISES = EXERCISE_OPTIONS.slice(0, 8) as Array<{
  id: CameraTrackableExercise;
  name: string;
  targetMuscles: string;
  instructions: string;
}>;

const ACTIVITY_PACE_NOTE: Record<string, string> = {
  sedentary: 'Start light with 10–20 minute mobility breaks or brisk walks to build steady momentum.',
  light: 'Aim for 20–30 minute sessions a few days a week across your favorite activities.',
  moderate: 'Balanced 30–45 minute strength and cardio sessions keep streaks resilient.',
  very_active: 'Mix high-output training days with intentional recovery & mobility sessions.',
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });

export const VisionTrainingView: React.FC = () => {
  const {
    stats,
    fitnessSessions,
    logFitnessSession,
    logMeal,
    user,
    setActiveTab,
    visionSubTab,
    setVisionSubTab,
  } = useGame();

  const activeMode: VisionTrainingTab = visionSubTab || 'workout_media';

  // Shared confirmation modal state
  const [confirmedReward, setConfirmedReward] = useState<ConfirmedRewardState | null>(null);

  // ---------------------------------------------------------------------------
  // 1. WORKOUT IMAGE / VIDEO AI VISION STATE
  // ---------------------------------------------------------------------------
  const [workoutMediaPreview, setWorkoutMediaPreview] = useState<string | null>(null);
  const [workoutMediaKind, setWorkoutMediaKind] = useState<'image' | 'video'>('image');
  const [workoutMediaMime, setWorkoutMediaMime] = useState<string>('image/jpeg');
  const [workoutHint, setWorkoutHint] = useState<ExerciseType>('squat');
  const [isAnalyzingWorkout, setIsAnalyzingWorkout] = useState(false);
  const [workoutVisionError, setWorkoutVisionError] = useState<string | null>(null);
  const [workoutAnalysis, setWorkoutAnalysis] = useState<WorkoutVisionAnalysis | null>(null);

  // Editable user confirmation fields before logging workout
  const [confirmExerciseType, setConfirmExerciseType] = useState<ExerciseType>('squat');
  const [confirmExerciseName, setConfirmExerciseName] = useState<string>('Squats');
  const [confirmReps, setConfirmReps] = useState<number>(0);
  const [confirmDurationMin, setConfirmDurationMin] = useState<number>(10);
  const [confirmNotes, setConfirmNotes] = useState<string>('');
  const [workoutIdempotencyKey, setWorkoutIdempotencyKey] = useState<string>('');
  const [isSavingWorkout, setIsSavingWorkout] = useState(false);
  const [workoutSaveError, setWorkoutSaveError] = useState<string | null>(null);

  // ---------------------------------------------------------------------------
  // 2. LIVE CAMERA BIOMECHANICAL POSE TRACKING (MediaPipe + AetherMotionEngine)
  // ---------------------------------------------------------------------------
  const [selectedCameraProtocol, setSelectedCameraProtocol] = useState<
    SupportedMotionExercise | 'auto'
  >('auto');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isSessionPaused, setIsSessionPaused] = useState(false);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [isSandboxDemo, setIsSandboxDemo] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [repCount, setRepCount] = useState(0);
  const [holdSeconds, setHoldSeconds] = useState(0);
  const [incompleteRepCount, setIncompleteRepCount] = useState(0);
  const [motionScore, setMotionScore] = useState(0);
  const [motionOutput, setMotionOutput] = useState<MotionEngineOutput | null>(null);
  const [feedback, setFeedback] = useState(
    'Step into view when you are ready — Aither Vision adapts smoothly to your pace and angle.'
  );
  const [workoutDurationSec, setWorkoutDurationSec] = useState(0);
  const [cameraReviewOpen, setCameraReviewOpen] = useState(false);
  const [confirmCameraExercise, setConfirmCameraExercise] =
    useState<CameraTrackableExercise>('squat');
  const [cameraIdempotencyKey, setCameraIdempotencyKey] = useState<string>('');
  const [cameraSaveError, setCameraSaveError] = useState<string | null>(null);
  const [isSavingCamera, setIsSavingCamera] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevLumaRef = useRef<Uint8Array | null>(null);
  const unstableStreakRef = useRef<number>(0);
  const isPausedRef = useRef<boolean>(false);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const poseModelPromiseRef = useRef<Promise<PoseLandmarker> | null>(null);
  const motionEngineRef = useRef<AetherMotionEngine>(
    new AetherMotionEngine({ targetExercise: 'auto' })
  );
  const lastVideoTimeRef = useRef<number>(-1);
  const lastTimestampRef = useRef<number>(0);
  const lastUiSyncRef = useRef<number>(0);
  const prevRepCountRef = useRef<number>(0);
  const lastDetectedExerciseRef = useRef<SupportedMotionExercise | null>(null);
  const demoStageRef = useRef<'READY' | 'PEAK'>('READY');
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastRepTimeRef = useRef<number>(0);
  const timerIntervalRef = useRef<number | null>(null);
  const phaseRef = useRef<number>(0);
  const directionRef = useRef<number>(1);
  const isTrackingRef = useRef<boolean>(false);
  const trackedPoseFramesRef = useRef<number>(0);
  const liveSessionTokenRef = useRef<string | null>(null);
  const isMountedRef = useRef<boolean>(true);

  // ---------------------------------------------------------------------------
  // 3. FOOD & MEAL AI VISION STATE
  // ---------------------------------------------------------------------------
  const [foodImagePreview, setFoodImagePreview] = useState<string | null>(null);
  const [foodMimeType, setFoodMimeType] = useState<string>('image/jpeg');
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [isAnalyzingFood, setIsAnalyzingFood] = useState(false);
  const [foodVisionError, setFoodVisionError] = useState<string | null>(null);
  const [foodAnalysis, setFoodAnalysis] = useState<FoodVisionAnalysis | null>(null);

  // Editable meal confirmation state
  const [editableMealTitle, setEditableMealTitle] = useState('');
  const [editableDietCategory, setEditableDietCategory] = useState<DietaryPreference>(
    user?.dietaryPreference || 'vegetarian'
  );
  const [editableFoodItems, setEditableFoodItems] = useState<string[]>([]);
  const [newFoodItemInput, setNewFoodItemInput] = useState('');
  const [portionMultiplier, setPortionMultiplier] = useState<number>(1);
  const [mealIdempotencyKey, setMealIdempotencyKey] = useState<string>('');
  const [isSavingMeal, setIsSavingMeal] = useState(false);
  const [mealSaveError, setMealSaveError] = useState<string | null>(null);

  const isImperial = user?.preferredUnits === 'imperial';
  const userAgeGroup = resolveAgeGroupFromUser(user);
  const minorUser = isMinorUser(user);
  const activeDisplayExerciseId: CameraTrackableExercise =
    selectedCameraProtocol !== 'auto'
      ? selectedCameraProtocol
      : motionOutput?.classifiedExercise ||
        motionOutput?.candidateExercise ||
        lastDetectedExerciseRef.current ||
        'squat';
  const currentCameraExercise =
    CAMERA_EXERCISES.find(e => e.id === activeDisplayExerciseId) || CAMERA_EXERCISES[0];

  const todayDateStr = new Date().toISOString().slice(0, 10);
  const todayRewardedAiCount = fitnessSessions.filter(
    s =>
      s.verifiedWithAetherVision &&
      s.timestamp.slice(0, 10) === todayDateStr &&
      (s.playerXpEarned > 0 || (s.goldEarned ?? 0) > 0)
  ).length;
  const totalMinutes = fitnessSessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const totalVerifiedCount = fitnessSessions.filter(s => s.verifiedWithAetherVision).length;
  const reconciledCounters = React.useMemo(
    () => reconcileExerciseCounters(stats.exerciseCounters, fitnessSessions),
    [stats.exerciseCounters, fitnessSessions]
  );
  const separateCounterSummary = React.useMemo(
    () => summarizeSeparateExerciseCounters(reconciledCounters),
    [reconciledCounters]
  );
  const liveRewardPreview = React.useMemo(
    () =>
      computeWorkoutRewardMetrics({
        durationMinutes: Math.max(1, Math.round(workoutDurationSec / 60)),
        repetitions: repCount,
        verifiedWithAetherVision: !isSandboxDemo,
      }),
    [workoutDurationSec, repCount, isSandboxDemo]
  );

  // ===========================================================================
  // WORKOUT MEDIA UPLOAD & GEMINI VISION HANDLERS
  // ===========================================================================
  const handleWorkoutFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setWorkoutVisionError(null);
    setWorkoutSaveError(null);
    setWorkoutAnalysis(null);

    if (file.size > 16 * 1024 * 1024) {
      setWorkoutVisionError(
        'File is larger than 16 MB. Please upload a shorter clip or compressed photo.'
      );
      return;
    }

    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      setWorkoutVisionError(
        'Please select a valid image (JPG, PNG, WebP) or video (MP4, WebM, MOV).'
      );
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setWorkoutMediaPreview(dataUrl);
      setWorkoutMediaKind(isVideo ? 'video' : 'image');
      setWorkoutMediaMime(file.type || (isVideo ? 'video/mp4' : 'image/jpeg'));
    } catch (err: any) {
      setWorkoutVisionError(err?.message || 'Unable to read uploaded file.');
    }
  };

  const handleAnalyzeWorkoutMedia = async () => {
    if (!workoutMediaPreview) return;
    setIsAnalyzingWorkout(true);
    setWorkoutVisionError(null);
    setWorkoutSaveError(null);

    try {
      const headers = await getLifequestAuthHeaders(user?.id, true);
      const resp = await fetch('/api/vision/analyze-workout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mediaBase64: workoutMediaPreview,
          mimeType: workoutMediaMime,
          mediaKind: workoutMediaKind,
          selectedExerciseHint: workoutHint,
          userContext: {
            ageYears: user?.ageYears,
            ageGroup: userAgeGroup,
            activityLevel: user?.activityLevel,
          },
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        setWorkoutVisionError(data?.error || 'Workout AI analysis failed.');
        return;
      }

      const analysis = data as WorkoutVisionAnalysis;
      setWorkoutAnalysis(analysis);
      const mappedType: ExerciseType =
        analysis.exerciseType !== 'unknown' ? analysis.exerciseType : workoutHint;
      setConfirmExerciseType(mappedType);
      setConfirmExerciseName(
        analysis.identified
          ? analysis.exerciseName
          : EXERCISE_OPTIONS.find(o => o.id === mappedType)?.name || 'Physical Activity'
      );
      setConfirmReps(analysis.repsSupported ? analysis.estimatedReps : 0);
      setConfirmDurationMin(
        analysis.durationSupported && analysis.estimatedDurationMinutes > 0
          ? Math.max(1, Math.round(analysis.estimatedDurationMinutes))
          : 10
      );
      setConfirmNotes(
        analysis.observations?.length
          ? `Vision Training (${analysis.mediaKind}): ${analysis.observations[0]}`
          : ''
      );
      setWorkoutIdempotencyKey(createIdempotencyKey());
    } catch (err: any) {
      setWorkoutVisionError(
        err?.message || 'Network error contacting Vision Training server.'
      );
    } finally {
      setIsAnalyzingWorkout(false);
    }
  };

  const handleConfirmWorkoutMediaLog = async () => {
    if (!workoutAnalysis) return;
    const lockedReps =
      workoutAnalysis.mediaKind === 'video' && workoutAnalysis.repsSupported
        ? Math.max(0, Math.round(Number(workoutAnalysis.estimatedReps || 0)))
        : 0;
    const lockedDurationMin =
      workoutAnalysis.durationSupported && workoutAnalysis.estimatedDurationMinutes > 0
        ? Math.max(1, Math.round(workoutAnalysis.estimatedDurationMinutes))
        : 10;
    const isVisionVerified = Boolean(
      workoutAnalysis.identified &&
        workoutAnalysis.mediaKind === 'video' &&
        workoutAnalysis.repsSupported &&
        lockedReps > 0 &&
        workoutAnalysis.confidence >= 60 &&
        workoutAnalysis.visionProof
    );
    if (!isVisionVerified) {
      setWorkoutSaveError(
        workoutAnalysis.mediaKind === 'image'
          ? 'Still photos provide form feedback only (0 XP). Upload a workout video with clear repetitions or use Live Camera Pose Tracking to earn verified XP.'
          : 'AI video verification could not confirm active repetitions (confidence >= 60%). Upload a clearer workout clip or use Live Camera Pose Tracking.'
      );
      return;
    }

    setIsSavingWorkout(true);
    setWorkoutSaveError(null);

    const idemKey = workoutIdempotencyKey || createIdempotencyKey();
    if (!workoutIdempotencyKey) setWorkoutIdempotencyKey(idemKey);

    const lockedExerciseType: ExerciseType =
      workoutAnalysis.exerciseType !== 'unknown' ? workoutAnalysis.exerciseType : confirmExerciseType;
    const lockedExerciseName =
      confirmExerciseName.trim() || workoutAnalysis.exerciseName || 'Verified Workout';

    const result = await logFitnessSession({
      exerciseType: lockedExerciseType,
      exerciseName: lockedExerciseName,
      repetitions: lockedReps > 0 ? lockedReps : undefined,
      durationMinutes: lockedDurationMin,
      verifiedWithAetherVision: isVisionVerified,
      visionProof: workoutAnalysis.visionProof,
      observations: workoutAnalysis.observations,
      notes:
        confirmNotes.trim() ||
        `Aither Vision ${workoutAnalysis.mediaKind} verified exercise.`,
      idempotencyKey: idemKey,
    });

    setIsSavingWorkout(false);

    if (!result.success) {
      setWorkoutSaveError(result.error || 'Could not save workout right now. Please try again.');
      return;
    }

    if (!result.deduplicated && !result.dailyCapReached) {
      confetti({
        particleCount: 75,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#1677FF', '#00D9FF', '#10B981', '#F2F7FF'],
      });
    }

    setConfirmedReward({
      kind: 'workout',
      title: lockedExerciseName,
      playerXp: result.rewards?.playerXp ?? 0,
      gold: result.rewards?.gold ?? 0,
      aetherPoints: result.rewards?.aetherPoints ?? 0,
      buffActivated: result.rewards?.buffActivated,
      deduplicated: result.deduplicated,
      dailyCapReached: result.dailyCapReached,
      reps: lockedReps > 0 ? lockedReps : undefined,
      durationMinutes: lockedDurationMin,
      verifiedWithVision: isVisionVerified,
    });
  };

  // ===========================================================================
  // LIVE CAMERA REAL BIOMECHANICAL POSE TRACKING (MediaPipe PoseLandmarker)
  // ===========================================================================
  const ensurePoseLandmarker = useCallback(async (): Promise<PoseLandmarker> => {
    if (poseLandmarkerRef.current) return poseLandmarkerRef.current;
    if (poseModelPromiseRef.current) return poseModelPromiseRef.current;

    const loadPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      let landmarker: PoseLandmarker;
      try {
        landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.38,
          minPosePresenceConfidence: 0.38,
          minTrackingConfidence: 0.4,
        });
      } catch {
        landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.38,
          minPosePresenceConfidence: 0.38,
          minTrackingConfidence: 0.4,
        });
      }
      if (!isMountedRef.current) {
        landmarker.close();
        throw new Error('Component unmounted before pose model finished loading.');
      }
      poseLandmarkerRef.current = landmarker;
      return landmarker;
    })();

    poseModelPromiseRef.current = loadPromise;
    try {
      return await loadPromise;
    } catch (err) {
      poseModelPromiseRef.current = null;
      throw err;
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    prevLumaRef.current = null;
    unstableStreakRef.current = 0;
    isPausedRef.current = false;
    setIsSessionPaused(false);
    lastVideoTimeRef.current = -1;
    isTrackingRef.current = false;
    setIsCameraActive(false);
  }, []);

  const startTimer = () => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = window.setInterval(() => {
      if (!isPausedRef.current) {
        setWorkoutDurationSec(prev => prev + 1);
      }
    }, 1000);
  };

  const togglePauseSession = () => {
    const nextPaused = !isPausedRef.current;
    isPausedRef.current = nextPaused;
    setIsSessionPaused(nextPaused);
    sound.playClick();
    if (nextPaused) {
      setFeedback('Paused for rest — hydrate, catch your breath, and resume whenever you are ready.');
    } else {
      setFeedback('Session resumed! Move comfortably when you are ready.');
    }
  };

  const drawPoseOverlay = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    output: MotionEngineOutput
  ) => {
    const lms = output.smoothedLandmarks;
    if (!lms || lms.length < 29) return;

    const strokeColor = output.cameraUnstable
      ? '#F43F5E'
      : output.phase === 'PEAK'
      ? '#10B981'
      : output.landmarksVisible
      ? '#00D9FF'
      : '#38D9F5';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(2.5, Math.round(width / 180));

    for (const [idxA, idxB] of POSE_SKELETON_CONNECTIONS) {
      const a = lms[idxA];
      const b = lms[idxB];
      if (!a || !b || (a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) continue;
      const ax = (1 - a.x) * width;
      const ay = a.y * height;
      const bx = (1 - b.x) * width;
      const by = b.y * height;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    const keyJoints = [
      POSE_IDX.NOSE,
      POSE_IDX.LEFT_SHOULDER,
      POSE_IDX.RIGHT_SHOULDER,
      POSE_IDX.LEFT_ELBOW,
      POSE_IDX.RIGHT_ELBOW,
      POSE_IDX.LEFT_WRIST,
      POSE_IDX.RIGHT_WRIST,
      POSE_IDX.LEFT_HIP,
      POSE_IDX.RIGHT_HIP,
      POSE_IDX.LEFT_KNEE,
      POSE_IDX.RIGHT_KNEE,
      POSE_IDX.LEFT_ANKLE,
      POSE_IDX.RIGHT_ANKLE,
    ];
    const jointRadius = Math.max(3.5, Math.round(width / 145));
    for (const idx of keyJoints) {
      const lm = lms[idx];
      if (!lm || (lm.visibility ?? 1) < 0.35) continue;
      const x = (1 - lm.x) * width;
      const y = lm.y * height;
      ctx.beginPath();
      ctx.arc(x, y, jointRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#061225';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = strokeColor;
      ctx.stroke();
    }
    ctx.restore();
  };

  const startOpticalMotionLoop = (sandbox: boolean) => {
    if (!motionCanvasRef.current) {
      motionCanvasRef.current = document.createElement('canvas');
      motionCanvasRef.current.width = 64;
      motionCanvasRef.current.height = 48;
    }

    let lastOutput: MotionEngineOutput = motionEngineRef.current.getSnapshot();

    const renderFrame = () => {
      if (!isTrackingRef.current) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const mCanvas = motionCanvasRef.current;

      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          if (!sandbox && video && video.readyState >= 2 && video.videoWidth > 0) {
            if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
              canvas.width = video.videoWidth || 640;
              canvas.height = video.videoHeight || 480;
            }

            ctx.save();
            ctx.scale(-1, 1);
            ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
            ctx.restore();

            ctx.fillStyle = 'rgba(6, 18, 37, 0.18)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            if (!isPausedRef.current && video.currentTime !== lastVideoTimeRef.current && poseLandmarkerRef.current) {
              lastVideoTimeRef.current = video.currentTime;
              const nowMs = Math.max(lastTimestampRef.current + 1, performance.now());
              lastTimestampRef.current = nowMs;

              let cameraUnstable = false;
              let lightingQuality: 'good' | 'dim' | 'bright' = 'good';
              if (mCanvas) {
                const mCtx = mCanvas.getContext('2d', { willReadFrequently: true });
                if (mCtx) {
                  mCtx.drawImage(video, 0, 0, 64, 48);
                  const imgData = mCtx.getImageData(0, 0, 64, 48).data;
                  const totalPixels = 64 * 48;
                  const currLuma = new Uint8Array(totalPixels);
                  for (let i = 0; i < totalPixels; i++) {
                    const idx = i * 4;
                    currLuma[i] = (imgData[idx] * 3 + imgData[idx + 1] * 6 + imgData[idx + 2]) / 10;
                  }
                  lightingQuality = analyzeFrameLighting(currLuma).lightingQuality;
                  const stability = computeBackgroundMotionStability(
                    currLuma,
                    prevLumaRef.current,
                    64,
                    48
                  );
                  if (stability.cameraUnstable) {
                    unstableStreakRef.current += 1;
                  } else {
                    unstableStreakRef.current = 0;
                  }
                  cameraUnstable = unstableStreakRef.current >= 2;
                  prevLumaRef.current = currLuma;
                }
              }

              let rawLandmarks: PoseLandmark[] | undefined;
              try {
                const poseRes = poseLandmarkerRef.current.detectForVideo(video, nowMs);
                rawLandmarks = poseRes.landmarks?.[0] as PoseLandmark[] | undefined;
                if (rawLandmarks && rawLandmarks.length >= 17) {
                  trackedPoseFramesRef.current += 1;
                }
              } catch (detectErr) {
                console.warn('PoseLandmarker frame detection error:', detectErr);
              }

              const output = motionEngineRef.current.processPoseFrame(rawLandmarks, nowMs, {
                cameraUnstable,
                lightingQuality,
              });

              const repChanged = output.repCount > prevRepCountRef.current;
              const criticalChanged =
                repChanged ||
                output.holdSeconds !== lastOutput.holdSeconds ||
                output.phase !== lastOutput.phase ||
                output.confidenceLevel !== lastOutput.confidenceLevel ||
                output.classifiedExercise !== lastOutput.classifiedExercise ||
                output.protocolMismatch !== lastOutput.protocolMismatch ||
                output.cameraUnstable !== lastOutput.cameraUnstable ||
                output.landmarksVisible !== lastOutput.landmarksVisible;

              if (repChanged) {
                prevRepCountRef.current = output.repCount;
                sound.playRepCount();
              }
              if (output.classifiedExercise) {
                lastDetectedExerciseRef.current = output.classifiedExercise;
              }
              lastOutput = output;

              if (criticalChanged || nowMs - lastUiSyncRef.current >= 100) {
                lastUiSyncRef.current = nowMs;
                setMotionOutput(output);
                setRepCount(output.repCount);
                setHoldSeconds(output.holdSeconds);
                setIncompleteRepCount(output.incompleteRepCount);
                setMotionScore(output.motionIntensity);
                setFeedback(output.feedback);
              }
            }

            drawPoseOverlay(ctx, canvas.width, canvas.height, lastOutput);

            const barW = Math.min(
              canvas.width - 32,
              Math.round((lastOutput.motionIntensity / 100) * (canvas.width - 32))
            );
            ctx.fillStyle = lastOutput.cameraUnstable
              ? 'rgba(244, 63, 94, 0.85)'
              : lastOutput.landmarksVisible
              ? 'rgba(16, 185, 129, 0.85)'
              : 'rgba(0, 217, 255, 0.75)';
            ctx.fillRect(16, canvas.height - 14, Math.max(8, barW), 6);
          } else if (sandbox) {
            canvas.width = 640;
            canvas.height = 360;
            ctx.fillStyle = '#061225';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            phaseRef.current += 0.025 * directionRef.current;
            if (phaseRef.current >= 1) {
              phaseRef.current = 1;
              directionRef.current = -1;
            } else if (phaseRef.current <= 0) {
              phaseRef.current = 0;
              directionRef.current = 1;
            }
            const t = phaseRef.current;
            const cx = canvas.width / 2;
            const cy = canvas.height / 2;
            const dip =
              activeDisplayExerciseId === 'squat' || activeDisplayExerciseId === 'lunge' ? t * 48 : 0;

            ctx.strokeStyle = '#38D9F5';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy - 80 + dip, 18, 0, Math.PI * 2);
            ctx.moveTo(cx, cy - 62 + dip);
            ctx.lineTo(cx, cy + 15 + dip);
            ctx.moveTo(cx - 42, cy - 35 + dip);
            ctx.lineTo(cx + 42, cy - 35 + dip);
            ctx.moveTo(cx, cy + 15 + dip);
            ctx.lineTo(cx - 28, cy + 95);
            ctx.moveTo(cx, cy + 15 + dip);
            ctx.lineTo(cx + 28, cy + 95);
            ctx.stroke();

            ctx.fillStyle = '#94A8C7';
            ctx.font = '12px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(
              'DEMO PREVIEW ONLY — Practice guide (not eligible for AI Camera Verification bonus)',
              cx,
              28
            );

            const now = Date.now();
            if (t >= 0.88 && demoStageRef.current !== 'PEAK') {
              demoStageRef.current = 'PEAK';
            } else if (t <= 0.12 && demoStageRef.current === 'PEAK') {
              if (now - lastRepTimeRef.current > 1200) {
                lastRepTimeRef.current = now;
                demoStageRef.current = 'READY';
                setRepCount(prev => prev + 1);
              }
            }
          }
        }
      }

      animationFrameRef.current = requestAnimationFrame(renderFrame);
    };

    animationFrameRef.current = requestAnimationFrame(renderFrame);
  };

  const startCamera = async () => {
    setCameraError(null);
    setCameraReviewOpen(false);
    setCameraSaveError(null);
    setIsSandboxDemo(false);
    setIsModelLoading(true);

    motionEngineRef.current.setTargetExercise(selectedCameraProtocol);
    motionEngineRef.current.reset();
    prevRepCountRef.current = 0;
    lastDetectedExerciseRef.current = null;
    lastVideoTimeRef.current = -1;
    prevLumaRef.current = null;
    unstableStreakRef.current = 0;
    trackedPoseFramesRef.current = 0;
    liveSessionTokenRef.current = null;
    isPausedRef.current = false;
    setIsSessionPaused(false);
    setRepCount(0);
    setHoldSeconds(0);
    setIncompleteRepCount(0);
    setMotionScore(0);
    setMotionOutput(motionEngineRef.current.getSnapshot());
    setFeedback('Preparing pose tracker — move at a safe, comfortable pace.');

    try {
      const [stream, , sessionStart] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        }),
        ensurePoseLandmarker(),
        startLiveMotionSessionServer(user?.id, selectedCameraProtocol),
      ]);

      if (sessionStart.ok && sessionStart.data?.liveSessionToken) {
        liveSessionTokenRef.current = sessionStart.data.liveSessionToken;
      }

      if (!isMountedRef.current) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = async () => {
          try {
            await videoRef.current?.play();
          } catch {
            // ignore autoplay rejection
          }
          if (!isMountedRef.current) return;
          setIsModelLoading(false);
          setIsCameraActive(true);
          isTrackingRef.current = true;
          setFeedback(
            selectedCameraProtocol === 'auto'
              ? 'Pose tracker active (Auto-Detect). Perform clear full-range repetitions in view.'
              : `Pose tracker active (${MOTION_EXERCISE_LABELS[selectedCameraProtocol]}). Assume starting position in view.`
          );
          startOpticalMotionLoop(false);
          startTimer();
          sound.playClick();
        };
      } else {
        setIsModelLoading(false);
      }
    } catch (err: any) {
      console.warn('Camera or pose model initialization error:', err);
      setIsModelLoading(false);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
      const msg = String(err?.message || '');
      if (
        msg.toLowerCase().includes('wasm') ||
        msg.toLowerCase().includes('fetch') ||
        msg.toLowerCase().includes('model')
      ) {
        setCameraError(
          'Could not initialize the local pose tracking model. Please refresh and try again, or upload a workout clip on Workout Media AI.'
        );
      } else {
        setCameraError(
          'Camera permission denied or no camera detected. You can upload a workout photo or video on Workout Media AI instead, or practice with the Demo Preview below.'
        );
      }
    }
  };

  const handleFinishCameraWorkout = () => {
    const snap = motionEngineRef.current.getSnapshot();
    const resolvedExercise: CameraTrackableExercise =
      selectedCameraProtocol !== 'auto'
        ? selectedCameraProtocol
        : lastDetectedExerciseRef.current ||
          snap.classifiedExercise ||
          snap.candidateExercise ||
          'squat';
    stopCamera();
    setConfirmCameraExercise(resolvedExercise);
    setRepCount(snap.repCount);
    setHoldSeconds(snap.holdSeconds);
    setCameraIdempotencyKey(createIdempotencyKey());
    setCameraSaveError(null);
    setCameraReviewOpen(true);
  };

  const handleConfirmCameraSave = async () => {
    if (isSandboxDemo) {
      setCameraSaveError(
        'Visual Demo Preview is for calibration only and cannot be logged for XP or progression. Start Live Camera tracking to verify your real movement.'
      );
      return;
    }

    if (workoutDurationSec < 5 || trackedPoseFramesRef.current < 12) {
      setCameraSaveError(
        'Perform at least 5 seconds of visible pose-tracked movement in frame before saving verified XP.'
      );
      return;
    }

    setIsSavingCamera(true);
    setCameraSaveError(null);

    const durMin = Math.max(1, Math.round(workoutDurationSec / 60));
    const idemKey = cameraIdempotencyKey || createIdempotencyKey();
    if (!cameraIdempotencyKey) setCameraIdempotencyKey(idemKey);

    const snap = motionEngineRef.current.getSnapshot();
    const detectedEntries =
      selectedCameraProtocol === 'auto'
        ? (Object.entries(snap.exerciseRepCounts || {}) as Array<[SupportedMotionExercise, number]>)
            .filter(([, count]) => Number(count) > 0)
        : [];

    // Log each distinct detected exercise under its own separate counter when Auto-Detect tracked >1 modality
    if (detectedEntries.length > 1) {
      let totalXp = 0;
      let totalGold = 0;
      let totalAp = 0;
      let totalRepsLogged = 0;
      let anyBuff = false;
      let anyDedup = false;
      let anyCap = false;
      const perExDuration = Math.max(1, Math.round(durMin / detectedEntries.length));

      for (const [exId, exReps] of detectedEntries) {
        const label =
          CAMERA_EXERCISES.find(e => e.id === exId)?.name ||
          MOTION_EXERCISE_LABELS[exId] ||
          'Workout';
        const exEvents = (snap.repEvents || []).filter(ev => ev.exercise === exId);
        const proofRes = await verifyLiveMotionSessionServer({
          userId: user?.id,
          exerciseType: exId,
          repCount: exReps,
          holdSeconds: exId === 'plank' ? snap.holdSeconds : 0,
          durationSec: workoutDurationSec,
          trackedFrames: trackedPoseFramesRef.current,
          isSandboxDemo,
          confidence: motionOutput?.confidence,
          liveSessionToken: liveSessionTokenRef.current || undefined,
          repEvents: exEvents,
        });
        if (!proofRes.ok || !proofRes.data?.visionProof) {
          setIsSavingCamera(false);
          setCameraSaveError(proofRes.error || `Could not verify ${label} motion session.`);
          return;
        }
        const verifiedReps = proofRes.data.verifiedReps ?? exReps;
        const res = await logFitnessSession({
          exerciseType: exId,
          exerciseName: label,
          repetitions: verifiedReps,
          durationMinutes: perExDuration,
          verifiedWithAetherVision: true,
          visionProof: proofRes.data.visionProof,
          notes:
            exId === 'plank' && snap.holdSeconds > 0
              ? `Live Pose Landmark Tracking (${snap.holdSeconds}s plank hold, ${verifiedReps} endurance units).`
              : `Live Pose Landmark Tracking (${verifiedReps} verified repetitions).`,
          idempotencyKey: `${idemKey}:${exId}`,
        });
        if (!res.success) {
          setIsSavingCamera(false);
          setCameraSaveError(res.error || `Failed to save ${label} session.`);
          return;
        }
        totalXp += res.rewards?.playerXp ?? 0;
        totalGold += res.rewards?.gold ?? 0;
        totalAp += res.rewards?.aetherPoints ?? 0;
        totalRepsLogged += verifiedReps;
        anyBuff = anyBuff || Boolean(res.rewards?.buffActivated);
        anyDedup = anyDedup || Boolean(res.deduplicated);
        anyCap = anyCap || Boolean(res.dailyCapReached);
      }

      setIsSavingCamera(false);
      liveSessionTokenRef.current = null;
      motionEngineRef.current.reset();
      setCameraReviewOpen(false);
      setRepCount(0);
      setHoldSeconds(0);
      setIncompleteRepCount(0);
      setWorkoutDurationSec(0);
      setMotionOutput(null);

      setConfirmedReward({
        kind: 'workout',
        title: `${detectedEntries.length} Tracked Exercises`,
        playerXp: totalXp,
        gold: totalGold,
        aetherPoints: totalAp,
        buffActivated: anyBuff,
        deduplicated: anyDedup,
        dailyCapReached: anyCap,
        reps: totalRepsLogged,
        durationMinutes: durMin,
        verifiedWithVision: true,
      });
      return;
    }

    const lockedRepCount = snap.repCount;
    const lockedHoldSeconds = snap.holdSeconds;
    const lockedExEvents = (snap.repEvents || []).filter(ev => ev.exercise === confirmCameraExercise);
    const verifiedLive =
      lockedRepCount > 0 || (confirmCameraExercise === 'plank' && lockedHoldSeconds >= 5);

    if (!verifiedLive) {
      setIsSavingCamera(false);
      setCameraSaveError(
        confirmCameraExercise === 'plank'
          ? 'Hold an aligned plank for at least 5 seconds so Aither Vision can verify your session.'
          : 'Complete at least 1 AI-verified repetition before saving this session.'
      );
      return;
    }

    const proofRes = await verifyLiveMotionSessionServer({
      userId: user?.id,
      exerciseType: confirmCameraExercise,
      repCount: lockedRepCount,
      holdSeconds: lockedHoldSeconds,
      durationSec: workoutDurationSec,
      trackedFrames: trackedPoseFramesRef.current,
      isSandboxDemo,
      confidence: motionOutput?.confidence,
      liveSessionToken: liveSessionTokenRef.current || undefined,
      repEvents: lockedExEvents,
    });
    if (!proofRes.ok || !proofRes.data?.visionProof) {
      setIsSavingCamera(false);
      setCameraSaveError(proofRes.error || 'Could not obtain live pose verification proof.');
      return;
    }

    const authoritativeReps = proofRes.data.verifiedReps ?? lockedRepCount;
    const resolvedName =
      CAMERA_EXERCISES.find(e => e.id === confirmCameraExercise)?.name ||
      MOTION_EXERCISE_LABELS[confirmCameraExercise] ||
      'Workout';

    const result = await logFitnessSession({
      exerciseType: confirmCameraExercise,
      exerciseName: resolvedName,
      repetitions: authoritativeReps > 0 ? authoritativeReps : undefined,
      durationMinutes: durMin,
      verifiedWithAetherVision: true,
      visionProof: proofRes.data.visionProof,
      notes:
        confirmCameraExercise === 'plank' && lockedHoldSeconds > 0
          ? `Live Pose Landmark Tracking (${lockedHoldSeconds}s plank hold, ${authoritativeReps} endurance points).`
          : `Live Pose Landmark Tracking (${authoritativeReps} verified repetitions).`,
      idempotencyKey: idemKey,
    });

    setIsSavingCamera(false);
    if (!result.success) {
      setCameraSaveError(result.error || 'Failed to save workout session.');
      return;
    }

    liveSessionTokenRef.current = null;
    motionEngineRef.current.reset();
    setCameraReviewOpen(false);
    setRepCount(0);
    setHoldSeconds(0);
    setIncompleteRepCount(0);
    setWorkoutDurationSec(0);
    setMotionOutput(null);

    setConfirmedReward({
      kind: 'workout',
      title: resolvedName,
      playerXp: result.rewards?.playerXp ?? 0,
      gold: result.rewards?.gold ?? 0,
      aetherPoints: result.rewards?.aetherPoints ?? 0,
      buffActivated: result.rewards?.buffActivated,
      deduplicated: result.deduplicated,
      dailyCapReached: result.dailyCapReached,
      reps: authoritativeReps,
      durationMinutes: durMin,
      verifiedWithVision: verifiedLive,
    });
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopCamera();
      if (poseLandmarkerRef.current) {
        try {
          poseLandmarkerRef.current.close();
        } catch {
          // ignore
        }
        poseLandmarkerRef.current = null;
      }
    };
  }, [stopCamera]);

  // Stop camera if navigating away from Live Camera tab
  useEffect(() => {
    if (activeMode !== 'live_camera') {
      stopCamera();
    }
  }, [activeMode, stopCamera]);

  // ===========================================================================
  // FOOD PHOTO AI VISION HANDLERS
  // ===========================================================================
  const handleFoodFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFoodVisionError(null);
    setMealSaveError(null);
    setFoodAnalysis(null);

    if (!file.type.startsWith('image/')) {
      setFoodVisionError('Please select a food photograph (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setFoodVisionError('Image file is larger than 12 MB. Please upload a smaller photo.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFoodImagePreview(dataUrl);
      setFoodMimeType(file.type || 'image/jpeg');
    } catch (err: any) {
      setFoodVisionError(err?.message || 'Could not read image file.');
    }
  };

  const handleAnalyzeFoodPhoto = async () => {
    if (!foodImagePreview) return;
    setIsAnalyzingFood(true);
    setFoodVisionError(null);
    setMealSaveError(null);

    const allergies =
      user?.foodAllergiesList && user.foodAllergiesList.length > 0
        ? user.foodAllergiesList
        : user?.foodAllergies
        ? user.foodAllergies.split(',').map(s => s.trim()).filter(Boolean)
        : [];

    try {
      const headers = await getLifequestAuthHeaders(user?.id, true);
      const resp = await fetch('/api/vision/analyze-food', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mediaBase64: foodImagePreview,
          mimeType: foodMimeType,
          userContext: {
            dietaryPreference: user?.dietaryPreference,
            ageYears: user?.ageYears,
            ageGroup: userAgeGroup,
            allergies,
            intolerances: user?.foodIntolerances || [],
          },
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        setFoodVisionError(data?.error || 'Food AI analysis failed.');
        return;
      }

      const analysis = data as FoodVisionAnalysis;
      setFoodAnalysis(analysis);
      setEditableMealTitle(analysis.mealTitle || 'Analyzed Meal');
      setEditableDietCategory(analysis.dietaryCategory || user?.dietaryPreference || 'vegetarian');
      setEditableFoodItems(analysis.items.map(it => `${it.name} (${it.estimatedPortion})`));
      setPortionMultiplier(1);
      setMealIdempotencyKey(createIdempotencyKey());
    } catch (err: any) {
      setFoodVisionError(
        err?.message || 'Network error contacting Vision Training food analysis.'
      );
    } finally {
      setIsAnalyzingFood(false);
    }
  };

  const scaledTotals = React.useMemo(() => {
    if (!foodAnalysis) return null;
    const scale = (r: { min: number; max: number; mid: number }) => ({
      min: Math.round(r.min * portionMultiplier),
      max: Math.round(r.max * portionMultiplier),
      mid: Math.round(r.mid * portionMultiplier),
    });
    return {
      proteinG: scale(foodAnalysis.estimatedTotals.proteinG),
      carbsG: scale(foodAnalysis.estimatedTotals.carbsG),
      fatG: scale(foodAnalysis.estimatedTotals.fatG),
      fibreG: scale(foodAnalysis.estimatedTotals.fibreG),
      energyKcal: scale(foodAnalysis.estimatedTotals.energyKcal),
    };
  }, [foodAnalysis, portionMultiplier]);

  const handleConfirmLogAnalyzedMeal = async () => {
    if (!foodAnalysis || !scaledTotals) return;
    setIsSavingMeal(true);
    setMealSaveError(null);

    const idemKey = mealIdempotencyKey || createIdempotencyKey();
    if (!mealIdempotencyKey) setMealIdempotencyKey(idemKey);

    const result = await logMeal({
      mealType,
      title: editableMealTitle.trim() || foodAnalysis.mealTitle,
      foodItems: editableFoodItems.filter(Boolean),
      dietaryCategory: editableDietCategory,
      balancedNotes:
        foodAnalysis.educationalExplanation ||
        'Image-based meal analysis logged in Aetheria.',
      nutritionEstimate: {
        isImageEstimate: true,
        confidence: foodAnalysis.confidence,
        confidenceLevel: foodAnalysis.confidenceLevel,
        estimateDisclaimer: foodAnalysis.estimateDisclaimer,
        items: foodAnalysis.items,
        estimatedTotals: scaledTotals,
        foodGroupsRepresented: foodAnalysis.foodGroupsRepresented,
        micronutrients: foodAnalysis.micronutrients,
        nutrientContributors: foodAnalysis.nutrientContributors,
        educationalExplanation: foodAnalysis.educationalExplanation,
        varietyAndBalanceSuggestions: foodAnalysis.varietyAndBalanceSuggestions,
        allergenWatchNotice: foodAnalysis.allergenWatchNotice,
      },
      idempotencyKey: idemKey,
    });

    setIsSavingMeal(false);
    if (!result.success) {
      setMealSaveError(result.error || 'Could not log analyzed meal.');
      return;
    }

    if (!result.deduplicated && !result.dailyCapReached) {
      confetti({
        particleCount: 65,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#1677FF', '#00D9FF', '#10B981', '#FBBF24'],
      });
    }

    setConfirmedReward({
      kind: 'meal',
      title: editableMealTitle.trim() || foodAnalysis.mealTitle,
      playerXp: result.rewards?.playerXp ?? 0,
      gold: result.rewards?.gold ?? 0,
      aetherPoints: result.rewards?.aetherPoints ?? 0,
      deduplicated: result.deduplicated,
      dailyCapReached: result.dailyCapReached,
    });
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Unified Header Banner */}
      <FeatureBanner themeId="dashboard" data-tutorial-id="fitness-tracker">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A8C7]">
              <span className="font-['Cinzel'] font-semibold text-[#00D9FF] uppercase tracking-widest">
                Aither Vision AI Sanctuary
              </span>
              <span aria-hidden="true">·</span>
              <span>AI-Verified Training Only · Cap {todayRewardedAiCount} / 12 Today</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-['Cinzel'] text-[#F2F7FF]">
              Vision Training
            </h1>
            <p className="text-xs sm:text-sm text-[#94A8C7] max-w-2xl leading-relaxed">
              Verify workouts via Workout Media AI or live 33-point BlazePose camera tracking, and analyze meal nutrition. All exercise XP and progression are granted exclusively from AI-verified sessions.
            </p>
          </div>
        </div>

        {/* Mode Switcher (Strictly 3 AI-Verified Modes) */}
        <div className="mt-5 pt-4 border-t border-[#1E3A63]">
          <FeatureTabBar<VisionTrainingTab>
            themeId="dashboard"
            layoutId="vision-training-mode-pill"
            ariaLabel="Vision Training modes"
            activeId={activeMode}
            onSelect={nextTab => {
              if (nextTab !== 'live_camera') stopCamera();
              setVisionSubTab(nextTab);
            }}
            tabs={[
              { id: 'workout_media', label: 'Workout Media AI', icon: Video },
              { id: 'live_camera', label: 'Live Camera', icon: Camera },
              { id: 'food_photo', label: 'Meal Photo AI', icon: Utensils },
            ]}
          />
        </div>
      </FeatureBanner>

      <RpgSubTabTransition tabKey={activeMode}>
        {/* =================================================================== */}
        {/* TAB 1: WORKOUT PHOTO / VIDEO UPLOAD AI                              */}
        {/* =================================================================== */}
        {activeMode === 'workout_media' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 5 Cols: Upload & Hint */}
            <div className="lg:col-span-5 lq-surface rounded-2xl p-5 space-y-4">
              <h2 className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF] flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#00D9FF]" />
                <span>Upload Workout Media</span>
              </h2>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#38D9F5] mb-1.5">
                  Optional Activity Hint
                </label>
                <select
                  value={workoutHint}
                  onChange={e => setWorkoutHint(e.target.value as ExerciseType)}
                  className="lq-input"
                >
                  {EXERCISE_OPTIONS.map(opt => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="block border-2 border-dashed border-[#1E3A63] hover:border-[#00D9FF] rounded-2xl p-6 text-center cursor-pointer bg-[#061225] transition-colors">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                  onChange={handleWorkoutFileSelect}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-xl bg-[#0A1930] border border-[#1E3A63] flex items-center justify-center mx-auto mb-3 text-[#00D9FF]">
                  <ImageIcon className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-[#F2F7FF]">
                  Choose a Workout Photo or Video Clip
                </p>
                <p className="text-[11px] text-[#94A8C7] mt-1">
                  Videos verify repetition cycles; photos assess form and posture (max 16 MB).
                </p>
              </label>

              {workoutMediaPreview && (
                <div className="space-y-3">
                  <div className="rounded-xl overflow-hidden border border-[#1E3A63] bg-[#061225] aspect-video flex items-center justify-center">
                    {workoutMediaKind === 'video' ? (
                      <video
                        src={workoutMediaPreview}
                        controls
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <img
                        src={workoutMediaPreview}
                        alt="Uploaded workout preview"
                        className="w-full h-full object-contain"
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleAnalyzeWorkoutMedia}
                    disabled={isAnalyzingWorkout}
                    className="lq-btn lq-btn-primary w-full py-3 text-xs disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4 text-[#00D9FF]" />
                    <span>
                      {isAnalyzingWorkout ? 'Analyzing Movement...' : 'Analyze with Vision AI'}
                    </span>
                  </button>
                </div>
              )}

              {workoutVisionError && (
                <div className="pt-3 border-t border-[#F43F5E]/40 text-xs text-[#F2F7FF] flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
                  <span>{workoutVisionError}</span>
                </div>
              )}
            </div>

            {/* Right 7 Cols: Structured Analysis & Review-Before-Save */}
            <div className="lg:col-span-7">
              {!workoutAnalysis ? (
                <div className="lq-surface rounded-2xl p-8 text-center space-y-3 min-h-[280px] flex flex-col items-center justify-center">
                  <Sparkles className="w-9 h-9 text-[#00D9FF]" />
                  <h3 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF]">
                    Ready for Movement Analysis
                  </h3>
                  <p className="text-xs text-[#94A8C7] max-w-md leading-relaxed">
                    Upload a workout photo or short clip on the left to identify the exercise,
                    inspect form observations, and review details before claiming rewards.
                  </p>
                </div>
              ) : (
                <div className="lq-surface rounded-2xl p-6 space-y-5 border border-[#1677FF]/45">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] uppercase tracking-widest text-[#38D9F5] font-semibold block">
                        {workoutAnalysis.movementCategory} · {workoutAnalysis.mediaKind.toUpperCase()}
                      </span>
                      <h3 className="font-['Cinzel'] font-bold text-xl text-[#F2F7FF] mt-0.5">
                        {workoutAnalysis.identified
                          ? workoutAnalysis.exerciseName
                          : 'Needs Your Confirmation'}
                      </h3>
                    </div>
                    <span
                      className={`text-xs font-mono font-semibold ${
                        workoutAnalysis.identified &&
                        workoutAnalysis.mediaKind === 'video' &&
                        workoutAnalysis.repsSupported &&
                        workoutAnalysis.visionProof
                          ? 'text-[#10B981]'
                          : 'text-[#F59E0B]'
                      }`}
                    >
                      {workoutAnalysis.identified
                        ? workoutAnalysis.mediaKind === 'video' &&
                          workoutAnalysis.repsSupported &&
                          workoutAnalysis.visionProof
                          ? 'AI Video Verified'
                          : 'Form Feedback Only (0 XP)'
                        : 'Verification Required'}
                    </span>
                  </div>

                  {/* Counting Limitation & Honesty Notice */}
                  <div className="pt-4 border-t border-[#1E3A63] text-xs text-[#F2F7FF] flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-[#38D9F5] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#38D9F5]">
                        {workoutAnalysis.repsSupported
                          ? `Estimated ${workoutAnalysis.estimatedReps} reps (${workoutAnalysis.estimatedSets} set${workoutAnalysis.estimatedSets > 1 ? 's' : ''}) — verify below`
                          : 'Repetitions Not Auto-Invented'}
                      </p>
                      <p className="text-[#94A8C7] mt-0.5 leading-relaxed">
                        {workoutAnalysis.countingLimitation}
                      </p>
                    </div>
                  </div>

                  {workoutAnalysis.similarExerciseDistinction && (
                    <div className="pt-4 border-t border-[#1E3A63] text-xs text-[#94A8C7]">
                      <span className="font-semibold text-[#38D9F5] block mb-1">
                        Movement Distinction
                      </span>
                      {workoutAnalysis.similarExerciseDistinction}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-[#1E3A63] text-xs">
                    <div className="space-y-1.5">
                      <span className="font-semibold text-[#38D9F5] block">Visual Observations</span>
                      <ul className="space-y-1 text-[#94A8C7]">
                        {workoutAnalysis.observations.map((obs, i) => (
                          <li key={i}>• {obs}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <span className="font-semibold text-[#10B981] block">
                        Form &amp; Safety Notes
                      </span>
                      <ul className="space-y-1 text-[#94A8C7]">
                        {workoutAnalysis.safetyAndFormNotes.map((note, i) => (
                          <li key={i}>• {note}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {workoutAnalysis.ageAppropriateGuidance && (
                    <div className="pt-4 border-t border-[#1E3A63] text-xs text-[#F2F7FF]">
                      <span className="font-semibold text-[#38D9F5] block mb-0.5">
                        {minorUser ? 'Youth Movement Guidance' : 'Activity Note'}
                      </span>
                      <span className="text-[#94A8C7]">
                        {workoutAnalysis.ageAppropriateGuidance}
                      </span>
                    </div>
                  )}

                  {/* User Review & AI Verification Gate Before Saving */}
                  <div className="pt-4 border-t border-[#1E3A63] space-y-4">
                    <h4 className="font-['Cinzel'] font-bold text-xs uppercase tracking-wider text-[#00D9FF]">
                      Review Verified Details Before Claiming Rewards
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[#94A8C7] font-medium mb-1">
                          Verified Exercise Category
                        </label>
                        <div className="lq-input flex items-center justify-between bg-[#040D1B] text-[#F2F7FF]">
                          <span>
                            {EXERCISE_OPTIONS.find(o => o.id === confirmExerciseType)?.name ||
                              workoutAnalysis.exerciseName}
                          </span>
                          <span className="text-[10px] uppercase tracking-wider text-[#10B981] font-semibold">
                            Locked by AI
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[#94A8C7] font-medium mb-1">
                          Session Title
                        </label>
                        <input
                          type="text"
                          value={confirmExerciseName}
                          onChange={e => setConfirmExerciseName(e.target.value)}
                          className="lq-input"
                        />
                      </div>

                      <div>
                        <label className="block text-[#94A8C7] font-medium mb-1">
                          Verified Duration (Minutes)
                        </label>
                        <div className="lq-input font-mono tabular-nums flex items-center justify-between bg-[#040D1B] text-[#F2F7FF]">
                          <span>{confirmDurationMin} min</span>
                          <span className="text-[10px] font-sans uppercase tracking-wider text-[#38D9F5]">
                            AI Locked
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[#94A8C7] font-medium mb-1">
                          Repetitions{' '}
                          {workoutAnalysis.mediaKind === 'image'
                            ? '(Image — 0 Counted)'
                            : '(Locked by Aither Vision)'}
                        </label>
                        <div className="lq-input font-mono tabular-nums flex items-center justify-between bg-[#040D1B] text-[#10B981] font-bold">
                          <span>{workoutAnalysis.repsSupported ? workoutAnalysis.estimatedReps : 0}</span>
                          <span className="text-[10px] font-sans uppercase tracking-wider text-[#10B981]">
                            Read-Only
                          </span>
                        </div>
                      </div>
                    </div>

                    {workoutSaveError && (
                      <div className="text-xs text-[#F43F5E] font-medium">
                        {workoutSaveError}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <span className="text-[11px] text-[#94A8C7]">
                        {workoutAnalysis.identified &&
                        workoutAnalysis.mediaKind === 'video' &&
                        workoutAnalysis.repsSupported &&
                        confirmReps > 0 &&
                        workoutAnalysis.confidence >= 60 &&
                        workoutAnalysis.visionProof
                          ? `AI Video Verified (${todayRewardedAiCount}/12 daily cap) · Grants balanced XP, Gold & Warrior’s Momentum.`
                          : workoutAnalysis.mediaKind === 'image'
                          ? 'Still photos provide form review only (0 XP). Upload a workout video or use Live Camera Pose Tracking.'
                          : 'Upload a clearer workout video with verified reps or use Live Camera Pose Tracking.'}
                      </span>

                      <button
                        type="button"
                        onClick={handleConfirmWorkoutMediaLog}
                        disabled={
                          isSavingWorkout ||
                          !workoutAnalysis.identified ||
                          workoutAnalysis.mediaKind !== 'video' ||
                          !workoutAnalysis.repsSupported ||
                          confirmReps <= 0 ||
                          workoutAnalysis.confidence < 60 ||
                          !workoutAnalysis.visionProof
                        }
                        className="lq-btn lq-btn-gold px-5 py-3 text-xs shrink-0 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isSavingWorkout
                            ? 'Verifying...'
                            : workoutAnalysis.identified &&
                              workoutAnalysis.mediaKind === 'video' &&
                              workoutAnalysis.repsSupported &&
                              Boolean(workoutAnalysis.visionProof)
                            ? 'Confirm AI Verification & Claim'
                            : 'Requires Video or Live Pose'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: LIVE CAMERA REAL BIOMECHANICAL POSE TRACKING                 */}
        {/* =================================================================== */}
        {activeMode === 'live_camera' && (
          <div className="space-y-6">
            <div className="lq-surface rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#00D9FF]">
                  Select Exercise Protocol
                </label>
                <span className="text-[11px] text-[#94A8C7]">
                  Adaptive 33-Point BlazePose Tracking · Pace &amp; Angle Forgiving
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCameraProtocol('auto');
                    motionEngineRef.current.setTargetExercise('auto');
                  }}
                  disabled={isCameraActive || isModelLoading}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedCameraProtocol === 'auto'
                      ? 'bg-[#1677FF]/22 border-[#00D9FF] ring-1 ring-[#00D9FF]/45'
                      : 'bg-[#061225] border-[#1E3A63] hover:border-[#38D9F5]/55 text-[#94A8C7]'
                  } ${isCameraActive || isModelLoading ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <p className="text-xs font-bold text-[#00D9FF] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#00D9FF]" />
                    <span>Auto-Detect</span>
                  </p>
                  <p className="text-[10px] text-[#94A8C7] font-mono mt-0.5">
                    Multi-Exercise Classifier
                  </p>
                </button>

                {CAMERA_EXERCISES.map(ex => {
                  const isSelected = selectedCameraProtocol === ex.id;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => {
                        setSelectedCameraProtocol(ex.id);
                        motionEngineRef.current.setTargetExercise(ex.id);
                      }}
                      disabled={isCameraActive || isModelLoading}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#1677FF]/25 border-[#00D9FF]/75 ring-1 ring-[#00D9FF]/40'
                          : 'bg-[#061225] border-[#1E3A63] hover:border-[#38D9F5]/55 text-[#94A8C7]'
                      } ${isCameraActive || isModelLoading ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      <p className="text-xs font-bold text-[#F2F7FF]">{ex.name}</p>
                      <p className="text-[10px] text-[#38D9F5] font-mono mt-0.5">
                        {ex.id === 'plank' ? 'Isometric Hold Timer' : 'Pose Rep Verification'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-2 space-y-4">
                <div className="relative aspect-video rounded-2xl bg-[#061225] border border-[#1E3A63] overflow-hidden shadow-[0_16px_40px_rgba(3,10,24,0.85)] flex items-center justify-center">
                  <video ref={videoRef} playsInline muted className="hidden" />

                  {isCameraActive ? (
                    <canvas ref={canvasRef} className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center p-8 max-w-md">
                      <div className="w-16 h-16 mx-auto rounded-2xl bg-[#0A1930] border border-[#1E3A63] flex items-center justify-center text-[#00D9FF] mb-4">
                        <Camera className="w-8 h-8" />
                      </div>
                      <h3 className="font-['Cinzel'] font-bold text-lg text-[#F2F7FF] mb-2">
                        Pose Landmark Tracker Ready
                      </h3>
                      <p className="text-xs text-[#94A8C7] leading-relaxed mb-6">
                        {selectedCameraProtocol === 'auto'
                          ? 'Auto-Detect classifies Squats, Push-ups, Lunges, Jumping Jacks, Planks, High Knees, Bicep Curls, and Shoulder Presses from live joint kinematics.'
                          : currentCameraExercise.instructions}
                      </p>
                      <button
                        type="button"
                        onClick={startCamera}
                        disabled={isModelLoading}
                        className="lq-btn lq-btn-primary px-6 py-3 text-xs disabled:opacity-60"
                      >
                        {isModelLoading ? 'Initializing Pose Model...' : 'Start Camera Tracking'}
                      </button>
                    </div>
                  )}

                  {isCameraActive && (
                    <>
                      <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                        <div className="flex items-center gap-2 bg-[#061225]/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-[#1E3A63] text-xs font-semibold text-[#F2F7FF]">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isSessionPaused
                                ? 'bg-[#38D9F5]'
                                : motionOutput?.cameraUnstable
                                ? 'bg-[#F43F5E]'
                                : motionOutput?.inRecoveryWindow
                                ? 'bg-[#F59E0B]'
                                : motionOutput?.landmarksVisible
                                ? 'bg-[#10B981]'
                                : 'bg-[#F59E0B]'
                            }`}
                          />
                          <span>
                            {isSessionPaused
                              ? 'PAUSED · TAKING A BREAK'
                              : isSandboxDemo
                              ? `DEMO PREVIEW: ${currentCameraExercise.name.toUpperCase()}`
                              : motionOutput?.inRecoveryWindow
                              ? 'RECOVERING TRACKING...'
                              : selectedCameraProtocol === 'auto'
                              ? motionOutput?.classifiedExercise
                                ? `DETECTED: ${MOTION_EXERCISE_LABELS[motionOutput.classifiedExercise].toUpperCase()}`
                                : motionOutput?.candidateExercise
                                ? `ANALYZING: ${MOTION_EXERCISE_LABELS[motionOutput.candidateExercise].toUpperCase()}`
                                : 'SEARCHING MOVEMENT...'
                              : `TRACKING: ${MOTION_EXERCISE_LABELS[selectedCameraProtocol].toUpperCase()}`}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="bg-[#061225]/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-[#00D9FF]/45 text-xs font-mono font-bold text-[#38D9F5] tabular-nums">
                            {Math.floor(workoutDurationSec / 60)}:
                            {(workoutDurationSec % 60).toString().padStart(2, '0')}
                          </div>
                        </div>
                      </div>

                      <div className="absolute bottom-5 left-4 flex items-end gap-2">
                        <div className="bg-[#061225]/90 backdrop-blur-md px-4 py-2 rounded-xl border border-[#00D9FF]/60 shadow-lg">
                          <span className="text-[10px] text-[#38D9F5] uppercase tracking-widest font-bold block">
                            {isSandboxDemo
                              ? 'Demo Cycles'
                              : activeDisplayExerciseId === 'plank'
                              ? 'Endurance Units (5s)'
                              : `${currentCameraExercise.name} Count`}
                          </span>
                          <span className="font-mono text-3xl font-bold text-[#F2F7FF] tabular-nums">
                            {repCount}
                          </span>
                        </div>

                        {!isSandboxDemo && activeDisplayExerciseId === 'plank' && (
                          <div className="bg-[#061225]/90 backdrop-blur-md px-3 py-2 rounded-xl border border-[#00D9FF]/60 shadow-lg">
                            <span className="text-[10px] text-[#38D9F5] uppercase tracking-widest font-bold block">
                              Aligned Hold
                            </span>
                            <span className="font-mono text-2xl font-bold text-[#38D9F5] tabular-nums">
                              {holdSeconds}s
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="absolute bottom-5 right-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={togglePauseSession}
                          className="lq-btn bg-[#0A1930]/95 hover:bg-[#13294B] border border-[#38D9F5]/60 text-[#F2F7FF] px-3.5 py-2 text-xs shadow-lg"
                        >
                          {isSessionPaused ? <Play className="w-4 h-4 text-[#10B981]" /> : <Pause className="w-4 h-4 text-[#38D9F5]" />}
                          <span>{isSessionPaused ? 'Resume' : 'Pause / Rest'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleFinishCameraWorkout}
                          className="lq-btn bg-[#F43F5E] hover:bg-[#F43F5E]/90 text-[#F2F7FF] px-4 py-2 text-xs shadow-lg"
                        >
                          <CameraOff className="w-4 h-4" />
                          <span>Review &amp; Finish</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {isCameraActive && !isSandboxDemo && motionOutput && (
                  <div className="space-y-3">
                    <div className="lq-surface rounded-xl grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#1E3A63] text-xs overflow-hidden">
                      <div className="px-3.5 py-2.5">
                        <span className="text-[10px] uppercase text-[#94A8C7] block">
                          Camera Tracking
                        </span>
                        <span className="font-mono font-bold text-[#38D9F5] capitalize">
                          {isSessionPaused ? 'paused' : motionOutput.trackingStatus} ·{' '}
                          {motionOutput.lightingQuality} light
                        </span>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <span className="text-[10px] uppercase text-[#94A8C7] block">
                          Recognition Clarity
                        </span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <div className="flex-1 h-1.5 rounded-full bg-[#061225] overflow-hidden">
                            <div
                              className="h-full bg-[#00D9FF] transition-all duration-150"
                              style={{ width: `${motionOutput.confidence}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                            {motionOutput.confidence}%
                          </span>
                        </div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <span className="text-[10px] uppercase text-[#94A8C7] block">
                          Exercise Progress
                        </span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <div className="flex-1 h-1.5 rounded-full bg-[#061225] overflow-hidden">
                            <div
                              className="h-full bg-[#10B981] transition-all duration-150"
                              style={{ width: `${motionOutput.exerciseProgressPercent}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-[#10B981] tabular-nums">
                            {repCount}/
                            {
                              EXERCISE_DETECTION_PROFILES[
                                (motionOutput.classifiedExercise ||
                                  (selectedCameraProtocol !== 'auto'
                                    ? selectedCameraProtocol
                                    : 'squat')) as SupportedMotionExercise
                              ].goalReps
                            }
                          </span>
                        </div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <span className="text-[10px] uppercase text-[#94A8C7] block">
                          Rep Phase · Rhythm
                        </span>
                        <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                          {motionOutput.phase} · {motionScore}%
                        </span>
                      </div>
                    </div>

                    {Object.values(motionOutput.exerciseRepCounts || {}).some(c => (c || 0) > 0) && (
                      <div className="lq-surface rounded-xl px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                        <span className="text-[11px] uppercase tracking-wider font-semibold text-[#38D9F5]">
                          Session Exercise Counters:
                        </span>
                        {(Object.entries(motionOutput.exerciseRepCounts) as Array<[SupportedMotionExercise, number]>)
                          .filter(([, count]) => (count || 0) > 0)
                          .map(([exId, count]) => (
                            <span
                              key={exId}
                              className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#F2F7FF]"
                            >
                              <span className="text-[#94A8C7] font-sans">
                                {MOTION_EXERCISE_LABELS[exId]}:
                              </span>
                              <strong className="text-[#10B981]">{count}</strong>
                            </span>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {motionOutput?.protocolMismatch && isCameraActive && !isSandboxDemo && (
                  <div className="p-3.5 rounded-xl bg-[#061225] border border-[#F59E0B]/55 text-xs text-[#FBBF24] flex items-center gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{motionOutput.feedback}</span>
                  </div>
                )}

                {cameraError && !isSandboxDemo && (
                  <div className="p-4 rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/45 text-xs text-[#F2F7FF] flex items-start gap-3">
                    <Info className="w-5 h-5 text-[#F43F5E] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Camera Access Note</p>
                      <p className="text-[#94A8C7] mt-0.5">{cameraError}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsSandboxDemo(true);
                          setIsCameraActive(true);
                          isTrackingRef.current = true;
                          startOpticalMotionLoop(true);
                          startTimer();
                        }}
                        className="mt-2 text-xs font-semibold underline text-[#38D9F5] hover:text-[#F2F7FF]"
                      >
                        Open Visual Demo Preview (Does NOT grant Vision Bonus XP)
                      </button>
                    </div>
                  </div>
                )}

                <div className="lq-surface rounded-xl p-4 space-y-2">
                  <div className="flex items-start gap-3">
                    <Sparkles className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-[#38D9F5] font-bold block">
                        Live Coaching Feedback
                      </span>
                      <p className="text-xs text-[#F2F7FF] font-medium mt-0.5">
                        {motionOutput?.antiExploitNotice || feedback}
                      </p>
                    </div>
                  </div>
                  {motionOutput?.positioningGuidance && !isSandboxDemo && (
                    <div className="pt-2 border-t border-[#1E3A63]/70 flex items-center gap-2 text-[11px] text-[#94A8C7]">
                      <Target className="w-3.5 h-3.5 text-[#38D9F5] shrink-0" />
                      <span>{motionOutput.positioningGuidance}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="lq-surface rounded-2xl p-5 space-y-5 text-xs divide-y divide-[#1E3A63]">
                <div className="space-y-3">
                  <h3 className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF] flex items-center gap-2">
                    <Zap className="w-4 h-4 text-[#00D9FF]" />
                    <span>Balanced AI-Verified Rewards</span>
                  </h3>
                  <div className="flex items-baseline justify-between gap-3 pt-1">
                    <span className="text-[#94A8C7] shrink-0">Verified Player XP</span>
                    <span className="font-mono font-bold text-[#10B981] tabular-nums text-right">
                      30 + 1.8/rep + 1.75/min (cap 140)
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-[#1E3A63]/60">
                    <span className="text-[#94A8C7] shrink-0">Gold Earned</span>
                    <span className="font-mono font-bold text-[#FBBF24] tabular-nums text-right">
                      14 + 0.85/rep + 0.9/min (cap 55)
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-[#1E3A63]/60">
                    <span className="text-[#94A8C7] shrink-0">Strength Growth</span>
                    <span className="font-mono font-bold text-[#E07A5F] tabular-nums text-right">
                      Multi-Day (3/day cap)
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-[#1E3A63]/60">
                    <span className="text-[#94A8C7] shrink-0">Daily AI Reward Cap</span>
                    <span className="font-mono font-bold text-[#38D9F5] tabular-nums text-right">
                      {todayRewardedAiCount} / 12 sessions
                    </span>
                  </div>
                  {repCount > 0 && !isSandboxDemo && (
                    <div className="flex justify-between gap-2 pt-2 border-t border-[#1E3A63]/60">
                      <span className="text-[#38D9F5] font-semibold">Current Session Est.</span>
                      <span className="font-mono font-bold text-[#F2F7FF] tabular-nums">
                        +{liveRewardPreview.xpAwarded} XP · +{liveRewardPreview.goldAwarded}g
                      </span>
                    </div>
                  )}
                  <p className="text-[11px] text-[#94A8C7] leading-relaxed">
                    Strength grows steadily across consistent training days (with light daily
                    progress caps) so there is never pressure to overtrain in a single day.
                  </p>
                </div>

                <div className="pt-4 space-y-2">
                  <h4 className="font-['Cinzel'] font-bold text-[#F2F7FF]">
                    {currentCameraExercise.name} Form Guide
                  </h4>
                  <p className="text-[#94A8C7] leading-relaxed">
                    {currentCameraExercise.instructions}
                  </p>
                  <p className="text-[#38D9F5] font-semibold pt-1">
                    Target: {currentCameraExercise.targetMuscles}
                  </p>
                </div>

                <div className="pt-4 space-y-2">
                  <h4 className="font-['Cinzel'] font-bold text-[#F2F7FF] flex items-center gap-1.5">
                    <HeartHandshake className="w-4 h-4 text-[#10B981]" />
                    <span>Healthy Pacing &amp; Safety</span>
                  </h4>
                  <p className="text-[#94A8C7] leading-relaxed">
                    {minorUser
                      ? 'Aim for comfortable, moderate sets (around 6–12 reps) with plenty of rest. Stop right away if you feel pain or dizziness — quests and story chapters also reward study, hydration, and rest.'
                      : 'Move within a pain-free range of motion and pause anytime to rest. Every difficulty tier is optional, and overall progress stays supported through non-exercise habits too.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 3: FOOD & MEAL PHOTO AI ANALYSIS                                */}
        {/* =================================================================== */}
        {activeMode === 'food_photo' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 5 Cols: Upload Food Photo */}
            <div className="lg:col-span-5 lq-surface rounded-2xl p-5 space-y-4">
              <h2 className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF] flex items-center gap-2">
                <Utensils className="w-4 h-4 text-[#00D9FF]" />
                <span>Upload Meal Photograph</span>
              </h2>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#38D9F5] mb-1.5">
                  Meal Category
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map(type => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setMealType(type)}
                      className={`py-2 text-xs font-medium rounded-lg capitalize border transition-all cursor-pointer ${
                        mealType === type
                          ? 'bg-[#1677FF] border-[#00D9FF]/60 text-[#F2F7FF] font-semibold'
                          : 'bg-[#061225] border-[#1E3A63] text-[#94A8C7] hover:text-[#F2F7FF]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block border-2 border-dashed border-[#1E3A63] hover:border-[#00D9FF] rounded-2xl p-6 text-center cursor-pointer bg-[#061225] transition-colors">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFoodFileSelect}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-xl bg-[#0A1930] border border-[#1E3A63] flex items-center justify-center mx-auto mb-3 text-[#00D9FF]">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-[#F2F7FF]">
                  Select a Meal or Snack Photograph
                </p>
                <p className="text-[11px] text-[#94A8C7] mt-1">
                  Supports home-cooked plates, bowls, fruits, and snacks (JPG, PNG, WebP).
                </p>
              </label>

              {foodImagePreview && (
                <div className="space-y-3">
                  <div className="rounded-xl overflow-hidden border border-[#1E3A63] bg-[#061225] aspect-video flex items-center justify-center">
                    <img
                      src={foodImagePreview}
                      alt="Uploaded meal preview"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAnalyzeFoodPhoto}
                    disabled={isAnalyzingFood}
                    className="lq-btn lq-btn-primary w-full py-3 text-xs disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4 text-[#00D9FF]" />
                    <span>{isAnalyzingFood ? 'Analyzing Meal...' : 'Analyze Meal Nutrition'}</span>
                  </button>
                </div>
              )}

              {foodVisionError && (
                <div className="pt-3 border-t border-[#F43F5E]/40 text-xs text-[#F2F7FF] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
                  <span>{foodVisionError}</span>
                </div>
              )}
            </div>

            {/* Right 7 Cols: Nutritional Breakdown & Confirmation */}
            <div className="lg:col-span-7">
              {!foodAnalysis || !scaledTotals ? (
                <div className="lq-surface rounded-2xl p-8 text-center space-y-3 min-h-[280px] flex flex-col items-center justify-center">
                  <Utensils className="w-9 h-9 text-[#00D9FF]" />
                  <h3 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF]">
                    Meal Nutrition &amp; Education Engine
                  </h3>
                  <p className="text-xs text-[#94A8C7] max-w-md leading-relaxed">
                    Upload any meal photo to identify visible foods, inspect approximate macro and
                    fibre ranges, and review items before logging to daily nutrition.
                  </p>
                </div>
              ) : (
                <div className="lq-surface rounded-2xl p-6 space-y-5 border border-[#1677FF]/45">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] uppercase tracking-widest text-[#38D9F5] font-semibold block">
                        Image-Based Estimate · Verify Before Logging
                      </span>
                      <h3 className="font-['Cinzel'] font-bold text-xl text-[#F2F7FF] mt-0.5">
                        {foodAnalysis.identified
                          ? editableMealTitle
                          : 'Unclear Meal — Please Confirm Items'}
                      </h3>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#1E3A63] text-xs text-[#F2F7FF] flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#FBBF24]">
                        {foodAnalysis.estimateDisclaimer}
                      </p>
                      <p className="mt-1 text-[#94A8C7]">{foodAnalysis.allergenWatchNotice}</p>
                    </div>
                  </div>

                  {/* Portion Calibration Control */}
                  <div className="pt-4 border-t border-[#1E3A63] flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs">
                      <span className="font-semibold text-[#38D9F5] block">
                        Adjust Portion Scale
                      </span>
                      <span className="text-[11px] text-[#94A8C7]">
                        Scales estimated nutrient ranges transparently
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[0.75, 1, 1.25, 1.5].map(mult => (
                        <button
                          key={mult}
                          type="button"
                          onClick={() => setPortionMultiplier(mult)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors cursor-pointer ${
                            portionMultiplier === mult
                              ? 'bg-[#1677FF] border-[#00D9FF]/60 text-[#F2F7FF]'
                              : 'bg-[#061225] border-[#1E3A63] text-[#94A8C7] hover:text-[#F2F7FF]'
                          }`}
                        >
                          {mult}x
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Estimated Macro & Energy Ranges (Single Unified Strip) */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#1E3A63] rounded-xl bg-[#061225] border border-[#1E3A63] text-center overflow-hidden">
                    {[
                      {
                        label: 'Energy (Est.)',
                        val: `${scaledTotals.energyKcal.min}–${scaledTotals.energyKcal.max}`,
                        unit: 'kcal',
                        color: 'text-[#FBBF24]',
                      },
                      {
                        label: 'Protein',
                        val: `${scaledTotals.proteinG.min}–${scaledTotals.proteinG.max}`,
                        unit: 'g',
                        color: 'text-[#38D9F5]',
                      },
                      {
                        label: 'Carbohydrates',
                        val: `${scaledTotals.carbsG.min}–${scaledTotals.carbsG.max}`,
                        unit: 'g',
                        color: 'text-[#F2F7FF]',
                      },
                      {
                        label: 'Healthy Fats',
                        val: `${scaledTotals.fatG.min}–${scaledTotals.fatG.max}`,
                        unit: 'g',
                        color: 'text-[#10B981]',
                      },
                      {
                        label: 'Dietary Fibre',
                        val: `${scaledTotals.fibreG.min}–${scaledTotals.fibreG.max}`,
                        unit: 'g',
                        color: 'text-[#10B981]',
                      },
                    ].map(card => (
                      <div key={card.label} className="p-3">
                        <span className="text-[10px] uppercase tracking-wider text-[#94A8C7] block">
                          {card.label}
                        </span>
                        <span
                          className={`font-mono text-sm font-bold ${card.color} block mt-1 tabular-nums`}
                        >
                          {card.val}
                        </span>
                        <span className="text-[10px] text-[#647A9E]">{card.unit}</span>
                      </div>
                    ))}
                  </div>

                  {/* Detected Items & Portion Uncertainty */}
                  <div className="pt-4 border-t border-[#1E3A63] space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#38D9F5]">
                      Identified Items &amp; Portion Notes
                    </h4>
                    <div className="divide-y divide-[#1E3A63]">
                      {foodAnalysis.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[#F2F7FF]">{item.name}</span>
                              <span className="text-[11px] text-[#38D9F5]">
                                · {item.foodGroup} · {item.estimatedPortion}
                              </span>
                            </div>
                            {item.likelyIngredients.length > 0 && (
                              <p className="text-[11px] text-[#94A8C7] mt-0.5">
                                Likely ingredients: {item.likelyIngredients.join(', ')}
                              </p>
                            )}
                            <p className="text-[11px] text-[#F59E0B] mt-0.5">
                              {item.uncertaintyNote}
                            </p>
                          </div>
                          <div className="text-[11px] font-mono text-[#94A8C7] tabular-nums shrink-0 sm:text-right">
                            ~{Math.round(item.energyKcal * portionMultiplier)} kcal · P{' '}
                            {Math.round(item.proteinG * portionMultiplier)}g · F{' '}
                            {Math.round(item.fibreG * portionMultiplier)}g fibre
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {foodAnalysis.clarifyingQuestions.length > 0 && (
                    <div className="pt-4 border-t border-[#1E3A63] text-xs space-y-1">
                      <span className="font-semibold text-[#38D9F5] block">
                        What Could Change This Estimate?
                      </span>
                      <ul className="text-[#94A8C7] space-y-1">
                        {foodAnalysis.clarifyingQuestions.map((q, i) => (
                          <li key={i}>• {q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Nutrient Contributors & Micronutrients */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-[#1E3A63] text-xs">
                    <div className="space-y-1.5">
                      <span className="font-semibold text-[#38D9F5] block">
                        Food Groups &amp; Macro Contributors
                      </span>
                      <p className="text-[#94A8C7]">
                        <strong className="text-[#F2F7FF]">Protein:</strong>{' '}
                        {foodAnalysis.nutrientContributors.proteinSources.join(', ') ||
                          'Minimal visible'}
                      </p>
                      <p className="text-[#94A8C7]">
                        <strong className="text-[#F2F7FF]">Carbohydrates:</strong>{' '}
                        {foodAnalysis.nutrientContributors.carbSources.join(', ') ||
                          'Minimal visible'}
                      </p>
                      <p className="text-[#94A8C7]">
                        <strong className="text-[#F2F7FF]">Fats:</strong>{' '}
                        {foodAnalysis.nutrientContributors.healthyFatSources.join(', ') ||
                          'Cooking oils / trace'}
                      </p>
                      <p className="text-[#94A8C7]">
                        <strong className="text-[#F2F7FF]">Fibre:</strong>{' '}
                        {foodAnalysis.nutrientContributors.fibreSources.join(', ') ||
                          'Whole plant sources'}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <span className="font-semibold text-[#10B981] block">
                        Key Micronutrients Observed
                      </span>
                      {foodAnalysis.micronutrients.length === 0 ? (
                        <p className="text-[#94A8C7]">
                          Pair with fresh produce or whole grains for wider micronutrient variety.
                        </p>
                      ) : (
                        <ul className="space-y-1.5 text-[#94A8C7]">
                          {foodAnalysis.micronutrients.slice(0, 4).map((m, i) => (
                            <li key={i}>
                              <strong className="text-[#F2F7FF]">{m.name}</strong> (
                              {m.qualitativeLevel})
                              {m.contributingFoods.length > 0 &&
                                ` via ${m.contributingFoods.join(', ')}`}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Educational Explanation & Balance Ideas */}
                  <div className="pt-4 border-t border-[#1E3A63] text-xs space-y-2">
                    <span className="font-semibold text-[#38D9F5] block">
                      Educational Nutrition Notes (WHO &amp; ICMR–NIN 2024 Aligned)
                    </span>
                    <p className="text-[#F2F7FF] leading-relaxed">
                      {foodAnalysis.educationalExplanation}
                    </p>
                    {foodAnalysis.varietyAndBalanceSuggestions.length > 0 && (
                      <ul className="space-y-1 text-[#94A8C7] pt-1">
                        {foodAnalysis.varietyAndBalanceSuggestions.map((s, i) => (
                          <li key={i}>• {s}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Editable Confirm & Save Controls */}
                  <div className="pt-4 border-t border-[#1E3A63] space-y-3 text-xs">
                    <h4 className="font-['Cinzel'] font-bold uppercase tracking-wider text-[#00D9FF]">
                      Review &amp; Correct Before Logging
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[#94A8C7] font-medium mb-1">Meal Title</label>
                        <input
                          type="text"
                          value={editableMealTitle}
                          onChange={e => setEditableMealTitle(e.target.value)}
                          className="lq-input"
                        />
                      </div>
                      <div>
                        <label className="block text-[#94A8C7] font-medium mb-1">
                          Dietary Style
                        </label>
                        <select
                          value={editableDietCategory}
                          onChange={e =>
                            setEditableDietCategory(e.target.value as DietaryPreference)
                          }
                          className="lq-input"
                        >
                          <option value="vegetarian">Vegetarian</option>
                          <option value="vegan">Vegan</option>
                          <option value="eggetarian">Eggetarian</option>
                          <option value="non_vegetarian">Non-Vegetarian</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[#94A8C7] font-medium mb-1">
                        Food Items Logged (Edit or Add Missing Items)
                      </label>
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {editableFoodItems.map((it, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#061225] border border-[#1E3A63] text-[#F2F7FF]"
                          >
                            <span>{it}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditableFoodItems(prev => prev.filter((_, idx) => idx !== i))
                              }
                              className="text-[#94A8C7] hover:text-[#F43F5E]"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newFoodItemInput}
                          onChange={e => setNewFoodItemInput(e.target.value)}
                          placeholder="Add missing side, fruit, or drink..."
                          className="lq-input flex-1"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newFoodItemInput.trim()) return;
                            setEditableFoodItems(prev => [...prev, newFoodItemInput.trim()]);
                            setNewFoodItemInput('');
                          }}
                          className="lq-btn lq-btn-secondary px-3 py-2 text-xs shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#00D9FF]" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>

                    {mealSaveError && (
                      <div className="text-xs text-[#F43F5E] font-medium">{mealSaveError}</div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleConfirmLogAnalyzedMeal}
                        disabled={isSavingMeal}
                        className="lq-btn lq-btn-gold px-5 py-3 text-xs disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isSavingMeal ? 'Saving Meal...' : 'Confirm & Log Meal'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      </RpgSubTabTransition>

      {/* Shared Training Focus, KPI Summary (X / 12 Cap), Separate Counters & Activity Log History */}
      {activeMode !== 'food_photo' && (
        <div className="space-y-5">
          {/* Personalized Training Focus */}
          <div className="lq-surface rounded-2xl p-5 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A8C7]">
              <span className="font-['Cinzel'] font-semibold text-[#00D9FF] uppercase tracking-wider">
                Training Focus: {(user?.activityLevel || 'moderate').replace('_', ' ')}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Units:{' '}
                <strong className="text-[#F2F7FF] uppercase">
                  {user?.preferredUnits || 'metric'}
                </strong>
              </span>
              {(user?.height || user?.weight) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Profile: {[user.height, user.weight].filter(Boolean).join(' / ')}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-[#94A8C7] leading-relaxed">
              {ACTIVITY_PACE_NOTE[user?.activityLevel || 'moderate'] || ACTIVITY_PACE_NOTE.moderate}
            </p>
            {user?.personalGoals && user.personalGoals.length > 0 && (
              <p className="text-[11px] text-[#38D9F5]">
                Active Goals: {user.personalGoals.join(' · ')}
              </p>
            )}
          </div>

          {/* Unified KPI Strip */}
          <div className="lq-surface rounded-2xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#1E3A63] overflow-hidden">
            <div className="p-5">
              <span className="text-xs font-semibold text-[#94A8C7] uppercase tracking-wider block mb-1">
                Verified Sessions
              </span>
              <p className="font-mono text-3xl font-bold text-[#F2F7FF] tabular-nums">
                <AnimatedCounter value={totalVerifiedCount} />
              </p>
              <p className="text-xs text-[#38D9F5] mt-1">
                {fitnessSessions.length} total recorded
              </p>
            </div>

            <div className="p-5">
              <span className="text-xs font-semibold text-[#94A8C7] uppercase tracking-wider block mb-1">
                Total Active Time
              </span>
              <p className="font-mono text-3xl font-bold text-[#38D9F5] tabular-nums">
                <AnimatedCounter value={totalMinutes} />{' '}
                <span className="text-base font-normal text-[#94A8C7]">mins</span>
              </p>
              <p className="text-xs text-[#94A8C7] mt-1">Training endurance</p>
            </div>

            <div className="p-5">
              <span className="text-xs font-semibold text-[#10B981] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                <span>Daily Reward Cap</span>
              </span>
              <p className="font-mono text-3xl font-bold text-[#F2F7FF] tabular-nums">
                <AnimatedCounter value={todayRewardedAiCount} /> / 12
              </p>
              <p className="text-xs text-[#94A8C7] mt-1">AI-verified sessions today</p>
            </div>
          </div>

          {/* Separate Exercise Counters (Push-ups, Repetitions & Other Supported Exercises) */}
          <div className="lq-surface rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E3A63]">
              <div>
                <h3 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF] flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#00D9FF]" />
                  <span>Separate Exercise Counters</span>
                </h3>
                <p className="text-xs text-[#94A8C7] mt-0.5">
                  Push-ups, repetition exercises, and other modalities are counted independently.
                </p>
              </div>
              <span className="text-xs font-mono text-[#38D9F5] tabular-nums">
                Push-ups: {separateCounterSummary.pushupsCount} · Other Reps:{' '}
                {separateCounterSummary.otherRepsTotal}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
              <div className="space-y-2 md:border-r md:border-[#1E3A63] md:pr-4">
                <span className="text-[11px] uppercase tracking-wider font-bold text-[#00D9FF] block">
                  Push-ups
                </span>
                <div className="flex items-baseline justify-between gap-2 py-2 border-b border-white/10">
                  <span className="text-[#F2F7FF] font-semibold">Push-ups Total</span>
                  <span className="font-mono text-xl font-bold text-[#10B981] tabular-nums">
                    {separateCounterSummary.pushupsCount} reps
                  </span>
                </div>
                <p className="text-[11px] text-[#94A8C7] tabular-nums">
                  {separateCounterSummary.pushupsSessions} session
                  {separateCounterSummary.pushupsSessions === 1 ? '' : 's'} verified
                </p>
              </div>

              <div className="space-y-2 md:border-r md:border-[#1E3A63] md:pr-4">
                <span className="text-[11px] uppercase tracking-wider font-bold text-[#38D9F5] block">
                  Repetitions (By Exercise)
                </span>
                <div className="divide-y divide-white/10">
                  {separateCounterSummary.repExercises.map(entry => (
                    <div
                      key={entry.exerciseType}
                      className="py-1.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-[#94A8C7] truncate">{entry.label}</span>
                      <span className="font-mono font-bold text-[#F2F7FF] tabular-nums shrink-0">
                        {entry.reps} reps
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] uppercase tracking-wider font-bold text-[#10B981] block">
                  Other Supported Exercises
                </span>
                <div className="divide-y divide-white/10">
                  {separateCounterSummary.otherSupportedExercises.map(entry => {
                    const meta = EXERCISE_COUNTER_CATALOG.find(
                      c => c.type === entry.exerciseType
                    );
                    const statLabel =
                      meta?.unit === 'units' && entry.reps > 0
                        ? `${entry.reps} holds · ${entry.durationMinutes}m`
                        : `${entry.sessions}x · ${entry.durationMinutes}m`;
                    return (
                      <div
                        key={entry.exerciseType}
                        className="py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-[#94A8C7] truncate">{entry.label}</span>
                        <span className="font-mono font-bold text-[#F2F7FF] tabular-nums shrink-0">
                          {statLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Activity Log History */}
          <div className="lq-surface rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E3A63]">
              <h3 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#00D9FF]" />
                <span>AI-Verified Activity Log History</span>
              </h3>
              <span className="text-xs font-mono text-[#94A8C7] tabular-nums">
                {fitnessSessions.length} recorded
              </span>
            </div>

            {fitnessSessions.length === 0 ? (
              <div className="text-center py-10 text-[#94A8C7] text-xs">
                No AI-verified workouts yet. Upload workout media or start Live Camera tracking above to earn verified XP!
              </div>
            ) : (
              <div className="divide-y divide-[#1E3A63]">
                {fitnessSessions.map(session => (
                  <div
                    key={session.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between py-3.5 first:pt-0 last:pb-0 gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                          session.verifiedWithAetherVision
                            ? 'bg-[#10B981]/12 border-[#10B981]/45 text-[#10B981]'
                            : 'bg-[#061225] border-[#1E3A63] text-[#38D9F5]'
                        }`}
                      >
                        {session.verifiedWithAetherVision ? (
                          <Zap className="w-4 h-4" />
                        ) : (
                          <Dumbbell className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold text-[#F2F7FF] truncate">
                            {session.exerciseName}
                          </h4>
                          <span aria-hidden="true" className="text-[#647A9E]">
                            ·
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              session.verifiedWithAetherVision
                                ? 'text-[#10B981]'
                                : 'text-[#94A8C7]'
                            }`}
                          >
                            {session.verifiedWithAetherVision ? 'AI Verified' : 'Legacy Record'}
                          </span>
                        </div>
                        <p className="text-xs text-[#94A8C7] mt-0.5 tabular-nums">
                          {session.durationMinutes} mins
                          {session.repetitions ? ` · ${session.repetitions} reps` : ''}
                          {session.distanceKm ? ` · ${session.distanceKm} km` : ''}
                          {' · '}
                          {new Date(session.timestamp).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
                      <span className="text-[#10B981] font-semibold">
                        +{session.playerXpEarned} Player XP
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* LIVE CAMERA REVIEW BEFORE SAVE MODAL                                  */}
      {/* ===================================================================== */}
      <RpgModalWrapper
        isOpen={cameraReviewOpen}
        onClose={() => setCameraReviewOpen(false)}
        panelClassName="w-full max-w-md"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="camera-review-modal-title"
          className="lq-card-gold p-6 space-y-4"
        >
          <h3
            id="camera-review-modal-title"
            className="text-lg font-bold font-['Cinzel'] text-[#F2F7FF]"
          >
            {isSandboxDemo ? 'Visual Demo Preview Complete' : 'Confirm AI-Verified Camera Session'}
          </h3>
          <p className="text-xs text-[#94A8C7] leading-relaxed">
            {isSandboxDemo
              ? 'Demo Preview is strictly for camera framing and calibration. It does not count as an AI-verified workout or grant XP, Gold, or quest progress.'
              : confirmCameraExercise === 'plank'
              ? `Pose tracking recorded ${holdSeconds}s aligned plank hold (${repCount} endurance unit${repCount === 1 ? '' : 's'}) over ${Math.max(1, Math.round(workoutDurationSec / 60))} minute(s).`
              : `Pose landmark tracking verified ${repCount} repetition${repCount === 1 ? '' : 's'} over ${Math.max(1, Math.round(workoutDurationSec / 60))} minute(s). Review before claiming server rewards.`}
          </p>

          {!isSandboxDemo && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#94A8C7] mb-1">Verified Exercise</label>
                <div className="lq-input flex items-center justify-between bg-[#040D1B] text-[#F2F7FF]">
                  <span>
                    {CAMERA_EXERCISES.find(ex => ex.id === confirmCameraExercise)?.name ||
                      MOTION_EXERCISE_LABELS[confirmCameraExercise]}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-[#10B981] font-semibold">
                    Locked by Pose AI
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#94A8C7] mb-1">
                    {confirmCameraExercise === 'plank' ? 'Endurance Units (5s)' : 'Verified Repetitions'}
                  </label>
                  <div className="lq-input font-mono tabular-nums flex items-center justify-between bg-[#040D1B] text-[#10B981] font-bold">
                    <span>{repCount}</span>
                    <span className="text-[10px] font-sans uppercase tracking-wider text-[#10B981]">
                      Read-Only
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-[#94A8C7] mb-1">Tracked Duration</label>
                  <div className="lq-input font-mono tabular-nums flex items-center justify-between bg-[#040D1B] text-[#F2F7FF]">
                    <span>{Math.max(1, Math.round(workoutDurationSec / 60))} min</span>
                    <span className="text-[10px] font-sans uppercase tracking-wider text-[#38D9F5]">
                      Timer Locked
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {cameraSaveError && (
            <div className="p-3 rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/50 text-xs text-[#F2F7FF]">
              {cameraSaveError}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                liveSessionTokenRef.current = null;
                motionEngineRef.current.reset();
                setCameraReviewOpen(false);
                setRepCount(0);
                setHoldSeconds(0);
                setIncompleteRepCount(0);
                setWorkoutDurationSec(0);
              }}
              className="lq-btn lq-btn-secondary flex-1 py-2.5 text-xs"
            >
              {isSandboxDemo ? 'Close Preview' : 'Discard'}
            </button>
            {!isSandboxDemo && (
              <button
                type="button"
                onClick={handleConfirmCameraSave}
                disabled={isSavingCamera}
                className="lq-btn lq-btn-gold flex-1 py-2.5 text-xs disabled:opacity-60"
              >
                {isSavingCamera ? 'Verifying...' : 'Claim AI Rewards'}
              </button>
            )}
          </div>
        </div>
      </RpgModalWrapper>

      {/* ===================================================================== */}
      {/* AUTHORITATIVE SERVER REWARD CONFIRMATION MODAL                        */}
      {/* ===================================================================== */}
      <RpgModalWrapper
        isOpen={Boolean(confirmedReward)}
        onClose={() => setConfirmedReward(null)}
        panelClassName="w-full max-w-md"
      >
        {confirmedReward && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vision-reward-modal-title"
            className="lq-card-gold p-6 sm:p-8 text-center space-y-5"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#10B981]/15 border border-[#10B981]/50 flex items-center justify-center text-[#10B981]">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <h3
                id="vision-reward-modal-title"
                className="text-2xl font-bold font-['Cinzel'] text-[#F2F7FF]"
              >
                {confirmedReward.kind === 'workout' ? 'Workout Saved!' : 'Meal Logged!'}
              </h3>
              <p className="text-xs text-[#94A8C7] mt-1">{confirmedReward.title}</p>
            </div>

            {confirmedReward.dailyCapReached && (
              <div className="p-3 rounded-xl bg-[#061225] border border-[#F59E0B]/50 text-xs text-[#FBBF24]">
                Daily reward limit reached for this category today — your log was saved cleanly
                without extra XP/Gold.
              </div>
            )}

            {confirmedReward.deduplicated && (
              <div className="p-3 rounded-xl bg-[#061225] border border-[#38D9F5]/45 text-xs text-[#38D9F5] flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4" />
                <span>Duplicate submission prevented — rewards already credited once.</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 bg-[#061225] p-4 rounded-xl border border-[#1E3A63]">
              <div>
                <span className="text-[10px] text-[#94A8C7] uppercase tracking-wider block">
                  Player XP
                </span>
                <span className="font-mono text-xl font-bold text-[#10B981] tabular-nums">
                  +<AnimatedCounter value={confirmedReward.playerXp} />
                </span>
              </div>
              <div className="border-l border-[#1E3A63]">
                <span className="text-[10px] text-[#94A8C7] uppercase tracking-wider block">
                  Gold
                </span>
                <span className="font-mono text-xl font-bold text-[#FBBF24] flex items-center justify-center gap-1 tabular-nums">
                  <Coins className="w-3.5 h-3.5" />+
                  <AnimatedCounter value={confirmedReward.gold} />
                </span>
              </div>
            </div>

            {confirmedReward.buffActivated && (
              <div className="p-3 rounded-xl bg-[#061225] border border-[#10B981]/45 text-xs text-[#10B981] flex items-center justify-center gap-2">
                <Flame className="w-4 h-4 shrink-0" />
                <span>Warrior’s Momentum (+10% ATK) primed for Boss Battles!</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              {confirmedReward.kind === 'meal' && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedReward(null);
                    setActiveTab('nutrition');
                  }}
                  className="lq-btn lq-btn-secondary flex-1 py-3 px-4 text-xs"
                >
                  <span>View Daily Nutrition</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmedReward(null)}
                className="lq-btn lq-btn-gold flex-1 py-3 px-4 text-xs"
              >
                Continue Journey
              </button>
            </div>
          </div>
        )}
      </RpgModalWrapper>
    </div>
  );
};
