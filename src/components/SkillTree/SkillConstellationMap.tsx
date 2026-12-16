import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CONSTELLATION_BRANCHES,
  CONSTELLATION_BRANCH_MAP,
  CONSTELLATION_CONNECTIONS,
  CONSTELLATION_MAP_HEIGHT,
  CONSTELLATION_MAP_WIDTH,
  CONSTELLATION_NEXUS_CENTER,
  CONSTELLATION_NODES,
  CONSTELLATION_NODE_MAP,
  evaluateConstellationNode,
} from '../../data/constellationSkillTree';
import type {
  ConstellationBranchId,
  ConstellationNodeDefinition,
  ConstellationProgressSummary,
  PlayerAttributeProgress,
  SkillAttributeId,
} from '../../types/game';
import {
  BRANCH_EMBLEM_IMAGE_PATHS,
  CELESTIAL_BACKDROP_IMAGE_PATH,
  ConstellationGlyphIcon,
} from './ConstellationGlyphs';
import { GoldenWorldTreeEmblem } from '../Brand/GoldenWorldTreeEmblem';
import {
  Compass,
  Crown,
  Lock,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface SkillConstellationMapProps {
  constellation: ConstellationProgressSummary;
  attributes: Record<SkillAttributeId, PlayerAttributeProgress>;
  selectedNodeId: string | null;
  justActivatedNodeId: string | null;
  soundMuted: boolean;
  onToggleSound: () => void;
  onSelectNode: (nodeId: string) => void;
  focusTargetRef?: React.MutableRefObject<((nodeId: string) => void) | null>;
}

interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

const MIN_ZOOM = 0.42;
const MAX_ZOOM = 1.75;
const DRAG_THRESHOLD_PX = 6;

const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

export const SkillConstellationMap: React.FC<SkillConstellationMapProps> = ({
  constellation,
  attributes,
  selectedNodeId,
  justActivatedNodeId,
  soundMuted,
  onToggleSound,
  onSelectNode,
  focusTargetRef,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [camera, setCamera] = useState<CameraState>({ x: 0, y: 0, zoom: 0.68 });
  const [isAnimatingCamera, setIsAnimatingCamera] = useState<boolean>(false);
  const [activeRegion, setActiveRegion] = useState<'cosmos' | ConstellationBranchId>('cosmos');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);
  const [backdropFailed, setBackdropFailed] = useState<boolean>(false);

  // Unified pointer tracking for mouse drag, single touch pan, and two-finger pinch zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{
    camX: number;
    camY: number;
    pointerX: number;
    pointerY: number;
    movedPx: number;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    camX: number;
    camY: number;
    midX: number;
    midY: number;
  } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  // Respect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const centerCameraOnPoint = useCallback(
    (worldX: number, worldY: number, targetZoom: number, animate = true) => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const z = clampZoom(targetZoom);
      const nextX = rect.width / 2 - worldX * z;
      const nextY = rect.height / 2 - worldY * z;
      if (animate && !prefersReducedMotion) {
        setIsAnimatingCamera(true);
      } else {
        setIsAnimatingCamera(false);
      }
      setCamera({ x: nextX, y: nextY, zoom: z });
    },
    [prefersReducedMotion]
  );

  // Fit cosmos cleanly on initial mount
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const fitZoom = clampZoom(
      Math.min(rect.width / CONSTELLATION_MAP_WIDTH, rect.height / CONSTELLATION_MAP_HEIGHT) * 1.12
    );
    centerCameraOnPoint(
      CONSTELLATION_NEXUS_CENTER.x,
      CONSTELLATION_NEXUS_CENTER.y,
      Math.max(0.46, fitZoom),
      false
    );
  }, [centerCameraOnPoint]);

  // Expose focusNode callback cleanly for prerequisite jumping
  useEffect(() => {
    if (!focusTargetRef) return;
    focusTargetRef.current = (nodeId: string) => {
      const node = CONSTELLATION_NODE_MAP[nodeId];
      if (!node) return;
      setActiveRegion(node.branchId);
      centerCameraOnPoint(node.x, node.y, Math.max(camera.zoom, 0.96), true);
    };
  }, [focusTargetRef, centerCameraOnPoint, camera.zoom]);

  const handleResetCamera = useCallback(() => {
    setActiveRegion('cosmos');
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const fitZoom = clampZoom(
      Math.min(rect.width / CONSTELLATION_MAP_WIDTH, rect.height / CONSTELLATION_MAP_HEIGHT) * 1.08
    );
    centerCameraOnPoint(
      CONSTELLATION_NEXUS_CENTER.x,
      CONSTELLATION_NEXUS_CENTER.y,
      Math.max(0.46, fitZoom),
      true
    );
  }, [centerCameraOnPoint]);

  const handleFocusBranch = useCallback(
    (branchId: ConstellationBranchId) => {
      const meta = CONSTELLATION_BRANCH_MAP[branchId];
      setActiveRegion(branchId);
      centerCameraOnPoint(meta.anchorX, meta.anchorY, meta.focusZoom, true);
    },
    [centerCameraOnPoint]
  );

  const zoomAroundViewportCenter = useCallback(
    (factor: number) => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      setIsAnimatingCamera(!prefersReducedMotion);
      setCamera(prev => {
        const nextZoom = clampZoom(prev.zoom * factor);
        const ratio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
    },
    [prefersReducedMotion]
  );

  // Wheel zoom anchored to pointer
  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setIsAnimatingCamera(false);
    setCamera(prev => {
      const nextZoom = clampZoom(prev.zoom * factor);
      const ratio = nextZoom / prev.zoom;
      return {
        zoom: nextZoom,
        x: px - (px - prev.x) * ratio,
        y: py - (py - prev.y) * ratio,
      };
    });
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    // Allow interactive HUD buttons inside viewport to work normally without initiating drag
    if ((e.target as HTMLElement)?.closest('[data-hud-control="true"]')) return;

    const el = viewportRef.current;
    if (!el) return;
    el.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setIsAnimatingCamera(false);

    if (pointersRef.current.size === 1) {
      dragStartRef.current = {
        camX: camera.x,
        camY: camera.y,
        pointerX: e.clientX,
        pointerY: e.clientY,
        movedPx: 0,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const rect = el.getBoundingClientRect();
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        zoom: camera.zoom,
        camX: camera.x,
        camY: camera.y,
        midX: (pts[0].x + pts[1].x) / 2 - rect.left,
        midY: (pts[0].y + pts[1].y) / 2 - rect.top,
      };
      dragStartRef.current = null;
      suppressNextClickRef.current = true;
    }
  }, [camera.x, camera.y, camera.zoom]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const newDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const scaleFactor = newDist / pinchStartRef.current.dist;
      const nextZoom = clampZoom(pinchStartRef.current.zoom * scaleFactor);
      const ratio = nextZoom / pinchStartRef.current.zoom;
      const el = viewportRef.current;
      const rect = el?.getBoundingClientRect();
      const curMidX = rect ? (pts[0].x + pts[1].x) / 2 - rect.left : pinchStartRef.current.midX;
      const curMidY = rect ? (pts[0].y + pts[1].y) / 2 - rect.top : pinchStartRef.current.midY;

      setCamera({
        zoom: nextZoom,
        x: curMidX - (pinchStartRef.current.midX - pinchStartRef.current.camX) * ratio,
        y: curMidY - (pinchStartRef.current.midY - pinchStartRef.current.camY) * ratio,
      });
      suppressNextClickRef.current = true;
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.pointerX;
      const dy = e.clientY - dragStartRef.current.pointerY;
      const moved = Math.hypot(dx, dy);
      dragStartRef.current.movedPx = Math.max(dragStartRef.current.movedPx, moved);
      if (dragStartRef.current.movedPx > DRAG_THRESHOLD_PX) {
        suppressNextClickRef.current = true;
      }
      const nextX = dragStartRef.current.camX + dx;
      const nextY = dragStartRef.current.camY + dy;
      setCamera(prev => ({
        ...prev,
        x: nextX,
        y: nextY,
      }));
    }
  }, []);

  const handlePointerUpOrCancel = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 40);
    }
  }, []);

  // Lightweight atmospheric Canvas starfield (<= 65 motes, pauses on reduced motion or hidden tab)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const stars = Array.from({ length: 64 }, (_, i) => ({
      x: ((i * 197) % 1000) / 1000,
      y: ((i * 313) % 1000) / 1000,
      r: (i % 3) * 0.65 + 0.6,
      phase: (i * 0.7) % (Math.PI * 2),
      speed: 0.008 + (i % 5) * 0.004,
      color:
        i % 7 === 0
          ? 'rgba(0, 229, 255,'
          : i % 5 === 0
          ? 'rgba(163, 255, 18,'
          : 'rgba(245, 247, 250,',
    }));

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(parent.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(parent.clientHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let tick = 0;
    const draw = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : 800;
      const h = parent ? parent.clientHeight : 600;
      ctx.clearRect(0, 0, w, h);

      for (const s of stars) {
        const twinkle = prefersReducedMotion
          ? 0.45
          : 0.22 + 0.42 * (0.5 + 0.5 * Math.sin(tick * s.speed + s.phase));
        const px = s.x * w;
        const py = s.y * h;
        ctx.fillStyle = `${s.color}${twinkle.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion && !document.hidden) {
        tick += 1;
        rafId = window.requestAnimationFrame(draw);
      }
    };
    draw();

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [prefersReducedMotion]);

  // Evaluate all 32 nodes cleanly once per state update
  const nodeEvaluations = useMemo(() => {
    const map: Record<string, ReturnType<typeof evaluateConstellationNode>> = {};
    for (const n of CONSTELLATION_NODES) {
      map[n.id] = evaluateConstellationNode(
        n,
        constellation.nodeLevels,
        attributes,
        constellation.availableSkillPoints
      );
    }
    return map;
  }, [constellation.nodeLevels, attributes, constellation.availableSkillPoints]);

  // Highlighted connection ids when hovering or selecting a node
  const highlightedNode = selectedNodeId || hoveredNodeId;

  const handleNodeTap = (node: ConstellationNodeDefinition) => {
    if (suppressNextClickRef.current) return;
    onSelectNode(node.id);
  };

  return (
    <div
      ref={viewportRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      className="relative w-full h-full min-h-[520px] rounded-2xl overflow-hidden bg-[#050609] border border-[#1C2935] shadow-2xl select-none touch-none cursor-grab active:cursor-grabbing"
    >
      {/* Layer 1: Backdrop Image + Ambient Starfield Canvas */}
      {CELESTIAL_BACKDROP_IMAGE_PATH && !backdropFailed && (
        <img
          src={CELESTIAL_BACKDROP_IMAGE_PATH}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBackdropFailed(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-40"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(0, 229, 255, 0.08), rgba(5, 6, 9, 0.84) 72%)',
        }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      />

      {/* Layer 2: Transformable Cosmic World Plane (2600 x 1800) */}
      <div
        style={{
          width: CONSTELLATION_MAP_WIDTH,
          height: CONSTELLATION_MAP_HEIGHT,
          transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
          transformOrigin: '0 0',
          transition: isAnimatingCamera
            ? 'transform 460ms cubic-bezier(0.16, 1, 0.3, 1)'
            : undefined,
          willChange: 'transform',
        }}
        className="absolute top-0 left-0"
      >
        {/* Cosmic Astrolabe Concentric Rings around Nexus */}
        <svg
          width={CONSTELLATION_MAP_WIDTH}
          height={CONSTELLATION_MAP_HEIGHT}
          viewBox={`0 0 ${CONSTELLATION_MAP_WIDTH} ${CONSTELLATION_MAP_HEIGHT}`}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <defs>
            <filter id="constellation-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle Concentric Telemetry Rings */}
          {[280, 540, 820, 1120].map((r, idx) => (
            <circle
              key={r}
              cx={CONSTELLATION_NEXUS_CENTER.x}
              cy={CONSTELLATION_NEXUS_CENTER.y}
              r={r}
              fill="none"
              stroke={idx % 2 === 0 ? 'rgba(0, 229, 255, 0.14)' : 'rgba(163, 255, 18, 0.1)'}
              strokeWidth="1.2"
              strokeDasharray={idx === 1 ? '6 10' : undefined}
            />
          ))}

          {/* Diagonal Quadrant Compass Rays */}
          <line
            x1="200"
            y1="150"
            x2="2400"
            y2="1650"
            stroke="rgba(0, 229, 255, 0.08)"
            strokeWidth="1"
          />
          <line
            x1="2400"
            y1="150"
            x2="200"
            y2="1650"
            stroke="rgba(163, 255, 18, 0.08)"
            strokeWidth="1"
          />

          {/* 4 Branch Glows */}
          {CONSTELLATION_BRANCHES.map(b => (
            <radialGradient key={`grad-${b.id}`} id={`nebula-${b.id}`}>
              <stop offset="0%" stopColor={b.primaryHex} stopOpacity="0.2" />
              <stop offset="55%" stopColor={b.primaryHex} stopOpacity="0.05" />
              <stop offset="100%" stopColor={b.primaryHex} stopOpacity="0" />
            </radialGradient>
          ))}
          {CONSTELLATION_BRANCHES.map(b => (
            <circle
              key={`glow-${b.id}`}
              cx={b.anchorX}
              cy={b.anchorY}
              r={460}
              fill={`url(#nebula-${b.id})`}
            />
          ))}

          {/* Constellation Connections (Bezier Curved Pathways) */}
          {CONSTELLATION_CONNECTIONS.map(conn => {
            const fromPt =
              conn.fromId === 'NEXUS'
                ? CONSTELLATION_NEXUS_CENTER
                : CONSTELLATION_NODE_MAP[conn.fromId];
            const toNode = CONSTELLATION_NODE_MAP[conn.toId];
            if (!fromPt || !toNode) return null;

            const branch = CONSTELLATION_BRANCH_MAP[conn.branchId];
            const fromUnlocked =
              conn.fromId === 'NEXUS' || (constellation.nodeLevels[conn.fromId] || 0) >= 1;
            const toEval = nodeEvaluations[toNode.id];
            const toUnlocked = (toEval?.currentLevel || 0) >= 1;
            const toAvailable = toEval?.visualState === 'available';

            const isFocusedEdge =
              highlightedNode &&
              (conn.fromId === highlightedNode || conn.toId === highlightedNode);
            const isJustSurged = justActivatedNodeId === conn.toId;

            const midX = (fromPt.x + toNode.x) / 2;
            const midY = (fromPt.y + toNode.y) / 2;
            const dx = toNode.x - fromPt.x;
            const dy = toNode.y - fromPt.y;
            const curveFactor = conn.isConvergence ? 0.08 : 0.11;
            const ctrlX = midX - dy * curveFactor;
            const ctrlY = midY + dx * curveFactor;
            const d = `M ${fromPt.x} ${fromPt.y} Q ${ctrlX} ${ctrlY} ${toNode.x} ${toNode.y}`;

            if (conn.isConvergence) {
              const bothUnlocked = fromUnlocked && toUnlocked;
              return (
                <path
                  key={conn.id}
                  d={d}
                  fill="none"
                  stroke={bothUnlocked ? '#00E5FF' : 'rgba(163, 175, 191, 0.2)'}
                  strokeWidth={bothUnlocked ? 2.2 : 1.2}
                  strokeDasharray={bothUnlocked ? '8 8' : '4 8'}
                  opacity={bothUnlocked ? 0.72 : 0.45}
                />
              );
            }

            const baseStroke = toUnlocked
              ? '#A3FF12'
              : toAvailable
              ? '#00E5FF'
              : fromUnlocked
              ? branch.primaryHex
              : 'rgba(104, 117, 134, 0.28)';

            return (
              <g key={conn.id}>
                {/* Outer soft aura for active or focused edges */}
                {(toUnlocked || toAvailable || isFocusedEdge || isJustSurged) && (
                  <path
                    d={d}
                    fill="none"
                    stroke={toUnlocked ? branch.primaryHex : '#00E5FF'}
                    strokeWidth={isJustSurged ? 11 : isFocusedEdge ? 8 : 6}
                    opacity={isJustSurged ? 0.55 : toUnlocked ? 0.28 : 0.2}
                    filter="url(#constellation-glow)"
                  />
                )}

                {/* Primary Structural Line */}
                <path
                  d={d}
                  fill="none"
                  stroke={baseStroke}
                  strokeWidth={toUnlocked ? 3.2 : toAvailable ? 2.6 : isFocusedEdge ? 2.6 : 1.7}
                  strokeOpacity={toUnlocked ? 0.95 : toAvailable ? 0.85 : fromUnlocked ? 0.55 : 0.45}
                  strokeDasharray={!toUnlocked && !toAvailable ? '6 6' : undefined}
                />

                {/* Animated Flowing Energy Stream for Unlocked & Available Paths */}
                {(toUnlocked || toAvailable) && !prefersReducedMotion && (
                  <path
                    d={d}
                    fill="none"
                    stroke={toUnlocked ? '#F5F7FA' : '#00E5FF'}
                    strokeWidth={toUnlocked ? 2.2 : 1.8}
                    strokeDasharray="10 18"
                    strokeLinecap="round"
                    opacity={toUnlocked ? 0.92 : 0.75}
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      from="56"
                      to="0"
                      dur={toUnlocked ? '1.8s' : '3.2s'}
                      repeatCount="indefinite"
                    />
                  </path>
                )}
              </g>
            );
          })}
        </svg>

        {/* 4 Regional Constellation Headers & Generated Crests */}
        {CONSTELLATION_BRANCHES.map(branch => {
          const bp = constellation.branchProgress[branch.id];
          const isLeft = branch.id === 'strength' || branch.id === 'vitality';
          const isTop = branch.id === 'strength' || branch.id === 'agility';
          const badgeX = isLeft ? 120 : CONSTELLATION_MAP_WIDTH - 430;
          const badgeY = isTop ? 90 : CONSTELLATION_MAP_HEIGHT - 205;

          return (
            <div
              key={branch.id}
              style={{ left: badgeX, top: badgeY, width: 310 }}
              className="pointer-events-none absolute flex items-center gap-3.5"
            >
              <div
                className="w-16 h-16 rounded-2xl shrink-0 overflow-hidden border bg-[#0B1018]"
                style={{
                  borderColor: `${branch.primaryHex}66`,
                  boxShadow: `0 0 24px rgba(${branch.glowRgba}, 0.22)`,
                }}
              >
                {BRANCH_EMBLEM_IMAGE_PATHS[branch.id] && (
                  <img
                    src={BRANCH_EMBLEM_IMAGE_PATHS[branch.id]}
                    alt={`${branch.name} emblem`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0">
                <div
                  className="text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-[0.2em]"
                  style={{ color: branch.primaryHex }}
                >
                  {branch.name}
                </div>
                <div className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA] leading-tight">
                  {branch.regionTitle}
                </div>
                <div className="text-xs font-mono tabular-nums text-[#A3AFBF] mt-0.5">
                  {bp.unlockedCount}/{bp.totalCount} Nodes · {bp.completionPercent}% Mastery
                </div>
              </div>
            </div>
          );
        })}

        {/* Central Core Nexus Hub */}
        <div
          style={{
            left: CONSTELLATION_NEXUS_CENTER.x - 68,
            top: CONSTELLATION_NEXUS_CENTER.y - 68,
            width: 136,
            height: 136,
          }}
          className="pointer-events-none absolute flex flex-col items-center justify-center rounded-full bg-[#111A24]/95 border-2 border-[#00E5FF]/70 shadow-[0_0_48px_rgba(0,229,255,0.28)]"
        >
          <GoldenWorldTreeEmblem className="w-12 h-12" />
          <span className="font-['Space_Grotesk'] font-bold text-[10px] uppercase tracking-[0.18em] text-[#00E5FF] mt-1">
            Core Nexus
          </span>
        </div>

        {/* 32 Interactive Skill Nodes */}
        {CONSTELLATION_NODES.map(node => {
          const branch = CONSTELLATION_BRANCH_MAP[node.branchId];
          const evalData = nodeEvaluations[node.id];
          const isSelected = selectedNodeId === node.id;
          const isHovered = hoveredNodeId === node.id;
          const isJustActivated = justActivatedNodeId === node.id;

          const sizePx = node.isMilestone ? 92 : node.tier >= 4 ? 76 : 68;
          const half = sizePx / 2;

          const state = evalData.visualState;
          const isMaxed = state === 'maxed';
          const isUnlocked = state === 'unlocked' || isMaxed;
          const isAvailable = state === 'available';
          const isDiscovered = state === 'discovered';

          const frameBorder = isMaxed
            ? '#FFB547'
            : isUnlocked
            ? branch.primaryHex
            : isAvailable
            ? '#00E5FF'
            : isDiscovered
            ? `${branch.primaryHex}88`
            : '#1C2935';

          const frameBg = isMaxed
            ? 'radial-gradient(circle, rgba(255,181,71,0.22) 0%, #111A24 72%)'
            : isUnlocked
            ? `radial-gradient(circle, rgba(${branch.glowRgba}, 0.24) 0%, #111A24 72%)`
            : isAvailable
            ? 'radial-gradient(circle, rgba(0,229,255,0.2) 0%, #15202B 74%)'
            : '#111A24';

          return (
            <div
              key={node.id}
              style={{
                left: node.x - half,
                top: node.y - half,
                width: sizePx,
                height: sizePx,
              }}
              className="absolute"
            >
              {/* Selection Orbital Reticle */}
              {isSelected && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -inset-3 rounded-full border-2 border-dashed ${
                    !prefersReducedMotion ? 'animate-[spin_14s_linear_infinite]' : ''
                  }`}
                  style={{ borderColor: '#00E5FF' }}
                />
              )}

              {/* Just Unlocked Burst Shockwave */}
              {isJustActivated && !prefersReducedMotion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-4 rounded-full border-2 animate-ping"
                  style={{ borderColor: '#A3FF12' }}
                />
              )}

              {/* Available Beacon Pulse */}
              {isAvailable && !prefersReducedMotion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1.5 rounded-full border border-[#00E5FF]/60 animate-pulse"
                />
              )}

              <button
                type="button"
                onClick={() => handleNodeTap(node)}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(prev => (prev === node.id ? null : prev))}
                aria-label={`${node.name} (${branch.name} Tier ${node.tier}, Rank ${evalData.currentLevel} of ${node.maxLevel}, ${state})`}
                className={`relative w-full h-full flex items-center justify-center transition-transform duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] ${
                  node.isMilestone ? 'rounded-2xl rotate-45' : 'rounded-full'
                } ${isSelected ? 'scale-110' : isHovered ? 'scale-105' : 'scale-100'}`}
                style={{
                  background: frameBg,
                  border: `2px solid ${frameBorder}`,
                  opacity: state === 'locked' && !isSelected && !isHovered ? 0.65 : 1,
                  boxShadow: isMaxed
                    ? '0 0 28px rgba(255, 181, 71, 0.45), inset 0 0 14px rgba(255,181,71,0.18)'
                    : isUnlocked
                    ? `0 0 22px rgba(${branch.glowRgba}, 0.42)`
                    : isAvailable
                    ? '0 0 22px rgba(0, 229, 255, 0.36)'
                    : isSelected
                    ? '0 0 24px rgba(0, 229, 255, 0.45)'
                    : '0 6px 18px rgba(0, 0, 0, 0.65)',
                }}
              >
                <span
                  className={node.isMilestone ? '-rotate-45 flex items-center justify-center' : 'flex items-center justify-center'}
                  style={{
                    color: isMaxed
                      ? '#FFB547'
                      : isUnlocked
                      ? branch.primaryHex
                      : isAvailable
                      ? '#00E5FF'
                      : isDiscovered
                      ? '#A3AFBF'
                      : '#687586',
                  }}
                >
                  {evalData.isHiddenMystery ? (
                    <Lock className="w-5 h-5 opacity-75" />
                  ) : (
                    <ConstellationGlyphIcon
                      glyph={node.glyph}
                      className={node.isMilestone ? 'w-9 h-9' : 'w-7 h-7'}
                    />
                  )}
                </span>

                {/* Corner Crown for Maxed Nodes */}
                {isMaxed && (
                  <span
                    className={`absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#0B1018] border border-[#FFB547] flex items-center justify-center text-[#FFB547] shadow ${
                      node.isMilestone ? '-rotate-45' : ''
                    }`}
                  >
                    <Crown className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>

              {/* Node Label & Rank Dots Underneath */}
              <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-2 w-36 text-center">
                <div
                  className="text-[11px] font-['Space_Grotesk'] font-bold leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] truncate"
                  style={{
                    color: isSelected || isUnlocked || isAvailable ? '#F5F7FA' : '#687586',
                  }}
                >
                  {evalData.isHiddenMystery ? 'Locked Node' : node.name}
                </div>
                <div className="flex items-center justify-center gap-1 mt-1">
                  {Array.from({ length: node.maxLevel }).map((_, i) => (
                    <span
                      key={i}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          i < evalData.currentLevel
                            ? isMaxed
                              ? '#FFB547'
                              : branch.primaryHex
                            : isAvailable && i === 0
                            ? 'rgba(0, 229, 255, 0.5)'
                            : 'rgba(163, 175, 191, 0.22)',
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Layer 3: Floating HUD Navigation & Camera Controls */}
      {/* Top-Left Branch Quick Navigation */}
      <div
        data-hud-control="true"
        className="absolute top-3 left-3 right-3 sm:right-auto z-20 flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#0B1018]/90 backdrop-blur-md border border-[#1C2935]"
      >
        <button
          type="button"
          onClick={handleResetCamera}
          className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
            activeRegion === 'cosmos'
              ? 'bg-[#00E5FF] text-[#050609] font-bold'
              : 'text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-white/5'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          All Nodes
        </button>
        {CONSTELLATION_BRANCHES.map(b => {
          const isAct = activeRegion === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => handleFocusBranch(b.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isAct
                  ? 'text-[#050609] font-bold'
                  : 'text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-white/5'
              }`}
              style={isAct ? { backgroundColor: b.primaryHex } : undefined}
            >
              {b.name}
            </button>
          );
        })}
      </div>

      {/* Bottom-Left Tactical Minimap (Desktop/Tablet) */}
      <div
        data-hud-control="true"
        onClick={e => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rx = (e.clientX - rect.left) / rect.width;
          const ry = (e.clientY - rect.top) / rect.height;
          centerCameraOnPoint(
            rx * CONSTELLATION_MAP_WIDTH,
            ry * CONSTELLATION_MAP_HEIGHT,
            camera.zoom,
            true
          );
        }}
        title="Click minimap to jump camera"
        className="hidden sm:block absolute bottom-3 left-3 z-20 w-40 h-28 rounded-xl bg-[#0B1018]/92 backdrop-blur-md border border-[#1C2935] overflow-hidden cursor-pointer shadow-lg"
      >
        <svg
          viewBox={`0 0 ${CONSTELLATION_MAP_WIDTH} ${CONSTELLATION_MAP_HEIGHT}`}
          className="w-full h-full"
        >
          <circle
            cx={CONSTELLATION_NEXUS_CENTER.x}
            cy={CONSTELLATION_NEXUS_CENTER.y}
            r="55"
            fill="#00E5FF"
          />
          {CONSTELLATION_NODES.map(n => {
            const b = CONSTELLATION_BRANCH_MAP[n.branchId];
            const unlocked = (constellation.nodeLevels[n.id] || 0) >= 1;
            return (
              <circle
                key={n.id}
                cx={n.x}
                cy={n.y}
                r={n.isMilestone ? 42 : 28}
                fill={unlocked ? b.primaryHex : '#1C2935'}
                opacity={unlocked ? 1 : 0.75}
              />
            );
          })}
        </svg>
      </div>

      {/* Bottom-Right Zoom, Reset & Audio Controls */}
      <div
        data-hud-control="true"
        className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 p-1.5 rounded-xl bg-[#0B1018]/92 backdrop-blur-md border border-[#1C2935]"
      >
        <button
          type="button"
          onClick={() => zoomAroundViewportCenter(1.22)}
          aria-label="Zoom in"
          title="Zoom in"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-white/10 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomAroundViewportCenter(0.82)}
          aria-label="Zoom out"
          title="Zoom out"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-white/10 transition-colors cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <span className="px-2 text-xs font-mono tabular-nums text-[#A3AFBF] hidden sm:inline">
          {Math.round(camera.zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={handleResetCamera}
          aria-label="Reset camera"
          title="Reset camera"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-[#A3AFBF] hover:text-[#00E5FF] hover:bg-white/10 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundMuted ? 'Enable sound effects' : 'Mute sound effects'}
          title={soundMuted ? 'Enable sound effects' : 'Mute sound effects'}
          className="w-10 h-10 rounded-lg flex items-center justify-center text-[#A3AFBF] hover:text-[#00E5FF] hover:bg-white/10 transition-colors cursor-pointer"
        >
          {soundMuted ? <VolumeX className="w-4 h-4 text-[#FF5263]" /> : <Volume2 className="w-4 h-4 text-[#00E5FF]" />}
        </button>
      </div>

      {/* Subtle Bottom-Center Interaction Hint (when no node selected on desktop) */}
      {!selectedNodeId && (
        <div className="pointer-events-none hidden md:flex items-center gap-2 absolute bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-xl bg-[#0B1018]/85 border border-[#1C2935] text-xs text-[#A3AFBF]">
          <Maximize2 className="w-3.5 h-3.5 text-[#00E5FF]" />
          Drag to pan · Scroll to zoom · Select any node to inspect
        </div>
      )}
    </div>
  );
};
