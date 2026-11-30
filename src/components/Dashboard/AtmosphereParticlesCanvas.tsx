import React, { useEffect, useRef } from 'react';

interface AtmosphereParticlesCanvasProps {
  qualityMode: 'rich' | 'eco';
  reducedMotion: boolean;
}

interface MoteParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
  tone: 'purple' | 'cyan' | 'blue';
}

export const AtmosphereParticlesCanvas: React.FC<AtmosphereParticlesCanvasProps> = ({
  qualityMode,
  reducedMotion,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = qualityMode === 'eco' ? 22 : 42;
    const particles: MoteParticle[] = [];

    let width = Math.max(320, canvas.clientWidth);
    let height = Math.max(200, canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, qualityMode === 'eco' ? 1 : 1.5);

    const syncSize = () => {
      width = Math.max(320, canvas.clientWidth);
      height = Math.max(200, canvas.clientHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();

    for (let i = 0; i < count; i++) {
      const tone: MoteParticle['tone'] =
        i % 3 === 0 ? 'purple' : i % 2 === 0 ? 'cyan' : 'blue';
      const isHighlight = i % 5 === 0;
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.35) * (isHighlight ? 14 : 8),
        vy: isHighlight ? -(12 + Math.random() * 16) : -(4 + Math.random() * 7),
        radius: isHighlight ? 1.4 + Math.random() * 1.5 : 1.0 + Math.random() * 1.8,
        alpha: isHighlight ? 0.5 + Math.random() * 0.32 : 0.2 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
        tone,
      });
    }

    let isVisible = true;
    let isDocVisible = !document.hidden;
    let isDisposed = false;
    let rafId = 0;
    let lastTime = performance.now();

    const drawFrame = (now: number) => {
      if (isDisposed || !isVisible || !isDocVisible) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += (p.vx + Math.sin(now * 0.0008 + p.phase) * 6) * dt;
        p.y += p.vy * dt;

        if (p.y < -12) {
          p.y = height + 8;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 8;
        if (p.x > width + 12) p.x = -8;

        const flicker = 0.68 + 0.32 * Math.sin(now * 0.0028 + p.phase);
        const a = p.alpha * flicker;

        const rgb =
          p.tone === 'purple'
            ? '168, 85, 247'
            : p.tone === 'cyan'
            ? '0, 217, 255'
            : '22, 119, 255';

        // Soft outer halo for rich neon motes
        if (p.radius > 1.7) {
          ctx.fillStyle = `rgba(${rgb}, ${(a * 0.22).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    const startLoop = () => {
      if (!isDisposed && isVisible && isDocVisible) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const ro = new ResizeObserver(() => syncSize());
    ro.observe(canvas);

    const io = new IntersectionObserver(
      entries => {
        const next = Boolean(entries[0]?.isIntersecting);
        if (next !== isVisible) {
          isVisible = next;
          if (next) startLoop();
        }
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    const onVisibility = () => {
      isDocVisible = !document.hidden;
      if (isDocVisible) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    startLoop();

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [qualityMode, reducedMotion]);

  if (reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full"
    />
  );
};
