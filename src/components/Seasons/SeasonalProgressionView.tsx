import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { getRpgAvatarForClass } from '../../assets/images';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import {
  AnimatedCounter,
  AnimatedProgressBar,
  RpgModalWrapper,
  RpgScrollReveal,
} from '../Motion/RpgMotionPrimitives';
import {
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Crown,
  Eye,
  Flame,
  History,
  Layers,
  Loader2,
  Lock,
  Shield,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';

const formatCountdown = (endsAtIso: string): string => {
  const endMs = new Date(endsAtIso).getTime();
  if (Number.isNaN(endMs)) return 'Active Season';
  const diff = Math.max(0, endMs - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hrs = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  if (days > 0) return `${days}d ${hrs}h remaining`;
  return `${hrs}h remaining`;
};

const REWARD_TYPE_LABELS: Record<string, string> = {
  cosmetic_crest: 'Cosmetic',
  cosmetic_frame: 'Cosmetic',
  cosmetic_banner: 'Cosmetic',
  cosmetic_outfit: 'Cosmetic',
  cosmetic_aura: 'Cosmetic',
  cosmetic: 'Cosmetic',
  title: 'Title',
  badge: 'Title',
  achievement: 'Title',
  relic: 'Collectible',
  card: 'Collectible Card',
  collectible_card: 'Collectible Card',
  card_pack: 'Collectible Card',
  gold: 'Gold',
};

const getRewardVisualMeta = (rewardType?: string) => {
  const label = REWARD_TYPE_LABELS[rewardType || ''] || 'Cosmetic';
  if (label === 'Gold') {
    return {
      label,
      icon: Coins,
      accentHex: '#FFB547',
      bgTint: 'from-[#FFB547]/20 via-[#111A24] to-[#050609]',
    };
  }
  if (label === 'Title') {
    return {
      label,
      icon: Award,
      accentHex: '#FF3CAC',
      bgTint: 'from-[#FF3CAC]/20 via-[#111A24] to-[#050609]',
    };
  }
  if (label === 'Collectible Card' || label === 'Collectible') {
    return {
      label,
      icon: Layers,
      accentHex: '#A3FF12',
      bgTint: 'from-[#A3FF12]/20 via-[#111A24] to-[#050609]',
    };
  }
  return {
    label,
    icon: Crown,
    accentHex: '#00E5FF',
    bgTint: 'from-[#00E5FF]/20 via-[#111A24] to-[#050609]',
  };
};

type TierFilter = 'all' | '1-15' | '16-35' | '36-50' | 'claimable';

export const SeasonalProgressionView: React.FC = () => {
  const {
    user,
    seasonState,
    seasonLoading,
    refreshSeasonState,
    claimSeasonChallenge,
    claimSeasonMilestone,
    unlockSeasonElite,
    seasonalRecap,
    refreshSeasonalRecap,
    openPublicProfile,
    setActiveTab,
    premiumCampaign,
    myPremiumPreReg,
    requestPreRegisterFlow,
  } = useGame();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [selectedTier, setSelectedTier] = useState<number>(1);
  const [showElitePreview, setShowElitePreview] = useState(false);
  const [showPremiumUnlockModal, setShowPremiumUnlockModal] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void refreshSeasonState(1);
    void refreshSeasonalRecap();
  }, []);

  useEffect(() => {
    if (seasonState?.playerProgress?.currentTier) {
      setSelectedTier(Math.max(1, seasonState.playerProgress.currentTier));
    }
  }, [seasonState?.playerProgress?.currentTier]);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const handleClaimChallenge = async (challengeId: string, title: string) => {
    setBusyId(challengeId);
    const res = await claimSeasonChallenge(challengeId);
    if (res.success) {
      showFeedback(
        'success',
        `Claimed ${title}${res.seasonXpAwarded ? ` (+${res.seasonXpAwarded} Season XP)` : ''}!`
      );
    } else {
      showFeedback('error', res.error || 'Could not claim seasonal mission.');
    }
    setBusyId(null);
  };

  const handleClaimMilestone = async (milestoneId: string, track: 'free' | 'elite') => {
    setBusyId(`${milestoneId}-${track}`);
    const res = await claimSeasonMilestone(milestoneId, track);
    if (res.success) {
      showFeedback('success', `Unlocked ${res.rewardLabel || 'Battle Pass Reward'}!`);
    } else {
      showFeedback('error', res.error || 'Could not claim Battle Pass reward.');
    }
    setBusyId(null);
  };

  const handleUnlockEliteFree = async () => {
    setCheckoutError(null);
    setBusyId('unlock-elite');
    const res = await unlockSeasonElite();
    if (res.success) {
      setShowPremiumUnlockModal(false);
      showFeedback('success', 'Premium Battle Pass unlocked free at Level 35!');
    } else {
      setCheckoutError(res.error || 'Reach Normal Battle Pass Level 35 to unlock free.');
    }
    setBusyId(null);
  };

  const handleCopyRecapSummary = async () => {
    if (!seasonalRecap) return;
    const vis = seasonalRecap.visibility;
    const parts = [
      `FITNESSFIGHT · ${seasonalRecap.seasonName}`,
      vis.xpAndLevels
        ? `Tier ${seasonalRecap.tierReached}/50 (${seasonalRecap.seasonXpGained.toLocaleString()} XP)`
        : null,
      vis.workouts ? `${seasonalRecap.verifiedWorkouts} verified workouts` : null,
      vis.activeDays ? `${seasonalRecap.activeDays} active days` : null,
      vis.personalRecords ? `${seasonalRecap.personalRecordsSet} PRs` : null,
      vis.rarestMilestone ? `Rarest: ${seasonalRecap.rarestMilestoneTitle}` : null,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(parts.join(' | '));
      showFeedback('success', 'Shareable Season Recap copied to clipboard!');
    } catch {
      showFeedback('success', parts.join(' | '));
    }
  };

  const scrollRailBy = (delta: number) => {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const jumpToTier = (tier: number) => {
    setTierFilter('all');
    setSelectedTier(tier);
    window.setTimeout(() => {
      const target = railRef.current?.querySelector(`[data-bp-tier="${tier}"]`) as HTMLElement | null;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }, 40);
  };

  const milestones = seasonState?.season?.milestones || [];
  const totalTiers = milestones.length || 50;

  const readyClaims = useMemo(() => {
    if (!seasonState) return [] as Array<{ milestoneId: string; track: 'free' | 'elite' }>;
    const claimedFree = new Set(seasonState.playerProgress.claimedMilestoneIds);
    const claimedElite = new Set(seasonState.playerProgress.claimedEliteMilestoneIds || []);
    const eliteActive = Boolean(seasonState.playerProgress.eliteUnlocked);
    const list: Array<{ milestoneId: string; track: 'free' | 'elite' }> = [];
    for (const ms of milestones) {
      if (seasonState.playerProgress.seasonXp < ms.requiredSeasonXp) continue;
      if (!claimedFree.has(ms.id)) {
        list.push({ milestoneId: ms.id, track: 'free' });
      }
      if (eliteActive && ms.eliteRewardLabel && !claimedElite.has(ms.id)) {
        list.push({ milestoneId: ms.id, track: 'elite' });
      }
    }
    return list;
  }, [milestones, seasonState]);

  const handleClaimAllReady = async () => {
    if (readyClaims.length === 0 || busyId) return;
    setBusyId('claim-all');
    let claimedNow = 0;
    for (const item of readyClaims) {
      const res = await claimSeasonMilestone(item.milestoneId, item.track);
      if (res.success) claimedNow += 1;
    }
    setBusyId(null);
    if (claimedNow > 0) {
      showFeedback(
        'success',
        `Claimed ${claimedNow} unlocked Battle Pass ${claimedNow === 1 ? 'reward' : 'rewards'}!`
      );
    } else {
      showFeedback('error', 'Could not claim available Battle Pass rewards right now.');
    }
  };

  const filteredMilestones = useMemo(() => {
    if (!seasonState) return [];
    const claimedFree = new Set(seasonState.playerProgress.claimedMilestoneIds);
    const claimedElite = new Set(seasonState.playerProgress.claimedEliteMilestoneIds || []);
    const eliteUnlocked = Boolean(seasonState.playerProgress.eliteUnlocked);
    return milestones.filter(ms => {
      if (tierFilter === '1-15') return ms.tier >= 1 && ms.tier <= 15;
      if (tierFilter === '16-35') return ms.tier >= 16 && ms.tier <= 35;
      if (tierFilter === '36-50') return ms.tier >= 36 && ms.tier <= 50;
      if (tierFilter === 'claimable') {
        const unlocked = seasonState.playerProgress.seasonXp >= ms.requiredSeasonXp;
        if (!unlocked) return false;
        const canClaimFree = !claimedFree.has(ms.id);
        const canClaimElite = eliteUnlocked && Boolean(ms.eliteRewardLabel) && !claimedElite.has(ms.id);
        return canClaimFree || canClaimElite;
      }
      return true;
    });
  }, [milestones, seasonState, tierFilter]);

  if (seasonLoading && !seasonState) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#A3AFBF] text-xs">
        <Loader2 className="w-6 h-6 animate-spin text-[#00E5FF]" />
        <span>Loading 50-Level Battle Pass...</span>
      </div>
    );
  }

  if (!seasonState) {
    return (
      <div className="lq-surface rounded-2xl p-8 text-center space-y-3">
        <Calendar className="w-7 h-7 text-[#00E5FF] mx-auto" />
        <p className="text-sm font-semibold text-[#F5F7FA]">Battle Pass unavailable right now.</p>
        <button
          type="button"
          onClick={() => void refreshSeasonState(1)}
          className="lq-btn lq-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { season, playerProgress, leaderboard, leaderboardPage, leaderboardTotalPages, history } =
    seasonState;
  const challenges = season.challenges || [];
  const nextMilestone = milestones.find(m => m.requiredSeasonXp > playerProgress.seasonXp) || null;
  const claimedFreeCount = milestones.filter(m =>
    playerProgress.claimedMilestoneIds.includes(m.id)
  ).length;
  const claimedEliteIds = new Set(playerProgress.claimedEliteMilestoneIds || []);
  const claimedEliteCount = milestones.filter(
    m => Boolean(m.eliteRewardLabel) && claimedEliteIds.has(m.id)
  ).length;
  const eliteUnlocked = Boolean(playerProgress.eliteUnlocked);
  const dailyXpToday = playerProgress.dailyXpEarnedToday ?? 0;
  const dailyXpCap = playerProgress.dailyXpCap ?? season.dailyXpCap ?? 350;
  const dailyCapPct = Math.min(100, Math.round((dailyXpToday / Math.max(1, dailyXpCap)) * 100));

  const activePreviewMilestone =
    milestones.find(m => m.tier === selectedTier) ||
    filteredMilestones[0] ||
    milestones[0] ||
    null;

  const previewUnlocked = activePreviewMilestone
    ? playerProgress.seasonXp >= activePreviewMilestone.requiredSeasonXp
    : false;
  const previewFreeClaimed = activePreviewMilestone
    ? playerProgress.claimedMilestoneIds.includes(activePreviewMilestone.id)
    : false;
  const previewEliteClaimed = activePreviewMilestone
    ? claimedEliteIds.has(activePreviewMilestone.id)
    : false;

  const FreePreviewMeta = getRewardVisualMeta(activePreviewMilestone?.rewardType);
  const ElitePreviewMeta = getRewardVisualMeta(activePreviewMilestone?.eliteRewardType);
  const FreePreviewIcon = FreePreviewMeta.icon;
  const ElitePreviewIcon = ElitePreviewMeta.icon;

  const landmarks = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

  return (
    <div className="space-y-8 pb-12">
      {/* 1. BATTLE PASS SEASON COMMAND HERO */}
      <FeatureBanner themeId="social" className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(125deg, rgba(0,229,255,0.08) 0px, rgba(0,229,255,0.08) 1px, transparent 1px, transparent 28px)',
            maskImage: 'radial-gradient(ellipse 85% 90% at 90% 10%, #000 10%, transparent 75%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 85% 90% at 90% 10%, #000 10%, transparent 75%)',
          }}
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 sm:gap-5">
            {/* Gaming-style Tier Emblem */}
            <div
              className={`w-18 h-18 sm:w-22 sm:h-22 rounded-2xl p-[2px] shrink-0 ${
                eliteUnlocked
                  ? 'bg-gradient-to-br from-[#FFB547] via-[#00E5FF] to-[#FF3CAC] shadow-[0_0_26px_rgba(255,181,71,0.3)]'
                  : 'bg-gradient-to-br from-[#00E5FF] to-[#15202B] shadow-[0_0_26px_rgba(0,229,255,0.28)]'
              }`}
            >
              <div className="w-full h-full rounded-[14px] bg-[#050609] flex flex-col items-center justify-center relative overflow-hidden">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#00E5FF]">
                  Tier
                </span>
                <span className="font-['Space_Grotesk'] font-black text-2xl sm:text-3xl text-[#F5F7FA] tabular-nums leading-none mt-0.5">
                  <AnimatedCounter
                    value={playerProgress.currentTier}
                    format={v => String(Math.round(v)).padStart(2, '0')}
                  />
                </span>
                <span className="text-[9px] font-mono text-[#687586] mt-0.5">/ {totalTiers}</span>
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#00E5FF]">
                  Season {season.seasonNumber} · Battle Pass
                </span>
                <span className="text-[#687586]" aria-hidden="true">·</span>
                <span className="text-[#F5F7FA] font-medium">{season.theme}</span>
                <span className="text-[#687586]" aria-hidden="true">·</span>
                <span className="text-[#00E5FF] font-mono inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  {formatCountdown(season.endsAt)}
                </span>
              </div>
              <h2 className="text-xl sm:text-3xl font-black font-['Space_Grotesk'] text-[#F5F7FA]">
                {season.name}
              </h2>
              <p className="text-xs sm:text-sm text-[#A3AFBF] max-w-2xl leading-relaxed">
                {season.description}
              </p>
            </div>
          </div>

          {/* Season XP & Daily Cap Telemetry */}
          <div className="lg:w-[340px] shrink-0 space-y-3 lg:pl-6 lg:border-l lg:border-[#1C2935]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-[#00E5FF] font-bold">
                  <AnimatedCounter value={playerProgress.seasonXp} /> Season XP
                </span>
                <span className="text-[#A3AFBF]">
                  {nextMilestone
                    ? `Next: ${nextMilestone.requiredSeasonXp.toLocaleString()} XP`
                    : 'Max Tier Reached'}
                </span>
              </div>
              <AnimatedProgressBar
                percentage={Math.min(100, playerProgress.completionPercent)}
                barClassName="bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]"
              />
              <div className="flex items-center justify-between text-[11px] text-[#A3AFBF] tabular-nums">
                <span>
                  Tier {playerProgress.currentTier} / {totalTiers}
                </span>
                <span className="text-[#00E5FF] font-semibold">
                  {playerProgress.completionPercent}% Pass Complete
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-[#1C2935] space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#A3AFBF] tabular-nums">
                <span>Daily Season XP Cap</span>
                <span className="text-[#A3FF12] font-semibold">
                  {dailyXpToday} / {dailyXpCap} XP
                </span>
              </div>
              <AnimatedProgressBar
                percentage={dailyCapPct}
                className="w-full h-1.5 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden"
                barClassName="bg-[#A3FF12]"
                shimmer={false}
              />
            </div>
          </div>
        </div>

        {/* Fair Play Guarantee + Action Strip */}
        <div className="relative z-10 mt-5 pt-4 border-t border-[#1C2935] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <p className="text-xs text-[#A3AFBF] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#00E5FF] shrink-0" />
            Fair-Play Pass: Free &amp; Premium tracks award Cosmetics, Collectible Cards, Titles, and Gold.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {readyClaims.length > 0 && (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleClaimAllReady()}
                className="lq-btn lq-btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 text-[#050609]" />
                {busyId === 'claim-all'
                  ? 'Claiming...'
                  : `Claim All Ready (${readyClaims.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowElitePreview(true)}
              className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#00E5FF]" />
              Preview Premium Track
            </button>
            {eliteUnlocked ? (
              <span className="px-3.5 py-2 rounded-xl bg-[#FFB547]/15 border border-[#FFB547]/50 text-xs font-bold text-[#FFB547] inline-flex items-center gap-1.5 whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Premium Pass Active
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCheckoutError(null);
                  setShowPremiumUnlockModal(true);
                }}
                className="lq-btn bg-[#FFB547] text-[#050609] hover:brightness-110 px-4 py-2 rounded-xl text-xs font-['Space_Grotesk'] font-black tracking-wider whitespace-nowrap cursor-pointer"
              >
                Unlock Premium Track (Lv.35 Free)
              </button>
            )}
          </div>
        </div>
      </FeatureBanner>

      {/* Single LIFEQUEST — Founding Member ₹99 Pre-Registration Callout */}
      <div className="rounded-2xl border border-[#FFB547]/35 bg-[#111A24] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider">
            <span className="text-[#FFB547] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FFB547]" />
              LIFEQUEST — Founding Member (₹99)
            </span>
            <span className="text-[#687586]">·</span>
            <span className="text-[#00E5FF] tabular-nums">
              {(premiumCampaign?.totalRegistered ?? 0).toLocaleString()} Pre-Registered
            </span>
          </div>
          <p className="text-xs text-[#A3AFBF]">
            Seasonal Battle Pass tracks remain free through Level 35 progression. Reserve your Founding Member status (₹99, ₹0 charged today) for early access and profile recognition.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('premium')}
            className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            View Details
          </button>
          {myPremiumPreReg &&
          (myPremiumPreReg.status === 'registered' ||
            myPremiumPreReg.status === 'converted_to_paid') ? (
            <span className="px-3 py-2 rounded-xl bg-[#A3FF12]/15 border border-[#A3FF12]/45 text-xs font-bold text-[#A3FF12] whitespace-nowrap">
              Registered
            </span>
          ) : (
            <button
              type="button"
              onClick={() =>
                requestPreRegisterFlow(premiumCampaign?.selectedPricing?.countryCode)
              }
              className="lq-btn bg-[#FFB547] text-[#050609] hover:brightness-110 px-4 py-2 rounded-xl text-xs font-['Space_Grotesk'] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer"
            >
              Pre-Register Free
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs text-center font-medium ${
            notice.type === 'error'
              ? 'bg-[#FF5263]/12 border-[#FF5263]/45 text-[#FF5263]'
              : 'bg-[#A3FF12]/12 border-[#A3FF12]/45 text-[#A3FF12]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* 2. HORIZONTAL DUAL-TRACK BATTLE PASS MATRIX (FREE FIRE-INSPIRED FITNESSFIGHT PASS) */}
      <section className="space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA] flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#FFB547]" />
              50-Level Reward Track
            </h3>
            <p className="text-xs text-[#A3AFBF] tabular-nums mt-0.5">
              Free Pass Claimed:{' '}
              <span className="text-[#00E5FF] font-semibold">
                {claimedFreeCount}/{totalTiers}
              </span>
              <span className="mx-2 text-[#687586]" aria-hidden="true">·</span>
              Elite Pass Claimed:{' '}
              <span className="text-[#FFB547] font-semibold">
                {claimedEliteCount}/{totalTiers}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Range Filter Controls */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#050609] border border-[#1C2935]">
              {(
                [
                  { id: 'all', label: 'All (1–50)' },
                  { id: '1-15', label: 'Tiers 1–15' },
                  { id: '16-35', label: 'Tiers 16–35' },
                  { id: '36-50', label: 'Tiers 36–50' },
                  { id: 'claimable', label: `Ready (${readyClaims.length})` },
                ] as const
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTierFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    tierFilter === f.id
                      ? 'bg-[#00E5FF] text-[#050609] font-bold border border-[#00E5FF] shadow-[0_2px_10px_rgba(0,229,255,0.3)]'
                      : 'text-[#A3AFBF] hover:text-[#F5F7FA]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Rail Scroll Buttons */}
            <div className="hidden md:flex items-center gap-1">
              <button
                type="button"
                aria-label="Scroll Battle Pass left"
                onClick={() => scrollRailBy(-440)}
                className="lq-btn lq-btn-secondary p-2 rounded-lg cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 text-[#00E5FF]" />
              </button>
              <button
                type="button"
                aria-label="Scroll Battle Pass right"
                onClick={() => scrollRailBy(440)}
                className="lq-btn lq-btn-secondary p-2 rounded-lg cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 text-[#00E5FF]" />
              </button>
            </div>
          </div>
        </div>

        {/* Landmark Quick-Jump Rail */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#A3AFBF] shrink-0">
            Milestones:
          </span>
          {landmarks.map(tier => {
            const reached = playerProgress.currentTier >= tier;
            const active = selectedTier === tier;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => jumpToTier(tier)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold tabular-nums transition-all cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#00E5FF] text-[#050609] shadow-[0_0_12px_rgba(0,229,255,0.4)]'
                    : reached
                    ? 'bg-[#111A24] border border-[#00E5FF]/60 text-[#00E5FF]'
                    : 'bg-[#0B1018] border border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA]'
                }`}
              >
                T{tier}
              </button>
            );
          })}
        </div>

        {/* Selected Tier Interactive Reward Spotlight */}
        {activePreviewMilestone && (
          <div className="lq-card rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-[#00E5FF]/35">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className="text-[#00E5FF] font-bold uppercase">
                  Tier {String(activePreviewMilestone.tier).padStart(2, '0')} Spotlight
                </span>
                <span className="text-[#687586]" aria-hidden="true">·</span>
                <span className="text-[#A3AFBF] tabular-nums">
                  {activePreviewMilestone.requiredSeasonXp.toLocaleString()} Season XP Required
                </span>
                <span className="text-[#687586]" aria-hidden="true">·</span>
                <span className={previewUnlocked ? 'text-[#A3FF12] font-semibold' : 'text-[#A3AFBF]'}>
                  {previewUnlocked ? 'Unlocked' : 'Locked'}
                </span>
              </div>
              <h4 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[#F5F7FA] truncate">
                {activePreviewMilestone.title}
              </h4>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center divide-y sm:divide-y-0 sm:divide-x divide-[#1C2935] rounded-xl bg-[#050609]/80 border border-[#1C2935] overflow-hidden shrink-0">
              {/* Free Preview Summary */}
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#111A24] border border-[#00E5FF]/35 flex items-center justify-center shrink-0">
                    <FreePreviewIcon className="w-4 h-4 text-[#00E5FF]" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase text-[#00E5FF] block">
                      Free · {FreePreviewMeta.label}
                    </span>
                    <span className="text-xs font-semibold text-[#F5F7FA] truncate block max-w-[190px]">
                      {activePreviewMilestone.rewardLabel}
                    </span>
                  </div>
                </div>
                {previewFreeClaimed ? (
                  <span className="text-[11px] font-semibold text-[#A3FF12] shrink-0">Claimed</span>
                ) : previewUnlocked ? (
                  <button
                    type="button"
                    disabled={busyId === `${activePreviewMilestone.id}-free`}
                    onClick={() => void handleClaimMilestone(activePreviewMilestone.id, 'free')}
                    className="lq-btn lq-btn-primary px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Claim Free
                  </button>
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#687586] shrink-0" />
                )}
              </div>

              {/* Elite Preview Summary */}
              {activePreviewMilestone.eliteRewardLabel && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#FFB547]/[0.05]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#111A24] border border-[#FFB547]/40 flex items-center justify-center shrink-0">
                      <ElitePreviewIcon className="w-4 h-4 text-[#FFB547]" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono uppercase text-[#FFB547] block">
                        Elite · {ElitePreviewMeta.label}
                      </span>
                      <span className="text-xs font-semibold text-[#F5F7FA] truncate block max-w-[190px]">
                        {activePreviewMilestone.eliteRewardLabel}
                      </span>
                    </div>
                  </div>
                  {previewEliteClaimed ? (
                    <span className="text-[11px] font-semibold text-[#A3FF12] shrink-0">Claimed</span>
                  ) : previewUnlocked && eliteUnlocked ? (
                    <button
                      type="button"
                      disabled={busyId === `${activePreviewMilestone.id}-elite`}
                      onClick={() => void handleClaimMilestone(activePreviewMilestone.id, 'elite')}
                      className="lq-btn bg-[#FFB547] text-[#050609] hover:brightness-110 px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Claim Elite
                    </button>
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#FFB547]/60 shrink-0" />
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Horizontal Dual-Track Battle Pass Matrix */}
        {filteredMilestones.length === 0 ? (
          <div className="lq-surface rounded-2xl py-10 text-center text-xs text-[#A3AFBF]">
            No Battle Pass tiers match this filter right now.
          </div>
        ) : (
          <div className="lq-surface rounded-2xl overflow-hidden flex border-[#1C2935]">
            {/* Pinned Track Legend Column */}
            <div className="hidden md:flex flex-col w-38 shrink-0 bg-[#0B1018] border-r border-[#1C2935] z-10">
              <div className="h-[78px] px-4 flex flex-col justify-center border-b border-[#1C2935]">
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#A3AFBF]">
                  Level Rail
                </span>
                <span className="font-['Space_Grotesk'] font-bold text-xs text-[#F5F7FA]">
                  Tier &amp; XP
                </span>
              </div>
              <div className="h-[164px] px-4 flex flex-col justify-center border-b border-[#1C2935] bg-gradient-to-r from-[#00E5FF]/[0.10] to-transparent">
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#00E5FF] font-bold">
                  Free Track
                </span>
                <span className="text-[11px] text-[#A3AFBF] mt-1">
                  Open to all champions
                </span>
              </div>
              <div className="h-[164px] px-4 flex flex-col justify-center bg-gradient-to-r from-[#FFB547]/[0.10] to-transparent">
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#FFB547] font-bold flex items-center gap-1">
                  <Crown className="w-3 h-3" />
                  Elite Pass
                </span>
                <span className="text-[11px] text-[#A3AFBF] mt-1">
                  {eliteUnlocked ? 'Pass Active' : 'Earned Unlock'}
                </span>
              </div>
            </div>

            {/* Scrollable Horizontal Tier Columns */}
            <div
              ref={railRef}
              className="flex-1 overflow-x-auto flex divide-x divide-[#1C2935] scroll-smooth bg-[#050609]"
            >
              {filteredMilestones.map(ms => {
                const unlocked = playerProgress.seasonXp >= ms.requiredSeasonXp;
                const freeClaimed = playerProgress.claimedMilestoneIds.includes(ms.id);
                const eliteClaimed = claimedEliteIds.has(ms.id);
                const freeBusy = busyId === `${ms.id}-free`;
                const eliteBusy = busyId === `${ms.id}-elite`;
                const isSelected = selectedTier === ms.tier;
                const isCurrentTier = playerProgress.currentTier === ms.tier;
                const isLandmark = ms.tier % 5 === 0;
                const freeMeta = getRewardVisualMeta(ms.rewardType);
                const eliteMeta = getRewardVisualMeta(ms.eliteRewardType);
                const FreeIcon = freeMeta.icon;
                const EliteIcon = eliteMeta.icon;

                return (
                  <div
                    key={ms.id}
                    data-bp-tier={ms.tier}
                    onClick={() => setSelectedTier(ms.tier)}
                    className={`w-[202px] sm:w-[216px] shrink-0 flex flex-col transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#111A24]/90' : 'hover:bg-[#0B1018]'
                    }`}
                  >
                    {/* Top Row: Numbered Tier Node + XP Progress Beam */}
                    <div className="h-[78px] px-3 flex flex-col justify-center items-center relative border-b border-[#1C2935]">
                      <div
                        aria-hidden="true"
                        className={`absolute left-0 right-0 top-[28px] h-[3px] ${
                          unlocked
                            ? 'bg-[#00E5FF]'
                            : 'bg-[#1C2935]'
                        }`}
                      />
                      <div
                        className={`relative z-10 w-9 h-9 rounded-xl flex items-center justify-center font-mono text-xs font-black tabular-nums border transition-all ${
                          isCurrentTier
                            ? 'bg-[#00E5FF] text-[#050609] border-[#F5F7FA] shadow-[0_0_18px_rgba(0,229,255,0.55)] scale-105'
                            : unlocked
                            ? 'bg-[#15202B] text-[#00E5FF] border-[#00E5FF]/60'
                            : isLandmark
                            ? 'bg-[#111A24] text-[#F5F7FA] border-[#FF3CAC]/60'
                            : 'bg-[#0B1018] text-[#A3AFBF] border-[#1C2935]'
                        }`}
                      >
                        {String(ms.tier).padStart(2, '0')}
                      </div>
                      <span className="mt-1 text-[10px] font-mono text-[#A3AFBF] tabular-nums">
                        {isCurrentTier ? 'CURRENT · ' : ''}
                        {ms.requiredSeasonXp.toLocaleString()} XP
                      </span>
                    </div>

                    {/* Middle Row: Free Pass Reward Cell */}
                    <div
                      className={`h-[156px] p-3.5 border-b border-[#1C2935] flex flex-col justify-between transition-colors ${
                        unlocked && !freeClaimed
                          ? 'bg-gradient-to-b from-[#00E5FF]/15 to-transparent'
                          : ''
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase font-bold text-[#00E5FF] truncate">
                            {freeMeta.label}
                          </span>
                          <FreeIcon
                            className="w-4 h-4 shrink-0"
                            style={{ color: freeMeta.accentHex }}
                          />
                        </div>
                        <p className="text-xs font-semibold text-[#F5F7FA] leading-snug line-clamp-2 min-h-[32px]">
                          {ms.rewardLabel}
                        </p>
                      </div>

                      {freeClaimed ? (
                        <div className="py-1.5 px-2.5 rounded-lg bg-[#A3FF12]/12 border border-[#A3FF12]/40 text-[11px] font-semibold text-[#A3FF12] flex items-center justify-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Claimed
                        </div>
                      ) : unlocked ? (
                        <button
                          type="button"
                          disabled={freeBusy}
                          onClick={e => {
                            e.stopPropagation();
                            void handleClaimMilestone(ms.id, 'free');
                          }}
                          className="lq-btn lq-btn-primary w-full py-1.5 px-3 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          {freeBusy ? '...' : 'Claim Free'}
                        </button>
                      ) : (
                        <div className="py-1.5 text-[10px] font-mono text-[#687586] flex items-center justify-center gap-1">
                          <Lock className="w-3 h-3" />
                          Tier {ms.tier}
                        </div>
                      )}
                    </div>

                    {/* Bottom Row: Elite Pass Reward Cell */}
                    <div
                      className={`h-[156px] p-3.5 flex flex-col justify-between transition-colors ${
                        unlocked && eliteUnlocked && !eliteClaimed
                          ? 'bg-gradient-to-b from-[#FFB547]/18 to-[#FFB547]/[0.03]'
                          : 'bg-gradient-to-b from-[#FFB547]/[0.05] to-transparent'
                      }`}
                    >
                      {ms.eliteRewardLabel ? (
                        <>
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono uppercase font-bold text-[#FFB547] truncate">
                                {eliteMeta.label}
                              </span>
                              <EliteIcon className="w-4 h-4 text-[#FFB547] shrink-0" />
                            </div>
                            <p className="text-xs font-semibold text-[#F5F7FA] leading-snug line-clamp-2 min-h-[32px]">
                              {ms.eliteRewardLabel}
                            </p>
                          </div>

                          {eliteClaimed ? (
                            <div className="py-1.5 px-2.5 rounded-lg bg-[#A3FF12]/12 border border-[#A3FF12]/40 text-[11px] font-semibold text-[#A3FF12] flex items-center justify-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Claimed
                            </div>
                          ) : unlocked && eliteUnlocked ? (
                            <button
                              type="button"
                              disabled={eliteBusy}
                              onClick={e => {
                                e.stopPropagation();
                                void handleClaimMilestone(ms.id, 'elite');
                              }}
                              className="lq-btn bg-[#FFB547] text-[#050609] hover:brightness-110 w-full py-1.5 px-3 rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              {eliteBusy ? '...' : 'Claim Elite'}
                            </button>
                          ) : (
                            <div className="py-1.5 text-[10px] font-mono text-[#FFB547]/75 flex items-center justify-center gap-1">
                              <Lock className="w-3 h-3" />
                              {eliteUnlocked ? `Tier ${ms.tier}` : 'Elite Pass'}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="m-auto text-[11px] text-[#687586] font-mono">
                          Free Tier Only
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 3. SEASONAL MISSIONS & STANDINGS SPLIT */}
      <RpgScrollReveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Seasonal Missions */}
          <section className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1C2935]">
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#00E5FF]" />
                Seasonal Missions
              </h3>
              <span className="text-xs text-[#A3AFBF]">Earn Battle Pass XP</span>
            </div>

            <div className="lq-surface rounded-2xl divide-y divide-[#1C2935]">
              {challenges.map(ch => {
                const chProg = playerProgress.challengeProgress?.[ch.id] || {
                  current: 0,
                  target: ch.targetCount,
                  completed: false,
                  claimed: false,
                };
                const pct = Math.min(100, Math.round((chProg.current / Math.max(1, chProg.target)) * 100));
                const isBusy = busyId === ch.id;
                return (
                  <div key={ch.id} className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="uppercase tracking-wider font-bold text-[#00E5FF]">
                            {ch.cadence === 'weekly' ? 'Weekly Mission' : 'Season Objective'}
                          </span>
                          <span className="text-[#687586]" aria-hidden="true">·</span>
                          <span className="font-mono text-[#00E5FF] tabular-nums font-semibold">
                            +{ch.seasonalXpReward} Season XP
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-[#F5F7FA] mt-0.5">{ch.title}</h4>
                        <p className="text-xs text-[#A3AFBF] mt-0.5">{ch.description}</p>
                      </div>

                      {chProg.claimed ? (
                        <span className="text-[11px] font-semibold text-[#A3FF12] flex items-center gap-1 whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Claimed
                        </span>
                      ) : chProg.completed ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleClaimChallenge(ch.id, ch.title)}
                          className="lq-btn lq-btn-primary px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isBusy ? 'Claiming...' : 'Claim XP'}
                        </button>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-mono text-[#A3AFBF] tabular-nums">
                        <span>Progress</span>
                        <span>
                          {Math.min(chProg.current, chProg.target)} / {chProg.target} ({pct}%)
                        </span>
                      </div>
                      <AnimatedProgressBar
                        percentage={pct}
                        className="w-full h-2 rounded-full bg-[#050609] overflow-hidden border border-[#1C2935]"
                        barClassName={
                          chProg.completed
                            ? 'bg-[#A3FF12]'
                            : 'bg-[#00E5FF]'
                        }
                        shimmer={false}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Season Standings & Past Seasons */}
          <section className="lg:col-span-6 space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1C2935]">
                <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#00E5FF]" />
                  Season Standings
                </h3>
                <span className="text-xs text-[#A3AFBF] tabular-nums font-mono">
                  Page {leaderboardPage} / {leaderboardTotalPages}
                </span>
              </div>

              {leaderboard.length === 0 ? (
                <div className="lq-surface rounded-2xl py-8 px-4 text-center text-xs text-[#A3AFBF]">
                  Complete verified workouts, habits, or boss strikes to enter Season {season.seasonNumber} standings.
                </div>
              ) : (
                <div className="lq-surface rounded-2xl divide-y divide-[#1C2935] overflow-hidden">
                  {leaderboard.map(row => {
                    const isCurrent = Boolean(user && row.userId === user.id);
                    return (
                      <button
                        key={`${row.userId}-${row.rank}`}
                        type="button"
                        onClick={() => openPublicProfile(row.userId)}
                        className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isCurrent ? 'bg-[#111A24]' : 'hover:bg-[#111A24]/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 text-center font-mono font-bold text-xs text-[#00E5FF] tabular-nums shrink-0">
                            #{row.rank}
                          </span>
                          <img
                            src={getRpgAvatarForClass(row.characterClass || 'Warrior')}
                            alt={row.username}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover object-top border border-[#1C2935] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#F5F7FA] truncate">
                              {row.username}
                              {isCurrent ? ' (You)' : ''}
                            </p>
                            <p className="text-[11px] text-[#A3AFBF] truncate tabular-nums">
                              Tier {row.currentTier} · {row.completionPercent}% complete
                            </p>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-xs text-[#00E5FF] tabular-nums shrink-0">
                          {row.seasonXp.toLocaleString()} XP
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {leaderboardTotalPages > 1 && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={leaderboardPage <= 1}
                    onClick={() => void refreshSeasonState(leaderboardPage - 1)}
                    className="lq-btn lq-btn-secondary px-3 py-1.5 rounded-lg text-xs disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={leaderboardPage >= leaderboardTotalPages}
                    onClick={() => void refreshSeasonState(leaderboardPage + 1)}
                    className="lq-btn lq-btn-secondary px-3 py-1.5 rounded-lg text-xs disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {history.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2 pb-2 border-b border-[#1C2935]">
                  <History className="w-4 h-4 text-[#00E5FF]" />
                  Season History Archive
                </h3>
                <div className="lq-surface rounded-2xl divide-y divide-[#1C2935]">
                  {history.map(arch => (
                    <div key={arch.seasonId} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-['Space_Grotesk'] font-bold text-xs text-[#00E5FF]">
                          {arch.name}
                        </span>
                        {arch.playerSummary && (
                          <span className="text-[11px] font-mono text-[#F5F7FA] tabular-nums">
                            Tier {arch.playerSummary.tierReached} · {arch.playerSummary.seasonXp.toLocaleString()} XP
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#A3AFBF] tabular-nums">
                        {arch.playerSummary?.rank ? `Final Rank #${arch.playerSummary.rank} · ` : ''}
                        {arch.totalParticipants} participants · Champion: {arch.topPlayers?.[0]?.username || 'Realm Vanguard'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </RpgScrollReveal>

      {/* 4. SEASONAL RECAP STRIP */}
      {seasonalRecap && (
        <RpgScrollReveal delay={0.05}>
          <section className="lq-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1C2935]">
              <div>
                <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#00E5FF]" />
                  Seasonal Performance Recap
                </h3>
                <p className="text-xs text-[#A3AFBF] mt-0.5">
                  {seasonalRecap.seasonName} · Verified progression chronicle
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyRecapSummary()}
                className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#00E5FF]" />
                Copy Share Card
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-6 font-mono tabular-nums">
              {seasonalRecap.visibility.workouts && (
                <div>
                  <span className="text-[10px] uppercase text-[#A3AFBF] block">Verified Workouts</span>
                  <span className="text-xl font-black text-[#F5F7FA]">{seasonalRecap.verifiedWorkouts}</span>
                </div>
              )}
              {seasonalRecap.visibility.activeDays && (
                <div>
                  <span className="text-[10px] uppercase text-[#A3AFBF] block">Active Days</span>
                  <span className="text-xl font-black text-[#A3FF12]">{seasonalRecap.activeDays}</span>
                </div>
              )}
              {seasonalRecap.visibility.personalRecords && (
                <div>
                  <span className="text-[10px] uppercase text-[#A3AFBF] block">Personal Records</span>
                  <span className="text-xl font-black text-[#FFB547]">{seasonalRecap.personalRecordsSet}</span>
                </div>
              )}
              {seasonalRecap.visibility.xpAndLevels && (
                <div>
                  <span className="text-[10px] uppercase text-[#A3AFBF] block">Season XP · Tier</span>
                  <span className="text-xl font-black text-[#00E5FF]">
                    T{seasonalRecap.tierReached} · {seasonalRecap.seasonXpGained.toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          </section>
        </RpgScrollReveal>
      )}

      {/* Elite Track Preview Modal */}
      <RpgModalWrapper
        isOpen={showElitePreview}
        onClose={() => setShowElitePreview(false)}
        panelClassName="w-full max-w-2xl"
      >
        <div className="lq-surface-elevated rounded-2xl max-h-[85vh] overflow-y-auto p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1C2935]">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#FFB547]" />
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                Elite Battle Pass Track Preview
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowElitePreview(false)}
              className="text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
              aria-label="Close Elite Preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#A3AFBF]">
            All Premium Battle Pass rewards are cosmetics, collectible cards, titles, and Gold—zero competitive pay-to-win stats.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {milestones
              .filter(ms => Boolean(ms.eliteRewardLabel))
              .map(ms => (
                <div
                  key={`prev-${ms.id}`}
                  className="p-3 rounded-xl bg-[#050609] border border-[#FFB547]/35 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono text-[#FFB547] block">
                      Tier {ms.tier}
                    </span>
                    <span className="font-bold text-[#F5F7FA] truncate block">
                      {ms.eliteRewardLabel}
                    </span>
                  </div>
                  <span className="text-[10px] text-[#00E5FF] shrink-0">
                    {REWARD_TYPE_LABELS[ms.eliteRewardType || 'cosmetic_crest'] || ms.eliteRewardType}
                  </span>
                </div>
              ))}
          </div>
        </div>
      </RpgModalWrapper>

      {/* Level 35 Free Premium Battle Pass Unlock Modal */}
      <RpgModalWrapper
        isOpen={showPremiumUnlockModal}
        onClose={() => setShowPremiumUnlockModal(false)}
        panelClassName="w-full max-w-lg"
      >
        <div className="lq-surface-elevated rounded-2xl p-6 space-y-5 border border-[#1C2935]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1C2935]">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#FFB547]" />
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                Unlock Premium Battle Pass
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowPremiumUnlockModal(false)}
              className="text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
              aria-label="Close Premium Unlock modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl bg-[#050609] border border-[#1C2935] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF] font-bold">
                  Earned Through Gameplay
                </span>
                <span className="text-xs font-mono text-[#F5F7FA] tabular-nums">
                  Tier {playerProgress.currentTier} / 35
                </span>
              </div>
              <p className="text-xs text-[#A3AFBF]">
                Reach <strong className="text-[#F5F7FA]">Normal Battle Pass Level 35</strong> through verified workouts, quests, and dungeon runs to unlock the Elite Cosmetic Track free.
              </p>
              <AnimatedProgressBar
                percentage={Math.min(100, Math.round((playerProgress.currentTier / 35) * 100))}
                className="w-full h-2 rounded-full bg-[#0B1018] border border-[#1C2935] overflow-hidden"
                barClassName="bg-[#00E5FF]"
                shimmer={false}
              />
              <button
                type="button"
                disabled={playerProgress.currentTier < 35 || busyId === 'unlock-elite'}
                onClick={() => void handleUnlockEliteFree()}
                className="lq-btn lq-btn-primary w-full py-2.5 text-xs font-bold disabled:opacity-45 cursor-pointer"
              >
                {busyId === 'unlock-elite'
                  ? 'Unlocking Free...'
                  : playerProgress.currentTier >= 35
                  ? 'Unlock Free (Level 35 Reached)'
                  : `${35 - playerProgress.currentTier} Tiers Remaining for Free Unlock`}
              </button>
            </div>

            {checkoutError && (
              <div className="rounded-xl bg-[#FF5263]/12 border border-[#FF5263]/45 p-3 text-xs text-[#FF5263]">
                {checkoutError}
              </div>
            )}
          </div>
        </div>
      </RpgModalWrapper>
    </div>
  );
};
