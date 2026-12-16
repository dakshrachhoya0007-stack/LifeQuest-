import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../../context/GameContext';
import { getAnimationEffectById } from '../../data/animationEffectsData';
import { AnimationEffectPreviewer } from './AnimationEffectPreviewer';

export const AnimationEffectOverlay: React.FC = () => {
  const { activeAnimationFx } = useGame();

  if (!activeAnimationFx) return null;
  const effect = getAnimationEffectById(activeAnimationFx.effectId);
  if (!effect) return null;

  return (
    <AnimatePresence>
      <motion.div
        key={activeAnimationFx.triggerId}
        initial={{ opacity: 0, y: 14, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.94 }}
        transition={{ duration: 0.25 }}
        aria-live="polite"
        className="pointer-events-none fixed bottom-20 right-4 sm:right-6 z-50 w-56 rounded-2xl border bg-[#0B1018]/95 backdrop-blur-md p-3 shadow-[0_18px_48px_rgba(0,0,0,0.85)]"
        style={{
          borderColor: `${effect.accentHex}88`,
          boxShadow: `0 0 28px ${effect.accentHex}33`,
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span
            className="text-[10px] font-mono font-bold uppercase tracking-wider"
            style={{ color: effect.accentHex }}
          >
            {effect.slotLabel}
          </span>
          <span className="text-[10px] font-mono text-[#A3AFBF]">{effect.rarity}</span>
        </div>
        <AnimationEffectPreviewer effect={effect} playKey={activeAnimationFx.triggerId} compact />
        <p className="text-[11px] font-['Space_Grotesk'] font-bold text-[#F5F7FA] mt-1.5 truncate text-center">
          {activeAnimationFx.label || effect.name}
        </p>
      </motion.div>
    </AnimatePresence>
  );
};
