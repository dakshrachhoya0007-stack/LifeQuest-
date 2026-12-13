import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import confetti from 'canvas-confetti';
import {
  Activity,
  AlertTriangle,
  Ban,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Flame,
  History,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import {
  AetherMotionEngine,
  computeBackgroundMotionStability,
  POSE_IDX,
  POSE_SKELETON_CONNECTIONS,
  type MotionEngineOutput,
  type PoseLandmark,
  type SupportedMotionExercise,
} from '../../utils/aetherMotionEngine';
import type {
  RivalryBattle,
  RivalryBattleCandidate,
  RivalryExerciseId,
  RivalryExerciseRule,
  RivalryRewardClaimInfo,
} from '../../types/game';

const FALLBACK_RULES: RivalryExerciseRule[] = [
  {
    id: 'pushup',
    name: 'Push-ups',
    pointsPerRep: 2,
    cameraSupported: true,
    minMsPerRep: 420,
    maxRepsPerSubmission: 15,
    maxRepsPerMin: 70,
    description: 'Chest to floor, full elbow lockout at the top.',
  },
  {
    id: 'squat',
    name: 'Squats',
    pointsPerRep: 1,
    cameraSupported: true,
    minMsPerRep: 450,
    maxRepsPerSubmission: 15,
    maxRepsPerMin: 65,
    description: 'Crease below parallel, stand tall to complete rep.',
  },
  {
    id: 'jumping_jack',
    name: 'Jumping Jacks',
    pointsPerRep: 1,
    cameraSupported: true,
    minMsPerRep: 320,
    maxRepsPerSubmission: 25,
    maxRepsPerMin: 95,
    description: 'Full overhead arm clap and wide stance jump.',
  },
  {
    id: 'situp',
    name: 'Sit-ups',
    pointsPerRep: 2,
    cameraSupported: false,
    minMsPerRep: 500,
    maxRepsPerSubmission: 15,
    maxRepsPerMin: 60,
    description: 'Shoulders off floor to upright torso.',
  },
  {
    id: 'burpee',
    name: 'Burpees',
    pointsPerRep: 4,
    cameraSupported: false,
    minMsPerRep: 1200,
    maxRepsPerSubmission: 8,
    maxRepsPerMin: 35,
    description: 'Plank drop, push-up, and explosive vertical jump.',
  },
  {
    id: 'lunge',
    name: 'Lunges (per leg)',
    pointsPerRep: 1,
    cameraSupported: true,
    minMsPerRep: 450,
    maxRepsPerSubmission: 15,
    maxRepsPerMin: 65,
    description: 'Controlled 90-degree front & rear knee drop.',
  },
];

const formatMmSs = (totalSeconds: number): string => {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const makeClientEventId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const mapRivalryToMotionExercise = (ex: RivalryExerciseId): SupportedMotionExercise | null => {
  if (ex === 'pushup' || ex === 'squat' || ex === 'jumping_jack' || ex === 'lunge') {
    return ex;
  }
  return null;
};

export const RivalsView: React.FC = () => {
  const {
    user,
    stats,
    friends,
    rivalsState,
    rivalsLoading,
    refreshRivalsState,
    joinRivalsQuickMatch,
    cancelRivalsQuickMatch,
    challengeFriendRival,
    respondRivalInvite,
    cancelRivalInvite,
    confirmRivalReady,
    submitBattleReps,
    heartbeatRivalBattle,
    disconnectRivalBattle,
    claimRivalBattleReward,
    blockRivalUser,
  } = useGame();

  const [selectedExercise, setSelectedExercise] = useState<RivalryExerciseId>('pushup');
  const [friendSearch, setFriendSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [dismissedBattleId, setDismissedBattleId] = useState<string | null>(null);
  const [showForfeitConfirm, setShowForfeitConfirm] = useState(false);
  const [showRulesRewards, setShowRulesRewards] = useState(false);
  const [showMatchHistory, setShowMatchHistory] = useState(false);
  const [claimedResultModal, setClaimedResultModal] = useState<RivalryRewardClaimInfo | null>(null);

  // Server-synchronized clock offset: serverNowMs - Date.now()
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());

  // Optional MediaPipe Camera Pose Tracking state (pushup / squat / jumping_jack / lunge)
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [poseFeedback, setPoseFeedback] = useState<string>(
    'Optional live camera pose tracking is ready for Push-ups, Squats, Jumping Jacks, and Lunges.'
  );
  const [poseConfidence, setPoseConfidence] = useState<number>(0);
  const [cameraDetectedReps, setCameraDetectedReps] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const posePromiseRef = useRef<Promise<PoseLandmarker> | null>(null);
  const motionEngineRef = useRef<AetherMotionEngine>(
    new AetherMotionEngine({ targetExercise: 'pushup' })
  );
  const rafRef = useRef<number | null>(null);
  const trackingRef = useRef(false);
  const lastVideoTimeRef = useRef(-1);
  const lastFrameTsRef = useRef(0);
  const prevLumaRef = useRef<Uint8Array | null>(null);
  const lastSubmittedCamRepsRef = useRef(0);
  const activeBattleIdRef = useRef<string | null>(null);
  const selectedExerciseRef = useRef<RivalryExerciseId>('pushup');
  const submitBattleRepsRef = useRef(submitBattleReps);

  useEffect(() => {
    submitBattleRepsRef.current = submitBattleReps;
  }, [submitBattleReps]);

  useEffect(() => {
    selectedExerciseRef.current = selectedExercise;
  }, [selectedExercise]);

  useEffect(() => {
    void refreshRivalsState();
  }, [user?.id]);

  // Keep server clock offset synced whenever rivalsState updates
  useEffect(() => {
    if (rivalsState?.serverNow) {
      const parsed = Date.parse(rivalsState.serverNow);
      if (!Number.isNaN(parsed)) {
        setServerOffsetMs(parsed - Date.now());
      }
    }
  }, [rivalsState?.serverNow]);

  // 250ms UI tick for smooth server-derived countdowns
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const rules = rivalsState?.rules?.length ? rivalsState.rules : FALLBACK_RULES;
  const currentRule = useMemo(
    () => rules.find(r => r.id === selectedExercise) || rules[0],
    [rules, selectedExercise]
  );

  const rewardConfig = rivalsState?.rewardConfig || {
    winner: { xp: 100, coins: 50 },
    loser: { xp: 40, coins: 15 },
    draw: { xp: 60, coins: 30 },
    defaultDurationSeconds: 300,
    countdownSeconds: 5,
  };

  const queueEntry = rivalsState?.queueEntry || null;
  const incomingInvites = rivalsState?.incomingInvites || [];
  const outgoingInvites = rivalsState?.outgoingInvites || [];
  const history = rivalsState?.history || [];
  const activeEvents = rivalsState?.activeEvents || [];
  const blockedSet = useMemo(() => new Set(rivalsState?.blockedIds || []), [rivalsState?.blockedIds]);

  const rawActiveBattle: RivalryBattle | null = rivalsState?.activeBattle || null;
  const activeBattle = useMemo(() => {
    if (!rawActiveBattle) return null;
    if (
      dismissedBattleId === rawActiveBattle.id &&
      (rawActiveBattle.status === 'completed' ||
        rawActiveBattle.status === 'disconnected' ||
        rawActiveBattle.status === 'cancelled')
    ) {
      return null;
    }
    return rawActiveBattle;
  }, [rawActiveBattle, dismissedBattleId]);

  useEffect(() => {
    if (activeBattle && activeBattle.status === 'active') {
      activeBattleIdRef.current = activeBattle.id;
    } else {
      activeBattleIdRef.current = null;
    }
  }, [activeBattle?.id, activeBattle?.status]);

  // Re-clear dismissedBattleId when a new live battle starts
  useEffect(() => {
    if (
      rawActiveBattle &&
      (rawActiveBattle.status === 'accepted' ||
        rawActiveBattle.status === 'ready' ||
        rawActiveBattle.status === 'countdown' ||
        rawActiveBattle.status === 'active')
    ) {
      setDismissedBattleId(null);
      setClaimedResultModal(null);
    }
  }, [rawActiveBattle?.id, rawActiveBattle?.status]);

  // Periodic heartbeat while queuing or in a battle so countdown -> active & end timers settle automatically
  useEffect(() => {
    const needsSync =
      Boolean(queueEntry && queueEntry.status === 'searching') ||
      Boolean(
        activeBattle &&
          (activeBattle.status === 'accepted' ||
            activeBattle.status === 'ready' ||
            activeBattle.status === 'countdown' ||
            activeBattle.status === 'active')
      ) ||
      incomingInvites.length > 0 ||
      outgoingInvites.length > 0;

    if (!needsSync) return;

    const intervalMs =
      activeBattle?.status === 'countdown' || activeBattle?.status === 'active' ? 2000 : 3500;

    const id = window.setInterval(() => {
      if (activeBattle) {
        void heartbeatRivalBattle(activeBattle.id, selectedExerciseRef.current);
      } else {
        void refreshRivalsState();
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [
    queueEntry?.id,
    queueEntry?.status,
    activeBattle?.id,
    activeBattle?.status,
    incomingInvites.length,
    outgoingInvites.length,
  ]);

  // Also trigger immediate state sync the moment server countdown or battle end timestamp arrives
  const serverNowMs = nowTickMs + serverOffsetMs;
  const countdownRemainingSec = useMemo(() => {
    if (!activeBattle || activeBattle.status !== 'countdown' || !activeBattle.startedAt) return 0;
    const diff = Date.parse(activeBattle.startedAt) - serverNowMs;
    return Math.max(0, Math.ceil(diff / 1000));
  }, [activeBattle?.id, activeBattle?.status, activeBattle?.startedAt, serverNowMs]);

  const battleRemainingSec = useMemo(() => {
    if (!activeBattle || activeBattle.status !== 'active' || !activeBattle.endsAt) return 0;
    const diff = Date.parse(activeBattle.endsAt) - serverNowMs;
    return Math.max(0, Math.ceil(diff / 1000));
  }, [activeBattle?.id, activeBattle?.status, activeBattle?.endsAt, serverNowMs]);

  useEffect(() => {
    if (!activeBattle) return;
    if (activeBattle.status === 'countdown' && countdownRemainingSec === 0) {
      void heartbeatRivalBattle(activeBattle.id, selectedExerciseRef.current);
    } else if (activeBattle.status === 'active' && battleRemainingSec === 0) {
      void heartbeatRivalBattle(activeBattle.id, selectedExerciseRef.current);
    }
  }, [activeBattle?.id, activeBattle?.status, countdownRemainingSec, battleRemainingSec]);

  // Build real registered player directory combining accepted friends + server known candidates
  const realPlayers = useMemo(() => {
    const map = new Map<string, RivalryBattleCandidate & { isFriend: boolean }>();

    for (const c of rivalsState?.candidates || []) {
      if (!c.userId || c.userId === user?.id || blockedSet.has(c.userId)) continue;
      map.set(c.userId, { ...c, isFriend: false });
    }

    for (const f of friends) {
      if (f.status !== 'accepted') continue;
      const cid = f.champion.id;
      if (!cid || cid === user?.id || blockedSet.has(cid)) continue;
      const existing = map.get(cid);
      map.set(cid, {
        userId: cid,
        username: f.champion.username,
        characterClass: f.champion.characterClass,
        level: f.champion.level,
        presenceStatus: f.champion.presenceStatus || existing?.presenceStatus,
        wins: existing?.wins ?? 0,
        losses: existing?.losses ?? 0,
        draws: existing?.draws ?? 0,
        isFriend: true,
      });
    }

    const q = friendSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter(p => !q || p.username.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.isFriend !== b.isFriend) return a.isFriend ? -1 : 1;
        return a.username.localeCompare(b.username);
      });
  }, [rivalsState?.candidates, friends, user?.id, blockedSet, friendSearch]);

  // --- Optional MediaPipe Camera Tracking Lifecycle ---
  const stopCamera = useCallback(() => {
    trackingRef.current = false;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    prevLumaRef.current = null;
    lastVideoTimeRef.current = -1;
    setCameraActive(false);
    setCameraLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      if (poseLandmarkerRef.current) {
        poseLandmarkerRef.current.close();
        poseLandmarkerRef.current = null;
      }
    };
  }, [stopCamera]);

  // Stop camera automatically when battle ends or switches to non-camera exercise
  useEffect(() => {
    if (!activeBattle || activeBattle.status !== 'active') {
      if (cameraActive) stopCamera();
    }
  }, [activeBattle?.status, cameraActive, stopCamera]);

  useEffect(() => {
    const mapped = mapRivalryToMotionExercise(selectedExercise);
    if (mapped) {
      motionEngineRef.current.setTargetExercise(mapped);
      lastSubmittedCamRepsRef.current = motionEngineRef.current.getSnapshot().repCount;
    } else if (cameraActive) {
      stopCamera();
    }
  }, [selectedExercise, cameraActive, stopCamera]);

  const drawPoseOverlay = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    output: MotionEngineOutput
  ) => {
    const lms = output.smoothedLandmarks;
    if (!lms || lms.length < 29) return;
    const stroke = output.cameraUnstable
      ? '#FF5263'
      : output.phase === 'PEAK'
      ? '#A3FF12'
      : '#00E5FF';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(2.5, Math.round(width / 180));
    for (const [idxA, idxB] of POSE_SKELETON_CONNECTIONS) {
      const a = lms[idxA];
      const b = lms[idxB];
      if (!a || !b || (a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) continue;
      ctx.beginPath();
      ctx.moveTo((1 - a.x) * width, a.y * height);
      ctx.lineTo((1 - b.x) * width, b.y * height);
      ctx.stroke();
    }
    const joints = [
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
    for (const j of joints) {
      const lm = lms[j];
      if (!lm || (lm.visibility ?? 1) < 0.35) continue;
      ctx.beginPath();
      ctx.arc((1 - lm.x) * width, lm.y * height, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#050609';
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
    ctx.restore();
  };

  const ensurePoseLandmarker = async (): Promise<PoseLandmarker> => {
    if (poseLandmarkerRef.current) return poseLandmarkerRef.current;
    if (posePromiseRef.current) return posePromiseRef.current;
    const promise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      let lm: PoseLandmarker;
      try {
        lm = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: '/mediapipe/pose_landmarker_lite.task', delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        lm = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: '/mediapipe/pose_landmarker_lite.task', delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }
      poseLandmarkerRef.current = lm;
      return lm;
    })();
    posePromiseRef.current = promise;
    try {
      return await promise;
    } catch (err) {
      posePromiseRef.current = null;
      throw err;
    }
  };

  const startCameraPose = async () => {
    const mapped = mapRivalryToMotionExercise(selectedExercise);
    if (!mapped) {
      setCameraError('Live camera pose tracking is available for Push-ups, Squats, Jumping Jacks, and Lunges.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser.');
      return;
    }
    setCameraError(null);
    setCameraLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      await ensurePoseLandmarker();
      motionEngineRef.current = new AetherMotionEngine({ targetExercise: mapped });
      lastSubmittedCamRepsRef.current = 0;
      setCameraDetectedReps(0);
      trackingRef.current = true;
      setCameraActive(true);
      setCameraLoading(false);

      if (!motionCanvasRef.current) {
        motionCanvasRef.current = document.createElement('canvas');
        motionCanvasRef.current.width = 64;
        motionCanvasRef.current.height = 48;
      }

      const loop = () => {
        if (!trackingRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const mCanvas = motionCanvasRef.current;

        if (canvas && video && video.readyState >= 2 && video.videoWidth > 0) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
            }
            ctx.save();
            ctx.scale(-1, 1);
            ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
            ctx.restore();

            if (video.currentTime !== lastVideoTimeRef.current && poseLandmarkerRef.current) {
              lastVideoTimeRef.current = video.currentTime;
              const nowMs = Math.max(lastFrameTsRef.current + 1, performance.now());
              lastFrameTsRef.current = nowMs;

              let cameraUnstable = false;
              if (mCanvas) {
                const mCtx = mCanvas.getContext('2d', { willReadFrequently: true });
                if (mCtx) {
                  mCtx.drawImage(video, 0, 0, 64, 48);
                  const imgData = mCtx.getImageData(0, 0, 64, 48).data;
                  const currLuma = new Uint8Array(64 * 48);
                  for (let i = 0; i < 64 * 48; i++) {
                    const p = i * 4;
                    currLuma[i] = (imgData[p] * 3 + imgData[p + 1] * 6 + imgData[p + 2]) / 10;
                  }
                  cameraUnstable = computeBackgroundMotionStability(
                    currLuma,
                    prevLumaRef.current,
                    64,
                    48
                  ).cameraUnstable;
                  prevLumaRef.current = currLuma;
                }
              }

              let landmarks: PoseLandmark[] | undefined;
              try {
                landmarks = poseLandmarkerRef.current.detectForVideo(video, nowMs)
                  .landmarks?.[0] as PoseLandmark[] | undefined;
              } catch {
                // ignore frame failure
              }

              const out = motionEngineRef.current.processPoseFrame(landmarks, nowMs, {
                cameraUnstable,
              });
              drawPoseOverlay(ctx, canvas.width, canvas.height, out);
              setPoseConfidence(Math.round(out.confidence));
              setPoseFeedback(out.feedback);

              if (out.repCount > lastSubmittedCamRepsRef.current) {
                const delta = out.repCount - lastSubmittedCamRepsRef.current;
                lastSubmittedCamRepsRef.current = out.repCount;
                setCameraDetectedReps(out.repCount);
                const battleId = activeBattleIdRef.current;
                const exId = selectedExerciseRef.current;
                if (battleId && mapRivalryToMotionExercise(exId)) {
                  void submitBattleRepsRef.current({
                    battleId,
                    exerciseType: exId,
                    reps: delta,
                    verificationMode: 'camera_pose',
                    confidence: Math.max(0.55, out.confidence / 100),
                    clientEventId: makeClientEventId('cam'),
                  });
                }
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };

      rafRef.current = requestAnimationFrame(loop);
    } catch (err: any) {
      stopCamera();
      setCameraError(err?.message || 'Unable to start camera pose verification.');
    }
  };

  // --- Action Handlers ---
  const handleQuickMatch = async () => {
    setBusyKey('quick_match');
    setFeedback(null);
    try {
      const res = await joinRivalsQuickMatch();
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Could not enter Quick Match.' });
      } else if (res.matched) {
        setFeedback({ type: 'success', text: 'Opponent found! Confirm readiness to start.' });
      } else {
        setFeedback({ type: 'success', text: 'Searching for an available real LIFEQUEST player…' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelQuickMatch = async () => {
    setBusyKey('cancel_qm');
    try {
      await cancelRivalsQuickMatch();
    } finally {
      setBusyKey(null);
    }
  };

  const handleChallengeFriend = async (opponentId: string, opponentName: string) => {
    setBusyKey(`challenge:${opponentId}`);
    setFeedback(null);
    try {
      const res = await challengeFriendRival({ opponentId, opponentName });
      if (res.success) {
        setFeedback({ type: 'success', text: `1v1 battle invite sent to ${opponentName}.` });
      } else {
        setFeedback({ type: 'error', text: res.error || 'Could not send challenge.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRespondInvite = async (battleId: string, decision: 'accept' | 'decline') => {
    setBusyKey(`resp:${battleId}`);
    setFeedback(null);
    try {
      const res = await respondRivalInvite(battleId, decision);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Could not respond to invite.' });
      } else if (decision === 'accept') {
        setFeedback({ type: 'success', text: 'Battle accepted! Confirm Ready when prepared.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleReady = async (battle: RivalryBattle, nextReady: boolean) => {
    setBusyKey('ready');
    setFeedback(null);
    try {
      const res = await confirmRivalReady(battle.id, nextReady);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Could not update readiness.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleLogSelfReportedSet = async (repsCount: number) => {
    if (!activeBattle || activeBattle.status !== 'active') return;
    setBusyKey(`reps:${repsCount}`);
    setFeedback(null);
    try {
      const res = await submitBattleReps({
        battleId: activeBattle.id,
        exerciseType: selectedExercise,
        reps: repsCount,
        verificationMode: 'self_reported',
        clientEventId: makeClientEventId('rep'),
      });
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Submission rejected.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSelectExercise = (exId: RivalryExerciseId) => {
    setSelectedExercise(exId);
    if (activeBattle && activeBattle.status === 'active') {
      void heartbeatRivalBattle(activeBattle.id, exId);
    }
  };

  const handleConfirmForfeit = async () => {
    if (!activeBattle) return;
    setBusyKey('forfeit');
    try {
      const res = await disconnectRivalBattle(activeBattle.id);
      setShowForfeitConfirm(false);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Could not disconnect from battle.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimReward = async (battleId: string) => {
    setBusyKey(`claim:${battleId}`);
    setFeedback(null);
    try {
      const res = await claimRivalBattleReward(battleId);
      if (res.success && res.rewardClaim) {
        setClaimedResultModal(res.rewardClaim);
        if (res.rewardClaim.outcome === 'winner') {
          confetti({
            particleCount: 70,
            spread: 65,
            origin: { y: 0.6 },
            colors: ['#00E5FF', '#A3FF12', '#FF3CAC', '#F5F7FA'],
          });
        }
        setFeedback({
          type: 'success',
          text: `Claimed +${res.rewardClaim.xpEarned} XP & +${res.rewardClaim.coinsEarned} Gold!`,
        });
      } else {
        setFeedback({ type: 'error', text: res.error || 'Could not claim reward.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  // Resolve player vs opponent for activeBattle
  const myId = user?.id || '';
  const battlePerspective = useMemo(() => {
    if (!activeBattle) return null;
    const amP1 = activeBattle.player1.userId === myId;
    const me = amP1 ? activeBattle.player1 : activeBattle.player2;
    const opp = amP1 ? activeBattle.player2 : activeBattle.player1;
    const myClaim = activeBattle.rewardClaims[myId] || null;
    const oppCurrentRule = rules.find(r => r.id === opp.currentExercise) || null;
    return { me, opp, myClaim, oppCurrentRule };
  }, [activeBattle, myId, rules]);

  const wins = rivalsState?.stats?.wins ?? 0;
  const losses = rivalsState?.stats?.losses ?? 0;
  const draws = rivalsState?.stats?.draws ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
      {/* Black Neon Future Performance Arena Header */}
      <FeatureBanner themeId="rivals" className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 80% at 15% 0%, rgba(0, 229, 255, 0.14), transparent 65%), radial-gradient(ellipse 55% 70% at 88% 100%, rgba(255, 60, 172, 0.10), transparent 60%)',
          }}
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 text-xs uppercase tracking-[0.18em] text-[#00E5FF] font-semibold">
              <Swords className="w-4 h-4 text-[#00E5FF]" />
              <span>Real-Time 1v1 Exercise Arena</span>
            </div>
            <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F7FA]">
              Rivals 1v1 Fitness Battle
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-4 px-4 py-2.5 rounded-lg bg-[#050609]/90 border border-[#1C2935]">
              <div className="text-center">
                <div className="text-[11px] uppercase tracking-wider text-[#687586]">Wins</div>
                <div className="text-lg font-bold tabular-nums text-[#A3FF12]">{wins}</div>
              </div>
              <div className="h-7 w-px bg-[#1C2935]" />
              <div className="text-center">
                <div className="text-[11px] uppercase tracking-wider text-[#687586]">Losses</div>
                <div className="text-lg font-bold tabular-nums text-[#FF5263]">{losses}</div>
              </div>
              <div className="h-7 w-px bg-[#1C2935]" />
              <div className="text-center">
                <div className="text-[11px] uppercase tracking-wider text-[#687586]">Draws</div>
                <div className="text-lg font-bold tabular-nums text-[#FFB547]">{draws}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void refreshRivalsState()}
              disabled={rivalsLoading}
              className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#111A24] hover:bg-[#15202B] border border-[#1C2935] hover:border-[#00E5FF]/50 text-[#F5F7FA] text-sm font-medium inline-flex items-center gap-2 transition"
            >
              <RefreshCw className={`w-4 h-4 text-[#00E5FF] ${rivalsLoading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>
      </FeatureBanner>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm ${
            feedback.type === 'success'
              ? 'bg-[#A3FF12]/10 border-[#A3FF12]/40 text-[#A3FF12]'
              : 'bg-[#FF5263]/10 border-[#FF5263]/40 text-[#FF5263]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#A3FF12] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#FF5263] shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-[#A3AFBF] hover:text-[#F5F7FA]"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ACTIVE BATTLE ARENA / READY ROOM / COUNTDOWN / COMPLETION VIEW       */}
      {/* ===================================================================== */}
      {activeBattle && battlePerspective ? (
        <div className="space-y-5">
          {/* Top Scoreboard & Synchronized Server Clock */}
          <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-5 sm:p-6 relative overflow-hidden">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 20% 20%, rgba(0, 229, 255, 0.10), transparent 48%), radial-gradient(circle at 80% 20%, rgba(255, 60, 172, 0.10), transparent 48%)',
              }}
            />

            <div className="relative grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-5 items-center">
              {/* Player (Left) */}
              <div className="rounded-lg bg-[#111A24] border border-[#00E5FF]/35 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/50 flex items-center justify-center font-['Space_Grotesk'] font-bold text-lg text-[#00E5FF] shrink-0">
                      {battlePerspective.me.username.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-[#F5F7FA] truncate">
                        {battlePerspective.me.username} <span className="text-xs text-[#00E5FF]">(You)</span>
                      </div>
                      <div className="text-xs text-[#A3AFBF]">
                        Lv.{battlePerspective.me.level} {battlePerspective.me.characterClass}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    {battlePerspective.me.connected ? (
                      <Wifi className="w-3.5 h-3.5 text-[#A3FF12]" />
                    ) : (
                      <WifiOff className="w-3.5 h-3.5 text-[#FF5263]" />
                    )}
                    <span className="text-[#A3AFBF]">
                      {battlePerspective.me.connected ? 'Live' : 'Offline'}
                    </span>
                  </div>
                </div>

                <div className="flex items-end justify-between pt-2 border-t border-[#1C2935]">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#687586]">Score</div>
                    <div className="text-3xl font-bold tabular-nums text-[#00E5FF]">
                      {battlePerspective.me.score}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] uppercase tracking-wider text-[#687586]">
                      Total Reps
                    </div>
                    <div className="text-lg font-semibold tabular-nums text-[#F5F7FA]">
                      {battlePerspective.me.totalReps}
                    </div>
                  </div>
                </div>
              </div>

              {/* Center Clock & Status */}
              <div className="flex flex-col items-center justify-center text-center px-4 py-2">
                <div className="text-[11px] uppercase tracking-[0.2em] text-[#FFB547] font-semibold mb-1">
                  {activeBattle.status === 'active'
                    ? 'Battle Timer'
                    : activeBattle.status === 'countdown'
                    ? 'Get Ready'
                    : activeBattle.status === 'completed'
                    ? 'Battle Complete'
                    : activeBattle.status === 'disconnected'
                    ? 'Battle Ended'
                    : activeBattle.status === 'cancelled'
                    ? 'Cancelled'
                    : 'Ready Check'}
                </div>

                {activeBattle.status === 'active' && (
                  <div
                    className={`font-['Space_Grotesk'] text-4xl sm:text-5xl font-bold tabular-nums ${
                      battleRemainingSec <= 30 ? 'text-[#FF5263] animate-pulse' : 'text-[#F5F7FA]'
                    }`}
                  >
                    {formatMmSs(battleRemainingSec)}
                  </div>
                )}

                {activeBattle.status === 'countdown' && (
                  <div className="font-['Space_Grotesk'] text-5xl font-bold tabular-nums text-[#FFB547] animate-pulse">
                    {countdownRemainingSec > 0 ? countdownRemainingSec : 'GO!'}
                  </div>
                )}

                {(activeBattle.status === 'accepted' || activeBattle.status === 'ready') && (
                  <div className="font-['Space_Grotesk'] text-3xl font-bold tabular-nums text-[#00E5FF]">
                    {formatMmSs(activeBattle.durationSeconds)}
                  </div>
                )}

                {(activeBattle.status === 'completed' ||
                  activeBattle.status === 'disconnected' ||
                  activeBattle.status === 'cancelled') && (
                  <div className="font-['Space_Grotesk'] text-2xl font-bold text-[#FFB547]">VS</div>
                )}

                <div className="text-xs text-[#687586] mt-1">
                  {activeBattle.matchType === 'quick_match' ? 'Quick Match' : 'Friend Challenge'}
                </div>
              </div>

              {/* Opponent (Right) */}
              <div className="rounded-lg bg-[#111A24] border border-[#FF3CAC]/35 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-[#FF3CAC]/15 border border-[#FF3CAC]/50 flex items-center justify-center font-['Space_Grotesk'] font-bold text-lg text-[#FF3CAC] shrink-0">
                      {battlePerspective.opp.username.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-[#F5F7FA] truncate">
                        {battlePerspective.opp.username}
                      </div>
                      <div className="text-xs text-[#A3AFBF]">
                        Lv.{battlePerspective.opp.level} {battlePerspective.opp.characterClass}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    {battlePerspective.opp.connected ? (
                      <Wifi className="w-3.5 h-3.5 text-[#A3FF12]" />
                    ) : (
                      <WifiOff className="w-3.5 h-3.5 text-[#FF5263]" />
                    )}
                    <span className="text-[#A3AFBF]">
                      {battlePerspective.opp.connected ? 'Live' : 'Offline'}
                    </span>
                  </div>
                </div>

                <div className="flex items-end justify-between pt-2 border-t border-[#1C2935]">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#687586]">Score</div>
                    <div className="text-3xl font-bold tabular-nums text-[#FF3CAC]">
                      {battlePerspective.opp.score}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] uppercase tracking-wider text-[#687586]">
                      {battlePerspective.oppCurrentRule
                        ? `Current: ${battlePerspective.oppCurrentRule.name}`
                        : 'Total Reps'}
                    </div>
                    <div className="text-lg font-semibold tabular-nums text-[#F5F7FA]">
                      {battlePerspective.opp.totalReps} reps
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Score Clash Bar */}
            {(activeBattle.status === 'active' ||
              activeBattle.status === 'completed' ||
              activeBattle.status === 'disconnected') && (
              <div className="relative mt-5">
                {(() => {
                  const pScore = battlePerspective.me.score;
                  const oScore = battlePerspective.opp.score;
                  const total = Math.max(1, pScore + oScore);
                  const myPct =
                    pScore === 0 && oScore === 0 ? 50 : Math.round((pScore / total) * 100);
                  return (
                    <div className="h-3 w-full rounded-full overflow-hidden bg-[#050609] border border-[#1C2935] flex">
                      <div
                        className="h-full bg-[#00E5FF] transition-all duration-300"
                        style={{ width: `${myPct}%` }}
                      />
                      <div
                        className="h-full bg-[#FF3CAC] transition-all duration-300"
                        style={{ width: `${100 - myPct}%` }}
                      />
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* PHASE 2: DUAL READY ROOM */}
          {(activeBattle.status === 'accepted' || activeBattle.status === 'ready') && (
            <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[#F5F7FA]">
                    Both Players Must Confirm Readiness
                  </h2>
                  <p className="text-sm text-[#A3AFBF] mt-1">
                    A {rewardConfig.countdownSeconds}-second synchronized countdown starts the
                    moment both warriors click Ready. Duration: {Math.round(activeBattle.durationSeconds / 60)}{' '}
                    minutes.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busyKey === 'ready'}
                    onClick={() => void handleToggleReady(activeBattle, !battlePerspective.me.ready)}
                    className={`min-h-[44px] px-6 py-2.5 rounded-lg font-bold text-sm inline-flex items-center gap-2 transition ${
                      battlePerspective.me.ready
                        ? 'bg-[#A3FF12]/15 border border-[#A3FF12]/50 text-[#A3FF12] hover:bg-[#A3FF12]/25'
                        : 'bg-[#00E5FF] text-[#050609] hover:brightness-110'
                    }`}
                  >
                    {busyKey === 'ready' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>{battlePerspective.me.ready ? 'Ready Confirmed (Cancel)' : 'Confirm Ready'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void cancelRivalInvite(activeBattle.id)}
                    className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#111A24] border border-[#1C2935] text-[#A3AFBF] hover:text-[#FF5263] hover:border-[#FF5263]/50 text-sm font-medium inline-flex items-center gap-2"
                  >
                    <X className="w-4 h-4" />
                    <span>Leave Match</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-[#111A24] border border-[#1C2935] flex items-center justify-between">
                  <div>
                    <div className="text-xs text-[#687586]">Your Status</div>
                    <div className="font-semibold text-[#F5F7FA]">{battlePerspective.me.username}</div>
                  </div>
                  <span
                    className={`text-xs font-semibold px-3 py-1 rounded border ${
                      battlePerspective.me.ready
                        ? 'bg-[#A3FF12]/15 border-[#A3FF12]/50 text-[#A3FF12]'
                        : 'bg-[#FFB547]/15 border-[#FFB547]/40 text-[#FFB547]'
                    }`}
                  >
                    {battlePerspective.me.ready ? 'READY' : 'NOT READY'}
                  </span>
                </div>

                <div className="p-4 rounded-lg bg-[#111A24] border border-[#1C2935] flex items-center justify-between">
                  <div>
                    <div className="text-xs text-[#687586]">Opponent Status</div>
                    <div className="font-semibold text-[#F5F7FA]">{battlePerspective.opp.username}</div>
                  </div>
                  <span
                    className={`text-xs font-semibold px-3 py-1 rounded border ${
                      battlePerspective.opp.ready
                        ? 'bg-[#A3FF12]/15 border-[#A3FF12]/50 text-[#A3FF12]'
                        : 'bg-[#FFB547]/15 border-[#FFB547]/40 text-[#FFB547]'
                    }`}
                  >
                    {battlePerspective.opp.ready ? 'READY' : 'WAITING…'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* PHASE 4 & 5: ACTIVE EXERCISE PERFORMANCE ARENA */}
          {activeBattle.status === 'active' && (
            <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-5">
              {/* Left Column: Exercise Selection + Camera Pose / Self-Reported Logger */}
              <div className="space-y-5">
                <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[#F5F7FA] flex items-center gap-2">
                      <Activity className="w-5 h-5 text-[#00E5FF]" />
                      <span>Select Real-Life Exercise</span>
                    </h2>
                    <span className="text-xs text-[#FFB547] font-medium">
                      {currentRule.pointsPerRep} pts / rep
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {rules.map(rule => {
                      const active = selectedExercise === rule.id;
                      const doneReps = battlePerspective.me.exerciseCounts[rule.id] || 0;
                      return (
                        <button
                          key={rule.id}
                          type="button"
                          onClick={() => handleSelectExercise(rule.id)}
                          className={`min-h-[60px] p-3 rounded-lg text-left border transition ${
                            active
                              ? 'bg-[#15202B] border-[#00E5FF] text-[#F5F7FA]'
                              : 'bg-[#111A24] border-[#1C2935] text-[#A3AFBF] hover:border-[#00E5FF]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-sm">{rule.name}</span>
                            <span className="text-xs font-bold tabular-nums text-[#FFB547]">
                              +{rule.pointsPerRep}
                            </span>
                          </div>
                          <div className="flex items-center justify-between mt-1 text-[11px] text-[#687586]">
                            <span>{rule.cameraSupported ? 'Cam / Log' : 'Self-Log'}</span>
                            <span className="tabular-nums">{doneReps} done</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Camera Pose Verification Option */}
                  {currentRule.cameraSupported && (
                    <div className="rounded-lg bg-[#050609] border border-[#1C2935] p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-[#F5F7FA] flex items-center gap-2">
                            <Camera className="w-4 h-4 text-[#00E5FF]" />
                            <span>Live Camera Pose Verification ({currentRule.name})</span>
                          </div>
                          <p className="text-xs text-[#A3AFBF] mt-0.5">
                            Biomechanical tracking verifies and submits each real rep automatically.
                          </p>
                        </div>

                        {cameraActive ? (
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#FF5263]/15 border border-[#FF5263]/45 text-[#FF5263] text-sm font-medium inline-flex items-center gap-2"
                          >
                            <CameraOff className="w-4 h-4" />
                            <span>Stop Camera</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={cameraLoading}
                            onClick={() => void startCameraPose()}
                            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#00E5FF] hover:brightness-110 text-[#050609] text-sm font-bold inline-flex items-center gap-2"
                          >
                            {cameraLoading ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Camera className="w-4 h-4" />
                            )}
                            <span>Enable Camera Tracking</span>
                          </button>
                        )}
                      </div>

                      {cameraError && (
                        <div className="text-xs text-[#FF5263] bg-[#FF5263]/10 border border-[#FF5263]/35 rounded p-2.5">
                          {cameraError}
                        </div>
                      )}

                      <div className={cameraActive ? 'space-y-2' : 'hidden'}>
                        <div className="relative rounded-lg overflow-hidden bg-[#050609] aspect-video max-h-64 mx-auto border border-[#1C2935]">
                          <video ref={videoRef} playsInline muted className="hidden" />
                          <canvas ref={canvasRef} className="w-full h-full object-contain" />
                          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between px-3 py-1.5 rounded bg-[#050609]/85 text-xs text-[#F5F7FA]">
                            <span>{poseFeedback}</span>
                            <span className="tabular-nums text-[#A3FF12] font-semibold">
                              Cam Reps: {cameraDetectedReps} · {poseConfidence}%
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Honest Self-Reported Rep Submission (Rate-Limited Server-Side) */}
                  <div className="rounded-lg bg-[#050609] border border-[#1C2935] p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                      <div>
                        <div className="text-sm font-semibold text-[#F5F7FA]">
                          Log Completed {currentRule.name} Set
                        </div>
                        <div className="text-xs text-[#A3AFBF]">
                          Recorded honestly as <span className="text-[#FFB547]">Self-Reported</span>{' '}
                          · Server cadence &amp; max {currentRule.maxRepsPerMin}/min enforced
                        </div>
                      </div>
                      <span className="text-xs text-[#687586]">{currentRule.description}</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[1, 3, 5, 10]
                        .filter(n => n <= currentRule.maxRepsPerSubmission)
                        .map(count => (
                          <button
                            key={count}
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleLogSelfReportedSet(count)}
                            className="min-h-[48px] px-3 py-2.5 rounded-lg bg-[#111A24] hover:bg-[#15202B] border border-[#1C2935] hover:border-[#00E5FF] text-[#F5F7FA] font-semibold text-sm transition flex flex-col items-center justify-center"
                          >
                            <span>+{count} {count === 1 ? 'Rep' : 'Reps'}</span>
                            <span className="text-[11px] tabular-nums text-[#FFB547]">
                              +{count * currentRule.pointsPerRep} pts
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Live Opponent & Self Activity Feed + Forfeit */}
              <div className="space-y-4">
                <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-['Space_Grotesk'] text-base font-bold text-[#F5F7FA] flex items-center gap-2">
                      <Flame className="w-4 h-4 text-[#FFB547]" />
                      <span>Live Battle Feed</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowForfeitConfirm(true)}
                      className="min-h-[36px] px-3 py-1.5 rounded bg-[#111A24] border border-[#FF5263]/35 text-xs text-[#FF5263] hover:bg-[#FF5263]/15 inline-flex items-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Forfeit</span>
                    </button>
                  </div>

                  {activeEvents.length === 0 ? (
                    <div className="py-10 text-center text-sm text-[#687586]">
                      Perform your first reps to light up the battle ledger!
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                      {activeEvents.map(ev => {
                        const isMine = ev.userId === myId;
                        return (
                          <div
                            key={ev.id}
                            className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                              isMine
                                ? 'bg-[#15202B] border-[#00E5FF]/40'
                                : 'bg-[#111A24] border-[#FF3CAC]/30'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#F5F7FA] truncate">
                                {isMine ? 'You' : ev.username} · {ev.exerciseName}
                              </div>
                              <div className="text-[#A3AFBF] mt-0.5">
                                {ev.reps} reps ·{' '}
                                <span
                                  className={
                                    ev.verificationMode === 'camera_pose'
                                      ? 'text-[#A3FF12]'
                                      : 'text-[#FFB547]'
                                  }
                                >
                                  {ev.verificationMode === 'camera_pose'
                                    ? 'Camera Pose Verified'
                                    : 'Self-Reported'}
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-bold tabular-nums text-[#FFB547] text-sm">
                                +{ev.pointsAwarded} pts
                              </div>
                              <div className="text-[10px] text-[#687586] tabular-nums">
                                {new Date(ev.recordedAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  second: '2-digit',
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PHASE 7 & 8: WINNER ANNOUNCEMENT & REWARD SETTLEMENT */}
          {(activeBattle.status === 'completed' ||
            activeBattle.status === 'disconnected' ||
            activeBattle.status === 'cancelled') && (
            <div className="rounded-xl bg-[#0B1018] border border-[#FFB547]/45 p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#FFB547] font-semibold">
                    <Crown className="w-4 h-4" />
                    <span>Final Verdict</span>
                  </div>
                  <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[#F5F7FA]">
                    {activeBattle.status === 'cancelled'
                      ? 'Match Cancelled'
                      : activeBattle.isDraw
                      ? 'Honor Shared — Battle Draw!'
                      : activeBattle.winnerId === myId
                      ? 'Victory Claimed!'
                      : activeBattle.status === 'disconnected'
                      ? 'Battle Ended by Disconnect'
                      : `${battlePerspective.opp.username} Prevails`}
                  </h2>
                  <p className="text-sm text-[#A3AFBF]">
                    {activeBattle.cancelReason
                      ? activeBattle.cancelReason
                      : activeBattle.status === 'disconnected'
                      ? `${
                          activeBattle.disconnectUserId === myId
                            ? 'You disconnected during combat.'
                            : `${battlePerspective.opp.username} disconnected during combat.`
                        }`
                      : `Final Verified Score: ${battlePerspective.me.score} pts vs ${battlePerspective.opp.score} pts`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {activeBattle.status !== 'cancelled' && !battlePerspective.myClaim && (
                    <button
                      type="button"
                      disabled={busyKey === `claim:${activeBattle.id}`}
                      onClick={() => void handleClaimReward(activeBattle.id)}
                      className="min-h-[44px] px-6 py-2.5 rounded-lg bg-[#FFB547] text-[#050609] font-bold text-sm inline-flex items-center gap-2 hover:brightness-110 transition"
                    >
                      {busyKey === `claim:${activeBattle.id}` ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trophy className="w-4 h-4" />
                      )}
                      <span>Claim Battle Reward</span>
                    </button>
                  )}

                  {(battlePerspective.myClaim || claimedResultModal) && (
                    <div className="px-4 py-2.5 rounded-lg bg-[#A3FF12]/15 border border-[#A3FF12]/45 text-sm text-[#A3FF12] flex items-center gap-3">
                      <CheckCircle2 className="w-4 h-4 text-[#A3FF12]" />
                      <span className="tabular-nums font-semibold">
                        +{(battlePerspective.myClaim || claimedResultModal)!.xpEarned} XP · +
                        {(battlePerspective.myClaim || claimedResultModal)!.coinsEarned} Gold Claimed
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setDismissedBattleId(activeBattle.id);
                      void refreshRivalsState();
                    }}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#111A24] border border-[#1C2935] hover:border-[#00E5FF]/50 text-[#F5F7FA] text-sm font-medium hover:bg-[#15202B]"
                  >
                    Return to Lobby
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* =================================================================== */
        /* LOBBY: QUICK MATCH + CHALLENGE FRIEND + INVITES + RULES + HISTORY   */
        /* =================================================================== */
        <div className="space-y-6">
          {/* Incoming & Outgoing Invites */}
          {(incomingInvites.length > 0 || outgoingInvites.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {incomingInvites.map(inv => (
                <div
                  key={inv.id}
                  className="rounded-xl bg-[#0B1018] border border-[#FFB547]/45 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div>
                    <div className="text-xs uppercase tracking-wider text-[#FFB547] font-semibold">
                      Incoming 1v1 Battle Challenge
                    </div>
                    <div className="font-semibold text-[#F5F7FA] text-base mt-0.5">
                      {inv.player1.username}{' '}
                      <span className="text-xs text-[#A3AFBF]">
                        (Lv.{inv.player1.level} {inv.player1.characterClass})
                      </span>
                    </div>
                    <div className="text-xs text-[#687586] mt-0.5">
                      5-minute real-time exercise battle
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busyKey === `resp:${inv.id}`}
                      onClick={() => void handleRespondInvite(inv.id, 'accept')}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-[#A3FF12] hover:brightness-110 text-[#050609] text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `resp:${inv.id}`}
                      onClick={() => void handleRespondInvite(inv.id, 'decline')}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-[#111A24] border border-[#FF5263]/45 text-[#FF5263] text-sm font-medium inline-flex items-center gap-1.5"
                    >
                      <X className="w-4 h-4" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))}

              {outgoingInvites.map(inv => (
                <div
                  key={inv.id}
                  className="rounded-xl bg-[#0B1018] border border-[#00E5FF]/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div>
                    <div className="text-xs uppercase tracking-wider text-[#00E5FF] font-semibold">
                      Challenge Sent
                    </div>
                    <div className="font-semibold text-[#F5F7FA] text-base mt-0.5">
                      Waiting for {inv.player2.username}…
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void cancelRivalInvite(inv.id)}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#111A24] border border-[#1C2935] text-[#A3AFBF] hover:text-[#FF5263] text-sm font-medium"
                  >
                    Cancel Invite
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Matchmaking Entry Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Quick Match */}
            <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#00E5FF] font-semibold">
                  <Sparkles className="w-4 h-4 text-[#00E5FF]" />
                  <span>Live Matchmaking</span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[#F5F7FA]">Quick Match</h2>
                <p className="text-sm text-[#A3AFBF]">
                  5-minute 1v1 live duel against a real player. Highest rep score wins.
                </p>
              </div>

              {queueEntry && queueEntry.status === 'searching' ? (
                <div className="p-4 rounded-lg bg-[#111A24] border border-[#FFB547]/45 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Loader2 className="w-5 h-5 text-[#FFB547] animate-spin shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-[#F5F7FA]">
                        Searching for a real challenger…
                      </div>
                      <div className="text-xs text-[#A3AFBF]">
                        You will enter the Ready Room automatically when matched.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === 'cancel_qm'}
                    onClick={() => void handleCancelQuickMatch()}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#FF5263]/15 border border-[#FF5263]/45 text-[#FF5263] text-sm font-medium"
                  >
                    Cancel Search
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busyKey === 'quick_match'}
                  onClick={() => void handleQuickMatch()}
                  className="min-h-[48px] w-full px-5 py-3 rounded-lg bg-[#00E5FF] hover:brightness-110 text-[#050609] font-bold text-base inline-flex items-center justify-center gap-2 transition"
                >
                  {busyKey === 'quick_match' ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Swords className="w-5 h-5 text-[#050609]" />
                  )}
                  <span>Find Quick Match</span>
                </button>
              )}
            </div>

            {/* 2. Challenge Friend */}
            <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#FFB547] font-semibold">
                    <Users className="w-4 h-4" />
                    <span>Direct Duel</span>
                  </div>
                  <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[#F5F7FA]">Challenge Friend</h2>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#687586] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={friendSearch}
                    onChange={e => setFriendSearch(e.target.value)}
                    placeholder="Filter players…"
                    className="pl-9 pr-3 py-2 rounded-lg bg-[#111A24] border border-[#1C2935] text-sm text-[#F5F7FA] placeholder:text-[#687586] focus:outline-none focus:border-[#00E5FF]"
                  />
                </div>
              </div>

              {realPlayers.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#687586] rounded-lg bg-[#111A24] border border-[#1C2935]">
                  No other registered friends or players matched your filter yet. Add friends in
                  Social or use Quick Match!
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {realPlayers.map(p => (
                    <div
                      key={p.userId}
                      className="p-3 rounded-lg bg-[#111A24] border border-[#1C2935] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#F5F7FA] truncate">
                            {p.username}
                          </span>
                          {p.isFriend && (
                            <span className="text-[11px] text-[#A3FF12] inline-flex items-center gap-1">
                              <UserCheck className="w-3 h-3" />
                              Friend
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#687586]">
                          Lv.{p.level} {p.characterClass} ·{' '}
                          <span className="tabular-nums">
                            {p.wins}W-{p.losses}L
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyKey === `challenge:${p.userId}`}
                          onClick={() => void handleChallengeFriend(p.userId, p.username)}
                          className="min-h-[44px] px-4 py-2 rounded-lg bg-[#00E5FF] hover:brightness-110 text-[#050609] text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Swords className="w-3.5 h-3.5 text-[#050609]" />
                          <span>Challenge</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void blockRivalUser(p.userId)}
                          title="Block challenges from this player"
                          className="min-h-[44px] px-2.5 py-2 rounded-lg bg-[#15202B] border border-[#1C2935] text-[#687586] hover:text-[#FF5263]"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Rules, Rewards & Match History Toggles */}
          <div className="space-y-3">
            <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-4">
              <button
                type="button"
                onClick={() => setShowRulesRewards(v => !v)}
                aria-expanded={showRulesRewards}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span className="font-['Space_Grotesk'] text-sm font-bold text-[#F5F7FA] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#00E5FF]" />
                  <span>Exercises, Points &amp; Battle Rewards ({Math.round(rewardConfig.defaultDurationSeconds / 60)} min)</span>
                </span>
                <span className="text-xs font-semibold text-[#00E5FF]">
                  {showRulesRewards ? 'Hide' : 'Show'}
                </span>
              </button>

              {showRulesRewards && (
                <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_0.7fr] gap-5 mt-4 pt-4 border-t border-[#1C2935]">
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {rules.map(rule => (
                        <div
                          key={rule.id}
                          className="p-3 rounded-lg bg-[#111A24] border border-[#1C2935] space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-[#F5F7FA]">{rule.name}</span>
                            <span className="text-xs font-bold tabular-nums text-[#FFB547]">
                              {rule.pointsPerRep} pt{rule.pointsPerRep > 1 ? 's' : ''}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#687586]">
                            {rule.cameraSupported ? 'Camera + Self-Log' : 'Self-Log'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#111A24] border border-[#A3FF12]/30">
                      <span className="font-semibold text-[#A3FF12]">Winner</span>
                      <span className="tabular-nums text-[#F5F7FA] font-semibold">
                        {rewardConfig.winner.xp} XP · {rewardConfig.winner.coins} Gold
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#111A24] border border-[#FFB547]/30">
                      <span className="font-semibold text-[#FFB547]">Draw</span>
                      <span className="tabular-nums text-[#F5F7FA] font-semibold">
                        {rewardConfig.draw.xp} XP · {rewardConfig.draw.coins} Gold
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#111A24] border border-[#1C2935]">
                      <span className="font-semibold text-[#A3AFBF]">Participant (Loss)</span>
                      <span className="tabular-nums text-[#F5F7FA] font-semibold">
                        {rewardConfig.loser.xp} XP · {rewardConfig.loser.coins} Gold
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-4">
              <button
                type="button"
                onClick={() => setShowMatchHistory(v => !v)}
                aria-expanded={showMatchHistory}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span className="font-['Space_Grotesk'] text-sm font-bold text-[#F5F7FA] flex items-center gap-2">
                  <History className="w-4 h-4 text-[#00E5FF]" />
                  <span>Match History ({history.length})</span>
                </span>
                <span className="text-xs font-semibold text-[#00E5FF]">
                  {showMatchHistory ? 'Hide' : 'Show'}
                </span>
              </button>

              {showMatchHistory && (
                <div className="mt-4 pt-3 border-t border-[#1C2935]">
                  {history.length === 0 ? (
                    <div className="py-6 text-center text-sm text-[#687586]">
                      Complete a 1v1 duel to log history.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#1C2935] text-xs uppercase tracking-wider text-[#687586]">
                            <th className="py-2.5 pr-4">Opponent</th>
                            <th className="py-2.5 pr-4">Date</th>
                            <th className="py-2.5 pr-4">Duration</th>
                            <th className="py-2.5 pr-4">Your Score</th>
                            <th className="py-2.5 pr-4">Opponent Score</th>
                            <th className="py-2.5 pr-4">Result</th>
                            <th className="py-2.5">XP Earned</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1C2935]">
                          {history.map(item => (
                            <tr key={item.battleId} className="text-[#F5F7FA]">
                              <td className="py-3 pr-4 font-medium text-[#F5F7FA]">
                                {item.opponentName}
                              </td>
                              <td className="py-3 pr-4 text-xs text-[#687586] tabular-nums">
                                {new Date(item.date).toLocaleDateString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </td>
                              <td className="py-3 pr-4 text-xs tabular-nums text-[#A3AFBF]">
                                {formatMmSs(item.durationSeconds)}
                              </td>
                              <td className="py-3 pr-4 font-semibold tabular-nums text-[#00E5FF]">
                                {item.playerScore}
                              </td>
                              <td className="py-3 pr-4 font-semibold tabular-nums text-[#FF3CAC]">
                                {item.opponentScore}
                              </td>
                              <td className="py-3 pr-4">
                                <span
                                  className={`text-xs font-semibold uppercase ${
                                    item.result === 'win'
                                      ? 'text-[#A3FF12]'
                                      : item.result === 'draw'
                                      ? 'text-[#FFB547]'
                                      : item.result === 'loss'
                                      ? 'text-[#FF5263]'
                                      : 'text-[#687586]'
                                  }`}
                                >
                                  {item.result}
                                </span>
                              </td>
                              <td className="py-3 tabular-nums">
                                {item.rewardClaimed ? (
                                  <span className="text-[#F5F7FA] font-medium">
                                    {item.xpEarned} XP
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleClaimReward(item.battleId)}
                                    className="px-3 py-1 rounded bg-[#FFB547] text-[#050609] text-xs font-bold hover:brightness-110"
                                  >
                                    Claim XP
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Forfeit Confirmation Modal */}
      {showForfeitConfirm && activeBattle && (
        <div className="fixed inset-0 z-50 bg-[#050609]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-xl bg-[#0B1018] border border-[#FF5263]/45 p-6 space-y-4">
            <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[#F5F7FA]">
              Forfeit Active 1v1 Battle?
            </h3>
            <p className="text-sm text-[#A3AFBF]">
              Disconnecting during an active battle awards victory to{' '}
              <span className="font-semibold text-[#F5F7FA]">
                {battlePerspective?.opp.username}
              </span>{' '}
              and forfeits battle XP &amp; Gold.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowForfeitConfirm(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#111A24] border border-[#1C2935] text-[#F5F7FA] text-sm font-medium"
              >
                Keep Fighting
              </button>
              <button
                type="button"
                disabled={busyKey === 'forfeit'}
                onClick={() => void handleConfirmForfeit()}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#FF5263] text-[#050609] font-bold text-sm"
              >
                Confirm Forfeit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
