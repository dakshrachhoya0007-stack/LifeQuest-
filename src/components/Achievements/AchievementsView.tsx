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
    <div className="lq-achievements-view space-y-6 pb-12">
      {/* Banner / Progress Toolbar */}
      <div
        data-tutorial-id="achievements-rewards"
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#F59E0B]/35 shadow-[0_16px_40px_-14px_rgba(245,158,11,0.2)] rounded-2xl ${
          embedded
            ? 'bg-[#0D111A] p-4 sm:p-5'
            : 'bg-[#131926] p-6'
        }`}
      >
        <div>
          <span className="font-['Space_Grotesk'] font-bold text-[11px] uppercase tracking-widest text-[#FBBF24] block mb-0.5">
            Milestones
          </span>
          <h2 className={`${embedded ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'} font-black font-['Space_Grotesk'] text-[#F8FAFC]`}>
            ACHIEVEMENTS &amp; REWARDS
          </h2>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
          <div className="text-right">
            <span className="text-[11px] text-[#CBD5E1] block">Unlocked</span>
            <span className="font-mono font-bold text-[#FBBF24]">
              <AnimatedCounter value={unlockedCount} /> / {achievements.length}
            </span>
          </div>
          <div className="w-px h-7 bg-[#222B3B]" />
          <div className="text-right">
            <span className="text-[11px] text-[#CBD5E1] block">Claimed</span>
            <span className="font-mono font-bold text-[#34D399]">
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
            className="rounded-2xl border border-[#F59E0B]/70 bg-[#131926] p-4 flex items-center justify-between gap-4 shadow-[0_14px_38px_-10px_rgba(245,158,11,0.28)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/65 flex items-center justify-center text-[#FBBF24] nitro-rarity-pulse shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#FBBF24] font-bold">
                  Milestone Reward Credited
                </p>
                <p className="text-sm font-['Space_Grotesk'] font-black text-[#F8FAFC] truncate">
                  {justClaimed.name}
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-xl bg-[#07090F] border border-[#3B82F6]/60 font-mono font-black text-sm text-[#60A5FA] tabular-nums shrink-0 shadow-[0_0_16px_rgba(59,130,246,0.25)]">
              +{justClaimed.xp.toLocaleString()} XP
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {claimError && (
        <div className="rounded-xl border border-[#EF4444]/45 bg-[#EF4444]/10 p-3.5 flex items-center gap-2 text-xs text-[#F8FAFC]">
          <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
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
                    ? 'bg-[#0D111A]/90 border-[#222B3B] text-[#CBD5E1]'
                    : isUnlocked
                    ? `nitro-holo-card bg-[#131926] ${
                        isLegendaryTier
                          ? 'border-[#F59E0B]/80 shadow-[0_0_24px_rgba(245,158,11,0.22)]'
                          : 'border-[#A855F7]/75 shadow-[0_0_24px_rgba(168,85,247,0.22)]'
                      }`
                    : isLegendaryTier
                    ? 'bg-[#0D111A] border-[#F59E0B]/40 hover:border-[#F59E0B]/75'
                    : isRareTier
                    ? 'bg-[#0D111A] border-[#A855F7]/35 hover:border-[#3B82F6]/75'
                    : 'bg-[#0D111A] border-[#222B3B] hover:border-[#3B82F6]/70'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-transform duration-300 ${
                        isUnlocked
                          ? isLegendaryTier
                            ? 'bg-[#192233] border-[#F59E0B]/70 text-[#FBBF24] nitro-rarity-pulse shadow-[0_0_18px_rgba(245,158,11,0.25)]'
                            : 'bg-[#192233] border-[#A855F7]/70 text-[#C084FC] nitro-rarity-pulse shadow-[0_0_18px_rgba(168,85,247,0.25)]'
                          : 'bg-[#07090F] border-[#222B3B] text-[#64748B]'
                      }`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-[11px] font-mono font-bold uppercase tracking-wider block ${
                          isClaimed
                            ? 'text-[#34D399]'
                            : isUnlocked
                            ? 'text-[#FBBF24]'
                            : 'text-[#64748B]'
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
                          {isLegendaryTier ? 'Legendary' : 'Rare'}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] mb-1">{ach.name}</h3>
                  <p className="text-xs text-[#A3AFBF] leading-relaxed mb-4">{ach.description}</p>
                </div>

                <div className="pt-3 border-t border-[#1C2935] space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-[#00E5FF] font-semibold">+{ach.rewardPlayerXp} XP</span>
                    <span className="text-[#A3AFBF] font-semibold">
                      {ach.progress} / {ach.maxProgress}
                    </span>
                  </div>

                  {isUnlocked && !isClaimed ? (
                    <button
                      type="button"
                      disabled={claimingId === ach.id}
                      onClick={() => handleClaim(ach.id)}
                      className="cyber-btn lq-btn lq-btn-gold w-full py-2.5 font-['Space_Grotesk'] font-bold text-xs tracking-wider"
                    >
                      {claimingId === ach.id ? 'CLAIMING...' : 'CLAIM REWARD'}
                    </button>
                  ) : isClaimed ? (
                    <div className="text-center py-1.5 text-xs font-semibold text-[#A3FF12] flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Claimed
                    </div>
                  ) : (
                    <AnimatedProgressBar
                      percentage={pct}
                      className="w-full bg-[#050609] h-2 rounded-full overflow-hidden border border-[#1C2935]"
                      barClassName={
                        isLegendaryTier
                          ? 'bg-gradient-to-r from-[#FFB547] to-[#FF3CAC]'
                          : isRareTier
                          ? 'bg-gradient-to-r from-[#FF3CAC] to-[#00E5FF]'
                          : 'bg-[#00E5FF]'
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

