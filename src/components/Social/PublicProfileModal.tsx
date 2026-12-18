import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { useGame } from '../../context/GameContext';
import { getHeroById, mapClassToDefaultHeroId } from '../../data/heroesData';
import type {
  CharacterAppearance,
  EndorsementCategory,
  IdentityRarity,
  PlayerEndorsementSummary,
  PublicPlayerProfile,
  TrophyShowcaseState,
} from '../../types/game';
import { fetchPublicIdentitySummaryServer } from '../../services/polish2Service';
import {
  fetchEndorsementsSummaryServer,
  fetchPublicFavoriteCardsServer,
} from '../../services/aaaGamingService';
import {
  fetchPublicCosmeticsServer,
  fetchPublicTrophyShowcaseServer,
} from '../../services/expansionService';
import { IDENTITY_RARITY_STYLE } from '../../data/polish2Data';
import {
  COLLECTIBLE_CARDS_CATALOG,
  ENDORSEMENT_CATEGORIES_META,
} from '../../data/aaaGamingData';
import {
  Character2DAvatar,
  CollectibleCardArtwork,
} from '../Character/Character2DAvatar';
import { PresenceBadge } from '../Brand/PresenceBadge';
import { formatLastActiveRelative } from '../../utils/presence';
import { RpgModalWrapper } from '../Motion/RpgMotionPrimitives';
import { NitroAnimatedBanner } from '../Profile/NitroProfilePrimitives';
import {
  NITRO_PROFILE_THEMES,
  PROFILE_BADGE_PRESETS,
  extractCustomAvatarUrl,
  getNameEffectClass,
  normalizeNitroProfile,
  resolveProfileRarityTier,
  resolveUserCustomAvatarUrl,
} from '../../data/nitroProfileThemes';
import { fetchPublicAnimationEffectsServer } from '../../services/unifiedBackendService';
import { getAnimationEffectById } from '../../data/animationEffectsData';
import { AnimationEffectPreviewer } from '../Store/AnimationEffectPreviewer';
import {
  X,
  UserPlus,
  UserCheck,
  Shield,
  Ban,
  Check,
  Lock,
  Loader2,
  Award,
  Dumbbell,
  AlertTriangle,
  MailPlus,
  Crown,
  Star,
  HeartHandshake,
  Eye,
  Flag,
  Trophy,
  Layers,
  Swords,
} from 'lucide-react';
import { LegendTitleBadge } from './LegendTitleBadge';
import { fetchRankedHistoryServer } from '../../services/battleService';
import type { BattleSeasonHistoryEntry, RankedOverviewResponse } from '../../types/game';
import { RankTierBadge } from '../Battle/RankTierBadge';

