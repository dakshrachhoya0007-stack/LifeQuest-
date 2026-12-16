import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { startLiveMotionSessionServer } from '../../services/unifiedBackendService';
import {
  AetherMotionEngine,
  analyzeFrameLighting,
  MOTION_EXERCISE_LABELS,
  POSE_SKELETON_CONNECTIONS,
  PoseLandmark,
  SupportedMotionExercise,
  VerifiedRepEvent,
} from '../../utils/aetherMotionEngine';
import { ARENA_EXERCISE_TEMPLATES } from '../../data/battleData';
import type { ArenaExerciseTemplate } from '../../types/game';

interface BattleLiveCameraModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  lockedExerciseId?: ArenaExerciseTemplate['id'];
  maxDurationSeconds?: number;
  onClose: () => void;
  onSubmitVerified: (telemetry: {
    exerciseType: ArenaExerciseTemplate['id'];
    repCount: number;
    durationSec: number;
    trackedFrames: number;
    confidence: number;
    liveSessionToken: string;
    repEvents: VerifiedRepEvent[];
  }) => Promise<void>;
}

export const BattleLiveCameraModal: React.FC<BattleLiveCameraModalProps> = ({
  isOpen,
  title,
  subtitle,
  lockedExerciseId,
  maxDurationSeconds = 300,
  onClose,
  onSubmitVerified,
}) => {
  const [exerciseId, setExerciseId] = useState<ArenaExerciseTemplate['id']>(
    lockedExerciseId || 'squat'
  );
  const [cameraActive, setCameraActive] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repCount, setRepCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [trackedFrames, setTrackedFrames] = useState(0);
  const [confidence, setConfidence] = useState(0);
  const [guidance, setGuidance] = useState(
    'Start live camera verification to track repetitions with pose landmarks.'
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseRef = useRef<PoseLandmarker | null>(null);
  const engineRef = useRef<AetherMotionEngine | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const sessionTokenRef = useRef<string>('');
  const trackedFramesRef = useRef(0);
  const repCountRef = useRef(0);
  const confidenceRef = useRef(0);
  const repEventsRef = useRef<VerifiedRepEvent[]>([]);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (lockedExerciseId) {
      setExerciseId(lockedExerciseId);
    }
  }, [lockedExerciseId]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setError(null);
      setRepCount(0);
      setElapsedSec(0);
      setTrackedFrames(0);
      setConfidence(0);
      repEventsRef.current = [];
      sessionTokenRef.current = '';
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  const startLiveSession = async () => {
    setError(null);
    setModelLoading(true);
    try {
      const localUid =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('lifequest_local_active_user_v1') || undefined
          : undefined;
      const sessionRes = await startLiveMotionSessionServer(localUid, exerciseId);
      if (!sessionRes.ok || !sessionRes.data?.liveSessionToken) {
        throw new Error(sessionRes.error || 'Unable to start verified battle camera session.');
      }
      sessionTokenRef.current = sessionRes.data.liveSessionToken;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;

      if (!poseRef.current) {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
        );
        poseRef.current = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        });
      }

      engineRef.current = new AetherMotionEngine({
        targetExercise: exerciseId as SupportedMotionExercise,
      });
      trackedFramesRef.current = 0;
      repCountRef.current = 0;
      repEventsRef.current = [];
      startedAtRef.current = Date.now();
      setRepCount(0);
      setTrackedFrames(0);
      setElapsedSec(0);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraActive(true);
      setGuidance(`Performing ${MOTION_EXERCISE_LABELS[exerciseId] || exerciseId} — full body visible.`);

      timerRef.current = window.setInterval(() => {
        const sec = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
        setElapsedSec(sec);
      }, 500);

      let lastVideoTime = -1;
      const renderLoop = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const pose = poseRef.current;
        const engine = engineRef.current;
        if (!video || !canvas || !pose || !engine || !streamRef.current) return;

        if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 480;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(-1, 1);
            ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
            ctx.restore();

            let lightingQuality: 'good' | 'dim' | 'bright' = 'good';
            if (lightCanvasRef.current) {
              const lc = lightCanvasRef.current;
              const lctx = lc.getContext('2d', { willReadFrequently: true });
              if (lctx) {
                lctx.drawImage(video, 0, 0, lc.width, lc.height);
                const img = lctx.getImageData(0, 0, lc.width, lc.height);
                const luma = new Uint8Array(lc.width * lc.height);
                for (let p = 0, q = 0; p < luma.length; p++, q += 4) {
                  luma[p] = Math.round(
                    0.299 * img.data[q] + 0.587 * img.data[q + 1] + 0.114 * img.data[q + 2]
                  );
                }
                lightingQuality = analyzeFrameLighting(luma).lightingQuality;
              }
            }

            const result = pose.detectForVideo(video, performance.now());
            const landmarks = (result.landmarks?.[0] || []) as PoseLandmark[];
            if (landmarks.length >= 29) {
              trackedFramesRef.current += 1;
              if (trackedFramesRef.current % 4 === 0) {
                setTrackedFrames(trackedFramesRef.current);
              }

              const prevReps = engine.getSnapshot().repEvents.length;
              const out = engine.processPoseFrame(landmarks, performance.now(), {
                lightingQuality,
              });
              const evs = out.repEvents;
              repEventsRef.current = evs;
              if (evs.length !== prevReps || evs.length !== repCountRef.current) {
                repCountRef.current = evs.length;
                setRepCount(evs.length);
              }
              confidenceRef.current = out.confidence;
              setConfidence(out.confidence);
              const nextGuidance = out.positioningGuidance || out.feedback;
              if (nextGuidance) setGuidance(nextGuidance);

              // Draw crisp neon skeleton
              ctx.strokeStyle = '#00E5FF';
              ctx.lineWidth = 2.5;
              for (const [a, b] of POSE_SKELETON_CONNECTIONS) {
                const pa = landmarks[a];
                const pb = landmarks[b];
                if (!pa || !pb || (pa.visibility ?? 0) < 0.35 || (pb.visibility ?? 0) < 0.35) continue;
                ctx.beginPath();
                ctx.moveTo((1 - pa.x) * canvas.width, pa.y * canvas.height);
                ctx.lineTo((1 - pb.x) * canvas.width, pb.y * canvas.height);
                ctx.stroke();
              }
            } else {
              setGuidance('Step fully inside the frame so shoulders and hips are clearly tracked.');
            }
          }
        }
        rafRef.current = requestAnimationFrame(renderLoop);
      };
      rafRef.current = requestAnimationFrame(renderLoop);
    } catch (err: any) {
      stopCamera();
      setError(err?.message || 'Failed to launch verified camera tracking.');
    } finally {
      setModelLoading(false);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (!sessionTokenRef.current) {
      setError('Start a verified live camera session first.');
      return;
    }
    if (repEventsRef.current.length === 0) {
      setError('Complete at least 1 camera-verified repetition before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const durationSec = Math.max(
        5,
        Math.min(maxDurationSeconds, Math.round((Date.now() - startedAtRef.current) / 1000))
      );
      stopCamera();
      await onSubmitVerified({
        exerciseType: exerciseId,
        repCount: repEventsRef.current.length,
        durationSec,
        trackedFrames: trackedFramesRef.current,
        confidence: confidenceRef.current,
        liveSessionToken: sessionTokenRef.current,
        repEvents: repEventsRef.current,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Submission failed verification.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const activeTemplate =
    ARENA_EXERCISE_TEMPLATES.find(e => e.id === exerciseId) || ARENA_EXERCISE_TEMPLATES[0];

  return (
    <div className="fixed inset-0 z-50 bg-[#050609]/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-[#0B1018] border border-[#1C2935] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-[#1C2935] flex items-center justify-between gap-3">
          <div>
            <h3 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#00E5FF]" />
              {title}
            </h3>
            {subtitle && <p className="text-xs text-[#A3AFBF] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#111A24] border border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
            aria-label="Close live verification modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {!lockedExerciseId && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ARENA_EXERCISE_TEMPLATES.map(ex => (
                <button
                  key={ex.id}
                  type="button"
                  disabled={cameraActive}
                  onClick={() => setExerciseId(ex.id)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    exerciseId === ex.id
                      ? 'bg-[#15202B] border-[#00E5FF] text-[#F5F7FA]'
                      : 'bg-[#111A24] border-[#1C2935] text-[#A3AFBF] hover:border-[#00E5FF]/50'
                  } ${cameraActive ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <span className="block text-xs font-bold">{ex.name}</span>
                  <span className="block text-[11px] font-mono text-[#00E5FF] tabular-nums">
                    {ex.pointsPerRep} pts/rep
                  </span>
                </button>
              ))}
            </div>
          )}

          {lockedExerciseId && (
            <div className="px-4 py-3 rounded-xl bg-[#111A24] border border-[#00E5FF]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-[#A3AFBF]">Locked Match Exercise: </span>
                <strong className="text-[#F5F7FA]">{activeTemplate.name}</strong>
              </div>
              <span className="font-mono text-[#A3FF12] tabular-nums">
                {activeTemplate.pointsPerRep} pts / verified rep · Max {maxDurationSeconds}s
              </span>
            </div>
          )}

          {/* Camera Canvas Viewport */}
          <div className="relative rounded-2xl bg-[#050609] border border-[#1C2935] aspect-video overflow-hidden flex items-center justify-center">
            <video ref={videoRef} playsInline muted className="hidden" />
            <canvas ref={lightCanvasRef} width={64} height={48} className="hidden" />
            <canvas
              ref={canvasRef}
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            {!cameraActive && (
              <div className="p-6 text-center max-w-md space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#111A24] border border-[#1C2935] flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-[#00E5FF]" />
                </div>
                <p className="text-sm font-semibold text-[#F5F7FA]">
                  Server-Validated Live Pose Scoring
                </p>
                <p className="text-xs text-[#A3AFBF]">
                  Every repetition is validated via live landmark geometry and server telemetry.
                  No points are awarded without active motion tracking.
                </p>
                <button
                  type="button"
                  disabled={modelLoading}
                  onClick={startLiveSession}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00E5FF] text-[#050609] font-bold text-xs uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                >
                  {modelLoading ? 'Initializing Pose Landmarker...' : 'Activate Camera Tracking'}
                </button>
              </div>
            )}

            {cameraActive && (
              <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2 pointer-events-none">
                <div className="px-3 py-1.5 rounded-lg bg-[#050609]/85 border border-[#1C2935] flex items-center gap-3 text-xs font-mono tabular-nums">
                  <span className="text-[#A3FF12] font-bold">{repCount} REPS</span>
                  <span className="text-[#687586]">·</span>
                  <span className="text-[#00E5FF] flex items-center gap-1">
                    <Timer className="w-3.5 h-3.5" />
                    {elapsedSec}s
                  </span>
                  <span className="text-[#687586]">·</span>
                  <span className="text-[#A3AFBF]">{trackedFrames} frames</span>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#050609]/85 border border-[#00E5FF]/40 text-[11px] font-mono text-[#00E5FF] tabular-nums">
                  Conf {confidence}%
                </span>
              </div>
            )}
          </div>

          <p className="text-xs text-[#A3AFBF] px-1">{guidance}</p>

          {error && (
            <div className="p-3 rounded-xl bg-[#FF5263]/10 border border-[#FF5263]/40 text-xs text-[#FF5263] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#111A24] border border-[#1C2935] text-xs font-semibold text-[#A3AFBF] hover:text-[#F5F7FA] flex items-center gap-2 cursor-pointer"
              >
                <CameraOff className="w-4 h-4" />
                Stop Camera
              </button>
            ) : (
              <span className="text-xs text-[#687586] font-mono">
                Zero manual rep entry allowed
              </span>
            )}

            <button
              type="button"
              disabled={!cameraActive || repCount < 1 || submitting}
              onClick={handleSubmit}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#A3FF12] text-[#050609] font-bold text-xs uppercase tracking-wider flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Verifying on Server...' : `Submit ${repCount} Verified Reps`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
