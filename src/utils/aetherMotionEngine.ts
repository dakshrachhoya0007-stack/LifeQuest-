import type { CameraTrackableExercise } from '../types/game';

export interface PoseLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export type SupportedMotionExercise = CameraTrackableExercise;
export type MotionConfidenceTier = 'high' | 'medium' | 'low';
export type MotionRepPhase = 'WAIT_START' | 'READY' | 'ACTIVE_PHASE' | 'PEAK';
export type CameraBodyOrientation = 'front' | 'side' | 'unknown';
export type LightingQuality = 'good' | 'dim' | 'bright';
export type TrackingStatus = 'tracking' | 'recovering' | 'paused' | 'searching' | 'unstable';

export interface ExerciseDetectionProfile {
  exercise: SupportedMotionExercise;
  confidenceThreshold: number;
  minCycleDurationMs: number;
  repCooldownMs: number;
  goalReps: number;
  angleToleranceNote: string;
}

export const EXERCISE_DETECTION_PROFILES: Record<SupportedMotionExercise, ExerciseDetectionProfile> = {
  squat: {
    exercise: 'squat',
    confidenceThreshold: 55,
    minCycleDurationMs: 260,
    repCooldownMs: 500,
    goalReps: 10,
    angleToleranceNote: 'Forgiving squat depth (<=124 deg) and stance width across front, 3/4, or side angles.',
  },
  pushup: {
    exercise: 'pushup',
    confidenceThreshold: 54,
    minCycleDurationMs: 250,
    repCooldownMs: 460,
    goalReps: 10,
    angleToleranceNote: 'Supports standard, incline, and knee push-ups across varied torso inclinations.',
  },
  lunge: {
    exercise: 'lunge',
    confidenceThreshold: 54,
    minCycleDurationMs: 260,
    repCooldownMs: 500,
    goalReps: 10,
    angleToleranceNote: 'Adaptive front/back knee tracking with moderate depth tolerance.',
  },
  jumping_jack: {
    exercise: 'jumping_jack',
    confidenceThreshold: 56,
    minCycleDurationMs: 160,
    repCooldownMs: 320,
    goalReps: 15,
    angleToleranceNote: 'Tolerates soft-knee landings and varied overhead arm arcs.',
  },
  plank: {
    exercise: 'plank',
    confidenceThreshold: 54,
    minCycleDurationMs: 1000,
    repCooldownMs: 1000,
    goalReps: 6,
    angleToleranceNote: 'Includes natural spine curvature tolerance and brief wobble recovery.',
  },
  knee_raise: {
    exercise: 'knee_raise',
    confidenceThreshold: 54,
    minCycleDurationMs: 140,
    repCooldownMs: 220,
    goalReps: 16,
    angleToleranceNote: 'Tracks marching or brisk alternating high knees smoothly.',
  },
  bicep_curl: {
    exercise: 'bicep_curl',
    confidenceThreshold: 55,
    minCycleDurationMs: 240,
    repCooldownMs: 440,
    goalReps: 12,
    angleToleranceNote: 'Allows natural slight elbow drift during controlled curls.',
  },
  shoulder_press: {
    exercise: 'shoulder_press',
    confidenceThreshold: 55,
    minCycleDurationMs: 250,
    repCooldownMs: 460,
    goalReps: 10,
    angleToleranceNote: 'Accommodates partial overhead wrist crop and varied arm width.',
  },
};

export interface VerifiedRepEvent {
  exercise: SupportedMotionExercise;
  startedAtMs: number;
  peakAtMs: number;
  completedAtMs: number;
  cycleDurationMs: number;
}

export interface MotionJointAngles {
  leftKneeDeg: number | null;
  rightKneeDeg: number | null;
  primaryKneeDeg: number | null;
  leftElbowDeg: number | null;
  rightElbowDeg: number | null;
  primaryElbowDeg: number | null;
  torsoTiltDeg: number | null;
  hipAlignmentDeg: number | null;
  leftArmAbductionDeg: number | null;
  rightArmAbductionDeg: number | null;
}

export interface MotionEngineOutput {
  /** Authoritative classified exercise when confidence >= exercise profile threshold, otherwise null. */
  classifiedExercise: SupportedMotionExercise | null;
  /** Top candidate score before gating (for guidance/telemetry). */
  candidateExercise: SupportedMotionExercise | null;
  confidence: number; // 0..100
  confidenceLevel: MotionConfidenceTier;
  classificationStatus: 'identified' | 'analyzing' | 'unreliable';
  trackingStatus: TrackingStatus;
  lightingQuality: LightingQuality;
  inRecoveryWindow: boolean;
  /** True when user picked a specific protocol and high-confidence evidence shows a different exercise. */
  protocolMismatch: boolean;
  activeProtocol: SupportedMotionExercise | 'auto';
  repCount: number;
  exerciseRepCounts: Partial<Record<SupportedMotionExercise, number>>;
  repEvents: VerifiedRepEvent[];
  incompleteRepCount: number;
  holdSeconds: number;
  exerciseProgressPercent: number;
  phase: MotionRepPhase;
  orientation: CameraBodyOrientation;
  angles: MotionJointAngles;
  landmarksVisible: boolean;
  cameraUnstable: boolean;
  motionIntensity: number; // 0..100 derived from real joint angular velocity
  feedback: string;
  positioningGuidance: string;
  antiExploitNotice: string | null;
  smoothedLandmarks: PoseLandmark[] | null;
}

export const MOTION_EXERCISE_LABELS: Record<SupportedMotionExercise, string> = {
  squat: 'Squats',
  pushup: 'Push-ups',
  lunge: 'Lunges',
  jumping_jack: 'Jumping Jacks',
  plank: 'Planks',
  knee_raise: 'High Knees',
  bicep_curl: 'Bicep Curls',
  shoulder_press: 'Shoulder Presses',
};

