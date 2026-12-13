import React, { useMemo, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { RARITY_FRAME_META, TITLE_STYLE_META } from '../../data/globalLegendsData';
import { HallOfLegendsStatus } from '../../types/game';
import { LegendEmblemIcon, LegendTitleBadge } from '../Social/LegendTitleBadge';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import {
  AnimatedProgressBar,
  RpgStaggerGrid,
  RpgStaggerItem,
} from '../Motion/RpgMotionPrimitives';
import {
  Crown,
  Lock,
  Coins,
  RefreshCw,
  Globe2,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Scroll,
} from 'lucide-react';

export const HallOfLegendsView: React.FC = () => {
  const {
    hallOfLegends,
    legendAnnouncements,
    hallLoading,
    refreshHallOfLegends,
    claimGlobalExclusiveAchievement,
    equipGlobalLegendTitle,
    openPublicProfile,
    user,
  } = useGame();

  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'claimed'>('all');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const summary = useMemo(() => {
    const claimedCount = hallOfLegends.filter(h => h.status === 'claimed').length;
    const readyCount = hallOfLegends.filter(h => h.eligibleToClaim).length;
    return {
      total: hallOfLegends.length,
      claimedCount,
      availableCount: hallOfLegends.length - claimedCount,
      readyCount,
    };
  }, [hallOfLegends]);

  const filteredEntries = useMemo(() => {
    return hallOfLegends.filter(entry => {
      if (statusFilter === 'available' && entry.status === 'claimed') return false;
      if (statusFilter === 'claimed' && entry.status !== 'claimed') return false;
      return true;
    });
  }, [hallOfLegends, statusFilter]);

  const handleClaim = async (achievementId: string) => {
    setFeedback(null);
    setClaimingId(achievementId);
    try {
      const res = await claimGlobalExclusiveAchievement(achievementId);
      if (!res.success) {
        setFeedback({
          type: 'error',
          text: res.error || 'Could not claim this Worldwide Title.',
        });
      } else {
        setFeedback({
          type: 'success',
          text: 'You are now the sole permanent owner of this Worldwide Title!',
        });
      }
    } finally {
      setClaimingId(null);
    }
  };

  const handleEquipToggle = async (achievementId: string) => {
    const isAlreadyEquipped = user?.legendAchievementId === achievementId;
    const res = await equipGlobalLegendTitle(isAlreadyEquipped ? null : achievementId);
    if (!res.success && res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  };

  const statusText = (status: HallOfLegendsStatus, eligibleToClaim: boolean, ownedByMe: boolean) => {
    if (status === 'claimed') return ownedByMe ? 'CLAIMED BY YOU' : 'CLAIMED FOREVER';
    if (eligibleToClaim) return 'READY TO CLAIM';
    return 'UNCLAIMED · IN PROGRESS';
  };

  return (
    <div className="space-y-6 pb-12">
      <FeatureBanner themeId="achievements">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs mb-1.5">
              <span className="font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#00E5FF] flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5" />
                One-Player-Only Worldwide Registry
              </span>
              <span className="text-[#687586]" aria-hidden="true">·</span>
              <span className="text-[#A3AFBF] tabular-nums">
                {summary.claimedCount}/{summary.total} Claimed Globally
              </span>
              {summary.readyCount > 0 && (
                <>
                  <span className="text-[#687586]" aria-hidden="true">·</span>
                  <span className="text-[#A3FF12] font-semibold tabular-nums">
                    {summary.readyCount} Ready to Claim
                  </span>
                </>
              )}
            </div>
            <h1 className="font-['Space_Grotesk'] font-black text-2xl sm:text-3xl text-[#F5F7FA] tracking-wide text-balance">
              HALL OF LEGENDS
            </h1>
            <p className="text-xs sm:text-sm text-[#A3AFBF] mt-1 max-w-2xl">
              Five one-of-a-kind worldwide honors. Only the very first player in LifeQuest to fulfill each milestone claims it forever—locking it permanently to their profile globally.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user?.legendTitle && (
              <div className="flex items-center gap-2 rounded-xl bg-[#050609] border border-[#FFB547]/40 px-3 py-2">
                <span className="text-[11px] text-[#A3AFBF]">Active Title:</span>
                <LegendTitleBadge
                  title={user.legendTitle}
                  style={user.legendTitleStyle}
                  emblemIcon={user.legendEmblem}
                  size="sm"
                />
              </div>
            )}
            <button
              type="button"
              disabled={hallLoading}
              onClick={refreshHallOfLegends}
              className="lq-btn lq-btn-secondary px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#00E5FF] ${hallLoading ? 'animate-spin' : ''}`} />
              <span>Sync Registry</span>
            </button>
          </div>
        </div>

        {legendAnnouncements.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#1C2935]">
            <div className="flex items-center gap-1.5 text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#FFB547] mb-2">
              <Scroll className="w-3.5 h-3.5" />
              <span>Recent Worldwide Claims</span>
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {legendAnnouncements.slice(0, 5).map(ann => (
                <button
                  key={ann.id}
                  type="button"
                  onClick={() => openPublicProfile(ann.ownerId)}
                  className="flex items-center gap-2.5 rounded-xl bg-[#050609] hover:bg-[#111A24] border border-[#1C2935] hover:border-[#FFB547]/50 px-3 py-2 text-left transition-colors shrink-0 cursor-pointer"
                >
                  <LegendTitleBadge
                    title={ann.titleTag}
                    style={ann.titleStyle}
                    emblemIcon={ann.emblemIcon}
                    size="xs"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-[#F5F7FA]">{ann.ownerUsername}</span>
                    <span className="text-[#A3AFBF]"> claimed {ann.achievementName}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </FeatureBanner>

      {feedback && (
        <div
          className={`rounded-xl border p-3.5 flex items-center gap-2 text-xs ${
            feedback.type === 'success'
              ? 'bg-[#A3FF12]/12 border-[#A3FF12]/45 text-[#A3FF12]'
              : 'bg-[#FF5263]/12 border-[#FF5263]/45 text-[#FF5263]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#A3FF12] shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-[#FF5263] shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Concise Status Filter */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#050609] rounded-xl border border-[#1C2935]">
          {[
            { id: 'all', label: `All (${summary.total})` },
            { id: 'available', label: `Available (${summary.availableCount})` },
            { id: 'claimed', label: `Claimed (${summary.claimedCount})` },
          ].map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatusFilter(item.id as 'all' | 'available' | 'claimed')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === item.id
                  ? 'bg-[#00E5FF] text-[#050609] font-bold shadow-[0_4px_14px_rgba(0,229,255,0.28)]'
                  : 'text-[#A3AFBF] hover:text-[#F5F7FA]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 5 Worldwide Exclusive Achievement Cards */}
      <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredEntries.map(entry => {
          const rarityMeta = RARITY_FRAME_META[entry.rarity] || RARITY_FRAME_META.Legendary;
          const styleMeta = TITLE_STYLE_META[entry.titleStyle] || TITLE_STYLE_META.gold;
          const isClaimed = entry.status === 'claimed';
          const isSecretMasked = Boolean(entry.isHidden && !isClaimed && !entry.eligibleToClaim);
          const pct = Math.min(100, Math.round((entry.userProgress / entry.threshold) * 100));
          const isEquippedByMe = entry.ownedByCurrentUser && user?.legendAchievementId === entry.id;

          return (
            <RpgStaggerItem key={entry.id}>
              <div
                className={`cyber-card-hover nitro-holo-card h-full rounded-2xl border p-5 flex flex-col justify-between transition-all ${
                  entry.eligibleToClaim
                    ? 'bg-[#111A24] border-[#FFB547]/80 shadow-[0_14px_38px_-10px_rgba(255,181,71,0.22)]'
                    : isClaimed
                    ? entry.ownedByCurrentUser
                      ? 'bg-[#111A24] border-[#A3FF12]/60'
                      : 'bg-[#0B1018]/88 border-[#1C2935] opacity-90'
                    : `bg-[#0B1018] ${rarityMeta.borderClass}`
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${
                          isClaimed && !entry.ownedByCurrentUser
                            ? 'bg-[#050609] border-[#1C2935] text-[#687586]'
                            : `${styleMeta.badgeBg} ${styleMeta.badgeBorder} ${styleMeta.glowShadow}`
                        }`}
                      >
                        {isSecretMasked ? (
                          <EyeOff className="w-5 h-5 text-[#A3AFBF]" />
                        ) : (
                          <LegendEmblemIcon
                            iconName={entry.emblemIcon}
                            className={`w-6 h-6 ${
                              isClaimed && !entry.ownedByCurrentUser ? 'text-[#687586]' : styleMeta.badgeText
                            }`}
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono">
                          <span className={`font-bold uppercase ${rarityMeta.textClass}`}>{entry.rarity}</span>
                          <span className="text-[#687586]" aria-hidden="true">·</span>
                          <span className="text-[#A3AFBF]">{entry.difficulty}</span>
                        </div>
                        <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] leading-snug mt-0.5 truncate">
                          {isSecretMasked ? 'Classified Global Milestone' : entry.name}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 text-[11px] font-mono font-bold tracking-wider uppercase">
                    <span
                      className={
                        entry.eligibleToClaim
                          ? 'text-[#A3FF12]'
                          : entry.ownedByCurrentUser
                          ? 'text-[#FFB547]'
                          : isClaimed
                          ? 'text-[#FF5263]'
                          : 'text-[#A3AFBF]'
                      }
                    >
                      {statusText(entry.status, entry.eligibleToClaim, entry.ownedByCurrentUser)}
                    </span>
                  </div>

                  <p className="text-xs text-[#A3AFBF] leading-relaxed mt-2">
                    {isSecretMasked
                      ? 'A classified one-of-one milestone. Keep advancing in LifeQuest to unlock and claim it first.'
                      : entry.story}
                  </p>

                  {!isSecretMasked && (
                    <div className="mt-3 flex items-center gap-2">
                      <span className="text-[11px] text-[#A3AFBF]">Title:</span>
                      <LegendTitleBadge
                        title={entry.titleTag}
                        style={entry.titleStyle}
                        emblemIcon={entry.emblemIcon}
                        size="xs"
                      />
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-[#1C2935] space-y-3">
                  <div className="text-xs text-[#A3AFBF]">
                    <span className="text-[#F5F7FA] font-semibold">Requirement: </span>
                    {isSecretMasked ? 'Discovered upon meeting hidden mastery criteria.' : entry.requirementSummary}
                  </div>

                  {!isClaimed && (
                    <div>
                      <div className="flex justify-between text-[11px] font-mono text-[#A3AFBF] mb-1 tabular-nums">
                        <span>Your Progress</span>
                        <span>
                          {Math.min(entry.userProgress, entry.threshold).toLocaleString()} / {entry.threshold.toLocaleString()}
                        </span>
                      </div>
                      <AnimatedProgressBar
                        percentage={pct}
                        className="w-full h-2 rounded-full bg-[#050609] overflow-hidden border border-[#1C2935]"
                        barClassName={
                          entry.eligibleToClaim
                            ? 'bg-[#A3FF12]'
                            : 'bg-gradient-to-r from-[#FF3CAC] to-[#00E5FF]'
                        }
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#A3AFBF]">
                    <span className="flex items-center gap-1 text-[#00E5FF]">
                      <Crown className="w-3 h-3 text-[#FFB547]" />
                      Worldwide Title
                    </span>
                    <span className="flex items-center gap-1 text-[#FFB547]">
                      <Coins className="w-3 h-3" />+{entry.rewardGold}g
                    </span>
                  </div>

                  {entry.ownership ? (
                    <div className="space-y-2">
                      <div className="rounded-xl bg-[#050609] border border-[#1C2935] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="text-[#A3AFBF]">Sole Owner: </span>
                          <button
                            type="button"
                            onClick={() => openPublicProfile(entry.ownership!.ownerId)}
                            className="font-bold text-[#FFB547] hover:underline truncate cursor-pointer"
                          >
                            {entry.ownership.ownerUsername}
                          </button>
                        </div>
                        <span className="text-[10px] font-mono text-[#687586] shrink-0">
                          {new Date(entry.ownership.claimedAt).toLocaleDateString()}
                        </span>
                      </div>

                      {entry.ownedByCurrentUser ? (
                        <button
                          type="button"
                          onClick={() => handleEquipToggle(entry.id)}
                          className={`lq-btn w-full py-2 text-xs font-['Space_Grotesk'] font-bold tracking-wider ${
                            isEquippedByMe
                              ? 'bg-[#A3FF12]/15 border border-[#A3FF12]/50 text-[#A3FF12] hover:bg-[#A3FF12]/25'
                              : 'lq-btn-secondary'
                          }`}
                        >
                          {isEquippedByMe ? 'EQUIPPED ON PROFILE (UNEQUIP)' : 'EQUIP WORLDWIDE TITLE'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full py-2 rounded-xl bg-[#050609] border border-[#1C2935] text-xs font-semibold text-[#687586] flex items-center justify-center gap-1.5 cursor-not-allowed"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Claimed Forever</span>
                        </button>
                      )}
                    </div>
                  ) : entry.eligibleToClaim ? (
                    <button
                      type="button"
                      disabled={claimingId === entry.id}
                      onClick={() => handleClaim(entry.id)}
                      className="lq-btn lq-btn-gold w-full py-2.5 font-['Space_Grotesk'] font-bold text-xs tracking-wider"
                    >
                      <Crown className="w-4 h-4" />
                      <span>{claimingId === entry.id ? 'VERIFYING WORLD LOCK...' : 'CLAIM WORLDWIDE TITLE'}</span>
                    </button>
                  ) : (
                    <div className="w-full py-2 rounded-xl bg-[#050609] border border-[#1C2935] text-center text-xs font-semibold text-[#A3AFBF] flex items-center justify-center gap-1.5 tabular-nums">
                      <Lock className="w-3.5 h-3.5 text-[#00E5FF]" />
                      <span>Unclaimed Worldwide · {pct}% Complete</span>
                    </div>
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