export const PublicProfileModal: React.FC = () => {
  const {
    user,
    selectedPublicProfileId,
    closePublicProfile,
    getPublicPlayerProfile,
    sendFriendRequest,
    cancelFriendRequest,
    respondFriendRequest,
    removeFriend,
    blockUser,
    unblockUser,
    inviteToGuild,
    guilds,
    refreshSocialState,
    hallOfLegends,
    equippedLegendMap,
    equipGlobalLegendTitle,
    getPlayerPresence,
    queryPresencesBatch,
    followedCompetitorIds,
    toggleFollowCompetitor,
    giveEndorsement,
    reportEndorsementAbuse,
  } = useGame();

  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<PublicPlayerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'remove' | 'block' | null>(null);
  const [identitySummary, setIdentitySummary] = useState<{
    equippedIdentityTitle: { id: string; name: string; rarity: string } | null;
    equippedSecondaryTitle?: { id: string; name: string; rarity: string } | null;
    prestigeTier?: number;
    featuredBadges: Array<{
      id: string;
      name: string;
      rarity: string;
      iconName: string;
      description: string;
    }>;
    reputationScore: number;
    reputationTier: string;
    joinedAt: string | null;
  } | null>(null);
  const [publicAppearance, setPublicAppearance] = useState<CharacterAppearance | null>(null);
  const [endorsementSummary, setEndorsementSummary] = useState<PlayerEndorsementSummary | null>(null);
  const [favoriteCardIds, setFavoriteCardIds] = useState<string[]>([]);
  const [publicTrophyState, setPublicTrophyState] = useState<TrophyShowcaseState | null>(null);
  const [publicShowcaseFxId, setPublicShowcaseFxId] = useState<string | null>(null);
  const [publicRankedData, setPublicRankedData] = useState<{
    seasonNumber: number;
    seasonName: string;
    currentStandings: RankedOverviewResponse['standings'];
    history: BattleSeasonHistoryEntry[];
  } | null>(null);

  const prefersReduced = useReducedMotion();
  const profileStageRef = useRef<HTMLDivElement | null>(null);
  const [endorseCategory, setEndorseCategory] = useState<EndorsementCategory>('helpfulness');
  const [endorseNote, setEndorseNote] = useState('');
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const loadProfile = async (targetId: string) => {
    setLoading(true);
    setError(null);
    setConfirmAction(null);
    setIdentitySummary(null);
    setPublicAppearance(null);
    setEndorsementSummary(null);
    setFavoriteCardIds([]);
    setPublicTrophyState(null);
    setPublicShowcaseFxId(null);
    setPublicRankedData(null);
    setShowReportBox(false);
    const res = await getPublicPlayerProfile(targetId);
    if (!res.success || !res.data) {
      setError(res.error || 'Unable to load player profile.');
      setProfile(null);
    } else {
      setProfile(res.data);
      if (res.data.accessible && !res.data.blocked) {
        const [cosRes, endRes, animRes, rkRes] = await Promise.all([
          fetchPublicCosmeticsServer(targetId),
          fetchEndorsementsSummaryServer(user?.id, targetId),
          fetchPublicAnimationEffectsServer(targetId, user?.id),
          fetchRankedHistoryServer(targetId).catch(() => null),
        ]);
        if (cosRes.ok && cosRes.appearance) {
          setPublicAppearance(cosRes.appearance);
        }
        if (endRes.ok && endRes.summary) {
          setEndorsementSummary(endRes.summary);
        }
        if (animRes.ok && animRes.equippedBySlot) {
          setPublicShowcaseFxId(
            animRes.equippedBySlot.profile_showcase ||
              animRes.equippedBySlot.character_entrance ||
              null
          );
        }
        if (rkRes) {
          setPublicRankedData(rkRes);
        }

        if (res.data.player?.showAchievements !== false) {
          const [idRes, cardRes, trophyRes] = await Promise.all([
            fetchPublicIdentitySummaryServer(targetId),
            fetchPublicFavoriteCardsServer(targetId),
            user?.id ? fetchPublicTrophyShowcaseServer(user.id, targetId) : Promise.resolve(null),
          ]);
          if (idRes.ok && idRes.identity) {
            setIdentitySummary(idRes.identity);
          }
          if (cardRes.ok && cardRes.favoriteCardIds) {
            setFavoriteCardIds(cardRes.favoriteCardIds);
          }
          if (trophyRes && trophyRes.ok && !trophyRes.restricted && trophyRes.state) {
            setPublicTrophyState(trophyRes.state);
          }
        }
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!selectedPublicProfileId) {
      setProfile(null);
      setError(null);
      setActionNotice(null);
      setConfirmAction(null);
      return;
    }
    void loadProfile(selectedPublicProfileId);
    void queryPresencesBatch([selectedPublicProfileId]);
  }, [selectedPublicProfileId]);

  useEffect(() => {
    if (!selectedPublicProfileId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePublicProfile();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedPublicProfileId, closePublicProfile]);

  useEffect(() => {
    if (prefersReduced || !profile?.player || !profileStageRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.pub-profile-animate', {
        y: 12,
        opacity: 0,
        duration: 0.35,
        stagger: 0.06,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, profileStageRef);
    return () => ctx.revert();
  }, [profile?.player?.id, prefersReduced]);

  const myManagedGuild = guilds.find(
    g => g.isMember && (g.myRole === 'leader' || g.myRole === 'officer')
  );

  const showNotice = (type: 'success' | 'error', text: string) => {
    setActionNotice({ type, text });
    setTimeout(() => setActionNotice(null), 3500);
  };

  const handleSendRequest = async () => {
    if (!profile?.player) return;
    setActionBusy(true);
    const res = await sendFriendRequest(profile.player.id);
    if (!res.success) {
      showNotice('error', res.error || 'Could not send friend request.');
    } else {
      showNotice('success', `Friend request sent to ${profile.player.username}.`);
      await loadProfile(profile.player.id);
    }
    setActionBusy(false);
  };

  const handleCancelRequest = async () => {
    if (!profile?.player?.friendshipId) return;
    setActionBusy(true);
    const res = await cancelFriendRequest(profile.player.friendshipId);
    if (!res.success) {
      showNotice('error', res.error || 'Could not cancel friend request.');
    } else {
      showNotice('success', 'Friend request cancelled.');
      await loadProfile(profile.player.id);
    }
    setActionBusy(false);
  };

  const handleRespondRequest = async (accept: boolean) => {
    if (!profile?.player?.friendshipId) return;
    setActionBusy(true);
    await respondFriendRequest(profile.player.friendshipId, accept);
    showNotice('success', accept ? 'Friend request accepted!' : 'Friend request declined.');
    await loadProfile(profile.player.id);
    setActionBusy(false);
  };

  const handleRemoveFriend = async () => {
    if (!profile?.player?.friendshipId) return;
    setActionBusy(true);
    await removeFriend(profile.player.friendshipId);
    setConfirmAction(null);
    showNotice('success', `Removed ${profile.player.username} from friends.`);
    await loadProfile(profile.player.id);
    setActionBusy(false);
  };

  const handleBlockUser = async () => {
    if (!selectedPublicProfileId) return;
    setActionBusy(true);
    const res = await blockUser(selectedPublicProfileId);
    setConfirmAction(null);
    if (!res.success) {
      showNotice('error', res.error || 'Could not block user.');
    } else {
      showNotice('success', 'User blocked. They can no longer view or interact with you.');
      await loadProfile(selectedPublicProfileId);
    }
    setActionBusy(false);
  };

  const handleUnblockUser = async () => {
    if (!selectedPublicProfileId) return;
    setActionBusy(true);
    const res = await unblockUser(selectedPublicProfileId);
    if (!res.success) {
      showNotice('error', res.error || 'Could not unblock user.');
    } else {
      await refreshSocialState();
      showNotice('success', 'User unblocked.');
      await loadProfile(selectedPublicProfileId);
    }
    setActionBusy(false);
  };

  const handleInviteToGuild = async () => {
    if (!myManagedGuild || !profile?.player) return;
    setActionBusy(true);
    const res = await inviteToGuild(myManagedGuild.id, profile.player.id);
    if (!res.success) {
      showNotice('error', res.error || 'Could not send guild invite.');
    } else {
      showNotice('success', `Guild invitation to ${myManagedGuild.name} sent!`);
    }
    setActionBusy(false);
  };

  const handleGiveEndorsement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.player) return;
    setActionBusy(true);
    const res = await giveEndorsement({
      targetUserId: profile.player.id,
      category: endorseCategory,
      note: endorseNote.trim() || undefined,
    });
    if (!res.success) {
      showNotice('error', res.error || 'Could not submit endorsement.');
    } else {
      if (res.summary) setEndorsementSummary(res.summary);
      setEndorseNote('');
      showNotice('success', `Endorsed ${profile.player.username} for ${ENDORSEMENT_CATEGORIES_META[endorseCategory].label}.`);
    }
    setActionBusy(false);
  };

  const handleReportAbuse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.player || reportReason.trim().length < 5) {
      showNotice('error', 'Provide a brief reason for your report.');
      return;
    }
    setActionBusy(true);
    const res = await reportEndorsementAbuse({
      targetUserId: profile.player.id,
      reason: reportReason.trim(),
    });
    if (!res.success) {
      showNotice('error', res.error || 'Could not submit abuse report.');
    } else {
      setReportReason('');
      setShowReportBox(false);
      showNotice('success', 'Report submitted for moderation review.');
    }
    setActionBusy(false);
  };

  const player = profile?.player;
  const heroProfile = player
    ? getHeroById(mapClassToDefaultHeroId(player.characterClass))
    : null;
  const isSelfProfile = Boolean(player && (player.relationshipStatus === 'self' || player.id === user?.id));
  const playerEquippedLegend = player
    ? player.legendTitle
      ? {
          titleTag: player.legendTitle,
          titleStyle: player.legendTitleStyle || ('gold' as const),
          emblemIcon: player.legendEmblem || 'Crown',
        }
      : equippedLegendMap[player.id]
    : undefined;
  const playerOwnedLegends = player
    ? player.legendTitles && player.legendTitles.length > 0
      ? player.legendTitles
      : hallOfLegends
          .filter(h => h.ownership?.ownerId === player.id)
          .map(h => ({
            achievementId: h.id,
            titleTag: h.titleTag,
            titleStyle: h.titleStyle,
            emblemIcon: h.emblemIcon,
            name: h.name,
            claimedAt: h.ownership?.claimedAt || new Date().toISOString(),
          }))
    : [];

  const playerNitro = normalizeNitroProfile(
    isSelfProfile ? user?.nitroProfile : player?.nitroProfile
  );
  const playerNitroTheme = NITRO_PROFILE_THEMES[playerNitro.themeId];
  const playerRarity = resolveProfileRarityTier({
    level: player?.level ?? 1,
    prestigeTier: identitySummary?.prestigeTier ?? 0,
    hasLegendTitle: Boolean(playerEquippedLegend),
    nitroThemeId: playerNitro.themeId,
  });

  return (
    <RpgModalWrapper
      isOpen={Boolean(selectedPublicProfileId)}
      onClose={closePublicProfile}
      panelClassName="w-full max-w-4xl"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Player Profile"
        className="w-full max-h-[92vh] overflow-y-auto bg-[#0A0F18]/98 border rounded-[28px] shadow-[0_28px_90px_-24px_rgba(15,23,42,0.85)]"
        style={{ borderColor: `${playerNitroTheme.primaryHex}65` }}
      >
        {/* Header Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between px-5 sm:px-7 py-4 bg-[#080D16]/95 backdrop-blur-xl border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <h2 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] tracking-wide">
              Champion Profile
            </h2>
            {player && (
              <span
                className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border"
                style={{
                  color: playerNitroTheme.accentHex,
                  borderColor: `${playerNitroTheme.primaryHex}65`,
                  backgroundColor: `${playerNitroTheme.primaryHex}18`,
                }}
              >
                {playerRarity}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={closePublicProfile}
            className="p-2 rounded-lg text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-[#111A24] transition-colors cursor-pointer"
            aria-label="Close player profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-7 space-y-6">
          {actionNotice && (
            <div
              className={`p-3 rounded-xl border text-xs font-medium ${
                actionNotice.type === 'error'
                  ? 'bg-[#FF5263]/12 border-[#FF5263]/45 text-[#FF5263]'
                  : 'bg-[#A3FF12]/12 border-[#A3FF12]/45 text-[#A3FF12]'
              }`}
            >
              {actionNotice.text}
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#A3AFBF] text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-[#00E5FF]" />
              <span>Loading champion dossier...</span>
            </div>
          ) : error ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-[#FF5263]">{error}</p>
              <button
                type="button"
                onClick={closePublicProfile}
                className="lq-btn lq-btn-primary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : profile?.blocked ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#FF5263]/12 border border-[#FF5263]/45 flex items-center justify-center mx-auto text-[#FF5263]">
                <Ban className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#F5F7FA]">Profile Unavailable</h3>
                <p className="text-xs text-[#A3AFBF] max-w-sm mx-auto">
                  {profile.blockedByMe
                    ? 'You have blocked this player. Unblock them if you wish to view their profile again.'
                    : 'This player profile is not accessible due to privacy or block settings.'}
                </p>
              </div>
              {profile.blockedByMe && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleUnblockUser}
                  className="lq-btn lq-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Unblock User
                </button>
              )}
            </div>
          ) : player ? (
            <div ref={profileStageRef} className="space-y-5">
              {/* Nitro Animated Banner Header */}
              <div className="pub-profile-animate -mx-4 sm:-mx-7 -mt-4 sm:-mt-7 overflow-hidden relative">
                <NitroAnimatedBanner
                  bannerPresetId={playerNitro.bannerPresetId}
                  customBannerUrl={playerNitro.customBannerUrl}
                  rarityTier={playerRarity}
                  heightClassName="h-32 sm:h-40"
                />
                {publicShowcaseFxId && getAnimationEffectById(publicShowcaseFxId) && (
                  <AnimationEffectPreviewer
                    effect={getAnimationEffectById(publicShowcaseFxId)!}
                    overlayOnly
                  />
                )}
              </div>

              {/* Identity Summary */}
              <div className="pub-profile-animate -mt-10 sm:-mt-12 relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-white/10">
                <div className="flex items-end gap-4 min-w-0">
                  <Character2DAvatar
                    characterClass={player.characterClass}
                    appearance={publicAppearance}
                    customAvatarUrl={
                      extractCustomAvatarUrl(player.avatarUrl) ||
                      playerNitro.customAvatarUrl ||
                      (isSelfProfile ? resolveUserCustomAvatarUrl(user) : null)
                    }
                    displayName={player.characterName || player.username}
                    nitroFrameId={playerNitro.frameId}
                    size="md"
                    prestigeTier={identitySummary?.prestigeTier ?? 0}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3
                        className={`font-['Space_Grotesk'] font-bold text-xl truncate ${getNameEffectClass(
                          playerNitro.nameEffectId
                        )}`}
                      >
                        {player.username || 'Champion'}
                      </h3>
                      {playerNitro.profileBadgeId !== 'none' && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#050609]/90 border text-[10px] font-bold"
                          style={{
                            color: PROFILE_BADGE_PRESETS[playerNitro.profileBadgeId].accentHex,
                            borderColor: `${PROFILE_BADGE_PRESETS[playerNitro.profileBadgeId].accentHex}55`,
                          }}
                        >
                          {PROFILE_BADGE_PRESETS[playerNitro.profileBadgeId].name}
                        </span>
                      )}
                      {(() => {
                        const liveP = getPlayerPresence(player.id);
                        const statusToShow = player.presenceStatus || (!liveP.hidden ? liveP.status : undefined);
                        if (!statusToShow) return null;
                        return <PresenceBadge status={statusToShow} showLabel size="xs" />;
                      })()}
                      {playerEquippedLegend && (
                        <LegendTitleBadge
                          title={playerEquippedLegend.titleTag}
                          style={playerEquippedLegend.titleStyle}
                          emblemIcon={playerEquippedLegend.emblemIcon}
                          size="sm"
                        />
                      )}
                      {player.characterName && player.characterName !== player.username && (
                        <span className="text-xs text-[#A3AFBF] truncate">
                          ({player.characterName})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#00E5FF] mt-1 tabular-nums">
                      {player.characterClass || 'Champion'}
                      {typeof player.level === 'number' && ` · Lv.${player.level}`}
                      {identitySummary?.prestigeTier ? ` · Prestige ${identitySummary.prestigeTier}` : ''}
                      {player.aetherRank && ` · ${player.aetherRank}`}
                      {player.lastActiveAt && ` · Active ${formatLastActiveRelative(player.lastActiveAt)}`}
                      {(player.equippedIdentityTitle || identitySummary?.equippedIdentityTitle) &&
                        ` · ${(player.equippedIdentityTitle || identitySummary?.equippedIdentityTitle)?.name}`}
                      {identitySummary?.equippedSecondaryTitle &&
                        ` / ${identitySummary.equippedSecondaryTitle.name}`}
                      {(() => {
                        const rawJoin = player.joinedAt || identitySummary?.joinedAt;
                        if (!rawJoin || Number.isNaN(new Date(rawJoin).getTime())) return '';
                        return ` · Joined ${new Date(rawJoin).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`;
                      })()}
                    </p>
                    {player.bio && (
                      <p className="text-xs text-[#A3AFBF] mt-2 leading-relaxed max-w-md">
                        {player.bio}
                      </p>
                    )}
                  </div>
                </div>

                {/* Relationship / Action Controls */}
                {player.relationshipStatus !== 'self' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {player.relationshipStatus === 'none' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleSendRequest}
                        className="lq-btn lq-btn-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add Friend
                      </button>
                    )}

                    {player.relationshipStatus === 'request_sent' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleCancelRequest}
                        className="lq-btn lq-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Cancel Request
                      </button>
                    )}

                    {player.relationshipStatus === 'request_received' && (
                      <>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => handleRespondRequest(true)}
                          className="lq-btn px-3.5 py-2 rounded-xl bg-[#A3FF12] hover:brightness-110 text-[#050609] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => handleRespondRequest(false)}
                          className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Decline
                        </button>
                      </>
                    )}

                    {player.relationshipStatus === 'friends' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => setConfirmAction('remove')}
                        className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl hover:border-[#FF5263]/60 hover:text-[#FF5263] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-[#A3FF12]" />
                        Friends · Remove
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void toggleFollowCompetitor(player.id)}
                      className={`lq-btn px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        followedCompetitorIds.includes(player.id)
                          ? 'bg-[#A3FF12]/12 border-[#A3FF12]/45 text-[#A3FF12]'
                          : 'bg-[#050609] border-[#1C2935] hover:border-[#00E5FF] text-[#00E5FF]'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {followedCompetitorIds.includes(player.id) ? 'Following Arena' : 'Follow Arena'}
                    </button>

                    {myManagedGuild && !player.guild && profile.accessible && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleInviteToGuild}
                        className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <MailPlus className="w-3.5 h-3.5 text-[#00E5FF]" />
                        Invite to Guild
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setConfirmAction('block')}
                      className="p-2 rounded-xl bg-[#050609] border border-[#1C2935] hover:border-[#FF5263]/60 text-[#A3AFBF] hover:text-[#FF5263] transition-colors cursor-pointer"
                      title="Block user"
                      aria-label="Block user"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Confirmation Prompt */}
              {confirmAction && (
                <div className="p-4 rounded-xl bg-[#FF5263]/12 border border-[#FF5263]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-[#F5F7FA]">
                    <AlertTriangle className="w-4 h-4 text-[#FF5263] shrink-0 mt-0.5" />
                    <span>
                      {confirmAction === 'block'
                        ? `Block ${player.username}? This will remove any friendship and hide each other from discovery, chat, and leaderboards.`
                        : `Remove ${player.username} from your friends list?`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="lq-btn lq-btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={confirmAction === 'block' ? handleBlockUser : handleRemoveFriend}
                      className="lq-btn px-3.5 py-1.5 rounded-lg bg-[#FF5263] hover:brightness-110 text-[#050609] text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      {confirmAction === 'block' ? 'Confirm Block' : 'Confirm Remove'}
                    </button>
                  </div>
                </div>
              )}

              {/* Restricted Notice */}
              {!profile.accessible ? (
                <div className="p-6 rounded-xl bg-[#050609] border border-[#1C2935] text-center space-y-2">
                  <Lock className="w-6 h-6 text-[#00E5FF] mx-auto" />
                  <h4 className="text-sm font-bold text-[#F5F7FA]">
                    {profile.restrictedReason === 'private'
                      ? 'Private Profile'
                      : 'Friends-Only Profile'}
                  </h4>
                  <p className="text-xs text-[#A3AFBF] max-w-md mx-auto">
                    {profile.restrictedReason === 'private'
                      ? `${player.username} has set their profile to private.`
                      : `Only accepted friends can view ${player.username}'s combat stance, stats, guild, and achievements. Send a friend request to connect.`}
                  </p>
                </div>
              ) : (
                <div className="pub-profile-animate space-y-6">
                  {/* Guild Affiliation */}
                  {player.showGuild !== false && player.guild && (
                    <div className="flex items-center justify-between p-4 rounded-xl bg-[#050609] border border-[#1C2935]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-[#0B1018] border border-[#00E5FF]/45 flex items-center justify-center text-[#00E5FF] shrink-0">
                          <Shield className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F5F7FA] truncate">
                            [{player.guild.tag}] {player.guild.name}
                          </p>
                          <p className="text-[11px] text-[#A3AFBF] capitalize tabular-nums">
                            {player.guild.role} · Guild Lv.{player.guild.level}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Bodyweight Stance & Stats */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {player.showEquipment !== false && heroProfile && (
                      <div className="p-4 rounded-xl bg-[#050609] border border-[#1C2935] space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#F5F7FA] flex items-center gap-1.5">
                            <Dumbbell className="w-3.5 h-3.5 text-[#00E5FF]" />
                            Bodyweight Discipline
                          </span>
                          <span className="text-[11px] text-[#00E5FF]">
                            Hands &amp; Legs
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <p className="text-sm font-bold text-[#F5F7FA] truncate">
                            {heroProfile.bodyweightDisciplines.conditioningStyle}
                          </p>
                          <p className="text-[11px] text-[#A3AFBF]">
                            {heroProfile.archetype} · {player.characterClass || 'Champion'}
                          </p>
                          <p className="text-[11px] text-[#A3AFBF] pt-1">
                            Hands: <span className="text-[#F5F7FA]">{heroProfile.bodyweightDisciplines.handsFocus}</span>
                            {' · '}
                            Legs: <span className="text-[#F5F7FA]">{heroProfile.bodyweightDisciplines.legsFocus}</span>
                          </p>
                        </div>
                      </div>
                    )}

                    {player.showStats !== false && (
                      <div className="p-4 rounded-xl bg-[#050609] border border-[#1C2935] space-y-3">
                        <span className="text-xs font-semibold text-[#F5F7FA] block">
                          Realm Record
                        </span>
                        <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                          <div>
                            <span className="text-[11px] text-[#A3AFBF] block">Total XP</span>
                            <span className="font-mono font-bold text-[#F5F7FA] tabular-nums">
                              {(player.totalXp ?? 0).toLocaleString()}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-[#A3AFBF] block">Habit Streak</span>
                            <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                              {player.currentStreak ?? 0} days
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-[#A3AFBF] block">Workouts</span>
                            <span className="font-mono font-bold text-[#F5F7FA] tabular-nums">
                              {(player.totalWorkoutsCompleted ?? 0).toLocaleString()}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-[#A3AFBF] block">Bosses Slain</span>
                            <span className="font-mono font-bold text-[#F5F7FA] tabular-nums">
                              {(player.totalBossesDefeated ?? 0).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Competitive Battle Ranks & Previous Season Badges */}
                  {publicRankedData && (
                    <div className="p-4 rounded-xl bg-[#0D111A] border border-[#EF4444]/35 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5 font-['Space_Grotesk']">
                          <Swords className="w-3.5 h-3.5 text-[#EF4444]" />
                          Competitive Battle Ranks · {publicRankedData.seasonName}
                        </span>
                        <span className="text-[10px] font-mono text-[#F97316] uppercase">
                          18-Tier Ladder
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {[
                          { label: 'Solo 1v1', st: publicRankedData.currentStandings.solo_1v1 },
                          { label: 'Team 2v2', st: publicRankedData.currentStandings.team_2v2 },
                          { label: 'Team 4v4', st: publicRankedData.currentStandings.team_4v4 },
                        ].map(item => (
                          <div
                            key={item.label}
                            className="p-2.5 rounded-lg bg-[#131926] border border-[#222B3B] space-y-1.5"
                          >
                            <span className="text-[10px] font-mono text-[#CBD5E1] block">
                              {item.label}
                            </span>
                            <RankTierBadge
                              rankTier={item.st.rankTier}
                              battlePoints={item.st.battlePoints}
                              size="xs"
                            />
                            <span className="text-[10px] font-mono text-[#94A3B8] block tabular-nums">
                              {item.st.wins}W-{item.st.losses}L · {item.st.winRate}% WR
                            </span>
                          </div>
                        ))}
                        <div className="p-2.5 rounded-lg bg-[#131926] border border-[#222B3B] space-y-1.5">
                          <span className="text-[10px] font-mono text-[#CBD5E1] block">
                            Guild Ranked
                          </span>
                          {publicRankedData.currentStandings.guild ? (
                            <>
                              <RankTierBadge
                                rankTier={publicRankedData.currentStandings.guild.rankTier}
                                battlePoints={publicRankedData.currentStandings.guild.battlePoints}
                                size="xs"
                              />
                              <span className="text-[10px] font-mono text-[#94A3B8] block truncate">
                                [{publicRankedData.currentStandings.guild.guildTag}]
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] text-[#94A3B8] block">Unranked</span>
                          )}
                        </div>
                      </div>
                      {publicRankedData.history.length > 0 && (
                        <div className="pt-2 border-t border-[#222B3B] flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono uppercase text-[#FBBF24]">
                            Past Seasons:
                          </span>
                          {publicRankedData.history.slice(0, 4).map(h => (
                            <RankTierBadge
                              key={h.id}
                              rankTier={h.finalRankTier}
                              size="xs"
                              showPointsLabel={false}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Worldwide Exclusive One-of-One Legend Titles */}
                  {playerOwnedLegends.length > 0 && (
                    <div className="p-4 rounded-xl bg-[#050609] border border-[#FFB547]/40 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F5F7FA] flex items-center gap-1.5 font-['Space_Grotesk']">
                          <Crown className="w-3.5 h-3.5 text-[#FFB547]" />
                          Worldwide Exclusive Titles
                        </span>
                        <span className="text-[11px] text-[#FFB547] font-mono tabular-nums">
                          {playerOwnedLegends.length} One-of-One
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {playerOwnedLegends.map(lt => {
                          const equipped = playerEquippedLegend?.titleTag === lt.titleTag;
                          return (
                            <div
                              key={lt.achievementId}
                              className="p-2.5 rounded-lg bg-[#0B1018] border border-[#FFB547]/30 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 space-y-1">
                                <LegendTitleBadge
                                  title={lt.titleTag}
                                  style={lt.titleStyle}
                                  emblemIcon={lt.emblemIcon}
                                  size="xs"
                                />
                                <p className="text-[11px] text-[#A3AFBF] truncate">{lt.name}</p>
                              </div>
                              {isSelfProfile && (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={async () => {
                                    setActionBusy(true);
                                    const res = await equipGlobalLegendTitle(
                                      equipped ? null : lt.achievementId
                                    );
                                    if (res.success && player) {
                                      await loadProfile(player.id);
                                    }
                                    setActionBusy(false);
                                  }}
                                  className={`px-2 py-1 rounded text-[10px] font-semibold shrink-0 transition-all cursor-pointer ${
                                    equipped
                                      ? 'bg-[#00E5FF] text-[#050609]'
                                      : 'bg-[#050609] text-[#00E5FF] border border-[#1C2935] hover:border-[#00E5FF]'
                                  }`}
                                >
                                  {equipped ? 'Equipped' : 'Equip'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Reputation & Featured Badges */}
                  {player.showAchievements !== false &&
                    (typeof player.reputationScore === 'number' ||
                      identitySummary ||
                      (player.featuredBadges && player.featuredBadges.length > 0)) && (
                      <div className="p-4 rounded-xl bg-[#050609] border border-[#1C2935] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F5F7FA] flex items-center gap-1.5 font-['Space_Grotesk']">
                            <Star className="w-3.5 h-3.5 text-[#00E5FF]" />
                            Reputation &amp; Honor
                          </span>
                          <span className="text-xs font-mono font-bold text-[#F5F7FA] tabular-nums">
                            {(
                              player.reputationScore ??
                              identitySummary?.reputationScore ??
                              0
                            ).toLocaleString()}{' '}
                            Rep ·{' '}
                            <span className="text-[#00E5FF]">
                              {player.reputationTier ||
                                identitySummary?.reputationTier ||
                                'Aspiring Traveler'}
                            </span>
                          </span>
                        </div>
                        {((player.featuredBadges && player.featuredBadges.length > 0) ||
                          (identitySummary?.featuredBadges &&
                            identitySummary.featuredBadges.length > 0)) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {(player.featuredBadges && player.featuredBadges.length > 0
                              ? player.featuredBadges
                              : identitySummary?.featuredBadges || []
                            )
                              .slice(0, 4)
                              .map(badge => {
                                const rStyle =
                                  IDENTITY_RARITY_STYLE[badge.rarity as IdentityRarity] ||
                                  IDENTITY_RARITY_STYLE.Common;
                                return (
                                  <div
                                    key={badge.id}
                                    className="p-2.5 rounded-lg bg-[#0B1018] border border-[#1C2935]"
                                  >
                                    <span className={`text-[10px] font-bold uppercase ${rStyle.text}`}>
                                      {badge.rarity}
                                    </span>
                                    <p className="text-xs font-semibold text-[#F5F7FA] truncate mt-0.5">
                                      {badge.name}
                                    </p>
                                    <p className="text-[11px] text-[#A3AFBF] truncate">
                                      {badge.description}
                                    </p>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    )}

                  {/* Unlocked Achievements */}
                  {player.showAchievements !== false && (
                    <div className="p-4 rounded-xl bg-[#050609] border border-[#1C2935] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#F5F7FA] flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-[#FFB547]" />
                          Unlocked Achievements
                        </span>
                        <span className="text-[11px] text-[#A3AFBF] font-mono tabular-nums">
                          {player.achievements?.length || 0} earned
                        </span>
                      </div>
                      {!player.achievements || player.achievements.length === 0 ? (
                        <p className="text-xs text-[#687586]">No achievements unlocked yet.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {player.achievements.slice(0, 8).map(ach => (
                            <div
                              key={ach.id}
                              className="p-2.5 rounded-lg bg-[#0B1018] border border-[#1C2935]"
                            >
                              <p className="text-xs font-semibold text-[#F5F7FA] truncate">{ach.name}</p>
                              <p className="text-[11px] text-[#A3AFBF] truncate">{ach.description}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Personal Records & Recent Workout History */}
                  {(player.personalRecords?.length || player.workoutHistory?.length || player.dailyActivity) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {player.personalRecords && player.personalRecords.length > 0 && (
                        <div className="p-4 rounded-xl bg-[#050609] border border-[#1C2935] space-y-2.5">
                          <span className="text-xs font-semibold text-[#00E5FF] block">
                            Personal Records
                          </span>
                          <div className="space-y-1.5 text-xs">
                            {player.personalRecords.slice(0, 5).map((pr, idx) => (
                              <div key={`${pr.exerciseName}-${idx}`} className="flex justify-between gap-2">
                                <span className="text-[#F5F7FA] truncate">{pr.exerciseName}</span>
                                <span className="font-mono text-[#00E5FF] tabular-nums shrink-0">
                                  {pr.bestReps ? `${pr.bestReps} reps` : `${pr.bestDurationMinutes ?? 0} min`}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {player.workoutHistory && player.workoutHistory.length > 0 && (
                        <div className="p-4 rounded-xl bg-[#050609] border border-[#1C2935] space-y-2.5">
                          <span className="text-xs font-semibold text-[#F5F7FA] block">
                            Recent Workouts
                          </span>
                          <div className="space-y-1.5 text-xs">
                            {player.workoutHistory.slice(0, 5).map(w => (
                              <div key={w.id} className="flex justify-between gap-2">
                                <span className="text-[#A3AFBF] truncate">{w.exerciseName}</span>
                                <span className="font-mono text-[#00E5FF] tabular-nums shrink-0">
                                  {w.durationMinutes}m
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Favorite Collectible Cards Showcase */}
                  {player.showAchievements !== false && favoriteCardIds.length > 0 && (
                    <div className="p-4 rounded-xl bg-[#050609] border border-[#1C2935] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#F5F7FA] flex items-center gap-1.5 font-['Space_Grotesk']">
                          <Layers className="w-3.5 h-3.5 text-[#00E5FF]" />
                          Curated Collectible Cards
                        </span>
                        <span className="text-[11px] text-[#00E5FF] font-mono tabular-nums">
                          {favoriteCardIds.length}/3 Featured
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {favoriteCardIds.slice(0, 3).map(cid => {
                          const card = COLLECTIBLE_CARDS_CATALOG.find(c => c.id === cid);
                          if (!card) return null;
                          return (
                            <div
                              key={card.id}
                              className="p-2.5 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-2"
                            >
                              <CollectibleCardArtwork card={card} size="sm" />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#F5F7FA] truncate">{card.name}</p>
                                <p className="text-[10px] text-[#00E5FF] truncate">
                                  {card.rarity} · {card.flavorStatValue}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Pinned Trophies Showcase */}
                  {player.showAchievements !== false &&
                    publicTrophyState &&
                    publicTrophyState.pinnedIds.length > 0 && (
                      <div className="p-4 rounded-xl bg-[#050609] border border-[#FFB547]/35 space-y-3">
                        <span className="text-xs font-semibold text-[#F5F7FA] flex items-center gap-1.5 font-['Space_Grotesk']">
                          <Trophy className="w-3.5 h-3.5 text-[#FFB547]" />
                          Pinned Trophy Case
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {publicTrophyState.pinnedIds.slice(0, 4).map(tid => {
                            const tDef = publicTrophyState.trophies.find(t => t.id === tid);
                            if (!tDef) return null;
                            return (
                              <div
                                key={tid}
                                className="p-2.5 rounded-lg bg-[#0B1018] border border-[#1C2935]"
                              >
                                <p className="text-xs font-bold text-[#F5F7FA] truncate">{tDef.title}</p>
                                <p className="text-[11px] text-[#A3AFBF] truncate">
                                  {tDef.rarity} · {tDef.description}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* Peer Reputation & Endorsements */}
                  {endorsementSummary && (
                    <div className="p-4 rounded-xl bg-[#050609] border border-[#1C2935] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F5F7FA] flex items-center gap-1.5 font-['Space_Grotesk']">
                          <HeartHandshake className="w-3.5 h-3.5 text-[#00E5FF]" />
                          Peer Endorsements ({endorsementSummary.totalEndorsements})
                        </span>
                        {!isSelfProfile && (
                          <button
                            type="button"
                            onClick={() => setShowReportBox(v => !v)}
                            className="text-[11px] text-[#A3AFBF] hover:text-[#FF5263] flex items-center gap-1 cursor-pointer"
                          >
                            <Flag className="w-3 h-3" />
                            Report
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(Object.keys(ENDORSEMENT_CATEGORIES_META) as EndorsementCategory[]).map(cat => {
                          const meta = ENDORSEMENT_CATEGORIES_META[cat];
                          const count = endorsementSummary.countsByCategory?.[cat] ?? 0;
                          return (
                            <div
                              key={cat}
                              className="p-2.5 rounded-lg bg-[#0B1018] border border-[#1C2935] text-center"
                            >
                              <span
                                className="text-[10px] font-bold uppercase block"
                                style={{ color: meta.accentHex }}
                              >
                                {meta.label}
                              </span>
                              <span className="font-mono font-bold text-sm text-[#F5F7FA] tabular-nums">
                                {count}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {!isSelfProfile && (
                        <form onSubmit={handleGiveEndorsement} className="space-y-2 pt-2 border-t border-[#1C2935]">
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={endorseCategory}
                              onChange={e => setEndorseCategory(e.target.value as EndorsementCategory)}
                              className="lq-input px-2.5 py-1.5 text-xs"
                            >
                              {(Object.keys(ENDORSEMENT_CATEGORIES_META) as EndorsementCategory[]).map(cat => (
                                <option key={cat} value={cat}>
                                  {ENDORSEMENT_CATEGORIES_META[cat].label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              maxLength={100}
                              value={endorseNote}
                              onChange={e => setEndorseNote(e.target.value)}
                              placeholder="Optional encouragement note..."
                              className="lq-input flex-1 min-w-[160px] px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="submit"
                              disabled={actionBusy || !endorsementSummary.canEndorseToday}
                              className="lq-btn lq-btn-primary px-3 py-1.5 rounded-lg disabled:opacity-45 font-bold text-xs whitespace-nowrap cursor-pointer"
                            >
                              Endorse
                            </button>
                          </div>
                          {!endorsementSummary.canEndorseToday && endorsementSummary.cooldownReason && (
                            <p className="text-[11px] text-[#00E5FF]">
                              {endorsementSummary.cooldownReason}
                            </p>
                          )}
                        </form>
                      )}

                      {showReportBox && !isSelfProfile && (
                        <form onSubmit={handleReportAbuse} className="flex items-center gap-2 pt-2 border-t border-[#FF5263]/35">
                          <input
                            type="text"
                            maxLength={160}
                            value={reportReason}
                            onChange={e => setReportReason(e.target.value)}
                            placeholder="Describe inappropriate endorsement or abuse..."
                            className="lq-input flex-1 px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="submit"
                            disabled={actionBusy}
                            className="lq-btn px-3 py-1.5 rounded-lg bg-[#FF5263] hover:brightness-110 text-[#050609] text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            Submit Report
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </RpgModalWrapper>
  );
};
