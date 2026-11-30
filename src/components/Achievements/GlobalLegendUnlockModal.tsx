import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { useGame } from '../../context/GameContext';
import { RARITY_FRAME_META, TITLE_STYLE_META } from '../../data/globalLegendsData';
import { LegendEmblemIcon, LegendTitleBadge } from '../Social/LegendTitleBadge';
import { Crown, Sparkles, Coins, Globe2, X } from 'lucide-react';
import { RpgModalWrapper } from '../Motion/RpgMotionPrimitives';

export const GlobalLegendUnlockModal: React.FC = () => {
  const {
    recentGlobalUnlockCelebration,
    dismissGlobalUnlockCelebration,
    setActiveTab,
    user,
  } = useGame();

  const prefersReduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const entry = recentGlobalUnlockCelebration;
  const rarityMeta = entry ? RARITY_FRAME_META[entry.rarity] || RARITY_FRAME_META.Legendary : RARITY_FRAME_META.Legendary;
  const styleMeta = entry ? TITLE_STYLE_META[entry.titleStyle] || TITLE_STYLE_META.gold : TITLE_STYLE_META.gold;

  useEffect(() => {
    if (!entry || prefersReduced || !stageRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.legend-reveal-step', {
        y: 16,
        scale: 0.92,
        opacity: 0,
        duration: 0.45,
        stagger: 0.08,
        ease: 'back.out(1.4)',
        clearProps: 'transform,opacity',
      });
    }, stageRef);
    return () => ctx.revert();
  }, [entry?.id, prefersReduced]);

  const handleOpenHall = () => {
    dismissGlobalUnlockCelebration();
    setActiveTab('hall-of-legends');
  };

  return (
    <RpgModalWrapper
      isOpen={Boolean(entry)}
      onClose={dismissGlobalUnlockCelebration}
      panelClassName="w-full max-w-lg"
    >
      {entry && (
        <div
          ref={stageRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="global-legend-unlock-title"
          className={`nitro-holo-card relative w-full rounded-2xl border-2 bg-gradient-to-b from-[#1A103D] via-[#0B1230] to-[#050816] p-6 sm:p-7 shadow-[0_26px_74px_rgba(168,85,247,0.45)] overflow-hidden ${rarityMeta.borderClass}`}
        >
          <div
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-48 rounded-full blur-3xl opacity-45"
            style={{ backgroundColor: styleMeta.accentHex }}
          />

          <button
            type="button"
            onClick={dismissGlobalUnlockCelebration}
            aria-label="Close announcement"
            className="absolute top-4 right-4 p-2 rounded-lg text-[#94A8C7] hover:text-[#F2F7FF] hover:bg-white/5 transition-colors cursor-pointer z-10"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative flex flex-col items-center text-center">
            <div className="legend-reveal-step flex items-center gap-1.5 text-[11px] font-['Cinzel'] font-bold uppercase tracking-[0.2em] text-[#38D9F5] mb-3">
              <Globe2 className="w-3.5 h-3.5" />
              <span>World-First Achievement Claimed Forever</span>
            </div>

            <div
              className={`legend-reveal-step w-20 h-20 rounded-2xl border flex items-center justify-center mb-4 shadow-xl nitro-rarity-pulse ${styleMeta.badgeBg} ${styleMeta.badgeBorder} ${styleMeta.glowShadow}`}
            >
              <LegendEmblemIcon iconName={entry.emblemIcon} className={`w-10 h-10 ${styleMeta.badgeText}`} />
            </div>

            <p className={`legend-reveal-step text-xs font-bold uppercase tracking-widest mb-1 ${rarityMeta.textClass}`}>
              {entry.rarity} · {entry.difficulty}
            </p>

            <h2
              id="global-legend-unlock-title"
              className="legend-reveal-step text-2xl font-black font-['Cinzel'] text-[#F2F7FF] tracking-wide text-balance"
            >
              {entry.name}
            </h2>

            <p className="legend-reveal-step text-xs sm:text-sm text-[#94A8C7] mt-2 max-w-md leading-relaxed">
              {entry.story}
            </p>

            <div className="legend-reveal-step mt-5 w-full rounded-xl bg-[#050816]/90 border border-[#FFD978]/50 p-4 shadow-[0_0_24px_rgba(251,191,36,0.18)]">
              <p className="text-[11px] uppercase tracking-wider text-[#94A8C7] mb-2">
                Equipped Worldwide Exclusive Nameplate
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <LegendTitleBadge
                  title={entry.titleTag}
                  style={entry.titleStyle}
                  emblemIcon={entry.emblemIcon}
                  size="md"
                />
                <span className="font-['Cinzel'] font-bold text-base text-[#F2F7FF]">
                  {user?.username || entry.ownership?.ownerUsername}
                </span>
              </div>
            </div>

            <div className="legend-reveal-step mt-4 grid grid-cols-2 gap-2 w-full text-xs font-mono tabular-nums">
              <div className="rounded-xl bg-[#0A132C] border border-[#A855F7]/50 p-2.5">
                <div className="text-[#38D9F5] font-bold flex items-center justify-center gap-1">
                  {entry.rewardPlayerXp > 0 ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />+{entry.rewardPlayerXp}
                    </>
                  ) : (
                    <>
                      <Crown className="w-3.5 h-3.5 text-[#FBBF24]" />Exclusive
                    </>
                  )}
                </div>
                <div className="text-[10px] text-[#94A8C7] mt-0.5">
                  {entry.rewardPlayerXp > 0 ? 'Player XP' : 'Worldwide Title'}
                </div>
              </div>
              <div className="rounded-xl bg-[#0A132C] border border-[#F59E0B]/50 p-2.5">
                <div className="text-[#FBBF24] font-bold flex items-center justify-center gap-1">
                  <Coins className="w-3.5 h-3.5" />+{entry.rewardGold}
                </div>
                <div className="text-[10px] text-[#94A8C7] mt-0.5">Gold</div>
              </div>
            </div>

            <p className="legend-reveal-step text-[11px] text-[#10B981] mt-4">
              A permanent Realm Herald announcement has etched your name across the Hall of Legends. No other player in the world can ever claim this title.
            </p>

            <div className="legend-reveal-step mt-5 flex flex-col sm:flex-row gap-2.5 w-full">
              <button
                type="button"
                onClick={handleOpenHall}
                className="cyber-btn lq-btn lq-btn-gold flex-1 py-2.5 px-4 font-['Cinzel'] font-bold text-xs tracking-wider whitespace-nowrap shrink-0"
              >
                <Crown className="w-4 h-4" />
                View in Hall of Legends
              </button>
              <button
                type="button"
                onClick={dismissGlobalUnlockCelebration}
                className="cyber-btn lq-btn lq-btn-secondary px-5 py-2.5 text-xs whitespace-nowrap shrink-0"
              >
                Continue Adventure
              </button>
            </div>
          </div>
        </div>
      )}
    </RpgModalWrapper>
  );
};
