import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { useGame } from '../../context/GameContext';
import {
  AlertCircle,
  Award,
  Scroll,
  Flame,
  Dumbbell,
  Camera,
  Compass,
  Users,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import {
  AnimatedCounter,
  AnimatedProgressBar,
  LQ_EASE,
  RpgStaggerGrid,
  RpgStaggerItem,
} from '../Motion/RpgMotionPrimitives';

export const AchievementsView: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { achievements, claimAchievement } = useGame();
  const prefersReduced = useReducedMotion();
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [justClaimed, setJustClaimed] = useState<{
    id: string;
    name: string;
    xp: number;
  } | null>(null);
  const rewardBannerRef = useRef<HTMLDivElement | null>(null);

  const getAchievementIcon = (iconName: string) => {
    switch (iconName) {
      case 'Scroll':
        return Scroll;
      case 'Flame':
        return Flame;
      case 'Dumbbell':
      case 'Hammer':
      case 'Swords':
        return Dumbbell;
      case 'Camera':
        return Camera;
      case 'Compass':
        return Compass;
      case 'Users':
        return Users;
      default:
        return Award;
    }
  };

  useEffect(() => {
    if (!justClaimed || prefersReduced || !rewardBannerRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        rewardBannerRef.current,
        { scale: 0.92, y: 10, opacity: 0 },
        { scale: 1, y: 0, opacity: 1, duration: 0.4, ease: 'back.out(1.6)' }
      );
    }, rewardBannerRef);
    return () => ctx.revert();
  }, [justClaimed, prefersReduced]);

  const handleClaim = async (id: string) => {
    setClaimError(null);
    setClaimingId(id);
    try {
      const targetAch = achievements.find(a => a.id === id);
      const res = await claimAchievement(id);
      if (!res.success && res.error) {
        setClaimError(res.error);
      } else if (res.success && targetAch) {
        setJustClaimed({
          id,
          name: targetAch.name,
          xp: res.xpAwarded ?? targetAch.rewardPlayerXp,
        });
        window.setTimeout(() => setJustClaimed(null), 4200);
      }
    } finally {
      setClaimingId(null);
    }
  };

  const unlockedCount = achievements.filter(a => a.unlocked || a.progress >= a.maxProgress).length;
  const claimedCount = achievements.filter(a => a.claimed).length;

  return (
    <div className="space-y-6 pb-12">
      {/* Banner / Progress Toolbar */}
      <div
        data-tutorial-id="achievements-rewards"
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#A855F7]/40 shadow-[0_16px_40px_-14px_rgba(168,85,247,0.28)] rounded-2xl ${
          embedded
            ? 'bg-gradient-to-r from-[#0E0B26] via-[#091432] to-[#070B1E] p-4 sm:p-5'
            : 'bg-gradient-to-r from-[#130C33] via-[#0B1536] to-[#070B1E] p-6'
        }`}
      >
        <div>
          <span className="font-['Cinzel'] font-bold text-[11px] uppercase tracking-widest text-[#C084FC] block mb-1">
            Heroic Milestones · Nitro Honors
          </span>
          <h2 className={`${embedded ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'} font-black font-['Cinzel'] text-[#F2F7FF]`}>
            ACHIEVEMENTS &amp; REWARDS
          </h2>
          <p className="text-xs sm:text-sm text-[#94A8C7] max-w-2xl mt-1">
            Conquer permanent milestones across habits, training, and exploration to earn trophy XP bounties.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
          <div className="text-right">
            <span className="text-[11px] text-[#94A8C7] block">Unlocked</span>
            <span className="font-mono font-bold text-[#FBBF24]">
              <AnimatedCounter value={unlockedCount} /> / {achievements.length}
            </span>
          </div>
          <div className="w-px h-7 bg-[#1E3A63]" />
          <div className="text-right">
            <span className="text-[11px] text-[#94A8C7] block">Claimed</span>
            <span className="font-mono font-bold text-[#00D9FF]">
              <AnimatedCounter value={claimedCount} /> / {achievements.length}
            </span>
          </div>
        </div>
      </div>

      {/* Animated XP Reward Celebration Banner */}
      <AnimatePresence>
        {justClaimed && (
          <motion.div
            ref={rewardBannerRef}
            initial={prefersReduced ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: LQ_EASE }}
            className="rounded-2xl border border-[#FFD978]/70 bg-gradient-to-r from-[#24133D]/95 via-[#101B42]/95 to-[#071128]/95 p-4 flex items-center justify-between gap-4 shadow-[0_14px_38px_-10px_rgba(168,85,247,0.55)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#FFD978]/15 border border-[#FFD978]/65 flex items-center justify-center text-[#FFD978] nitro-rarity-pulse shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#FFD978] font-bold">
                  Trophy Bounty Credited
                </p>
                <p className="text-sm font-['Cinzel'] font-black text-[#F2F7FF] truncate">
                  {justClaimed.name}
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-xl bg-[#050816] border border-[#00D9FF]/60 font-mono font-black text-sm text-[#00D9FF] tabular-nums shrink-0 shadow-[0_0_16px_rgba(0,217,255,0.35)]">
              +{justClaimed.xp.toLocaleString()} XP
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {claimError && (
        <div className="rounded-xl border border-[#F43F5E]/45 bg-[#F43F5E]/10 p-3.5 flex items-center gap-2 text-xs text-[#F2F7FF]">
          <AlertCircle className="w-4 h-4 text-[#F43F5E] shrink-0" />
          <span>{claimError}</span>
        </div>
      )}

      {/* Achievement Cards Grid */}
      <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {achievements.map(ach => {
          const Icon = getAchievementIcon(ach.icon);
          const isUnlocked = ach.unlocked || ach.progress >= ach.maxProgress;
          const isClaimed = ach.claimed;
          const pct = Math.min(100, Math.round((ach.progress / ach.maxProgress) * 100));
          const isLegendaryTier = ach.rewardPlayerXp >= 250;
          const isRareTier = ach.rewardPlayerXp >= 120 && !isLegendaryTier;

          return (
            <RpgStaggerItem key={ach.id}>
              <div
                className={`cyber-card-hover h-full p-5 rounded-2xl border flex flex-col justify-between transition-all ${
                  isClaimed
                    ? 'bg-[#070B1E]/88 border-[#1E3A63] text-[#94A8C7]'
                    : isUnlocked
                    ? `nitro-holo-card bg-gradient-to-b from-[#161038] to-[#080E27] ${
                        isLegendaryTier
                          ? 'border-[#FBBF24]/80 shadow-[0_0_28px_rgba(251,191,36,0.28)]'
                          : 'border-[#A855F7]/75 shadow-[0_0_28px_rgba(168,85,247,0.32)]'
                      }`
                    : isLegendaryTier
                    ? 'bg-[#080D24] border-[#F59E0B]/40 hover:border-[#FBBF24]/75'
                    : isRareTier
                    ? 'bg-[#080D24] border-[#A855F7]/35 hover:border-[#00D9FF]/75'
                    : 'bg-[#070B1E] border-[#1E3A63] hover:border-[#00D9FF]/70'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-transform duration-300 ${
                        isUnlocked
                          ? isLegendaryTier
                            ? 'bg-[#1D1308] border-[#FBBF24]/70 text-[#FFD978] nitro-rarity-pulse shadow-[0_0_18px_rgba(251,191,36,0.35)]'
                            : 'bg-[#140E33] border-[#A855F7]/70 text-[#E879F9] nitro-rarity-pulse shadow-[0_0_18px_rgba(168,85,247,0.35)]'
                          : 'bg-[#050816] border-[#1E3A63] text-[#647A9E]'
                      }`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-[11px] font-mono font-bold uppercase tracking-wider block ${
                          isClaimed
                            ? 'text-[#10B981]'
                            : isUnlocked
                            ? 'text-[#FFD978]'
                            : 'text-[#647A9E]'
                        }`}
                      >
                        {isClaimed ? 'Claimed' : isUnlocked ? 'Unlocked' : 'In Progress'}
                      </span>
                      {(isLegendaryTier || isRareTier) && (
                        <span
                          className={`text-[9px] font-mono uppercase tracking-widest ${
                            isLegendaryTier ? 'text-[#FBBF24]' : 'text-[#C084FC]'
                          }`}
                        >
                          {isLegendaryTier ? 'Legendary Tier' : 'Rare Tier'}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="font-['Cinzel'] font-bold text-base text-[#F2F7FF] mb-1">{ach.name}</h3>
                  <p className="text-xs text-[#94A8C7] leading-relaxed mb-4">{ach.description}</p>
                </div>

                <div className="pt-3 border-t border-[#1E3A63] space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-[#38D9F5] font-semibold">+{ach.rewardPlayerXp} Player XP</span>
                    <span className="text-[#94A8C7] font-semibold">
                      {ach.progress} / {ach.maxProgress}
                    </span>
                  </div>

                  {isUnlocked && !isClaimed ? (
                    <button
                      type="button"
                      disabled={claimingId === ach.id}
                      onClick={() => handleClaim(ach.id)}
                      className="cyber-btn lq-btn lq-btn-gold w-full py-2.5 font-['Cinzel'] font-bold text-xs tracking-wider"
                    >
                      {claimingId === ach.id ? 'CLAIMING...' : 'CLAIM TROPHY BOUNTY'}
                    </button>
                  ) : isClaimed ? (
                    <div className="text-center py-1.5 text-xs font-semibold text-[#10B981] flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Bounty Claimed
                    </div>
                  ) : (
                    <AnimatedProgressBar
                      percentage={pct}
                      className="w-full bg-[#050816] h-2 rounded-full overflow-hidden border border-[#1E3A63]"
                      barClassName={
                        isLegendaryTier
                          ? 'bg-gradient-to-r from-[#F59E0B] via-[#FFD978] to-[#A855F7]'
                          : 'bg-gradient-to-r from-[#A855F7] via-[#1677FF] to-[#00D9FF]'
                      }
                    />
                  )}
                </div>
              </div>
            </RpgStaggerItem>
          );
        })}
      </RpgStaggerGrid>
    </div>
  );
};

