import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CharacterAppearance,
  HumanAnimationState,
  HumanAvatarConfig,
  PlayableHeroId,
} from '../../types/game';
import { resolveHumanAvatarConfig } from '../../data/humanCharacterData';
import { buildHumanCharacter3D, type HumanCharacter3DInstance } from './humanCharacter3d';
import { Character2DAvatar } from '../Character/Character2DAvatar';

export type CharacterCameraPreset = 'front' | 'three_quarter' | 'back' | 'headshot';

export interface Character3DViewerProps {
  config?: HumanAvatarConfig;
  appearance?: CharacterAppearance | null;
  heroId?: PlayableHeroId | string | null;
  characterClass?: string | null;
  animation?: HumanAnimationState;
  onAnimationChange?: (next: HumanAnimationState) => void;
  showAnimationBar?: boolean;
  showCameraPresets?: boolean;
  enableZoom?: boolean;
  autoRotate?: boolean;
  initialPreset?: CharacterCameraPreset;
  heightClassName?: string;
  className?: string;
  accentHex?: string;
}

const CAMERA_PRESETS: Record<
  CharacterCameraPreset,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { label: 'Front', pos: [0, 1.08, 2.75], target: [0, 0.94, 0] },
  three_quarter: { label: '3/4', pos: [1.55, 1.18, 2.25], target: [0, 0.94, 0] },
  back: { label: 'Back', pos: [0, 1.12, -2.75], target: [0, 0.94, 0] },
  headshot: { label: 'Face', pos: [0.18, 1.56, 1.08], target: [0, 1.48, 0] },
};

const ANIMATION_OPTIONS: Array<{ id: HumanAnimationState; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'stand', label: 'Stand' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'workout', label: 'Train' },
  { id: 'victory', label: 'Victory' },
];

