import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Flame, Shield, Sparkles, Swords, Wind } from 'lucide-react';
import type { ControlActionKey } from './types';

interface MobileTouchControlsProps {
  onAxisChange: (xAxis: number) => void;
  onActionState: (action: ControlActionKey, pressed: boolean) => void;
  specialReady: boolean;
  specialCooldownSec: number;
}

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  onAxisChange,
  onActionState,
  specialReady,
  specialCooldownSec,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const activePointerRef = useRef<number | null>(null);

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.38;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxRadius, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 2 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 2 ? Math.sin(angle) * clampedDist : 0;
    setKnobOffset({ x: kx, y: ky });

    const normX = Math.abs(kx) < 8 ? 0 : kx / maxRadius;
    onAxisChange(Math.max(-1, Math.min(1, normX)));
    onActionState('jump', ky < -maxRadius * 0.55);
    onActionState('crouch', ky > maxRadius * 0.55);
  };

  const resetJoystick = () => {
    activePointerRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onAxisChange(0);
    onActionState('jump', false);
    onActionState('crouch', false);
  };

  const bindHoldButton = (action: ControlActionKey) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onActionState(action, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onActionState(action, false);
    },
    onPointerLeave: () => onActionState(action, false),
    onPointerCancel: () => onActionState(action, false),
  });

  return (
    <div className="flex select-none items-center justify-between gap-3 border-t border-white/10 bg-[#070B18]/95 px-3 py-3 touch-none">
      {/* Left Virtual Joystick + Jump/Crouch */}
      <div className="flex items-center gap-3">
        <div
          ref={padRef}
          onPointerDown={e => {
            e.preventDefault();
            activePointerRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateJoystick(e.clientX, e.clientY);
          }}
          onPointerMove={e => {
            if (activePointerRef.current === e.pointerId) {
              updateJoystick(e.clientX, e.clientY);
            }
          }}
          onPointerUp={e => {
            if (activePointerRef.current === e.pointerId) {
              resetJoystick();
            }
          }}
          onPointerCancel={resetJoystick}
          className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-purple-400/35 bg-[#0D152B] shadow-inner"
          aria-label="Movement Joystick"
        >
          <div className="pointer-events-none h-10 w-10 rounded-full border border-white/10 bg-white/5" />
          <div
            className="pointer-events-none absolute h-10 w-10 rounded-full border border-purple-300/60 bg-gradient-to-br from-purple-500/80 to-indigo-600/80 shadow-lg"
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            {...bindHoldButton('jump')}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/35 bg-[#0F1B33] text-cyan-200 active:scale-95"
            aria-label="Jump"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            {...bindHoldButton('crouch')}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-500/35 bg-[#0F1B33] text-slate-300 active:scale-95"
            aria-label="Crouch"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Right Action Cluster */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          {...bindHoldButton('lightAttack')}
          className="flex h-12 w-14 flex-col items-center justify-center rounded-xl border border-cyan-400/45 bg-cyan-500/15 text-[10px] font-bold text-cyan-200 active:scale-95"
        >
          <Swords className="h-4 w-4 mb-0.5" />
          LIGHT
        </button>

        <button
          type="button"
          {...bindHoldButton('heavyAttack')}
          className="flex h-12 w-14 flex-col items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/15 text-[10px] font-bold text-amber-200 active:scale-95"
        >
          <Flame className="h-4 w-4 mb-0.5" />
          HEAVY
        </button>

        <button
          type="button"
          {...bindHoldButton('specialAttack')}
          className={`flex h-12 w-14 flex-col items-center justify-center rounded-xl border text-[10px] font-bold active:scale-95 ${
            specialReady
              ? 'border-purple-400/60 bg-purple-500/25 text-purple-100'
              : 'border-white/10 bg-slate-900/70 text-slate-400'
          }`}
        >
          <Sparkles className="h-4 w-4 mb-0.5" />
          {specialReady ? 'SPEC' : `${specialCooldownSec.toFixed(1)}s`}
        </button>

        <button
          type="button"
          {...bindHoldButton('block')}
          className="flex h-11 w-14 flex-col items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-[10px] font-bold text-sky-200 active:scale-95"
        >
          <Shield className="h-4 w-4 mb-0.5" />
          BLOCK
        </button>

        <button
          type="button"
          {...bindHoldButton('dodge')}
          className="col-span-2 flex h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-[11px] font-bold text-emerald-200 active:scale-95"
        >
          <Wind className="h-4 w-4" />
          DODGE
        </button>
      </div>
    </div>
  );
};
