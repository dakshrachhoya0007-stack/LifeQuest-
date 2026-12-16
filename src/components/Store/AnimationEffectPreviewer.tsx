import React from 'react';
import { motion } from 'motion/react';
import { Play, Sparkles, TrendingUp, Trophy, Zap, ShieldAlert } from 'lucide-react';
import type { AnimationEffectDef } from '../../types/game';

interface AnimationEffectPreviewerProps {
  effect: AnimationEffectDef;
  playKey?: number;
  onReplay?: () => void;
  compact?: boolean;
  overlayOnly?: boolean;
}

export const AnimationEffectPreviewer: React.FC<AnimationEffectPreviewerProps> = ({
  effect,
  playKey = 0,
  onReplay,
  compact = false,
  overlayOnly = false,
}) => {
  const primary = effect.accentHex || '#00E5FF';
  const secondary = effect.secondaryHex || '#A3FF12';

  const renderSlotMotion = () => {
    switch (effect.slot) {
      case 'character_entrance':
        return (
          <div key={playKey} className="relative w-full h-full flex items-center justify-center overflow-hidden">
            {/* Ground Warp Ring */}
            <motion.div
              initial={{ scale: 0.25, opacity: 0.9 }}
              animate={{ scale: [0.35, 1.25, 1.05], opacity: [0.95, 0.7, 0.25] }}
              transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 0.6 }}
              className="absolute bottom-4 w-28 h-8 rounded-full border-2"
              style={{ borderColor: primary, boxShadow: `0 0 22px ${primary}` }}
            />
            {/* Vertical Energy Pillar */}
            <motion.div
              initial={{ scaleY: 0, opacity: 0.9 }}
              animate={{ scaleY: [0, 1.15, 0], opacity: [0, 0.75, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 0.6 }}
              className="absolute w-14 h-32 origin-bottom rounded-t-full blur-[1px]"
              style={{
                background: `linear-gradient(to top, ${primary}88, ${secondary}33, transparent)`,
              }}
            />
            {!overlayOnly && (
              <motion.div
                initial={{ y: -26, opacity: 0 }}
                animate={{ y: [-26, 0, -3, 0], opacity: [0, 1, 1, 1] }}
                transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 0.8 }}
                className="relative z-10 flex flex-col items-center gap-1"
              >
                <div
                  className="w-11 h-11 rounded-2xl border-2 flex items-center justify-center bg-[#050609]/90"
                  style={{ borderColor: secondary, boxShadow: `0 0 18px ${primary}66` }}
                >
                  <Zap className="w-5 h-5" style={{ color: primary }} />
                </div>
                <span className="text-[9px] font-mono uppercase tracking-widest text-[#F5F7FA]">
                  ENTRY
                </span>
              </motion.div>
            )}
          </div>
        );

      case 'victory':
        return (
          <div key={playKey} className="relative w-full h-full flex items-center justify-center overflow-hidden">
            {[0, 1, 2, 3].map(idx => (
              <motion.div
                key={idx}
                initial={{ rotate: idx * 45, scale: 0.4, opacity: 0 }}
                animate={{
                  rotate: idx * 45 + 180,
                  scale: [0.4, 1.15, 0.95],
                  opacity: [0, 0.85, 0],
                }}
                transition={{ duration: 1.6, delay: idx * 0.12, repeat: Infinity }}
                className="absolute w-24 h-24 rounded-2xl border"
                style={{
                  borderColor: idx % 2 === 0 ? primary : secondary,
                  boxShadow: `0 0 16px ${primary}44`,
                }}
              />
            ))}
            <motion.div
              animate={{ scale: [0.92, 1.12, 0.96] }}
              transition={{ duration: 1.3, repeat: Infinity }}
              className="relative z-10 flex flex-col items-center gap-1"
            >
              <div
                className="w-12 h-12 rounded-2xl border-2 bg-[#050609]/90 flex items-center justify-center"
                style={{ borderColor: primary, boxShadow: `0 0 24px ${primary}77` }}
              >
                <Trophy className="w-6 h-6" style={{ color: primary }} />
              </div>
              {!overlayOnly && (
                <span className="text-[9px] font-mono uppercase tracking-widest" style={{ color: secondary }}>
                  VICTORY
                </span>
              )}
            </motion.div>
          </div>
        );

      case 'level_up':
        return (
          <div key={playKey} className="relative w-full h-full flex items-center justify-center overflow-hidden">
            {[0, 1, 2].map(ring => (
              <motion.div
                key={ring}
                initial={{ scale: 0.3, opacity: 0.9 }}
                animate={{ scale: [0.3, 1.65], opacity: [0.9, 0] }}
                transition={{ duration: 1.5, delay: ring * 0.35, repeat: Infinity }}
                className="absolute w-20 h-20 rounded-full border-2"
                style={{ borderColor: ring % 2 === 0 ? primary : secondary }}
              />
            ))}
            <motion.div
              animate={{ y: [6, -6, 6] }}
              transition={{ duration: 1.4, repeat: Infinity }}
              className="relative z-10 px-3 py-1.5 rounded-xl bg-[#050609]/90 border-2 flex items-center gap-1.5"
              style={{ borderColor: primary, boxShadow: `0 0 22px ${primary}66` }}
            >
              <TrendingUp className="w-4 h-4" style={{ color: secondary }} />
              <span className="text-[11px] font-['Space_Grotesk'] font-black tracking-wider text-[#F5F7FA]">
                LEVEL UP
              </span>
            </motion.div>
          </div>
        );

      case 'profile_showcase':
        return (
          <div key={playKey} className="relative w-full h-full flex items-center justify-center overflow-hidden">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
              className="absolute w-28 h-28 rounded-full border border-dashed"
              style={{ borderColor: primary }}
            />
            <motion.div
              animate={{ rotate: -360 }}
              transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
              className="absolute w-20 h-20 rounded-full border-2"
              style={{
                borderColor: `${secondary}99`,
                borderTopColor: primary,
                borderBottomColor: 'transparent',
              }}
            />
            {!overlayOnly && (
              <div
                className="relative z-10 w-10 h-10 rounded-xl bg-[#050609]/90 border flex items-center justify-center"
                style={{ borderColor: primary }}
              >
                <Sparkles className="w-5 h-5" style={{ color: secondary }} />
              </div>
            )}
          </div>
        );

      case 'match_victory':
        return (
          <div key={playKey} className="relative w-full h-full flex items-center justify-center overflow-hidden">
            <motion.div
              initial={{ x: '-120%' }}
              animate={{ x: ['-120%', '120%'] }}
              transition={{ duration: 1.5, repeat: Infinity, repeatDelay: 0.4 }}
              className="absolute inset-y-2 w-12 skew-x-[-20deg] opacity-65"
              style={{ background: `linear-gradient(90deg, transparent, ${primary}, ${secondary}, transparent)` }}
            />
            <motion.div
              animate={{ scale: [0.95, 1.08, 0.95] }}
              transition={{ duration: 1.2, repeat: Infinity }}
              className="relative z-10 px-3.5 py-2 rounded-xl bg-[#050609]/95 border-2 flex items-center gap-2"
              style={{ borderColor: primary, boxShadow: `0 0 24px ${primary}66` }}
            >
              <Trophy className="w-4 h-4" style={{ color: secondary }} />
              <span className="text-[11px] font-['Space_Grotesk'] font-black tracking-widest text-[#F5F7FA]">
                MATCH WIN
              </span>
            </motion.div>
          </div>
        );

      case 'xp_gain':
        return (
          <div key={playKey} className="relative w-full h-full flex items-center justify-center overflow-hidden">
            {[0, 1, 2, 3, 4].map(p => (
              <motion.span
                key={p}
                initial={{ y: 34, x: (p - 2) * 18, opacity: 0, scale: 0.5 }}
                animate={{
                  y: [32, -32],
                  x: (p - 2) * 18 + (p % 2 === 0 ? 5 : -5),
                  opacity: [0, 1, 0],
                  scale: [0.6, 1.2, 0.5],
                }}
                transition={{ duration: 1.3, delay: p * 0.16, repeat: Infinity }}
                className="absolute w-2.5 h-2.5 rounded-full"
                style={{
                  backgroundColor: p % 2 === 0 ? primary : secondary,
                  boxShadow: `0 0 12px ${p % 2 === 0 ? primary : secondary}`,
                }}
              />
            ))}
            <motion.span
              animate={{ y: [4, -4, 4] }}
              transition={{ duration: 1.2, repeat: Infinity }}
              className="relative z-10 px-2.5 py-1 rounded-lg bg-[#050609]/90 border text-xs font-mono font-black"
              style={{ borderColor: primary, color: secondary }}
            >
              +XP SURGE
            </motion.span>
          </div>
        );

      case 'defeat_effect':
      default:
        return (
          <div key={playKey} className="relative w-full h-full flex items-center justify-center overflow-hidden">
            <motion.div
              animate={{
                opacity: [0.85, 0.25, 0.9, 0.4],
                x: [0, -3, 3, 0],
              }}
              transition={{ duration: 0.9, repeat: Infinity }}
              className="absolute inset-4 rounded-xl border border-dashed"
              style={{ borderColor: primary }}
            />
            <motion.div
              animate={{ scale: [1, 0.94, 1], opacity: [0.95, 0.65, 0.95] }}
              transition={{ duration: 1.1, repeat: Infinity }}
              className="relative z-10 px-3 py-1.5 rounded-xl bg-[#050609]/90 border flex items-center gap-1.5"
              style={{ borderColor: primary, boxShadow: `0 0 16px ${primary}55` }}
            >
              <ShieldAlert className="w-4 h-4" style={{ color: primary }} />
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#F5F7FA]">
                RESET FX
              </span>
            </motion.div>
          </div>
        );
    }
  };

  if (overlayOnly) {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {renderSlotMotion()}
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-2xl bg-[#050609] border border-[#1C2935] overflow-hidden ${
        compact ? 'h-28' : 'h-40'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 45%, rgba(0,229,255,0.16), transparent 65%), linear-gradient(to right, rgba(28,41,53,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(28,41,53,0.45) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 18px 18px, 18px 18px',
        }}
      />

      {renderSlotMotion()}

      {onReplay && (
        <button
          type="button"
          onClick={onReplay}
          className="absolute bottom-2 right-2 z-20 px-2.5 py-1 rounded-lg bg-[#111A24]/95 border border-[#1C2935] hover:border-[#00E5FF] text-[10px] font-semibold text-[#F5F7FA] inline-flex items-center gap-1 cursor-pointer"
        >
          <Play className="w-3 h-3 text-[#00E5FF]" />
          Replay
        </button>
      )}
    </div>
  );
};