export const Character3DViewer: React.FC<Character3DViewerProps> = ({
  config,
  appearance,
  heroId,
  characterClass,
  animation: controlledAnimation,
  onAnimationChange,
  showAnimationBar = true,
  showCameraPresets = true,
  enableZoom = false,
  autoRotate = false,
  initialPreset = 'three_quarter',
  heightClassName = 'h-[420px] sm:h-[480px]',
  className = '',
  accentHex,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const characterRef = useRef<HumanCharacter3DInstance | null>(null);
  const cameraGoalPosRef = useRef<THREE.Vector3 | null>(null);
  const cameraGoalTargetRef = useRef<THREE.Vector3 | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [internalAnim, setInternalAnim] = useState<HumanAnimationState>('idle');
  const [activePreset, setActivePreset] = useState<CharacterCameraPreset>(initialPreset);

  const activeAnim = controlledAnimation ?? internalAnim;
  const resolvedConfig = useMemo(
    () => config || resolveHumanAvatarConfig(appearance, heroId, characterClass),
    [config, appearance, heroId, characterClass]
  );

  const resolvedAccent = accentHex || resolvedConfig.accentHex || '#00E5FF';

  // Keep config and animation refs synced without tearing down the WebGL context
  const initialConfigRef = useRef(resolvedConfig);
  const initialAnimRef = useRef(activeAnim);
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  useEffect(() => {
    if (characterRef.current) {
      characterRef.current.updateConfig(resolvedConfig);
    }
  }, [resolvedConfig]);

  useEffect(() => {
    if (characterRef.current) {
      characterRef.current.setAnimation(activeAnim);
    }
  }, [activeAnim]);

  const applyCameraPreset = (presetKey: CharacterCameraPreset) => {
    setActivePreset(presetKey);
    const p = CAMERA_PRESETS[presetKey];
    if (!cameraGoalPosRef.current) cameraGoalPosRef.current = new THREE.Vector3();
    if (!cameraGoalTargetRef.current) cameraGoalTargetRef.current = new THREE.Vector3();
    cameraGoalPosRef.current.set(p.pos[0], p.pos[1], p.pos[2]);
    cameraGoalTargetRef.current.set(p.target[0], p.target[1], p.target[2]);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let controls: OrbitControls | null = null;
    let pmrem: THREE.PMREMGenerator | null = null;
    let roomEnv: THREE.Scene | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    let human: HumanCharacter3DInstance | null = null;
    let rafId = 0;
    let timerId = 0;
    let disposed = false;

    try {
      const width = Math.max(240, container.clientWidth || 400);
      const height = Math.max(260, container.clientHeight || 420);

      // Detect software WebGL renderer before creating context
      let isSoftwareGl = false;
      try {
        const probe = document.createElement('canvas');
        const gl =
          (probe.getContext('webgl2') as WebGLRenderingContext | null) ||
          (probe.getContext('webgl') as WebGLRenderingContext | null);
        if (!gl) {
          setWebglFailed(true);
          return;
        }
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
        isSoftwareGl = /SwiftShader|llvmpipe|Mesa|ANGLE.*SwiftShader/i.test(rendererStr);
      } catch {
        setWebglFailed(true);
        return;
      }

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.25 : 2));
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      if (!isSoftwareGl) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }

      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'pan-y';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#050609');

      // Studio environment IBL for realistic skin & clothing reflections
      pmrem = new THREE.PMREMGenerator(renderer);
      roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.58;

      camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
      const startPreset = CAMERA_PRESETS[initialPreset] || CAMERA_PRESETS.three_quarter;
      camera.position.set(startPreset.pos[0], startPreset.pos[1], startPreset.pos[2]);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(startPreset.target[0], startPreset.target[1], startPreset.target[2]);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.enableZoom = enableZoom;
      controls.minDistance = 0.9;
      controls.maxDistance = 4.5;
      controls.minPolarAngle = Math.PI * 0.18;
      controls.maxPolarAngle = Math.PI * 0.56;
      controls.update();

      const onUserDragStart = () => {
        cameraGoalPosRef.current = null;
        cameraGoalTargetRef.current = null;
      };
      controls.addEventListener('start', onUserDragStart);

      // Clean 3-Point Black Neon Studio Lighting
      const hemi = new THREE.HemisphereLight(0xd9e8ff, 0x0b1018, 0.72);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff1e2, 2.25);
      keyLight.position.set(2.4, 3.2, 2.8);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.bias = -0.0005;
      }
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xa4d7ff, 0.9);
      fillLight.position.set(-2.6, 1.8, 1.6);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(new THREE.Color(resolvedAccent), 1.65);
      rimLight.position.set(-1.4, 2.4, -2.8);
      scene.add(rimLight);

      // Minimalist Matte Studio Pedestal Disc
      const pedestalGeo = new THREE.CylinderGeometry(0.68, 0.74, 0.05, 48);
      const pedestalMat = new THREE.MeshStandardMaterial({
        color: '#0B1018',
        roughness: 0.48,
        metalness: 0.38,
      });
      const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
      pedestal.position.y = -0.025;
      pedestal.receiveShadow = true;
      scene.add(pedestal);

      const rimRingGeo = new THREE.TorusGeometry(0.685, 0.007, 8, 64);
      const rimRingMat = new THREE.MeshBasicMaterial({
        color: resolvedAccent,
        transparent: true,
        opacity: 0.55,
      });
      const rimRing = new THREE.Mesh(rimRingGeo, rimRingMat);
      rimRing.rotation.x = Math.PI / 2;
      rimRing.position.y = 0.001;
      scene.add(rimRing);

      // Build human avatar
      human = buildHumanCharacter3D(initialConfigRef.current);
      human.setAnimation(initialAnimRef.current);
      scene.add(human.root);
      characterRef.current = human;

      const resizeObserver = new ResizeObserver(() => {
        if (!container || !renderer || !camera) return;
        const w = Math.max(240, container.clientWidth);
        const h = Math.max(260, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      let lastTime = performance.now();
      const startTime = lastTime;

      const renderFrame = () => {
        if (disposed || !renderer || !scene || !camera || !controls || !human) return;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        const elapsed = (now - startTime) / 1000;
        lastTime = now;

        if (cameraGoalPosRef.current && cameraGoalTargetRef.current) {
          camera.position.lerp(cameraGoalPosRef.current, Math.min(1, dt * 6.5));
          controls.target.lerp(cameraGoalTargetRef.current, Math.min(1, dt * 6.5));
          if (camera.position.distanceTo(cameraGoalPosRef.current) < 0.02) {
            cameraGoalPosRef.current = null;
            cameraGoalTargetRef.current = null;
          }
        }

        controls.autoRotate = autoRotateRef.current && !cameraGoalPosRef.current;
        controls.autoRotateSpeed = 0.85;
        controls.update();

        human.update(dt, elapsed);
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          timerId = window.setTimeout(renderFrame, 48);
        } else {
          rafId = window.requestAnimationFrame(renderFrame);
        }
      };

      renderFrame();

      return () => {
        disposed = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
        resizeObserver.disconnect();
        controls?.removeEventListener('start', onUserDragStart);
        controls?.dispose();
        human?.dispose();
        characterRef.current = null;
        pedestalGeo.dispose();
        pedestalMat.dispose();
        rimRingGeo.dispose();
        rimRingMat.dispose();
        envTarget?.dispose();
        if (roomEnv && typeof (roomEnv as any).dispose === 'function') {
          (roomEnv as any).dispose();
        }
        pmrem?.dispose();
        renderer?.dispose();
        if (renderer?.domElement && renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    } catch {
      setWebglFailed(true);
      return;
    }
  }, [enableZoom, initialPreset, resolvedAccent]);

  const handleSelectAnim = (next: HumanAnimationState) => {
    setInternalAnim(next);
    onAnimationChange?.(next);
  };

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border border-[#1C2935] bg-[#050609] select-none ${heightClassName} ${className}`}
    >
      {/* Subtle non-overlapping studio radial highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 42%, ${resolvedAccent}18 0%, transparent 62%)`,
        }}
      />

      {webglFailed ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 gap-3">
          <Character2DAvatar
            heroId={heroId}
            characterClass={characterClass}
            humanConfig={resolvedConfig}
            appearance={appearance}
            size="xl"
            showBanner={false}
          />
          <span className="text-[11px] font-mono text-[#A3AFBF]">
            Studio 2D Fallback Active
          </span>
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Camera Presets Bar (top-left, solid Black Neon surface — no backdrop-filter over WebGL) */}
      {showCameraPresets && !webglFailed && (
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1 p-1 rounded-xl bg-[#0B1018]/95 border border-[#1C2935]">
          {(Object.keys(CAMERA_PRESETS) as CharacterCameraPreset[]).map(key => {
            const active = activePreset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => applyCameraPreset(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#00E5FF] text-[#050609]'
                    : 'text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-[#111A24]'
                }`}
              >
                {CAMERA_PRESETS[key].label}
              </button>
            );
          })}
        </div>
      )}

      {/* Animation Controls (bottom-center) */}
      {showAnimationBar && !webglFailed && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 p-1 rounded-xl bg-[#0B1018]/95 border border-[#1C2935] max-w-[94%] overflow-x-auto">
          {ANIMATION_OPTIONS.map(opt => {
            const active = activeAnim === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectAnim(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#00E5FF] text-[#050609]'
                    : 'text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-[#111A24]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