// MediaPipe 33-point BlazePose indices
export const POSE_IDX = {
  NOSE: 0,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export const POSE_SKELETON_CONNECTIONS: Array<[number, number]> = [
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.RIGHT_SHOULDER],
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW],
  [POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
  [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW],
  [POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_HIP],
  [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_HIP],
  [POSE_IDX.LEFT_HIP, POSE_IDX.RIGHT_HIP],
  [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE],
  [POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
  [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE],
  [POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const avg = (vals: number[]) => (vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : 0);
const dist2D = (a: PoseLandmark, b: PoseLandmark) => Math.hypot(a.x - b.x, a.y - b.y);
const midPoint = (a: PoseLandmark, b: PoseLandmark): PoseLandmark => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  z: ((a.z ?? 0) + (b.z ?? 0)) / 2,
  visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
});

const isVisible = (lm: PoseLandmark | undefined, threshold = 0.34): lm is PoseLandmark =>
  Boolean(lm && Number.isFinite(lm.x) && Number.isFinite(lm.y) && (lm.visibility ?? 1) >= threshold);

export function computeAngleDeg(a: PoseLandmark, b: PoseLandmark, c: PoseLandmark): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const magA = Math.hypot(abx, aby);
  const magC = Math.hypot(cbx, cby);
  if (magA < 1e-5 || magC < 1e-5) return 180;
  const cos = clamp(dot / (magA * magC), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Estimates ambient frame lighting quality from grayscale luma buffer
 * so confidence & visibility tolerances adapt gracefully in dimmer/brighter rooms.
 */
export function analyzeFrameLighting(luma: Uint8Array): {
  lightingQuality: LightingQuality;
  meanLuma: number;
} {
  if (!luma || luma.length === 0) {
    return { lightingQuality: 'good', meanLuma: 120 };
  }
  let sum = 0;
  for (let i = 0; i < luma.length; i++) {
    sum += luma[i];
  }
  const meanLuma = sum / luma.length;
  const lightingQuality: LightingQuality =
    meanLuma < 52 ? 'dim' : meanLuma > 220 ? 'bright' : 'good';
  return { lightingQuality, meanLuma };
}

/**
 * Computes global edge-frame optical shift to distinguish whole-camera panning/shake
 * from centered human exercise movement. Tolerates subtle device vibration & lighting flicker.
 */
export function computeBackgroundMotionStability(
  currLuma: Uint8Array,
  prevLuma: Uint8Array | null,
  width: number,
  height: number
): { cameraUnstable: boolean; borderShiftRatio: number } {
  if (!prevLuma || prevLuma.length !== currLuma.length) {
    return { cameraUnstable: false, borderShiftRatio: 0 };
  }
  let borderSamples = 0;
  let borderChanged = 0;
  const rowMargin = Math.max(2, Math.floor(height * 0.1));
  const colMargin = Math.max(2, Math.floor(width * 0.08));

  for (let y = 0; y < height; y++) {
    const isBorderRow = y < rowMargin || y >= height - rowMargin;
    for (let x = 0; x < width; x++) {
      const isBorderCol = x < colMargin || x >= width - colMargin;
      if (!isBorderRow && !isBorderCol) continue;
      const idx = y * width + x;
      borderSamples++;
      if (Math.abs(currLuma[idx] - prevLuma[idx]) > 24) {
        borderChanged++;
      }
    }
  }

  const borderShiftRatio = borderSamples > 0 ? borderChanged / borderSamples : 0;
  return {
    cameraUnstable: borderShiftRatio > 0.52,
    borderShiftRatio,
  };
}

interface TemporalFeatureSample {
  timestampMs: number;
  bodyScale: number;
  midShoulderY: number;
  midHipX: number;
  midHipY: number;
  torsoTiltDeg: number;
  hipAlignmentDeg: number | null;
  isHorizontalBody: boolean;
  leftKneeDeg: number | null;
  rightKneeDeg: number | null;
  primaryKneeDeg: number | null;
  leftElbowDeg: number | null;
  rightElbowDeg: number | null;
  primaryElbowDeg: number | null;
  leftArmAbductionDeg: number | null;
  rightArmAbductionDeg: number | null;
  shoulderToHipDropNorm: number;
  ankleSpreadNorm: number;
  ankleVertDiffNorm: number;
  kneeVertDiffNorm: number;
  leftKneeLiftNorm: number;
  rightKneeLiftNorm: number;
  thighHorizAngleDeg: number | null;
  wristSpreadNorm: number;
  wristAboveShoulderNorm: number;
  bothWristsAboveChest: boolean;
  wristAboveHead: boolean;
  elbowAboveShoulderCount: number;
  sideShoulderX: number;
}

interface CycleState {
  phase: MotionRepPhase;
  peakEnteredAtMs: number;
  activeEnteredAtMs: number;
  lowConfidenceSinceMs: number | null;
  plankWobbleSinceMs: number | null;
  minKneeSeen: number;
  minElbowSeen: number;
  maxWristHeightSeen: number;
  maxKneeLiftSeen: number;
  maxAnkleSpreadSeen: number;
  lastHighKneeSide: 'left' | 'right' | null;
  lastCountedAtMs: number;
  plankHoldAccumMs: number;
  lastPlankCheckMs: number;
  plankGoodSinceMs: number;
  standingBaselineHipY: number | null;
  standingBaselineKneeY: number | null;
  recentCycleIntervalsMs: number[];
  throttleUntilMs: number;
}

const initialCycleState = (): CycleState => ({
  phase: 'WAIT_START',
  peakEnteredAtMs: 0,
  activeEnteredAtMs: 0,
  lowConfidenceSinceMs: null,
  plankWobbleSinceMs: null,
  minKneeSeen: 180,
  minElbowSeen: 180,
  maxWristHeightSeen: -1,
  maxKneeLiftSeen: -1,
  maxAnkleSpreadSeen: 0,
  lastHighKneeSide: null,
  lastCountedAtMs: 0,
  plankHoldAccumMs: 0,
  lastPlankCheckMs: 0,
  plankGoodSinceMs: 0,
  standingBaselineHipY: null,
  standingBaselineKneeY: null,
  recentCycleIntervalsMs: [],
  throttleUntilMs: 0,
});

export class AetherMotionEngine {
  private targetProtocol: SupportedMotionExercise | 'auto';
  private smoothedLandmarks: PoseLandmark[] | null = null;
  private lastValidFrameMs = 0;
  private lastLightingQuality: LightingQuality = 'good';
  private window: TemporalFeatureSample[] = [];
  private scoresEma: Record<SupportedMotionExercise, number> = {
    squat: 0,
    pushup: 0,
    lunge: 0,
    jumping_jack: 0,
    plank: 0,
    knee_raise: 0,
    bicep_curl: 0,
    shoulder_press: 0,
  };
  private repCount = 0;
  private exerciseRepCounts: Partial<Record<SupportedMotionExercise, number>> = {};
  private repEvents: VerifiedRepEvent[] = [];
  private incompleteRepCount = 0;
  private holdSeconds = 0;
  private cycle: CycleState = initialCycleState();
  private lastClassified: SupportedMotionExercise | null = null;
  private antiExploitNotice: string | null = null;
  private feedback =
    'Step into view when you are ready — we adapt to your pace and camera angle.';

  constructor(options?: { targetExercise?: SupportedMotionExercise | 'auto' }) {
    this.targetProtocol = options?.targetExercise || 'auto';
  }

  setTargetExercise(protocol: SupportedMotionExercise | 'auto') {
    if (this.targetProtocol !== protocol) {
      this.targetProtocol = protocol;
      this.cycle = initialCycleState();
      this.incompleteRepCount = 0;
      this.antiExploitNotice = null;
    }
  }

  reset() {
    this.smoothedLandmarks = null;
    this.lastValidFrameMs = 0;
    this.lastLightingQuality = 'good';
    this.window = [];
    (Object.keys(this.scoresEma) as SupportedMotionExercise[]).forEach(k => {
      this.scoresEma[k] = 0;
    });
    this.repCount = 0;
    this.exerciseRepCounts = {};
    this.repEvents = [];
    this.incompleteRepCount = 0;
    this.holdSeconds = 0;
    this.cycle = initialCycleState();
    this.lastClassified = null;
    this.antiExploitNotice = null;
    this.feedback =
      'Step into view when you are ready — we adapt to your pace and camera angle.';
  }

  private getGoalProgressPercent(ex: SupportedMotionExercise | null): number {
    const activeEx = ex ?? (this.targetProtocol === 'auto' ? 'squat' : this.targetProtocol);
    const goal = EXERCISE_DETECTION_PROFILES[activeEx].goalReps;
    const count =
      activeEx === 'plank' ? Math.floor(this.holdSeconds / 5) : this.repCount;
    return clamp(Math.round((count / Math.max(1, goal)) * 100), 0, 100);
  }

  getSnapshot(): MotionEngineOutput {
    const latest = this.window[this.window.length - 1];
    const ex = this.lastClassified;
    return {
      classifiedExercise: ex,
      candidateExercise: ex,
      confidence: ex ? 70 : 0,
      confidenceLevel: ex ? 'high' : 'low',
      classificationStatus: ex ? 'identified' : 'unreliable',
      trackingStatus: latest ? 'tracking' : 'searching',
      lightingQuality: this.lastLightingQuality,
      inRecoveryWindow: false,
      protocolMismatch: false,
      activeProtocol: this.targetProtocol,
      repCount: this.repCount,
      exerciseRepCounts: { ...this.exerciseRepCounts },
      repEvents: [...this.repEvents],
      incompleteRepCount: this.incompleteRepCount,
      holdSeconds: this.holdSeconds,
      exerciseProgressPercent: this.getGoalProgressPercent(ex),
      phase: this.cycle.phase,
      orientation: latest
        ? latest.isHorizontalBody || latest.torsoTiltDeg > 28
          ? 'side'
          : 'front'
        : 'unknown',
      angles: {
        leftKneeDeg: latest?.leftKneeDeg ?? null,
        rightKneeDeg: latest?.rightKneeDeg ?? null,
        primaryKneeDeg: latest?.primaryKneeDeg ?? null,
        leftElbowDeg: latest?.leftElbowDeg ?? null,
        rightElbowDeg: latest?.rightElbowDeg ?? null,
        primaryElbowDeg: latest?.primaryElbowDeg ?? null,
        torsoTiltDeg: latest?.torsoTiltDeg ?? null,
        hipAlignmentDeg: latest?.hipAlignmentDeg ?? null,
        leftArmAbductionDeg: latest?.leftArmAbductionDeg ?? null,
        rightArmAbductionDeg: latest?.rightArmAbductionDeg ?? null,
      },
      landmarksVisible: Boolean(latest),
      cameraUnstable: false,
      motionIntensity: 0,
      feedback: this.feedback,
      positioningGuidance: this.derivePositioningGuidance(latest, this.lastLightingQuality),
      antiExploitNotice: this.antiExploitNotice,
      smoothedLandmarks: this.smoothedLandmarks,
    };
  }

  processPoseFrame(
    rawLandmarks: PoseLandmark[] | null | undefined,
    timestampMs: number,
    opts?: { cameraUnstable?: boolean; lightingQuality?: LightingQuality }
  ): MotionEngineOutput {
    // Generous 1.5s recovery window so momentary occlusion never drops an ongoing rep
    const dropoutWindowMs = 1500;
    const lightingQuality: LightingQuality = opts?.lightingQuality ?? this.lastLightingQuality;
    this.lastLightingQuality = lightingQuality;
    const visAdjust = lightingQuality === 'dim' ? -0.09 : lightingQuality === 'bright' ? -0.04 : 0;
    const latestBefore = this.window[this.window.length - 1];

    // 1. Handle temporary pose disappearance / landmark occlusion cleanly
    if (!rawLandmarks || rawLandmarks.length < 29) {
      const timeSinceValid = timestampMs - this.lastValidFrameMs;
      if (this.lastValidFrameMs > 0 && timeSinceValid <= dropoutWindowMs && latestBefore) {
        this.feedback = "Tracking interrupted. Let's continue when you're ready.";
        return {
          ...this.buildOutputFromScores(latestBefore, opts?.cameraUnstable ?? false, true, lightingQuality),
          trackingStatus: 'recovering',
          inRecoveryWindow: true,
          landmarksVisible: false,
          feedback: this.feedback,
          positioningGuidance: 'Keep your upper body and hips inside the camera view to resume smoothly.',
        };
      }
      this.cycle.phase = 'WAIT_START';
      this.cycle.lastPlankCheckMs = timestampMs;
      this.cycle.lowConfidenceSinceMs = null;
      this.feedback = "Tracking interrupted. Let's continue when you're ready.";
      return {
        ...this.buildOutputFromScores(latestBefore, opts?.cameraUnstable ?? false, false, lightingQuality),
        classifiedExercise: null,
        candidateExercise: null,
        confidence: 0,
        confidenceLevel: 'low',
        classificationStatus: 'unreliable',
        trackingStatus: 'searching',
        inRecoveryWindow: false,
        landmarksVisible: false,
        feedback: this.feedback,
        smoothedLandmarks: null,
      };
    }

    // Check critical upper & torso landmarks visibility (more forgiving in dim light or side views)
    const ls = rawLandmarks[POSE_IDX.LEFT_SHOULDER];
    const rs = rawLandmarks[POSE_IDX.RIGHT_SHOULDER];
    const lh = rawLandmarks[POSE_IDX.LEFT_HIP];
    const rh = rawLandmarks[POSE_IDX.RIGHT_HIP];

    const shoulderThresh = Math.max(0.18, 0.28 + visAdjust);
    const hipThresh = Math.max(0.18, 0.26 + visAdjust);
    const hasUpperTorso =
      (isVisible(ls, shoulderThresh) || isVisible(rs, shoulderThresh)) &&
      (isVisible(lh, hipThresh) || isVisible(rh, hipThresh));

    if (!hasUpperTorso) {
      const timeSinceValid = timestampMs - this.lastValidFrameMs;
      if (this.lastValidFrameMs > 0 && timeSinceValid <= dropoutWindowMs && latestBefore) {
        this.feedback = "Tracking interrupted. Let's continue when you're ready.";
        return {
          ...this.buildOutputFromScores(latestBefore, opts?.cameraUnstable ?? false, true, lightingQuality),
          trackingStatus: 'recovering',
          inRecoveryWindow: true,
          landmarksVisible: false,
          feedback: this.feedback,
          positioningGuidance: 'Adjust your position slightly so your shoulders and hips remain in frame.',
        };
      }
      this.cycle.phase = 'WAIT_START';
      this.cycle.lowConfidenceSinceMs = null;
      this.feedback = "Movement wasn't fully recognized. Try adjusting your position slightly.";
      return {
        ...this.buildOutputFromScores(latestBefore, opts?.cameraUnstable ?? false, false, lightingQuality),
        classifiedExercise: null,
        candidateExercise: null,
        confidence: 12,
        confidenceLevel: 'low',
        classificationStatus: 'unreliable',
        trackingStatus: 'searching',
        landmarksVisible: false,
        feedback: this.feedback,
        smoothedLandmarks: null,
      };
    }

    // 2. Velocity-adaptive One-Euro-style landmark smoothing + outlier glitch damping
    const dtMs = this.lastValidFrameMs > 0 ? clamp(timestampMs - this.lastValidFrameMs, 8, 250) : 33;
    const baseScale = this.smoothedLandmarks
      ? Math.max(
          0.12,
          dist2D(
            midPoint(
              this.smoothedLandmarks[POSE_IDX.LEFT_SHOULDER],
              this.smoothedLandmarks[POSE_IDX.RIGHT_SHOULDER]
            ),
            midPoint(
              this.smoothedLandmarks[POSE_IDX.LEFT_HIP],
              this.smoothedLandmarks[POSE_IDX.RIGHT_HIP]
            )
          )
        )
      : 0.28;

    if (!this.smoothedLandmarks || this.smoothedLandmarks.length !== rawLandmarks.length) {
      this.smoothedLandmarks = rawLandmarks.map(lm => ({ ...lm }));
    } else {
      const dtScale = clamp(dtMs / 50, 0.4, 2.2);
      this.smoothedLandmarks = rawLandmarks.map((lm, i) => {
        const prev = this.smoothedLandmarks![i];
        const vis = lm.visibility ?? 1;
        if (vis < 0.2 && (prev.visibility ?? 0) >= 0.35) {
          // Graceful decay preserves limb trajectory through momentary occlusion
          return {
            ...prev,
            visibility: Math.max(0.18, (prev.visibility ?? 0.5) * 0.88),
          };
        }

        const delta = Math.hypot(lm.x - prev.x, lm.y - prev.y);
        const normVel = (delta / baseScale) * (1000 / Math.max(16, dtMs));

        // Guard single-frame wild landmark glitch spike with low visibility
        let targetX = lm.x;
        let targetY = lm.y;
        if (dtMs <= 65 && delta > 0.28 * baseScale * 2 && vis < 0.55) {
          const blendCap = 0.45;
          targetX = prev.x + (lm.x - prev.x) * blendCap;
          targetY = prev.y + (lm.y - prev.y) * blendCap;
        }

        // Low alpha (0.20) suppresses jitter at rest; higher alpha (0.78) captures fast reps faithfully
        const speedFactor = clamp((normVel - 0.12) / 1.4, 0, 1);
        const adaptiveAlpha = clamp((0.22 + speedFactor * 0.52) * Math.sqrt(dtScale), 0.2, 0.8);

        return {
          x: prev.x * (1 - adaptiveAlpha) + targetX * adaptiveAlpha,
          y: prev.y * (1 - adaptiveAlpha) + targetY * adaptiveAlpha,
          z: (prev.z ?? 0) * (1 - adaptiveAlpha) + (lm.z ?? 0) * adaptiveAlpha,
          visibility: vis,
        };
      });
    }
    this.lastValidFrameMs = timestampMs;

    const lms = this.smoothedLandmarks;

    // 3. Extract body-proportion-independent biomechanical features
    const feature = this.extractFeatures(lms, timestampMs, visAdjust);

    // 4. Reject rigid-scene camera panning/shake (whole frame jumps with zero internal joint flexion)
    let poseRigidShake = false;
    if (this.window.length >= 2) {
      const prev = this.window[this.window.length - 1];
      const dt = Math.max(16, feature.timestampMs - prev.timestampMs);
      const hipJump = Math.hypot(feature.midHipX - prev.midHipX, feature.midHipY - prev.midHipY) / feature.bodyScale;
      const shoulderJump = Math.abs(feature.midShoulderY - prev.midShoulderY) / feature.bodyScale;
      const kneeDelta =
        feature.primaryKneeDeg != null && prev.primaryKneeDeg != null
          ? Math.abs(feature.primaryKneeDeg - prev.primaryKneeDeg)
          : 0;
      const elbowDelta =
        feature.primaryElbowDeg != null && prev.primaryElbowDeg != null
          ? Math.abs(feature.primaryElbowDeg - prev.primaryElbowDeg)
          : 0;

      if (dt <= 140 && hipJump > 0.26 && shoulderJump > 0.18 && kneeDelta < 6 && elbowDelta < 6) {
        poseRigidShake = true;
      }
    }

    const cameraUnstable = Boolean(opts?.cameraUnstable || poseRigidShake);

    // Append to sliding 4500 ms temporal window (supports slow, controlled repetitions reliably)
    this.window.push(feature);
    while (this.window.length > 0 && timestampMs - this.window[0].timestampMs > 4500) {
      this.window.shift();
    }

    if (cameraUnstable) {
      if (this.cycle.phase === 'ACTIVE_PHASE') {
        this.cycle.lowConfidenceSinceMs = this.cycle.lowConfidenceSinceMs ?? timestampMs;
      }
      this.feedback =
        'Camera seems unsteady — rest your device on a stable surface whenever you can.';
      return {
        ...this.buildOutputFromScores(feature, true, Boolean(this.lastClassified), lightingQuality),
        trackingStatus: 'unstable',
        cameraUnstable: true,
        feedback: this.feedback,
      };
    }

    // 5. Evaluate exercise-specific multi-frame classification & rep tracking
    return this.classifyAndTrack(feature, timestampMs, lightingQuality);
  }

  private extractFeatures(
    lms: PoseLandmark[],
    timestampMs: number,
    visAdjust: number
  ): TemporalFeatureSample {
    const ls = lms[POSE_IDX.LEFT_SHOULDER];
    const rs = lms[POSE_IDX.RIGHT_SHOULDER];
    const le = lms[POSE_IDX.LEFT_ELBOW];
    const re = lms[POSE_IDX.RIGHT_ELBOW];
    const lw = lms[POSE_IDX.LEFT_WRIST];
    const rw = lms[POSE_IDX.RIGHT_WRIST];
    const lh = lms[POSE_IDX.LEFT_HIP];
    const rh = lms[POSE_IDX.RIGHT_HIP];
    const lk = lms[POSE_IDX.LEFT_KNEE];
    const rk = lms[POSE_IDX.RIGHT_KNEE];
    const la = lms[POSE_IDX.LEFT_ANKLE];
    const ra = lms[POSE_IDX.RIGHT_ANKLE];
    const nose = lms[POSE_IDX.NOSE];

    const vTorso = Math.max(0.18, 0.28 + visAdjust);
    const vJoint = Math.max(0.16, 0.26 + visAdjust);
    const vExtremity = Math.max(0.14, 0.23 + visAdjust);

    const hasLS = isVisible(ls, vTorso);
    const hasRS = isVisible(rs, vTorso);
    const hasLH = isVisible(lh, vTorso);
    const hasRH = isVisible(rh, vTorso);

    const midShoulder = hasLS && hasRS ? midPoint(ls, rs) : hasLS ? ls : rs;
    const midHip = hasLH && hasRH ? midPoint(lh, rh) : hasLH ? lh : rh;

    const shoulderWidth = hasLS && hasRS ? dist2D(ls, rs) : 0;
    const hipWidth = hasLH && hasRH ? dist2D(lh, rh) : 0;
    const torsoLength = dist2D(midShoulder, midHip);
    const bodyScale = Math.max(torsoLength, hipWidth * 1.45, shoulderWidth * 1.25, 0.12);

    const tx = midShoulder.x - midHip.x;
    const ty = midShoulder.y - midHip.y;
    const tLen = Math.max(1e-5, Math.hypot(tx, ty));
    const torsoTiltDeg = (Math.acos(clamp(-ty / tLen, -1, 1)) * 180) / Math.PI;

    // Visibility-weighted best-side knee selection (prevents foreshortened far leg from skewing side/3-4 angles)
    const leftKneeVis = Math.min(lh?.visibility ?? 0, lk?.visibility ?? 0, la?.visibility ?? 0);
    const rightKneeVis = Math.min(rh?.visibility ?? 0, rk?.visibility ?? 0, ra?.visibility ?? 0);
    const leftKneeOk = isVisible(lh, vTorso) && isVisible(lk, vJoint) && isVisible(la, vExtremity);
    const rightKneeOk = isVisible(rh, vTorso) && isVisible(rk, vJoint) && isVisible(ra, vExtremity);
    const leftKneeDeg = leftKneeOk ? computeAngleDeg(lh, lk, la) : null;
    const rightKneeDeg = rightKneeOk ? computeAngleDeg(rh, rk, ra) : null;

    let primaryKneeDeg: number | null = null;
    if (leftKneeDeg !== null && rightKneeDeg !== null) {
      if (Math.abs(leftKneeVis - rightKneeVis) >= 0.22) {
        primaryKneeDeg = leftKneeVis > rightKneeVis ? leftKneeDeg : rightKneeDeg;
      } else {
        const wL = Math.max(0.1, leftKneeVis);
        const wR = Math.max(0.1, rightKneeVis);
        primaryKneeDeg = (leftKneeDeg * wL + rightKneeDeg * wR) / (wL + wR);
      }
    } else {
      primaryKneeDeg = leftKneeDeg ?? rightKneeDeg;
    }

    // Thigh-angle proxy for partial-frame leg recovery when ankles temporarily clip out of bottom edge
    let thighHorizAngleDeg: number | null = null;
    const kneeMid =
      isVisible(lk, vJoint) && isVisible(rk, vJoint)
        ? midPoint(lk, rk)
        : isVisible(lk, vJoint)
        ? lk
        : isVisible(rk, vJoint)
        ? rk
        : null;
    if (kneeMid) {
      const thX = Math.abs(kneeMid.x - midHip.x);
      const thY = Math.max(1e-4, kneeMid.y - midHip.y);
      thighHorizAngleDeg = (Math.atan2(thY, thX) * 180) / Math.PI; // ~90 standing upright, ~20 horizontal thigh at bottom
    }

    // Visibility-weighted best-side elbow selection
    const leftElbowVis = Math.min(ls?.visibility ?? 0, le?.visibility ?? 0, lw?.visibility ?? 0);
    const rightElbowVis = Math.min(rs?.visibility ?? 0, re?.visibility ?? 0, rw?.visibility ?? 0);
    const leftElbowOk = isVisible(ls, vTorso) && isVisible(le, vJoint) && isVisible(lw, vExtremity);
    const rightElbowOk = isVisible(rs, vTorso) && isVisible(re, vJoint) && isVisible(rw, vExtremity);
    const leftElbowDeg = leftElbowOk ? computeAngleDeg(ls, le, lw) : null;
    const rightElbowDeg = rightElbowOk ? computeAngleDeg(rs, re, rw) : null;

    let primaryElbowDeg: number | null = null;
    if (leftElbowDeg !== null && rightElbowDeg !== null) {
      if (Math.abs(leftElbowVis - rightElbowVis) >= 0.22) {
        primaryElbowDeg = leftElbowVis > rightElbowVis ? leftElbowDeg : rightElbowDeg;
      } else {
        const wL = Math.max(0.1, leftElbowVis);
        const wR = Math.max(0.1, rightElbowVis);
        primaryElbowDeg = (leftElbowDeg * wL + rightElbowDeg * wR) / (wL + wR);
      }
    } else {
      primaryElbowDeg = leftElbowDeg ?? rightElbowDeg;
    }

    const computeArmAbduction = (s: PoseLandmark, e: PoseLandmark, h: PoseLandmark): number => {
      const torsoVx = h.x - s.x;
      const torsoVy = h.y - s.y;
      const armVx = e.x - s.x;
      const armVy = e.y - s.y;
      const dot = torsoVx * armVx + torsoVy * armVy;
      const m1 = Math.hypot(torsoVx, torsoVy);
      const m2 = Math.hypot(armVx, armVy);
      if (m1 < 1e-5 || m2 < 1e-5) return 0;
      return (Math.acos(clamp(dot / (m1 * m2), -1, 1)) * 180) / Math.PI;
    };
    const leftArmAbductionDeg =
      hasLS && isVisible(le, vJoint) && hasLH ? computeArmAbduction(ls, le, lh) : null;
    const rightArmAbductionDeg =
      hasRS && isVisible(re, vJoint) && hasRH ? computeArmAbduction(rs, re, rh) : null;

    // Spine-hip-ankle / hip-knee alignment (supports both full plank and knee push-up / elevated hands)
    let hipAlignmentDeg: number | null = null;
    const hasAnkles = isVisible(la, vExtremity) || isVisible(ra, vExtremity);
    const midAnkle =
      isVisible(la, vExtremity) && isVisible(ra, vExtremity)
        ? midPoint(la, ra)
        : isVisible(la, vExtremity)
        ? la
        : ra;
    if (hasAnkles) {
      hipAlignmentDeg = computeAngleDeg(midShoulder, midHip, midAnkle);
    } else if (kneeMid) {
      hipAlignmentDeg = computeAngleDeg(midShoulder, midHip, kneeMid);
    }

    const shoulderToHipDropNorm = (midHip.y - midShoulder.y) / bodyScale;
    const isHorizontalBody =
      torsoTiltDeg >= 34 ||
      (shoulderToHipDropNorm < 0.52 &&
        ((hasAnkles && Math.abs(midAnkle.y - midHip.y) / bodyScale < 0.55) ||
          (kneeMid !== null && Math.abs(kneeMid.y - midHip.y) / bodyScale < 0.42)));

    const ankleSpreadNorm =
      isVisible(la, vExtremity) && isVisible(ra, vExtremity) ? Math.abs(la.x - ra.x) / bodyScale : 0;
    const ankleVertDiffNorm =
      isVisible(la, vExtremity) && isVisible(ra, vExtremity) ? Math.abs(la.y - ra.y) / bodyScale : 0;
    const kneeVertDiffNorm =
      isVisible(lk, vJoint) && isVisible(rk, vJoint) ? Math.abs(lk.y - rk.y) / bodyScale : 0;

    const leftKneeLiftNorm = isVisible(lk, vJoint) ? (midHip.y - lk.y) / bodyScale : -1;
    const rightKneeLiftNorm = isVisible(rk, vJoint) ? (midHip.y - rk.y) / bodyScale : -1;

    const wristSpreadNorm =
      isVisible(lw, vExtremity) && isVisible(rw, vExtremity) ? Math.abs(lw.x - rw.x) / bodyScale : 0;

    const visibleWrists = [
      isVisible(lw, vExtremity) ? lw : null,
      isVisible(rw, vExtremity) ? rw : null,
    ].filter((x): x is PoseLandmark => Boolean(x));
    const minWristY = visibleWrists.length ? Math.min(...visibleWrists.map(w => w.y)) : midHip.y;
    const maxWristY = visibleWrists.length ? Math.max(...visibleWrists.map(w => w.y)) : midHip.y;
    const wristAboveShoulderNorm = (midShoulder.y - minWristY) / bodyScale;
    const bothWristsAboveChest =
      visibleWrists.length < 2 || (midShoulder.y - maxWristY) / bodyScale >= -0.35;
    const wristAboveHead = isVisible(nose, vExtremity)
      ? minWristY < nose.y - 0.02 * bodyScale
      : wristAboveShoulderNorm > 0.32;

    let elbowAboveShoulderCount = 0;
    if (hasLS && isVisible(le, vJoint) && le.y <= ls.y + 0.14 * bodyScale) elbowAboveShoulderCount++;
    if (hasRS && isVisible(re, vJoint) && re.y <= rs.y + 0.14 * bodyScale) elbowAboveShoulderCount++;

    return {
      timestampMs,
      bodyScale,
      midShoulderY: midShoulder.y,
      midHipX: midHip.x,
      midHipY: midHip.y,
      torsoTiltDeg,
      hipAlignmentDeg,
      isHorizontalBody,
      leftKneeDeg,
      rightKneeDeg,
      primaryKneeDeg,
      leftElbowDeg,
      rightElbowDeg,
      primaryElbowDeg,
      leftArmAbductionDeg,
      rightArmAbductionDeg,
      shoulderToHipDropNorm,
      ankleSpreadNorm,
      ankleVertDiffNorm,
      kneeVertDiffNorm,
      leftKneeLiftNorm,
      rightKneeLiftNorm,
      thighHorizAngleDeg,
      wristSpreadNorm,
      wristAboveShoulderNorm,
      bothWristsAboveChest,
      wristAboveHead,
      elbowAboveShoulderCount,
      sideShoulderX: midShoulder.x,
    };
  }

  private classifyAndTrack(
    latest: TemporalFeatureSample,
    timestampMs: number,
    lightingQuality: LightingQuality
  ): MotionEngineOutput {
    const samples = this.window;
    const windowSpanMs = samples.length >= 2 ? timestampMs - samples[0].timestampMs : 0;

    // Require minimum multi-frame history (>= 5 frames AND >= 180ms) before classifying
    const hasEnoughFrames = samples.length >= 5 && windowSpanMs >= 180;

    const kneeVals = samples.map(s => s.primaryKneeDeg).filter((v): v is number => v !== null);
    const leftKneeVals = samples.map(s => s.leftKneeDeg).filter((v): v is number => v !== null);
    const rightKneeVals = samples.map(s => s.rightKneeDeg).filter((v): v is number => v !== null);
    const elbowVals = samples.map(s => s.primaryElbowDeg).filter((v): v is number => v !== null);
    const armAbdVals = samples
      .map(s =>
        s.leftArmAbductionDeg !== null && s.rightArmAbductionDeg !== null
          ? (s.leftArmAbductionDeg + s.rightArmAbductionDeg) / 2
          : s.leftArmAbductionDeg ?? s.rightArmAbductionDeg
      )
      .filter((v): v is number => v !== null);

    const kneeMin = kneeVals.length ? Math.min(...kneeVals) : 180;
    const kneeMax = kneeVals.length ? Math.max(...kneeVals) : 180;
    const kneeRange = kneeMax - kneeMin;

    const elbowMin = elbowVals.length ? Math.min(...elbowVals) : 180;
    const elbowMax = elbowVals.length ? Math.max(...elbowVals) : 180;
    const elbowRange = elbowMax - elbowMin;

    const hipYs = samples.map(s => s.midHipY);
    const hipYRangeNorm = (Math.max(...hipYs) - Math.min(...hipYs)) / latest.bodyScale;
    const shoulderYs = samples.map(s => s.midShoulderY);
    const shoulderYRangeNorm = (Math.max(...shoulderYs) - Math.min(...shoulderYs)) / latest.bodyScale;

    const ankleSpreads = samples.map(s => s.ankleSpreadNorm);
    const maxAnkleSpread = Math.max(...ankleSpreads);
    const minAnkleSpread = Math.min(...ankleSpreads);
    const ankleSpreadRange = maxAnkleSpread - minAnkleSpread;

    const maxAnkleVertDiff = Math.max(...samples.map(s => s.ankleVertDiffNorm));
    const maxKneeVertDiff = Math.max(...samples.map(s => s.kneeVertDiffNorm));

    const maxLeftKneeLift = Math.max(...samples.map(s => s.leftKneeLiftNorm));
    const maxRightKneeLift = Math.max(...samples.map(s => s.rightKneeLiftNorm));
    const maxAnyKneeLift = Math.max(maxLeftKneeLift, maxRightKneeLift);

    const maxWristAboveShoulder = Math.max(...samples.map(s => s.wristAboveShoulderNorm));
    const minWristAboveShoulder = Math.min(...samples.map(s => s.wristAboveShoulderNorm));
    const wristVerticalRange = maxWristAboveShoulder - minWristAboveShoulder;
    const maxWristSpread = Math.max(...samples.map(s => s.wristSpreadNorm));
    const wristOverheadFrames = samples.filter(s => s.wristAboveHead).length;

    const horizontalRatio = samples.filter(s => s.isHorizontalBody).length / Math.max(1, samples.length);
    const uprightRatio =
      samples.filter(s => !s.isHorizontalBody && s.torsoTiltDeg < 58).length / Math.max(1, samples.length);

    const minArmAbd = armAbdVals.length ? Math.min(...armAbdVals) : 90;
    const avgArmAbd = armAbdVals.length ? avg(armAbdVals) : 90;
    const maxArmAbd = armAbdVals.length ? Math.max(...armAbdVals) : 90;

    const kneeAsymVals: number[] = [];
    for (let i = 0; i < samples.length; i++) {
      const lk = samples[i].leftKneeDeg;
      const rk = samples[i].rightKneeDeg;
      if (lk !== null && rk !== null) kneeAsymVals.push(Math.abs(lk - rk));
    }
    const avgKneeAsym = kneeAsymVals.length ? avg(kneeAsymVals) : 0;

    // -------------------------------------------------------------------------
    // EXERCISE-SPECIFIC SCORING WITH ADAPTIVE BIOMECHANICAL TOLERANCE
    // -------------------------------------------------------------------------
    const rawScores: Record<SupportedMotionExercise, number> = {
      squat: 0,
      pushup: 0,
      lunge: 0,
      jumping_jack: 0,
      plank: 0,
      knee_raise: 0,
      bicep_curl: 0,
      shoulder_press: 0,
    };

    if (hasEnoughFrames) {
      // 1. SQUAT: Upright/hinged torso, balanced stance (hands may rest, clasp in front, or raise)
      const isSplitFootLunge =
        maxAnkleSpread >= 0.88 ||
        maxKneeVertDiff >= 0.17 ||
        (avgKneeAsym >= 20 && maxAnkleSpread >= 0.46) ||
        (maxAnkleVertDiff >= 0.15 && maxAnkleSpread >= 0.46);
      const squatPosture =
        uprightRatio >= 0.52 &&
        maxWristAboveShoulder < 0.65 &&
        maxAnkleVertDiff < 0.27 &&
        maxKneeVertDiff < 0.27 &&
        !isSplitFootLunge;
      if (squatPosture) {
        const depthScore = clamp((156 - kneeMin) / 48, 0, 1);
        const rangeScore = clamp(kneeRange / 34, 0, 1);
        const hipDropScore = clamp(hipYRangeNorm / 0.16, 0, 1);
        const stanceSymPenalty = avgKneeAsym > 28 ? 0.8 : 1.0;
        const partialLegHipFallback =
          kneeVals.length === 0 && hipYRangeNorm >= 0.12 && shoulderYRangeNorm >= 0.08;
        if ((kneeRange >= 13 && hipYRangeNorm >= 0.065 && kneeMin <= 146) || partialLegHipFallback) {
          rawScores.squat = partialLegHipFallback
            ? 0.65
            : (0.38 * depthScore + 0.34 * rangeScore + 0.28 * hipDropScore) * stanceSymPenalty;
        }
      }

      // 2. LUNGE: Upright torso, split-stance leg mechanics + vertical dip
      const lungeStance =
        uprightRatio >= 0.52 &&
        isSplitFootLunge &&
        maxAnkleVertDiff < 0.34 &&
        maxKneeLiftBelowHip(maxAnyKneeLift);
      if (lungeStance && kneeRange >= 12 && kneeMin <= 146 && hipYRangeNorm >= 0.05) {
        const splitScore = clamp(
          Math.max(maxAnkleSpread / 0.86, maxKneeVertDiff / 0.2, avgKneeAsym / 28),
          0,
          1
        );
        const depthScore = clamp((154 - kneeMin) / 44, 0, 1);
        const rangeScore = clamp(kneeRange / 30, 0, 1);
        rawScores.lunge = 0.38 * splitScore + 0.32 * depthScore + 0.3 * rangeScore;
      }

      // 3. PUSH-UP: Horizontal OR incline torso + cyclic elbow flexion & vertical chest dip (supports knee push-ups cleanly)
      if (horizontalRatio >= 0.5) {
        const elbowCycleScore = clamp(elbowRange / 30, 0, 1);
        const elbowDepthScore = clamp((148 - elbowMin) / 38, 0, 1);
        const chestDipScore = clamp(shoulderYRangeNorm / 0.12, 0, 1);
        const legPostureFactor = kneeMin >= 112 ? 1 : 0.9; // gentle factor so knee push-ups still score strongly!
        if (elbowRange >= 16 && shoulderYRangeNorm >= 0.04) {
          rawScores.pushup =
            (0.42 * elbowCycleScore + 0.32 * elbowDepthScore + 0.26 * chestDipScore) *
            legPostureFactor;
        }

        // 4. PLANK: Horizontal torso + steady spine alignment & quiet arms
        const alignedRatio =
          samples.filter(s => (s.hipAlignmentDeg ?? 180) >= 126).length / Math.max(1, samples.length);
        const steadyChest = shoulderYRangeNorm < 0.15 && hipYRangeNorm < 0.15;
        const steadyElbow = elbowRange < 26;
        if (windowSpanMs >= 700 && alignedRatio >= 0.54 && steadyChest && steadyElbow) {
          const durationBonus = clamp(windowSpanMs / 1300, 0.6, 1);
          rawScores.plank = Math.max(0.55, horizontalRatio) * (0.55 * alignedRatio + 0.45 * durationBonus);
        }
      }

      // 5. JUMPING JACKS: Upright torso + coordinated wide/overhead arms & jumping/stepping feet
      if (
        uprightRatio >= 0.56 &&
        ankleSpreadRange >= 0.09 &&
        maxAnkleSpread >= 0.36 &&
        wristVerticalRange >= 0.24 &&
        maxWristAboveShoulder >= 0.05 &&
        kneeMin >= 114
      ) {
        const footScore = clamp(ankleSpreadRange / 0.2, 0, 1);
        const armArcScore = clamp(wristVerticalRange / 0.52, 0, 1);
        const overheadScore = clamp(
          Math.max(maxWristAboveShoulder / 0.34, maxWristSpread / 0.92),
          0,
          1
        );
        rawScores.jumping_jack = 0.36 * footScore + 0.34 * armArcScore + 0.3 * overheadScore;
      }

      // 6. HIGH KNEES: Upright torso, hips relatively steady, alternating vertical knee lifts
      if (
        uprightRatio >= 0.58 &&
        hipYRangeNorm < 0.24 &&
        maxAnyKneeLift >= -0.38 &&
        maxKneeVertDiff >= 0.13 &&
        maxAnkleVertDiff >= 0.11
      ) {
        const liftScore = clamp((maxAnyKneeLift + 0.4) / 0.42, 0, 1);
        const asymScore = clamp(Math.max(maxKneeVertDiff, maxAnkleVertDiff) / 0.28, 0, 1);
        const bothLegsActive =
          leftKneeVals.length > 0 &&
          rightKneeVals.length > 0 &&
          Math.abs(Math.min(...leftKneeVals) - Math.min(...rightKneeVals)) < 55
            ? 1
            : 0.9;
        rawScores.knee_raise = (0.5 * liftScore + 0.5 * asymScore) * bothLegsActive;
      }

      // 7. BICEP CURLS: Upright stance, elbows mostly close to torso, vertical curl flexion
      if (
        uprightRatio >= 0.58 &&
        ankleSpreadRange < 0.2 &&
        kneeRange < 24 &&
        maxArmAbd <= 70 &&
        elbowRange >= 20 &&
        elbowMin <= 110 &&
        wristVerticalRange >= 0.18 &&
        wristOverheadFrames <= Math.floor(samples.length * 0.25)
      ) {
        const curlDepth = clamp((138 - elbowMin) / 56, 0, 1);
        const curlRange = clamp(elbowRange / 54, 0, 1);
        const upperArmPin = clamp((68 - avgArmAbd) / 36, 0.45, 1);
        rawScores.bicep_curl = 0.38 * curlDepth + 0.36 * curlRange + 0.26 * upperArmPin;
      }

      // 8. SHOULDER PRESSES: Upright stance, overhead vertical push (tolerates partial overhead framing)
      const bilateralPressFrames = samples.filter(s => s.bothWristsAboveChest).length;
      if (
        uprightRatio >= 0.58 &&
        ankleSpreadRange < 0.2 &&
        kneeRange < 24 &&
        elbowRange >= 20 &&
        wristVerticalRange >= 0.2 &&
        maxWristAboveShoulder >= 0.24 &&
        (wristOverheadFrames >= 1 || maxWristAboveShoulder >= 0.3) &&
        bilateralPressFrames >= Math.floor(samples.length * 0.38) &&
        maxArmAbd >= 38
      ) {
        const extScore = clamp((elbowMax - 108) / 42, 0, 1);
        const rangeScore = clamp(elbowRange / 46, 0, 1);
        const overheadScore = clamp(maxWristAboveShoulder / 0.42, 0, 1);
        const stabilityBonus = ankleSpreadRange < 0.16 ? 1.0 : 0.84;
        rawScores.shoulder_press =
          (0.36 * extScore + 0.34 * rangeScore + 0.3 * overheadScore) * stabilityBonus;
      }
    }

    // Smooth temporal classification scores with faster warm-up and stable decay
    const alphaScore = hasEnoughFrames ? 0.36 : 0.18;
    (Object.keys(this.scoresEma) as SupportedMotionExercise[]).forEach(ex => {
      this.scoresEma[ex] = this.scoresEma[ex] * (1 - alphaScore) + rawScores[ex] * alphaScore;
    });

    const ranked = (Object.entries(this.scoresEma) as Array<[SupportedMotionExercise, number]>).sort(
      (a, b) => b[1] - a[1]
    );
    const [topEx, topScore] = ranked[0];
    const [, secondScore] = ranked[1];
    const margin = Math.max(0, topScore - secondScore);

    // Combine top absolute score + margin; apply small confidence stabilization when user pre-selected the matching protocol
    const protocolAlignmentBoost =
      this.targetProtocol !== 'auto' && topEx === this.targetProtocol && topScore >= 0.42 ? 5 : 0;
    const rawConf = hasEnoughFrames
      ? (topScore * 0.82 + Math.min(0.24, margin * 0.72) * 0.75) * 100 + protocolAlignmentBoost
      : 16;
    const confidence = clamp(Math.round(rawConf), 0, 100);

    // Exercise-specific confidence threshold!
    const activeThreshold = EXERCISE_DETECTION_PROFILES[topEx].confidenceThreshold;
    const confidenceLevel: MotionConfidenceTier =
      confidence >= activeThreshold ? 'high' : confidence >= 40 ? 'medium' : 'low';
    const classificationStatus: MotionEngineOutput['classificationStatus'] =
      confidenceLevel === 'high'
        ? 'identified'
        : confidenceLevel === 'medium'
        ? 'analyzing'
        : 'unreliable';

    const classifiedExercise = confidenceLevel === 'high' ? topEx : null;
    if (classifiedExercise) {
      this.lastClassified = classifiedExercise;
    }

    const activeExec: SupportedMotionExercise | null = classifiedExercise ?? null;
    const protocolMismatch = Boolean(
      this.targetProtocol !== 'auto' &&
        classifiedExercise !== null &&
        classifiedExercise !== this.targetProtocol
    );

    // Motion intensity from joint velocities
    let motionIntensity = 0;
    if (samples.length >= 2) {
      const prev = samples[samples.length - 2];
      const dtSec = Math.max(0.02, (latest.timestampMs - prev.timestampMs) / 1000);
      const kneeVel =
        latest.primaryKneeDeg != null && prev.primaryKneeDeg != null
          ? Math.abs(latest.primaryKneeDeg - prev.primaryKneeDeg) / dtSec
          : 0;
      const elbowVel =
        latest.primaryElbowDeg != null && prev.primaryElbowDeg != null
          ? Math.abs(latest.primaryElbowDeg - prev.primaryElbowDeg) / dtSec
          : 0;
      const wristVel =
        Math.abs(latest.wristAboveShoulderNorm - prev.wristAboveShoulderNorm) / dtSec;
      motionIntensity = clamp(
        Math.round((kneeVel * 0.45 + elbowVel * 0.45 + wristVel * 28) / 2.2),
        0,
        100
      );
    }

    // Track robotic/oscillation abuse check
    if (this.cycle.throttleUntilMs > timestampMs) {
      this.antiExploitNotice =
        'Movement looks unusually rapid. Take a breath and move at a steady, natural pace.';
    } else {
      this.antiExploitNotice = null;
    }

    // -------------------------------------------------------------------------
    // REP & HOLD STATE MACHINE WITH BRIEF CONFIDENCE-DROP RECOVERY WINDOW
    // -------------------------------------------------------------------------
    const candidateOrLast =
      topScore >= 0.4 && (confidenceLevel === 'medium' || confidenceLevel === 'high')
        ? topEx
        : this.lastClassified && confidenceLevel !== 'low'
        ? this.lastClassified
        : null;

    const trackingExercise: SupportedMotionExercise | null =
      this.targetProtocol === 'auto'
        ? classifiedExercise ?? candidateOrLast
        : protocolMismatch
        ? null
        : this.targetProtocol;

    const lowConfidenceGraceMs = 1150;
    let inRecoveryWindow = false;

    if (trackingExercise && (confidenceLevel === 'high' || confidenceLevel === 'medium')) {
      this.cycle.lowConfidenceSinceMs = null;
      this.updateRepetitionStateMachine(
        trackingExercise,
        latest,
        timestampMs,
        confidenceLevel,
        activeExec,
        topScore
      );
      if (confidenceLevel === 'medium' && this.targetProtocol === 'auto') {
        this.feedback = `Picking up ${MOTION_EXERCISE_LABELS[topEx]} — keep moving smoothly!`;
      }
    } else if (protocolMismatch && classifiedExercise) {
      this.cycle.phase = 'WAIT_START';
      this.cycle.lowConfidenceSinceMs = null;
      this.feedback = `Looks like ${MOTION_EXERCISE_LABELS[classifiedExercise]} while ${MOTION_EXERCISE_LABELS[this.targetProtocol as SupportedMotionExercise]} is selected. Switch mode or continue ${MOTION_EXERCISE_LABELS[this.targetProtocol as SupportedMotionExercise]}.`;
    } else if (confidenceLevel === 'low') {
      // Short recovery window on active/peak phase instead of wiping progress on 1 noisy frame!
      const recoveryEx =
        this.targetProtocol !== 'auto'
          ? trackingExercise
          : this.lastClassified;
      if (this.cycle.phase === 'ACTIVE_PHASE' || this.cycle.phase === 'PEAK') {
        if (this.cycle.lowConfidenceSinceMs === null) {
          this.cycle.lowConfidenceSinceMs = timestampMs;
        }
        const elapsedLow = timestampMs - this.cycle.lowConfidenceSinceMs;
        if (elapsedLow <= lowConfidenceGraceMs && recoveryEx) {
          inRecoveryWindow = true;
          this.updateRepetitionStateMachine(
            recoveryEx,
            latest,
            timestampMs,
            'medium',
            null,
            topScore
          );
          this.feedback = "Tracking interrupted. Let's continue when you're ready.";
        } else {
          this.cycle.phase = 'READY';
          this.cycle.lowConfidenceSinceMs = null;
          this.feedback = this.deriveLowConfidenceFeedback(latest, minArmAbd, kneeMin, elbowMin);
        }
      } else {
        this.feedback = this.deriveLowConfidenceFeedback(latest, minArmAbd, kneeMin, elbowMin);
      }
    }

    const orientation: CameraBodyOrientation = latest.isHorizontalBody
      ? 'side'
      : latest.torsoTiltDeg > 28
      ? 'side'
      : 'front';

    const trackingStatus: TrackingStatus = inRecoveryWindow
      ? 'recovering'
      : confidenceLevel === 'low' && !this.lastClassified
      ? 'searching'
      : 'tracking';

    return {
      classifiedExercise,
      candidateExercise: topScore > 0.14 ? topEx : null,
      confidence,
      confidenceLevel,
      classificationStatus,
      trackingStatus,
      lightingQuality,
      inRecoveryWindow,
      protocolMismatch,
      activeProtocol: this.targetProtocol,
      repCount: this.repCount,
      exerciseRepCounts: { ...this.exerciseRepCounts },
      repEvents: [...this.repEvents],
      incompleteRepCount: this.incompleteRepCount,
      holdSeconds: this.holdSeconds,
      exerciseProgressPercent: this.getGoalProgressPercent(classifiedExercise ?? candidateOrLast),
      phase: this.cycle.phase,
      orientation,
      angles: {
        leftKneeDeg: latest.leftKneeDeg !== null ? Math.round(latest.leftKneeDeg) : null,
        rightKneeDeg: latest.rightKneeDeg !== null ? Math.round(latest.rightKneeDeg) : null,
        primaryKneeDeg: latest.primaryKneeDeg !== null ? Math.round(latest.primaryKneeDeg) : null,
        leftElbowDeg: latest.leftElbowDeg !== null ? Math.round(latest.leftElbowDeg) : null,
        rightElbowDeg: latest.rightElbowDeg !== null ? Math.round(latest.rightElbowDeg) : null,
        primaryElbowDeg: latest.primaryElbowDeg !== null ? Math.round(latest.primaryElbowDeg) : null,
        torsoTiltDeg: Math.round(latest.torsoTiltDeg),
        hipAlignmentDeg: latest.hipAlignmentDeg !== null ? Math.round(latest.hipAlignmentDeg) : null,
        leftArmAbductionDeg:
          latest.leftArmAbductionDeg !== null ? Math.round(latest.leftArmAbductionDeg) : null,
        rightArmAbductionDeg:
          latest.rightArmAbductionDeg !== null ? Math.round(latest.rightArmAbductionDeg) : null,
      },
      landmarksVisible: true,
      cameraUnstable: false,
      motionIntensity,
      feedback: this.feedback,
      positioningGuidance: this.derivePositioningGuidance(latest, lightingQuality),
      antiExploitNotice: this.antiExploitNotice,
      smoothedLandmarks: this.smoothedLandmarks,
    };
  }

  private recordRepVerified(ex: SupportedMotionExercise, nowMs: number, cycleDurationMs: number): boolean {
    const profile = EXERCISE_DETECTION_PROFILES[ex];

    if (this.cycle.throttleUntilMs > nowMs) {
      return false;
    }

    // Track recent inter-rep intervals to prevent artificial/robotic oscillation farming
    if (this.cycle.lastCountedAtMs > 0) {
      const interval = nowMs - this.cycle.lastCountedAtMs;
      this.cycle.recentCycleIntervalsMs.push(interval);
      if (this.cycle.recentCycleIntervalsMs.length > 5) {
        this.cycle.recentCycleIntervalsMs.shift();
      }
      if (this.cycle.recentCycleIntervalsMs.length >= 4) {
        const fastBursts = this.cycle.recentCycleIntervalsMs.filter(v => v < 240).length;
        if (fastBursts >= 4 && cycleDurationMs < 240) {
          this.cycle.throttleUntilMs = nowMs + 1500;
          this.antiExploitNotice =
            'Movement looks unusually rapid. Take a breath and move at a steady, natural pace.';
          this.feedback = this.antiExploitNotice;
          return false;
        }
      }
    }

    if (nowMs - this.cycle.lastCountedAtMs < profile.repCooldownMs) {
      return false;
    }
    if (cycleDurationMs < profile.minCycleDurationMs) {
      return false;
    }

    const safeCycleMs = Math.max(profile.minCycleDurationMs, Math.round(cycleDurationMs));
    const startedAtMs = this.cycle.activeEnteredAtMs > 0 ? this.cycle.activeEnteredAtMs : nowMs - safeCycleMs;
    const peakAtMs =
      this.cycle.peakEnteredAtMs >= startedAtMs && this.cycle.peakEnteredAtMs <= nowMs
        ? this.cycle.peakEnteredAtMs
        : Math.round((startedAtMs + nowMs) / 2);

    this.repCount++;
    const next = (this.exerciseRepCounts[ex] || 0) + 1;
    this.exerciseRepCounts[ex] = next;
    this.repEvents.push({
      exercise: ex,
      startedAtMs,
      peakAtMs,
      completedAtMs: nowMs,
      cycleDurationMs: safeCycleMs,
    });
    if (this.repEvents.length > 500) {
      this.repEvents.shift();
    }
    this.cycle.lastCountedAtMs = nowMs;
    return true;
  }

  private findRecentStartTime(
    predicate: (s: TemporalFeatureSample) => boolean,
    nowMs: number,
    maxAgeMs = 3200
  ): number | null {
    for (let i = this.window.length - 1; i >= 0; i--) {
      const s = this.window[i];
      if (nowMs - s.timestampMs > maxAgeMs) break;
      if (predicate(s)) return s.timestampMs;
    }
    return null;
  }

  private updateRepetitionStateMachine(
    ex: SupportedMotionExercise,
    f: TemporalFeatureSample,
    nowMs: number,
    confidenceLevel: MotionConfidenceTier,
    classified: SupportedMotionExercise | null,
    topScore = 0
  ) {
    const c = this.cycle;
    const canCountRep =
      (confidenceLevel === 'high' && (classified === ex || this.targetProtocol === ex)) ||
      (confidenceLevel === 'medium' &&
        this.targetProtocol === ex &&
        (topScore >= 0.36 || this.lastClassified === ex));

    switch (ex) {
      case 'squat': {
        const knee = f.primaryKneeDeg;
        // Fallback using thigh horizontal inclination if ankles dipped below frame mid-squat
        const fallbackDepthReached =
          knee === null &&
          c.phase === 'ACTIVE_PHASE' &&
          f.thighHorizAngleDeg !== null &&
          f.thighHorizAngleDeg <= 56;
        const fallbackReturnedTop =
          knee === null &&
          (c.phase === 'PEAK' || c.phase === 'ACTIVE_PHASE') &&
          f.thighHorizAngleDeg !== null &&
          f.thighHorizAngleDeg >= 74;

        if (knee === null && !fallbackDepthReached && !fallbackReturnedTop) {
          this.feedback =
            'Lower legs slightly out of view — step back a little when convenient so knees stay visible.';
          return;
        }

        const effKnee = knee ?? (fallbackDepthReached ? 112 : 162);
        const isStandingReady = effKnee >= 143 && !f.isHorizontalBody;
        const hasDescended = effKnee <= 136;
        const reachedComfortableDepth = effKnee <= 124 || fallbackDepthReached;
        const returnedTop = effKnee >= 143 || fallbackReturnedTop;

        if (c.phase === 'WAIT_START') {
          if (isStandingReady) {
            c.phase = 'READY';
            c.minKneeSeen = effKnee;
            this.feedback = 'Great stance! Lower smoothly into a comfortable squat when ready.';
          } else if (hasDescended) {
            const startMs = this.findRecentStartTime(
              s => !s.isHorizontalBody && (s.primaryKneeDeg ?? 0) >= 143,
              nowMs
            );
            if (startMs !== null) {
              c.phase = reachedComfortableDepth ? 'PEAK' : 'ACTIVE_PHASE';
              c.activeEnteredAtMs = startMs;
              c.minKneeSeen = effKnee;
              if (reachedComfortableDepth) c.peakEnteredAtMs = nowMs;
              return;
            }
            this.feedback = 'Stand comfortably upright to begin your next Squat.';
          } else {
            this.feedback = 'Stand comfortably upright to begin your next Squat.';
          }
          return;
        }

        if (c.phase === 'READY') {
          if (hasDescended) {
            c.phase = 'ACTIVE_PHASE';
            c.activeEnteredAtMs = nowMs;
            c.minKneeSeen = effKnee;
            this.feedback = 'Lowering smoothly — keep chest lifted and go to a comfortable depth.';
          }
          return;
        }

        if (c.phase === 'ACTIVE_PHASE') {
          c.minKneeSeen = Math.min(c.minKneeSeen, effKnee);
          if (reachedComfortableDepth) {
            c.phase = 'PEAK';
            c.peakEnteredAtMs = nowMs;
            this.feedback = 'Good depth! Press back up smoothly to finish the rep.';
          } else if (returnedTop) {
            c.phase = 'READY';
            this.incompleteRepCount++;
            this.feedback =
              'Almost there — bend knees slightly deeper on the next rep to register cleanly.';
          } else {
            this.feedback = 'Keep lowering gently to a comfortable squat depth.';
          }
          return;
        }

        if (c.phase === 'PEAK') {
          c.minKneeSeen = Math.min(c.minKneeSeen, effKnee);
          if (returnedTop) {
            if (canCountRep && this.recordRepVerified('squat', nowMs, nowMs - c.activeEnteredAtMs)) {
              const count = this.exerciseRepCounts.squat || 1;
              this.feedback = `Nice Squat #${count}! Keep moving at your own pace.`;
            }
            c.phase = 'READY';
            c.minKneeSeen = effKnee;
          }
          return;
        }
        return;
      }

      case 'pushup': {
        const elbow = f.primaryElbowDeg;
        if (elbow === null || !f.isHorizontalBody) {
          if (c.phase === 'ACTIVE_PHASE' || c.phase === 'PEAK') {
            c.lowConfidenceSinceMs = c.lowConfidenceSinceMs ?? nowMs;
            if (nowMs - c.lowConfidenceSinceMs < 950) {
              this.feedback = "Tracking interrupted. Let's continue when you're ready.";
              return;
            }
          }
          c.phase = 'WAIT_START';
          this.feedback = !f.isHorizontalBody
            ? 'Set into a standard, knee, or incline push-up position to track Push-ups.'
            : 'Keep your upper arms and wrists visible inside the camera view.';
          return;
        }

        if (c.phase === 'WAIT_START') {
          if (elbow >= 138) {
            c.phase = 'READY';
            c.minElbowSeen = elbow;
            this.feedback = 'Push-up ready! Lower your chest smoothly and press back up.';
          } else if (elbow <= 130) {
            const startMs = this.findRecentStartTime(
              s => s.isHorizontalBody && (s.primaryElbowDeg ?? 0) >= 138,
              nowMs
            );
            if (startMs !== null) {
              c.phase = elbow <= 118 ? 'PEAK' : 'ACTIVE_PHASE';
              c.activeEnteredAtMs = startMs;
              c.minElbowSeen = elbow;
              if (elbow <= 118) c.peakEnteredAtMs = nowMs;
              return;
            }
            this.feedback = 'Start with arms extended comfortably at the top of your push-up.';
          } else {
            this.feedback = 'Start with arms extended comfortably at the top of your push-up.';
          }
          return;
        }

        if (c.phase === 'READY') {
          if (elbow <= 130) {
            c.phase = 'ACTIVE_PHASE';
            c.activeEnteredAtMs = nowMs;
            c.minElbowSeen = elbow;
            this.feedback = 'Good control — keep lowering chest smoothly.';
          }
          return;
        }

        if (c.phase === 'ACTIVE_PHASE') {
          c.minElbowSeen = Math.min(c.minElbowSeen, elbow);
          if (elbow <= 118) {
            c.phase = 'PEAK';
            c.peakEnteredAtMs = nowMs;
            this.feedback = 'Great push-up depth! Press up steadily.';
          } else if (elbow >= 138) {
            c.phase = 'READY';
            this.incompleteRepCount++;
            this.feedback = 'Half rep — lower elbows a touch more next rep when comfortable.';
          }
          return;
        }

        if (c.phase === 'PEAK') {
          c.minElbowSeen = Math.min(c.minElbowSeen, elbow);
          if (elbow >= 138) {
            if (canCountRep && this.recordRepVerified('pushup', nowMs, nowMs - c.activeEnteredAtMs)) {
              const count = this.exerciseRepCounts.pushup || 1;
              this.feedback = `Great Push-up #${count}!`;
            }
            c.phase = 'READY';
            c.minElbowSeen = elbow;
          }
          return;
        }
        return;
      }

      case 'lunge': {
        const lk = f.leftKneeDeg;
        const rk = f.rightKneeDeg;
        const minKnee =
          lk !== null && rk !== null ? Math.min(lk, rk) : f.primaryKneeDeg;
        if (minKnee === null) {
          this.feedback = 'Step slightly back so hips and knees stay visible for Lunges.';
          return;
        }
        const splitReady = minKnee >= 142 && !f.isHorizontalBody;
        const splitDepth =
          minKnee <= 126 &&
          (f.ankleSpreadNorm >= 0.22 ||
            Math.abs((lk ?? 180) - (rk ?? 180)) >= 9 ||
            f.ankleVertDiffNorm >= 0.08);

        if (c.phase === 'WAIT_START') {
          if (splitReady) {
            c.phase = 'READY';
            c.minKneeSeen = minKnee;
            this.feedback = 'Ready for Lunges — step smoothly into a split stance.';
          } else if (minKnee <= 135) {
            const startMs = this.findRecentStartTime(s => {
              const mk =
                s.leftKneeDeg !== null && s.rightKneeDeg !== null
                  ? Math.min(s.leftKneeDeg, s.rightKneeDeg)
                  : s.primaryKneeDeg;
              return !s.isHorizontalBody && (mk ?? 0) >= 142;
            }, nowMs);
            if (startMs !== null) {
              c.phase = splitDepth ? 'PEAK' : 'ACTIVE_PHASE';
              c.activeEnteredAtMs = startMs;
              c.minKneeSeen = minKnee;
              if (splitDepth) c.peakEnteredAtMs = nowMs;
              return;
            }
            this.feedback = 'Stand tall before stepping into your next lunge.';
          } else {
            this.feedback = 'Stand tall before stepping into your next lunge.';
          }
          return;
        }

        if (c.phase === 'READY') {
          if (minKnee <= 135) {
            c.phase = 'ACTIVE_PHASE';
            c.activeEnteredAtMs = nowMs;
            c.minKneeSeen = minKnee;
            this.feedback = 'Stepping into lunge with steady balance.';
          }
          return;
        }

        if (c.phase === 'ACTIVE_PHASE') {
          c.minKneeSeen = Math.min(c.minKneeSeen, minKnee);
          if (splitDepth) {
            c.phase = 'PEAK';
            c.peakEnteredAtMs = nowMs;
            this.feedback = 'Nice lunge depth! Return smoothly to standing.';
          } else if (minKnee >= 142) {
            c.phase = 'READY';
            this.incompleteRepCount++;
            this.feedback = 'Almost — sink slightly lower into the split stance next rep.';
          }
          return;
        }

        if (c.phase === 'PEAK') {
          if (minKnee >= 142) {
            if (canCountRep && this.recordRepVerified('lunge', nowMs, nowMs - c.activeEnteredAtMs)) {
              const count = this.exerciseRepCounts.lunge || 1;
              this.feedback = `Strong Lunge #${count}!`;
            }
            c.phase = 'READY';
            c.minKneeSeen = minKnee;
          }
          return;
        }
        return;
      }

      case 'jumping_jack': {
        const atRest = f.ankleSpreadNorm <= 0.52 && f.wristAboveShoulderNorm <= 0.12;
        const movingOpen = f.ankleSpreadNorm >= 0.42 || f.wristAboveShoulderNorm >= 0.06;
        const fullOpenPeak = f.ankleSpreadNorm >= 0.44 && f.wristAboveShoulderNorm >= 0.06;

        if (c.phase === 'WAIT_START') {
          if (atRest) {
            c.phase = 'READY';
            c.maxAnkleSpreadSeen = f.ankleSpreadNorm;
            c.maxWristHeightSeen = f.wristAboveShoulderNorm;
            this.feedback = 'Ready! Sweep arms overhead and step or jump feet wide.';
          } else if (movingOpen) {
            const startMs = this.findRecentStartTime(
              s => s.ankleSpreadNorm <= 0.52 && s.wristAboveShoulderNorm <= 0.12,
              nowMs
            );
            if (startMs !== null) {
              c.phase = fullOpenPeak ? 'PEAK' : 'ACTIVE_PHASE';
              c.activeEnteredAtMs = startMs;
              c.maxAnkleSpreadSeen = f.ankleSpreadNorm;
              c.maxWristHeightSeen = f.wristAboveShoulderNorm;
              if (fullOpenPeak) c.peakEnteredAtMs = nowMs;
              return;
            }
            this.feedback = 'Start with feet close together and arms comfortably at your sides.';
          } else {
            this.feedback = 'Start with feet close together and arms comfortably at your sides.';
          }
          return;
        }

        if (c.phase === 'READY') {
          if (movingOpen) {
            c.phase = 'ACTIVE_PHASE';
            c.activeEnteredAtMs = nowMs;
            c.maxAnkleSpreadSeen = f.ankleSpreadNorm;
            c.maxWristHeightSeen = f.wristAboveShoulderNorm;
          }
          return;
        }

        if (c.phase === 'ACTIVE_PHASE') {
          c.maxAnkleSpreadSeen = Math.max(c.maxAnkleSpreadSeen, f.ankleSpreadNorm);
          c.maxWristHeightSeen = Math.max(c.maxWristHeightSeen, f.wristAboveShoulderNorm);
          if (fullOpenPeak) {
            c.phase = 'PEAK';
            c.peakEnteredAtMs = nowMs;
            this.feedback = 'Good open reach! Bring arms and feet back together.';
          } else if (atRest) {
            c.phase = 'READY';
            this.incompleteRepCount++;
            this.feedback = 'Lift arms slightly higher overhead while spreading feet.';
          }
          return;
        }

        if (c.phase === 'PEAK') {
          if (atRest) {
            if (
              canCountRep &&
              this.recordRepVerified('jumping_jack', nowMs, nowMs - c.activeEnteredAtMs)
            ) {
              const count = this.exerciseRepCounts.jumping_jack || 1;
              this.feedback = `Jumping Jack #${count}!`;
            }
            c.phase = 'READY';
          }
          return;
        }
        return;
      }

      case 'plank': {
        const hipAlign = f.hipAlignmentDeg ?? 0;
        const goodPlank = f.isHorizontalBody && hipAlign >= 126;
        if (goodPlank) {
          c.plankWobbleSinceMs = null;
          if (c.phase !== 'PEAK') {
            c.phase = 'PEAK';
            c.plankGoodSinceMs = nowMs;
            c.lastPlankCheckMs = nowMs;
          } else {
            const dt = clamp(nowMs - c.lastPlankCheckMs, 0, 250);
            c.lastPlankCheckMs = nowMs;
            c.plankHoldAccumMs += dt;
            const newHoldSec = Math.floor(c.plankHoldAccumMs / 1000);
            if (newHoldSec > this.holdSeconds) {
              this.holdSeconds = newHoldSec;
              if (canCountRep && newHoldSec > 0 && newHoldSec % 5 === 0) {
                const units = Math.floor(newHoldSec / 5);
                this.repCount = units;
                this.exerciseRepCounts.plank = units;
                this.repEvents.push({
                  exercise: 'plank',
                  startedAtMs: nowMs - 5000,
                  peakAtMs: nowMs - 2500,
                  completedAtMs: nowMs,
                  cycleDurationMs: 5000,
                });
                if (this.repEvents.length > 500) this.repEvents.shift();
              }
            }
          }
          this.feedback = `Great plank hold (${this.holdSeconds}s) — breathe steadily and rest whenever needed.`;
        } else {
          // 1050ms plank posture wobble recovery so one jittery landmark frame doesn't lose hold rhythm
          if (c.phase === 'PEAK') {
            c.plankWobbleSinceMs = c.plankWobbleSinceMs ?? nowMs;
            if (nowMs - c.plankWobbleSinceMs <= 1050) {
              c.lastPlankCheckMs = nowMs;
              this.feedback = 'Adjust hips gently into line to continue your hold.';
              return;
            }
          }
          c.phase = 'WAIT_START';
          c.plankWobbleSinceMs = null;
          c.lastPlankCheckMs = nowMs;
          this.feedback = !f.isHorizontalBody
            ? 'Move into a comfortable plank position facing sideways or diagonally.'
            : 'Keep hips roughly in line with shoulders and ankles — pause anytime to rest.';
        }
        return;
      }

      case 'knee_raise': {
        const leftUp = f.leftKneeLiftNorm >= -0.34;
        const rightUp = f.rightKneeLiftNorm >= -0.34;
        const bothDown = f.leftKneeLiftNorm < -0.4 && f.rightKneeLiftNorm < -0.4;

        if (c.phase === 'WAIT_START') {
          if (bothDown && !f.isHorizontalBody) {
            c.phase = 'READY';
            this.feedback = 'Standing ready — lift alternating knees up toward hip height.';
          } else {
            this.feedback = 'Stand comfortably tall to begin High Knees.';
          }
          return;
        }

        if (c.phase === 'READY') {
          if (leftUp && !rightUp) {
            c.phase = 'PEAK';
            c.lastHighKneeSide = 'left';
            c.activeEnteredAtMs = nowMs;
            this.feedback = 'Left knee up! Alternate cleanly to the right knee.';
          } else if (rightUp && !leftUp) {
            c.phase = 'PEAK';
            c.lastHighKneeSide = 'right';
            c.activeEnteredAtMs = nowMs;
            this.feedback = 'Right knee up! Alternate cleanly to the left knee.';
          }
          return;
        }

        if (c.phase === 'PEAK') {
          const switchedSide =
            (c.lastHighKneeSide === 'left' && rightUp && !leftUp) ||
            (c.lastHighKneeSide === 'right' && leftUp && !rightUp);

          if (switchedSide) {
            if (canCountRep && this.recordRepVerified('knee_raise', nowMs, nowMs - c.activeEnteredAtMs)) {
              const count = this.exerciseRepCounts.knee_raise || 1;
              c.lastHighKneeSide = c.lastHighKneeSide === 'left' ? 'right' : 'left';
              c.activeEnteredAtMs = nowMs;
              this.feedback = `High Knees #${count}! Keep an easy, steady rhythm.`;
            }
          } else if (bothDown) {
            if (canCountRep && this.recordRepVerified('knee_raise', nowMs, nowMs - c.activeEnteredAtMs)) {
              const count = this.exerciseRepCounts.knee_raise || 1;
              this.feedback = `High Knee #${count}!`;
            }
            c.phase = 'READY';
            c.lastHighKneeSide = null;
          }
          return;
        }
        return;
      }

      case 'bicep_curl': {
        const elbow = f.primaryElbowDeg;
        if (elbow === null) {
          this.feedback = 'Keep shoulders, elbows, and hands inside the frame for Bicep Curls.';
          return;
        }
        const upperArmPinned =
          Math.max(f.leftArmAbductionDeg ?? 0, f.rightArmAbductionDeg ?? 0) <= 68;
        const armExtended = elbow >= 130;
        const armCurled = elbow <= 88;

        if (c.phase === 'WAIT_START') {
          if (armExtended && upperArmPinned) {
            c.phase = 'READY';
            c.minElbowSeen = elbow;
            this.feedback = 'Arms ready! Curl hands up smoothly toward your shoulders.';
          } else if (elbow <= 124 && upperArmPinned) {
            const startMs = this.findRecentStartTime(
              s =>
                (s.primaryElbowDeg ?? 0) >= 130 &&
                Math.max(s.leftArmAbductionDeg ?? 0, s.rightArmAbductionDeg ?? 0) <= 68,
              nowMs
            );
            if (startMs !== null) {
              c.phase = armCurled && !f.wristAboveHead ? 'PEAK' : 'ACTIVE_PHASE';
              c.activeEnteredAtMs = startMs;
              c.minElbowSeen = elbow;
              if (c.phase === 'PEAK') c.peakEnteredAtMs = nowMs;
              return;
            }
            this.feedback = 'Extend arms comfortably at your sides to begin Curls.';
          } else {
            this.feedback = !upperArmPinned
              ? 'Keep elbows comfortably close to your torso as you curl.'
              : 'Extend arms comfortably at your sides to begin Curls.';
          }
          return;
        }

        if (c.phase === 'READY') {
          if (elbow <= 122) {
            c.phase = 'ACTIVE_PHASE';
            c.activeEnteredAtMs = nowMs;
            c.minElbowSeen = elbow;
            this.feedback = 'Curling up smoothly.';
          }
          return;
        }

        if (c.phase === 'ACTIVE_PHASE') {
          c.minElbowSeen = Math.min(c.minElbowSeen, elbow);
          if (armCurled && upperArmPinned && !f.wristAboveHead) {
            c.phase = 'PEAK';
            c.peakEnteredAtMs = nowMs;
            this.feedback = 'Great squeeze at the top! Lower slowly.';
          } else if (armExtended) {
            c.phase = 'READY';
            this.incompleteRepCount++;
            this.feedback = 'Curl slightly higher toward your shoulders next rep.';
          }
          return;
        }

        if (c.phase === 'PEAK') {
          if (armExtended) {
            if (
              canCountRep &&
              this.recordRepVerified('bicep_curl', nowMs, nowMs - c.activeEnteredAtMs)
            ) {
              const count = this.exerciseRepCounts.bicep_curl || 1;
              this.feedback = `Bicep Curl #${count}!`;
            }
            c.phase = 'READY';
            c.minElbowSeen = elbow;
          }
          return;
        }
        return;
      }

      case 'shoulder_press': {
        const elbow = f.primaryElbowDeg;
        if (elbow === null) {
          this.feedback = 'Step slightly back so there is space overhead for Shoulder Presses.';
          return;
        }
        const atRackStart =
          elbow <= 126 && f.wristAboveShoulderNorm >= -0.18 && f.wristAboveShoulderNorm <= 0.4;
        const pressingUp = elbow > 118 && f.wristAboveShoulderNorm > 0.18;
        const overheadLockout = elbow >= 134 && f.wristAboveShoulderNorm >= 0.28;

        if (c.phase === 'WAIT_START') {
          if (atRackStart) {
            c.phase = 'READY';
            c.maxWristHeightSeen = f.wristAboveShoulderNorm;
            this.feedback = 'Hands ready near shoulders — press smoothly overhead!';
          } else if (pressingUp) {
            const startMs = this.findRecentStartTime(
              s =>
                (s.primaryElbowDeg ?? 180) <= 126 &&
                s.wristAboveShoulderNorm >= -0.18 &&
                s.wristAboveShoulderNorm <= 0.4,
              nowMs
            );
            if (startMs !== null) {
              c.phase = overheadLockout ? 'PEAK' : 'ACTIVE_PHASE';
              c.activeEnteredAtMs = startMs;
              c.maxWristHeightSeen = f.wristAboveShoulderNorm;
              if (overheadLockout) c.peakEnteredAtMs = nowMs;
              return;
            }
            this.feedback = 'Hold hands comfortably near shoulder height to start Shoulder Presses.';
          } else {
            this.feedback = 'Hold hands comfortably near shoulder height to start Shoulder Presses.';
          }
          return;
        }

        if (c.phase === 'READY') {
          if (pressingUp) {
            c.phase = 'ACTIVE_PHASE';
            c.activeEnteredAtMs = nowMs;
            c.maxWristHeightSeen = f.wristAboveShoulderNorm;
            this.feedback = 'Pressing smoothly overhead.';
          }
          return;
        }

        if (c.phase === 'ACTIVE_PHASE') {
          c.maxWristHeightSeen = Math.max(c.maxWristHeightSeen, f.wristAboveShoulderNorm);
          if (overheadLockout) {
            c.phase = 'PEAK';
            c.peakEnteredAtMs = nowMs;
            this.feedback = 'Nice overhead press! Lower with control to shoulder height.';
          } else if (atRackStart) {
            c.phase = 'READY';
            this.incompleteRepCount++;
            this.feedback = 'Extend a touch higher overhead next rep when ready.';
          }
          return;
        }

        if (c.phase === 'PEAK') {
          if (atRackStart) {
            if (
              canCountRep &&
              this.recordRepVerified('shoulder_press', nowMs, nowMs - c.activeEnteredAtMs)
            ) {
              const count = this.exerciseRepCounts.shoulder_press || 1;
              this.feedback = `Shoulder Press #${count}!`;
            }
            c.phase = 'READY';
          }
          return;
        }
        return;
      }
    }
  }

  private derivePositioningGuidance(
    f: TemporalFeatureSample | undefined,
    lightingQuality: LightingQuality
  ): string {
    if (!f) {
      return lightingQuality === 'dim'
        ? 'Low lighting detected — try facing a window or room light so tracking stays smooth.'
        : 'Center your upper body and hips inside the camera view.';
    }
    if (lightingQuality === 'dim') {
      return 'Lighting looks dim — Aither Vision loosened sensitivity, though facing a soft light helps even more.';
    }
    if (f.primaryKneeDeg === null && !f.isHorizontalBody && this.targetProtocol !== 'bicep_curl' && this.targetProtocol !== 'shoulder_press') {
      return 'Stepping back slightly keeps your knees and ankles clearly in frame.';
    }
    return 'Framing looks clear! Move at a steady, comfortable pace.';
  }

  private deriveLowConfidenceFeedback(
    f: TemporalFeatureSample,
    minArmAbd: number,
    kneeMin: number,
    elbowMin: number
  ): string {
    if (this.window.length < 5) {
      return 'Getting set up — hold comfortably inside the camera view...';
    }
    if (
      f.primaryKneeDeg === null &&
      !f.isHorizontalBody &&
      this.targetProtocol !== 'bicep_curl' &&
      this.targetProtocol !== 'shoulder_press'
    ) {
      return "Movement wasn't fully recognized. Try stepping back slightly so your legs stay in view.";
    }
    if (kneeMin > 160 && elbowMin > 150 && !f.isHorizontalBody && minArmAbd < 40) {
      return 'Ready when you are — start moving through a full, comfortable repetition.';
    }
    return "Movement wasn't fully recognized. Try adjusting your position slightly.";
  }

  private buildOutputFromScores(
    latest: TemporalFeatureSample | undefined,
    cameraUnstable: boolean,
    preservedLastClass: boolean,
    lightingQuality: LightingQuality
  ): MotionEngineOutput {
    const ex = preservedLastClass ? this.lastClassified : null;
    return {
      classifiedExercise: ex,
      candidateExercise: ex,
      confidence: ex ? 70 : 0,
      confidenceLevel: ex ? 'high' : 'low',
      classificationStatus: ex ? 'identified' : 'unreliable',
      trackingStatus: cameraUnstable ? 'unstable' : ex ? 'recovering' : 'searching',
      lightingQuality,
      inRecoveryWindow: preservedLastClass,
      protocolMismatch: false,
      activeProtocol: this.targetProtocol,
      repCount: this.repCount,
      exerciseRepCounts: { ...this.exerciseRepCounts },
      repEvents: [...this.repEvents],
      incompleteRepCount: this.incompleteRepCount,
      holdSeconds: this.holdSeconds,
      exerciseProgressPercent: this.getGoalProgressPercent(ex),
      phase: this.cycle.phase,
      orientation: latest
        ? latest.isHorizontalBody || latest.torsoTiltDeg > 28
          ? 'side'
          : 'front'
        : 'unknown',
      angles: {
        leftKneeDeg: latest?.leftKneeDeg != null ? Math.round(latest.leftKneeDeg) : null,
        rightKneeDeg: latest?.rightKneeDeg != null ? Math.round(latest.rightKneeDeg) : null,
        primaryKneeDeg: latest?.primaryKneeDeg != null ? Math.round(latest.primaryKneeDeg) : null,
        leftElbowDeg: latest?.leftElbowDeg != null ? Math.round(latest.leftElbowDeg) : null,
        rightElbowDeg: latest?.rightElbowDeg != null ? Math.round(latest.rightElbowDeg) : null,
        primaryElbowDeg: latest?.primaryElbowDeg != null ? Math.round(latest.primaryElbowDeg) : null,
        torsoTiltDeg: latest ? Math.round(latest.torsoTiltDeg) : null,
        hipAlignmentDeg: latest?.hipAlignmentDeg != null ? Math.round(latest.hipAlignmentDeg) : null,
        leftArmAbductionDeg:
          latest?.leftArmAbductionDeg != null ? Math.round(latest.leftArmAbductionDeg) : null,
        rightArmAbductionDeg:
          latest?.rightArmAbductionDeg != null ? Math.round(latest.rightArmAbductionDeg) : null,
      },
      landmarksVisible: Boolean(latest),
      cameraUnstable,
      motionIntensity: 0,
      feedback: this.feedback,
      positioningGuidance: this.derivePositioningGuidance(latest, lightingQuality),
      antiExploitNotice: this.antiExploitNotice,
      smoothedLandmarks: this.smoothedLandmarks,
    };
  }
}

function maxKneeLiftBelowHip(maxAnyKneeLift: number): boolean {
  return maxAnyKneeLift < 0.08;
}
