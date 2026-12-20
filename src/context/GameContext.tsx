import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  UserAccount,
  PlayerStats,
  Habit,
  Quest,
  Buff,
  Kingdom,
  FitnessSession,
  Meal,
  Achievement,
  Guild,
  ChatMessage,
  Transaction,
  CharacterClass,
  AetherRankStage,
  ShopItem,
  LeaderboardEntry,
  LeaderboardScope,
  FriendRecord,
  ChampionSummary,
  AppNotification,
  ProfileVisibility,
  PublicPlayerProfile,
  BlockedUserSummary,
  GuildDetailsData,
  MyGuildInviteRecord,
  PlayableHeroId,
  RpgAttributes,
  ReclaimHonorQuestState,
  CampaignProgressState,
  TutorialState,
  DynamicDailyQuest,
  DynamicQuestCategory,
  DynamicQuestEvidenceType,
  DynamicQuestHistoryEntry,
  AiQuestMentorMemory,
  DailyQuestReportData,
  HallOfLegendsEntry,
  GlobalLegendAnnouncement,
  GlobalAchievementOwnership,
  GlobalTitleStyle,
  AdaptiveDifficultyTier,
  HallOfLegendsStatus,
  PresenceStatus,
  GranularPrivacySettings,
  CompetitiveRivalMode,
  ConstellationUpgradeResult,
  PlayerSkillTreeState,
  SkillActivityAwardResult,
  SkillActivityType,
  AdvancedLeaderboardResponse,
  NotificationCategory,
  PlayerIdentityState,
  PlayerSeasonStateResponse,
  ServerNotificationPreferences,
  FeedFilter,
  FeedListResponse,
  FeedPost,
  FeedReactionKey,
  FeedCommentPermission,
  WorkoutParty,
  WorkoutPartyHistoryEntry,
  PlayerCosmeticState,
  CosmeticSlot,
  CommunityPoll,
  TrophyShowcaseState,
  HiddenAchievementClientView,
  TerritoryMissionStance,
  TerritoryWarsStateResponse,
  PlayerWalletState,
  CardsStateResponse,
  MarketplaceStateResponse,
  CollectionCompletionResponse,
  FriendshipProgressRecord,
  EndorsementCategory,
  PlayerEndorsementSummary,
  PlayerPrestigeState,
  SeasonalStatsRecap,
  SeasonalStatVisibility,
  CommunityTournament,
  SpectatorLiveMatchSummary,
  RankedDivisionName,
  PlayerLoadout,
  DungeonCombatAction,
  DungeonDifficultyTier,
  DungeonStatePayload,
  DungeonTurnOutcome,
  ShadowRoomClearResult,
  RivalryArenaStateResponse,
  RivalryBattle,
  RivalryBattleEvent,
  RivalryExerciseId,
  RivalryRewardClaimInfo,
  RivalryVerificationMode,
  PremiumCountryDetectionMethod,
  PremiumPlanInterval,
  PremiumPreRegistrationRecord,
  PremiumPublicCampaignSummary,
  AnimationEffectSlot,
  PlayerAnimationEffectsState,
  HeroEntitlementStatus,
} from '../types/game';
import { estimateManualMealNutrition } from '../utils/nutritionGuidance';
import { createEmptySkillTreeState, type VerifiedActivityMetadata } from '../data/skillTreeData';
import { DEFAULT_SERVER_NOTIFICATION_PREFS } from '../data/polish2Data';
import {
  DEFAULT_GRANULAR_PRIVACY_SETTINGS,
  deriveLegacyVisibilityFromGranular,
  normalizeGranularPrivacySettings,
  normalizePresenceStatus,
} from '../utils/presence';
import { extractCustomAvatarUrl, normalizeNitroProfile } from '../data/nitroProfileThemes';
import { pushCyberToast } from '../utils/cyberToastBus';
import { computeZeroBasedRpgAttributes } from '../utils/combatDamageScaling';
import type {
  CommunityEventPlayerState,
  FitnessPersonalRecord,
  FitnessProfile,
  FitnessTimeframeFilter,
  FitnessTrainingPlan,
  MentorChatMessage,
  MentorDailyGuidancePayload,
  MentorProgressAnalysisPayload,
  MentorRecommendedQuest,
  MentorWeeklyAnalysis,
  MentorWorkoutRecommendationPayload,
  MuseumCategory,
  MuseumRecord,
  StructuredWorkoutEntry,
  StructuredWorkoutSet,
  StructuredWorkoutStatus,
  WeeklyBossStatePayload,
  WorkoutAuditLogEntry,
} from '../types/game';
import {
  deleteStructuredWorkoutServer,
  editStructuredWorkoutServer,
  fetchFitnessIntelligenceStateServer,
  fetchWorkoutAuditTrailServer,
  generateTrainingPlanServer,
  logStructuredWorkoutServer,
  requestMentorDailyGuidanceServer,
  requestMentorProgressAnalysisServer,
  requestMentorWorkoutRecommendationServer,
  saveFitnessProfileServer,
  syncVisionWorkoutsToIntelServer,
  updatePlannedSessionServer,
  type FitnessIntelligenceStatePayload,
} from '../services/fitnessIntelligenceService';
import {
  acceptMentorQuestServer,
  archiveSkillNodeMuseumServer,
  blockRivalUserServer,
  cancelRivalInviteServer,
  cancelRivalryQuickMatchServer,
  challengeFriendRivalServer,
  claimCommunityMilestoneServer,
  claimRivalryBattleRewardServer,
  claimWeeklyBossRewardServer,
  confirmRivalryReadyServer,
  disconnectRivalryBattleServer,
  dispatchVerifiedEcosystemActivityServer,
  fetchAiMentorStateServer,
  fetchCommunityEventsStateServer,
  fetchMuseumRecordsServer,
  fetchRivalsArenaStateServer,
  fetchWeeklyBossStateServer,
  heartbeatRivalryBattleServer,
  joinRivalryQuickMatchServer,
  reconcileMuseumServer,
  reconcileSkillTreeServer,
  requestMentorWeeklyAnalysisServer,
  respondRivalInviteServer,
  sendAiMentorMessageServer,
  submitRivalryRepsServer,
  syncMuseumPrivacyServer,
  type MuseumQueryResponse,
} from '../services/ecosystemService';
import {
  claimGlobalRareBadgeServer,
  claimSeasonChallengeServer,
  claimSeasonMilestoneServer,
  dismissNotificationApiServer,
  featureIdentityBadgesServer,
  fetchIdentityStateServer,
  fetchNotificationsStateServer,
  fetchSeasonStateServer,
  markAllNotificationsReadApiServer,
  markNotificationReadApiServer,
  queryAdvancedLeaderboardServer,
  saveNotificationPreferencesServer,
  selectIdentityTitleServer,
  selectSecondaryIdentityTitleServer,
  syncVerifiedIdentitySnapshotServer,
  unlockSeasonEliteServer,
  initSeasonPremiumCheckoutServer,
  confirmSeasonPremiumCheckoutServer,
} from '../services/polish2Service';
import {
  fetchFeedPostsServer,
  shareFeedWorkoutNoteServer,
  reactToFeedPostServer,
  commentOnFeedPostServer,
  deleteFeedPostServer,
  updateFeedCommentPermissionServer,
  fetchWorkoutPartiesStateServer,
  createWorkoutPartyServer,
  joinWorkoutPartyServer,
  inviteToWorkoutPartyServer,
  startWorkoutPartyServer,
  saveWorkoutPartySummaryServer,
  leaveWorkoutPartyServer,
  submitWorkoutPartyProgressServer,
  sendWorkoutPartyMessageServer,
  fetchCosmeticsStateServer,
  syncVerifiedCosmeticsServer,
  equipCosmeticServer,
  unequipCosmeticSlotServer,
  claimCosmeticMilestoneServer,
  saveHumanAvatarConfigServer,
  unlockModernGearServer,
  fetchCommunityDecisionsServer,
  castCommunityDecisionVoteServer,
  reportCommunityDecisionPollServer,
  updatePinnedTrophiesServer,
  fetchTerritoryWarsStateServer,
  registerGuildTerritoryWarServer,
  selectTerritoryMissionServer,
  claimCommunityChallengeServer,
} from '../services/expansionService';
import {
  MODERN_EQUIPMENT_CATALOG,
  resolveHumanAvatarConfig,
} from '../data/humanCharacterData';
import {
  syncInitialWalletGoldServer,
  ackSyncedProfileGoldServer,
  fetchCardsStateServer,
  openCardPackServer,
  setFavoriteCardsServer,
  claimCardAchievementServer,
  saveLoadoutServer,
  equipLoadoutServer,
  duplicateLoadoutServer,
  deleteLoadoutServer,
  fetchFriendshipsStateServer,
  claimFriendshipCoopMissionServer,
  resetFriendshipOnRemovalServer,
  fetchTrophiesAndHiddenServer,
  fetchMarketplaceStateServer,
  toggleMarketplaceWishlistServer,
  purchaseMarketplaceItemServer,
  attemptMarketplaceRmCheckoutServer,
  claimRankedDivisionRewardServer,
  fetchTournamentsStateServer,
  createTournamentServer,
  joinTournamentServer,
  fetchSpectatorMatchesServer,
  sendSpectatorCheerServer,
  toggleFollowCompetitorServer,
  fetchCollectionCompletionServer,
  claimCollectionMilestoneServer,
  giveEndorsementServer,
  reportEndorsementAbuseServer,
  fetchPrestigeStateServer,
  unlockPrestigeTierServer,
  claimPrestigeChallengeServer,
  fetchSeasonalRecapServer,
  updateSeasonalRecapVisibilityServer,
} from '../services/aaaGamingService';
import {
  cancelPremiumPreRegistrationServer,
  fetchMyPremiumPreRegistrationServer,
  fetchPremiumCampaignSummaryServer,
  fetchPremiumLiveCountServer,
  initFutureRazorpayCheckoutServer,
  submitPremiumPreRegistrationServer,
  subscribePremiumOwnRegistrationRealtime,
} from '../services/premiumPreregService';
import { normalizeCountryCode } from '../data/premiumPricingData';
import { getHeroById, mapClassToDefaultHeroId } from '../data/heroesData';
import { CAMPAIGN_CHAPTERS, TUTORIAL_STEPS } from '../data/campaignData';
import {
  GLOBAL_EXCLUSIVE_ACHIEVEMENTS,
  GlobalMetricSnapshot,
  getMetricValueForRequirement,
} from '../data/globalLegendsData';
import {
  INITIAL_PLAYER_STATS,
  INITIAL_HABITS,
  INITIAL_QUESTS,
  INITIAL_BUFFS,
  INITIAL_KINGDOMS,
  INITIAL_ACHIEVEMENTS,
  INITIAL_SHOP_ITEMS,
  AETHER_RANK_STAGES,
} from '../data/initialData';
import { getRarityStyle } from '../utils/rarityStyles';
import { sound } from '../utils/audio';
import {
  applyPlayerXpProgression,
  computeTotalXp,
  ProfileFreshnessMarker,
  reconcileLoadedStatsProgression,
  shouldAcceptServerProfileUpdate,
} from '../utils/levelProgression';
import {
  incrementExerciseCounterMap,
  reconcileExerciseCounters,
} from '../utils/exerciseCounters';
import { characterWarriorAvatarImg, getHeroArtwork, getRpgAvatarForClass } from '../assets/images';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import { getOAuthRedirectUrl, sanitizeAuthErrorMessage } from '../lib/authRedirect';
import {
  loadCloudGameState,
  saveCloudGameState,
  saveCloudWorkout,
  saveCloudNutrition,
  saveCloudHabitLog,
  updateCloudProfile,
  checkLocalDataForMigration,
  CloudFullGameState,
} from '../services/cloudSaveService';
import {
  bootstrapUnifiedPlayerState,
  saveClientPreferencesServer,
  lockHeroSelectionServer,
  claimHabitRewardServer,
  createHabitServer,
  archiveHabitServer,
  logWorkoutServer,
  fetchWorkoutStateServer,
  fetchNutritionStateServer,
  logNutritionServer,
  deleteNutritionMealServer,
  logWaterGlassServer,
  resetWaterDailyServer,
  fetchDungeonStateServer,
  equipDungeonLoadoutServer,
  startDungeonBattleServer,
  saveDungeonProgressServer,
  clearDungeonRoomServer,
  failDungeonEncounterServer,
  playDungeonTurnServer,
  resetDungeonBattleServer,
  claimRivalryBattleRewardSupabaseServer,
  fetchClaimsStateServer,
  claimQuestServer,
  claimAchievementServer,
  syncDungeonProgressToSupabaseServer,
  syncExternalActivityRewardToSupabaseServer,
  fetchShopCatalogServer,
  purchaseShopItemServer,
  toggleBuffServer,
  discoverBossWeaknessServer,
  startBossEncounterServer,
  bossCombatTurnServer,
  completeBossVictoryServer,
  resetBossEncounterServer,
  claimStoryRewardServer,
  fetchLeaderboardServer,
  fetchGuildsServer,
  createGuildServer,
  joinGuildServer,
  leaveGuildServer,
  requestJoinGuildServer,
  respondGuildRequestServer,
  inviteToGuildServer,
  respondGuildInviteServer,
  listMyGuildInvitesServer,
  disbandGuildServer,
  createGuildChallengeServer,
  getGuildDetailsServer,
  updateGuildDetailsServer,
  manageGuildMemberServer,
  fetchFriendshipsServer,
  searchChampionsServer,
  getPublicPlayerProfileServer,
  sendFriendRequestServer,
  cancelFriendRequestServer,
  respondFriendRequestServer,
  removeFriendServer,
  blockUserServer,
  unblockUserServer,
  listBlockedUsersServer,
  fetchChatMessagesServer,
  sendChatMessageServer,
  reportChatMessageServer,
  fetchNotificationsServer,
  markNotificationsReadServer,
  subscribeUnifiedRealtime,
  getPeriodKeyForFrequency,
  getUserTimezone,
  generateDailyQuestsAiServer,
  generateDailyQuestReportAiServer,
  fetchPlayerDynamicQuestsServer,
  saveGeneratedDailyQuestsServer,
  addMentorDailyQuestServer,
  updateDynamicQuestProgressServer,
  claimDynamicQuestServer,
  saveDailyReportServer,
  fetchDailyReportServer,
  fetchHallOfLegendsServer,
  claimGlobalAchievementServer,
  setEquippedLegendTitleServer,
  createIdempotencyKey,
  fetchSkillTreeStateServer,
  normalizeSkillTreeState,
  recordVerifiedSkillActivityServer,
  unlockSkillNodeServer,
  claimSkillMilestoneServer,
  upgradeConstellationNodeServer,
  setPresenceStatusServer,
  sendPresenceHeartbeatServer,
  sendPresenceOfflineBeacon,
  fetchPresenceBatchServer,
  syncPrivacyProfileServer,
  fetchServerFilteredPublicProfile,
  enforceDirectoryPrivacyServer,
  fetchAnimationEffectsStateServer,
  purchaseAnimationEffectServer,
  equipAnimationEffectServer,
  fetchHeroEntitlementStatusServer,
  selectPlayableHeroServer,
  fetchProfileAvatarServer,
  uploadProfileAvatarServer,
  removeProfileAvatarServer,
} from '../services/unifiedBackendService';
import { CloudSyncStatus } from '../components/Navigation/CloudSyncIndicator';
import { User as SupabaseUser } from '@supabase/supabase-js';

interface GameContextType {
  user: UserAccount | null;
  isAuthLoading: boolean;
  isAuthenticated: boolean;
  stats: PlayerStats;
  habits: Habit[];
  quests: Quest[];
  buffs: Buff[];
  kingdoms: Kingdom[];
  fitnessSessions: FitnessSession[];
  meals: Meal[];
  waterGlasses: number;
  achievements: Achievement[];
  guilds: Guild[];
  chatMessages: ChatMessage[];
  transactions: Transaction[];
  shopItems: ShopItem[];
  friends: FriendRecord[];
  blockedUsers: BlockedUserSummary[];
  guildInvites: MyGuildInviteRecord[];
  selectedPublicProfileId: string | null;
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  unifiedBackendReady: boolean;
  activeTab: string;
  socialSubTab:
    | 'leaderboard'
    | 'friends'
    | 'activity-feed'
    | 'workout-parties'
    | 'friendships';
  setSocialSubTab: (
    subTab:
      | 'leaderboard'
      | 'friends'
      | 'activity-feed'
      | 'workout-parties'
      | 'friendships'
  ) => void;
  characterSubTab: 'overview' | 'trophies';
  setCharacterSubTab: (subTab: 'overview' | 'trophies') => void;
  guildsSubTab: 'directory' | 'territory-wars';
  setGuildsSubTab: (subTab: 'directory' | 'territory-wars') => void;
  eventsSubTab: 'events' | 'decisions';
  setEventsSubTab: (subTab: 'events' | 'decisions') => void;
  progressionSubTab: 'quests' | 'skill-tree';
  setProgressionSubTab: (subTab: 'quests' | 'skill-tree') => void;
  questHubSubTab: 'board' | 'achievements';
  setQuestHubSubTab: (subTab: 'board' | 'achievements') => void;
  visionSubTab: 'workout_media' | 'live_camera' | 'food_photo';
  setVisionSubTab: (subTab: 'workout_media' | 'live_camera' | 'food_photo') => void;
  // Polish 2.0 Phase 1: Advanced Player Identity
  identityState: PlayerIdentityState | null;
  identityLoading: boolean;
  refreshIdentityState: () => Promise<void>;
  syncVerifiedIdentitySnapshot: () => Promise<void>;
  selectIdentityTitle: (titleId: string | null) => Promise<{ success: boolean; error?: string }>;
  selectSecondaryIdentityTitle: (titleId: string | null) => Promise<{ success: boolean; error?: string }>;
  featureIdentityBadges: (badgeIds: string[]) => Promise<{ success: boolean; error?: string }>;
  claimGlobalRareBadge: (
    badgeId: string
  ) => Promise<{ success: boolean; alreadyClaimedGlobally?: boolean; error?: string }>;
  // Polish 2.0 Phase 2: Intelligent Notifications & Preferences
  notificationPreferences: ServerNotificationPreferences;
  notificationCategoryCounts: Record<string, { total: number; unread: number }>;
  refreshNotificationsState: (category?: NotificationCategory | 'all') => Promise<void>;
  saveServerNotificationPreferences: (
    prefs: Partial<ServerNotificationPreferences>
  ) => Promise<{ success: boolean; error?: string }>;
  dismissNotification: (notificationId: string) => Promise<void>;
  navigateFromNotification: (notif: AppNotification) => void;
  // Polish 2.0 Phase 3: 50-Level Seasonal Battle Pass
  seasonState: PlayerSeasonStateResponse | null;
  seasonLoading: boolean;
  refreshSeasonState: (page?: number) => Promise<void>;
  claimSeasonChallenge: (
    challengeId: string
  ) => Promise<{ success: boolean; seasonXpAwarded?: number; error?: string }>;
  claimSeasonMilestone: (
    milestoneId: string,
    track?: 'free' | 'elite'
  ) => Promise<{ success: boolean; rewardLabel?: string; error?: string }>;
  unlockSeasonElite: () => Promise<{ success: boolean; error?: string }>;
  initSeasonPremiumCheckout: () => Promise<{
    success: boolean;
    alreadyUnlocked?: boolean;
    order?: {
      orderId: string;
      amountInr: number;
      currency: 'INR';
      seasonId: string;
      seasonName: string;
      createdAt: string;
    };
    error?: string;
  }>;
  confirmSeasonPremiumCheckout: (
    orderId: string,
    paymentReference?: string
  ) => Promise<{
    success: boolean;
    alreadyUnlocked?: boolean;
    receipt?: { orderId: string; amountInr: number; currency: string; paidAt: string };
    error?: string;
  }>;
  // Expansion 3.0 & AAA-15 State & Actions
  feedData: FeedListResponse | null;
  feedFilter: FeedFilter;
  feedLoading: boolean;
  refreshActivityFeed: (filter?: FeedFilter, page?: number) => Promise<void>;
  shareFeedWorkoutNote: (params: {
    verifiedRef: string;
    title: string;
    summary: string;
    highlightValue?: string;
    commentPermission?: FeedCommentPermission;
  }) => Promise<{ success: boolean; error?: string }>;
  reactToFeedPost: (postId: string, emoji: FeedReactionKey) => Promise<{ success: boolean; error?: string }>;
  commentOnFeedPost: (postId: string, body: string) => Promise<{ success: boolean; error?: string }>;
  deleteFeedPost: (postId: string) => Promise<{ success: boolean; error?: string }>;
  updateFeedCommentPermission: (
    postId: string,
    permission: FeedCommentPermission
  ) => Promise<{ success: boolean; error?: string }>;
  workoutParties: WorkoutParty[];
  workoutPartyHistory: WorkoutPartyHistoryEntry[];
  partiesLoading: boolean;
  refreshWorkoutParties: () => Promise<void>;
  createWorkoutParty: (params: {
    title?: string;
    challengeId: string;
    visibility?: 'friends' | 'private' | 'public';
    inviteFriendIds?: string[];
  }) => Promise<{ success: boolean; party?: WorkoutParty; error?: string }>;
  joinWorkoutPartyByCode: (roomCode: string) => Promise<{ success: boolean; party?: WorkoutParty; error?: string }>;
  inviteToWorkoutParty: (partyId: string, inviteeId: string) => Promise<{ success: boolean; error?: string }>;
  startWorkoutParty: (partyId: string) => Promise<{ success: boolean; error?: string }>;
  saveWorkoutPartySummary: (partyId: string) => Promise<{ success: boolean; error?: string }>;
  leaveWorkoutParty: (partyId: string) => Promise<{ success: boolean; error?: string }>;
  submitWorkoutPartyProgress: (
    partyId: string,
    verifiedSessionId: string,
    params: { durationMinutes?: number; repetitions?: number; verifiedWithAetherVision?: boolean }
  ) => Promise<{ success: boolean; error?: string }>;
  sendWorkoutPartyMessage: (
    partyId: string,
    content: string,
    kind?: 'message' | 'reaction'
  ) => Promise<{ success: boolean; error?: string }>;
  cosmeticsState: PlayerCosmeticState | null;
  refreshCosmeticsState: () => Promise<void>;
  equipCosmetic: (cosmeticId: string) => Promise<{ success: boolean; error?: string }>;
  unequipCosmeticSlot: (slot: CosmeticSlot) => Promise<{ success: boolean; error?: string }>;
  claimCosmeticMilestone: (milestoneId: string) => Promise<{ success: boolean; error?: string }>;
  saveHumanAvatarConfig: (
    human: Partial<import('../types/game').HumanAvatarConfig>
  ) => Promise<{ success: boolean; error?: string }>;
  unlockModernGear: (itemId: string) => Promise<{ success: boolean; error?: string }>;
  saveLoadout: (
    loadout: Partial<PlayerLoadout> & { name: string; context: 'default' | 'competition' }
  ) => Promise<{ success: boolean; error?: string }>;
  equipLoadout: (loadoutId: string, applyAs?: 'default' | 'competition') => Promise<{ success: boolean; error?: string }>;
  duplicateLoadout: (loadoutId: string) => Promise<{ success: boolean; error?: string }>;
  deleteLoadout: (loadoutId: string) => Promise<{ success: boolean; error?: string }>;
  communityDecisionPolls: CommunityPoll[];
  communityDecisionArchive: CommunityPoll[];
  refreshCommunityDecisions: () => Promise<void>;
  castCommunityDecisionVote: (pollId: string, optionIds: string[]) => Promise<{ success: boolean; error?: string }>;
  reportCommunityDecisionPoll: (pollId: string, reason: string) => Promise<{ success: boolean; error?: string }>;
  trophyShowcase: TrophyShowcaseState | null;
  hiddenAchievements: HiddenAchievementClientView[];
  refreshTrophyShowcase: () => Promise<void>;
  updatePinnedTrophies: (pinnedIds: string[]) => Promise<{ success: boolean; error?: string }>;
  territoryWarsState: TerritoryWarsStateResponse | null;
  refreshTerritoryWars: () => Promise<void>;
  registerGuildTerritoryWar: (
    guildId: string,
    guildName: string,
    guildTag: string,
    membersCount: number
  ) => Promise<{ success: boolean; error?: string }>;
  selectTerritoryMission: (
    territoryId: string,
    stance: TerritoryMissionStance
  ) => Promise<{ success: boolean; error?: string }>;
  claimCommunityChallenge: (challengeId: string) => Promise<{ success: boolean; error?: string }>;
  // AAA-15 Economy, Cards, Marketplace, Collection, Friendships, Prestige, Calendar, Recap, Tournaments, Spectator
  walletState: PlayerWalletState | null;
  cardsState: CardsStateResponse | null;
  refreshCardsState: () => Promise<void>;
  openCardPack: (
    packId: string,
    currency?: 'gold'
  ) => Promise<{
    success: boolean;
    drawnCards?: Array<{ cardId: string; isNew: boolean; bonusGoldGranted: number }>;
    totalBonusGoldGranted?: number;
    error?: string;
  }>;
  setFavoriteCards: (cardIds: string[]) => Promise<{ success: boolean; error?: string }>;
  claimCardAchievement: (achievementId: string) => Promise<{ success: boolean; error?: string }>;
  marketplaceState: MarketplaceStateResponse | null;
  refreshMarketplaceState: () => Promise<void>;
  toggleMarketplaceWishlist: (itemId: string) => Promise<{ success: boolean; error?: string }>;
  purchaseMarketplaceItem: (
    itemId: string
  ) => Promise<{ success: boolean; error?: string }>;
  attemptMarketplaceRmCheckout: () => Promise<{ ok: boolean; error?: string }>;
  collectionState: CollectionCompletionResponse | null;
  refreshCollectionState: () => Promise<void>;
  claimCollectionMilestone: (milestoneId: string) => Promise<{ success: boolean; error?: string }>;
  friendshipLevels: FriendshipProgressRecord[];
  refreshFriendshipsExtended: () => Promise<void>;
  claimFriendshipCoopMission: (friendId: string, missionId: string) => Promise<{ success: boolean; error?: string }>;
  prestigeState: PlayerPrestigeState | null;
  refreshPrestigeState: () => Promise<void>;
  unlockPrestigeTier: () => Promise<{ success: boolean; error?: string }>;
  claimPrestigeChallenge: (challengeId: string) => Promise<{ success: boolean; error?: string }>;
  seasonalRecap: SeasonalStatsRecap | null;
  refreshSeasonalRecap: (seasonId?: string) => Promise<void>;
  updateSeasonalRecapVisibility: (visibility: SeasonalStatVisibility) => Promise<{ success: boolean; error?: string }>;
  claimRankedDivisionReward: (division: RankedDivisionName) => Promise<{ success: boolean; rewardTitleName?: string; error?: string }>;
  tournaments: CommunityTournament[];
  refreshTournaments: () => Promise<void>;
  createTournament: (params: { title: string; subtitle?: string; mode: CompetitiveRivalMode }) => Promise<{ success: boolean; error?: string }>;
  joinTournament: (tournamentId: string) => Promise<{ success: boolean; error?: string }>;
  spectatorMatches: SpectatorLiveMatchSummary[];
  followedCompetitorIds: string[];
  refreshSpectatorMatches: () => Promise<void>;
  sendSpectatorCheer: (params: { matchId: string; targetUserId: string; emoji: string }) => Promise<{ success: boolean; error?: string }>;
  toggleFollowCompetitor: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  giveEndorsement: (params: { targetUserId: string; category: EndorsementCategory; note?: string }) => Promise<{ success: boolean; summary?: PlayerEndorsementSummary; error?: string }>;
  reportEndorsementAbuse: (params: { targetUserId: string; endorsementId?: string; reason: string }) => Promise<{ success: boolean; error?: string }>;
  // Polish 2.0 Phase 4: Advanced Leaderboards
  queryAdvancedLeaderboard: (
    scope: LeaderboardScope,
    page?: number,
    limit?: number
  ) => Promise<{
    ok: boolean;
    data?: AdvancedLeaderboardResponse;
    isLiveBackend: boolean;
    error?: string;
  }>;
  // Phase 1: Real-Life Skill Tree (Strictly Independent from Player XP)
  skillTreeState: PlayerSkillTreeState;
  skillTreeLoading: boolean;
  lastSkillAwardBanner: SkillActivityAwardResult | null;
  dismissSkillAwardBanner: () => void;
  refreshSkillTreeState: () => Promise<void>;
  reconcileSkillTree: () => Promise<{ ok: boolean; reconciledCount?: number }>;
  unlockSkillNode: (nodeId: string) => Promise<{ success: boolean; error?: string }>;
  upgradeConstellationNode: (nodeId: string) => Promise<ConstellationUpgradeResult>;
  claimSkillMilestone: (milestoneId: string) => Promise<{ success: boolean; error?: string }>;
  logVerifiedStudySession: (params: {
    topic: string;
    durationMinutes: number;
    reflection: string;
  }) => Promise<SkillActivityAwardResult>;
  // Level-Based 2D Shadow Combat Dungeons
  dungeonState: DungeonStatePayload | null;
  dungeonLoading: boolean;
  refreshDungeonState: () => Promise<void>;
  equipDungeonLoadout: (params: { weaponId?: string; armorId?: string }) => Promise<{
    success: boolean;
    error?: string;
    state?: DungeonStatePayload;
  }>;
  startDungeonBattle: (targetLevel?: number, difficulty?: DungeonDifficultyTier) => Promise<{
    success: boolean;
    state?: DungeonStatePayload;
    error?: string;
  }>;
  clearDungeonRoom: (params: {
    encounterId: string;
    roomIndex: number;
    defeatedEnemyIds: string[];
    remainingHp: number;
    damageDealt: number;
  }) => Promise<ShadowRoomClearResult>;
  saveDungeonProgress: (params: {
    encounterId: string;
    bossHp?: number;
    playerHp?: number;
  }) => Promise<void>;
  failDungeonEncounter: (encounterId: string) => Promise<void>;
  playDungeonTurn: (action: DungeonCombatAction) => Promise<DungeonTurnOutcome>;
  resetDungeonBattle: () => Promise<void>;
  // Phase 2: Weekly Boss Battles
  weeklyBossState: WeeklyBossStatePayload | null;
  weeklyBossLoading: boolean;
  refreshWeeklyBossState: (page?: number) => Promise<void>;
  claimWeeklyBossReward: (
    claimType: 'mission' | 'milestone' | 'participation' | 'defeat' | 'top_contributor',
    claimId: string
  ) => Promise<{ success: boolean; error?: string; rewards?: { xp: number; gold: number } }>;
  // Real-Time 1v1 Fitness Battle Arena
  rivalsState: RivalryArenaStateResponse | null;
  rivalsLoading: boolean;
  refreshRivalsState: () => Promise<void>;
  joinRivalsQuickMatch: () => Promise<{
    success: boolean;
    matched?: boolean;
    battle?: RivalryBattle | null;
    error?: string;
  }>;
  cancelRivalsQuickMatch: () => Promise<{ success: boolean; error?: string }>;
  challengeFriendRival: (params: {
    opponentId: string;
    opponentName: string;
  }) => Promise<{ success: boolean; battle?: RivalryBattle; error?: string }>;
  respondRivalInvite: (
    battleId: string,
    decision: 'accept' | 'decline'
  ) => Promise<{ success: boolean; battle?: RivalryBattle; error?: string }>;
  cancelRivalInvite: (battleId: string) => Promise<{ success: boolean; error?: string }>;
  confirmRivalReady: (
    battleId: string,
    ready?: boolean
  ) => Promise<{ success: boolean; battle?: RivalryBattle; error?: string }>;
  submitBattleReps: (params: {
    battleId: string;
    exerciseType: RivalryExerciseId;
    reps: number;
    verificationMode: RivalryVerificationMode;
    confidence?: number | null;
    clientEventId: string;
  }) => Promise<{
    success: boolean;
    duplicate?: boolean;
    event?: RivalryBattleEvent;
    battle?: RivalryBattle;
    error?: string;
  }>;
  heartbeatRivalBattle: (
    battleId?: string,
    currentExercise?: RivalryExerciseId
  ) => Promise<void>;
  disconnectRivalBattle: (
    battleId: string
  ) => Promise<{ success: boolean; battle?: RivalryBattle; error?: string }>;
  claimRivalBattleReward: (
    battleId: string
  ) => Promise<{ success: boolean; rewardClaim?: RivalryRewardClaimInfo; error?: string }>;
  blockRivalUser: (targetUserId: string, unblock?: boolean) => Promise<{ success: boolean; error?: string }>;
  // Phase 4: AI Fitness Mentor
  mentorMessages: MentorChatMessage[];
  mentorQuests: MentorRecommendedQuest[];
  mentorWeeklyAnalysis: MentorWeeklyAnalysis | null;
  mentorLoading: boolean;
  mentorError: string | null;
  refreshAiMentorState: () => Promise<void>;
  sendAiMentorMessage: (message: string) => Promise<{ success: boolean; error?: string }>;
  requestMentorWeeklyAnalysis: () => Promise<{ success: boolean; error?: string }>;
  acceptMentorQuest: (questId: string) => Promise<{ success: boolean; error?: string }>;
  // Phase 5: Community Events
  communityEventState: CommunityEventPlayerState | null;
  communityEventLoading: boolean;
  refreshCommunityEventState: () => Promise<void>;
  claimCommunityMilestone: (milestoneId: string) => Promise<{ success: boolean; error?: string }>;
  // Phase 6: Personal Records Museum
  museumData: MuseumQueryResponse | null;
  museumLoading: boolean;
  refreshMuseumRecords: (params?: {
    category?: MuseumCategory | 'all';
    pbOnly?: boolean;
    search?: string;
    sort?: 'newest' | 'oldest' | 'rarity' | 'value';
    page?: number;
  }) => Promise<void>;
  reconcileMuseum: () => Promise<{ ok: boolean; reconciledCount?: number }>;
  inspectPlayerMuseumRecords: (
    targetUserId: string,
    page?: number
  ) => Promise<{ ok: boolean; data?: MuseumQueryResponse; error?: string }>;
  // Advanced Fitness Intelligence System
  fitnessIntelState: FitnessIntelligenceStatePayload | null;
  fitnessIntelLoading: boolean;
  fitnessTimeframe: FitnessTimeframeFilter;
  mentorWorkoutRec: MentorWorkoutRecommendationPayload | null;
  mentorProgressAnalysis: MentorProgressAnalysisPayload | null;
  mentorDailyGuidance: MentorDailyGuidancePayload | null;
  refreshFitnessIntelligence: (timeframe?: FitnessTimeframeFilter) => Promise<void>;
  saveFitnessProfile: (updates: Partial<FitnessProfile>) => Promise<{ success: boolean; error?: string }>;
  logStructuredWorkout: (params: {
    exerciseId: string;
    exerciseName?: string;
    sets: StructuredWorkoutSet[];
    durationSeconds?: number;
    distanceKm?: number;
    restSeconds?: number;
    rpe?: number | null;
    notes?: string;
    status?: StructuredWorkoutStatus;
    performedAt?: string;
  }) => Promise<{
    success: boolean;
    deduplicated?: boolean;
    newlyBrokenPrs?: FitnessPersonalRecord[];
    workout?: StructuredWorkoutEntry;
    error?: string;
  }>;
  editStructuredWorkout: (
    workoutId: string,
    patch: {
      exerciseId?: string;
      exerciseName?: string;
      sets?: StructuredWorkoutSet[];
      durationSeconds?: number;
      distanceKm?: number;
      restSeconds?: number;
      rpe?: number | null;
      notes?: string;
      status?: StructuredWorkoutStatus;
      performedAt?: string;
      editReason?: string;
    }
  ) => Promise<{ success: boolean; error?: string }>;
  deleteStructuredWorkout: (workoutId: string, reason?: string) => Promise<{ success: boolean; error?: string }>;
  fetchWorkoutAuditTrail: (workoutId: string) => Promise<{ ok: boolean; logs?: WorkoutAuditLogEntry[]; error?: string }>;
  generateFitnessTrainingPlan: () => Promise<{ success: boolean; plan?: FitnessTrainingPlan; error?: string }>;
  updatePlannedWorkoutSession: (params: {
    planId: string;
    sessionId: string;
    action: 'accept' | 'complete' | 'skip' | 'reschedule' | 'replace_exercise';
    newDayIndex?: number;
    slotId?: string;
    newExerciseId?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  requestMentorWorkoutRecommendation: (focusHint?: string) => Promise<{ success: boolean; error?: string }>;
  requestMentorProgressAnalysis: () => Promise<{ success: boolean; error?: string }>;
  requestMentorDailyGuidance: () => Promise<{ success: boolean; error?: string }>;
  // Feature 10: AI-Powered Dynamic Quest Generator
  dynamicDailyQuests: DynamicDailyQuest[];
  dynamicQuestHistory: DynamicQuestHistoryEntry[];
  aiMentorMemory: AiQuestMentorMemory;
  isGeneratingDailyQuests: boolean;
  questGenerationError: string | null;
  mentorGreeting: string | null;
  generateTodaysAiQuests: (checkIn?: {
    availableMinutes?: number;
    energyLevel?: 'low' | 'medium' | 'high';
    focusNote?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  submitDynamicQuestEvidence: (questId: string, evidenceNote: string) => Promise<{ success: boolean; error?: string }>;
  claimDynamicQuest: (questId: string) => Promise<{ success: boolean; error?: string; xpAwarded?: number; goldAwarded?: number }>;
  // Feature 11: Daily Quest Report
  dailyReport: DailyQuestReportData | null;
  isGeneratingDailyReport: boolean;
  dailyReportError: string | null;
  generateTodaysDailyReport: (forceRefresh?: boolean) => Promise<{ success: boolean; error?: string }>;
  // Feature 12: Global Exclusive Achievements & Hall of Legends
  hallOfLegends: HallOfLegendsEntry[];
  legendAnnouncements: GlobalLegendAnnouncement[];
  recentGlobalUnlockCelebration: HallOfLegendsEntry | null;
  hallLoading: boolean;
  equippedLegendMap: Record<
    string,
    { achievementId: string; titleTag: string; titleStyle: GlobalTitleStyle; emblemIcon: string }
  >;
  refreshHallOfLegends: () => Promise<void>;
  claimGlobalExclusiveAchievement: (
    achievementId: string
  ) => Promise<{ success: boolean; error?: string; ownerUsername?: string; goldAwarded?: number }>;
  equipGlobalLegendTitle: (achievementId: string | null) => Promise<{ success: boolean; error?: string }>;
  dismissGlobalUnlockCelebration: () => void;
  showAuthModal: boolean;
  authMode: 'login' | 'register';
  activeBuffs: Buff[];
  selectedHeroId: PlayableHeroId;
  heroLocked: boolean;
  heroSelectedAt: string | null;
  heroEntitlement: HeroEntitlementStatus | null;
  refreshHeroEntitlement: () => Promise<void>;
  showHeroSelectModal: boolean;
  setShowHeroSelectModal: (show: boolean) => void;
  selectPlayableHero: (heroId: PlayableHeroId) => Promise<{ success: boolean; requiresPremium?: boolean; error?: string }>;
  animationEffectsState: PlayerAnimationEffectsState | null;
  activeAnimationFx: { triggerId: number; slot: AnimationEffectSlot; effectId: string; label?: string } | null;
  triggerAnimationFx: (slot: AnimationEffectSlot, label?: string) => void;
  refreshAnimationEffectsState: () => Promise<void>;
  purchaseAnimationEffect: (effectId: string) => Promise<{ success: boolean; error?: string }>;
  equipAnimationEffect: (slot: AnimationEffectSlot, effectId: string | null) => Promise<{ success: boolean; error?: string }>;
  uploadProfileAvatar: (params: {
    fileBlob: Blob;
    dataUrl: string;
    mimeType: string;
  }) => Promise<{ success: boolean; avatarUrl?: string | null; error?: string }>;
  removeProfileAvatar: () => Promise<{ success: boolean; error?: string }>;
  rpgAttributes: RpgAttributes;
  reclaimHonorQuest: ReclaimHonorQuestState;
  claimReclaimHonorReward: () => Promise<{ success: boolean; error?: string }>;
  campaignProgress: CampaignProgressState;
  evaluateChapterRequirements: (chapterId: string) => { met: boolean; missing: string[] };
  claimCampaignChapterReward: (chapterId: string) => Promise<{ success: boolean; error?: string }>;
  tutorialState: TutorialState;
  startTutorial: (startStepIndex?: number) => void;
  nextTutorialStep: () => void;
  prevTutorialStep: () => void;
  skipTutorial: () => void;
  completeTutorial: () => void;
  setActiveTab: (tab: string) => void;
  setShowAuthModal: (show: boolean, mode?: 'login' | 'register') => void;
  authError: string | null;
  clearAuthError: () => void;
  authCallbackError: string | null;
  clearAuthCallbackError: () => void;
  logout: () => Promise<void>;
  recheckAuthSession: () => Promise<void>;
  updateUser: (updates: Partial<UserAccount>) => Promise<{ success: boolean; error?: string }>;
  finishOnboarding: (accountData: Partial<UserAccount>, options?: { soundEnabled?: boolean }) => Promise<{ success: boolean; error?: string }>;
  // Habit Actions (Anti-Exploit)
  toggleHabitComplete: (habitId: string) => Promise<{ success: boolean; error?: string }>;
  createHabit: (newHabit: Omit<Habit, 'id' | 'completedToday' | 'streak' | 'history'>) => Promise<{ success: boolean; error?: string }>;
  deleteHabit: (habitId: string) => Promise<void>;
  isHabitClaimedForCurrentPeriod: (habit: Habit) => boolean;
  // Quest Actions
  claimQuest: (questId: string) => Promise<{ success: boolean; error?: string; xpAwarded?: number; goldAwarded?: number }>;
  // Shop Actions
  purchaseShopItem: (itemId: string) => Promise<{ success: boolean; error?: string }>;
  // Buff Actions
  activateBuff: (buffId: string) => void;
  // Fitness Actions
  logFitnessSession: (
    session: Omit<FitnessSession, 'id' | 'timestamp' | 'playerXpEarned'> & {
      idempotencyKey?: string;
      visionProof?: string;
    }
  ) => Promise<{
    success: boolean;
    error?: string;
    deduplicated?: boolean;
    dailyCapReached?: boolean;
    rewards?: {
      playerXp: number;
      gold: number;
      aetherPoints: number;
      buffActivated: boolean;
    };
  }>;
  // Nutrition Actions
  logMeal: (
    meal: Omit<Meal, 'id' | 'timestamp'> & { idempotencyKey?: string }
  ) => Promise<{
    success: boolean;
    error?: string;
    deduplicated?: boolean;
    dailyCapReached?: boolean;
    rewards?: {
      playerXp: number;
      gold: number;
      aetherPoints: number;
    };
  }>;
  deleteMeal: (mealId: string) => Promise<{ success: boolean; error?: string }>;
  addWaterGlass: () => Promise<{ success: boolean; error?: string }>;
  resetWaterGlasses: () => Promise<{ success: boolean; error?: string }>;
  // Boss Battle Actions
  startBossBattle: (kingdomId: string) => Promise<{
    success: boolean;
    playerHp: number;
    playerStamina: number;
    turnCount: number;
    telegraphActive: boolean;
    error?: string;
  }>;
  attackBoss: (
    kingdomId: string,
    attackType: 'standard' | 'power' | 'special' | 'attack' | 'ability' | 'defend' | 'dodge',
    abilityId?: string,
    isWarningActive?: boolean
  ) => Promise<{
    playerDamage: number;
    bossDamage: number;
    isCrit: boolean;
    isWeaknessHit: boolean;
    isDefended: boolean;
    isDodged: boolean;
    bossDefeated: boolean;
    playerDefeated: boolean;
    combatLog: string;
    newPhase?: number;
    playerHp?: number;
    playerStamina?: number;
    turnCount?: number;
    telegraphActive?: boolean;
    error?: string;
  }>;
  discoverBossWeakness: (kingdomId: string) => void;
  resetBossBattle: (kingdomId: string) => void;
  // Achievement Actions
  claimAchievement: (achievementId: string) => Promise<{ success: boolean; error?: string; xpAwarded?: number; goldAwarded?: number }>;
  // Social, Friend Discovery, Guilds, Leaderboard & Notifications Actions
  openPublicProfile: (userId: string) => void;
  closePublicProfile: () => void;
  getPublicPlayerProfile: (userId: string) => Promise<{ success: boolean; data?: PublicPlayerProfile; error?: string }>;
  refreshSocialState: () => Promise<void>;
  fetchLeaderboard: (scope: LeaderboardScope) => Promise<{ entries: LeaderboardEntry[]; isLiveBackend: boolean }>;
  sendChatMessage: (channel: 'guild' | 'general' | 'whisper', text: string, recipientId?: string) => Promise<{ success: boolean; error?: string }>;
  reportChatMessage: (messageId: string) => Promise<void>;
  toggleGuildMembership: (guildId: string) => Promise<{ success: boolean; error?: string }>;
  leaveGuild: () => Promise<{ success: boolean; error?: string }>;
  createGuild: (params: {
    name: string;
    tag: string;
    description: string;
    emblem?: string;
    isPublic?: boolean;
    minLevel?: number;
  }) => Promise<{ success: boolean; error?: string }>;
  getGuildDetails: (guildId: string) => Promise<{ success: boolean; data?: GuildDetailsData; error?: string }>;
  requestJoinGuild: (guildId: string, message?: string) => Promise<{ success: boolean; error?: string }>;
  respondGuildRequest: (requestId: string, accept: boolean) => Promise<{ success: boolean; error?: string }>;
  inviteToGuild: (guildId: string, targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  respondGuildInvite: (inviteId: string, accept: boolean) => Promise<{ success: boolean; error?: string }>;
  disbandGuild: (guildId: string) => Promise<{ success: boolean; error?: string }>;
  updateGuildDetails: (params: {
    guildId: string;
    description?: string | null;
    weeklyQuestName?: string | null;
    isPublic?: boolean | null;
    minLevel?: number | null;
    emblem?: string | null;
  }) => Promise<{ success: boolean; error?: string }>;
  manageGuildMember: (
    guildId: string,
    targetUserId: string,
    action: 'promote' | 'demote' | 'kick' | 'transfer_leader'
  ) => Promise<{ success: boolean; error?: string }>;
  createGuildChallenge: (params: {
    guildId: string;
    title: string;
    targetValue: number;
    rewardGold?: number;
    rewardPlayerXp?: number;
  }) => Promise<{ success: boolean; error?: string }>;
  searchChampions: (query?: string, limit?: number, offset?: number) => Promise<ChampionSummary[]>;
  sendFriendRequest: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  cancelFriendRequest: (friendshipId: string) => Promise<{ success: boolean; error?: string }>;
  respondFriendRequest: (friendshipId: string, accept: boolean) => Promise<void>;
  removeFriend: (friendshipId: string) => Promise<void>;
  blockUser: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  unblockUser: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  markNotificationRead: (notificationId?: string, category?: NotificationCategory | 'all') => Promise<void>;
  // System Actions
  toggleSound: () => void;
  resetAllData: () => void;
  exportData: () => string;
  // Cloud & Supabase Persistence
  cloudStatus: CloudSyncStatus;
  lastSavedAt: Date | null;
  showMigrationModal: boolean;
  migrationSummary: string;
  showSupabaseConfigModal: boolean;
  setShowSupabaseConfigModal: (show: boolean) => void;
  loginWithSupabase: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogleWithSupabase: () => Promise<{ success: boolean; error?: string }>;
  registerWithSupabase: (params: { email: string; password: string; username: string }) => Promise<{ success: boolean; requiresEmailConfirmation?: boolean; error?: string }>;
  resetPasswordWithSupabase: (email: string) => Promise<{ success: boolean; error?: string }>;
  performMigration: () => Promise<boolean>;
  skipMigration: () => void;
  triggerManualCloudSave: () => Promise<boolean>;
  // Phase 7: Discord-Style Player Presence & Granular Privacy
  myManualPresence: 'online' | 'away' | 'dnd' | 'offline';
  myEffectivePresence: PresenceStatus;
  autoAwayEnabled: boolean;
  autoAwayMinutes: number;
  presenceMap: Record<string, { status: PresenceStatus; lastActiveAt?: string | null; hidden?: boolean }>;
  setManualPresenceStatus: (status: 'online' | 'away' | 'dnd' | 'offline') => Promise<void>;
  updatePresencePreferences: (prefs: { autoAwayEnabled?: boolean; autoAwayMinutes?: number }) => Promise<void>;
  getPlayerPresence: (userId: string) => { status: PresenceStatus; lastActiveAt?: string | null; hidden?: boolean };
  queryPresencesBatch: (userIds: string[]) => Promise<void>;
  previewPublicProfileAs: (mode: 'public' | 'friend' | 'restricted') => Promise<any>;
  // Global Premium Pre-Registration & Live Counter
  premiumCampaign: PremiumPublicCampaignSummary | null;
  premiumLoading: boolean;
  myPremiumPreReg: PremiumPreRegistrationRecord | null;
  selectedPremiumCountry: string | null;
  showPremiumPreRegModal: boolean;
  setShowPremiumPreRegModal: (show: boolean) => void;
  pendingPremiumPreregIntent: boolean;
  setPremiumCountryCode: (countryCode: string) => Promise<void>;
  refreshPremiumCampaign: (countryOverride?: string | null) => Promise<void>;
  requestPreRegisterFlow: (countryOverride?: string | null) => void;
  preRegisterForPremium: (params?: {
    countryCode?: string;
    detectionMethod?: PremiumCountryDetectionMethod;
    termsAccepted?: boolean;
  }) => Promise<{
    success: boolean;
    duplicate?: boolean;
    error?: string;
    registration?: PremiumPreRegistrationRecord | null;
  }>;
  cancelPremiumPreRegistration: () => Promise<{ success: boolean; error?: string }>;
  attemptFuturePremiumCheckout: (
    planInterval: PremiumPlanInterval,
    countryCode?: string
  ) => Promise<{ ok: boolean; launched: boolean; error?: string }>;
}

const STORAGE_KEY_PREFIX = 'lifequest_v1_';
const PENDING_PREMIUM_INTENT_KEY = `${STORAGE_KEY_PREFIX}pending_premium_prereg`;
const PREMIUM_COUNTRY_OVERRIDE_KEY = `${STORAGE_KEY_PREFIX}premium_country_override`;

const ROUTE_TO_TAB: Record<string, string> = {
  '/': 'dashboard',
  '/dashboard': 'dashboard',
  '/quests': 'quests',
  '/habits': 'quests',
  '/profile': 'character',
  '/character': 'character',
  '/workouts': 'vision-training',
  '/fitness': 'vision-training',
  '/nutrition': 'nutrition',
  '/aether-vision': 'vision-training',
  '/vision-training': 'vision-training',
  '/boss-battles': 'boss-battles',
  '/dungeons': 'boss-battles',
  '/weekly-boss': 'boss-battles',
  '/storyline': 'dashboard',
  '/store': 'store',
  '/marketplace': 'store',
  '/customization': 'character',
  '/social': 'social',
  '/rivals': 'battle',
  '/mentor': 'mentor',
  '/events': 'events',
  '/museum': 'museum',
  '/records': 'museum',
  '/leaderboard': 'leaderboard',
  '/leaderboards': 'leaderboard',
  '/friends': 'friends',
  '/discover': 'friends',
  '/guilds': 'guilds',
  '/chat': 'chat',
  '/progression': 'progression',
  '/daily-report': 'quests',
  '/report': 'quests',
  '/rewards': 'achievements',
  '/achievements': 'achievements',
  '/hall-of-legends': 'hall-of-legends',
  '/legends': 'hall-of-legends',
  '/skill-tree': 'skill-tree',
  '/skills': 'skill-tree',
  '/seasons': 'seasons',
  '/notifications': 'notifications',
  '/feedback': 'feedback',
  '/premium': 'premium',
  '/superadmin': 'superadmin',
  '/settings': 'settings',
};

const resolveTabFromPathname = (pathname: string): string | null => {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return ROUTE_TO_TAB[normalized] || null;
};

const GameContext = createContext<GameContextType | undefined>(undefined);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Never auto-authenticate from localStorage; require verified Supabase session
  const [user, setUser] = useState<UserAccount | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  const [stats, setStats] = useState<PlayerStats>(() => {
    if (isSupabaseConfigured()) {
      return INITIAL_PLAYER_STATS;
    }
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'stats');
      if (stored) {
        const parsed = JSON.parse(stored);
        return reconcileLoadedStatsProgression({
          ...INITIAL_PLAYER_STATS,
          ...parsed,
          aetherRank: parsed.aetherRank || INITIAL_PLAYER_STATS.aetherRank,
          aetherPoints: typeof parsed.aetherPoints === 'number' ? parsed.aetherPoints : INITIAL_PLAYER_STATS.aetherPoints,
          aetherPointsNextRank: typeof parsed.aetherPointsNextRank === 'number' ? parsed.aetherPointsNextRank : INITIAL_PLAYER_STATS.aetherPointsNextRank,
        });
      }
      return INITIAL_PLAYER_STATS;
    } catch {
      return INITIAL_PLAYER_STATS;
    }
  });

  const [habits, setHabits] = useState<Habit[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'habits');
      return stored ? JSON.parse(stored) : INITIAL_HABITS;
    } catch {
      return INITIAL_HABITS;
    }
  });

  const [quests, setQuests] = useState<Quest[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'quests');
      return stored ? JSON.parse(stored) : INITIAL_QUESTS;
    } catch {
      return INITIAL_QUESTS;
    }
  });

  const [buffs, setBuffs] = useState<Buff[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'buffs');
      return stored ? JSON.parse(stored) : INITIAL_BUFFS;
    } catch {
      return INITIAL_BUFFS;
    }
  });

  const [kingdoms, setKingdoms] = useState<Kingdom[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'kingdoms');
      if (stored) {
        const parsed: Kingdom[] = JSON.parse(stored);
        return INITIAL_KINGDOMS.map(initK => {
          const matched = parsed.find(k => k.id === initK.id);
          if (!matched) return initK;
          return {
            ...initK,
            unlocked: matched.unlocked,
            cleared: matched.cleared,
            boss: {
              ...initK.boss,
              ...matched.boss,
              weakness: {
                ...initK.boss.weakness,
                ...(matched.boss?.weakness || {}),
              },
              resistance: initK.boss.resistance,
              signatureAttack: initK.boss.signatureAttack,
              defensiveMechanic: initK.boss.defensiveMechanic,
              phases: initK.boss.phases,
              health: typeof matched.boss?.health === 'number' ? matched.boss.health : initK.boss.health,
              defeated: matched.boss?.defeated ?? initK.boss.defeated,
            },
          };
        });
      }
      return INITIAL_KINGDOMS;
    } catch {
      return INITIAL_KINGDOMS;
    }
  });

  const [fitnessSessions, setFitnessSessions] = useState<FitnessSession[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'fitness');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [meals, setMeals] = useState<Meal[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'meals');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [waterGlasses, setWaterGlasses] = useState<number>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'water');
      return stored ? Number(stored) : 0;
    } catch {
      return 0;
    }
  });

  const [achievements, setAchievements] = useState<Achievement[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'achievements');
      return stored ? JSON.parse(stored) : INITIAL_ACHIEVEMENTS;
    } catch {
      return INITIAL_ACHIEVEMENTS;
    }
  });

  const [guilds, setGuilds] = useState<Guild[]>([]);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PREFIX + 'tx');
      return stored ? JSON.parse(stored) : [
        {
          id: 'tx-2',
          type: 'PLAYER_XP',
          source: 'Morning Sleep Recovery Habit',
          amount: 20,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    } catch {
      return [];
    }
  });

  const [shopItems, setShopItems] = useState<ShopItem[]>(INITIAL_SHOP_ITEMS);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserSummary[]>([]);
  const [guildInvites, setGuildInvites] = useState<MyGuildInviteRecord[]>([]);
  const [selectedPublicProfileId, setSelectedPublicProfileId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const seenToastNotificationKeysRef = useRef<Set<string>>(new Set());
  const notificationsHydratedRef = useRef<boolean>(false);
  const [unifiedBackendReady, setUnifiedBackendReady] = useState<boolean>(false);

  const [activeTab, setActiveTabState] = useState<string>('dashboard');
  const [socialSubTab, setSocialSubTabState] = useState<
    | 'leaderboard'
    | 'friends'
    | 'activity-feed'
    | 'workout-parties'
    | 'friendships'
  >('leaderboard');
  const [characterSubTab, setCharacterSubTabState] = useState<'overview' | 'trophies'>('overview');
  const [guildsSubTab, setGuildsSubTabState] = useState<'directory' | 'territory-wars'>('directory');
  const [eventsSubTab, setEventsSubTabState] = useState<'events' | 'decisions'>('events');
  const [progressionSubTab, setProgressionSubTabState] = useState<'quests' | 'skill-tree'>('quests');
  const [questHubSubTab, setQuestHubSubTabState] = useState<
    'board' | 'achievements'
  >('board');
  const [visionSubTab, setVisionSubTabState] = useState<
    'workout_media' | 'live_camera' | 'food_photo'
  >('workout_media');
  const [identityState, setIdentityState] = useState<PlayerIdentityState | null>(null);
  const [identityLoading, setIdentityLoading] = useState<boolean>(false);
  const [notificationPreferences, setNotificationPreferences] = useState<ServerNotificationPreferences>(
    DEFAULT_SERVER_NOTIFICATION_PREFS
  );
  const [notificationCategoryCounts, setNotificationCategoryCounts] = useState<
    Record<string, { total: number; unread: number }>
  >({});
  const [seasonState, setSeasonState] = useState<PlayerSeasonStateResponse | null>(null);
  const [seasonLoading, setSeasonLoading] = useState<boolean>(false);
  // Expansion 3.0 & AAA-15 States
  const [feedData, setFeedData] = useState<FeedListResponse | null>(null);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [feedLoading, setFeedLoading] = useState<boolean>(false);
  const [workoutParties, setWorkoutParties] = useState<WorkoutParty[]>([]);
  const [workoutPartyHistory, setWorkoutPartyHistory] = useState<WorkoutPartyHistoryEntry[]>([]);
  const [partiesLoading, setPartiesLoading] = useState<boolean>(false);
  const [cosmeticsState, setCosmeticsState] = useState<PlayerCosmeticState | null>(null);
  const [communityDecisionPolls, setCommunityDecisionPolls] = useState<CommunityPoll[]>([]);
  const [communityDecisionArchive, setCommunityDecisionArchive] = useState<CommunityPoll[]>([]);
  const [trophyShowcase, setTrophyShowcase] = useState<TrophyShowcaseState | null>(null);
  const [hiddenAchievements, setHiddenAchievements] = useState<HiddenAchievementClientView[]>([]);
  const [territoryWarsState, setTerritoryWarsState] = useState<TerritoryWarsStateResponse | null>(null);
  const [walletState, setWalletState] = useState<PlayerWalletState | null>(null);
  const [cardsState, setCardsState] = useState<CardsStateResponse | null>(null);
  const [marketplaceState, setMarketplaceState] = useState<MarketplaceStateResponse | null>(null);
  const [collectionState, setCollectionState] = useState<CollectionCompletionResponse | null>(null);
  const [friendshipLevels, setFriendshipLevels] = useState<FriendshipProgressRecord[]>([]);
  const [prestigeState, setPrestigeState] = useState<PlayerPrestigeState | null>(null);
  const [seasonalRecap, setSeasonalRecap] = useState<SeasonalStatsRecap | null>(null);
  const [tournaments, setTournaments] = useState<CommunityTournament[]>([]);
  const [spectatorMatches, setSpectatorMatches] = useState<SpectatorLiveMatchSummary[]>([]);
  const [followedCompetitorIds, setFollowedCompetitorIds] = useState<string[]>([]);
  const [skillTreeState, setSkillTreeState] = useState<PlayerSkillTreeState>(() =>
    createEmptySkillTreeState()
  );
  const [skillTreeLoading, setSkillTreeLoading] = useState<boolean>(false);
  const [lastSkillAwardBanner, setLastSkillAwardBanner] =
    useState<SkillActivityAwardResult | null>(null);
  // Phases 2-6 Ecosystem & Dungeon State
  const [dungeonState, setDungeonState] = useState<DungeonStatePayload | null>(null);
  const [dungeonLoading, setDungeonLoading] = useState<boolean>(false);
  const [weeklyBossState, setWeeklyBossState] = useState<WeeklyBossStatePayload | null>(null);
  const [weeklyBossLoading, setWeeklyBossLoading] = useState<boolean>(false);
  const [rivalsState, setRivalsState] = useState<RivalryArenaStateResponse | null>(null);
  const [rivalsLoading, setRivalsLoading] = useState<boolean>(false);
  const [animationEffectsState, setAnimationEffectsState] = useState<PlayerAnimationEffectsState | null>(null);
  const [activeAnimationFx, setActiveAnimationFx] = useState<{
    triggerId: number;
    slot: AnimationEffectSlot;
    effectId: string;
    label?: string;
  } | null>(null);
  const [heroEntitlement, setHeroEntitlement] = useState<HeroEntitlementStatus | null>(null);
  const [mentorMessages, setMentorMessages] = useState<MentorChatMessage[]>([]);
  const [mentorQuests, setMentorQuests] = useState<MentorRecommendedQuest[]>([]);
  const [mentorWeeklyAnalysis, setMentorWeeklyAnalysis] = useState<MentorWeeklyAnalysis | null>(null);
  const [mentorLoading, setMentorLoading] = useState<boolean>(false);
  const [mentorError, setMentorError] = useState<string | null>(null);
  const [communityEventState, setCommunityEventState] = useState<CommunityEventPlayerState | null>(null);
  const [communityEventLoading, setCommunityEventLoading] = useState<boolean>(false);
  const [museumData, setMuseumData] = useState<MuseumQueryResponse | null>(null);
  const [museumLoading, setMuseumLoading] = useState<boolean>(false);
  const [fitnessIntelState, setFitnessIntelState] = useState<FitnessIntelligenceStatePayload | null>(null);
  const [fitnessIntelLoading, setFitnessIntelLoading] = useState<boolean>(false);
  const [fitnessTimeframe, setFitnessTimeframe] = useState<FitnessTimeframeFilter>('30d');
  const [mentorWorkoutRec, setMentorWorkoutRec] = useState<MentorWorkoutRecommendationPayload | null>(null);
  const [mentorProgressAnalysis, setMentorProgressAnalysis] = useState<MentorProgressAnalysisPayload | null>(null);
  const [mentorDailyGuidance, setMentorDailyGuidance] = useState<MentorDailyGuidancePayload | null>(null);
  const [showAuthModal, setShowAuthModalState] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authError, setAuthError] = useState<string | null>(null);
  const clearAuthError = () => setAuthError(null);
  const [authCallbackError, setAuthCallbackError] = useState<string | null>(null);
  const clearAuthCallbackError = () => setAuthCallbackError(null);
  const [premiumCampaign, setPremiumCampaign] = useState<PremiumPublicCampaignSummary | null>(null);
  const [premiumLoading, setPremiumLoading] = useState<boolean>(false);
  const [myPremiumPreReg, setMyPremiumPreReg] = useState<PremiumPreRegistrationRecord | null>(null);
  const [selectedPremiumCountry, setSelectedPremiumCountryState] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(PREMIUM_COUNTRY_OVERRIDE_KEY);
      return saved ? normalizeCountryCode(saved) : null;
    } catch {
      return null;
    }
  });
  const [showPremiumPreRegModal, setShowPremiumPreRegModal] = useState<boolean>(false);
  const [pendingPremiumPreregIntent, setPendingPremiumPreregIntent] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PENDING_PREMIUM_INTENT_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const DEFAULT_RECLAIM_HONOR: ReclaimHonorQuestState = {
    objectives: {
      visit_fitness: false,
      open_quest_board: false,
      view_attributes: false,
      complete_habit: false,
      return_castle: false,
    },
    completed: false,
    claimed: false,
  };

  const DEFAULT_CAMPAIGN_PROGRESS: CampaignProgressState = {
    activeChapterId: CAMPAIGN_CHAPTERS[0].id,
    completedChapterIds: [],
    claimedChapterIds: [],
  };

  const DEFAULT_ATTRIBUTE_BONUSES: RpgAttributes = {
    strength: 0,
    discipline: 0,
    intelligence: 0,
    vitality: 0,
    agility: 0,
    resilience: 0,
  };

  const [selectedHeroId, setSelectedHeroId] = useState<PlayableHeroId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'selected_hero_id');
      if (saved) return getHeroById(saved).id;
    } catch {
      // ignore
    }
    return 'fallen_knight';
  });
  const [heroLocked, setHeroLocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_PREFIX + 'hero_locked') === 'true';
    } catch {
      return false;
    }
  });
  const [heroSelectedAt, setHeroSelectedAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_PREFIX + 'hero_selected_at');
    } catch {
      return null;
    }
  });
  const [showHeroSelectModal, setShowHeroSelectModalState] = useState<boolean>(false);
  const setShowHeroSelectModal = (show: boolean) => {
    setShowHeroSelectModalState(show);
  };

  const [reclaimHonorQuest, setReclaimHonorQuest] = useState<ReclaimHonorQuestState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'reclaim_honor');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_RECLAIM_HONOR,
          ...parsed,
          objectives: {
            visit_fitness: Boolean(parsed?.objectives?.visit_fitness),
            open_quest_board: Boolean(parsed?.objectives?.open_quest_board),
            view_attributes: Boolean(parsed?.objectives?.view_attributes),
            complete_habit: Boolean(parsed?.objectives?.complete_habit),
            return_castle: Boolean(parsed?.objectives?.return_castle),
          },
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_RECLAIM_HONOR;
  });

  const [campaignProgress, setCampaignProgress] = useState<CampaignProgressState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'campaign_progress');
      if (saved) return { ...DEFAULT_CAMPAIGN_PROGRESS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_CAMPAIGN_PROGRESS;
  });

  const [attributeBonuses, setAttributeBonuses] = useState<RpgAttributes>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'attribute_bonuses');
      if (saved) return { ...DEFAULT_ATTRIBUTE_BONUSES, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_ATTRIBUTE_BONUSES;
  });

  const [tutorialState, setTutorialState] = useState<TutorialState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'tutorial_state');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          isOpen: false,
          stepIndex: 0,
          completed: Boolean(parsed.completed),
          skipped: Boolean(parsed.skipped),
        };
      }
    } catch {
      // ignore
    }
    return { isOpen: false, stepIndex: 0, completed: false, skipped: false };
  });

  // Feature 10, 11 & 12 States
  const DEFAULT_MENTOR_MEMORY: AiQuestMentorMemory = {
    recentQuestTitles: [],
    preferredCategories: [],
    struggleCategories: [],
    lastAdaptiveTier: 'balanced',
    mentorNotes: '',
    reportsGeneratedCount: 0,
  };

  const [dynamicDailyQuests, setDynamicDailyQuests] = useState<DynamicDailyQuest[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'dynamic_quests');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [dynamicQuestHistory, setDynamicQuestHistory] = useState<DynamicQuestHistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'dynamic_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [aiMentorMemory, setAiMentorMemory] = useState<AiQuestMentorMemory>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'mentor_memory');
      if (saved) return { ...DEFAULT_MENTOR_MEMORY, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_MENTOR_MEMORY;
  });

  const [isGeneratingDailyQuests, setIsGeneratingDailyQuests] = useState<boolean>(false);
  const [questGenerationError, setQuestGenerationError] = useState<string | null>(null);
  const [mentorGreeting, setMentorGreeting] = useState<string | null>(null);

  const [dailyReport, setDailyReport] = useState<DailyQuestReportData | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + 'daily_report');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isGeneratingDailyReport, setIsGeneratingDailyReport] = useState<boolean>(false);
  const [dailyReportError, setDailyReportError] = useState<string | null>(null);

  const [legendClaims, setLegendClaims] = useState<GlobalAchievementOwnership[]>([]);
  const [legendAnnouncements, setLegendAnnouncements] = useState<GlobalLegendAnnouncement[]>([]);
  const [serverLegendMetrics, setServerLegendMetrics] = useState<Record<string, number> | null>(null);
  const [equippedLegendMap, setEquippedLegendMap] = useState<
    Record<string, { achievementId: string; titleTag: string; titleStyle: GlobalTitleStyle; emblemIcon: string }>
  >({});
  const [recentGlobalUnlockCelebration, setRecentGlobalUnlockCelebration] =
    useState<HallOfLegendsEntry | null>(null);
  const [hallLoading, setHallLoading] = useState<boolean>(false);

  // Phase 7: Presence State (WS + Heartbeat + Auto-Away)
  const [myManualPresence, setMyManualPresence] = useState<'online' | 'away' | 'dnd' | 'offline'>('online');
  const [myEffectivePresence, setMyEffectivePresence] = useState<PresenceStatus>('online');
  const [autoAwayEnabled, setAutoAwayEnabled] = useState<boolean>(true);
  const [autoAwayMinutes, setAutoAwayMinutes] = useState<number>(5);
  const [presenceMap, setPresenceMap] = useState<
    Record<string, { status: PresenceStatus; lastActiveAt?: string | null; hidden?: boolean }>
  >({});
  const presenceWsRef = useRef<WebSocket | null>(null);
  const presenceSessionIdRef = useRef<string>(createIdempotencyKey());
  const myManualPresenceRef = useRef<'online' | 'away' | 'dnd' | 'offline'>('online');
  const autoAwayEnabledRef = useRef<boolean>(true);
  const autoAwayMinutesRef = useRef<number>(5);
  const isAutoAwayRef = useRef<boolean>(false);
  const lastInteractionAtRef = useRef<number>(Date.now());
  const claimingLocksRef = useRef<Set<string>>(new Set());
  const dynamicQuestSyncRef = useRef<Promise<any> | null>(null);

  const updateReclaimHonorObjective = (key: keyof ReclaimHonorQuestState['objectives']) => {
    setReclaimHonorQuest(prev => {
      if (prev.objectives[key]) return prev;
      const nextObj = { ...prev.objectives, [key]: true };
      const allDone = Object.values(nextObj).every(Boolean);
      return {
        ...prev,
        objectives: nextObj,
        completed: allDone || prev.completed,
      };
    });
  };

  const setSocialSubTab = (
    subTab:
      | 'leaderboard'
      | 'friends'
      | 'activity-feed'
      | 'workout-parties'
      | 'friendships'
  ) => {
    sound.playClick();
    setSocialSubTabState(subTab);
  };

  const setCharacterSubTab = (subTab: 'overview' | 'trophies') => {
    sound.playClick();
    setCharacterSubTabState(subTab);
  };

  const setGuildsSubTab = (subTab: 'directory' | 'territory-wars') => {
    sound.playClick();
    setGuildsSubTabState(subTab);
  };

  const setEventsSubTab = (subTab: 'events' | 'decisions') => {
    sound.playClick();
    setEventsSubTabState(subTab);
  };

  const setProgressionSubTab = (subTab: 'quests' | 'skill-tree') => {
    sound.playClick();
    setProgressionSubTabState(subTab);
    if (subTab === 'quests') {
      updateReclaimHonorObjective('open_quest_board');
    }
  };

  const setQuestHubSubTab = (subTab: 'board' | 'achievements') => {
    sound.playClick();
    setQuestHubSubTabState(subTab);
    if (subTab === 'board') {
      updateReclaimHonorObjective('open_quest_board');
    }
  };

  const setVisionSubTab = (
    subTab: 'workout_media' | 'live_camera' | 'food_photo'
  ) => {
    sound.playClick();
    setVisionSubTabState(subTab);
  };

  const setActiveTab = (tab: string) => {
    sound.playClick();

    // Unified hub routing while keeping Rivals Arena & Hall of Legends cleanly routed
    if (tab === 'seasons' || tab === 'battle-pass') {
      setActiveTabState('seasons');
    } else if (tab === 'chat') {
      setActiveTabState('chat');
    } else if (
      tab === 'leaderboard' ||
      tab === 'friends' ||
      tab === 'activity-feed' ||
      tab === 'workout-parties' ||
      tab === 'friendships'
    ) {
      setSocialSubTabState(tab);
      setActiveTabState('social');
    } else if (tab === 'trophies') {
      setCharacterSubTabState('trophies');
      setActiveTabState('character');
      updateReclaimHonorObjective('view_attributes');
    } else if (tab === 'customization') {
      setActiveTabState('character');
    } else if (tab === 'cards') {
      setCharacterSubTabState('overview');
      setActiveTabState('character');
      updateReclaimHonorObjective('view_attributes');
    } else if (tab === 'marketplace' || tab === 'store') {
      setActiveTabState('store');
    } else if (tab === 'storyline') {
      setActiveTabState('dashboard');
    } else if (tab === 'territory-wars') {
      setGuildsSubTabState('territory-wars');
      setActiveTabState('guilds');
    } else if (tab === 'decisions') {
      setEventsSubTabState('decisions');
      setActiveTabState('events');
    } else if (tab === 'dungeons') {
      setActiveTabState('boss-battles');
    } else if (tab === 'rivals') {
      setActiveTabState('battle');
    } else if (tab === 'social') {
      setActiveTabState('social');
    } else if (tab === 'hall-of-legends') {
      setActiveTabState('hall-of-legends');
    } else if (tab === 'quests' || tab === 'daily-report') {
      setQuestHubSubTabState('board');
      setProgressionSubTabState('quests');
      setActiveTabState('progression');
      updateReclaimHonorObjective('open_quest_board');
    } else if (tab === 'achievements') {
      setQuestHubSubTabState('achievements');
      setProgressionSubTabState('quests');
      setActiveTabState('progression');
    } else if (tab === 'skill-tree') {
      setProgressionSubTabState('skill-tree');
      setActiveTabState('progression');
    } else if (tab === 'progression') {
      setActiveTabState('progression');
      if (progressionSubTab === 'quests') updateReclaimHonorObjective('open_quest_board');
    } else if (tab === 'fitness' || tab === 'aether-vision') {
      setVisionSubTabState('workout_media');
      setActiveTabState('vision-training');
    } else if (tab === 'vision-training') {
      setActiveTabState('vision-training');
    } else {
      setActiveTabState(tab);
    }

    // Genuine interactive navigation tracking for "Reclaim Your Honor"
    if (tab === 'fitness' || tab === 'aether-vision' || tab === 'vision-training') {
      updateReclaimHonorObjective('visit_fitness');
    }
    if (tab === 'quests') updateReclaimHonorObjective('open_quest_board');
    if (tab === 'character') updateReclaimHonorObjective('view_attributes');
    if (tab === 'dashboard') {
      setReclaimHonorQuest(prev => {
        const priorFourMet =
          prev.objectives.visit_fitness &&
          prev.objectives.open_quest_board &&
          prev.objectives.view_attributes &&
          prev.objectives.complete_habit;
        if (!priorFourMet || prev.objectives.return_castle) return prev;
        const nextObj = { ...prev.objectives, return_castle: true };
        return {
          ...prev,
          objectives: nextObj,
          completed: true,
        };
      });
    }

    if (tab === 'superadmin') {
      if (window.location.pathname.toLowerCase().replace(/\/+$/, '') !== '/superadmin') {
        window.history.pushState(null, '', '/superadmin');
      }
    } else if (window.location.pathname.toLowerCase().replace(/\/+$/, '') === '/superadmin') {
      window.history.pushState(null, '', '/');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const setShowAuthModal = (show: boolean, mode: 'login' | 'register' = 'login') => {
    sound.playClick();
    setAuthMode(mode);
    setShowAuthModalState(show);
  };

  // Reward and save actions should never fail silently for guests.
  const requireSignInToSave = (): boolean => {
    if (isAuthenticated && user) return true;
    setShowAuthModal(true, 'register');
    return false;
  };

  // Cloud Sync & Supabase States
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(() =>
    isSupabaseConfigured() ? 'saved' : 'unconfigured'
  );
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [showMigrationModal, setShowMigrationModal] = useState<boolean>(false);
  const [migrationSummary, setMigrationSummary] = useState<string>('');
  const [showSupabaseConfigModal, setShowSupabaseConfigModal] = useState<boolean>(false);
  const cloudHydratedRef = useRef(false);
  const activeSessionUserIdRef = useRef<string | null>(null);
  const lastAppliedProfileRef = useRef<ProfileFreshnessMarker | null>(null);
  const isVerifyingSessionRef = useRef<boolean>(false);
  const loadingUserPromisesRef = useRef<Record<string, Promise<void> | undefined>>({});
  const cloudSaveTimerRef = useRef<any>(null);

  const clearPrivateStorage = () => {
    const keys = [
      'user',
      'stats',
      'habits',
      'quests',
      'buffs',
      'kingdoms',
      'fitness',
      'meals',
      'water',
      'achievements',
      'guilds',
      'chat',
      'tx',
      'selected_hero_id',
      'hero_locked',
      'hero_selected_at',
      'reclaim_honor',
      'campaign_progress',
      'attribute_bonuses',
      'tutorial_state',
      'dynamic_quests',
      'dynamic_history',
      'mentor_memory',
      'daily_report',
    ];
    keys.forEach(k => localStorage.removeItem(STORAGE_KEY_PREFIX + k));
  };

  const resetPrivateGameState = () => {
    clearPrivateStorage();
    activeSessionUserIdRef.current = null;
    claimingLocksRef.current.clear();
    lastAppliedProfileRef.current = null;
    setStats(INITIAL_PLAYER_STATS);
    setHabits(INITIAL_HABITS);
    setQuests(INITIAL_QUESTS);
    setBuffs(INITIAL_BUFFS);
    setKingdoms(INITIAL_KINGDOMS);
    setFitnessSessions([]);
    setMeals([]);
    setWaterGlasses(0);
    setAchievements(INITIAL_ACHIEVEMENTS);
    setGuilds([]);
    setChatMessages([]);
    setFriends([]);
    setBlockedUsers([]);
    setGuildInvites([]);
    setSelectedPublicProfileId(null);
    setTransactions([]);
    setSelectedHeroId('fallen_knight');
    setHeroLocked(false);
    setHeroSelectedAt(null);
    setShowHeroSelectModalState(false);
    setReclaimHonorQuest(DEFAULT_RECLAIM_HONOR);
    setCampaignProgress(DEFAULT_CAMPAIGN_PROGRESS);
    setAttributeBonuses(DEFAULT_ATTRIBUTE_BONUSES);
    setTutorialState({ isOpen: false, stepIndex: 0, completed: false, skipped: false });
    setDynamicDailyQuests([]);
    setDynamicQuestHistory([]);
    setAiMentorMemory(DEFAULT_MENTOR_MEMORY);
    setDailyReport(null);
    setQuestGenerationError(null);
    setDailyReportError(null);
    setSkillTreeState(createEmptySkillTreeState());
    setLastSkillAwardBanner(null);
    setWeeklyBossState(null);
    setRivalsState(null);
    setAnimationEffectsState(null);
    setActiveAnimationFx(null);
    setHeroEntitlement(null);
    setDungeonState(null);
    setMentorMessages([]);
    setMentorQuests([]);
    setMentorWeeklyAnalysis(null);
    setMentorError(null);
    setCommunityEventState(null);
    setMuseumData(null);
    setFitnessIntelState(null);
    setFitnessIntelLoading(false);
    setFitnessTimeframe('30d');
    setMentorWorkoutRec(null);
    setMentorProgressAnalysis(null);
    setMentorDailyGuidance(null);
    setPresenceMap({});
    setMyManualPresence('online');
    setMyEffectivePresence('offline');
    if (presenceWsRef.current) {
      try {
        presenceWsRef.current.close();
      } catch {
        // ignore
      }
      presenceWsRef.current = null;
    }
    setMentorGreeting(null);
    setRecentGlobalUnlockCelebration(null);
    setFeedData(null);
    setWorkoutParties([]);
    setWorkoutPartyHistory([]);
    setCosmeticsState(null);
    setCommunityDecisionPolls([]);
    setCommunityDecisionArchive([]);
    setTrophyShowcase(null);
    setHiddenAchievements([]);
    setTerritoryWarsState(null);
    setWalletState(null);
    setCardsState(null);
    setMarketplaceState(null);
    setCollectionState(null);
    setFriendshipLevels([]);
    setPrestigeState(null);
    setSeasonalRecap(null);
    setTournaments([]);
    setSpectatorMatches([]);
    setFollowedCompetitorIds([]);
    setMyPremiumPreReg(null);
    setShowPremiumPreRegModal(false);
  };

  const applyServerProfileToStats = (prof: any) => {
    if (!prof) return;
    const guard = shouldAcceptServerProfileUpdate(
      prof,
      lastAppliedProfileRef.current,
      activeSessionUserIdRef.current
    );
    if (!guard.accept || !guard.nextMarker) return;
    lastAppliedProfileRef.current = guard.nextMarker;

    setStats(prev =>
      reconcileLoadedStatsProgression({
        ...prev,
        level: typeof prof.level === 'number' ? prof.level : prev.level,
        playerXP: typeof prof.player_xp === 'number' ? prof.player_xp : prev.playerXP,
        playerXPNextLevel:
          typeof prof.player_xp_next_level === 'number'
            ? prof.player_xp_next_level
            : prev.playerXPNextLevel,
        totalXP: guard.nextMarker!.totalXp,
        profileUpdatedAt: typeof prof.updated_at === 'string' ? prof.updated_at : prev.profileUpdatedAt,
        gold: typeof prof.gold_balance === 'number' ? prof.gold_balance : prev.gold,
        aetherRank: (prof.aether_rank || prev.aetherRank) as AetherRankStage,
        aetherPoints: typeof prof.aether_points === 'number' ? prof.aether_points : prev.aetherPoints,
        aetherPointsNextRank:
          typeof prof.aether_points_next_rank === 'number'
            ? prof.aether_points_next_rank
            : prev.aetherPointsNextRank,
        currentStreak: typeof prof.current_streak === 'number' ? prof.current_streak : prev.currentStreak,
        totalWorkoutsCompleted:
          typeof prof.total_workouts_completed === 'number'
            ? prof.total_workouts_completed
            : prev.totalWorkoutsCompleted,
        totalVerifiedReps:
          typeof prof.total_verified_reps === 'number'
            ? prof.total_verified_reps
            : prev.totalVerifiedReps,
        totalBossesDefeated:
          typeof prof.total_bosses_defeated === 'number'
            ? prof.total_bosses_defeated
            : prev.totalBossesDefeated,
        currentKingdomId: prof.current_kingdom_id || prev.currentKingdomId,
      })
    );
  };

  const refreshSocialAndShopData = async (uid: string) => {
    const [shopRes, guildsRes, friendsRes, chatRes, notifRes, blocksRes, invitesRes] = await Promise.all([
      fetchShopCatalogServer(),
      fetchGuildsServer(uid),
      fetchFriendshipsServer(uid),
      fetchChatMessagesServer(uid),
      fetchNotificationsServer(uid),
      listBlockedUsersServer(),
      listMyGuildInvitesServer(),
    ]);
    if (shopRes.ok && shopRes.data && shopRes.data.length > 0) {
      // Keep authoritative server shop items first, enriched with local lore/artwork metadata
      const serverIds = new Set(shopRes.data.map(s => s.id));
      const enrichedServer = shopRes.data.map(s => {
        const localMeta = INITIAL_SHOP_ITEMS.find(i => i.id === s.id);
        return localMeta ? { ...s, metadata: { ...localMeta.metadata, ...(s.metadata || {}) } } : s;
      });
      const upcomingCatalog = INITIAL_SHOP_ITEMS.filter(i => !serverIds.has(i.id));
      setShopItems([...enrichedServer, ...upcomingCatalog]);
    }
    if (guildsRes.ok && guildsRes.data) setGuilds(guildsRes.data);
    if (friendsRes.ok && friendsRes.data) setFriends(friendsRes.data);
    if (chatRes.ok && chatRes.data) setChatMessages(chatRes.data);
    if (notifRes.ok && notifRes.data) setNotifications(notifRes.data);
    if (blocksRes.ok && blocksRes.data) setBlockedUsers(blocksRes.data);
    if (invitesRes.ok && invitesRes.data) setGuildInvites(invitesRes.data);
  };

  // Helper to load user profile & cloud state from Supabase (deduped per user id)
  const loadUserCloudData = async (sbUser: SupabaseUser) => {
    const existingPromise = loadingUserPromisesRef.current[sbUser.id];
    if (existingPromise) {
      return existingPromise;
    }

    const promise = (async () => {
      cloudHydratedRef.current = false;
      setCloudStatus('saving');
      try {
        const cloudRes = await loadCloudGameState(sbUser.id);
        const prof = cloudRes.profile;
        const userTimezone = prof?.timezone || getUserTimezone();

        const buildUserFromProfile = (p: any, existing?: UserAccount | null): UserAccount => {
          const allergiesArr: string[] = Array.isArray(p?.food_allergies)
            ? p.food_allergies
            : existing?.foodAllergiesList || [];
          const intolerancesArr: string[] = Array.isArray(p?.food_intolerances)
            ? p.food_intolerances
            : existing?.foodIntolerances || [];
          const activitiesArr: string[] =
            Array.isArray(p?.preferred_fitness_activities) && p.preferred_fitness_activities.length > 0
              ? p.preferred_fitness_activities
              : existing?.preferredActivities || [];
          const goalsArr: string[] =
            Array.isArray(p?.fitness_goals) && p.fitness_goals.length > 0
              ? p.fitness_goals
              : existing?.personalGoals || [];
          const notifObj =
            p?.notification_preferences && typeof p.notification_preferences === 'object'
              ? {
                  dailyReminders: p.notification_preferences.dailyReminders ?? true,
                  weeklySummary: p.notification_preferences.weeklySummary ?? true,
                  guildUpdates: p.notification_preferences.guildUpdates ?? true,
                  questAlerts: p.notification_preferences.questAlerts ?? true,
                }
              : existing?.notificationPreferences || {
                  dailyReminders: true,
                  weeklySummary: true,
                  guildUpdates: true,
                  questAlerts: true,
                };

          const hasLegacyGameplay = Boolean(
            cloudRes.gameState?.stats ||
            (cloudRes.workoutSessions && cloudRes.workoutSessions.length > 0) ||
            (cloudRes.meals && cloudRes.meals.length > 0)
          );

          const resolvedOnboarded =
            typeof p?.is_onboarded === 'boolean'
              ? p.is_onboarded
              : hasLegacyGameplay;

          const metaUsername =
            (sbUser.user_metadata?.username as string) ||
            (sbUser.user_metadata?.full_name as string) ||
            (sbUser.user_metadata?.name as string) ||
            sbUser.email?.split('@')[0] ||
            'Hero';

          const metaAvatar =
            (sbUser.user_metadata?.avatar_url as string) ||
            (sbUser.user_metadata?.picture as string) ||
            '';
          const googlePhoto =
            metaAvatar.startsWith('http')
              ? metaAvatar
              : (p?.avatar_url && String(p.avatar_url).startsWith('http') ? String(p.avatar_url) : existing?.googleAvatar);

          const clientPrefs = cloudRes.clientPreferences || {};
          const resolvedAgeYears =
            typeof p?.age_years === 'number'
              ? p.age_years
              : typeof clientPrefs.ageYears === 'number'
              ? clientPrefs.ageYears
              : existing?.ageYears;
          const resolvedAgeGroup =
            (p?.age_group as UserAccount['ageGroup']) ||
            (clientPrefs.ageGroup as UserAccount['ageGroup']) ||
            existing?.ageGroup;
          const resolvedBiologicalSex =
            (p?.biological_sex as UserAccount['biologicalSex']) ||
            (clientPrefs.biologicalSex as UserAccount['biologicalSex']) ||
            existing?.biologicalSex;

          return {
            id: sbUser.id,
            username: p?.username || metaUsername,
            characterName: p?.character_name || existing?.characterName || p?.username || metaUsername,
            email: sbUser.email || '',
            avatar:
              extractCustomAvatarUrl(p?.avatar_url) ||
              extractCustomAvatarUrl(metaAvatar) ||
              extractCustomAvatarUrl(existing?.avatar) ||
              '',
            googleAvatar: googlePhoto,
            characterClass: (p?.character_class as CharacterClass) || existing?.characterClass || 'Warrior',
            bio: typeof p?.bio === 'string' ? p.bio : existing?.bio || '',
            profileVisibility: (p?.profile_visibility as ProfileVisibility) || existing?.profileVisibility || 'public',
            showAchievements: typeof p?.show_achievements === 'boolean' ? p.show_achievements : existing?.showAchievements ?? true,
            showEquipment: typeof p?.show_equipment === 'boolean' ? p.show_equipment : existing?.showEquipment ?? true,
            showStats: typeof p?.show_stats === 'boolean' ? p.show_stats : existing?.showStats ?? true,
            showGuild: typeof p?.show_guild === 'boolean' ? p.show_guild : existing?.showGuild ?? true,
            ageYears: resolvedAgeYears,
            ageGroup: resolvedAgeGroup,
            biologicalSex: resolvedBiologicalSex,
            height: p?.height ?? existing?.height ?? undefined,
            weight: p?.weight ?? existing?.weight ?? undefined,
            preferredUnits: (p?.preferred_units as any) || existing?.preferredUnits || 'metric',
            activityLevel: (p?.activity_level as any) || existing?.activityLevel || 'moderate',
            preferredActivities: activitiesArr,
            experienceLevel: existing?.experienceLevel || 'intermediate',
            dietaryPreference: (p?.dietary_preference as any) || existing?.dietaryPreference || 'vegetarian',
            foodAllergiesList: allergiesArr,
            foodAllergies: allergiesArr.length > 0 ? allergiesArr.join(', ') : existing?.foodAllergies,
            foodIntolerances: intolerancesArr,
            dislikedFoods: typeof p?.disliked_foods === 'string' ? p.disliked_foods : existing?.dislikedFoods || '',
            selectedHabits: existing?.selectedHabits || ['h-1', 'h-2', 'h-3'],
            personalGoals: goalsArr,
            notificationPreferences: notifObj,
            timezone: p?.timezone || userTimezone,
            leaderboardVisible: p?.leaderboard_visible ?? true,
            createdAt: sbUser.created_at || new Date().toISOString(),
            isOnboarded: resolvedOnboarded,
            presenceStatus: normalizePresenceStatus(clientPrefs?.manualPresenceStatus || 'online'),
            autoAwayEnabled: typeof clientPrefs?.autoAwayEnabled === 'boolean' ? clientPrefs.autoAwayEnabled : true,
            autoAwayMinutes: typeof clientPrefs?.autoAwayMinutes === 'number' ? clientPrefs.autoAwayMinutes : 5,
            privacySettings: normalizeGranularPrivacySettings(
              clientPrefs?.privacySettings || p?.privacy_settings,
              {
                profileVisibility: (p?.profile_visibility as ProfileVisibility) || existing?.profileVisibility || 'public',
                showAchievements: typeof p?.show_achievements === 'boolean' ? p.show_achievements : existing?.showAchievements ?? true,
                showEquipment: typeof p?.show_equipment === 'boolean' ? p.show_equipment : existing?.showEquipment ?? true,
                showStats: typeof p?.show_stats === 'boolean' ? p.show_stats : existing?.showStats ?? true,
                showGuild: typeof p?.show_guild === 'boolean' ? p.show_guild : existing?.showGuild ?? true,
              }
            ),
            legendTitle: p?.equipped_legend_title ?? existing?.legendTitle ?? null,
            legendTitleStyle: (p?.equipped_legend_style as GlobalTitleStyle) ?? existing?.legendTitleStyle ?? null,
            legendEmblem: p?.equipped_legend_emblem ?? existing?.legendEmblem ?? null,
            legendAchievementId: p?.equipped_legend_achievement_id ?? existing?.legendAchievementId ?? null,
            nitroProfile: (() => {
              let localCached: any = undefined;
              try {
                const raw = localStorage.getItem(`lifequest_nitro_profile_${sbUser.id}`);
                if (raw) localCached = JSON.parse(raw);
              } catch {
                // ignore storage parse failure
              }
              const baseNitro = normalizeNitroProfile(
                clientPrefs?.nitroProfile ||
                  p?.client_preferences?.nitroProfile ||
                  existing?.nitroProfile ||
                  localCached
              );
              const dbAvatar =
                extractCustomAvatarUrl(p?.avatar_url) ||
                extractCustomAvatarUrl(clientPrefs?.nitroProfile?.customAvatarUrl) ||
                extractCustomAvatarUrl(p?.client_preferences?.nitroProfile?.customAvatarUrl) ||
                (p ? null : extractCustomAvatarUrl(localCached?.customAvatarUrl));
              return {
                ...baseNitro,
                customAvatarUrl: dbAvatar,
              };
            })(),
            appRole: (() => {
              const metaRole =
                typeof (sbUser.app_metadata as Record<string, unknown> | undefined)?.role === 'string'
                  ? String((sbUser.app_metadata as Record<string, unknown>).role).trim().toLowerCase()
                  : null;
              if (metaRole) return metaRole;
              const dbRole =
                typeof p?.role === 'string' ? p.role.trim().toLowerCase() : null;
              return dbRole === 'community_tester' ? 'community_tester' : null;
            })(),
          };
        };

        const localUser = buildUserFromProfile(prof);
        if (activeSessionUserIdRef.current !== sbUser.id) {
          lastAppliedProfileRef.current = null;
        }
        activeSessionUserIdRef.current = sbUser.id;
        setUser(localUser);
        setIsAuthenticated(true);

        // Always prioritize authoritative Supabase profile balances over legacy game_states JSON
        if (prof) {
          applyServerProfileToStats(prof);
        }

        if (cloudRes.gameState) {
          if (cloudRes.gameState.stats) {
            if (!prof) {
              setStats(
                reconcileLoadedStatsProgression({
                  ...INITIAL_PLAYER_STATS,
                  ...cloudRes.gameState.stats,
                  gold:
                    typeof cloudRes.gameState.stats.gold === 'number'
                      ? cloudRes.gameState.stats.gold
                      : INITIAL_PLAYER_STATS.gold,
                })
              );
            } else {
              // Merge only non-authoritative UI metadata; never overwrite authoritative profile XP/level/gold
              setStats(prev => ({
                ...prev,
                soundEnabled:
                  typeof prof.sound_enabled === 'boolean'
                    ? prof.sound_enabled
                    : cloudRes.gameState?.stats?.soundEnabled ?? prev.soundEnabled,
                exerciseCounters:
                  prev.exerciseCounters && Object.keys(prev.exerciseCounters).length > 0
                    ? prev.exerciseCounters
                    : cloudRes.gameState?.stats?.exerciseCounters || prev.exerciseCounters,
              }));
            }
          }
          if (cloudRes.gameState.habits) setHabits(cloudRes.gameState.habits);
          if (cloudRes.gameState.quests) setQuests(cloudRes.gameState.quests);
          if (cloudRes.gameState.buffs) setBuffs(cloudRes.gameState.buffs);
          if (cloudRes.gameState.kingdoms) setKingdoms(cloudRes.gameState.kingdoms);
          if (typeof cloudRes.gameState.waterGlasses === 'number')
            setWaterGlasses(cloudRes.gameState.waterGlasses);
          if (cloudRes.gameState.achievements)
            setAchievements(cloudRes.gameState.achievements);
          if (cloudRes.gameState.transactions)
            setTransactions(cloudRes.gameState.transactions);

          setCloudStatus('saved');
          setLastSavedAt(new Date(cloudRes.gameState.savedAt || Date.now()));
        } else {
          const localCheck = checkLocalDataForMigration();
          if (localCheck.hasLocalData) {
            setMigrationSummary(localCheck.summary);
            setShowMigrationModal(true);
          }
          setCloudStatus('saved');
          setLastSavedAt(new Date());
        }

        if (cloudRes.workoutSessions && cloudRes.workoutSessions.length > 0) {
          setFitnessSessions(cloudRes.workoutSessions);
        }
        if (cloudRes.meals && cloudRes.meals.length > 0) {
          setMeals(cloudRes.meals);
        }

        // Authoritative Unified Backend Bootstrap (normalizes & hydrates all gameplay state)
        const boot = await bootstrapUnifiedPlayerState();
        if (boot.ok && boot.data) {
          setUnifiedBackendReady(true);
          if (boot.data.profile) {
            applyServerProfileToStats(boot.data.profile);
            const builtUser = buildUserFromProfile(boot.data.profile, localUser);
            setUser(builtUser);
            if (!extractCustomAvatarUrl(builtUser.nitroProfile?.customAvatarUrl) && !extractCustomAvatarUrl(builtUser.avatar)) {
              const serverAvatarRes = await fetchProfileAvatarServer(sbUser.id);
              const fetchedCustom = extractCustomAvatarUrl(serverAvatarRes.avatarUrl);
              if (serverAvatarRes.ok && fetchedCustom) {
                setUser(prev =>
                  prev
                    ? {
                        ...prev,
                        avatar: fetchedCustom,
                        nitroProfile: normalizeNitroProfile({
                          ...(prev.nitroProfile || {}),
                          customAvatarUrl: fetchedCustom,
                        }),
                      }
                    : prev
                );
              }
            }
            if (typeof boot.data.profile.sound_enabled === 'boolean') {
              setStats(prev => ({ ...prev, soundEnabled: boot.data.profile.sound_enabled }));
            }

            // Hydrate Hero Identity, One-Time Permanent Lock, Tutorial, Reclaim Your Honor & Campaign Progress
            const srvPrefs = {
              ...(cloudRes.clientPreferences || {}),
              ...(boot.data.profile.client_preferences || {}),
            };
            const serverLockedFlag =
              typeof boot.data.profile.hero_locked === 'boolean'
                ? boot.data.profile.hero_locked
                : srvPrefs.heroLocked === true ||
                  (Boolean(boot.data.profile.is_onboarded ?? localUser.isOnboarded) &&
                    srvPrefs.heroSelectionPending !== true);

            const resolvedHeroRaw =
              boot.data.profile.selected_hero_id || srvPrefs.selectedHeroId;
            if (resolvedHeroRaw) {
              setSelectedHeroId(getHeroById(resolvedHeroRaw).id);
            } else if (boot.data.profile.character_class) {
              setSelectedHeroId(mapClassToDefaultHeroId(boot.data.profile.character_class));
            }
            setHeroLocked(Boolean(serverLockedFlag));
            setHeroSelectedAt(
              boot.data.profile.hero_selected_at || srvPrefs.heroSelectedAt || null
            );

            // 3D hero selection modal removed; preserve stored flag without forcing modal
            setShowHeroSelectModalState(false);

            if (srvPrefs.reclaimHonor && typeof srvPrefs.reclaimHonor === 'object') {
              setReclaimHonorQuest({ ...DEFAULT_RECLAIM_HONOR, ...srvPrefs.reclaimHonor });
            }
            if (srvPrefs.campaignProgress && typeof srvPrefs.campaignProgress === 'object') {
              setCampaignProgress({ ...DEFAULT_CAMPAIGN_PROGRESS, ...srvPrefs.campaignProgress });
            }
            if (srvPrefs.attributeBonuses && typeof srvPrefs.attributeBonuses === 'object') {
              setAttributeBonuses({ ...DEFAULT_ATTRIBUTE_BONUSES, ...srvPrefs.attributeBonuses });
            }
            if (srvPrefs.tutorialState && typeof srvPrefs.tutorialState === 'object') {
              setTutorialState({
                isOpen: false,
                stepIndex: 0,
                completed: Boolean(srvPrefs.tutorialState.completed),
                skipped: Boolean(srvPrefs.tutorialState.skipped),
              });
            }

            if (Array.isArray(srvPrefs.dynamicDailyQuests)) {
              setDynamicDailyQuests(srvPrefs.dynamicDailyQuests);
            }
            if (Array.isArray(srvPrefs.dynamicQuestHistory)) {
              setDynamicQuestHistory(srvPrefs.dynamicQuestHistory);
            }
            if (srvPrefs.aiMentorMemory && typeof srvPrefs.aiMentorMemory === 'object') {
              setAiMentorMemory({ ...DEFAULT_MENTOR_MEMORY, ...srvPrefs.aiMentorMemory });
            }
            if (srvPrefs.dailyReport && typeof srvPrefs.dailyReport === 'object') {
              setDailyReport(srvPrefs.dailyReport);
            }
          }

          // Hydrate Dynamic Quests, Daily Report & Hall of Legends from SQL tables if migrated
          const todayPeriod = getPeriodKeyForFrequency('daily', userTimezone);
          const [dynRes, repRes, hallRes] = await Promise.all([
            fetchPlayerDynamicQuestsServer(sbUser.id, todayPeriod),
            fetchDailyReportServer(sbUser.id, todayPeriod),
            fetchHallOfLegendsServer(),
          ]);
          if (dynRes.ok && Array.isArray(dynRes.data) && dynRes.data.length > 0) {
            setDynamicDailyQuests(dynRes.data);
          }
          if (repRes.ok && repRes.data) {
            setDailyReport(repRes.data);
          }
          if (hallRes.ok && hallRes.data) {
            setLegendClaims(hallRes.data.claims);
            setLegendAnnouncements(hallRes.data.announcements);
            if (hallRes.data.metrics) setServerLegendMetrics(hallRes.data.metrics);
            if (hallRes.data.equippedByUser) {
              setEquippedLegendMap(hallRes.data.equippedByUser);
              const mine = hallRes.data.equippedByUser[sbUser.id];
              if (mine) {
                setUser(prev =>
                  prev && !prev.legendTitle
                    ? {
                        ...prev,
                        legendTitle: mine.titleTag,
                        legendTitleStyle: mine.titleStyle,
                        legendEmblem: mine.emblemIcon,
                        legendAchievementId: mine.achievementId,
                      }
                    : prev
                );
              }
            }
          }
          if (Array.isArray(boot.data.habits) && boot.data.habits.length > 0) {
            setHabits(
              boot.data.habits.map((h: any) => {
                const freq = (h.frequency || 'daily') as any;
                const curPeriod = getPeriodKeyForFrequency(freq, userTimezone);
                const claimedNow = h.last_period_key === curPeriod;
                return {
                  id: h.id,
                  name: h.name,
                  category: h.category,
                  frequency: freq,
                  iconName: h.icon_name || 'Sparkles',
                  playerXpReward: h.player_xp_reward ?? 15,
                  goldReward: h.gold_reward ?? 15,
                  completedToday: claimedNow,
                  streak: h.streak ?? 0,
                  history: h.last_period_key ? [h.last_period_key] : [],
                  lastPeriodKey: h.last_period_key || undefined,
                  lastCompletedDate: h.last_completed_at ? String(h.last_completed_at).split('T')[0] : undefined,
                };
              })
            );
          }
          if (Array.isArray(boot.data.buffs) && boot.data.buffs.length > 0) {
            setBuffs(
              boot.data.buffs.map((b: any) => {
                const base = INITIAL_BUFFS.find(ib => ib.id === b.buff_id);
                return {
                  id: b.buff_id,
                  name: b.name || base?.name || 'Combat Buff',
                  description: base?.description || 'Active combat blessing.',
                  rarity: base?.rarity || 'Rare',
                  effectType: (b.effect_type || base?.effectType || 'attack') as Buff['effectType'],
                  effectValue: typeof b.effect_value === 'number' ? b.effect_value : (base?.effectValue || 10),
                  unlockRequirement: base?.unlockRequirement || 'Complete realm activities.',
                  earnedSource: base?.earnedSource || 'Aetheria Blessing',
                  durationBattles: typeof b.duration_battles === 'number' ? b.duration_battles : (base?.durationBattles || 1),
                  usesRemaining: typeof b.uses_remaining === 'number' ? b.uses_remaining : 1,
                  active: Boolean(b.active),
                  iconName: base?.iconName || 'Sparkles',
                };
              })
            );
          }
          if (Array.isArray(boot.data.bossEncounters) && boot.data.bossEncounters.length > 0) {
            const encMap = new Map<string, any>();
            for (const enc of boot.data.bossEncounters) {
              encMap.set(enc.kingdom_id, enc);
            }
            setKingdoms(
              INITIAL_KINGDOMS.map(initK => {
                const enc = encMap.get(initK.id);
                if (!enc) return initK;
                return {
                  ...initK,
                  unlocked: Boolean(enc.unlocked),
                  cleared: Boolean(enc.cleared),
                  boss: {
                    ...initK.boss,
                    health: typeof enc.boss_hp === 'number' ? enc.boss_hp : initK.boss.health,
                    defeated: Boolean(enc.cleared),
                    weakness: {
                      ...initK.boss.weakness,
                      discovered: Boolean(enc.weakness_discovered) || initK.boss.weakness.discovered,
                    },
                  },
                };
              })
            );
          }
          if (Array.isArray(boot.data.questProgress)) {
            const qpList: any[] = boot.data.questProgress;
            setQuests(
              INITIAL_QUESTS.map(q => {
                const period =
                  q.type === 'special'
                    ? 'once'
                    : getPeriodKeyForFrequency(q.type === 'weekly' ? 'weekly' : 'daily', userTimezone);
                const matched = qpList.find(qp => qp.quest_id === q.id && qp.period_key === period);
                if (!matched) return { ...q, progress: 0, completed: false, claimed: false };
                return {
                  ...q,
                  progress: matched.progress ?? 0,
                  maxProgress: matched.max_progress ?? q.maxProgress,
                  completed: Boolean(matched.completed),
                  claimed: Boolean(matched.claimed),
                };
              })
            );
          }
          if (Array.isArray(boot.data.achievements)) {
            const paMap = new Map<string, any>();
            for (const pa of boot.data.achievements) paMap.set(pa.achievement_id, pa);
            setAchievements(
              INITIAL_ACHIEVEMENTS.map(a => {
                const pa = paMap.get(a.id);
                if (!pa) return a;
                return {
                  ...a,
                  progress: typeof pa.progress === 'number' ? pa.progress : a.progress,
                  maxProgress: typeof pa.max_progress === 'number' ? pa.max_progress : a.maxProgress,
                  unlocked: Boolean(pa.unlocked),
                  claimed: Boolean(pa.claimed),
                };
              })
            );
          }
          if (boot.data.hydration && typeof boot.data.hydration.glasses_count === 'number') {
            setWaterGlasses(boot.data.hydration.glasses_count);
          }
          if (Array.isArray(boot.data.transactions) && boot.data.transactions.length > 0) {
            setTransactions(
              boot.data.transactions.map((t: any) => ({
                id: t.id,
                type: t.currency,
                source: t.description,
                amount: t.delta,
                timestamp: new Date(t.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              }))
            );
          }
          setCloudStatus('saved');
          setLastSavedAt(new Date());
          await refreshSocialAndShopData(sbUser.id);
        } else {
          setUnifiedBackendReady(false);
          const fallbackPrefs = cloudRes.clientPreferences || {};
          const fallbackLocked =
            fallbackPrefs.heroLocked === true ||
            (localUser.isOnboarded && fallbackPrefs.heroSelectionPending !== true);
          if (fallbackPrefs.selectedHeroId) {
            setSelectedHeroId(getHeroById(fallbackPrefs.selectedHeroId).id);
          } else if (localUser.characterClass) {
            setSelectedHeroId(mapClassToDefaultHeroId(localUser.characterClass));
          }
          setHeroLocked(Boolean(fallbackLocked));
          setHeroSelectedAt(fallbackPrefs.heroSelectedAt || null);
          setShowHeroSelectModalState(false);
        }
        // Hydrate Real-Life Skill Tree + Phases 2-6 Ecosystem + Polish 2.0 Identity, Notifications, Seasons
        const srvProf = boot?.ok && boot.data?.profile ? boot.data.profile : prof;
        const gsStats = cloudRes.gameState?.stats;
        const initWorkoutsCount = Array.isArray(cloudRes.workoutSessions)
          ? cloudRes.workoutSessions.length
          : 0;
        const initActiveMins = Array.isArray(cloudRes.workoutSessions)
          ? cloudRes.workoutSessions.reduce((acc, w) => acc + (Number(w.durationMinutes) || 0), 0)
          : 0;
        const initAchievementsUnlocked = Array.isArray(boot?.ok ? boot.data?.achievements : undefined)
          ? boot!.data!.achievements.filter((a: any) => Boolean(a.unlocked)).length
          : Array.isArray(cloudRes.gameState?.achievements)
          ? cloudRes.gameState!.achievements.filter(a => a.unlocked).length
          : 0;

        const [
          skillRes,
          bossRes,
          mentorRes,
          eventRes,
          museumRes,
          identityRes,
          notifStateRes,
          seasonRes,
        ] = await Promise.all([
          fetchSkillTreeStateServer(sbUser.id, userTimezone),
          fetchWeeklyBossStateServer(sbUser.id, 1, 10, userTimezone),
          fetchAiMentorStateServer(sbUser.id),
          fetchCommunityEventsStateServer(sbUser.id),
          fetchMuseumRecordsServer({ callerUserId: sbUser.id, page: 1, limit: 12 }),
          syncVerifiedIdentitySnapshotServer({
            userId: sbUser.id,
            snapshot: {
              level: Number(srvProf?.level ?? gsStats?.level ?? 1),
              currentStreak: Number(srvProf?.current_streak ?? gsStats?.currentStreak ?? 0),
              longestStreak: Number(srvProf?.current_streak ?? gsStats?.currentStreak ?? 0),
              totalWorkoutsCompleted: Math.max(
                Number(srvProf?.total_workouts_completed ?? gsStats?.totalWorkoutsCompleted ?? 0),
                initWorkoutsCount
              ),
              totalVerifiedReps: Number(srvProf?.total_verified_reps ?? gsStats?.totalVerifiedReps ?? 0),
              totalActiveMinutes: initActiveMins,
              totalAchievementsUnlocked: initAchievementsUnlocked,
              totalBossesDefeated: Number(srvProf?.total_bosses_defeated ?? gsStats?.totalBossesDefeated ?? 0),
              joinedAt: sbUser.created_at || null,
            },
          }),
          fetchNotificationsStateServer(sbUser.id, 'all'),
          fetchSeasonStateServer(sbUser.id, 1, 10),
        ]);
        if (skillRes.ok && skillRes.data?.state) {
          setSkillTreeState(skillRes.data.state);
        }
        if (bossRes.ok && bossRes.data) {
          setWeeklyBossState(bossRes.data);
        }
        if (mentorRes.ok && mentorRes.data) {
          setMentorMessages(mentorRes.data.messages || []);
          setMentorQuests(mentorRes.data.recommendedQuests || []);
          setMentorWeeklyAnalysis(mentorRes.data.latestWeeklyAnalysis || null);
        }
        if (eventRes.ok && eventRes.data) {
          setCommunityEventState(eventRes.data);
        }
        if (museumRes.ok && museumRes.data) {
          setMuseumData(museumRes.data);
        }
        if (identityRes.ok && identityRes.state) {
          setIdentityState(identityRes.state);
        }
        if (notifStateRes.ok && notifStateRes.data) {
          const srvList = notifStateRes.data.notifications || [];
          setNotifications(prev => {
            const seenKeys = new Set<string>(
              srvList.map(n => n.eventKey || n.id)
            );
            const merged = [...srvList];
            for (const existing of prev) {
              const k = existing.eventKey || existing.id;
              if (!seenKeys.has(k) && !existing.dismissedAt) {
                merged.push(existing);
              }
            }
            return merged
              .filter(n => !n.dismissedAt)
              .sort(
                (a, b) =>
                  new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
              );
          });
          setNotificationCategoryCounts(notifStateRes.data.categoryCounts || {});
          if (notifStateRes.data.preferences) {
            setNotificationPreferences(notifStateRes.data.preferences);
          }
        }
        if (seasonRes.ok && seasonRes.data) {
          setSeasonState(seasonRes.data);
        }
        // Hydrate Expansion 3.0 + AAA-15 server states in background without blocking initial login
        const initialGold = Number(srvProf?.gold_balance ?? gsStats?.gold ?? 0);
        void Promise.all([
          syncInitialWalletGoldServer(sbUser.id, initialGold, Boolean(srvProf)).then(r => {
            if (r.ok && r.wallet) {
              setWalletState(r.wallet);
              setStats(prev => ({ ...prev, gold: r.wallet!.goldBalance }));
            }
          }),
          fetchCosmeticsStateServer(sbUser.id).then(r => {
            if (r.ok && r.state) {
              setCosmeticsState(prev => {
                let cachedHuman = prev?.appearance?.human;
                if (!cachedHuman) {
                  const bootPrefs = boot?.ok ? boot.data?.profile?.client_preferences : null;
                  if (bootPrefs?.humanConfig) cachedHuman = bootPrefs.humanConfig;
                }
                if (!cachedHuman) {
                  try {
                    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}human_config_${sbUser.id}`);
                    if (raw) cachedHuman = JSON.parse(raw);
                  } catch {
                    // ignore
                  }
                }
                if (!r.state!.appearance.human && cachedHuman) {
                  return {
                    ...r.state!,
                    appearance: { ...r.state!.appearance, human: cachedHuman },
                  };
                }
                return r.state!;
              });
            }
          }),
          syncVerifiedCosmeticsServer(sbUser.id).then(r => {
            if (r.ok && r.state) {
              setCosmeticsState(prev => {
                const preservedHuman = r.state!.appearance.human || prev?.appearance?.human;
                if (preservedHuman && !r.state!.appearance.human) {
                  return {
                    ...r.state!,
                    appearance: { ...r.state!.appearance, human: preservedHuman },
                  };
                }
                return r.state!;
              });
            }
          }),
          fetchCardsStateServer(sbUser.id).then(r => {
            if (r.ok && r.state) setCardsState(r.state);
            if (r.ok && r.wallet) setWalletState(r.wallet);
          }),
          fetchMarketplaceStateServer(sbUser.id).then(r => {
            if (r.ok && r.state) setMarketplaceState(r.state);
          }),
          fetchCollectionCompletionServer(sbUser.id).then(r => {
            if (r.ok && r.state) setCollectionState(r.state);
          }),
          fetchTrophiesAndHiddenServer(sbUser.id).then(r => {
            if (r.ok && r.state) setTrophyShowcase(r.state);
            if (r.ok && r.hiddenAchievements) setHiddenAchievements(r.hiddenAchievements);
          }),
          fetchFriendshipsStateServer(sbUser.id).then(r => {
            if (r.ok && r.friendships) setFriendshipLevels(r.friendships);
          }),
          fetchPrestigeStateServer(sbUser.id).then(r => {
            if (r.ok && r.state) setPrestigeState(r.state);
          }),
          fetchSeasonalRecapServer(sbUser.id).then(r => {
            if (r.ok && r.recap) setSeasonalRecap(r.recap);
          }),
          fetchFeedPostsServer({ userId: sbUser.id, filter: 'all', page: 1 }).then(r => {
            if (r.ok && r.data) setFeedData(r.data);
          }),
          fetchWorkoutPartiesStateServer(sbUser.id).then(r => {
            if (r.ok && r.data) {
              setWorkoutParties([...(r.data.parties || []), ...(r.data.invitedParties || [])]);
              setWorkoutPartyHistory(r.data.history || []);
            }
          }),
          fetchCommunityDecisionsServer(sbUser.id).then(r => {
            if (r.ok) {
              setCommunityDecisionPolls(r.activePolls || []);
              setCommunityDecisionArchive(r.archivePolls || []);
            }
          }),
          fetchTerritoryWarsStateServer(sbUser.id).then(r => {
            if (r.ok && r.data) setTerritoryWarsState(r.data);
          }),
          fetchTournamentsStateServer(sbUser.id).then(r => {
            if (r.ok && r.tournaments) setTournaments(r.tournaments);
          }),
          fetchSpectatorMatchesServer(sbUser.id).then(r => {
            if (r.ok && r.matches) setSpectatorMatches(r.matches);
            if (r.ok && r.followedCompetitorIds) setFollowedCompetitorIds(r.followedCompetitorIds);
          }),
          fetchDungeonStateServer(sbUser.id).then(r => {
            if (r.ok && r.data?.success !== false) {
              setDungeonState(r.data as DungeonStatePayload);
            }
          }),
          fetchFitnessIntelligenceStateServer({
            userId: sbUser.id,
            timeframe: '30d',
            timezone: userTimezone,
          }).then(r => {
            if (r.ok && r.data) setFitnessIntelState(r.data);
          }),
          fetchMyPremiumPreRegistrationServer(sbUser.id).then(r => {
            if (r.ok) setMyPremiumPreReg(r.registration);
          }),
          fetchAnimationEffectsStateServer(sbUser.id).then(r => {
            if (r.ok && r.state) setAnimationEffectsState(r.state);
            if (r.ok && r.wallet) {
              setWalletState(r.wallet);
              setStats(prev => ({ ...prev, gold: r.wallet!.goldBalance }));
            }
          }),
          fetchHeroEntitlementStatusServer(sbUser.id).then(r => {
            if (r.ok && r.status) {
              setHeroEntitlement(r.status);
              if (r.status.selectedHeroId) {
                setSelectedHeroId(getHeroById(r.status.selectedHeroId).id);
              }
            }
          }),
        ]);
        const hydratedWorkouts = Array.isArray(cloudRes.workoutSessions) ? cloudRes.workoutSessions : [];
        const hydratedHabits = Array.isArray(cloudRes.gameState?.habits) ? cloudRes.gameState!.habits : [];
        const hydratedStreak = Number(srvProf?.current_streak ?? gsStats?.currentStreak ?? 0);
        // Backfill & reconcile historical verified records idempotently for Skill Tree & Museum
        if (hydratedWorkouts.length > 0 || hydratedHabits.length > 0) {
          void reconcileSkillTreeServer({
            userId: sbUser.id,
            timezone: userTimezone,
            workouts: hydratedWorkouts.map(w => ({
              id: w.id,
              exerciseName: w.exerciseName,
              exerciseType: w.exerciseType,
              repetitions: w.repetitions,
              durationMinutes: w.durationMinutes,
              timestamp: w.timestamp,
              verifiedWithAetherVision: Boolean(w.verifiedWithAetherVision),
            })),
            habits: hydratedHabits
              .filter(h => Boolean(h.completedToday || h.lastCompletedDate || (h.history?.length ?? 0) > 0))
              .map(h => ({
                habitId: h.id,
                id: h.id,
                name: h.name,
                category: h.category,
                periodKey: h.lastPeriodKey || getPeriodKeyForFrequency(h.frequency || 'daily', userTimezone),
                streak: h.streak || 1,
                timestamp: h.lastCompletedDate || undefined,
              })),
          }).then(rec => {
            if (rec.ok && rec.state) {
              setSkillTreeState(normalizeSkillTreeState(rec.state));
            }
          });
          if (hydratedWorkouts.length > 0 || hydratedStreak > 0) {
            void reconcileMuseumServer({
              userId: sbUser.id,
              workouts: hydratedWorkouts.map(w => ({
                id: w.id,
                exerciseName: w.exerciseName,
                exerciseType: w.exerciseType,
                reps: w.repetitions,
                durationMinutes: w.durationMinutes,
                date: w.timestamp,
              })),
              currentStreak: hydratedStreak,
            }).then(rec => {
              if (rec.ok && (rec.reconciledCount || 0) > 0) {
                void fetchMuseumRecordsServer({ callerUserId: sbUser.id, page: 1, limit: 12 }).then(m => {
                  if (m.ok && m.data) setMuseumData(m.data);
                });
              }
            });
          }
        }
        const effectiveManual =
          localUser.presenceStatus === 'away' ||
          localUser.presenceStatus === 'dnd' ||
          localUser.presenceStatus === 'offline'
            ? localUser.presenceStatus
            : 'online';
        myManualPresenceRef.current = effectiveManual;
        autoAwayEnabledRef.current = localUser.autoAwayEnabled ?? true;
        autoAwayMinutesRef.current = localUser.autoAwayMinutes ?? 5;
        setMyManualPresence(effectiveManual);
        setMyEffectivePresence(effectiveManual);
        setAutoAwayEnabled(localUser.autoAwayEnabled ?? true);
        setAutoAwayMinutes(localUser.autoAwayMinutes ?? 5);
        void syncMuseumPrivacyServer(
          sbUser.id,
          localUser.profileVisibility === 'public' && localUser.privacySettings?.personalRecords === 'everyone'
        );
      } catch (err) {
        console.error('Failed to load user cloud data:', err);
        setCloudStatus('error');
      } finally {
        cloudHydratedRef.current = true;
        delete loadingUserPromisesRef.current[sbUser.id];
      }
    })();

    loadingUserPromisesRef.current[sbUser.id] = promise;
    return promise;
  };

  const hasOAuthUrlArtifacts = (): boolean => {
    const search = window.location.search;
    const hash = window.location.hash;
    const pathname = window.location.pathname.toLowerCase();
    return (
      pathname.includes('/auth/callback') ||
      search.includes('code=') ||
      search.includes('error=') ||
      search.includes('error_description=') ||
      hash.includes('access_token=') ||
      hash.includes('refresh_token=') ||
      hash.includes('error=') ||
      hash.includes('error_description=')
    );
  };

  const clearOAuthUrlArtifacts = () => {
    if (hasOAuthUrlArtifacts()) {
      window.history.replaceState(null, '', '/');
    }
  };

  const LOCAL_ACCOUNTS_KEY = 'lifequest_local_accounts_v1';
  const LOCAL_ACTIVE_SESSION_KEY = 'lifequest_local_active_user_v1';

  interface StoredLocalAccount {
    id: string;
    email: string;
    password: string;
    user: UserAccount;
  }

  const readLocalAccounts = (): StoredLocalAccount[] => {
    try {
      const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const writeLocalAccounts = (accounts: StoredLocalAccount[]) => {
    try {
      localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
    } catch {
      // ignore storage quota errors
    }
  };

  const loadLocalRealmSessionData = async (account: UserAccount) => {
    resetPrivateGameState();
    activeSessionUserIdRef.current = account.id;
    setUser(account);
    setIsAuthenticated(true);
    setCloudStatus('unconfigured');
    void fetchMyPremiumPreRegistrationServer(account.id).then(r => {
      if (r.ok) setMyPremiumPreReg(r.registration);
    });

    const tz = account.timezone || getUserTimezone();
    let localSnap: any = null;
    try {
      const savedRaw = localStorage.getItem(`${STORAGE_KEY_PREFIX}local_state_${account.id}`);
      if (savedRaw) localSnap = JSON.parse(savedRaw);
    } catch {
      localSnap = null;
    }

    const localSessions: FitnessSession[] = Array.isArray(localSnap?.fitnessSessions)
      ? localSnap.fitnessSessions
      : [];
    if (localSessions.length > 0) setFitnessSessions(localSessions);
    if (localSnap?.stats) {
      setStats(
        reconcileLoadedStatsProgression({
          ...INITIAL_PLAYER_STATS,
          ...localSnap.stats,
          exerciseCounters: reconcileExerciseCounters(
            localSnap.stats.exerciseCounters,
            localSessions
          ),
        })
      );
    }
    const curDailyPeriod = getPeriodKeyForFrequency('daily', tz);
    const curWeeklyPeriod = getPeriodKeyForFrequency('weekly', tz);
    if (Array.isArray(localSnap?.habits)) setHabits(localSnap.habits);
    if (Array.isArray(localSnap?.quests)) {
      const savedDailyPeriod = localSnap?.questsPeriodMeta?.dailyPeriodKey;
      const savedWeeklyPeriod = localSnap?.questsPeriodMeta?.weeklyPeriodKey;
      setQuests(
        INITIAL_QUESTS.map(baseQ => {
          const savedQ = localSnap.quests.find((q: Quest) => q.id === baseQ.id);
          if (!savedQ) return baseQ;
          if (baseQ.type === 'daily' && savedDailyPeriod && savedDailyPeriod !== curDailyPeriod) {
            return { ...baseQ, progress: 0, completed: false, claimed: false };
          }
          if (baseQ.type === 'weekly' && savedWeeklyPeriod && savedWeeklyPeriod !== curWeeklyPeriod) {
            return { ...baseQ, progress: 0, completed: false, claimed: false };
          }
          return { ...baseQ, ...savedQ };
        })
      );
    }
    if (Array.isArray(localSnap?.achievements)) setAchievements(localSnap.achievements);
    if (Array.isArray(localSnap?.transactions)) setTransactions(localSnap.transactions);
    if (Array.isArray(localSnap?.dynamicDailyQuests)) setDynamicDailyQuests(localSnap.dynamicDailyQuests);
    if (Array.isArray(localSnap?.dynamicQuestHistory)) setDynamicQuestHistory(localSnap.dynamicQuestHistory);
    if (localSnap?.aiMentorMemory) setAiMentorMemory(prev => ({ ...prev, ...localSnap.aiMentorMemory }));
    if (typeof localSnap?.mentorGreeting === 'string' || localSnap?.mentorGreeting === null) {
      setMentorGreeting(localSnap.mentorGreeting);
    }
    if (localSnap?.reclaimHonorQuest) setReclaimHonorQuest(localSnap.reclaimHonorQuest);
    if (localSnap?.campaignProgress) setCampaignProgress(localSnap.campaignProgress);
    if (localSnap?.attributeBonuses) setAttributeBonuses(localSnap.attributeBonuses);
    if (Array.isArray(localSnap?.meals)) setMeals(localSnap.meals);
    if (typeof localSnap?.waterGlasses === 'number') setWaterGlasses(localSnap.waterGlasses);
    if (localSnap?.tutorialState) {
      setTutorialState(prev => ({ ...prev, ...localSnap.tutorialState }));
    }
    if (localSnap?.selectedHeroId) {
      setSelectedHeroId(getHeroById(localSnap.selectedHeroId).id);
    } else if (account.characterClass) {
      setSelectedHeroId(mapClassToDefaultHeroId(account.characterClass));
    }
    const localHeroLocked = Boolean(localSnap?.heroLocked);
    setHeroLocked(localHeroLocked);
    setShowHeroSelectModalState(false);

    cloudHydratedRef.current = true;
    setUnifiedBackendReady(true);

    const [
      skillRes,
      seasonRes,
      hallRes,
      walletRes,
      claimsRes,
      nutritionRes,
      workoutRes,
      dungeonRes,
      mentorRes,
      bossRes,
      animRes,
      heroEntRes,
    ] = await Promise.all([
      fetchSkillTreeStateServer(account.id, tz).catch(() => ({ ok: false as const })),
      fetchSeasonStateServer(account.id, 1, 10).catch(() => ({ ok: false as const })),
      fetchHallOfLegendsServer().catch(() => ({ ok: false as const })),
      syncInitialWalletGoldServer(account.id, Number(localSnap?.stats?.gold ?? INITIAL_PLAYER_STATS.gold)).catch(() => ({ ok: false as const })),
      fetchClaimsStateServer(account.id, tz).catch(() => null),
      fetchNutritionStateServer(account.id, tz).catch(() => ({ ok: false as const })),
      fetchWorkoutStateServer(account.id, tz).catch(() => ({ ok: false as const })),
      fetchDungeonStateServer(account.id).catch(() => ({ ok: false as const })),
      fetchAiMentorStateServer(account.id).catch(() => ({ ok: false as const })),
      fetchWeeklyBossStateServer(account.id, 1, 10, tz).catch(() => ({ ok: false as const })),
      fetchAnimationEffectsStateServer(account.id).catch(() => ({ ok: false as const })),
      fetchHeroEntitlementStatusServer(account.id).catch(() => ({ ok: false as const })),
    ]);

    if ('ok' in skillRes && skillRes.ok && (skillRes as any).data?.state) {
      setSkillTreeState(normalizeSkillTreeState((skillRes as any).data.state));
    }
    if ('ok' in seasonRes && seasonRes.ok && (seasonRes as any).data) {
      setSeasonState((seasonRes as any).data);
    }
    if ('ok' in hallRes && hallRes.ok && (hallRes as any).data) {
      const hData = (hallRes as any).data;
      setLegendClaims(hData.claims);
      setLegendAnnouncements(hData.announcements);
      if (hData.metrics) setServerLegendMetrics(hData.metrics);
      if (hData.equippedByUser) setEquippedLegendMap(hData.equippedByUser);
    }
    if ('ok' in walletRes && walletRes.ok && (walletRes as any).wallet) {
      const w = (walletRes as any).wallet;
      setWalletState(w);
      setStats(prev => ({ ...prev, gold: w.goldBalance }));
    }
    if ('ok' in nutritionRes && nutritionRes.ok && (nutritionRes as any).data) {
      const nData = (nutritionRes as any).data;
      if (Array.isArray(nData.meals)) {
        setMeals(nData.meals);
      }
      if (typeof nData.waterGlasses === 'number') {
        setWaterGlasses(nData.waterGlasses);
      }
    }
    if ('ok' in workoutRes && workoutRes.ok && (workoutRes as any).data) {
      const wData = (workoutRes as any).data;
      const serverSessions: FitnessSession[] = Array.isArray(wData.sessions)
        ? wData.sessions.map((s: any) => ({
            id: String(s.id),
            exerciseType: s.exerciseType,
            exerciseName: String(s.exerciseName || 'Workout'),
            durationMinutes: Number(s.durationMinutes || 1),
            repetitions: typeof s.repetitions === 'number' && s.repetitions > 0 ? s.repetitions : undefined,
            distanceKm: typeof s.distanceKm === 'number' ? s.distanceKm : undefined,
            verifiedWithAetherVision: Boolean(s.verifiedWithAetherVision),
            notes: s.notes,
            timestamp: String(s.created_at || new Date().toISOString()),
            playerXpEarned: Number(s.xp_awarded || 0),
            goldEarned: Number(s.gold_awarded || 0),
            aetherPointsEarned: Number(s.aether_points_awarded || 0),
          }))
        : [];
      const seenIds = new Set<string>();
      const mergedSessions = [...serverSessions, ...localSessions].filter(s => {
        if (!s?.id || seenIds.has(s.id)) return false;
        seenIds.add(s.id);
        return true;
      });
      if (mergedSessions.length > 0) {
        setFitnessSessions(mergedSessions);
        void syncVisionWorkoutsToIntelServer({
          userId: account.id,
          sessions: mergedSessions,
          timezone: tz,
        }).then(r => {
          if (r.ok && r.data) setFitnessIntelState(r.data);
        });
      } else {
        void fetchFitnessIntelligenceStateServer({
          userId: account.id,
          timeframe: '30d',
          timezone: tz,
        }).then(r => {
          if (r.ok && r.data) setFitnessIntelState(r.data);
        });
      }
      setStats(prev =>
        reconcileLoadedStatsProgression({
          ...prev,
          exerciseCounters: reconcileExerciseCounters(
            wData.exerciseCounters || prev.exerciseCounters,
            mergedSessions
          ),
        })
      );
    }
    if ('ok' in dungeonRes && dungeonRes.ok && (dungeonRes as any).data?.success !== false) {
      setDungeonState((dungeonRes as any).data as DungeonStatePayload);
    }
    if ('ok' in mentorRes && mentorRes.ok && (mentorRes as any).data) {
      const mData = (mentorRes as any).data;
      setMentorMessages(mData.messages || []);
      setMentorQuests(mData.recommendedQuests || []);
      setMentorWeeklyAnalysis(mData.latestWeeklyAnalysis || null);
    }
    if ('ok' in bossRes && bossRes.ok && (bossRes as any).data) {
      setWeeklyBossState((bossRes as any).data);
    }
    if ('ok' in animRes && animRes.ok && (animRes as any).state) {
      setAnimationEffectsState((animRes as any).state);
    }
    if ('ok' in heroEntRes && heroEntRes.ok && (heroEntRes as any).status) {
      const hs = (heroEntRes as any).status as HeroEntitlementStatus;
      setHeroEntitlement(hs);
      if (hs.selectedHeroId) setSelectedHeroId(getHeroById(hs.selectedHeroId).id);
    }
    if (claimsRes?.success) {
      const effectiveDaily = claimsRes.currentDailyPeriod || curDailyPeriod;
      const effectiveWeekly = claimsRes.currentWeeklyPeriod || curWeeklyPeriod;
      const activeQuestClaims = (claimsRes.questClaims || []).filter((c: any) => {
        const qDef = INITIAL_QUESTS.find(item => item.id === String(c.questId));
        if (!qDef) return false;
        const pk = c.periodKey === 'special' ? 'once' : String(c.periodKey || '');
        if (qDef.type === 'special') return pk === 'once';
        if (qDef.type === 'weekly') return pk === effectiveWeekly;
        return pk === effectiveDaily;
      });
      const claimedQuestIds = new Set(activeQuestClaims.map((c: any) => String(c.questId)));
      const claimedDynamicKeys = new Set(
        (claimsRes.dynamicClaims || []).map((c: any) => `${String(c.questId)}:${String(c.periodKey)}`)
      );
      const claimedAchIds = new Set(
        (claimsRes.achievementClaims || []).map((a: any) => String(a.achievementId))
      );
      if (claimedQuestIds.size > 0) {
        setQuests(prev =>
          prev.map(q =>
            claimedQuestIds.has(q.id)
              ? { ...q, progress: q.maxProgress, completed: true, claimed: true }
              : q
          )
        );
      }
      if (claimedDynamicKeys.size > 0) {
        setDynamicDailyQuests(prev =>
          prev.map(q =>
            claimedDynamicKeys.has(`${q.id}:${q.periodKey}`)
              ? { ...q, progress: q.maxProgress, completed: true, claimed: true }
              : q
          )
        );
      }
      if (claimedAchIds.size > 0) {
        setAchievements(prev =>
          prev.map(a =>
            claimedAchIds.has(a.id)
              ? { ...a, progress: a.maxProgress, claimed: true, unlocked: true }
              : a
          )
        );
      }
    }
  };

  const verifyAuthSession = async () => {
    isVerifyingSessionRef.current = true;
    setIsAuthLoading(true);
    const supabase = getSupabase();
    if (!supabase) {
      try {
        const activeId = localStorage.getItem(LOCAL_ACTIVE_SESSION_KEY);
        const accounts = readLocalAccounts();
        const found = activeId ? accounts.find(a => a.id === activeId) : undefined;
        if (found) {
          await loadLocalRealmSessionData(found.user);
          const routeTab = resolveTabFromPathname(window.location.pathname);
          if (routeTab === 'hall-of-legends') {
            setActiveTabState('hall-of-legends');
          } else if (routeTab === 'seasons') {
            setActiveTabState('seasons');
          } else if (routeTab === 'chat') {
            setActiveTabState('chat');
          } else if (routeTab === 'leaderboard' || routeTab === 'friends') {
            setSocialSubTabState(routeTab);
            setActiveTabState('social');
          } else if (routeTab === 'skill-tree') {
            setProgressionSubTabState('skill-tree');
            setActiveTabState('progression');
          } else if (routeTab === 'achievements') {
            setQuestHubSubTabState('achievements');
            setProgressionSubTabState('quests');
            setActiveTabState('progression');
          } else if (routeTab === 'quests') {
            setQuestHubSubTabState('board');
            setProgressionSubTabState('quests');
            setActiveTabState('progression');
          } else if (routeTab) {
            setActiveTabState(routeTab);
          }
          setIsAuthLoading(false);
          isVerifyingSessionRef.current = false;
          return;
        }
      } catch {
        // ignore local session read failure
      }
      localStorage.removeItem(STORAGE_KEY_PREFIX + 'user');
      activeSessionUserIdRef.current = null;
      setUser(null);
      setIsAuthenticated(false);
      setShowAuthModalState(false);
      setCloudStatus('unconfigured');
      isVerifyingSessionRef.current = false;
      setIsAuthLoading(false);
      return;
    }

    try {
      // Inspect callback parameters locally without logging or storing tokens
      const searchParams = new URLSearchParams(window.location.search);
      const rawHash = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash;
      const hashParams = new URLSearchParams(rawHash);

      const urlError =
        searchParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error_description') ||
        hashParams.get('error');

      const authCode = searchParams.get('code');
      const hashAccessToken = hashParams.get('access_token');
      const hashRefreshToken = hashParams.get('refresh_token');
      const isCallbackPath = window.location.pathname.toLowerCase().includes('/auth/callback');
      const isOAuthCallback = Boolean(urlError || authCode || hashAccessToken || isCallbackPath);

      if (urlError) {
        const safeErr = sanitizeAuthErrorMessage(urlError);
        clearOAuthUrlArtifacts();
        localStorage.removeItem(STORAGE_KEY_PREFIX + 'user');
        activeSessionUserIdRef.current = null;
        setUser(null);
        setIsAuthenticated(false);
        setAuthError(safeErr);
        setAuthCallbackError(safeErr);
        setShowAuthModalState(false);
        return;
      }

      // Let Supabase finish URL detection & persist any session BEFORE clearing URL params
      let {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      // PKCE authorization-code callback (?code=...)
      if (!session && authCode) {
        const { data: exchangeData, error: exchangeErr } = await supabase.auth.exchangeCodeForSession(authCode);
        if (exchangeErr) {
          sessionError = exchangeErr;
        } else if (exchangeData?.session) {
          session = exchangeData.session;
          sessionError = null;
        }
      }

      // Implicit-flow hash token callback (#access_token=...&refresh_token=...)
      if (!session && hashAccessToken) {
        if (hashRefreshToken) {
          const { data: setSessionData, error: setSessionErr } = await supabase.auth.setSession({
            access_token: hashAccessToken,
            refresh_token: hashRefreshToken,
          });
          if (setSessionErr) {
            sessionError = setSessionErr;
          } else if (setSessionData?.session) {
            session = setSessionData.session;
            sessionError = null;
          }
        } else {
          sessionError = new Error(
            'Authentication callback was incomplete. Please try signing in with Google again.'
          ) as any;
        }
      }

      if (session?.user) {
        await loadUserCloudData(session.user);
        const routeTab = isOAuthCallback ? null : resolveTabFromPathname(window.location.pathname);
        if (routeTab === 'leaderboard' || routeTab === 'friends') {
          setSocialSubTabState(routeTab);
          setActiveTabState('social');
        } else if (routeTab === 'chat') {
          setActiveTabState('chat');
        } else if (routeTab === 'rivals') {
          setActiveTabState('battle');
        } else if (routeTab === 'hall-of-legends') {
          setActiveTabState('hall-of-legends');
        } else if (routeTab === 'quests' || routeTab === 'daily-report') {
          setQuestHubSubTabState('board');
          setProgressionSubTabState('quests');
          setActiveTabState('progression');
        } else if (routeTab === 'achievements') {
          setQuestHubSubTabState('achievements');
          setProgressionSubTabState('quests');
          setActiveTabState('progression');
        } else if (routeTab === 'seasons') {
          setActiveTabState('seasons');
        } else if (routeTab === 'skill-tree') {
          setProgressionSubTabState('skill-tree');
          setActiveTabState('progression');
        } else {
          setActiveTabState(routeTab || 'dashboard');
        }
        try {
          if (localStorage.getItem(PENDING_PREMIUM_INTENT_KEY) === 'true') {
            setActiveTabState('premium');
            setShowPremiumPreRegModal(true);
            setPendingPremiumPreregIntent(false);
            localStorage.removeItem(PENDING_PREMIUM_INTENT_KEY);
          }
        } catch {
          // ignore
        }
        // Clear callback query/hash ONLY after session persistence and profile load succeed
        clearOAuthUrlArtifacts();
        setAuthError(null);
        setAuthCallbackError(null);
        setShowAuthModalState(false);
      } else {
        localStorage.removeItem(STORAGE_KEY_PREFIX + 'user');
        activeSessionUserIdRef.current = null;
        setUser(null);
        setIsAuthenticated(false);
        setShowAuthModalState(false);

        if (isOAuthCallback || sessionError) {
          const safeErr = sanitizeAuthErrorMessage(
            sessionError?.message || 'Unable to verify your sign-in session. Please try again.'
          );
          clearOAuthUrlArtifacts();
          setAuthError(safeErr);
          setAuthCallbackError(safeErr);
        }
      }
    } catch (err: any) {
      const safeErr = sanitizeAuthErrorMessage(err?.message || 'Unable to verify authentication session.');
      console.error('Auth session verification failed:', safeErr);
      clearOAuthUrlArtifacts();
      setAuthError(safeErr);
      setAuthCallbackError(safeErr);
      localStorage.removeItem(STORAGE_KEY_PREFIX + 'user');
      activeSessionUserIdRef.current = null;
      setUser(null);
      setIsAuthenticated(false);
      setShowAuthModalState(false);
    } finally {
      isVerifyingSessionRef.current = false;
      setIsAuthLoading(false);
    }
  };

  const recheckAuthSession = async () => {
    await verifyAuthSession();
  };

  // Listen to Supabase Auth State changes & verify active session on startup
  useEffect(() => {
    let mounted = true;
    const supabase = getSupabase();

    verifyAuthSession();

    if (!supabase) {
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;

      // Avoid competing with verifyAuthSession while initial callback/session recovery runs
      if (isVerifyingSessionRef.current) {
        return;
      }

      if (event === 'SIGNED_OUT' || (event !== 'INITIAL_SESSION' && !session?.user)) {
        activeSessionUserIdRef.current = null;
        cloudHydratedRef.current = false;
        setUser(null);
        setIsAuthenticated(false);
        resetPrivateGameState();
        setActiveTabState('dashboard');
        setAuthMode('login');
        setShowAuthModalState(false);
        setCloudStatus(isSupabaseConfigured() ? 'saved' : 'unconfigured');
        setIsAuthLoading(false);
        if (window.location.pathname !== '/') {
          window.history.replaceState(null, '', '/');
        }
        return;
      }

      if (
        session?.user &&
        (event === 'INITIAL_SESSION' ||
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED')
      ) {
        const nextAppRole =
          typeof (session.user.app_metadata as Record<string, unknown> | undefined)?.role === 'string'
            ? String((session.user.app_metadata as Record<string, unknown>).role).trim().toLowerCase()
            : null;
        const needsHydration = activeSessionUserIdRef.current !== session.user.id;
        if (needsHydration) {
          await loadUserCloudData(session.user);
        } else {
          setUser(prev => (prev && prev.appRole !== nextAppRole ? { ...prev, appRole: nextAppRole } : prev));
        }
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          if (needsHydration) {
            const routeTab = resolveTabFromPathname(window.location.pathname);
            setActiveTabState(routeTab || 'dashboard');
          }
          try {
            if (localStorage.getItem(PENDING_PREMIUM_INTENT_KEY) === 'true') {
              setActiveTabState('premium');
              setShowPremiumPreRegModal(true);
              setPendingPremiumPreregIntent(false);
              localStorage.removeItem(PENDING_PREMIUM_INTENT_KEY);
            }
          } catch {
            // ignore
          }
          clearOAuthUrlArtifacts();
          setAuthError(null);
          setAuthCallbackError(null);
          setShowAuthModalState(false);
        }
        setIsAuthLoading(false);
      }
    });

    const handlePopState = () => {
      const routeTab = resolveTabFromPathname(window.location.pathname);
      setActiveTabState(routeTab || 'dashboard');
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      mounted = false;
      window.removeEventListener('popstate', handlePopState);
      subscription.unsubscribe();
    };
  }, []);

  // Live Cross-Device & Multiplayer Sync via Supabase Realtime
  useEffect(() => {
    if (!isAuthenticated || !user || !unifiedBackendReady) return;
    const unsubscribe = subscribeUnifiedRealtime(user.id, {
      onChatInsert: () => {
        fetchChatMessagesServer(user.id).then(res => {
          if (res.ok && res.data) setChatMessages(res.data);
        });
      },
      onNotificationInsert: () => {
        void refreshNotificationsState();
        listMyGuildInvitesServer().then(res => {
          if (res.ok && res.data) setGuildInvites(res.data);
        });
        fetchFriendshipsServer(user.id).then(res => {
          if (res.ok && res.data) setFriends(res.data);
        });
      },
      onFriendshipChange: () => {
        fetchFriendshipsServer(user.id).then(res => {
          if (res.ok && res.data) setFriends(res.data);
        });
        listBlockedUsersServer().then(res => {
          if (res.ok && res.data) setBlockedUsers(res.data);
        });
      },
      onGuildChange: () => {
        fetchGuildsServer(user.id).then(res => {
          if (res.ok && res.data) setGuilds(res.data);
        });
        listMyGuildInvitesServer().then(res => {
          if (res.ok && res.data) setGuildInvites(res.data);
        });
      },
      onProfileUpdate: newProf => {
        applyServerProfileToStats(newProf);
      },
    });
    const unsubscribePremium = subscribePremiumOwnRegistrationRealtime(user.id, () => {
      void fetchMyPremiumPreRegistrationServer(user.id).then(r => {
        if (r.ok) setMyPremiumPreReg(r.registration);
      });
      void refreshPremiumCampaign();
    });
    return () => {
      unsubscribe();
      unsubscribePremium();
    };
  }, [isAuthenticated, user?.id, unifiedBackendReady]);

  useEffect(() => {
    if (!isAuthenticated || !user || !cloudHydratedRef.current) return;
    if (isSupabaseConfigured()) return;
    setCloudStatus('unconfigured');
    try {
      const snapshotTz = user.timezone || getUserTimezone();
      localStorage.setItem(
        `${STORAGE_KEY_PREFIX}local_state_${user.id}`,
        JSON.stringify({
          stats,
          habits,
          quests,
          questsPeriodMeta: {
            dailyPeriodKey: getPeriodKeyForFrequency('daily', snapshotTz),
            weeklyPeriodKey: getPeriodKeyForFrequency('weekly', snapshotTz),
          },
          achievements,
          transactions,
          dynamicDailyQuests,
          dynamicQuestHistory: dynamicQuestHistory.slice(0, 100),
          aiMentorMemory,
          mentorGreeting,
          reclaimHonorQuest,
          campaignProgress,
          attributeBonuses,
          fitnessSessions: fitnessSessions.slice(0, 100),
          meals: meals.slice(0, 100),
          waterGlasses,
          selectedHeroId,
          heroLocked,
          tutorialState: {
            completed: tutorialState.completed,
            skipped: tutorialState.skipped,
          },
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [
    isAuthenticated,
    user,
    stats,
    habits,
    quests,
    achievements,
    transactions,
    dynamicDailyQuests,
    dynamicQuestHistory,
    aiMentorMemory,
    mentorGreeting,
    reclaimHonorQuest,
    campaignProgress,
    attributeBonuses,
    fitnessSessions,
    meals,
    waterGlasses,
    selectedHeroId,
    heroLocked,
    tutorialState.completed,
    tutorialState.skipped,
  ]);

  // Debounced Saving of Safe Client Preferences Only (Authoritative progression lives in normalized tables)
  useEffect(() => {
    if (!isAuthenticated || !user || !cloudHydratedRef.current) return;
    if (!isSupabaseConfigured()) return;

    if (cloudSaveTimerRef.current) {
      clearTimeout(cloudSaveTimerRef.current);
    }

    cloudSaveTimerRef.current = setTimeout(async () => {
      if (!unifiedBackendReady) return;
      const res = await saveClientPreferencesServer({
        soundEnabled: stats.soundEnabled,
        activeTab,
        selectedHeroId,
        heroLocked,
        heroSelectedAt,
        heroSelectionPending: user?.isOnboarded ? !heroLocked : false,
        reclaimHonor: reclaimHonorQuest,
        campaignProgress,
        attributeBonuses,
        tutorialState: {
          completed: tutorialState.completed,
          skipped: tutorialState.skipped,
        },
        ageYears: user.ageYears ?? null,
        ageGroup: user.ageGroup ?? null,
        biologicalSex: user.biologicalSex ?? null,
        dynamicDailyQuests,
        dynamicQuestHistory: dynamicQuestHistory.slice(0, 60),
        aiMentorMemory,
        dailyReport,
        savedAt: new Date().toISOString(),
      });
      if (res.ok) {
        setCloudStatus('saved');
        setLastSavedAt(new Date());
      } else if (!res.schemaMissing) {
        console.warn('Preference sync notice:', res.error);
      }
    }, 900);

    return () => {
      if (cloudSaveTimerRef.current) {
        clearTimeout(cloudSaveTimerRef.current);
      }
    };
  }, [
    stats.soundEnabled,
    activeTab,
    selectedHeroId,
    heroLocked,
    heroSelectedAt,
    reclaimHonorQuest,
    campaignProgress,
    attributeBonuses,
    tutorialState.completed,
    tutorialState.skipped,
    dynamicDailyQuests,
    dynamicQuestHistory,
    aiMentorMemory,
    dailyReport,
    user?.id,
    user?.isOnboarded,
    isAuthenticated,
    unifiedBackendReady,
  ]);

  // Keep per-device localStorage mirror for newly added hero/story states
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'selected_hero_id', selectedHeroId);
  }, [selectedHeroId, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'hero_locked', heroLocked ? 'true' : 'false');
    if (heroSelectedAt) {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'hero_selected_at', heroSelectedAt);
    }
  }, [heroLocked, heroSelectedAt, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'reclaim_honor', JSON.stringify(reclaimHonorQuest));
  }, [reclaimHonorQuest, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'campaign_progress', JSON.stringify(campaignProgress));
  }, [campaignProgress, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'attribute_bonuses', JSON.stringify(attributeBonuses));
  }, [attributeBonuses, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'tutorial_state', JSON.stringify(tutorialState));
  }, [tutorialState, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'dynamic_quests', JSON.stringify(dynamicDailyQuests));
  }, [dynamicDailyQuests, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'dynamic_history', JSON.stringify(dynamicQuestHistory));
  }, [dynamicQuestHistory, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'mentor_memory', JSON.stringify(aiMentorMemory));
  }, [aiMentorMemory, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (dailyReport) {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'daily_report', JSON.stringify(dailyReport));
    }
  }, [dailyReport, isAuthenticated, user]);

  // Sync state changes with LocalStorage ONLY for authenticated users
  useEffect(() => {
    if (isAuthenticated && user) {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'user', JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEY_PREFIX + 'user');
    }
  }, [user, isAuthenticated]);

  useEffect(() => {
    sound.setMuted(!stats.soundEnabled);
    if (!isAuthenticated || !user) return;
    if (isSupabaseConfigured()) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'stats', JSON.stringify(stats));
  }, [stats, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'habits', JSON.stringify(habits));
  }, [habits, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'quests', JSON.stringify(quests));
  }, [quests, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'buffs', JSON.stringify(buffs));
  }, [buffs, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'kingdoms', JSON.stringify(kingdoms));
  }, [kingdoms, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'fitness', JSON.stringify(fitnessSessions));
  }, [fitnessSessions, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'meals', JSON.stringify(meals));
  }, [meals, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'water', String(waterGlasses));
  }, [waterGlasses, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'achievements', JSON.stringify(achievements));
  }, [achievements, isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    localStorage.setItem(STORAGE_KEY_PREFIX + 'tx', JSON.stringify(transactions));
  }, [transactions, isAuthenticated, user]);

  // Derived Values
  const activeBuffs = buffs.filter(b => b.active);

  // Helper to apply authoritative server profile and trigger level/rank celebration if promoted
  const syncProfileWithCelebration = (prof: any) => {
    if (!prof) return;
    const guard = shouldAcceptServerProfileUpdate(
      prof,
      lastAppliedProfileRef.current,
      activeSessionUserIdRef.current || user?.id
    );
    if (!guard.accept || !guard.nextMarker) return;
    lastAppliedProfileRef.current = guard.nextMarker;

    setStats(prev => {
      const nextLevel = typeof prof.level === 'number' ? prof.level : prev.level;
      const nextStage = (prof.aether_rank || prev.aetherRank) as AetherRankStage;
      if (nextLevel > prev.level || nextStage !== prev.aetherRank) {
        sound.playVictory();
        triggerAnimationFx('level_up', `Level ${nextLevel} Ascension`);
        confetti({
          particleCount: 95,
          spread: 75,
          origin: { y: 0.55 },
          colors: ['#FFB547', '#FF3CAC', '#00E5FF', '#A3FF12'],
        });
        pushCyberToast({
          title:
            nextLevel > prev.level
              ? `Ascended to Level ${nextLevel}!`
              : `Rank Promotion: ${nextStage}!`,
          message:
            nextLevel > prev.level
              ? `Your Aetheria champion has reached Level ${nextLevel} (${nextStage} Rank).`
              : `You have entered the ${nextStage} Aether tier.`,
          rarity: 'levelup',
          badgeText: 'Level Up!',
          navigateTab: 'character',
          durationMs: 5600,
        });
      } else if (typeof prof.player_xp === 'number' && prof.player_xp > prev.playerXP) {
        triggerAnimationFx('xp_gain', `+${prof.player_xp - prev.playerXP} XP`);
      }
      return reconcileLoadedStatsProgression({
        ...prev,
        level: nextLevel,
        playerXP: typeof prof.player_xp === 'number' ? prof.player_xp : prev.playerXP,
        playerXPNextLevel: typeof prof.player_xp_next_level === 'number' ? prof.player_xp_next_level : prev.playerXPNextLevel,
        totalXP: guard.nextMarker!.totalXp,
        profileUpdatedAt: typeof prof.updated_at === 'string' ? prof.updated_at : prev.profileUpdatedAt,
        gold: typeof prof.gold_balance === 'number' ? prof.gold_balance : prev.gold,
        aetherRank: nextStage,
        aetherPoints: typeof prof.aether_points === 'number' ? prof.aether_points : prev.aetherPoints,
        aetherPointsNextRank: typeof prof.aether_points_next_rank === 'number' ? prof.aether_points_next_rank : prev.aetherPointsNextRank,
        currentStreak: typeof prof.current_streak === 'number' ? prof.current_streak : prev.currentStreak,
        totalWorkoutsCompleted: typeof prof.total_workouts_completed === 'number' ? prof.total_workouts_completed : prev.totalWorkoutsCompleted,
        totalVerifiedReps: typeof prof.total_verified_reps === 'number' ? prof.total_verified_reps : prev.totalVerifiedReps,
        totalBossesDefeated: typeof prof.total_bosses_defeated === 'number' ? prof.total_bosses_defeated : prev.totalBossesDefeated,
        currentKingdomId: prof.current_kingdom_id || prev.currentKingdomId,
      });
    });

    const targetUid = String(prof.id || activeSessionUserIdRef.current || user?.id || '');
    if (isSupabaseConfigured() && targetUid && typeof prof.gold_balance === 'number') {
      void syncInitialWalletGoldServer(targetUid, prof.gold_balance, true).then(r => {
        if (r.ok && r.wallet && (activeSessionUserIdRef.current === targetUid || user?.id === targetUid)) {
          setWalletState(r.wallet);
        }
      });
    }
  };

  // Anti-Exploit Habit Period Helper (Daily, Weekly Mon-Sun, One-Time)
  const isHabitClaimedForCurrentPeriod = (habit: Habit): boolean => {
    const tz = user?.timezone || getUserTimezone();
    const currentPeriod = getPeriodKeyForFrequency(habit.frequency, tz);
    if (habit.lastPeriodKey && habit.lastPeriodKey === currentPeriod) return true;
    if (Array.isArray(habit.history) && habit.history.includes(currentPeriod)) return true;
    if (habit.frequency === 'once') {
      return Boolean(habit.completedToday || (habit.history && habit.history.length > 0));
    }
    if (habit.completedToday && habit.lastCompletedDate) {
      const parsed = new Date(habit.lastCompletedDate);
      if (!Number.isNaN(parsed.getTime())) {
        return getPeriodKeyForFrequency(habit.frequency, tz, parsed) === currentPeriod;
      }
    }
    return Boolean(habit.completedToday && !habit.lastPeriodKey);
  };

  // Habit System Handlers (Strictly Server-Authoritative & Period-Locked)
  const toggleHabitComplete = async (habitId: string): Promise<{ success: boolean; error?: string }> => {
    const targetHabit = habits.find(h => h.id === habitId);
    if (!targetHabit) {
      return { success: false, error: 'Habit not found.' };
    }

    if (isHabitClaimedForCurrentPeriod(targetHabit)) {
      sound.playClick();
      const lockedMsg =
        targetHabit.frequency === 'once'
          ? 'This one-time habit has already been claimed permanently.'
          : targetHabit.frequency === 'weekly'
          ? 'Reward already claimed for this week (Mon–Sun).'
          : 'Reward already claimed for today. Come back after reset!';
      return { success: false, error: lockedMsg };
    }

    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }

    const tz = user.timezone || getUserTimezone();
    const currentPeriod = getPeriodKeyForFrequency(targetHabit.frequency, tz);
    const today = new Date().toISOString().split('T')[0];

    const res = await claimHabitRewardServer(habitId);
    if (!res.ok || res.data?.success === false) {
      if (res.data?.alreadyClaimed) {
        const serverPeriod = res.data.periodKey || currentPeriod;
        setHabits(prev =>
          prev.map(h =>
            h.id === habitId
              ? {
                  ...h,
                  completedToday: true,
                  lastPeriodKey: serverPeriod,
                  history: h.history.includes(serverPeriod) ? h.history : [serverPeriod, ...h.history],
                }
              : h
          )
        );
        return { success: false, error: res.data.error || 'Reward already claimed for this period.' };
      }
      return { success: false, error: res.data?.error || res.error || 'Unable to claim habit reward.' };
    }

    sound.playQuestComplete();
    syncProfileWithCelebration(res.data.profile);
    const newStreak = res.data.streak ?? targetHabit.streak + 1;
    const periodKey = res.data.periodKey || currentPeriod;

    setHabits(prev =>
      prev.map(h =>
        h.id === habitId
          ? {
              ...h,
              completedToday: true,
              streak: newStreak,
              lastPeriodKey: periodKey,
              lastCompletedDate: today,
              history: h.history.includes(periodKey) ? h.history : [periodKey, ...h.history],
            }
          : h
      )
    );

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setTransactions(prev => [
      {
        id: 'tx-xp-' + Date.now(),
        type: 'PLAYER_XP',
        source: `Habit: ${targetHabit.name}`,
        amount: res.data.xpAwarded ?? targetHabit.playerXpReward,
        timestamp: nowTime,
      },
      {
        id: 'tx-gold-' + Date.now(),
        type: 'GOLD',
        source: `Habit: ${targetHabit.name}`,
        amount: res.data.goldAwarded ?? (targetHabit.goldReward ?? 15),
        timestamp: nowTime,
      },
      ...prev.slice(0, 47),
    ]);

    if (newStreak >= 3) {
      setAchievements(achList =>
        achList.map(a => (a.id === 'ach-2' ? { ...a, progress: Math.max(a.progress, newStreak), unlocked: true } : a))
      );
    }

    setQuests(qList =>
      qList.map(q => {
        if (q.category === 'habit' && !q.completed) {
          const nextProg = Math.min(q.progress + 1, q.maxProgress);
          return { ...q, progress: nextProg, completed: nextProg >= q.maxProgress };
        }
        return q;
      })
    );

    // Track genuine introductory habit completion for "Reclaim Your Honor"
    updateReclaimHonorObjective('complete_habit');
    advanceDynamicQuestsByEvidence(['habit_completions'], 1);

    // Server-authoritative Real-Life Skill Tree XP integration
    const habitSkillActivity: SkillActivityType =
      targetHabit.category === 'mindfulness'
        ? 'study_session'
        : targetHabit.category === 'sleep' || targetHabit.category === 'nutrition'
        ? 'recovery_habit'
        : targetHabit.category === 'fitness'
        ? 'strength_workout'
        : 'habit_completion';

    void awardVerifiedSkillActivityInternal({
      activityType: habitSkillActivity,
      idempotencyKey: `habit:${habitId}:${periodKey}`,
      sourceType: 'habit_completion',
      sourceId: habitId,
      metadata: {
        streak: newStreak,
        subAction: targetHabit.category === 'sleep' ? 'sleep' : 'habit',
      },
    });

    // Comeback Resilience XP when returning after broken streak or gentle comeback tier
    if (
      (targetHabit.streak === 0 && targetHabit.history.length > 0) ||
      aiMentorMemory.lastAdaptiveTier === 'gentle_comeback'
    ) {
      void awardVerifiedSkillActivityInternal({
        activityType: 'comeback_activity',
        idempotencyKey: `comeback:habit:${habitId}:${periodKey}`,
        sourceType: 'comeback_habit',
        sourceId: habitId,
        metadata: { subAction: 'habit' },
      });
    }

    return { success: true };
  };

  const createHabit = async (
    newHabit: Omit<Habit, 'id' | 'completedToday' | 'streak' | 'history'>
  ): Promise<{ success: boolean; error?: string }> => {
    sound.playClick();
    if (!unifiedBackendReady) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }

    const res = await createHabitServer({
      name: newHabit.name,
      category: newHabit.category,
      frequency: newHabit.frequency,
      iconName: newHabit.iconName,
      playerXpReward: newHabit.playerXpReward,
      goldReward: newHabit.goldReward ?? 15,
    });

    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not create habit.' };
    }

    const row = res.data?.habit || res.data;
    if (!row?.id) {
      return { success: false, error: 'Unable to create habit right now. Please try again.' };
    }

    const created: Habit = {
      id: row.id,
      name: row.name,
      category: row.category,
      frequency: row.frequency,
      iconName: row.icon_name || newHabit.iconName,
      playerXpReward: row.player_xp_reward ?? newHabit.playerXpReward,
      goldReward: row.gold_reward ?? (newHabit.goldReward ?? 15),
      completedToday: false,
      streak: 0,
      history: [],
    };
    setHabits(prev => [created, ...prev]);
    return { success: true };
  };

  const deleteHabit = async (habitId: string) => {
    sound.playClick();
    if (!unifiedBackendReady) return;
    const res = await archiveHabitServer(habitId);
    if (res.ok && res.data?.success !== false) {
      setHabits(prev => prev.filter(h => h.id !== habitId));
    }
  };

  // Quest Claiming (Strictly Server-Authoritative & In-Flight Locked)
  const claimQuest = async (
    questId: string
  ): Promise<{ success: boolean; error?: string; xpAwarded?: number; goldAwarded?: number }> => {
    const lockKey = `quest:${questId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Claim already in progress.' };
    }
    const q = quests.find(item => item.id === questId);
    const isCompleted = Boolean(q && (q.completed || q.progress >= q.maxProgress));
    if (!q || !isCompleted || q.claimed) {
      return { success: false, error: 'Quest is not eligible to claim.' };
    }
    if (!requireSignInToSave()) {
      return { success: false, error: 'Sign in to save and claim this quest reward.' };
    }
    if (!unifiedBackendReady && !user?.id) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }

    claimingLocksRef.current.add(lockKey);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await claimQuestServer(questId, undefined, user?.id, tz);
      if (!res.ok || res.data?.success === false) {
        if (res.data?.alreadyClaimed) {
          setQuests(prev => prev.map(item => (item.id === questId ? { ...item, progress: item.maxProgress, completed: true, claimed: true } : item)));
        }
        return { success: false, error: res.data?.error || res.error || 'Unable to claim quest reward right now.' };
      }

      const xpAwarded = Number(res.data?.rewards?.playerXpReward ?? q.playerXpReward);
      const goldAwarded = Number(res.data?.rewards?.goldReward ?? 0);

      if (res.data?.profile) {
        syncProfileWithCelebration(res.data.profile);
      } else if (isSupabaseConfigured()) {
        return {
          success: false,
          error: 'Could not persist quest XP to database. Please refresh and try again.',
        };
      } else if (res.data?.isFallbackLedger || res.data?.wallet) {
        const walletGold = typeof res.data?.wallet?.goldBalance === 'number' ? res.data.wallet.goldBalance : undefined;
        setStats(prev => {
          const prog = applyPlayerXpProgression(
            prev.level,
            prev.playerXP,
            prev.playerXPNextLevel,
            xpAwarded
          );
          return reconcileLoadedStatsProgression({
            ...prev,
            level: prog.level,
            playerXP: prog.playerXP,
            playerXPNextLevel: prog.playerXPNextLevel,
            totalXP: computeTotalXp(prog.level, prog.playerXP, prev.totalXP),
            gold: walletGold ?? prev.gold + goldAwarded,
          });
        });
      }
      sound.playVictory();
      if (res.data?.wallet) {
        setWalletState(res.data.wallet);
      }
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#FFB547', '#FF3CAC', '#00E5FF'],
      });
      pushCyberToast({
        title: q.title,
        message: 'Quest reward claimed and added to your progression.',
        rarity: xpAwarded >= 200 ? 'rare' : 'common',
        xpAmount: xpAwarded,
        goldAmount: goldAwarded,
        badgeText: 'Quest Complete',
        navigateTab: 'progression',
      });

      setQuests(prev => prev.map(item => (item.id === questId ? { ...item, progress: item.maxProgress, completed: true, claimed: true } : item)));
      // Mirror server rpc_claim_quest insert for ach-1
      setAchievements(achList => achList.map(a => (a.id === 'ach-1' ? { ...a, progress: 1, unlocked: true } : a)));
      setTransactions(prev => [
        {
          id: 'tx-q-' + Date.now(),
          type: 'PLAYER_XP',
          source: `Quest Claimed: ${q.title}`,
          amount: xpAwarded,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev.slice(0, 49),
      ]);

      return { success: true, xpAwarded, goldAwarded };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  // Shop Actions
  const purchaseShopItem = async (itemId: string): Promise<{ success: boolean; error?: string }> => {
    const item = shopItems.find(i => i.id === itemId);
    if (!item) return { success: false, error: 'Shop item not found.' };
    if (!requireSignInToSave()) {
      return { success: false, error: 'Sign in to save purchases to your account.' };
    }
    if (!unifiedBackendReady) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }

    const res = await purchaseShopItemServer(itemId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Purchase failed.' };
    }

    if (res.data?.profile) {
      syncProfileWithCelebration(res.data.profile);
    }

    const meta = item.metadata || {};
    if ((item.itemType === 'elixir' || item.itemType === 'buff') && meta.buffId) {
      setBuffs(prev =>
        prev.map(b =>
          b.id === meta.buffId
            ? { ...b, active: true, usesRemaining: Math.max(b.usesRemaining, 0) + Number(meta.uses || 2) }
            : b
        )
      );
    }

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setTransactions(prev => [
      {
        id: 'tx-shop-' + Date.now(),
        type: 'GOLD',
        source: `Shop Purchase: ${item.name}`,
        amount: -item.priceGold,
        timestamp: nowTime,
      },
      ...prev.slice(0, 49),
    ]);

    sound.playVictory();
    confetti({
      particleCount: 70,
      spread: 65,
      origin: { y: 0.6 },
      colors: ['#FFB547', '#00E5FF', '#A3FF12'],
    });

    return { success: true };
  };

  // Buff Actions
  const activateBuff = (buffId: string) => {
    if (!unifiedBackendReady) return;
    sound.playBuffActivation();
    toggleBuffServer(buffId).then(res => {
      if (res.ok && res.data?.success && res.data.buff) {
        const b = res.data.buff;
        setBuffs(prev =>
          prev.map(item =>
            item.id === buffId
              ? { ...item, active: Boolean(b.active), usesRemaining: b.uses_remaining ?? item.usesRemaining }
              : item
          )
        );
      }
    });
  };

  // Fitness Logging (Strictly Server-Authoritative & Idempotent)
  const logFitnessSession = async (
    session: Omit<FitnessSession, 'id' | 'timestamp' | 'playerXpEarned'> & {
      idempotencyKey?: string;
      visionProof?: string;
    }
  ) => {
    if (!requireSignInToSave()) {
      return { success: false, error: 'Sign in to save your workout and XP.' };
    }
    if (session.verifiedWithAetherVision !== true) {
      return {
        success: false,
        error: 'Manual exercise logging has been removed. Complete an AI-verified Aither Vision session to earn XP and progression.',
      };
    }

    const { idempotencyKey, ...sessionPayload } = session;
    const tz = user.timezone || getUserTimezone();
    const res = await logWorkoutServer({
      exerciseType: sessionPayload.exerciseType,
      exerciseName: sessionPayload.exerciseName,
      durationMinutes: sessionPayload.durationMinutes,
      repetitions: sessionPayload.repetitions,
      distanceKm: sessionPayload.distanceKm,
      verifiedWithAetherVision: sessionPayload.verifiedWithAetherVision,
      visionProof: sessionPayload.visionProof,
      notes: sessionPayload.notes,
      idempotencyKey,
      userId: user.id,
      timezone: tz,
    });

    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not log workout.' };
    }

    const deduplicated = Boolean(res.data?.deduplicated);
    const dailyCapReached = Boolean(res.data?.dailyCapReached);
    if (isSupabaseConfigured() && !res.data?.profile && !deduplicated) {
      return {
        success: false,
        error: 'Could not persist workout XP to database. Please try again.',
      };
    }

    if (!deduplicated) {
      sound.playVictory();
    }
    const serverCounters = res.data?.exerciseCounters;
    if (res.data?.profile) {
      syncProfileWithCelebration(res.data.profile);
      if (!deduplicated) {
        setStats(prev => ({
          ...prev,
          exerciseCounters:
            serverCounters ||
            incrementExerciseCounterMap(prev.exerciseCounters, {
              exerciseType: sessionPayload.exerciseType,
              exerciseName: sessionPayload.exerciseName,
              repetitions: sessionPayload.repetitions,
              durationMinutes: sessionPayload.durationMinutes,
              verifiedWithAetherVision: sessionPayload.verifiedWithAetherVision,
            }),
        }));
      }
    } else if (!deduplicated) {
      const addXp = Number(res.data?.session?.xp_awarded ?? 0);
      const addGold = Number(res.data?.session?.gold_awarded ?? 0);
      const addAether = Number(res.data?.session?.aether_points_awarded ?? 0);
      const addReps = Number(sessionPayload.repetitions ?? 0);
      const walletGold =
        typeof res.data?.wallet?.goldBalance === 'number' ? res.data.wallet.goldBalance : undefined;
      setStats(prev => {
        const prog = applyPlayerXpProgression(
          prev.level,
          prev.playerXP,
          prev.playerXPNextLevel,
          addXp
        );
        return reconcileLoadedStatsProgression({
          ...prev,
          level: prog.level,
          playerXP: prog.playerXP,
          playerXPNextLevel: prog.playerXPNextLevel,
          totalXP: computeTotalXp(prog.level, prog.playerXP, prev.totalXP),
          gold: walletGold ?? prev.gold + addGold,
          aetherPoints: prev.aetherPoints + addAether,
          totalWorkoutsCompleted: prev.totalWorkoutsCompleted + 1,
          totalVerifiedReps:
            prev.totalVerifiedReps + (sessionPayload.verifiedWithAetherVision ? addReps : 0),
          exerciseCounters:
            serverCounters ||
            incrementExerciseCounterMap(prev.exerciseCounters, {
              exerciseType: sessionPayload.exerciseType,
              exerciseName: sessionPayload.exerciseName,
              repetitions: sessionPayload.repetitions,
              durationMinutes: sessionPayload.durationMinutes,
              verifiedWithAetherVision: sessionPayload.verifiedWithAetherVision,
            }),
        });
      });
      if (res.data?.wallet) {
        setWalletState(res.data.wallet);
      }
    }

    const srv = res.data.session;
    const isVerified = sessionPayload.verifiedWithAetherVision;
    const playerXp = Number(srv?.xp_awarded ?? 0);
    const gold = Number(srv?.gold_awarded ?? 0);
    const aetherPoints = Number(srv?.aether_points_awarded ?? 0);

    const savedSession: FitnessSession = {
      ...sessionPayload,
      id: srv?.id || 'fit-' + Date.now(),
      timestamp: srv?.created_at || new Date().toISOString(),
      playerXpEarned: playerXp,
      goldEarned: gold,
      aetherPointsEarned: aetherPoints,
    };

    setFitnessSessions(prev => {
      if (prev.some(s => s.id === savedSession.id)) return prev;
      return [savedSession, ...prev];
    });
    void syncVisionWorkoutsToIntelServer({
      userId: user.id,
      sessions: [savedSession],
      timezone: tz,
    }).then(r => {
      if (r.ok && r.data) setFitnessIntelState(r.data);
    });

    if (!deduplicated) {
      if (isVerified) {
        setBuffs(prev =>
          prev.map(b => (b.id === 'buff-1' ? { ...b, active: true, usesRemaining: 2 } : b))
        );
        setAchievements(achList =>
          achList.map(a => (a.id === 'ach-5' ? { ...a, progress: 1, unlocked: true } : a))
        );
      }

      if (!dailyCapReached && (playerXp > 0 || gold > 0)) {
        const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setTransactions(prev => [
          ...(gold > 0
            ? [
                {
                  id: 'tx-w-gold-' + Date.now(),
                  type: 'GOLD' as const,
                  source: `Workout: ${sessionPayload.exerciseName}`,
                  amount: gold,
                  timestamp: nowTime,
                },
              ]
            : []),
          ...(playerXp > 0
            ? [
                {
                  id: 'tx-w-pxp-' + Date.now(),
                  type: 'PLAYER_XP' as const,
                  source: `Workout: ${sessionPayload.exerciseName}`,
                  amount: playerXp,
                  timestamp: nowTime,
                },
              ]
            : []),
          ...prev.slice(0, 46),
        ]);
      }

      setQuests(qList =>
        qList.map(q => {
          if (q.id === 'q-2' && isVerified && sessionPayload.exerciseType === 'squat') {
            const nextProg = Math.min(q.progress + (sessionPayload.repetitions || 0), q.maxProgress);
            return { ...q, progress: nextProg, completed: nextProg >= q.maxProgress };
          }
          if (q.id === 'q-4') {
            const nextProg = Math.min(q.progress + sessionPayload.durationMinutes, q.maxProgress);
            return { ...q, progress: nextProg, completed: nextProg >= q.maxProgress };
          }
          return q;
        })
      );

      advanceDynamicQuestsByEvidence(['workout_sessions'], 1);
      if (sessionPayload.durationMinutes > 0) {
        advanceDynamicQuestsByEvidence(['workout_minutes'], sessionPayload.durationMinutes);
      }
      if (isVerified && sessionPayload.repetitions && sessionPayload.repetitions > 0) {
        advanceDynamicQuestsByEvidence(['vision_reps'], sessionPayload.repetitions);
      }

      // Server-authoritative Real-Life Skill Tree XP integration (Strength / Endurance / Vitality)
      const isCardio = ['running', 'walking', 'cycling', 'jumping_jack'].includes(
        sessionPayload.exerciseType
      );
      const isYogaRecovery = sessionPayload.exerciseType === 'yoga';
      const skillActivityType: SkillActivityType = isYogaRecovery
        ? 'recovery_habit'
        : isCardio
        ? 'cardio_workout'
        : 'strength_workout';

      void awardVerifiedSkillActivityInternal({
        activityType: skillActivityType,
        idempotencyKey: `workout:${savedSession.id}`,
        sourceType: 'workout_session',
        sourceId: savedSession.id,
        metadata: {
          durationMinutes: sessionPayload.durationMinutes,
          repetitions: sessionPayload.repetitions,
          distanceKm: sessionPayload.distanceKm,
          verifiedWithAetherVision: isVerified,
          subAction: isYogaRecovery ? 'yoga' : undefined,
        },
      });
    }

    return {
      success: true,
      deduplicated,
      dailyCapReached,
      rewards: {
        playerXp,
        gold,
        aetherPoints,
        buffActivated: isVerified,
      },
    };
  };

  // Nutrition & Hydration (Strictly Server-Authoritative & Idempotent)
  const logMeal = async (
    meal: Omit<Meal, 'id' | 'timestamp'> & { idempotencyKey?: string }
  ) => {
    if (!requireSignInToSave()) {
      return { success: false, error: 'Sign in to save your nutrition progress.' };
    }

    const { idempotencyKey, ...mealPayload } = meal;
    const resolvedEstimate =
      mealPayload.nutritionEstimate ||
      estimateManualMealNutrition({
        title: mealPayload.title,
        foodItems: mealPayload.foodItems,
        mealType: mealPayload.mealType,
        dietaryCategory: mealPayload.dietaryCategory,
      });

    const tz = user.timezone || getUserTimezone();
    const res = await logNutritionServer({
      mealType: mealPayload.mealType,
      title: mealPayload.title,
      foodItems: mealPayload.foodItems,
      dietaryCategory: mealPayload.dietaryCategory,
      balancedNotes: mealPayload.balancedNotes,
      idempotencyKey,
      nutritionEstimate: resolvedEstimate,
      userId: user.id,
      timezone: tz,
    });

    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not log nutrition entry.' };
    }

    const deduplicated = Boolean(res.data?.deduplicated);
    const dailyCapReached = Boolean(res.data?.dailyCapReached);
    if (isSupabaseConfigured() && !res.data?.profile && !deduplicated) {
      return {
        success: false,
        error: 'Could not persist meal XP to database. Please try again.',
      };
    }

    if (!deduplicated) {
      sound.playQuestComplete();
    }

    const srv = res.data.meal;
    const playerXp = Number(srv?.xp_awarded ?? 0);
    const gold = Number(srv?.gold_awarded ?? 0);
    const aetherPoints = Number(srv?.aether_points_awarded ?? 0);

    if (res.data?.profile) {
      syncProfileWithCelebration(res.data.profile);
    } else if (!deduplicated && !dailyCapReached && (playerXp > 0 || gold > 0)) {
      const walletGold =
        typeof res.data?.wallet?.goldBalance === 'number' ? res.data.wallet.goldBalance : undefined;
      setStats(prev => {
        const prog = applyPlayerXpProgression(
          prev.level,
          prev.playerXP,
          prev.playerXPNextLevel,
          playerXp
        );
        return reconcileLoadedStatsProgression({
          ...prev,
          level: prog.level,
          playerXP: prog.playerXP,
          playerXPNextLevel: prog.playerXPNextLevel,
          totalXP: computeTotalXp(prog.level, prog.playerXP, prev.totalXP),
          gold: walletGold ?? prev.gold + gold,
        });
      });
      if (res.data?.wallet) {
        setWalletState(res.data.wallet);
      }
    }

    const savedMeal: Meal = {
      ...mealPayload,
      id: srv?.id || 'meal-' + Date.now(),
      timestamp: srv?.logged_at || new Date().toISOString(),
      nutritionEstimate:
        (srv?.meal_data?.nutritionEstimate as Meal['nutritionEstimate']) ||
        resolvedEstimate,
    };

    setMeals(prev => {
      if (prev.some(m => m.id === savedMeal.id)) return prev;
      return [savedMeal, ...prev];
    });

    if (!deduplicated) {
      if (!dailyCapReached && (playerXp > 0 || gold > 0)) {
        const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setTransactions(prev => [
          ...(gold > 0
            ? [
                {
                  id: 'tx-m-gold-' + Date.now(),
                  type: 'GOLD' as const,
                  source: `Meal Logged: ${mealPayload.title}`,
                  amount: gold,
                  timestamp: nowTime,
                },
              ]
            : []),
          ...(playerXp > 0
            ? [
                {
                  id: 'tx-m-pxp-' + Date.now(),
                  type: 'PLAYER_XP' as const,
                  source: `Meal Logged: ${mealPayload.title}`,
                  amount: playerXp,
                  timestamp: nowTime,
                },
              ]
            : []),
          ...prev.slice(0, 47),
        ]);
      }

      setQuests(qList =>
        qList.map(q => {
          if (q.id === 'q-3') {
            const nextProg = Math.min(q.progress + 1, q.maxProgress);
            return { ...q, progress: nextProg, completed: nextProg >= q.maxProgress };
          }
          return q;
        })
      );

      advanceDynamicQuestsByEvidence(['meal_logs'], 1);

      void awardVerifiedSkillActivityInternal({
        activityType: 'recovery_habit',
        idempotencyKey: `meal:${savedMeal.id}`,
        sourceType: 'nutrition_log',
        sourceId: savedMeal.id,
        metadata: { subAction: 'meal' },
      });
    }

    return {
      success: true,
      deduplicated,
      dailyCapReached,
      rewards: {
        playerXp,
        gold,
        aetherPoints,
      },
    };
  };

  const deleteMeal = async (mealId: string): Promise<{ success: boolean; error?: string }> => {
    if (!user) return { success: false, error: 'Authentication required.' };
    sound.playClick();
    const res = await deleteNutritionMealServer(mealId, user.id);
    if (!res.ok) {
      return { success: false, error: res.error || 'Could not remove meal.' };
    }
    setMeals(prev => prev.filter(m => m.id !== mealId));
    return { success: true };
  };

  const addWaterGlass = async (): Promise<{ success: boolean; error?: string }> => {
    if (!requireSignInToSave()) return { success: false, error: 'Sign in to save your hydration progress.' };
    sound.playClick();
    const tz = user.timezone || getUserTimezone();
    const res = await logWaterGlassServer(user.id, tz);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not log water glass.' };
    }
    if (isSupabaseConfigured() && !res.data?.profile) {
      return {
        success: false,
        error: 'Could not persist hydration reward to database. Please try again.',
      };
    }
    if (typeof res.data?.glassesCount === 'number') {
      setWaterGlasses(res.data.glassesCount);
    }
    if (res.data?.goalNewlyClaimed) {
      sound.playVictory();
      setBuffs(buffList =>
        buffList.map(b => (b.id === 'buff-4' ? { ...b, active: true, usesRemaining: 2 } : b))
      );
      if (!res.data.profile) {
        applyCentralRewardGrant('Daily Hydration Goal (8/8)', 25, 15);
      }
      const todayKey = getPeriodKeyForFrequency('daily', tz);
      void awardVerifiedSkillActivityInternal({
        activityType: 'recovery_habit',
        idempotencyKey: `water_goal:${todayKey}`,
        sourceType: 'hydration_goal',
        sourceId: todayKey,
        metadata: { subAction: 'hydration_goal' },
      });
    }
    if (res.data?.profile) syncProfileWithCelebration(res.data.profile);
    advanceDynamicQuestsByEvidence(['water_glasses'], 1);
    return { success: true };
  };

  const resetWaterGlasses = async (): Promise<{ success: boolean; error?: string }> => {
    if (!user) return { success: false, error: 'Please sign in to reset hydration.' };
    sound.playClick();
    const tz = user.timezone || getUserTimezone();
    const res = await resetWaterDailyServer(user.id, tz);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not reset hydration.' };
    }
    setWaterGlasses(0);
    return { success: true };
  };

  // Boss Weakness Discovery
  const discoverBossWeakness = (kingdomId: string) => {
    if (!unifiedBackendReady) return;
    sound.playQuestComplete();
    discoverBossWeaknessServer(kingdomId).then(res => {
      if (res.ok && res.data?.success) {
        setKingdoms(prev =>
          prev.map(k => {
            if (k.id === kingdomId && k.boss.weakness) {
              return {
                ...k,
                boss: {
                  ...k.boss,
                  weakness: {
                    ...k.boss.weakness,
                    discovered: true,
                  },
                },
              };
            }
            return k;
          })
        );
      }
    });
  };

  // Start Server-Authoritative Boss Encounter
  const startBossBattle = async (kingdomId: string) => {
    if (!unifiedBackendReady) {
      return {
        success: false,
        playerHp: 220 + stats.level * 15,
        playerStamina: 100,
        turnCount: 1,
        telegraphActive: false,
        error: 'Unable to connect to realm services right now. Please try again shortly.',
      };
    }

    const res = await startBossEncounterServer(kingdomId);
    if (!res.ok || res.data?.success === false) {
      return {
        success: false,
        playerHp: 220 + stats.level * 15,
        playerStamina: 100,
        turnCount: 1,
        telegraphActive: false,
        error: res.data?.error || res.error || 'Could not start boss encounter.',
      };
    }

    const enc = res.data.encounter;
    setKingdoms(kList =>
      kList.map(k =>
        k.id === kingdomId
          ? { ...k, boss: { ...k.boss, health: enc?.boss_hp ?? k.boss.maxHealth, defeated: false } }
          : k
      )
    );

    if (kingdomId === 'kingdom-forest') {
      setQuests(qList =>
        qList.map(q => (q.id === 'q-6' ? { ...q, progress: 1, completed: true } : q))
      );
    }

    return {
      success: true,
      playerHp: enc?.player_hp ?? (220 + stats.level * 15),
      playerStamina: enc?.player_stamina ?? 100,
      turnCount: enc?.turn_count ?? 1,
      telegraphActive: Boolean(enc?.telegraph_active),
    };
  };

  // Server-Authoritative Boss Combat Engine
  const attackBoss = async (
    kingdomId: string,
    attackType: 'standard' | 'power' | 'special' | 'attack' | 'ability' | 'defend' | 'dodge',
    abilityId?: string
  ) => {
    if (!unifiedBackendReady) {
      return {
        playerDamage: 0,
        bossDamage: 0,
        isCrit: false,
        isWeaknessHit: false,
        isDefended: false,
        isDodged: false,
        bossDefeated: false,
        playerDefeated: false,
        combatLog: 'Unable to connect to realm services right now. Please try again shortly.',
        error: 'Unable to connect to realm services right now. Please try again shortly.',
      };
    }

    const normalizedAction: 'attack' | 'ability' | 'defend' | 'dodge' =
      attackType === 'ability'
        ? 'ability'
        : attackType === 'defend'
        ? 'defend'
        : attackType === 'dodge'
        ? 'dodge'
        : 'attack';

    const res = await bossCombatTurnServer(kingdomId, normalizedAction, abilityId);
    if (!res.ok || res.data?.success === false) {
      const msg = res.data?.error || res.error || 'Combat turn failed.';
      return {
        playerDamage: 0,
        bossDamage: 0,
        isCrit: false,
        isWeaknessHit: false,
        isDefended: false,
        isDodged: false,
        bossDefeated: false,
        playerDefeated: false,
        combatLog: msg,
        error: msg,
      };
    }

    const turn = res.data;
    const enc = turn.encounter;

    if (turn.bossDefeated) {
      sound.playVictory();
      confetti({
        particleCount: 110,
        spread: 85,
        origin: { y: 0.5 },
        colors: ['#FFB547', '#A3FF12', '#00E5FF', '#F5F7FA'],
      });

      const vic = await completeBossVictoryServer(kingdomId);
      if (vic.ok && vic.data?.success) {
        if (vic.data.profile) syncProfileWithCelebration(vic.data.profile);
        const kIndex = kingdoms.findIndex(k => k.id === kingdomId);
        setKingdoms(kList =>
          kList.map((k, idx) => {
            if (k.id === kingdomId) {
              return { ...k, cleared: true, boss: { ...k.boss, health: 0, defeated: true } };
            }
            if (vic.data.firstClear && idx === kIndex + 1) {
              return { ...k, unlocked: true };
            }
            return k;
          })
        );
        setAchievements(achList =>
          achList.map(a => {
            if (a.id === 'ach-4') return { ...a, progress: 1, unlocked: true };
            if (a.id === 'ach-6' && vic.data.firstClear) {
              const nextProg = Math.min(a.progress + 1, 5);
              return { ...a, progress: nextProg, unlocked: nextProg >= 5 };
            }
            return a;
          })
        );
      }
    } else {
      setKingdoms(kList =>
        kList.map(k =>
          k.id === kingdomId
            ? {
                ...k,
                boss: {
                  ...k.boss,
                  health: typeof enc?.boss_hp === 'number' ? enc.boss_hp : k.boss.health,
                  weakness: {
                    ...k.boss.weakness,
                    discovered: Boolean(enc?.weakness_discovered) || k.boss.weakness.discovered,
                  },
                },
              }
            : k
        )
      );
    }

    return {
      playerDamage: Number(turn.playerDamage || 0),
      bossDamage: Number(turn.bossDamage || 0),
      isCrit: Boolean(turn.isCrit),
      isWeaknessHit: Boolean(turn.isWeaknessHit),
      isDefended: Boolean(turn.isDefended),
      isDodged: Boolean(turn.isDodged),
      bossDefeated: Boolean(turn.bossDefeated),
      playerDefeated: Boolean(turn.playerDefeated),
      combatLog: String(turn.combatLog || ''),
      newPhase: typeof turn.newPhase === 'number' ? turn.newPhase : undefined,
      playerHp: typeof enc?.player_hp === 'number' ? enc.player_hp : undefined,
      playerStamina: typeof enc?.player_stamina === 'number' ? enc.player_stamina : undefined,
      turnCount: typeof enc?.turn_count === 'number' ? enc.turn_count : undefined,
      telegraphActive: Boolean(enc?.telegraph_active),
    };
  };

  const resetBossBattle = (kingdomId: string) => {
    if (!unifiedBackendReady) return;
    sound.playClick();
    resetBossEncounterServer(kingdomId).then(res => {
      if (res.ok && res.data?.success) {
        setKingdoms(kList =>
          kList.map(k =>
            k.id === kingdomId
              ? { ...k, boss: { ...k.boss, health: k.boss.maxHealth, defeated: false } }
              : k
          )
        );
      }
    });
  };

  // --- LEVEL-BASED 2D ARCADE DUNGEONS ---
  const refreshDungeonState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setDungeonLoading(true);
    try {
      const res = await fetchDungeonStateServer(uid);
      if (res.ok && res.data?.success !== false) {
        setDungeonState(res.data as DungeonStatePayload);
      }
    } finally {
      setDungeonLoading(false);
    }
  };

  const equipDungeonLoadout = async (params: { weaponId?: string; armorId?: string }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await equipDungeonLoadoutServer({ userId: uid, ...params });
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.error || res.data?.error || 'Could not equip gear.' };
    }
    const nextState = res.data as DungeonStatePayload;
    setDungeonState(nextState);
    sound.playClick();
    return { success: true, state: nextState };
  };

  const startDungeonBattle = async (targetLevel?: number, difficulty?: DungeonDifficultyTier) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    setDungeonLoading(true);
    try {
      const res = await startDungeonBattleServer({
        userId: uid,
        targetLevel,
        difficulty,
        playerLevel: stats.level,
        resilience: rpgAttributes.resilience,
        vitality: rpgAttributes.vitality,
      });
      if (!res.ok || res.data?.success === false) {
        return { success: false, error: res.error || res.data?.error || 'Could not start Dungeon battle.' };
      }
      const nextState = res.data as DungeonStatePayload;
      setDungeonState(nextState);
      setQuests(qList =>
        qList.map(q => (q.id === 'q-6' ? { ...q, progress: 1, completed: true } : q))
      );
      if (isSupabaseConfigured()) {
        void syncDungeonProgressToSupabaseServer({
          eventKey: `dungeon_entry:q6:${uid}`,
          eventType: 'entry',
          dungeonLevel: nextState.dungeonLevel,
          totalWins: nextState.totalWins,
          highestCleared: nextState.highestClearedLevel,
          label: 'Dungeon Battle Entered',
        });
      }
      sound.playClick();
      return { success: true, state: nextState };
    } finally {
      setDungeonLoading(false);
    }
  };

  const clearDungeonRoom = async (params: {
    encounterId: string;
    roomIndex: number;
    defeatedEnemyIds: string[];
    remainingHp: number;
    damageDealt: number;
  }): Promise<ShadowRoomClearResult> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) {
      return {
        success: false,
        encounterCompleted: false,
        roomIndex: params.roomIndex,
        error: 'Authentication required.',
      };
    }
    const res = await clearDungeonRoomServer({ userId: uid, ...params });
    if (!res.ok || res.data?.success === false) {
      return {
        success: false,
        encounterCompleted: false,
        roomIndex: params.roomIndex,
        error: res.data?.error || res.error || 'Could not verify room completion.',
      };
    }

    const d = res.data;
    const nextState: DungeonStatePayload = {
      dungeonLevel: d.dungeonLevel,
      highestClearedLevel: d.highestClearedLevel,
      maxSelectableLevel: d.maxSelectableLevel,
      totalWins: d.totalWins,
      totalEnemiesDefeated: d.totalEnemiesDefeated,
      totalBossesDefeated: d.totalBossesDefeated,
      dailyCompletionsToday: d.dailyCompletionsToday,
      dailyCompletionLimit: d.dailyCompletionLimit,
      dailyRemaining: d.dailyRemaining,
      dailyDateKey: d.dailyDateKey,
      playerStrength: d.playerStrength,
      requiredStrength: d.requiredStrength,
      difficultyTier: d.difficultyTier,
      equippedWeaponId: d.equippedWeaponId,
      equippedArmorId: d.equippedArmorId,
      unlockedWeaponIds: d.unlockedWeaponIds,
      unlockedArmorIds: d.unlockedArmorIds,
      bossSpec: d.bossSpec,
      bossTiers: d.bossTiers,
      activeEncounter: d.activeEncounter,
    };
    setDungeonState(nextState);

    if (d.encounterCompleted && d.rewards) {
      const xpGain = Number(d.rewards.xp ?? 0);
      const goldGain = Number(d.rewards.gold ?? 0);
      const clearedLv = Number(d.activeEncounter?.level ?? d.highestClearedLevel ?? 1);
      const bossLabel = `Dungeon Lv.${clearedLv}: ${d.activeEncounter?.bossName || 'Boss'}`;

      if (isSupabaseConfigured()) {
        const encKey = String(
          d.activeEncounter?.encounterId ||
            params.encounterId ||
            `lv${clearedLv}_w${Number(d.totalWins || 1)}`
        );
        const syncRes = await syncDungeonProgressToSupabaseServer({
          eventKey: `dungeon_win:${encKey}`,
          eventType: 'victory',
          dungeonLevel: clearedLv,
          totalWins: Number(d.totalWins || 1),
          highestCleared: Number(d.highestClearedLevel || clearedLv),
          xpAwarded: xpGain,
          goldAwarded: goldGain,
          label: bossLabel,
        });
        if (!syncRes.ok || !syncRes.data?.profile) {
          return {
            success: false,
            encounterCompleted: false,
            roomIndex: params.roomIndex,
            error:
              syncRes.error ||
              syncRes.data?.error ||
              'Could not persist dungeon rewards to database. Please retry.',
          };
        }
        syncProfileWithCelebration(syncRes.data.profile);
        const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setTransactions(prev => [
          ...(xpGain > 0
            ? [{ id: `tx-dxp-${Date.now()}`, type: 'PLAYER_XP' as const, source: bossLabel, amount: xpGain, timestamp: nowTime }]
            : []),
          ...(goldGain > 0
            ? [{ id: `tx-dg-${Date.now() + 2}`, type: 'GOLD' as const, source: bossLabel, amount: goldGain, timestamp: nowTime }]
            : []),
          ...prev.slice(0, 46),
        ]);
      } else {
        applyCentralRewardGrant(bossLabel, xpGain, goldGain);
        setStats(prev => ({
          ...prev,
          totalBossesDefeated: prev.totalBossesDefeated + 1,
        }));
      }

      sound.playVictory();
      confetti({
        particleCount: 120,
        spread: 90,
        origin: { y: 0.5 },
        colors: ['#FFB547', '#FF3CAC', '#00E5FF'],
      });
      setAchievements(achList =>
        achList.map(a => {
          if (a.id === 'ach-4') return { ...a, progress: 1, unlocked: true };
          if (a.id === 'ach-6') {
            const nextProg = Math.min(Math.max(a.progress + 1, Number(d.totalWins || 1)), 5);
            return { ...a, progress: nextProg, unlocked: nextProg >= 5 };
          }
          return a;
        })
      );
    }

    return {
      success: true,
      encounterCompleted: Boolean(d.encounterCompleted),
      roomIndex: Number(d.roomIndex ?? params.roomIndex),
      nextRoomIndex: typeof d.nextRoomIndex === 'number' ? d.nextRoomIndex : undefined,
      rewards: d.rewards,
      state: nextState,
    };
  };

  const saveDungeonProgress = async (params: {
    encounterId: string;
    bossHp?: number;
    playerHp?: number;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await saveDungeonProgressServer({ userId: uid, ...params });
    if (res.ok && res.data?.success !== false) {
      setDungeonState(prev => {
        if (!prev?.activeEncounter || prev.activeEncounter.encounterId !== params.encounterId) {
          return prev;
        }
        return {
          ...prev,
          activeEncounter: {
            ...prev.activeEncounter,
            bossHp: typeof res.data.bossHp === 'number' ? res.data.bossHp : prev.activeEncounter.bossHp,
            playerHp: typeof res.data.playerHp === 'number' ? res.data.playerHp : prev.activeEncounter.playerHp,
          },
        };
      });
    }
  };

  const failDungeonEncounter = async (encounterId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await failDungeonEncounterServer({ userId: uid, encounterId });
    if (res.ok && res.data?.success !== false) {
      setDungeonState(res.data as DungeonStatePayload);
    }
  };

  const playDungeonTurn = async (action: DungeonCombatAction): Promise<DungeonTurnOutcome> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) {
      return {
        success: false,
        playerDamage: 0,
        bossDamage: 0,
        isCrit: false,
        isDefended: false,
        isCountered: false,
        bossDefeated: false,
        playerDefeated: false,
        combatLog: 'Please sign in to fight.',
        error: 'Authentication required.',
      };
    }
    const res = await playDungeonTurnServer({
      userId: uid,
      action,
      attributes: {
        strength: rpgAttributes.strength,
        agility: rpgAttributes.agility,
        resilience: rpgAttributes.resilience,
        level: stats.level,
      },
    });
    if (!res.ok || res.data?.success === false) {
      const msg = res.data?.error || res.error || 'Combat turn failed.';
      return {
        success: false,
        playerDamage: 0,
        bossDamage: 0,
        isCrit: false,
        isDefended: false,
        isCountered: false,
        bossDefeated: false,
        playerDefeated: false,
        combatLog: msg,
        error: msg,
      };
    }

    const d = res.data;
    setDungeonState(prev => ({
      dungeonLevel: d.dungeonLevel,
      highestClearedLevel: d.highestClearedLevel,
      maxSelectableLevel: d.maxSelectableLevel,
      totalWins: d.totalWins,
      totalEnemiesDefeated: d.totalEnemiesDefeated ?? prev?.totalEnemiesDefeated ?? 0,
      totalBossesDefeated: d.totalBossesDefeated ?? prev?.totalBossesDefeated ?? 0,
      equippedWeaponId: d.equippedWeaponId ?? prev?.equippedWeaponId ?? 'shadow_gauntlets',
      equippedArmorId: d.equippedArmorId ?? prev?.equippedArmorId ?? 'initiate_shroud',
      unlockedWeaponIds: d.unlockedWeaponIds ?? prev?.unlockedWeaponIds ?? ['shadow_gauntlets'],
      unlockedArmorIds: d.unlockedArmorIds ?? prev?.unlockedArmorIds ?? ['initiate_shroud'],
      bossSpec: d.bossSpec,
      bossTiers: d.bossTiers,
      activeEncounter: d.activeEncounter,
    }));

    if (d.bossDefeated) {
      sound.playVictory();
      confetti({
        particleCount: 110,
        spread: 85,
        origin: { y: 0.5 },
        colors: ['#FFB547', '#00E5FF', '#A3FF12'],
      });
      const xpGain = Number(d.rewards?.xp ?? 0);
      const goldGain = Number(d.rewards?.gold ?? 0);
      const clearedLv = Number(d.activeEncounter?.level ?? d.highestClearedLevel ?? 1);
      const bossLabel = `Dungeon Lv.${clearedLv}: ${d.activeEncounter?.bossName || 'Boss'}`;

      if (isSupabaseConfigured()) {
        const encKey = String(
          d.activeEncounter?.encounterId ||
            d.activeEncounter?.id ||
            `lv${clearedLv}_w${Number(d.totalWins || 1)}`
        );
        const syncRes = await syncDungeonProgressToSupabaseServer({
          eventKey: `dungeon_win:${encKey}`,
          eventType: 'victory',
          dungeonLevel: clearedLv,
          totalWins: Number(d.totalWins || 1),
          highestCleared: Number(d.highestClearedLevel || clearedLv),
          xpAwarded: xpGain,
          goldAwarded: goldGain,
          label: bossLabel,
        });
        if (!syncRes.ok || !syncRes.data?.profile) {
          return {
            success: false,
            playerDamage: Number(d.playerDamage || 0),
            bossDamage: Number(d.bossDamage || 0),
            isCrit: Boolean(d.isCrit),
            isDefended: Boolean(d.isDefended),
            isCountered: Boolean(d.isCountered),
            bossDefeated: false,
            playerDefeated: Boolean(d.playerDefeated),
            combatLog: syncRes.error || syncRes.data?.error || 'Could not persist dungeon rewards.',
            error: syncRes.error || syncRes.data?.error || 'Could not persist dungeon rewards.',
          };
        }
        syncProfileWithCelebration(syncRes.data.profile);
        const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setTransactions(prev => [
          ...(xpGain > 0 ? [{ id: `tx-dxp-${Date.now()}`, type: 'PLAYER_XP' as const, source: bossLabel, amount: xpGain, timestamp: nowTime }] : []),
          ...(goldGain > 0 ? [{ id: `tx-dg-${Date.now() + 2}`, type: 'GOLD' as const, source: bossLabel, amount: goldGain, timestamp: nowTime }] : []),
          ...prev.slice(0, 46),
        ]);
      } else {
        applyCentralRewardGrant(bossLabel, xpGain, goldGain);
        setStats(prev => ({
          ...prev,
          totalBossesDefeated: prev.totalBossesDefeated + 1,
        }));
      }
      setQuests(qList =>
        qList.map(q => (q.id === 'q-6' ? { ...q, progress: 1, completed: true } : q))
      );
      setAchievements(achList =>
        achList.map(a => {
          if (a.id === 'ach-4') return { ...a, progress: 1, unlocked: true };
          if (a.id === 'ach-6') {
            const nextProg = Math.min(Math.max(a.progress + 1, Number(d.totalWins || 1)), 5);
            return { ...a, progress: nextProg, unlocked: nextProg >= 5 };
          }
          return a;
        })
      );
    } else if (d.playerDefeated) {
      sound.playClick();
    } else if (d.isDefended) {
      sound.playBuffActivation();
    } else {
      sound.playClick();
    }

    return {
      success: true,
      actionUsed: d.actionUsed,
      playerDamage: Number(d.playerDamage || 0),
      bossDamage: Number(d.bossDamage || 0),
      isCrit: Boolean(d.isCrit),
      isDefended: Boolean(d.isDefended),
      isCountered: Boolean(d.isCountered),
      guardBroken: Boolean(d.guardBroken),
      bossBlocked: Boolean(d.bossBlocked),
      isSpecialAttack: Boolean(d.isSpecialAttack),
      bossGuardingNext: Boolean(d.bossGuardingNext),
      bossDefeated: Boolean(d.bossDefeated),
      playerDefeated: Boolean(d.playerDefeated),
      combatLog: String(d.combatLog || ''),
      rewards: d.rewards,
    };
  };

  const resetDungeonBattle = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    sound.playClick();
    const res = await resetDungeonBattleServer(uid);
    if (res.ok && res.data?.success !== false) {
      setDungeonState(res.data as DungeonStatePayload);
    }
  };

  // Achievement Claiming (Strictly Server-Authoritative & In-Flight Locked)
  const claimAchievement = async (
    achievementId: string
  ): Promise<{ success: boolean; error?: string; xpAwarded?: number; goldAwarded?: number }> => {
    const lockKey = `ach:${achievementId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Claim already in progress.' };
    }
    const a = achievements.find(item => item.id === achievementId);
    const isUnlocked = Boolean(a && (a.unlocked || a.progress >= a.maxProgress));
    if (!a || !isUnlocked || a.claimed) {
      return { success: false, error: 'Achievement is not eligible to claim.' };
    }
    if (!requireSignInToSave()) {
      return { success: false, error: 'Sign in to save and claim this achievement.' };
    }
    if (!unifiedBackendReady && !user?.id) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }

    claimingLocksRef.current.add(lockKey);
    try {
      const res = await claimAchievementServer(achievementId, user?.id);
      if (!res.ok || res.data?.success === false) {
        if (res.data?.alreadyClaimed) {
          setAchievements(prev => prev.map(item => (item.id === achievementId ? { ...item, unlocked: true, claimed: true } : item)));
        }
        return { success: false, error: res.data?.error || res.error || 'Unable to claim achievement reward right now.' };
      }

      const xpAwarded = Number(res.data?.rewards?.playerXpReward ?? a.rewardPlayerXp);
      const goldAwarded = Number(res.data?.rewards?.goldReward ?? 0);

      if (res.data?.profile) {
        syncProfileWithCelebration(res.data.profile);
      } else if (isSupabaseConfigured()) {
        return {
          success: false,
          error: 'Could not persist achievement XP to database. Please try again.',
        };
      } else if (res.data?.isFallbackLedger || res.data?.wallet) {
        const walletGold = typeof res.data?.wallet?.goldBalance === 'number' ? res.data.wallet.goldBalance : undefined;
        setStats(prev => {
          const prog = applyPlayerXpProgression(
            prev.level,
            prev.playerXP,
            prev.playerXPNextLevel,
            xpAwarded
          );
          return reconcileLoadedStatsProgression({
            ...prev,
            level: prog.level,
            playerXP: prog.playerXP,
            playerXPNextLevel: prog.playerXPNextLevel,
            totalXP: computeTotalXp(prog.level, prog.playerXP, prev.totalXP),
            gold: walletGold ?? prev.gold + goldAwarded,
          });
        });
      }
      sound.playVictory();
      if (res.data?.wallet) {
        setWalletState(res.data.wallet);
      }
      confetti({
        particleCount: 60,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#FF3CAC', '#00E5FF', '#A3FF12', '#FFB547'],
      });
      pushCyberToast({
        title: a.name,
        message: a.description || 'Achievement unlocked and credited to your profile!',
        rarity: xpAwarded >= 250 ? 'legendary' : xpAwarded >= 140 ? 'epic' : 'rare',
        xpAmount: xpAwarded,
        goldAmount: goldAwarded,
        badgeText: 'Achievement Unlocked',
        navigateTab: 'progression',
        durationMs: 5200,
      });
      setAchievements(prev => prev.map(item => (item.id === achievementId ? { ...item, progress: item.maxProgress, unlocked: true, claimed: true } : item)));
      setTransactions(prev => [
        {
          id: 'tx-ach-' + Date.now(),
          type: 'PLAYER_XP',
          source: `Achievement: ${a.name}`,
          amount: xpAwarded,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev.slice(0, 49),
      ]);
      void syncVerifiedIdentitySnapshot();
      return { success: true, xpAwarded, goldAwarded };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  const openPublicProfile = (userId: string) => {
    if (!userId) return;
    sound.playClick();
    setSelectedPublicProfileId(userId);
  };

  const closePublicProfile = () => {
    setSelectedPublicProfileId(null);
  };

  const getPublicPlayerProfile = async (
    userId: string
  ): Promise<{ success: boolean; data?: PublicPlayerProfile; error?: string }> => {
    if (!unifiedBackendReady) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const [res, overlay] = await Promise.all([
      getPublicPlayerProfileServer(userId),
      fetchServerFilteredPublicProfile({ targetUserId: userId, viewerId: user?.id }),
    ]);
    if (!res.ok || !res.data) {
      if (overlay.ok && overlay.profile) {
        return {
          success: true,
          data: {
            accessible: Boolean(overlay.profile.accessible),
            restrictedReason: overlay.profile.restrictedReason,
            blocked: Boolean(overlay.profile.blocked),
            blockedByMe: Boolean(overlay.profile.blockedByMe),
            player: overlay.profile,
          },
        };
      }
      return { success: false, error: res.error || 'Could not load player profile.' };
    }
    if (overlay.ok && overlay.profile && res.data.player) {
      const ov = overlay.profile;
      const basePlayer = res.data.player;
      return {
        success: true,
        data: {
          ...res.data,
          accessible: ov.accessible ?? res.data.accessible,
          restrictedReason: ov.restrictedReason ?? res.data.restrictedReason,
          player: {
            ...basePlayer,
            presenceStatus: ov.presenceStatus ?? basePlayer.presenceStatus,
            lastActiveAt: ov.lastActiveAt ?? basePlayer.lastActiveAt,
            hiddenFields: ov.hiddenFields ?? basePlayer.hiddenFields,
            achievements: ov.achievements === null ? [] : basePlayer.achievements,
            workoutHistory: ov.recentWorkouts === null ? [] : basePlayer.workoutHistory,
            personalRecords: ov.personalRecords === null ? [] : basePlayer.personalRecords,
            bio: ov.bio === null ? '' : basePlayer.bio,
          },
        },
      };
    }
    return { success: true, data: res.data };
  };

  const refreshSocialState = async () => {
    if (!user || !unifiedBackendReady) return;
    await refreshSocialAndShopData(user.id);
  };

  // Real Multi-Scope Leaderboard (Global / Weekly / Monthly / Friends / Guild)
  const fetchLeaderboard = async (
    scope: LeaderboardScope
  ): Promise<{ entries: LeaderboardEntry[]; isLiveBackend: boolean }> => {
    if (unifiedBackendReady) {
      const res = await fetchLeaderboardServer(scope, 50, 0);
      if (res.ok && res.data) {
        return { entries: res.data, isLiveBackend: true };
      }
    }

    const fallbackSelf: LeaderboardEntry = {
      rank: 1,
      userId: user?.id || 'self',
      name: user?.username || 'AetherKnight',
      avatar: getRpgAvatarForClass(user?.characterClass),
      characterClass: user?.characterClass || 'Warrior',
      level: stats.level,
      aetherRank: stats.aetherRank,
      streak: stats.currentStreak,
      score:
        computeTotalXp(stats.level, stats.playerXP, stats.totalXP) +
        stats.currentStreak * 25,
      isCurrent: true,
    };
    return { entries: [fallbackSelf], isLiveBackend: false };
  };

  // Social & Guild Chat
  const sendChatMessage = async (
    channel: 'guild' | 'general' | 'whisper',
    text: string,
    recipientId?: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!text.trim()) return { success: false, error: 'Message cannot be empty.' };
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    sound.playClick();

    const myGuild = guilds.find(g => g.isMember);
    const res = await sendChatMessageServer(
      channel,
      text.trim(),
      channel === 'guild' ? myGuild?.id ?? null : null,
      channel === 'whisper' ? recipientId ?? null : null
    );
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Failed to send message.' };
    }
    const refreshed = await fetchChatMessagesServer(user.id);
    if (refreshed.ok && refreshed.data) {
      setChatMessages(refreshed.data);
    }
    advanceDynamicQuestsByEvidence(['friend_interaction'], 1);
    return { success: true };
  };

  const reportChatMessage = async (messageId: string) => {
    if (unifiedBackendReady) {
      await reportChatMessageServer(messageId);
    }
  };

  const toggleGuildMembership = async (guildId: string): Promise<{ success: boolean; error?: string }> => {
    sound.playClick();
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const targetGuild = guilds.find(g => g.id === guildId);
    if (!targetGuild) return { success: false, error: 'Guild not found.' };

    const res = targetGuild.isMember
      ? await leaveGuildServer()
      : await joinGuildServer(guildId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not update guild membership.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const leaveGuild = async (): Promise<{ success: boolean; error?: string }> => {
    sound.playClick();
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await leaveGuildServer();
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not leave guild.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const createGuild = async (params: {
    name: string;
    tag: string;
    description: string;
    emblem?: string;
    isPublic?: boolean;
    minLevel?: number;
  }): Promise<{ success: boolean; error?: string }> => {
    sound.playClick();
    const cleanName = params.name.trim();
    const cleanTag = params.tag.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanName.length < 3 || cleanTag.length < 2) {
      return { success: false, error: 'Guild name (min 3 chars) and tag (2–4 alphanumeric chars) are required.' };
    }
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await createGuildServer({
      name: cleanName,
      tag: cleanTag,
      description: params.description.trim(),
      emblem: params.emblem || 'Shield',
      isPublic: params.isPublic ?? true,
      minLevel: params.minLevel ?? 1,
    });
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Failed to create guild.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const getGuildDetails = async (
    guildId: string
  ): Promise<{ success: boolean; data?: GuildDetailsData; error?: string }> => {
    if (!unifiedBackendReady) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await getGuildDetailsServer(guildId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not load guild details.' };
    }
    return { success: true, data: res.data };
  };

  const requestJoinGuild = async (guildId: string, message = ''): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await requestJoinGuildServer(guildId, message);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not send join request.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const respondGuildRequest = async (requestId: string, accept: boolean): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await respondGuildRequestServer(requestId, accept);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not process join request.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const inviteToGuild = async (guildId: string, targetUserId: string): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await inviteToGuildServer(guildId, targetUserId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not send guild invite.' };
    }
    return { success: true };
  };

  const respondGuildInvite = async (inviteId: string, accept: boolean): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await respondGuildInviteServer(inviteId, accept);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not respond to guild invite.' };
    }
    const [guildsRes, invitesRes, notifRes] = await Promise.all([
      fetchGuildsServer(user.id),
      listMyGuildInvitesServer(),
      fetchNotificationsServer(user.id),
    ]);
    if (guildsRes.ok && guildsRes.data) setGuilds(guildsRes.data);
    if (invitesRes.ok && invitesRes.data) setGuildInvites(invitesRes.data);
    if (notifRes.ok && notifRes.data) setNotifications(notifRes.data);
    return { success: true };
  };

  const disbandGuild = async (guildId: string): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await disbandGuildServer(guildId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not disband guild.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const updateGuildDetails = async (params: {
    guildId: string;
    description?: string | null;
    weeklyQuestName?: string | null;
    isPublic?: boolean | null;
    minLevel?: number | null;
    emblem?: string | null;
  }): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await updateGuildDetailsServer(params);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not update guild settings.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const manageGuildMember = async (
    guildId: string,
    targetUserId: string,
    action: 'promote' | 'demote' | 'kick' | 'transfer_leader'
  ): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await manageGuildMemberServer(guildId, targetUserId, action);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not update guild member.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const createGuildChallenge = async (params: {
    guildId: string;
    title: string;
    targetValue: number;
    rewardGold?: number;
    rewardPlayerXp?: number;
  }): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await createGuildChallengeServer(params);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not create guild challenge.' };
    }
    const refreshed = await fetchGuildsServer(user.id);
    if (refreshed.ok && refreshed.data) setGuilds(refreshed.data);
    return { success: true };
  };

  const searchChampions = async (query = '', limit = 40, offset = 0): Promise<ChampionSummary[]> => {
    if (!unifiedBackendReady) return [];
    const res = await searchChampionsServer(query, limit, offset);
    if (!res.ok || !res.data) return [];
    if (!user?.id) return res.data;
    const filtered = await enforceDirectoryPrivacyServer(user.id, res.data);
    void queryPresencesBatch(filtered.map(c => c.id));
    return filtered;
  };

  const sendFriendRequest = async (targetUserId: string): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await sendFriendRequestServer(targetUserId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not send friend request.' };
    }
    const refreshed = await fetchFriendshipsServer(user.id);
    if (refreshed.ok && refreshed.data) setFriends(refreshed.data);
    advanceDynamicQuestsByEvidence(['friend_interaction'], 1);
    return { success: true };
  };

  const cancelFriendRequest = async (friendshipId: string): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await cancelFriendRequestServer(friendshipId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not cancel friend request.' };
    }
    const refreshed = await fetchFriendshipsServer(user.id);
    if (refreshed.ok && refreshed.data) setFriends(refreshed.data);
    return { success: true };
  };

  const respondFriendRequest = async (friendshipId: string, accept: boolean) => {
    if (!unifiedBackendReady || !user) return;
    await respondFriendRequestServer(friendshipId, accept);
    const [friendsRes, notifRes] = await Promise.all([
      fetchFriendshipsServer(user.id),
      fetchNotificationsServer(user.id),
    ]);
    if (friendsRes.ok && friendsRes.data) setFriends(friendsRes.data);
    if (notifRes.ok && notifRes.data) setNotifications(notifRes.data);
  };

  const removeFriend = async (friendshipId: string) => {
    if (!unifiedBackendReady || !user) return;
    const removed = friends.find(f => f.friendshipId === friendshipId);
    await removeFriendServer(friendshipId);
    if (removed?.champion?.id) {
      await resetFriendshipOnRemovalServer(user.id, removed.champion.id);
      setFriendshipLevels(prev => prev.filter(fr => fr.friendId !== removed.champion.id));
    }
    const refreshed = await fetchFriendshipsServer(user.id);
    if (refreshed.ok && refreshed.data) setFriends(refreshed.data);
  };

  const blockUser = async (targetUserId: string): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await blockUserServer(targetUserId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not block user.' };
    }
    const [friendsRes, blocksRes] = await Promise.all([
      fetchFriendshipsServer(user.id),
      listBlockedUsersServer(),
    ]);
    if (friendsRes.ok && friendsRes.data) setFriends(friendsRes.data);
    if (blocksRes.ok && blocksRes.data) setBlockedUsers(blocksRes.data);
    return { success: true };
  };

  const unblockUser = async (targetUserId: string): Promise<{ success: boolean; error?: string }> => {
    if (!unifiedBackendReady || !user) {
      return { success: false, error: 'Unable to connect to realm services right now. Please try again shortly.' };
    }
    const res = await unblockUserServer(targetUserId);
    if (!res.ok || res.data?.success === false) {
      return { success: false, error: res.data?.error || res.error || 'Could not unblock user.' };
    }
    const blocksRes = await listBlockedUsersServer();
    if (blocksRes.ok && blocksRes.data) setBlockedUsers(blocksRes.data);
    return { success: true };
  };

  const markNotificationRead = async (
    notificationId?: string,
    category: NotificationCategory | 'all' = 'all'
  ) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    const nowIso = new Date().toISOString();
    setNotifications(prev =>
      prev.map(n => {
        if (notificationId) {
          return n.id === notificationId ? { ...n, readAt: n.readAt || nowIso } : n;
        }
        if (category === 'all' || n.category === category) {
          return { ...n, readAt: n.readAt || nowIso };
        }
        return n;
      })
    );
    if (uid) {
      if (notificationId) {
        await markNotificationReadApiServer(uid, notificationId);
      } else {
        await markAllNotificationsReadApiServer(uid, category);
      }
    }
    if (unifiedBackendReady) {
      await markNotificationsReadServer(notificationId ?? null);
    }
    if (uid) {
      void refreshNotificationsState();
    }
  };

  const dismissNotification = async (notificationId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    const nowIso = new Date().toISOString();
    setNotifications(prev =>
      prev.filter(n => n.id !== notificationId).map(n => (n.id === notificationId ? { ...n, dismissedAt: nowIso } : n))
    );
    if (uid) {
      await dismissNotificationApiServer(uid, notificationId);
      void refreshNotificationsState();
    }
  };

  const navigateFromNotification = (notif: AppNotification) => {
    if (!notif.readAt) {
      void markNotificationRead(notif.id);
    }
    if (notif.actionSubTab) {
      setActiveTab(notif.actionSubTab);
      return;
    }
    if (notif.actionTab) {
      setActiveTab(notif.actionTab);
      return;
    }
    switch (notif.type) {
      case 'friend_request':
      case 'friend_accepted':
      case 'rival_invite':
      case 'rival_accepted':
        setActiveTab(notif.type.startsWith('rival') ? 'battle' : 'friends');
        break;
      case 'guild_invite':
        setActiveTab('guilds');
        break;
      case 'weekly_boss_defeated':
      case 'boss_update':
        setActiveTab('boss-battles');
        break;
      case 'community_milestone':
        setActiveTab('events');
        break;
      case 'season_milestone':
        setActiveTab('seasons');
        break;
      case 'skill_level_up':
        setActiveTab('skill-tree');
        break;
      case 'title_unlocked':
      case 'badge_unlocked':
        setActiveTab('character');
        break;
      case 'museum_personal_best':
        setActiveTab('museum');
        break;
      default:
        setActiveTab('notifications');
        break;
    }
  };

  const unreadNotificationsCount = notifications.filter(n => !n.readAt && !n.dismissedAt).length;

  // Sound Engine Toggle
  const toggleSound = () => {
    setStats(prev => {
      const nextSound = !prev.soundEnabled;
      sound.setMuted(!nextSound);
      if (nextSound) sound.playClick();
      return { ...prev, soundEnabled: nextSound };
    });
  };

  // Supabase Authentication Methods (with Local Realm Express fallback when Supabase env vars are absent)
  const loginWithSupabase = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    const supabase = getSupabase();
    if (!supabase) {
      const normalizedEmail = email.trim().toLowerCase();
      const accounts = readLocalAccounts();
      const found = accounts.find(a => a.email === normalizedEmail);
      if (!found || found.password !== password) {
        return {
          success: false,
          error: 'Invalid realm email or password. Create an account if you have not enlisted yet.',
        };
      }
      localStorage.setItem(LOCAL_ACTIVE_SESSION_KEY, found.id);
      sound.playVictory();
      setAuthError(null);
      setAuthCallbackError(null);
      await loadLocalRealmSessionData(found.user);
      setActiveTabState('dashboard');
      setProgressionSubTabState('quests');
      setQuestHubSubTabState('board');
      setCharacterSubTabState('overview');
      setSocialSubTabState('leaderboard');
      setShowAuthModalState(false);
      return { success: true };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      if (data.user && data.session) {
        sound.playVictory();
        setAuthError(null);
        setAuthCallbackError(null);
        await loadUserCloudData(data.user);
        setActiveTabState('dashboard');
        setProgressionSubTabState('quests');
        setQuestHubSubTabState('board');
        setCharacterSubTabState('overview');
        setSocialSubTabState('leaderboard');
        if (window.location.pathname !== '/') {
          window.history.replaceState(null, '', '/');
        }
        setShowAuthModalState(false);
        return { success: true };
      }
      return { success: false, error: 'User session could not be established.' };
    } catch (e: any) {
      return { success: false, error: e.message || 'Login failed' };
    }
  };

  const loginWithGoogleWithSupabase = async (): Promise<{ success: boolean; error?: string }> => {
    const supabase = getSupabase();
    if (!supabase) {
      return {
        success: false,
        error: 'Account services are temporarily unavailable. Please try again later.',
      };
    }

    try {
      setAuthError(null);
      setAuthCallbackError(null);
      const redirectTo = getOAuthRedirectUrl();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Google sign-in failed to initialize.' };
    }
  };

  const registerWithSupabase = async ({
    email,
    password,
    username,
  }: {
    email: string;
    password: string;
    username: string;
  }): Promise<{ success: boolean; requiresEmailConfirmation?: boolean; error?: string }> => {
    const supabase = getSupabase();
    if (!supabase) {
      const normalizedEmail = email.trim().toLowerCase();
      const cleanName = username.trim();
      const accounts = readLocalAccounts();
      if (accounts.some(a => a.email === normalizedEmail)) {
        return { success: false, error: 'An account with this email already exists in the local realm.' };
      }
      const userId = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const newUser: UserAccount = {
        id: userId,
        username: cleanName,
        characterName: cleanName,
        email: normalizedEmail,
        avatar: characterWarriorAvatarImg,
        characterClass: 'Warrior',
        bio: '',
        profileVisibility: 'public',
        showAchievements: true,
        showEquipment: true,
        showStats: true,
        showGuild: true,
        preferredUnits: 'metric',
        activityLevel: 'moderate',
        preferredActivities: ['Walking', 'Home workouts'],
        experienceLevel: 'intermediate',
        dietaryPreference: 'vegetarian',
        foodAllergiesList: [],
        foodIntolerances: [],
        dislikedFoods: '',
        selectedHabits: ['h-1', 'h-2', 'h-3'],
        personalGoals: ['Build consistency'],
        notificationPreferences: {
          dailyReminders: true,
          weeklySummary: true,
          guildUpdates: true,
          questAlerts: true,
        },
        timezone: getUserTimezone(),
        leaderboardVisible: true,
        createdAt: new Date().toISOString(),
        isOnboarded: false,
        presenceStatus: 'online',
        autoAwayEnabled: true,
        autoAwayMinutes: 5,
      };
      accounts.push({ id: userId, email: normalizedEmail, password, user: newUser });
      writeLocalAccounts(accounts);
      localStorage.setItem(LOCAL_ACTIVE_SESSION_KEY, userId);
      sound.playVictory();
      setAuthError(null);
      setAuthCallbackError(null);
      await loadLocalRealmSessionData(newUser);
      setActiveTabState('dashboard');
      setProgressionSubTabState('quests');
      setQuestHubSubTabState('board');
      setCharacterSubTabState('overview');
      setSocialSubTabState('leaderboard');
      setShowAuthModalState(false);
      return { success: true };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: getOAuthRedirectUrl(),
          data: {
            username,
            avatar_url: characterWarriorAvatarImg,
          },
        },
      });

      if (error) {
        return { success: false, error: error.message };
      }

      if (data.user) {
        sound.playVictory();

        if (data.session) {
          setAuthError(null);
          setAuthCallbackError(null);
          await updateCloudProfile(data.user.id, { username });
          await loadUserCloudData(data.user);
          setActiveTabState('dashboard');
          setProgressionSubTabState('quests');
          setQuestHubSubTabState('board');
          setCharacterSubTabState('overview');
          setSocialSubTabState('leaderboard');
          if (window.location.pathname !== '/') {
            window.history.replaceState(null, '', '/');
          }
          setShowAuthModalState(false);
          return { success: true };
        } else {
          return { success: true, requiresEmailConfirmation: true };
        }
      }
      return { success: false, error: 'Registration could not be completed.' };
    } catch (e: any) {
      return { success: false, error: e.message || 'Registration failed' };
    }
  };

  const resetPasswordWithSupabase = async (email: string): Promise<{ success: boolean; error?: string }> => {
    const supabase = getSupabase();
    if (!supabase) {
      return { success: false, error: 'Account services are temporarily unavailable. Please try again later.' };
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: getOAuthRedirectUrl(),
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  };

  const logout = async () => {
    sound.playClick();
    const prevUid = activeSessionUserIdRef.current || user?.id;
    if (prevUid) {
      sendPresenceOfflineBeacon(prevUid);
      void setPresenceStatusServer({ userId: prevUid, disconnected: true });
    }
    if (presenceWsRef.current) {
      try {
        presenceWsRef.current.close();
      } catch {
        // ignore
      }
      presenceWsRef.current = null;
    }
    activeSessionUserIdRef.current = null;
    cloudHydratedRef.current = false;
    setAuthError(null);
    setAuthCallbackError(null);
    const supabase = getSupabase();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.warn('Supabase signOut error:', e);
      }
    } else {
      localStorage.removeItem(LOCAL_ACTIVE_SESSION_KEY);
    }
    setUser(null);
    setIsAuthenticated(false);
    resetPrivateGameState();
    setActiveTabState('dashboard');
    setProgressionSubTabState('quests');
    setQuestHubSubTabState('board');
    setCharacterSubTabState('overview');
    setSocialSubTabState('leaderboard');
    setAuthMode('login');
    setShowAuthModalState(false);
    setCloudStatus(isSupabaseConfigured() ? 'saved' : 'unconfigured');
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
  };

  const performMigration = async (): Promise<boolean> => {
    if (!user) return false;
    setCloudStatus('saving');
    try {
      if (unifiedBackendReady) {
        await saveClientPreferencesServer({
          soundEnabled: stats.soundEnabled,
          migratedAt: new Date().toISOString(),
        });
      }

      if (fitnessSessions.length > 0 && unifiedBackendReady) {
        for (const session of fitnessSessions.slice(0, 5)) {
          await logWorkoutServer({
            exerciseType: session.exerciseType,
            exerciseName: session.exerciseName,
            durationMinutes: session.durationMinutes,
            repetitions: session.repetitions,
            distanceKm: session.distanceKm,
            verifiedWithAetherVision: session.verifiedWithAetherVision,
            notes: session.notes,
          });
        }
      }
      if (meals.length > 0 && unifiedBackendReady) {
        for (const meal of meals.slice(0, 5)) {
          await logNutritionServer({
            mealType: meal.mealType,
            title: meal.title,
            foodItems: meal.foodItems,
            dietaryCategory: meal.dietaryCategory,
            balancedNotes: meal.balancedNotes,
          });
        }
      }

      localStorage.setItem('lifequest_migrated_to_cloud', 'true');
      setShowMigrationModal(false);
      setCloudStatus('saved');
      setLastSavedAt(new Date());
      return true;
    } catch (e) {
      console.error('Migration error:', e);
      setCloudStatus('error');
      return false;
    }
  };

  const skipMigration = () => {
    localStorage.setItem('lifequest_migrated_to_cloud', 'true');
    setShowMigrationModal(false);
  };

  const triggerManualCloudSave = async (): Promise<boolean> => {
    if (!isAuthenticated || !user || !isSupabaseConfigured()) return false;
    setCloudStatus('saving');
    const fullPayload: CloudFullGameState = {
      stats,
      habits,
      quests,
      buffs,
      kingdoms,
      waterGlasses,
      achievements,
      guilds,
      chatMessages,
      transactions,
      version: 1,
      savedAt: new Date().toISOString(),
    };
    const res = await saveCloudGameState(user.id, fullPayload);
    if (res.success) {
      setCloudStatus('saved');
      setLastSavedAt(new Date());
      return true;
    } else {
      setCloudStatus('error');
      return false;
    }
  };

  const updateUser = async (updates: Partial<UserAccount>): Promise<{ success: boolean; error?: string }> => {
    if (!isAuthenticated || !user) return { success: false, error: 'Not authenticated.' };
    sound.playClick();
    let mergedUpdates: Partial<UserAccount> = heroLocked
      ? { ...updates, characterClass: user.characterClass }
      : { ...updates };

    if (mergedUpdates.privacySettings) {
      const normalizedPrivacy = normalizeGranularPrivacySettings(mergedUpdates.privacySettings, user);
      const legacyDerived = deriveLegacyVisibilityFromGranular(normalizedPrivacy);
      mergedUpdates = {
        ...mergedUpdates,
        privacySettings: normalizedPrivacy,
        ...legacyDerived,
      };
      void syncMuseumPrivacyServer(
        user.id,
        legacyDerived.profileVisibility === 'public' && normalizedPrivacy.personalRecords === 'everyone'
      );
    }

    const updated: UserAccount = { ...user, ...mergedUpdates };
    setUser(updated);

    if (isSupabaseConfigured()) {
      const allergiesArr =
        updated.foodAllergiesList ??
        (updated.foodAllergies
          ? updated.foodAllergies.split(',').map(s => s.trim()).filter(Boolean)
          : []);
      const avatarUrlForCloud =
        mergedUpdates.avatar === ''
          ? null
          : extractCustomAvatarUrl(updated.avatar) ?? undefined;
      const res = await updateCloudProfile(updated.id, {
        username: updated.username,
        character_name: updated.characterName ?? updated.username,
        avatar_url: avatarUrlForCloud,
        character_class: updated.characterClass,
        preferred_units: updated.preferredUnits,
        age_years: updated.ageYears ?? null,
        age_group: updated.ageGroup ?? null,
        biological_sex: updated.biologicalSex ?? null,
        height: updated.height ? updated.height : null,
        weight: updated.weight ? updated.weight : null,
        activity_level: updated.activityLevel,
        preferred_fitness_activities: updated.preferredActivities,
        fitness_goals: updated.personalGoals,
        dietary_preference: updated.dietaryPreference,
        food_allergies: allergiesArr,
        food_intolerances: updated.foodIntolerances || [],
        disliked_foods: updated.dislikedFoods || '',
        notification_preferences: updated.notificationPreferences as any,
        timezone: updated.timezone || getUserTimezone(),
        is_onboarded: updated.isOnboarded,
        leaderboard_visible: updated.leaderboardVisible ?? true,
        bio: updated.bio ?? '',
        profile_visibility: updated.profileVisibility ?? 'public',
        show_achievements: updated.showAchievements ?? true,
        show_equipment: updated.showEquipment ?? true,
        show_stats: updated.showStats ?? true,
        show_guild: updated.showGuild ?? true,
      });
      if (updated.nitroProfile) {
        try {
          localStorage.setItem(
            `lifequest_nitro_profile_${updated.id}`,
            JSON.stringify(updated.nitroProfile)
          );
        } catch {
          // ignore localStorage quota errors
        }
      }
      if (unifiedBackendReady || updates.nitroProfile) {
        await saveClientPreferencesServer({
          soundEnabled: stats.soundEnabled,
          ageYears: updated.ageYears ?? null,
          ageGroup: updated.ageGroup ?? null,
          biologicalSex: updated.biologicalSex ?? null,
          privacySettings: updated.privacySettings,
          manualPresenceStatus: myManualPresenceRef.current,
          autoAwayEnabled: autoAwayEnabledRef.current,
          autoAwayMinutes: autoAwayMinutesRef.current,
          nitroProfile: updated.nitroProfile,
        });
      }
      if (!res.success) {
        return { success: false, error: res.error };
      }
    } else {
      const accounts = readLocalAccounts();
      const idx = accounts.findIndex(a => a.id === updated.id);
      if (idx >= 0) {
        accounts[idx] = { ...accounts[idx], user: updated };
        writeLocalAccounts(accounts);
      }
    }
    return { success: true };
  };

  const finishOnboarding = async (
    accountData: Partial<UserAccount>,
    options?: { soundEnabled?: boolean }
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAuthenticated || !user) return { success: false, error: 'Not authenticated.' };

    const soundChoice = typeof options?.soundEnabled === 'boolean' ? options.soundEnabled : stats.soundEnabled;
    if (typeof options?.soundEnabled === 'boolean') {
      sound.setMuted(!soundChoice);
      setStats(prev => ({ ...prev, soundEnabled: soundChoice }));
    }

    const updated: UserAccount = {
      ...user,
      ...accountData,
      characterName: accountData.characterName || accountData.username || user.characterName || user.username,
      timezone: accountData.timezone || user.timezone || getUserTimezone(),
      isOnboarded: true,
    };

    const allergiesArr =
      updated.foodAllergiesList ??
      (updated.foodAllergies
        ? updated.foodAllergies.split(',').map(s => s.trim()).filter(Boolean)
        : []);

    if (isSupabaseConfigured()) {
      const saveRes = await updateCloudProfile(updated.id, {
        username: updated.username,
        character_name: updated.characterName ?? updated.username,
        avatar_url: updated.avatar,
        character_class: updated.characterClass,
        preferred_units: updated.preferredUnits,
        age_years: updated.ageYears ?? null,
        age_group: updated.ageGroup ?? null,
        biological_sex: updated.biologicalSex ?? null,
        height: updated.height ? updated.height : null,
        weight: updated.weight ? updated.weight : null,
        activity_level: updated.activityLevel,
        preferred_fitness_activities: updated.preferredActivities || [],
        fitness_goals: updated.personalGoals || [],
        dietary_preference: updated.dietaryPreference,
        food_allergies: allergiesArr,
        food_intolerances: updated.foodIntolerances || [],
        disliked_foods: updated.dislikedFoods || '',
        notification_preferences: updated.notificationPreferences as any,
        timezone: updated.timezone,
        sound_enabled: soundChoice,
        is_onboarded: true,
        leaderboard_visible: updated.leaderboardVisible ?? true,
      });

      if (!saveRes.success) {
        return { success: false, error: saveRes.error || 'Could not save your character profile. Please try again.' };
      }

      if (updated.ageYears || updated.ageGroup || updated.biologicalSex) {
        void saveClientPreferencesServer({
          soundEnabled: soundChoice,
          ageYears: updated.ageYears ?? null,
          ageGroup: updated.ageGroup ?? null,
          biologicalSex: updated.biologicalSex ?? null,
        });
      }

      // Ensure starter progression & initial habits are bootstrapped idempotently
      const boot = await bootstrapUnifiedPlayerState();
      if (boot.ok && boot.data) {
        setUnifiedBackendReady(true);
        if (boot.data.profile) applyServerProfileToStats(boot.data.profile);
      }
    }

    sound.playVictory();
    setUser(updated);
    const derivedHero = mapClassToDefaultHeroId(updated.characterClass);
    setSelectedHeroId(derivedHero);
    setHeroLocked(false);
    setHeroSelectedAt(null);
    if (isSupabaseConfigured()) {
      void saveClientPreferencesServer({
        soundEnabled: soundChoice,
        activeTab: 'dashboard',
        selectedHeroId: derivedHero,
        heroLocked: false,
        heroSelectionPending: true,
        ageYears: updated.ageYears ?? null,
        ageGroup: updated.ageGroup ?? null,
        biologicalSex: updated.biologicalSex ?? null,
        savedAt: new Date().toISOString(),
      });
    } else {
      const accounts = readLocalAccounts();
      const idx = accounts.findIndex(a => a.id === updated.id);
      if (idx >= 0) {
        accounts[idx] = { ...accounts[idx], user: updated };
        writeLocalAccounts(accounts);
      }
    }
    setShowHeroSelectModalState(false);
    let consumedPremiumIntent = false;
    try {
      if (localStorage.getItem(PENDING_PREMIUM_INTENT_KEY) === 'true') {
        consumedPremiumIntent = true;
        setPendingPremiumPreregIntent(false);
        localStorage.removeItem(PENDING_PREMIUM_INTENT_KEY);
      }
    } catch {
      // ignore
    }
    setActiveTabState(consumedPremiumIntent ? 'premium' : 'dashboard');
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
    confetti({
      particleCount: 90,
      spread: 70,
      origin: { y: 0.5 },
      colors: ['#FFB547', '#00E5FF', '#A3FF12'],
    });
    return { success: true };
  };

  // --- HERO SELECTION, SIX ATTRIBUTES, CAMPAIGN & TUTORIAL HANDLERS ---
  const heroDef = getHeroById(selectedHeroId);

  const claimedPeriodHabitsCount = habits.filter(h => isHabitClaimedForCurrentPeriod(h)).length;
  const claimedMindfulnessHabitsCount = habits.filter(
    h => h.category === 'mindfulness' && isHabitClaimedForCurrentPeriod(h)
  ).length;
  const claimedRecoveryHabitsCount = habits.filter(
    h => (h.category === 'nutrition' || h.category === 'sleep') && isHabitClaimedForCurrentPeriod(h)
  ).length;

  const rpgAttributes: RpgAttributes = computeZeroBasedRpgAttributes({
    heroId: heroDef.id,
    level: stats.level,
    currentStreak: stats.currentStreak,
    totalWorkoutsCompleted: stats.totalWorkoutsCompleted,
    totalVerifiedReps: stats.totalVerifiedReps,
    totalBossesDefeated: stats.totalBossesDefeated,
    waterGlasses,
    fitnessSessions,
    meals,
    claimedPeriodHabitsCount,
    claimedMindfulnessHabitsCount,
    claimedRecoveryHabitsCount,
    claimedQuestsCount: quests.filter(q => q.claimed).length,
    reclaimHonorClaimed: reclaimHonorQuest.claimed,
    discoveredBossWeaknessesCount: kingdoms.reduce(
      (sum, k) => sum + (k.id !== 'kingdom-forest' && k.boss.weakness.discovered ? 1 : 0),
      0
    ),
    attributeBonuses,
  });

  const selectPlayableHero = async (
    heroId: PlayableHeroId
  ): Promise<{ success: boolean; requiresPremium?: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    const def = getHeroById(heroId);
    const lockedTimestamp = new Date().toISOString();

    if (uid) {
      const entRes = await selectPlayableHeroServer({ userId: uid, heroId: def.id });
      if (!entRes.ok) {
        return {
          success: false,
          requiresPremium: Boolean(entRes.requiresPremium),
          error: entRes.error || 'This character requires an active LIFEQUEST Premium membership.',
        };
      }
      if (entRes.status) {
        setHeroEntitlement(entRes.status);
      }
    }

    if (isSupabaseConfigured() && unifiedBackendReady && !heroLocked) {
      const lockRes = await lockHeroSelectionServer(def.id);
      if (lockRes.ok && lockRes.data?.profile) {
        applyServerProfileToStats(lockRes.data.profile);
      }
    }

    if (user && user.characterClass !== def.mappedClass) {
      await updateUser({
        characterClass: def.mappedClass,
        avatar:
          user.nitroProfile?.customAvatarUrl ||
          (user.avatar && user.avatar.includes('/avatars/')
            ? user.avatar
            : getHeroArtwork(def.id, def.mappedClass)),
      });
    }

    if (isSupabaseConfigured() && unifiedBackendReady) {
      void saveClientPreferencesServer({
        soundEnabled: stats.soundEnabled,
        activeTab,
        selectedHeroId: def.id,
        heroLocked: true,
        heroSelectedAt: heroSelectedAt || lockedTimestamp,
        heroSelectionPending: false,
        reclaimHonor: reclaimHonorQuest,
        campaignProgress,
        attributeBonuses,
        tutorialState: {
          completed: tutorialState.completed,
          skipped: tutorialState.skipped,
        },
        savedAt: lockedTimestamp,
      });
    }

    sound.playVictory();
    setSelectedHeroId(def.id);
    setHeroLocked(true);
    setHeroSelectedAt(prev => prev || lockedTimestamp);
    setUser(prev =>
      prev
        ? {
            ...prev,
            characterClass: def.mappedClass,
            avatar:
              prev.nitroProfile?.customAvatarUrl ||
              (prev.avatar && (prev.avatar.includes('/avatars/') || prev.avatar.startsWith('http'))
                ? prev.avatar
                : getHeroArtwork(def.id, def.mappedClass)),
          }
        : prev
    );
    setShowHeroSelectModalState(false);

    // Start interactive tour for new players who haven't completed/skipped it yet
    if (!tutorialState.completed && !tutorialState.skipped) {
      setTutorialState(prev => ({ ...prev, isOpen: true, stepIndex: 0 }));
    }

    return { success: true };
  };

  const claimReclaimHonorReward = async (): Promise<{ success: boolean; error?: string }> => {
    if (!reclaimHonorQuest.completed) {
      return { success: false, error: 'Complete all 5 Reclaim Your Honor objectives first.' };
    }
    if (reclaimHonorQuest.claimed) {
      return { success: false, error: 'Starter quest reward has already been claimed.' };
    }

    const rewardPx = 120;
    const rewardGold = 100;

    if (isSupabaseConfigured()) {
      const rpcRes = await claimStoryRewardServer({
        rewardKey: 'reclaim-honor-starter-v1',
        playerXp: rewardPx,
        gold: rewardGold,
        description: 'Quest Completed: Reclaim Your Honor',
      });
      if (rpcRes.ok && rpcRes.data?.profile) {
        syncProfileWithCelebration(rpcRes.data.profile);
      } else if (rpcRes.ok && rpcRes.data?.alreadyClaimed) {
        setReclaimHonorQuest(prev => ({ ...prev, claimed: true }));
        return { success: false, error: 'Already claimed on this account.' };
      } else {
        return {
          success: false,
          error: rpcRes.data?.error || rpcRes.error || 'Could not persist story reward to database. Please try again.',
        };
      }
    } else {
      setStats(prev => {
        const prog = applyPlayerXpProgression(
          prev.level,
          prev.playerXP,
          prev.playerXPNextLevel,
          rewardPx
        );
        return reconcileLoadedStatsProgression({
          ...prev,
          level: prog.level,
          playerXP: prog.playerXP,
          playerXPNextLevel: prog.playerXPNextLevel,
          totalXP: computeTotalXp(prog.level, prog.playerXP, prev.totalXP),
          gold: prev.gold + rewardGold,
        });
      });
    }

    sound.playVictory();
    confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 }, colors: ['#FFB547', '#00E5FF', '#A3FF12'] });

    setReclaimHonorQuest(prev => ({
      ...prev,
      claimed: true,
      claimedAt: new Date().toISOString(),
    }));
    setAttributeBonuses(prev => ({
      ...prev,
      discipline: prev.discipline + 2,
      resilience: prev.resilience + 1,
    }));
    setTransactions(prev => [
      {
        id: 'tx-honor-' + Date.now(),
        type: 'PLAYER_XP',
        source: 'Starter Trial: Reclaim Your Honor',
        amount: rewardPx,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      ...prev.slice(0, 49),
    ]);
    return { success: true };
  };

  const evaluateChapterRequirements = (chapterId: string): { met: boolean; missing: string[] } => {
    const ch = CAMPAIGN_CHAPTERS.find(c => c.id === chapterId);
    if (!ch) return { met: false, missing: ['Unknown chapter'] };
    const req = ch.requirements;
    const missing: string[] = [];

    if (req.minLevel && stats.level < req.minLevel) {
      missing.push(`Reach Level ${req.minLevel} (currently Lv.${stats.level})`);
    }
    if (req.minHabitsCompleted && claimedPeriodHabitsCount < req.minHabitsCompleted) {
      missing.push(`Complete ${req.minHabitsCompleted} habit(s) for current period (${claimedPeriodHabitsCount}/${req.minHabitsCompleted})`);
    }
    if (req.requireReclaimHonor && !reclaimHonorQuest.claimed) {
      missing.push('Claim the "Reclaim Your Honor" starter trial');
    }
    if (req.minWorkouts && stats.totalWorkoutsCompleted < req.minWorkouts) {
      missing.push(`Complete ${req.minWorkouts} workout session(s) (${stats.totalWorkoutsCompleted}/${req.minWorkouts})`);
    }
    if (req.minMealsLogged && meals.length < req.minMealsLogged) {
      missing.push(`Log ${req.minMealsLogged} balanced meal(s) (${meals.length}/${req.minMealsLogged})`);
    }
    if (req.minBossesDefeated && stats.totalBossesDefeated < req.minBossesDefeated) {
      missing.push(`Defeat ${req.minBossesDefeated} Kingdom Boss(es) (${stats.totalBossesDefeated}/${req.minBossesDefeated})`);
    }
    if (req.attributeKey && req.minAttributeValue) {
      const val = rpgAttributes[req.attributeKey];
      if (val < req.minAttributeValue) {
        missing.push(
          `Raise ${req.attributeKey.toUpperCase()} to ${req.minAttributeValue} (currently ${val})`
        );
      }
    }

    return { met: missing.length === 0, missing };
  };

  const claimCampaignChapterReward = async (
    chapterId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const ch = CAMPAIGN_CHAPTERS.find(c => c.id === chapterId);
    if (!ch) return { success: false, error: 'Chapter not found.' };
    if (campaignProgress.claimedChapterIds.includes(chapterId)) {
      return { success: false, error: 'Chapter milestone reward already claimed.' };
    }
    const status = evaluateChapterRequirements(chapterId);
    if (!status.met) {
      return { success: false, error: `Requirements remaining: ${status.missing.join(' · ')}` };
    }

    if (isSupabaseConfigured()) {
      const rpcRes = await claimStoryRewardServer({
        rewardKey: `campaign-${ch.id}`,
        playerXp: ch.rewards.playerXp,
        gold: ch.rewards.gold,
        description: `Campaign Completed: ${ch.title}`,
      });
      if (rpcRes.ok && rpcRes.data?.profile) {
        syncProfileWithCelebration(rpcRes.data.profile);
      } else if (rpcRes.ok && rpcRes.data?.alreadyClaimed) {
        setCampaignProgress(prev => ({
          ...prev,
          completedChapterIds: Array.from(new Set([...prev.completedChapterIds, ch.id])),
          claimedChapterIds: Array.from(new Set([...prev.claimedChapterIds, ch.id])),
        }));
        return { success: false, error: 'Chapter milestone reward already claimed.' };
      } else {
        return {
          success: false,
          error: rpcRes.data?.error || rpcRes.error || 'Could not persist campaign chapter reward to database.',
        };
      }
    } else {
      setStats(prev => {
        const prog = applyPlayerXpProgression(
          prev.level,
          prev.playerXP,
          prev.playerXPNextLevel,
          ch.rewards.playerXp
        );
        return reconcileLoadedStatsProgression({
          ...prev,
          level: prog.level,
          playerXP: prog.playerXP,
          playerXPNextLevel: prog.playerXPNextLevel,
          totalXP: computeTotalXp(prog.level, prog.playerXP, prev.totalXP),
          gold: prev.gold + ch.rewards.gold,
        });
      });
    }

    sound.playVictory();
    confetti({ particleCount: 80, spread: 75, origin: { y: 0.6 }, colors: ['#FFB547', '#00E5FF', '#A3FF12'] });

    const nextIdx = CAMPAIGN_CHAPTERS.findIndex(c => c.id === ch.id) + 1;
    const nextChapterId = CAMPAIGN_CHAPTERS[nextIdx]?.id || ch.id;

    setCampaignProgress(prev => ({
      activeChapterId: nextChapterId,
      completedChapterIds: Array.from(new Set([...prev.completedChapterIds, ch.id])),
      claimedChapterIds: Array.from(new Set([...prev.claimedChapterIds, ch.id])),
    }));

    if (ch.rewards.attributeBoost) {
      setAttributeBonuses(prev => ({
        strength: prev.strength + (ch.rewards.attributeBoost?.strength || 0),
        discipline: prev.discipline + (ch.rewards.attributeBoost?.discipline || 0),
        intelligence: prev.intelligence + (ch.rewards.attributeBoost?.intelligence || 0),
        vitality: prev.vitality + (ch.rewards.attributeBoost?.vitality || 0),
        agility: prev.agility + (ch.rewards.attributeBoost?.agility || 0),
        resilience: prev.resilience + (ch.rewards.attributeBoost?.resilience || 0),
      }));
    }

    setTransactions(prev => [
      {
        id: 'tx-ch-' + Date.now(),
        type: 'PLAYER_XP',
        source: `Campaign: ${ch.title}`,
        amount: ch.rewards.playerXp,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      ...prev.slice(0, 49),
    ]);

    return { success: true };
  };

  const startTutorial = (startStepIndex = 0) => {
    sound.playClick();
    setTutorialState(prev => ({
      ...prev,
      isOpen: true,
      stepIndex: Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, startStepIndex)),
    }));
  };

  const nextTutorialStep = () => {
    sound.playClick();
    setTutorialState(prev => ({
      ...prev,
      stepIndex: Math.min(TUTORIAL_STEPS.length - 1, prev.stepIndex + 1),
    }));
  };

  const prevTutorialStep = () => {
    sound.playClick();
    setTutorialState(prev => ({
      ...prev,
      stepIndex: Math.max(0, prev.stepIndex - 1),
    }));
  };

  const skipTutorial = () => {
    sound.playClick();
    setTutorialState(prev => ({
      ...prev,
      isOpen: false,
      skipped: true,
    }));
  };

  const completeTutorial = () => {
    sound.playVictory();
    setTutorialState({
      isOpen: false,
      stepIndex: 0,
      completed: true,
      skipped: false,
    });
    setActiveTabState('dashboard');
  };

  // ===========================================================================
  // FEATURE 10: AI-POWERED DYNAMIC QUEST GENERATOR ACTIONS
  // ===========================================================================
  const getTodayDailyPeriod = (): string => {
    const tz = user?.timezone || getUserTimezone();
    return getPeriodKeyForFrequency('daily', tz);
  };

  const getYesterdayDailyPeriod = (): string => {
    const tz = user?.timezone || getUserTimezone();
    const yDate = new Date(Date.now() - 86400000);
    return getPeriodKeyForFrequency('daily', tz, yDate);
  };

  const advanceDynamicQuestsByEvidence = (
    evidenceTypes: DynamicQuestEvidenceType[],
    amount: number,
    evidenceNote?: string
  ) => {
    if (!amount || amount <= 0) return;
    const todayKey = getTodayDailyPeriod();
    const updatesToSync: Array<{ id: string; progress: number; evidenceNote?: string }> = [];

    setDynamicDailyQuests(prev =>
      prev.map(q => {
        if (q.periodKey !== todayKey || q.claimed) return q;
        if (!evidenceTypes.includes(q.evidenceType)) return q;
        const nextProgress = Math.min(q.maxProgress, q.progress + amount);
        const nowDone = nextProgress >= q.maxProgress;
        if (nextProgress === q.progress && !evidenceNote) return q;
        updatesToSync.push({ id: q.id, progress: nextProgress, evidenceNote });
        return {
          ...q,
          progress: nextProgress,
          completed: q.completed || nowDone,
          evidenceNote: evidenceNote || q.evidenceNote,
          completedAt: q.completedAt || (nowDone ? new Date().toISOString() : undefined),
        };
      })
    );

    if (unifiedBackendReady && isSupabaseConfigured() && updatesToSync.length > 0) {
      const p = updateDynamicQuestProgressServer(todayKey, updatesToSync);
      dynamicQuestSyncRef.current = p;
      void p;
    }
  };

  const generateTodaysAiQuests = async (checkIn?: {
    availableMinutes?: number;
    energyLevel?: 'low' | 'medium' | 'high';
    focusNote?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    if (!isAuthenticated || !user) {
      return { success: false, error: 'Please sign in to generate your daily quests.' };
    }
    const todayKey = getTodayDailyPeriod();
    const existingToday = dynamicDailyQuests.filter(q => q.periodKey === todayKey);
    if (existingToday.length > 0) {
      return {
        success: false,
        error: 'Today’s AI quests have already been crafted. Complete them before the daily reset!',
      };
    }

    setIsGeneratingDailyQuests(true);
    setQuestGenerationError(null);
    try {
      const yesterdayKey = getYesterdayDailyPeriod();
      const yDynamic = dynamicQuestHistory.filter(h => h.periodKey === yesterdayKey);
      const yWorkouts = fitnessSessions.filter(s => s.timestamp?.startsWith(yesterdayKey)).length;
      const yMeals = meals.filter(m => m.timestamp?.startsWith(yesterdayKey)).length;
      const yHabits = habits.filter(
        h => h.lastPeriodKey === yesterdayKey || (h.history || []).includes(yesterdayKey)
      ).length;
      const totalTodayItems = Math.max(1, habits.length + yDynamic.length);
      const yesterdayCompletionRate = Math.min(
        1,
        (yHabits + yDynamic.filter(q => q.claimed).length + yWorkouts) / totalTodayItems
      );

      const res = await generateDailyQuestsAiServer({
        userId: user.id,
        periodKey: todayKey,
        checkIn,
        recentQuestTitles: aiMentorMemory.recentQuestTitles,
        player: {
          username: user.username,
          characterClass: user.characterClass,
          level: stats.level,
          currentStreak: stats.currentStreak,
          yesterdayCompletionRate,
          missedDaysEstimate: stats.currentStreak === 0 && yHabits === 0 && yWorkouts === 0 ? 2 : 0,
          personalGoals: user.personalGoals || [],
          preferredActivities: user.preferredActivities || [],
          habits: habits.map(h => ({ name: h.name, category: h.category, streak: h.streak })),
          incompleteClassicQuests: quests.filter(q => !q.completed).map(q => q.title),
          recentAchievements: achievements.filter(a => a.unlocked).slice(0, 6).map(a => a.name),
          yesterdaySummary: {
            workouts: yWorkouts,
            meals: yMeals,
            habitsCompleted: yHabits,
            dynamicQuestsClaimed: yDynamic.filter(q => q.claimed).length,
          },
          struggleCategories: aiMentorMemory.struggleCategories,
          preferredCategories: aiMentorMemory.preferredCategories,
        },
      });

      if (!res.ok || !res.data || res.data.quests.length === 0) {
        const msg = res.error || 'Could not generate today’s quests. Please retry.';
        setQuestGenerationError(msg);
        return { success: false, error: msg };
      }

      let finalQuests = res.data.quests;
      if (unifiedBackendReady) {
        const saveRes = await saveGeneratedDailyQuestsServer(todayKey, finalQuests);
        if (saveRes.ok && saveRes.data?.quests?.length) {
          finalQuests = saveRes.data.quests;
        }
      }

      setDynamicDailyQuests(prev => [...finalQuests, ...prev.filter(q => q.periodKey !== todayKey)]);
      setMentorGreeting(res.data.mentorGreeting || null);
      setAiMentorMemory(prev => ({
        ...prev,
        lastAdaptiveTier: res.data!.adaptiveTier,
        lastGeneratedDate: todayKey,
        recentQuestTitles: Array.from(
          new Set([...finalQuests.map(q => q.title), ...prev.recentQuestTitles])
        ).slice(0, 30),
      }));
      sound.playQuestComplete();
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error generating quests.';
      setQuestGenerationError(msg);
      return { success: false, error: msg };
    } finally {
      setIsGeneratingDailyQuests(false);
    }
  };

  const submitDynamicQuestEvidence = async (
    questId: string,
    evidenceNote: string
  ): Promise<{ success: boolean; error?: string }> => {
    const note = evidenceNote.trim();
    if (note.length < 12) {
      return {
        success: false,
        error: 'Share a brief genuine reflection (at least 12 characters) describing what you completed.',
      };
    }

    const q = dynamicDailyQuests.find(item => item.id === questId);
    if (!q) return { success: false, error: 'Quest not found.' };
    if (q.claimed) return { success: false, error: 'This quest has already been claimed.' };

    const nowIso = new Date().toISOString();
    setDynamicDailyQuests(prev =>
      prev.map(item =>
        item.id === questId
          ? {
              ...item,
              progress: item.maxProgress,
              completed: true,
              evidenceNote: note,
              completedAt: item.completedAt || nowIso,
            }
          : item
      )
    );

    if (unifiedBackendReady) {
      await updateDynamicQuestProgressServer(q.periodKey, [
        { id: questId, progress: q.maxProgress, evidenceNote: note },
      ]);
    }
    if (q.evidenceType === 'study_or_skill_reflection' || q.category === 'intellectual') {
      void awardVerifiedSkillActivityInternal({
        activityType: 'study_session',
        idempotencyKey: `quest:${q.periodKey}:${q.id}`,
        sourceType: 'intellectual_quest',
        sourceId: q.id,
        metadata: {
          durationMinutes: q.estimatedMinutes,
          subAction: 'reflection',
        },
      });
    } else if (q.adaptiveTier === 'gentle_comeback') {
      void awardVerifiedSkillActivityInternal({
        activityType: 'comeback_activity',
        idempotencyKey: `comeback:quest:${q.periodKey}:${q.id}`,
        sourceType: 'comeback_quest',
        sourceId: q.id,
        metadata: { subAction: 'quest' },
      });
    }
    sound.playQuestComplete();
    return { success: true };
  };

  const claimDynamicQuest = async (
    questId: string
  ): Promise<{ success: boolean; error?: string; xpAwarded?: number; goldAwarded?: number }> => {
    const lockKey = `dyn:${questId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Claim already in progress.' };
    }
    const q = dynamicDailyQuests.find(item => item.id === questId);
    if (!q) return { success: false, error: 'Quest not found.' };
    if (q.claimed) return { success: false, error: 'Reward already claimed for this quest.' };
    if (!q.completed && q.progress < q.maxProgress) {
      return { success: false, error: 'Complete the quest objective before claiming its reward.' };
    }

    claimingLocksRef.current.add(lockKey);
    try {
      let creditedViaRpc = false;
      let resolvedXp = q.playerXpReward;
      let resolvedGold = q.goldReward;
      let resolvedWalletGold: number | undefined;
      if (unifiedBackendReady || user?.id) {
        if (isSupabaseConfigured()) {
          if (dynamicQuestSyncRef.current) {
            await dynamicQuestSyncRef.current.catch(() => null);
          }
          await saveGeneratedDailyQuestsServer(q.periodKey, [q]).catch(() => null);
          await updateDynamicQuestProgressServer(q.periodKey, [
            { id: q.id, progress: Math.max(q.progress, q.maxProgress), evidenceNote: q.evidenceNote },
          ]).catch(() => null);
        }
        const rpcRes = await claimDynamicQuestServer(questId, q.periodKey, {
          userId: user?.id,
          title: q.title,
          playerXpReward: q.playerXpReward,
          goldReward: q.goldReward,
          timezone: user?.timezone || getUserTimezone(),
        });
        if (rpcRes.ok && rpcRes.data?.profile) {
          syncProfileWithCelebration(rpcRes.data.profile);
          creditedViaRpc = true;
        } else if (rpcRes.ok && (rpcRes.data?.isFallbackLedger || rpcRes.data?.wallet)) {
          resolvedXp = Number(rpcRes.data?.rewards?.playerXpReward ?? q.playerXpReward);
          resolvedGold = Number(rpcRes.data?.rewards?.goldReward ?? q.goldReward);
          if (rpcRes.data?.wallet) {
            setWalletState(rpcRes.data.wallet);
            if (typeof rpcRes.data.wallet.goldBalance === 'number') {
              resolvedWalletGold = rpcRes.data.wallet.goldBalance;
            }
          }
        } else if (!rpcRes.ok || rpcRes.data?.success === false) {
          if (rpcRes.data?.alreadyClaimed) {
            setDynamicDailyQuests(prev =>
              prev.map(item => (item.id === questId ? { ...item, progress: item.maxProgress, completed: true, claimed: true } : item))
            );
          }
          return { success: false, error: rpcRes.data?.error || rpcRes.error || 'Could not claim quest.' };
        }
      }

      if (!creditedViaRpc) {
        if (isSupabaseConfigured()) {
          return {
            success: false,
            error: 'Could not persist dynamic quest XP to database. Please try again.',
          };
        }
        setStats(prev => {
          const prog = applyPlayerXpProgression(
            prev.level,
            prev.playerXP,
            prev.playerXPNextLevel,
            resolvedXp
          );
          return reconcileLoadedStatsProgression({
            ...prev,
            level: prog.level,
            playerXP: prog.playerXP,
            playerXPNextLevel: prog.playerXPNextLevel,
            totalXP: computeTotalXp(prog.level, prog.playerXP, prev.totalXP),
            gold: resolvedWalletGold ?? prev.gold + resolvedGold,
          });
        });
      }

      const claimedAt = new Date().toISOString();
      sound.playVictory();
      confetti({
        particleCount: q.isSpecialChallenge ? 95 : 55,
        spread: 70,
        origin: { y: 0.65 },
        colors: ['#FFB547', '#FF3CAC', '#00E5FF', '#A3FF12'],
      });
      pushCyberToast({
        title: q.title,
        message: q.isSpecialChallenge ? 'Special daily challenge mastered!' : 'Daily directive claimed.',
        rarity: q.isSpecialChallenge ? 'epic' : 'rare',
        xpAmount: resolvedXp,
        goldAmount: resolvedGold,
        badgeText: q.isSpecialChallenge ? 'Special Directive' : 'Daily Quest',
        navigateTab: 'progression',
      });

      setDynamicDailyQuests(prev =>
        prev.map(item => (item.id === questId ? { ...item, claimed: true, claimedAt } : item))
      );

    setDynamicQuestHistory(prev => {
      if (prev.some(h => h.id === questId)) return prev;
      return [
        {
          id: q.id,
          periodKey: q.periodKey,
          title: q.title,
          category: q.category,
          difficulty: q.difficulty,
          completed: true,
          claimed: true,
          playerXpReward: q.playerXpReward,
          goldReward: q.goldReward,
          evidenceNote: q.evidenceNote,
          recordedAt: claimedAt,
        },
        ...prev.slice(0, 99),
      ];
    });

    setAiMentorMemory(prev => ({
      ...prev,
      preferredCategories: Array.from(new Set([q.category, ...prev.preferredCategories])).slice(0, 5),
    }));

      setTransactions(prev => [
        {
          id: 'tx-dq-' + Date.now(),
          type: 'PLAYER_XP',
          source: `Daily Quest: ${q.title}`,
          amount: q.playerXpReward,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev.slice(0, 49),
      ]);

      return { success: true, xpAwarded: q.playerXpReward, goldAwarded: q.goldReward };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  // ===========================================================================
  // FEATURE 11: DAILY QUEST REPORT
  // ===========================================================================
  const generateTodaysDailyReport = async (
    forceRefresh = false
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAuthenticated || !user) {
      return { success: false, error: 'Please sign in to view your Daily Quest Report.' };
    }

    const todayKey = getTodayDailyPeriod();
    if (!forceRefresh && dailyReport && dailyReport.reportDate === todayKey) {
      return { success: true };
    }

    setIsGeneratingDailyReport(true);
    setDailyReportError(null);
    try {
      const yesterdayKey = getYesterdayDailyPeriod();
      const yDyn = dynamicDailyQuests.filter(q => q.periodKey === yesterdayKey);
      const yHist = dynamicQuestHistory.filter(h => h.periodKey === yesterdayKey);
      const questsTotal = Math.max(yDyn.length, yHist.length);
      const questsCompleted = Math.max(
        yDyn.filter(q => q.claimed).length,
        yHist.filter(h => h.claimed).length
      );
      const habitsCompleted = habits.filter(
        h => h.lastPeriodKey === yesterdayKey || (h.history || []).includes(yesterdayKey)
      ).length;
      const yesterdayWorkouts = fitnessSessions.filter(s => s.timestamp?.startsWith(yesterdayKey));
      const yesterdayMeals = meals.filter(m => m.timestamp?.startsWith(yesterdayKey));

      const yPlayerXp =
        yesterdayWorkouts.reduce((acc, w) => acc + (w.playerXpEarned || 0), 0) +
        yHist.reduce((acc, q) => acc + (q.claimed ? q.playerXpReward : 0), 0);
      const yGold =
        yesterdayWorkouts.reduce((acc, w) => acc + (w.goldEarned || 0), 0) +
        yHist.reduce((acc, q) => acc + (q.claimed ? q.goldReward : 0), 0);

      const totalOpportunities = Math.max(1, habits.length + questsTotal);
      const consistencyScore = Math.min(
        100,
        Math.round(
          ((habitsCompleted + questsCompleted + (yesterdayWorkouts.length > 0 ? 1 : 0)) /
            (totalOpportunities + 1)) *
            100
        )
      );

      const res = await generateDailyQuestReportAiServer({
        userId: user.id,
        reportDate: todayKey,
        yesterdayDate: yesterdayKey,
        metrics: {
          username: user.username,
          characterClass: user.characterClass,
          level: stats.level,
          currentStreak: stats.currentStreak,
          aetherRank: stats.aetherRank,
          yesterdayQuestsCompleted: questsCompleted,
          yesterdayQuestsTotal: questsTotal,
          yesterdayHabitsCompleted: habitsCompleted,
          totalActiveHabits: habits.length,
          yesterdayWorkouts: yesterdayWorkouts.length,
          yesterdayMeals: yesterdayMeals.length,
          yesterdayPlayerXp: yPlayerXp,
          yesterdayGold: yGold,
          yesterdayAchievements: 0,
          consistencyScore,
          todayDynamicQuestsCount: dynamicDailyQuests.filter(q => q.periodKey === todayKey).length,
          personalGoals: user.personalGoals || [],
        },
      });

      if (!res.ok || !res.data) {
        const msg = res.error || 'Unable to compile your Daily Quest Report.';
        setDailyReportError(msg);
        return { success: false, error: msg };
      }

      setDailyReport(res.data);
      setAiMentorMemory(prev => ({
        ...prev,
        reportsGeneratedCount: (prev.reportsGeneratedCount || 0) + 1,
      }));

      if (unifiedBackendReady) {
        void saveDailyReportServer(todayKey, res.data);
      }
      sound.playQuestComplete();
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error generating Daily Quest Report.';
      setDailyReportError(msg);
      return { success: false, error: msg };
    } finally {
      setIsGeneratingDailyReport(false);
    }
  };

  // ===========================================================================
  // FEATURE 12: GLOBAL EXCLUSIVE ACHIEVEMENTS & HALL OF LEGENDS
  // ===========================================================================
  const computeLocalMetricSnapshot = (): GlobalMetricSnapshot => {
    const claimedClassicQuests = quests.filter(q => q.claimed).length;
    const claimedDynAll = dynamicQuestHistory.filter(h => h.claimed);
    const totalXpApprox = computeTotalXp(stats.level, stats.playerXP, stats.totalXP);
    const myChatCount = chatMessages.filter(
      m => m.isCurrentUser || (user && m.senderId === user.id)
    ).length;
    const acceptedFriends = friends.filter(f => f.status === 'accepted').length;
    const inGuild = guilds.some(g => g.isMember) ? 1 : 0;
    const isGuildLeader = guilds.some(g => g.isMember && g.myRole === 'leader') ? 1 : 0;

    return {
      level: stats.level,
      totalXp: Math.max(serverLegendMetrics?.total_xp ?? 0, totalXpApprox),
      currentStreak: Math.max(serverLegendMetrics?.current_streak ?? 0, stats.currentStreak),
      totalWorkouts: Math.max(serverLegendMetrics?.total_workouts ?? 0, stats.totalWorkoutsCompleted, fitnessSessions.length),
      totalVerifiedReps: Math.max(serverLegendMetrics?.total_verified_reps ?? 0, stats.totalVerifiedReps),
      totalBossesDefeated: Math.max(serverLegendMetrics?.total_bosses_defeated ?? 0, stats.totalBossesDefeated),
      aetherPoints: Math.max(serverLegendMetrics?.aether_points ?? 0, stats.aetherPoints),
      habitsClaimedTotal: Math.max(
        serverLegendMetrics?.habits_claimed_total ?? 0,
        habits.reduce((sum, h) => sum + Math.max(h.history?.length || 0, h.completedToday ? 1 : 0), 0)
      ),
      mealsLoggedTotal: Math.max(serverLegendMetrics?.meals_logged_total ?? 0, meals.length),
      waterGlassesCurrent: Math.max(serverLegendMetrics?.water_glasses_current ?? 0, waterGlasses),
      hydrationGoalsTotal: Math.max(
        serverLegendMetrics?.hydration_goals_total ?? 0,
        waterGlasses >= 8 ? 1 : 0
      ),
      questsClaimedTotal: Math.max(
        serverLegendMetrics?.quests_claimed_total ?? 0,
        claimedClassicQuests + claimedDynAll.length
      ),
      dynamicQuestsClaimedTotal: Math.max(
        serverLegendMetrics?.dynamic_quests_claimed_total ?? 0,
        claimedDynAll.length
      ),
      dynamicPhysicalClaimed: Math.max(
        serverLegendMetrics?.dynamic_physical_claimed ?? 0,
        claimedDynAll.filter(q => q.category === 'physical').length
      ),
      dynamicIntellectualClaimed: Math.max(
        serverLegendMetrics?.dynamic_intellectual_claimed ?? 0,
        claimedDynAll.filter(q => q.category === 'intellectual').length
      ),
      dynamicDisciplineClaimed: Math.max(
        serverLegendMetrics?.dynamic_discipline_claimed ?? 0,
        claimedDynAll.filter(q => q.category === 'discipline').length
      ),
      dynamicPersonalGrowthClaimed: Math.max(
        serverLegendMetrics?.dynamic_personal_growth_claimed ?? 0,
        claimedDynAll.filter(q => q.category === 'personal_growth').length
      ),
      dynamicSocialClaimed: Math.max(
        serverLegendMetrics?.dynamic_social_claimed ?? 0,
        claimedDynAll.filter(q => q.category === 'social').length
      ),
      normalAchievementsUnlocked: Math.max(
        serverLegendMetrics?.normal_achievements_unlocked ?? 0,
        achievements.filter(a => a.unlocked).length
      ),
      friendsCount: Math.max(serverLegendMetrics?.friends_count ?? 0, acceptedFriends),
      guildJoined: Math.max(serverLegendMetrics?.guild_joined ?? 0, inGuild),
      guildLeader: Math.max(serverLegendMetrics?.guild_leader ?? 0, isGuildLeader),
      chatMessagesSent: Math.max(serverLegendMetrics?.chat_messages_sent ?? 0, myChatCount),
      storyChaptersClaimed: Math.max(
        serverLegendMetrics?.story_chapters_claimed ?? 0,
        campaignProgress.claimedChapterIds.length
      ),
      allKingdomsCleared: Math.max(
        serverLegendMetrics?.all_kingdoms_cleared ?? 0,
        kingdoms.every(k => k.cleared) ? 1 : 0
      ),
      honorReclaimed: Math.max(
        serverLegendMetrics?.honor_reclaimed ?? 0,
        reclaimHonorQuest.claimed ? 1 : 0
      ),
      dailyReportsGenerated: Math.max(
        serverLegendMetrics?.daily_reports_generated ?? 0,
        aiMentorMemory.reportsGeneratedCount || (dailyReport ? 1 : 0)
      ),
      goldBalance: Math.max(serverLegendMetrics?.gold_balance ?? 0, stats.gold),
    };
  };

  const metricSnapshot = computeLocalMetricSnapshot();
  const ownershipByAchievement = new Map<string, GlobalAchievementOwnership>();
  for (const c of legendClaims) {
    ownershipByAchievement.set(c.achievementId, c);
  }

  const hallOfLegends: HallOfLegendsEntry[] = GLOBAL_EXCLUSIVE_ACHIEVEMENTS.map(def => {
    const ownership = ownershipByAchievement.get(def.id) || null;
    const userProgress = getMetricValueForRequirement(def.requirementType, metricSnapshot);
    const eligible = !ownership && userProgress >= def.threshold;
    const status: HallOfLegendsStatus = ownership
      ? 'claimed'
      : eligible
      ? 'unclaimed'
      : 'locked_for_you';
    return {
      ...def,
      ownership,
      status,
      userProgress,
      eligibleToClaim: eligible,
      ownedByCurrentUser: Boolean(ownership && user && ownership.ownerId === user.id),
    };
  });

  const refreshHallOfLegends = async () => {
    setHallLoading(true);
    try {
      const res = await fetchHallOfLegendsServer();
      if (res.ok && res.data) {
        setLegendClaims(res.data.claims);
        setLegendAnnouncements(res.data.announcements);
        if (res.data.metrics) setServerLegendMetrics(res.data.metrics);
        if (res.data.equippedByUser) setEquippedLegendMap(res.data.equippedByUser);
      }
    } finally {
      setHallLoading(false);
    }
  };

  const claimGlobalExclusiveAchievement = async (
    achievementId: string
  ): Promise<{ success: boolean; error?: string; ownerUsername?: string; goldAwarded?: number }> => {
    const lockKey = `legend:${achievementId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Verification already in progress.' };
    }
    if (!isAuthenticated || !user) {
      return { success: false, error: 'Please sign in to claim a Global Exclusive Title.' };
    }
    const entry = hallOfLegends.find(h => h.id === achievementId);
    if (!entry) return { success: false, error: 'Global achievement not found.' };
    if (entry.ownership) {
      return {
        success: false,
        ownerUsername: entry.ownership.ownerUsername,
        error: `Already claimed permanently by ${entry.ownership.ownerUsername}.`,
      };
    }
    if (entry.userProgress < entry.threshold) {
      return {
        success: false,
        error: `Requirement not yet fulfilled (${entry.userProgress}/${entry.threshold}).`,
      };
    }

    claimingLocksRef.current.add(lockKey);
    try {
      const res = await claimGlobalAchievementServer({
        achievementId: entry.id,
        achievementName: entry.name,
        titleTag: entry.titleTag,
        titleStyle: entry.titleStyle,
        emblemIcon: entry.emblemIcon,
        rarity: entry.rarity,
        ownerId: user.id,
        ownerUsername: user.username,
        threshold: entry.threshold,
        progressValue: entry.userProgress,
      });

      if (!res.ok || !res.data || res.data.success === false) {
        await refreshHallOfLegends();
        return {
          success: false,
          ownerUsername: res.data?.ownerUsername,
          error: res.error || res.data?.error || 'Could not claim this Global Exclusive Title.',
        };
      }

      if (res.data.profile) {
        syncProfileWithCelebration(res.data.profile);
      } else if (isSupabaseConfigured()) {
        return {
          success: false,
          error: 'Could not persist Global Exclusive reward to database. Please try again.',
        };
      } else if (res.data.isFallbackLedger) {
        setStats(prev => ({
          ...prev,
          gold: prev.gold + entry.rewardGold,
        }));
      }
      if ((res.data as any).wallet) {
        setWalletState((res.data as any).wallet);
      }

    const ownership: GlobalAchievementOwnership = res.data.ownership || {
      achievementId: entry.id,
      ownerId: user.id,
      ownerUsername: user.username,
      claimedAt: new Date().toISOString(),
    };

    setLegendClaims(prev => [...prev.filter(c => c.achievementId !== entry.id), ownership]);
    if (res.data.announcements) {
      setLegendAnnouncements(res.data.announcements);
    } else {
      setLegendAnnouncements(prev => [
        {
          id: 'ann-local-' + Date.now(),
          achievementId: entry.id,
          achievementName: entry.name,
          titleTag: entry.titleTag,
          titleStyle: entry.titleStyle,
          emblemIcon: entry.emblemIcon,
          rarity: entry.rarity,
          ownerId: user.id,
          ownerUsername: user.username,
          announcedAt: ownership.claimedAt,
        },
        ...prev,
      ]);
    }
    if (res.data.equippedByUser) {
      setEquippedLegendMap(res.data.equippedByUser);
    } else {
      setEquippedLegendMap(prev => ({
        ...prev,
        [user.id]: {
          achievementId: entry.id,
          titleTag: entry.titleTag,
          titleStyle: entry.titleStyle,
          emblemIcon: entry.emblemIcon,
        },
      }));
    }

    setUser(prev =>
      prev
        ? {
            ...prev,
            legendTitle: entry.titleTag,
            legendTitleStyle: entry.titleStyle,
            legendEmblem: entry.emblemIcon,
            legendAchievementId: entry.id,
          }
        : prev
    );

    const wonEntry: HallOfLegendsEntry = {
      ...entry,
      ownership,
      status: 'claimed',
      eligibleToClaim: false,
      ownedByCurrentUser: true,
    };
    setRecentGlobalUnlockCelebration(wonEntry);

      sound.playRarityAscension('Eternal');
      confetti({
        particleCount: 160,
        spread: 110,
        origin: { y: 0.5 },
        colors: ['#00E5FF', '#FF3CAC', '#F5F7FA', '#A3FF12', '#FFB547'],
      });

      return { success: true, goldAwarded: entry.rewardGold };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  const equipGlobalLegendTitle = async (
    achievementId: string | null
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user) return { success: false, error: 'Please sign in first.' };

    const target = achievementId
      ? hallOfLegends.find(h => h.id === achievementId && h.ownedByCurrentUser)
      : null;
    if (achievementId && !target) {
      return { success: false, error: 'You can only equip Global Titles you own.' };
    }

    const res = await setEquippedLegendTitleServer({
      ownerId: user.id,
      achievementId: target ? target.id : null,
      titleTag: target ? target.titleTag : null,
      titleStyle: target ? target.titleStyle : null,
      emblemIcon: target ? target.emblemIcon : null,
    });

    if (!res.ok) {
      return { success: false, error: res.error || 'Could not update equipped legend title.' };
    }

    setUser(prev =>
      prev
        ? {
            ...prev,
            legendTitle: target ? target.titleTag : null,
            legendTitleStyle: target ? target.titleStyle : null,
            legendEmblem: target ? target.emblemIcon : null,
            legendAchievementId: target ? target.id : null,
          }
        : prev
    );
    setEquippedLegendMap(prev => {
      const next = { ...prev };
      if (!target) {
        delete next[user.id];
      } else {
        next[user.id] = {
          achievementId: target.id,
          titleTag: target.titleTag,
          titleStyle: target.titleStyle,
          emblemIcon: target.emblemIcon,
        };
      }
      return next;
    });
    sound.playClick();
    return { success: true };
  };

  const dismissGlobalUnlockCelebration = () => {
    setRecentGlobalUnlockCelebration(null);
  };

  // Phase 7: Discord-Style Player Presence Engine (WebSocket + Heartbeat + Auto-Away + Privacy Sync)
  const sendPresenceWsPayload = (payload: Record<string, any>) => {
    const ws = presenceWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  };

  useEffect(() => {
    if (!isAuthenticated || !user?.id || typeof window === 'undefined') {
      return;
    }
    const uid = user.id;
    let disposed = false;
    let reconnectTimer: any = null;
    let heartbeatTimer: any = null;
    let idleCheckTimer: any = null;
    let reconnectAttempts = 0;

    const connectPresenceSocket = () => {
      if (disposed) return;
      try {
        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/presence`);
        presenceWsRef.current = ws;

        ws.onopen = () => {
          reconnectAttempts = 0;
          ws.send(
            JSON.stringify({
              type: 'auth',
              userId: uid,
              sessionId: presenceSessionIdRef.current,
              manualStatus: myManualPresenceRef.current,
              autoAwayEnabled: autoAwayEnabledRef.current,
              autoAwayMinutes: autoAwayMinutesRef.current,
              isAutoAway: isAutoAwayRef.current,
            })
          );
        };

        ws.onmessage = evt => {
          try {
            const msg = JSON.parse(String(evt.data || '{}'));
            if (msg.type === 'presence:snapshot') {
              if (msg.self?.effectiveStatus) {
                setMyEffectivePresence(normalizePresenceStatus(msg.self.effectiveStatus));
              }
              if (msg.peers && typeof msg.peers === 'object') {
                setPresenceMap(prev => ({ ...prev, ...msg.peers }));
              }
            } else if (msg.type === 'presence:self' && msg.self) {
              setMyEffectivePresence(normalizePresenceStatus(msg.self.effectiveStatus));
              if (msg.self.manualStatus) {
                const normMan = normalizePresenceStatus(msg.self.manualStatus);
                if (normMan === 'online' || normMan === 'away' || normMan === 'dnd' || normMan === 'offline') {
                  myManualPresenceRef.current = normMan;
                  setMyManualPresence(normMan);
                }
              }
            } else if (msg.type === 'presence:update' && msg.userId) {
              setPresenceMap(prev => ({
                ...prev,
                [msg.userId]: {
                  status: normalizePresenceStatus(msg.status),
                  lastActiveAt: msg.lastActiveAt || null,
                  hidden: Boolean(msg.hidden),
                },
              }));
            } else if (msg.type === 'presence:batch' && msg.peers) {
              setPresenceMap(prev => ({ ...prev, ...msg.peers }));
            } else if (msg.type === 'activity_feed:new_post' && msg.payload) {
              setFeedData(prev => {
                if (!prev) return prev;
                const incoming = msg.payload as FeedPost;
                if (prev.posts.some(p => p.id === incoming.id)) return prev;
                return { ...prev, posts: [incoming, ...prev.posts], totalPosts: prev.totalPosts + 1 };
              });
            } else if (msg.type === 'party:update' && msg.payload) {
              const updatedParty = msg.payload as WorkoutParty;
              setWorkoutParties(prev => {
                const exists = prev.some(p => p.id === updatedParty.id);
                if (updatedParty.status !== 'active') {
                  return prev.filter(p => p.id !== updatedParty.id);
                }
                return exists
                  ? prev.map(p => (p.id === updatedParty.id ? updatedParty : p))
                  : [updatedParty, ...prev];
              });
            } else if (msg.type === 'community_decision:update' && msg.payload) {
              const updatedPoll = msg.payload as CommunityPoll;
              setCommunityDecisionPolls(prev =>
                prev.map(p => (p.id === updatedPoll.id ? updatedPoll : p))
              );
            } else if (msg.type === 'territory_war:update') {
              void refreshTerritoryWars();
            } else if (msg.type === 'community_moment:update') {
              void refreshCommunityEventState();
            } else if (
              typeof msg.type === 'string' &&
              msg.type.startsWith('battle:') &&
              typeof window !== 'undefined'
            ) {
              window.dispatchEvent(
                new CustomEvent('lifequest:battle-update', { detail: msg })
              );
            } else if (msg.type === 'rivalry:update' && msg.payload?.battle) {
              const updatedBattle = msg.payload.battle as RivalryBattle;
              const serverNow =
                typeof msg.payload.serverNow === 'string'
                  ? msg.payload.serverNow
                  : new Date().toISOString();
              setRivalsState(prev => {
                if (!prev) return prev;
                const isLive =
                  updatedBattle.status === 'accepted' ||
                  updatedBattle.status === 'ready' ||
                  updatedBattle.status === 'countdown' ||
                  updatedBattle.status === 'active';
                const isSameActive = prev.activeBattle?.id === updatedBattle.id;
                const nextActive = isLive || isSameActive ? updatedBattle : prev.activeBattle;
                const nextIncoming =
                  updatedBattle.status === 'waiting' && updatedBattle.player2.userId === uid
                    ? [updatedBattle, ...prev.incomingInvites.filter(b => b.id !== updatedBattle.id)]
                    : prev.incomingInvites.filter(b => b.id !== updatedBattle.id);
                const nextOutgoing =
                  updatedBattle.status === 'waiting' && updatedBattle.player1.userId === uid
                    ? [updatedBattle, ...prev.outgoingInvites.filter(b => b.id !== updatedBattle.id)]
                    : prev.outgoingInvites.filter(b => b.id !== updatedBattle.id);
                return {
                  ...prev,
                  serverNow,
                  queueEntry:
                    prev.queueEntry && (isLive || updatedBattle.status === 'accepted')
                      ? null
                      : prev.queueEntry,
                  activeBattle: nextActive,
                  incomingInvites: nextIncoming,
                  outgoingInvites: nextOutgoing,
                  stats: {
                    ...prev.stats,
                    activeCount: nextActive && isLive ? 1 : 0,
                    pendingIncomingCount: nextIncoming.length,
                  },
                };
              });
              if (
                updatedBattle.status === 'completed' ||
                updatedBattle.status === 'disconnected' ||
                updatedBattle.status === 'cancelled' ||
                updatedBattle.status === 'waiting'
              ) {
                void refreshRivalsState();
              }
            } else if (msg.type === 'rivalry:event' && msg.payload?.event) {
              const newEvt = msg.payload.event as RivalryBattleEvent;
              const serverNow =
                typeof msg.payload.serverNow === 'string' ? msg.payload.serverNow : undefined;
              setRivalsState(prev => {
                if (!prev) return prev;
                const exists = prev.activeEvents.some(e => e.id === newEvt.id);
                return {
                  ...prev,
                  ...(serverNow ? { serverNow } : {}),
                  activeEvents: exists ? prev.activeEvents : [newEvt, ...prev.activeEvents].slice(0, 60),
                };
              });
            } else if (msg.type === 'premium_prereg:count_updated' && msg.payload) {
              const nextTotal = Math.max(0, Number(msg.payload.totalRegistered || 0));
              const nextMilestones = Array.isArray(msg.payload.milestones)
                ? msg.payload.milestones
                : null;
              setPremiumCampaign(prev =>
                prev
                  ? {
                      ...prev,
                      totalRegistered: nextTotal,
                      milestones:
                        nextMilestones && nextMilestones.length > 0
                          ? nextMilestones
                          : prev.milestones.map(m => ({
                              ...m,
                              achieved: nextTotal >= m.targetCount,
                            })),
                      checkedAt: String(msg.payload.updatedAt || new Date().toISOString()),
                    }
                  : prev
              );
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (disposed) return;
          const backoffMs = Math.min(30000, 1500 * Math.pow(2, reconnectAttempts));
          reconnectAttempts = Math.min(reconnectAttempts + 1, 5);
          reconnectTimer = setTimeout(connectPresenceSocket, backoffMs);
        };

        ws.onerror = () => {
          // onclose handles reconnect
        };
      } catch {
        // Fallback to HTTP heartbeat below if WS fails
      }
    };

    connectPresenceSocket();

    // Initial HTTP presence registration for immediate availability
    void setPresenceStatusServer({
      userId: uid,
      manualStatus: myManualPresenceRef.current,
      isAutoAway: isAutoAwayRef.current,
      autoAwayEnabled: autoAwayEnabledRef.current,
      autoAwayMinutes: autoAwayMinutesRef.current,
    }).then(res => {
      if (res.ok && res.self) {
        setMyEffectivePresence(normalizePresenceStatus(res.self.effectiveStatus));
      }
    });

    const handleUserActivity = () => {
      lastInteractionAtRef.current = Date.now();
      if (isAutoAwayRef.current) {
        isAutoAwayRef.current = false;
        if (!sendPresenceWsPayload({ type: 'heartbeat', isAutoAway: false })) {
          void sendPresenceHeartbeatServer({ userId: uid, isAutoAway: false });
        }
        if (myManualPresenceRef.current === 'online') {
          setMyEffectivePresence('online');
        }
      }
    };

    window.addEventListener('mousemove', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('pointerdown', handleUserActivity, { passive: true });

    const handleUnload = () => {
      sendPresenceOfflineBeacon(uid);
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    heartbeatTimer = setInterval(() => {
      const sent = sendPresenceWsPayload({
        type: 'heartbeat',
        isAutoAway: isAutoAwayRef.current,
      });
      if (!sent) {
        void sendPresenceHeartbeatServer({
          userId: uid,
          isAutoAway: isAutoAwayRef.current,
        });
      }
    }, 25000);

    idleCheckTimer = setInterval(() => {
      if (!autoAwayEnabledRef.current || myManualPresenceRef.current !== 'online') return;
      const idleMs = Date.now() - lastInteractionAtRef.current;
      const thresholdMs = Math.max(1, autoAwayMinutesRef.current) * 60_000;
      if (idleMs >= thresholdMs && !isAutoAwayRef.current) {
        isAutoAwayRef.current = true;
        setMyEffectivePresence('away');
        if (!sendPresenceWsPayload({ type: 'presence:set', isAutoAway: true })) {
          void setPresenceStatusServer({ userId: uid, isAutoAway: true });
        }
      }
    }, 15000);

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (idleCheckTimer) clearInterval(idleCheckTimer);
      window.removeEventListener('mousemove', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('pointerdown', handleUserActivity);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      if (presenceWsRef.current) {
        try {
          presenceWsRef.current.close();
        } catch {
          // ignore
        }
        presenceWsRef.current = null;
      }
    };
  }, [isAuthenticated, user?.id]);

  // Sync user's latest profile snapshot + granular privacy rules to server privacy engine
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const timer = setTimeout(() => {
      const acceptedFriendIds = friends.filter(f => f.status === 'accepted').map(f => f.champion.id);
      const blockedUserIds = blockedUsers.map(b => b.id);
      const todayKey = new Date().toISOString().split('T')[0];
      const workoutsToday = fitnessSessions.filter(w => String(w.timestamp || '').startsWith(todayKey));
      const activeMinutesTotal = fitnessSessions.reduce((s, w) => s + (Number(w.durationMinutes) || 0), 0);
      const activeMinutesToday = workoutsToday.reduce((s, w) => s + (Number(w.durationMinutes) || 0), 0);
      const habitsCompletedToday = habits.filter(h => isHabitClaimedForCurrentPeriod(h)).length;

      void syncPrivacyProfileServer({
        id: user.id,
        username: user.username,
        avatarUrl: user.nitroProfile?.customAvatarUrl || user.avatar,
        characterClass: user.characterClass,
        selectedHeroId,
        level: stats.level,
        aetherRank: stats.aetherRank,
        playerXP: stats.playerXP,
        playerXPNextLevel: stats.playerXPNextLevel,
        aetherPoints: stats.aetherPoints,
        currentStreak: stats.currentStreak,
        longestStreak: Math.max(stats.currentStreak, identityState?.lifetimeStats?.longestStreak || 0),
        bio: user.bio || '',
        guildId: null,
        guildName: null,
        guildTag: null,
        legendTitle: user.legendTitle || null,
        legendTitleStyle: user.legendTitleStyle || null,
        legendEmblem: user.legendEmblem || null,
        achievementsUnlocked: achievements.filter(a => a.unlocked).length,
        totalWorkouts: Math.max(stats.totalWorkoutsCompleted, fitnessSessions.length),
        totalVerifiedReps: stats.totalVerifiedReps,
        totalActiveMinutes: activeMinutesTotal,
        todayStats: {
          habitsCompleted: habitsCompletedToday,
          activeMinutes: activeMinutesToday,
          waterGlasses,
        },
        recentWorkouts: fitnessSessions.slice(0, 8).map(w => ({
          id: w.id,
          exerciseName: w.exerciseName,
          reps: Number(w.repetitions || 0),
          xpEarned: w.playerXpEarned,
          date: w.timestamp,
        })),
        personalRecords: (museumData?.personalBests || []).slice(0, 8).map(p => ({
          title: p.title,
          displayValue: p.displayValue,
          achievedAt: p.achievedAt,
        })),
        privacySettings: user.privacySettings || DEFAULT_GRANULAR_PRIVACY_SETTINGS,
        friendIds: acceptedFriendIds,
        blockedIds: blockedUserIds,
      } as any);
    }, 1000);
    return () => clearTimeout(timer);
  }, [
    isAuthenticated,
    user?.id,
    user?.username,
    user?.avatar,
    user?.nitroProfile?.customAvatarUrl,
    selectedHeroId,
    user?.bio,
    user?.privacySettings,
    user?.legendTitle,
    stats.level,
    stats.playerXP,
    stats.currentStreak,
    stats.totalWorkoutsCompleted,
    stats.totalVerifiedReps,
    friends.length,
    blockedUsers.length,
    fitnessSessions.length,
    museumData?.personalBestCount,
    habits,
    waterGlasses,
  ]);

  const setManualPresenceStatus = async (status: 'online' | 'away' | 'dnd' | 'offline') => {
    const uid = activeSessionUserIdRef.current || user?.id;
    sound.playClick();
    myManualPresenceRef.current = status;
    isAutoAwayRef.current = false;
    setMyManualPresence(status);
    setMyEffectivePresence(status);
    setUser(prev => (prev ? { ...prev, presenceStatus: status } : prev));
    if (!uid) return;
    sendPresenceWsPayload({ type: 'presence:set', manualStatus: status, isAutoAway: false });
    await setPresenceStatusServer({ userId: uid, manualStatus: status, isAutoAway: false });
    if (unifiedBackendReady) {
      void saveClientPreferencesServer({ manualPresenceStatus: status });
    }
  };

  const updatePresencePreferences = async (prefs: { autoAwayEnabled?: boolean; autoAwayMinutes?: number }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    const nextEnabled =
      typeof prefs.autoAwayEnabled === 'boolean' ? prefs.autoAwayEnabled : autoAwayEnabledRef.current;
    const nextMins =
      typeof prefs.autoAwayMinutes === 'number'
        ? Math.max(1, Math.min(60, prefs.autoAwayMinutes))
        : autoAwayMinutesRef.current;
    autoAwayEnabledRef.current = nextEnabled;
    autoAwayMinutesRef.current = nextMins;
    setAutoAwayEnabled(nextEnabled);
    setAutoAwayMinutes(nextMins);
    setUser(prev => (prev ? { ...prev, autoAwayEnabled: nextEnabled, autoAwayMinutes: nextMins } : prev));
    if (!uid) return;
    sendPresenceWsPayload({
      type: 'presence:set',
      autoAwayEnabled: nextEnabled,
      autoAwayMinutes: nextMins,
    });
    await setPresenceStatusServer({
      userId: uid,
      autoAwayEnabled: nextEnabled,
      autoAwayMinutes: nextMins,
    });
    if (unifiedBackendReady) {
      void saveClientPreferencesServer({
        autoAwayEnabled: nextEnabled,
        autoAwayMinutes: nextMins,
      });
    }
  };

  const getPlayerPresence = (
    targetUserId: string
  ): { status: PresenceStatus; lastActiveAt?: string | null; hidden?: boolean } => {
    if (user && targetUserId === user.id) {
      return { status: myEffectivePresence, lastActiveAt: new Date().toISOString(), hidden: false };
    }
    const cached = presenceMap[targetUserId];
    if (cached) return cached;
    return { status: 'offline', lastActiveAt: null, hidden: false };
  };

  const queryPresencesBatch = async (userIds: string[]) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid || !userIds.length) return;
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean))).slice(0, 60);
    if (!uniqueIds.length) return;
    sendPresenceWsPayload({ type: 'presence:query', userIds: uniqueIds });
    const batch = await fetchPresenceBatchServer({ viewerId: uid, userIds: uniqueIds });
    if (Object.keys(batch).length > 0) {
      setPresenceMap(prev => ({ ...prev, ...batch }));
    }
  };

  const previewPublicProfileAs = async (mode: 'public' | 'friend' | 'restricted') => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return null;
    const res = await fetchServerFilteredPublicProfile({
      targetUserId: uid,
      viewerId: uid,
      previewAs: mode,
    });
    return res.ok ? res.profile : null;
  };

  // Reset & Export
  const resetAllData = () => {
    if (!isAuthenticated || !user) return;
    sound.playClick();
    clearPrivateStorage();
    setStats(INITIAL_PLAYER_STATS);
    setHabits(INITIAL_HABITS);
    setQuests(INITIAL_QUESTS);
    setBuffs(INITIAL_BUFFS);
    setKingdoms(INITIAL_KINGDOMS);
    setFitnessSessions([]);
    setMeals([]);
    setWaterGlasses(0);
    setAchievements(INITIAL_ACHIEVEMENTS);
    setGuilds([]);
    setChatMessages([]);
    setFriends([]);
    setBlockedUsers([]);
    setGuildInvites([]);
    setSelectedPublicProfileId(null);
    setTransactions([]);
  };

  const exportData = () => {
    return JSON.stringify(
      {
        user,
        stats,
        habits,
        quests,
        buffs,
        kingdoms,
        fitnessSessions,
        meals,
        waterGlasses,
        achievements,
      },
      null,
      2
    );
  };

  // --- PHASE 1: REAL-LIFE SKILL TREE HANDLERS ---
  const refreshSkillTreeState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setSkillTreeLoading(true);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await fetchSkillTreeStateServer(uid, tz);
      if (res.ok && res.data?.state) {
        setSkillTreeState(res.data.state);
      }
    } finally {
      setSkillTreeLoading(false);
    }
  };

  const reconcileSkillTree = async (): Promise<{ ok: boolean; reconciledCount?: number }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return { ok: false };
    setSkillTreeLoading(true);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await reconcileSkillTreeServer({
        userId: uid,
        timezone: tz,
        workouts: fitnessSessions.map(w => ({
          id: w.id,
          exerciseName: w.exerciseName,
          exerciseType: w.exerciseType,
          repetitions: w.repetitions,
          durationMinutes: w.durationMinutes,
          timestamp: w.timestamp,
          verifiedWithAetherVision: Boolean(w.verifiedWithAetherVision),
        })),
        habits: habits
          .filter(h => Boolean(h.completedToday || h.lastCompletedDate || (h.history?.length ?? 0) > 0))
          .map(h => ({
            habitId: h.id,
            id: h.id,
            name: h.name,
            category: h.category,
            periodKey: h.lastPeriodKey || getPeriodKeyForFrequency(h.frequency || 'daily', tz),
            streak: h.streak || 1,
            timestamp: h.lastCompletedDate || undefined,
          })),
      });
      if (res.ok && res.state) {
        setSkillTreeState(normalizeSkillTreeState(res.state));
        return { ok: true, reconciledCount: res.reconciledCount || 0 };
      }
      return { ok: false };
    } finally {
      setSkillTreeLoading(false);
    }
  };

  const awardVerifiedSkillActivityInternal = async (params: {
    activityType: SkillActivityType;
    idempotencyKey: string;
    sourceType: string;
    sourceId: string;
    metadata?: VerifiedActivityMetadata;
  }): Promise<SkillActivityAwardResult> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) {
      return { success: false, error: 'Authentication required.' };
    }
    const tz = user?.timezone || getUserTimezone();
    const res = await recordVerifiedSkillActivityServer({
      userId: uid,
      activityType: params.activityType,
      idempotencyKey: params.idempotencyKey,
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      metadata: params.metadata,
      timezone: tz,
    });
    if (res.success && res.state) {
      setSkillTreeState(res.state);
      if (!res.duplicate) {
        // Dispatch verified activity across Weekly Boss, Rivalries, Community Events, and Personal Records Museum
        const ecoRes = await dispatchVerifiedEcosystemActivityServer({
          userId: uid,
          username: user?.username || 'Champion',
          activityType: params.activityType,
          idempotencyKey: params.idempotencyKey,
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          metadata: params.metadata,
          timezone: tz,
          skillLevelUp:
            res.leveledUp && res.attributeId && res.newLevel
              ? { attributeId: res.attributeId, newLevel: res.newLevel }
              : undefined,
        });
        if (ecoRes.ok && ecoRes.data) {
          if (ecoRes.data.identityState) {
            setIdentityState(ecoRes.data.identityState as PlayerIdentityState);
          } else {
            void refreshIdentityState();
          }
          // Refresh affected ecosystem + Polish 2.0 caches quietly
          void refreshWeeklyBossState();
          void refreshRivalsState();
          void refreshCommunityEventState();
          void refreshMuseumRecords();
          void refreshSeasonState();
          void refreshNotificationsState();
        }
      }
      if (!res.duplicate && (res.xpAwarded || 0) > 0) {
        setLastSkillAwardBanner(res);
        if (res.leveledUp) {
          sound.playVictory();
        }
      }
    }
    return res;
  };

  const unlockSkillNode = async (
    nodeId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `unlock-skill:${nodeId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Skill unlock already in progress.' };
    }
    claimingLocksRef.current.add(lockKey);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await unlockSkillNodeServer({ userId: uid, nodeId, timezone: tz });
      if (res.success && res.state) {
        setSkillTreeState(res.state);
        sound.playQuestComplete();
        confetti({
          particleCount: 45,
          spread: 60,
          origin: { y: 0.65 },
          colors: ['#FFB547', '#00E5FF', '#A3FF12'],
        });
        void archiveSkillNodeMuseumServer(uid, nodeId).then(() => refreshMuseumRecords());
        return { success: true };
      }
      return { success: false, error: res.error || 'Could not unlock skill node.' };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  const upgradeConstellationNode = async (
    nodeId: string
  ): Promise<ConstellationUpgradeResult> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `upgrade-constellation:${nodeId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Skill upgrade already in progress.' };
    }
    claimingLocksRef.current.add(lockKey);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await upgradeConstellationNodeServer({
        userId: uid,
        nodeId,
        idempotencyKey: createIdempotencyKey(),
        timezone: tz,
      });
      if (res.success && res.state) {
        setSkillTreeState(res.state);
        if (!res.alreadyProcessed) {
          if (res.milestoneCompleted) {
            sound.playConstellationMilestone();
            confetti({
              particleCount: 80,
              spread: 80,
              origin: { y: 0.6 },
              colors: ['#FFB547', '#FF3CAC', '#FF5263', '#A3FF12', '#00E5FF'],
            });
          } else if (res.branchActivated) {
            sound.playConstellationBranchComplete();
            confetti({
              particleCount: 55,
              spread: 65,
              origin: { y: 0.64 },
              colors: ['#FFB547', '#FF3CAC', '#00E5FF'],
            });
          } else {
            sound.playConstellationUnlock();
          }
          void archiveSkillNodeMuseumServer(uid, nodeId).then(() => refreshMuseumRecords());
          void refreshIdentityState();
        }
        return res;
      }
      return {
        success: false,
        error: res.error || 'Could not unlock or upgrade this constellation skill.',
      };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  const claimSkillMilestone = async (
    milestoneId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `claim-skill-milestone:${milestoneId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Milestone claim already in progress.' };
    }
    claimingLocksRef.current.add(lockKey);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await claimSkillMilestoneServer({ userId: uid, milestoneId, timezone: tz });
      if (res.success && res.state) {
        setSkillTreeState(res.state);
        sound.playVictory();
        return { success: true };
      }
      return { success: false, error: res.error || 'Could not claim milestone.' };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  const logVerifiedStudySession = async (params: {
    topic: string;
    durationMinutes: number;
    reflection: string;
  }): Promise<SkillActivityAwardResult> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) {
      return { success: false, error: 'Please sign in to log a verified study session.' };
    }
    const cleanTopic = params.topic.trim();
    const cleanReflection = params.reflection.trim();
    const mins = Math.round(Number(params.durationMinutes) || 0);
    if (cleanTopic.length < 2) {
      return { success: false, error: 'Enter the subject or skill you practiced.' };
    }
    if (mins < 10 || mins > 240) {
      return { success: false, error: 'Study duration must be between 10 and 240 minutes.' };
    }
    if (cleanReflection.length < 12) {
      return {
        success: false,
        error: 'Share a brief study takeaway (at least 12 characters) to verify your session.',
      };
    }
    const sessionKey = `study:${createIdempotencyKey()}`;
    const result = await awardVerifiedSkillActivityInternal({
      activityType: 'study_session',
      idempotencyKey: sessionKey,
      sourceType: 'verified_study_session',
      sourceId: cleanTopic.slice(0, 64),
      metadata: {
        durationMinutes: mins,
        subAction: 'reflection',
      },
    });
    if (result.success) {
      sound.playQuestComplete();
    }
    return result;
  };

  const dismissSkillAwardBanner = () => setLastSkillAwardBanner(null);

  const triggerAnimationFx = (slot: AnimationEffectSlot, label?: string) => {
    const equippedId = animationEffectsState?.equippedBySlot?.[slot];
    if (!equippedId) return;
    const triggerId = Date.now() + Math.floor(Math.random() * 1000);
    setActiveAnimationFx({ triggerId, slot, effectId: equippedId, label });
    window.setTimeout(() => {
      setActiveAnimationFx(prev => (prev && prev.triggerId === triggerId ? null : prev));
    }, 3600);
  };

  // --- CENTRAL REWARD CREDITING HELPER (NO DUPLICATE XP SYSTEMS) ---
  const applyCentralRewardGrant = (sourceLabel: string, xp: number, gold: number) => {
    if (xp <= 0 && gold <= 0) return;
    setStats(prev => {
      const prog = applyPlayerXpProgression(
        prev.level,
        prev.playerXP,
        prev.playerXPNextLevel,
        xp
      );
      if (prog.levelsGained > 0) {
        sound.playVictory();
        triggerAnimationFx('level_up', `Level ${prog.level} Reached`);
        confetti({
          particleCount: 90,
          spread: 75,
          origin: { y: 0.55 },
          colors: ['#FFB547', '#00E5FF', '#A3FF12'],
        });
      } else if (xp > 0) {
        triggerAnimationFx('xp_gain', `${sourceLabel} (+${xp} XP)`);
      }
      return reconcileLoadedStatsProgression({
        ...prev,
        level: prog.level,
        playerXP: prog.playerXP,
        playerXPNextLevel: prog.playerXPNextLevel,
        totalXP: computeTotalXp(prog.level, prog.playerXP, prev.totalXP),
        gold: prev.gold + gold,
      });
    });
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setTransactions(prev => [
      ...(xp > 0 ? [{ id: `tx-pxp-${Date.now()}`, type: 'PLAYER_XP' as const, source: sourceLabel, amount: xp, timestamp: nowTime }] : []),
      ...(gold > 0 ? [{ id: `tx-g-${Date.now() + 2}`, type: 'GOLD' as const, source: sourceLabel, amount: gold, timestamp: nowTime }] : []),
      ...prev.slice(0, 46),
    ]);
  };

  // --- PHASE 2: WEEKLY BOSS BATTLES ---
  const refreshWeeklyBossState = async (page: number = 1) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setWeeklyBossLoading(true);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await fetchWeeklyBossStateServer(uid, page, 10, tz);
      if (res.ok && res.data) {
        setWeeklyBossState(res.data);
      }
    } finally {
      setWeeklyBossLoading(false);
    }
  };

  const claimWeeklyBossReward = async (
    claimType: 'mission' | 'milestone' | 'participation' | 'defeat' | 'top_contributor',
    claimId: string
  ) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `claim-weekly-boss:${claimType}:${claimId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Reward claim already in progress.' };
    }
    claimingLocksRef.current.add(lockKey);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await claimWeeklyBossRewardServer({ userId: uid, claimType, claimId, timezone: tz });
      if (res.ok) {
        if (res.state) setWeeklyBossState(res.state);
        if (res.rewards && ((res.rewards.xp || 0) > 0 || (res.rewards.gold || 0) > 0)) {
          const label = `Weekly Raid (${claimType.replace('_', ' ')})`;
          if (isSupabaseConfigured()) {
            const wkKey = res.state?.event?.weekKey || weeklyBossState?.event?.weekKey || 'cur';
            const syncRes = await syncExternalActivityRewardToSupabaseServer({
              sourceType: 'weekly_boss_reward',
              rewardKey: `wb:${wkKey}:${claimType}:${claimId}`,
              xpAwarded: res.rewards.xp || 0,
              goldAwarded: res.rewards.gold || 0,
              label,
            });
            if (!syncRes.ok || !syncRes.data?.profile) {
              return {
                success: false,
                error:
                  syncRes.error ||
                  syncRes.data?.error ||
                  'Could not persist Weekly Raid reward to database. Please retry.',
              };
            }
            syncProfileWithCelebration(syncRes.data.profile);
          } else {
            applyCentralRewardGrant(label, res.rewards.xp || 0, res.rewards.gold || 0);
          }
        }
        sound.playQuestComplete();
        return { success: true, rewards: res.rewards };
      }
      return { success: false, error: res.error || 'Could not claim reward.' };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  // --- REAL-TIME 1V1 FITNESS BATTLE ARENA ---
  const refreshRivalsState = async () => {
    setRivalsState(null);
    setRivalsLoading(false);
  };

  const joinRivalsQuickMatch = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await joinRivalryQuickMatchServer({
      userId: uid,
      username: user.username,
      characterClass: user.characterClass,
      level: stats.level,
    });
    if (res.ok) {
      if (res.data) setRivalsState(res.data);
      if (res.matched) sound.playQuestComplete();
      else sound.playClick();
      return { success: true, matched: res.matched, battle: res.battle || null };
    }
    return { success: false, error: res.error };
  };

  const cancelRivalsQuickMatch = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await cancelRivalryQuickMatchServer(uid);
    if (res.ok) {
      if (res.data) setRivalsState(res.data);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const challengeFriendRival = async (params: {
    opponentId: string;
    opponentName: string;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await challengeFriendRivalServer({
      userId: uid,
      challengerName: user.username,
      characterClass: user.characterClass,
      level: stats.level,
      opponentId: params.opponentId,
      opponentName: params.opponentName,
    });
    if (res.ok && res.data) {
      setRivalsState(res.data);
      sound.playClick();
      return { success: true, battle: res.battle };
    }
    return { success: false, error: res.error };
  };

  const respondRivalInvite = async (battleId: string, decision: 'accept' | 'decline') => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await respondRivalInviteServer({ userId: uid, battleId, decision });
    if (res.ok && res.data) {
      setRivalsState(res.data);
      if (decision === 'accept') sound.playQuestComplete();
      return { success: true, battle: res.battle };
    }
    return { success: false, error: res.error };
  };

  const cancelRivalInvite = async (battleId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await cancelRivalInviteServer({ userId: uid, battleId });
    if (res.ok && res.data) {
      setRivalsState(res.data);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const confirmRivalReady = async (battleId: string, ready: boolean = true) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await confirmRivalryReadyServer({ userId: uid, battleId, ready });
    if (res.ok && res.data) {
      setRivalsState(res.data);
      sound.playClick();
      return { success: true, battle: res.battle };
    }
    return { success: false, error: res.error };
  };

  const submitBattleReps = async (params: {
    battleId: string;
    exerciseType: RivalryExerciseId;
    reps: number;
    verificationMode: RivalryVerificationMode;
    confidence?: number | null;
    clientEventId: string;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await submitRivalryRepsServer({
      userId: uid,
      battleId: params.battleId,
      exerciseType: params.exerciseType,
      reps: params.reps,
      verificationMode: params.verificationMode,
      confidence: params.confidence,
      clientEventId: params.clientEventId,
    });
    if (res.ok && res.data) {
      setRivalsState(res.data);
      sound.playClick();
      return { success: true, event: res.event, battle: res.battle };
    }
    return { success: false, duplicate: res.duplicate, error: res.error };
  };

  const heartbeatRivalBattle = async (battleId?: string, currentExercise?: RivalryExerciseId) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await heartbeatRivalryBattleServer({ userId: uid, battleId, currentExercise });
    if (res.ok && res.data) {
      setRivalsState(res.data);
    }
  };

  const disconnectRivalBattle = async (battleId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await disconnectRivalryBattleServer({ userId: uid, battleId });
    if (res.ok && res.data) {
      setRivalsState(res.data);
      return { success: true, battle: res.battle };
    }
    return { success: false, error: res.error };
  };

  const claimRivalBattleReward = async (battleId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `claim-rival-reward:${battleId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Battle reward claim already in progress.' };
    }
    claimingLocksRef.current.add(lockKey);
    try {
      const res = await claimRivalryBattleRewardServer({ userId: uid, battleId });
      if (!res.ok || !res.rewardClaim) {
        return { success: false, error: res.error || 'Could not claim battle reward.' };
      }
      if (res.data) setRivalsState(res.data);

      const claim = res.rewardClaim;
      if (claim.xpEarned > 0 || claim.coinsEarned > 0) {
        const outcomeForRpc: 'winner' | 'loser' | 'draw' =
          claim.outcome === 'winner'
            ? 'winner'
            : claim.outcome === 'draw'
            ? 'draw'
            : 'loser';

        if (isSupabaseConfigured()) {
          const rpcRes = await claimRivalryBattleRewardSupabaseServer(battleId, outcomeForRpc);
          if (rpcRes.ok && rpcRes.data?.profile) {
            syncProfileWithCelebration(rpcRes.data.profile);
          } else if (rpcRes.schemaMissing) {
            // Fallback to existing permanent external reward RPC if battle migration hasn't been pushed yet
            const fallbackSync = await syncExternalActivityRewardToSupabaseServer({
              sourceType: 'community_challenge',
              rewardKey: `rivalry_battle:${battleId}`,
              xpAwarded: claim.xpEarned,
              goldAwarded: claim.coinsEarned,
              label: `1v1 Fitness Battle (${claim.outcome})`,
            });
            if (fallbackSync.ok && fallbackSync.data?.profile) {
              syncProfileWithCelebration(fallbackSync.data.profile);
            } else {
              applyCentralRewardGrant(
                `1v1 Fitness Battle (${claim.outcome})`,
                claim.xpEarned,
                claim.coinsEarned
              );
            }
          }
        } else {
          applyCentralRewardGrant(
            `1v1 Fitness Battle (${claim.outcome})`,
            claim.xpEarned,
            claim.coinsEarned
          );
        }
        if (claim.outcome === 'winner') sound.playVictory();
        else sound.playQuestComplete();
      }
      return { success: true, rewardClaim: claim };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  const blockRivalUser = async (targetUserId: string, unblock: boolean = false) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await blockRivalUserServer({ userId: uid, targetUserId, unblock });
    if (res.ok && res.data) {
      setRivalsState(res.data);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  // --- PHASE 4: AI FITNESS MENTOR ---
  const buildMinimizedMentorContext = () => ({
    username: user?.username || 'Champion',
    characterClass: user?.characterClass || 'Warrior',
    level: stats.level,
    currentStreak: stats.currentStreak,
    fitnessGoals: user?.personalGoals || [],
    recentWorkouts: fitnessSessions.slice(0, 8).map(w => ({
      exercise: w.exerciseName,
      durationMinutes: w.durationMinutes,
      reps: w.repetitions,
    })),
    personalRecords: (museumData?.personalBests || []).slice(0, 6).map(p => ({
      title: p.title,
      displayValue: p.displayValue,
    })),
    skillTreeLevels: Object.fromEntries(
      Object.entries(skillTreeState.attributes).map(([k, v]) => [k, v.level])
    ),
    completedQuestsCount: quests.filter(q => q.completed).length + dynamicDailyQuests.filter(q => q.completed).length,
    recentAchievements: achievements.filter(a => a.unlocked).slice(0, 6).map(a => a.name),
    waterGlassesToday: waterGlasses,
    mealsLoggedCount: meals.length,
  });

  const refreshAiMentorState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchAiMentorStateServer(uid);
    if (res.ok && res.data) {
      setMentorMessages(res.data.messages || []);
      setMentorQuests(res.data.recommendedQuests || []);
      setMentorWeeklyAnalysis(res.data.latestWeeklyAnalysis || null);
    }
  };

  const sendAiMentorMessage = async (message: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `ai-mentor-msg:${uid}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'AI Mentor is processing your previous message.' };
    }
    claimingLocksRef.current.add(lockKey);
    setMentorLoading(true);
    setMentorError(null);
    try {
      const res = await sendAiMentorMessageServer({
        userId: uid,
        message,
        playerContext: buildMinimizedMentorContext(),
      });
      if (!res.ok) {
        const msg = res.error || 'AI Mentor is currently unavailable.';
        setMentorError(msg);
        return { success: false, error: msg };
      }
      if (res.messages) setMentorMessages(res.messages);
      if (res.recommendedQuests) setMentorQuests(res.recommendedQuests);
      return { success: true };
    } finally {
      claimingLocksRef.current.delete(lockKey);
      setMentorLoading(false);
    }
  };

  const requestMentorWeeklyAnalysis = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `ai-mentor-weekly:${uid}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Weekly analysis is already running.' };
    }
    claimingLocksRef.current.add(lockKey);
    setMentorLoading(true);
    setMentorError(null);
    try {
      const res = await requestMentorWeeklyAnalysisServer({
        userId: uid,
        playerContext: buildMinimizedMentorContext(),
      });
      if (!res.ok || !res.analysis) {
        const msg = res.error || 'Could not generate weekly analysis.';
        setMentorError(msg);
        return { success: false, error: msg };
      }
      setMentorWeeklyAnalysis(res.analysis);
      return { success: true };
    } finally {
      claimingLocksRef.current.delete(lockKey);
      setMentorLoading(false);
    }
  };

  const acceptMentorQuest = async (questId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await acceptMentorQuestServer({ userId: uid, questId });
    if (!res.ok || !res.quest) {
      return { success: false, error: res.error || 'Could not accept mentor quest.' };
    }
    if (res.recommendedQuests) setMentorQuests(res.recommendedQuests);
    const tz = user?.timezone || getUserTimezone();
    const todayKey = getPeriodKeyForFrequency('daily', tz);
    const q = res.quest;
    const mappedQuest: DynamicDailyQuest = {
      id: `mentor-${q.id}`,
      periodKey: todayKey,
      title: q.title,
      description: q.description,
      category: q.category,
      difficulty: q.difficulty,
      objectiveLabel: q.objectiveLabel,
      evidenceType: q.evidenceType,
      progress: 0,
      maxProgress: q.maxProgress,
      unitLabel: q.unitLabel,
      estimatedMinutes: q.estimatedMinutes,
      playerXpReward: q.playerXpReward,
      goldReward: q.goldReward,
      isSpecialChallenge: false,
      personalizationReason: `AI Mentor Guidance: ${q.rationale}`,
      adaptiveTier: 'balanced',
      completed: false,
      claimed: false,
      createdAt: new Date().toISOString(),
    };
    setDynamicDailyQuests(prev => [mappedQuest, ...prev.filter(item => item.id !== mappedQuest.id)]);
    if (unifiedBackendReady && isSupabaseConfigured()) {
      void addMentorDailyQuestServer(todayKey, mappedQuest);
    }
    sound.playQuestComplete();
    return { success: true };
  };

  // --- PHASE 5: COMMUNITY EVENTS ---
  const refreshCommunityEventState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setCommunityEventLoading(true);
    try {
      const res = await fetchCommunityEventsStateServer(uid);
      if (res.ok && res.data) {
        setCommunityEventState(res.data);
      }
    } finally {
      setCommunityEventLoading(false);
    }
  };

  const claimCommunityMilestone = async (milestoneId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await claimCommunityMilestoneServer({ userId: uid, milestoneId });
    if (res.ok) {
      if (res.state) setCommunityEventState(res.state);
      if (res.rewards && ((res.rewards.xp || 0) > 0 || (res.rewards.gold || 0) > 0)) {
        if (isSupabaseConfigured()) {
          const evtId = res.state?.event?.id || communityEventState?.event?.id || 'cur';
          const syncRes = await syncExternalActivityRewardToSupabaseServer({
            sourceType: 'community_milestone',
            rewardKey: `ce:${evtId}:${milestoneId}`,
            xpAwarded: res.rewards.xp || 0,
            goldAwarded: res.rewards.gold || 0,
            label: 'Community Event Milestone',
          });
          if (!syncRes.ok || !syncRes.data?.profile) {
            return {
              success: false,
              error:
                syncRes.error ||
                syncRes.data?.error ||
                'Could not persist Community Milestone reward to database. Please retry.',
            };
          }
          syncProfileWithCelebration(syncRes.data.profile);
        } else {
          applyCentralRewardGrant(
            'Community Event Milestone',
            res.rewards.xp || 0,
            res.rewards.gold || 0
          );
        }
      }
      sound.playVictory();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not claim community milestone.' };
  };

  // --- PHASE 6: PERSONAL RECORDS MUSEUM ---
  const refreshMuseumRecords = async (params?: {
    category?: MuseumCategory | 'all';
    pbOnly?: boolean;
    search?: string;
    sort?: 'newest' | 'oldest' | 'rarity' | 'value';
    page?: number;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setMuseumLoading(true);
    try {
      const res = await fetchMuseumRecordsServer({
        callerUserId: uid,
        category: params?.category || 'all',
        pbOnly: params?.pbOnly,
        search: params?.search || '',
        sort: params?.sort || 'newest',
        page: params?.page || 1,
        limit: 12,
      });
      if (res.ok && res.data) {
        setMuseumData(res.data);
      }
    } finally {
      setMuseumLoading(false);
    }
  };

  const reconcileMuseum = async (): Promise<{ ok: boolean; reconciledCount?: number }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return { ok: false };
    setMuseumLoading(true);
    try {
      const rec = await reconcileMuseumServer({
        userId: uid,
        workouts: fitnessSessions.map(w => ({
          id: w.id,
          exerciseName: w.exerciseName,
          exerciseType: w.exerciseType,
          reps: w.repetitions,
          durationMinutes: w.durationMinutes,
          date: w.timestamp,
        })),
        currentStreak: stats.currentStreak,
      });
      if (rec.ok) {
        await refreshMuseumRecords({ page: 1 });
        return { ok: true, reconciledCount: rec.reconciledCount || 0 };
      }
      return { ok: false };
    } finally {
      setMuseumLoading(false);
    }
  };

  const inspectPlayerMuseumRecords = async (targetUserId: string, page: number = 1) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return { ok: false, error: 'Authentication required.' };
    return fetchMuseumRecordsServer({
      callerUserId: uid,
      targetUserId,
      page,
      limit: 10,
    });
  };

  // --- ADVANCED FITNESS INTELLIGENCE SYSTEM ---
  const refreshFitnessIntelligence = async (timeframe: FitnessTimeframeFilter = fitnessTimeframe) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setFitnessTimeframe(timeframe);
    setFitnessIntelLoading(true);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await fetchFitnessIntelligenceStateServer({ userId: uid, timeframe, timezone: tz });
      if (res.ok && res.data) {
        setFitnessIntelState(res.data);
      }
    } finally {
      setFitnessIntelLoading(false);
    }
  };

  const saveFitnessProfile = async (updates: Partial<FitnessProfile>) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await saveFitnessProfileServer({ userId: uid, updates });
    if (res.ok && res.data) {
      setFitnessIntelState(res.data);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not save fitness profile.' };
  };

  const logStructuredWorkout = async (params: {
    exerciseId: string;
    exerciseName?: string;
    sets: StructuredWorkoutSet[];
    durationSeconds?: number;
    distanceKm?: number;
    restSeconds?: number;
    rpe?: number | null;
    notes?: string;
    status?: StructuredWorkoutStatus;
    performedAt?: string;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const tz = user?.timezone || getUserTimezone();
    const res = await logStructuredWorkoutServer({
      userId: uid,
      ...params,
      timezone: tz,
    });
    if (res.ok && res.state) {
      setFitnessIntelState(res.state);
      if (!res.deduplicated) {
        sound.playQuestComplete();
        void refreshMuseumRecords({ page: 1 });
        void refreshSkillTreeState();
      }
      return {
        success: true,
        deduplicated: res.deduplicated,
        newlyBrokenPrs: res.newlyBrokenPrs,
        workout: res.workout,
      };
    }
    return { success: false, error: res.error || 'Could not save structured workout.' };
  };

  const editStructuredWorkout = async (
    workoutId: string,
    patch: {
      exerciseId?: string;
      exerciseName?: string;
      sets?: StructuredWorkoutSet[];
      durationSeconds?: number;
      distanceKm?: number;
      restSeconds?: number;
      rpe?: number | null;
      notes?: string;
      status?: StructuredWorkoutStatus;
      performedAt?: string;
      editReason?: string;
    }
  ) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const tz = user?.timezone || getUserTimezone();
    const res = await editStructuredWorkoutServer({
      userId: uid,
      workoutId,
      patch: { ...patch, timezone: tz },
    });
    if (res.ok && res.state) {
      setFitnessIntelState(res.state);
      sound.playClick();
      void refreshMuseumRecords({ page: 1 });
      void refreshSkillTreeState();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not edit workout.' };
  };

  const deleteStructuredWorkout = async (workoutId: string, reason?: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await deleteStructuredWorkoutServer({ userId: uid, workoutId, reason });
    if (res.ok && res.state) {
      setFitnessIntelState(res.state);
      sound.playClick();
      void refreshMuseumRecords({ page: 1 });
      void refreshSkillTreeState();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not delete workout.' };
  };

  const fetchWorkoutAuditTrail = async (workoutId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return { ok: false, error: 'Authentication required.' };
    return fetchWorkoutAuditTrailServer({ userId: uid, workoutId });
  };

  const generateFitnessTrainingPlan = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const tz = user?.timezone || getUserTimezone();
    const res = await generateTrainingPlanServer({ userId: uid, timezone: tz });
    if (res.ok && res.plan) {
      setFitnessIntelState(prev => (prev ? { ...prev, activePlan: res.plan! } : prev));
      await refreshFitnessIntelligence();
      sound.playQuestComplete();
      return { success: true, plan: res.plan };
    }
    return { success: false, error: res.error || 'Could not generate training plan.' };
  };

  const updatePlannedWorkoutSession = async (params: {
    planId: string;
    sessionId: string;
    action: 'accept' | 'complete' | 'skip' | 'reschedule' | 'replace_exercise';
    newDayIndex?: number;
    slotId?: string;
    newExerciseId?: string;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await updatePlannedSessionServer({ userId: uid, ...params });
    if (res.ok && res.plan) {
      setFitnessIntelState(prev => (prev ? { ...prev, activePlan: res.plan! } : prev));
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not update planned session.' };
  };

  const requestMentorWorkoutRecommendation = async (focusHint?: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    setMentorLoading(true);
    setMentorError(null);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await requestMentorWorkoutRecommendationServer({ userId: uid, focusHint, timezone: tz });
      if (res.ok && res.recommendation) {
        setMentorWorkoutRec(res.recommendation);
        return { success: true };
      }
      setMentorError(res.error || 'Could not generate workout recommendation.');
      return { success: false, error: res.error };
    } finally {
      setMentorLoading(false);
    }
  };

  const requestMentorProgressAnalysis = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    setMentorLoading(true);
    setMentorError(null);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await requestMentorProgressAnalysisServer({ userId: uid, timezone: tz });
      if (res.ok && res.analysis) {
        setMentorProgressAnalysis(res.analysis);
        return { success: true };
      }
      setMentorError(res.error || 'Could not analyze fitness progress.');
      return { success: false, error: res.error };
    } finally {
      setMentorLoading(false);
    }
  };

  const requestMentorDailyGuidance = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    setMentorLoading(true);
    setMentorError(null);
    try {
      const tz = user?.timezone || getUserTimezone();
      const res = await requestMentorDailyGuidanceServer({ userId: uid, timezone: tz });
      if (res.ok && res.guidance) {
        setMentorDailyGuidance(res.guidance);
        return { success: true };
      }
      setMentorError(res.error || 'Could not load daily guidance.');
      return { success: false, error: res.error };
    } finally {
      setMentorLoading(false);
    }
  };

  // --- POLISH 2.0 PHASE 1: ADVANCED PLAYER IDENTITY ---
  const refreshIdentityState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setIdentityLoading(true);
    try {
      const res = await fetchIdentityStateServer(uid);
      if (res.ok && res.state) {
        setIdentityState(res.state);
      }
    } finally {
      setIdentityLoading(false);
    }
  };

  const syncVerifiedIdentitySnapshot = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const totalActiveMins = fitnessSessions.reduce(
      (sum, s) => sum + (Number(s.durationMinutes) || 0),
      0
    );
    const totalHabitsDone = habits.reduce((sum, h) => sum + (h.history?.length || (h.completedToday ? 1 : 0)), 0);
    const unlockedAch = achievements.filter(a => a.unlocked).length;
    const res = await syncVerifiedIdentitySnapshotServer({
      userId: uid,
      snapshot: {
        level: stats.level,
        currentStreak: stats.currentStreak,
        longestStreak: Math.max(stats.currentStreak, identityState?.lifetimeStats?.longestStreak || 0),
        totalWorkoutsCompleted: Math.max(stats.totalWorkoutsCompleted, fitnessSessions.length),
        totalVerifiedReps: stats.totalVerifiedReps,
        totalActiveMinutes: totalActiveMins,
        totalHabitsCompleted: totalHabitsDone,
        totalAchievementsUnlocked: unlockedAch,
        totalBossesDefeated: stats.totalBossesDefeated,
        joinedAt: user?.createdAt || null,
      },
    });
    if (res.ok && res.state) {
      setIdentityState(res.state);
    }
  };

  const selectIdentityTitle = async (
    titleId: string | null
  ): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await selectIdentityTitleServer(uid, titleId);
    if (res.ok && res.state) {
      setIdentityState(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not update title.' };
  };

  const featureIdentityBadges = async (
    badgeIds: string[]
  ): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await featureIdentityBadgesServer(uid, badgeIds);
    if (res.ok && res.state) {
      setIdentityState(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not update featured badges.' };
  };

  const claimGlobalRareBadge = async (
    badgeId: string
  ): Promise<{ success: boolean; alreadyClaimedGlobally?: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await claimGlobalRareBadgeServer(uid, badgeId, user.username);
    if (res.ok && res.state) {
      setIdentityState(res.state);
      sound.playVictory();
      confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 }, colors: ['#FFB547', '#00E5FF', '#A3FF12'] });
      void refreshNotificationsState();
      return { success: true };
    }
    return {
      success: false,
      alreadyClaimedGlobally: res.alreadyClaimedGlobally,
      error: res.error || 'Could not claim rare badge.',
    };
  };

  // --- POLISH 2.0 PHASE 2: INTELLIGENT NOTIFICATIONS ---
  const refreshNotificationsState = async (category: NotificationCategory | 'all' = 'all') => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const [res, sbNotifRes] = await Promise.all([
      fetchNotificationsStateServer(uid, category),
      isSupabaseConfigured() ? fetchNotificationsServer(uid) : Promise.resolve({ ok: false as const, data: [] }),
    ]);

    const apiList = res.ok && res.data ? res.data.notifications || [] : [];
    const sbList =
      sbNotifRes.ok && Array.isArray(sbNotifRes.data)
        ? sbNotifRes.data.filter(
            n => !n.dismissedAt && (category === 'all' || n.category === category)
          )
        : [];

    if ((res.ok && res.data) || sbNotifRes.ok) {
      const mergedMap = new Map<string, AppNotification>();
      for (const item of [...sbList, ...apiList]) {
        const key = item.eventKey || item.id;
        if (!mergedMap.has(key)) {
          mergedMap.set(key, item);
        }
      }
      const srvList = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      if (!notificationsHydratedRef.current) {
        srvList.forEach(n => seenToastNotificationKeysRef.current.add(n.eventKey || n.id));
        notificationsHydratedRef.current = true;
      } else {
        const freshUnread = srvList.filter(
          n => !n.readAt && !n.dismissedAt && !seenToastNotificationKeysRef.current.has(n.eventKey || n.id)
        );
        freshUnread.slice(0, 2).forEach(n => {
          seenToastNotificationKeysRef.current.add(n.eventKey || n.id);
          const isLegend =
            n.preferenceKey === 'achievement' ||
            n.preferenceKey === 'boss' ||
            n.category === 'player_progression' ||
            /legend|boss|rare|milestone/i.test(n.title);
          pushCyberToast({
            title: n.title,
            message: n.body,
            rarity: isLegend ? 'epic' : 'common',
            badgeText: 'Realm Alert',
            navigateTab: n.actionTab || 'notifications',
          });
        });
      }
      if (category === 'all') {
        setNotifications(prev => {
          const seenKeys = new Set<string>(srvList.map(n => n.eventKey || n.id));
          const merged = [...srvList];
          for (const existing of prev) {
            const k = existing.eventKey || existing.id;
            if (!seenKeys.has(k) && !existing.dismissedAt && existing.id.startsWith('notif-')) {
              // Keep non-synthetic Supabase-originated social notifications if still active
              if (!existing.id.startsWith('notif-wb-') && !existing.id.startsWith('notif-pb-')) {
                merged.push(existing);
              }
            }
          }
          return merged
            .filter(n => !n.dismissedAt)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });

        const nextCounts: Record<string, { total: number; unread: number }> = {
          ...(res.ok && res.data?.categoryCounts ? res.data.categoryCounts : {}),
        };
        for (const item of sbList) {
          const cat = item.category || 'player_progression';
          const isDuplicateInApi = apiList.some(a => (a.eventKey || a.id) === (item.eventKey || item.id));
          if (!isDuplicateInApi) {
            const cur = nextCounts[cat] || { total: 0, unread: 0 };
            nextCounts[cat] = {
              total: cur.total + 1,
              unread: cur.unread + (item.readAt ? 0 : 1),
            };
          }
        }
        setNotificationCategoryCounts(nextCounts);
      } else if (res.ok && res.data?.categoryCounts) {
        setNotificationCategoryCounts(res.data.categoryCounts);
      }

      if (res.ok && res.data?.preferences) {
        setNotificationPreferences(res.data.preferences);
      }
    }
  };

  const saveServerNotificationPreferences = async (
    prefs: Partial<ServerNotificationPreferences>
  ): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await saveNotificationPreferencesServer(uid, prefs);
    if (res.ok && res.preferences) {
      setNotificationPreferences(res.preferences);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not save notification preferences.' };
  };

  const selectSecondaryIdentityTitle = async (
    titleId: string | null
  ): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await selectSecondaryIdentityTitleServer(uid, titleId);
    if (res.ok && res.state) {
      setIdentityState(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not update secondary title.' };
  };

  // --- POLISH 2.0 PHASE 3 + AAA-1: 50-LEVEL SEASONAL BATTLE PASS ---
  const refreshSeasonState = async (page: number = 1) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setSeasonLoading(true);
    try {
      const res = await fetchSeasonStateServer(uid, page, 50);
      if (res.ok && res.data) {
        setSeasonState(res.data);
      }
    } finally {
      setSeasonLoading(false);
    }
  };

  const claimSeasonChallenge = async (
    challengeId: string
  ): Promise<{ success: boolean; seasonXpAwarded?: number; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `schal:${challengeId}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Claim already in progress.' };
    }
    claimingLocksRef.current.add(lockKey);
    try {
      const res = await claimSeasonChallengeServer(uid, challengeId);
      if (res.ok && res.data) {
        setSeasonState(res.data);
        sound.playQuestComplete();
        void refreshNotificationsState();
        void refreshSeasonalRecap();
        return { success: true, seasonXpAwarded: res.seasonXpAwarded };
      }
      return { success: false, error: res.error || 'Could not claim seasonal challenge.' };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  const claimSeasonMilestone = async (
    milestoneId: string,
    track: 'free' | 'elite' = 'free'
  ): Promise<{ success: boolean; rewardLabel?: string; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const lockKey = `sms:${milestoneId}:${track}`;
    if (claimingLocksRef.current.has(lockKey)) {
      return { success: false, error: 'Claim already in progress.' };
    }
    claimingLocksRef.current.add(lockKey);
    try {
      const res = await claimSeasonMilestoneServer(uid, milestoneId, track);
      if (res.ok && res.data) {
        setSeasonState(res.data);
        if (res.wallet) {
          setWalletState(res.wallet);
          setStats(prev => ({ ...prev, gold: res.wallet!.goldBalance }));
        }
        if (isSupabaseConfigured() && Number(res.rewardGold || 0) > 0) {
          const bpSeasonId = res.data.season?.id || 's1';
          const syncRes = await syncExternalActivityRewardToSupabaseServer({
            sourceType: 'season_milestone_gold',
            rewardKey: `bp:${bpSeasonId}:${track}:${milestoneId}`,
            xpAwarded: 0,
            goldAwarded: Number(res.rewardGold),
            label: `Battle Pass: ${res.rewardLabel || milestoneId}`,
          });
          if (syncRes.ok && typeof syncRes.data?.profile?.gold_balance === 'number') {
            void ackSyncedProfileGoldServer(uid, Number(syncRes.data.profile.gold_balance));
          }
        }
        sound.playVictory();
        confetti({ particleCount: 75, spread: 70, origin: { y: 0.6 }, colors: ['#FFB547', '#00E5FF', '#A3FF12'] });
        void refreshMarketplaceState();
        void refreshIdentityState();
        void refreshCosmeticsState();
        void refreshCardsState();
        void refreshCollectionState();
        void refreshNotificationsState();
        return { success: true, rewardLabel: res.rewardLabel };
      }
      return { success: false, error: res.error || 'Could not claim seasonal milestone.' };
    } finally {
      claimingLocksRef.current.delete(lockKey);
    }
  };

  const unlockSeasonElite = async (): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await unlockSeasonEliteServer(uid);
    if (res.ok && res.data) {
      setSeasonState(res.data);
      sound.playVictory();
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 }, colors: ['#FFB547', '#00E5FF', '#A3FF12'] });
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not unlock Premium Battle Pass.' };
  };

  const initSeasonPremiumCheckout = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await initSeasonPremiumCheckoutServer(uid);
    if (res.ok) {
      if (res.data) setSeasonState(res.data);
      return {
        success: true,
        alreadyUnlocked: res.alreadyUnlocked,
        order: res.order,
      };
    }
    return {
      success: false,
      error:
        res.error ||
        'Paid Battle Pass checkout has been retired. Reach Level 35 to unlock free.',
    };
  };

  const confirmSeasonPremiumCheckout = async (orderId: string, paymentReference?: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await confirmSeasonPremiumCheckoutServer(uid, orderId, paymentReference);
    if (res.ok && res.data) {
      setSeasonState(res.data);
      sound.playVictory();
      confetti({ particleCount: 100, spread: 80, origin: { y: 0.55 }, colors: ['#FFB547', '#00E5FF', '#A3FF12'] });
      return {
        success: true,
        alreadyUnlocked: res.alreadyUnlocked,
        receipt: res.receipt,
      };
    }
    return {
      success: false,
      error:
        res.error ||
        'Paid Battle Pass checkout has been retired. Reach Level 35 to unlock free.',
    };
  };

  // --- EXPANSION 3.0 & AAA-15 ACTIONS ---
  const applyWalletSync = (w?: PlayerWalletState) => {
    if (!w) return;
    setWalletState(w);
    setStats(prev => ({ ...prev, gold: w.goldBalance }));
  };

  const refreshActivityFeed = async (filter: FeedFilter = feedFilter, page: number = 1) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setFeedFilter(filter);
    setFeedLoading(true);
    try {
      const res = await fetchFeedPostsServer({ userId: uid, filter, page, limit: 15 });
      if (res.ok && res.data) {
        setFeedData(prev =>
          page > 1 && prev
            ? { ...res.data!, posts: [...prev.posts, ...res.data!.posts] }
            : res.data!
        );
      }
    } finally {
      setFeedLoading(false);
    }
  };

  const shareFeedWorkoutNote = async (params: {
    verifiedRef: string;
    title: string;
    summary: string;
    highlightValue?: string;
    commentPermission?: FeedCommentPermission;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await shareFeedWorkoutNoteServer({ ...params, userId: uid, username: user.username });
    if (res.ok) {
      await refreshActivityFeed(feedFilter, 1);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const reactToFeedPost = async (postId: string, emoji: FeedReactionKey) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await reactToFeedPostServer({ userId: uid, username: user.username, postId, emoji });
    if (res.ok && res.post) {
      setFeedData(prev =>
        prev ? { ...prev, posts: prev.posts.map(p => (p.id === postId ? res.post! : p)) } : prev
      );
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const commentOnFeedPost = async (postId: string, body: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await commentOnFeedPostServer({ userId: uid, username: user.username, postId, body });
    if (res.ok && res.post) {
      setFeedData(prev =>
        prev ? { ...prev, posts: prev.posts.map(p => (p.id === postId ? res.post! : p)) } : prev
      );
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const deleteFeedPost = async (postId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await deleteFeedPostServer(uid, postId);
    if (res.ok) {
      setFeedData(prev =>
        prev ? { ...prev, posts: prev.posts.filter(p => p.id !== postId) } : prev
      );
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const updateFeedCommentPermission = async (postId: string, permission: FeedCommentPermission) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await updateFeedCommentPermissionServer({
      userId: uid,
      postId,
      commentPermission: permission,
    });
    if (res.ok && res.post) {
      setFeedData(prev =>
        prev ? { ...prev, posts: prev.posts.map(p => (p.id === postId ? res.post! : p)) } : prev
      );
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshWorkoutParties = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    setPartiesLoading(true);
    try {
      const res = await fetchWorkoutPartiesStateServer(uid);
      if (res.ok && res.data) {
        setWorkoutParties([...(res.data.parties || []), ...(res.data.invitedParties || [])]);
        setWorkoutPartyHistory(res.data.history || []);
      }
    } finally {
      setPartiesLoading(false);
    }
  };

  const createWorkoutParty = async (params: {
    title?: string;
    challengeId: string;
    visibility?: 'friends' | 'private' | 'public';
    inviteFriendIds?: string[];
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await createWorkoutPartyServer({
      userId: uid,
      username: user.username,
      title: params.title,
      challengeId: params.challengeId,
      visibility: params.visibility || 'friends',
      inviteFriendIds: params.inviteFriendIds,
    });
    if (res.ok && res.party) {
      setWorkoutParties(prev => [res.party!, ...prev]);
      return { success: true, party: res.party };
    }
    return { success: false, error: res.error };
  };

  const joinWorkoutPartyByCode = async (roomCode: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await joinWorkoutPartyServer({
      userId: uid,
      username: user.username,
      roomCode,
    });
    if (res.ok && res.party) {
      await refreshWorkoutParties();
      return { success: true, party: res.party };
    }
    return { success: false, error: res.error };
  };

  const inviteToWorkoutParty = async (partyId: string, inviteeId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await inviteToWorkoutPartyServer({
      userId: uid,
      partyId,
      friendId: inviteeId,
    });
    if (res.ok) {
      await refreshWorkoutParties();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const startWorkoutParty = async (partyId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await startWorkoutPartyServer(uid, partyId);
    if (res.ok && res.party) {
      setWorkoutParties(prev => prev.map(p => (p.id === partyId ? res.party! : p)));
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const saveWorkoutPartySummary = async (partyId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await saveWorkoutPartySummaryServer(uid, partyId);
    if (res.ok) {
      await refreshWorkoutParties();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const leaveWorkoutParty = async (partyId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await leaveWorkoutPartyServer(uid, partyId);
    if (res.ok) {
      await refreshWorkoutParties();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const submitWorkoutPartyProgress = async (
    partyId: string,
    verifiedSessionId: string,
    params: { durationMinutes?: number; repetitions?: number; verifiedWithAetherVision?: boolean }
  ) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await submitWorkoutPartyProgressServer({
      userId: uid,
      partyId,
      verifiedSessionId,
      durationMinutes: params.durationMinutes,
      repetitions: params.repetitions,
      verifiedWithAetherVision: params.verifiedWithAetherVision,
    });
    if (res.ok) {
      await refreshWorkoutParties();
      void refreshFriendshipsExtended();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const sendWorkoutPartyMessage = async (
    partyId: string,
    content: string,
    kind: 'message' | 'reaction' = 'message'
  ) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await sendWorkoutPartyMessageServer({
      userId: uid,
      username: user.username,
      partyId,
      content,
      kind,
    });
    if (res.ok && res.party) {
      setWorkoutParties(prev => prev.map(p => (p.id === partyId ? res.party! : p)));
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshCosmeticsState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchCosmeticsStateServer(uid);
    if (res.ok && res.state) setCosmeticsState(res.state);
  };

  const equipCosmetic = async (cosmeticId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await equipCosmeticServer(uid, cosmeticId);
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const unequipCosmeticSlot = async (slot: CosmeticSlot) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await unequipCosmeticSlotServer(uid, slot);
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const claimCosmeticMilestone = async (milestoneId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await claimCosmeticMilestoneServer(uid, milestoneId);
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      sound.playVictory();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const saveLoadout = async (
    loadout: Partial<PlayerLoadout> & { name: string; context: 'default' | 'competition' }
  ) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await saveLoadoutServer({ userId: uid, loadout });
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const equipLoadout = async (loadoutId: string, applyAs: 'default' | 'competition' = 'default') => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await equipLoadoutServer(uid, loadoutId, applyAs);
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const duplicateLoadout = async (loadoutId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await duplicateLoadoutServer(uid, loadoutId);
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const deleteLoadout = async (loadoutId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await deleteLoadoutServer(uid, loadoutId);
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const saveHumanAvatarConfig = async (
    humanPatch: Partial<import('../types/game').HumanAvatarConfig>
  ): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };

    const mergedHuman = resolveHumanAvatarConfig(
      {
        ...(cosmeticsState?.appearance || {
          hairstyleId: 'hair_warden_crest',
          outfitId: 'outfit_novice_tunic',
          colorId: 'color_obsidian_gold',
          frameId: 'frame_bronze_crest',
          bannerId: 'banner_nightfall_keep',
          auraId: 'aura_none_embers',
        }),
        human: {
          ...resolveHumanAvatarConfig(cosmeticsState?.appearance, selectedHeroId, user?.characterClass),
          ...humanPatch,
        },
      },
      selectedHeroId,
      user?.characterClass
    );

    const res = await saveHumanAvatarConfigServer(uid, mergedHuman);
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}human_config_${uid}`, JSON.stringify(mergedHuman));
      } catch {
        // ignore
      }
      if (isSupabaseConfigured()) {
        void saveClientPreferencesServer({
          humanConfig: mergedHuman,
          savedAt: new Date().toISOString(),
        });
      }
      sound.playClick();
      return { success: true };
    }

    // Offline / unauthenticated local fallback when no server ledger responded
    if (!isSupabaseConfigured()) {
      setCosmeticsState(prev => {
        const base: PlayerCosmeticState = prev || {
          userId: uid,
          unlockedIds: MODERN_EQUIPMENT_CATALOG.filter(e => e.starter).map(e => e.id),
          unlockedDetails: {},
          appearance: {
            hairstyleId: 'hair_warden_crest',
            outfitId: 'outfit_novice_tunic',
            colorId: 'color_obsidian_gold',
            frameId: 'frame_bronze_crest',
            bannerId: 'banner_nightfall_keep',
            auraId: 'aura_none_embers',
            human: mergedHuman,
          },
          claimedMilestoneIds: [],
        };
        return {
          ...base,
          appearance: { ...base.appearance, human: mergedHuman },
        };
      });
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}human_config_${uid}`, JSON.stringify(mergedHuman));
      } catch {
        // ignore
      }
      return { success: true };
    }

    return { success: false, error: res.error || 'Could not save character appearance.' };
  };

  const unlockModernGear = async (
    itemId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await unlockModernGearServer(uid, itemId);
    if (res.ok && res.state) {
      setCosmeticsState(res.state);
      if (res.wallet) applyWalletSync(res.wallet);
      sound.playVictory();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not unlock equipment.' };
  };

  const refreshCommunityDecisions = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchCommunityDecisionsServer(uid);
    if (res.ok) {
      setCommunityDecisionPolls(res.activePolls || []);
      setCommunityDecisionArchive(res.archivePolls || []);
    }
  };

  const castCommunityDecisionVote = async (pollId: string, optionIds: string[]) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await castCommunityDecisionVoteServer({ userId: uid, pollId, optionIds });
    if (res.ok && res.poll) {
      setCommunityDecisionPolls(prev => prev.map(p => (p.id === pollId ? res.poll! : p)));
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const reportCommunityDecisionPoll = async (pollId: string, reason: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await reportCommunityDecisionPollServer({ userId: uid, pollId, reason });
    return { success: res.ok, error: res.error };
  };

  const refreshTrophyShowcase = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchTrophiesAndHiddenServer(uid);
    if (res.ok && res.state) setTrophyShowcase(res.state);
    if (res.ok && res.hiddenAchievements) setHiddenAchievements(res.hiddenAchievements);
  };

  const updatePinnedTrophies = async (pinnedIds: string[]) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await updatePinnedTrophiesServer(uid, pinnedIds);
    if (res.ok && res.state) {
      setTrophyShowcase(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshTerritoryWars = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchTerritoryWarsStateServer(uid);
    if (res.ok && res.data) setTerritoryWarsState(res.data);
  };

  const registerGuildTerritoryWar = async (
    guildId: string,
    guildName: string,
    guildTag: string,
    membersCount: number
  ) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await registerGuildTerritoryWarServer({
      userId: uid,
      guildId,
      guildName,
      guildTag,
      membersCount,
    });
    if (res.ok && res.data) {
      setTerritoryWarsState(res.data);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const selectTerritoryMission = async (territoryId: string, stance: TerritoryMissionStance) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await selectTerritoryMissionServer({ userId: uid, territoryId, stance });
    if (res.ok && res.data) {
      setTerritoryWarsState(res.data);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const claimCommunityChallenge = async (challengeId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await claimCommunityChallengeServer(uid, challengeId);
    if (res.ok && res.data) {
      setCommunityEventState(res.data);
      if (res.rewards && ((res.rewards.xp || 0) > 0 || (res.rewards.gold || 0) > 0)) {
        if (isSupabaseConfigured()) {
          const evtId = res.data.event?.id || communityEventState?.event?.id || 'cur';
          const syncRes = await syncExternalActivityRewardToSupabaseServer({
            sourceType: 'community_challenge',
            rewardKey: `ce_ch:${evtId}:${challengeId}`,
            xpAwarded: res.rewards.xp || 0,
            goldAwarded: res.rewards.gold || 0,
            label: 'Community Challenge Completed',
          });
          if (!syncRes.ok || !syncRes.data?.profile) {
            return {
              success: false,
              error:
                syncRes.error ||
                syncRes.data?.error ||
                'Could not persist Community Challenge reward to database. Please retry.',
            };
          }
          syncProfileWithCelebration(syncRes.data.profile);
        } else {
          applyCentralRewardGrant(
            'Community Challenge Completed',
            res.rewards.xp || 0,
            res.rewards.gold || 0
          );
        }
      }
      sound.playQuestComplete();
      void refreshCardsState();
      void refreshIdentityState();
      void refreshCosmeticsState();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshCardsState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchCardsStateServer(uid);
    if (res.ok && res.state) setCardsState(res.state);
    if (res.ok && res.wallet) applyWalletSync(res.wallet);
  };

  const openCardPack = async (packId: string, currency: 'gold' = 'gold') => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await openCardPackServer({ userId: uid, packId, currency });
    if (res.ok && res.state) {
      setCardsState(res.state);
      applyWalletSync(res.wallet);
      sound.playVictory();
      void refreshCollectionState();
      void refreshIdentityState();
      return {
        success: true,
        drawnCards: res.drawnCards,
        totalBonusGoldGranted: res.totalBonusGoldGranted,
      };
    }
    return { success: false, error: res.error };
  };

  const setFavoriteCards = async (cardIds: string[]) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await setFavoriteCardsServer(uid, cardIds);
    if (res.ok && res.state) {
      setCardsState(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const claimCardAchievement = async (achievementId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await claimCardAchievementServer(uid, achievementId);
    if (res.ok && res.state) {
      setCardsState(res.state);
      applyWalletSync(res.wallet);
      sound.playVictory();
      void refreshIdentityState();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshMarketplaceState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchMarketplaceStateServer(uid);
    if (res.ok && res.state) {
      setMarketplaceState(res.state);
      applyWalletSync(res.state.wallet);
    }
  };

  const toggleMarketplaceWishlist = async (itemId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await toggleMarketplaceWishlistServer(uid, itemId);
    if (res.ok && res.state) {
      setMarketplaceState(res.state);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const purchaseMarketplaceItem = async (itemId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await purchaseMarketplaceItemServer(uid, itemId);
    if (res.ok && res.state) {
      setMarketplaceState(res.state);
      applyWalletSync(res.state.wallet);
      sound.playVictory();
      void refreshCosmeticsState();
      void refreshIdentityState();
      void refreshCardsState();
      void refreshCollectionState();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const attemptMarketplaceRmCheckout = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return { ok: false, error: 'Authentication required.' };
    return attemptMarketplaceRmCheckoutServer(uid);
  };

  // --- STORE ANIMATION EFFECTS, AVATAR STORAGE & HERO ENTITLEMENT ---
  const refreshAnimationEffectsState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchAnimationEffectsStateServer(uid);
    if (res.ok && res.state) {
      setAnimationEffectsState(res.state);
      if (res.wallet) applyWalletSync(res.wallet);
    }
  };

  const purchaseAnimationEffect = async (effectId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await purchaseAnimationEffectServer({ userId: uid, effectId });
    if (res.ok && res.state) {
      setAnimationEffectsState(res.state);
      if (res.wallet) applyWalletSync(res.wallet);
      sound.playVictory();
      return { success: true };
    }
    return { success: false, error: res.error || 'Purchase failed.' };
  };

  const equipAnimationEffect = async (slot: AnimationEffectSlot, effectId: string | null) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await equipAnimationEffectServer({ userId: uid, slot, effectId });
    if (res.ok && res.state) {
      setAnimationEffectsState(res.state);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not update slot.' };
  };

  const refreshHeroEntitlement = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchHeroEntitlementStatusServer(uid);
    if (res.ok && res.status) {
      setHeroEntitlement(res.status);
    }
  };

  const uploadProfileAvatar = async (params: {
    fileBlob: Blob;
    dataUrl: string;
    mimeType: string;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await uploadProfileAvatarServer({
      userId: uid,
      fileBlob: params.fileBlob,
      dataUrl: params.dataUrl,
      mimeType: params.mimeType,
    });
    if (!res.ok || !res.avatarUrl) {
      return { success: false, error: res.error || 'Could not save profile picture.' };
    }
    const nextNitro = normalizeNitroProfile({
      ...(user.nitroProfile || {}),
      customAvatarUrl: res.avatarUrl,
    });
    await updateUser({
      avatar: res.avatarUrl,
      nitroProfile: nextNitro,
    });
    return { success: true, avatarUrl: res.avatarUrl };
  };

  const removeProfileAvatar = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await removeProfileAvatarServer(uid);
    if (!res.ok) {
      return { success: false, error: res.error || 'Could not remove profile picture.' };
    }
    const nextNitro = normalizeNitroProfile({
      ...(user.nitroProfile || {}),
      customAvatarUrl: null,
    });
    await updateUser({
      avatar: '',
      googleAvatar: undefined,
      nitroProfile: nextNitro,
    });
    return { success: true };
  };

  const refreshCollectionState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchCollectionCompletionServer(uid);
    if (res.ok && res.state) setCollectionState(res.state);
  };

  const claimCollectionMilestone = async (milestoneId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await claimCollectionMilestoneServer(uid, milestoneId);
    if (res.ok && res.state) {
      setCollectionState(res.state);
      applyWalletSync(res.wallet);
      sound.playVictory();
      void refreshCosmeticsState();
      void refreshIdentityState();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshFriendshipsExtended = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchFriendshipsStateServer(uid);
    if (res.ok && res.friendships) setFriendshipLevels(res.friendships);
  };

  const claimFriendshipCoopMission = async (friendId: string, missionId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await claimFriendshipCoopMissionServer(uid, friendId, missionId);
    if (res.ok && res.record) {
      await refreshFriendshipsExtended();
      sound.playVictory();
      void refreshIdentityState();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshPrestigeState = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchPrestigeStateServer(uid);
    if (res.ok && res.state) setPrestigeState(res.state);
  };

  const unlockPrestigeTier = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await unlockPrestigeTierServer(uid, stats.level);
    if (res.ok && res.state) {
      setPrestigeState(res.state);
      sound.playVictory();
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 }, colors: ['#FFB547', '#00E5FF', '#A3FF12'] });
      void refreshIdentityState();
      void refreshCosmeticsState();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const claimPrestigeChallenge = async (challengeId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await claimPrestigeChallengeServer(uid, challengeId);
    if (res.ok && res.state) {
      setPrestigeState(res.state);
      sound.playQuestComplete();
      void refreshMarketplaceState();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshSeasonalRecap = async (seasonId?: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchSeasonalRecapServer(uid, seasonId);
    if (res.ok && res.recap) setSeasonalRecap(res.recap);
  };

  const updateSeasonalRecapVisibility = async (visibility: SeasonalStatVisibility) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await updateSeasonalRecapVisibilityServer(uid, visibility);
    if (res.ok && res.recap) {
      setSeasonalRecap(res.recap);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const claimRankedDivisionReward = async (division: RankedDivisionName) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await claimRankedDivisionRewardServer(uid, division);
    if (res.ok) {
      sound.playVictory();
      await refreshRivalsState();
      void refreshIdentityState();
      void refreshCosmeticsState();
      return { success: true, rewardTitleName: res.rewardTitleName };
    }
    return { success: false, error: res.error };
  };

  const refreshTournaments = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchTournamentsStateServer(uid);
    if (res.ok && res.tournaments) setTournaments(res.tournaments);
  };

  const createTournament = async (params: {
    title: string;
    subtitle?: string;
    mode: CompetitiveRivalMode;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await createTournamentServer({ ...params, userId: uid, username: user.username });
    if (res.ok && res.tournaments) {
      setTournaments(res.tournaments);
      sound.playClick();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const joinTournament = async (tournamentId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await joinTournamentServer({ userId: uid, tournamentId, username: user.username });
    if (res.ok && res.tournaments) {
      setTournaments(res.tournaments);
      sound.playVictory();
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const refreshSpectatorMatches = async () => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) return;
    const res = await fetchSpectatorMatchesServer(uid);
    if (res.ok) {
      setSpectatorMatches(res.matches || []);
      setFollowedCompetitorIds(res.followedCompetitorIds || []);
    }
  };

  const sendSpectatorCheer = async (params: {
    matchId: string;
    targetUserId: string;
    emoji: string;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await sendSpectatorCheerServer({
      userId: uid,
      matchId: params.matchId,
      targetUserId: params.targetUserId,
      emoji: params.emoji,
      spectatorName: user.username,
    });
    if (res.ok && res.match) {
      setSpectatorMatches(prev => prev.map(m => (m.matchId === res.match!.matchId ? res.match! : m)));
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const toggleFollowCompetitor = async (targetUserId: string) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await toggleFollowCompetitorServer(uid, targetUserId);
    if (res.ok && res.followedCompetitorIds) {
      setFollowedCompetitorIds(res.followedCompetitorIds);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const giveEndorsement = async (params: {
    targetUserId: string;
    category: EndorsementCategory;
    note?: string;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if ((!uid || !user) && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid || !user) return { success: false, error: 'Authentication required.' };
    const res = await giveEndorsementServer({
      userId: uid,
      targetUserId: params.targetUserId,
      category: params.category,
      note: params.note,
      username: user.username,
    });
    if (res.ok) {
      sound.playClick();
      return { success: true, summary: res.summary };
    }
    return { success: false, error: res.error };
  };

  const reportEndorsementAbuse = async (params: {
    targetUserId: string;
    endorsementId?: string;
    reason: string;
  }) => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid && !requireSignInToSave()) return { success: false, error: 'Sign in to save progress and claim rewards.' };
    if (!uid) return { success: false, error: 'Authentication required.' };
    const res = await reportEndorsementAbuseServer({ userId: uid, ...params });
    return { success: res.ok, error: res.error };
  };

  // --- POLISH 2.0 PHASE 4: ADVANCED LEADERBOARDS ---
  const queryAdvancedLeaderboard = async (
    scope: LeaderboardScope,
    page: number = 1,
    limit: number = 20
  ): Promise<{
    ok: boolean;
    data?: AdvancedLeaderboardResponse;
    isLiveBackend: boolean;
    error?: string;
  }> => {
    const uid = activeSessionUserIdRef.current || user?.id;
    if (!uid) {
      return { ok: false, isLiveBackend: false, error: 'Authentication required.' };
    }

    let supabaseEntries: LeaderboardEntry[] = [];
    let isLiveBackend = false;
    if (
      unifiedBackendReady &&
      (scope === 'global' ||
        scope === 'weekly' ||
        scope === 'monthly' ||
        scope === 'guild' ||
        scope === 'friends')
    ) {
      const srv = await fetchLeaderboardServer(scope, 50, 0);
      if (srv.ok && srv.data) {
        supabaseEntries = srv.data;
        isLiveBackend = true;
      }
    }

    const res = await queryAdvancedLeaderboardServer({
      userId: uid,
      scope,
      page,
      limit,
      supabaseEntries,
    });
    if (res.ok && res.data) {
      return { ok: true, data: res.data, isLiveBackend: true };
    }
    return { ok: false, isLiveBackend, error: res.error || 'Could not load leaderboard.' };
  };

  // --- GLOBAL PREMIUM PRE-REGISTRATION & LIVE COUNTER ---
  const refreshPremiumCampaign = async (countryOverride?: string | null) => {
    setPremiumLoading(true);
    const effectiveCountry =
      countryOverride !== undefined ? countryOverride : selectedPremiumCountry;
    const res = await fetchPremiumCampaignSummaryServer(effectiveCountry);
    setPremiumCampaign(res.data);
    setPremiumLoading(false);
  };

  const setPremiumCountryCode = async (countryCode: string) => {
    const normalized = normalizeCountryCode(countryCode);
    setSelectedPremiumCountryState(normalized);
    try {
      localStorage.setItem(PREMIUM_COUNTRY_OVERRIDE_KEY, normalized);
    } catch {
      // ignore
    }
    await refreshPremiumCampaign(normalized);
  };

  const requestPreRegisterFlow = (countryOverride?: string | null) => {
    if (countryOverride) {
      const normalized = normalizeCountryCode(countryOverride);
      setSelectedPremiumCountryState(normalized);
      try {
        localStorage.setItem(PREMIUM_COUNTRY_OVERRIDE_KEY, normalized);
      } catch {
        // ignore
      }
      void refreshPremiumCampaign(normalized);
    }
    if (!isAuthenticated || !user) {
      setPendingPremiumPreregIntent(true);
      try {
        localStorage.setItem(PENDING_PREMIUM_INTENT_KEY, 'true');
      } catch {
        // ignore
      }
      setShowAuthModal(true, 'register');
      return;
    }
    setShowPremiumPreRegModal(true);
  };

  const preRegisterForPremium = async (params?: {
    countryCode?: string;
    detectionMethod?: PremiumCountryDetectionMethod;
    termsAccepted?: boolean;
  }): Promise<{
    success: boolean;
    duplicate?: boolean;
    error?: string;
    registration?: PremiumPreRegistrationRecord | null;
  }> => {
    if (!isAuthenticated || !user) {
      requestPreRegisterFlow(params?.countryCode);
      return { success: false, error: 'Please sign in or create an account to pre-register.' };
    }
    const countryCode = normalizeCountryCode(
      params?.countryCode ||
        selectedPremiumCountry ||
        premiumCampaign?.selectedPricing?.countryCode ||
        'GLOBAL'
    );
    const detectionMethod: PremiumCountryDetectionMethod =
      params?.detectionMethod ||
      (selectedPremiumCountry ? 'manual' : premiumCampaign?.detectionMethod || 'locale_timezone');

    const res = await submitPremiumPreRegistrationServer({
      userId: user.id,
      username: user.username,
      countryCode,
      detectionMethod,
      termsAccepted: params?.termsAccepted === true,
    });

    if (res.ok && res.registration) {
      setMyPremiumPreReg(res.registration);
      if (typeof res.totalRegistered === 'number') {
        const nextTotal = res.totalRegistered;
        setPremiumCampaign(prev =>
          prev
            ? {
                ...prev,
                totalRegistered: nextTotal,
                milestones:
                  res.milestones && res.milestones.length > 0
                    ? res.milestones
                    : prev.milestones.map(m => ({ ...m, achieved: nextTotal >= m.targetCount })),
                checkedAt: new Date().toISOString(),
              }
            : prev
        );
      } else {
        void refreshPremiumCampaign(countryCode);
      }
      sound.playVictory();
      void refreshNotificationsState();
      pushCyberToast({
        title: 'Premium Pre-Registration Confirmed',
        message: `Spot reserved for ${res.registration.countryName}. No Gold or money was charged.`,
        rarity: 'legendary',
        badgeText: 'Premium',
        navigateTab: 'premium',
      });
      return { success: true, registration: res.registration };
    }

    if (res.duplicate && res.registration) {
      setMyPremiumPreReg(res.registration);
    }
    return {
      success: false,
      duplicate: res.duplicate,
      error: res.error || 'Could not complete Premium pre-registration.',
      registration: res.registration,
    };
  };

  const cancelPremiumPreRegistration = async (): Promise<{
    success: boolean;
    error?: string;
  }> => {
    if (!isAuthenticated || !user) {
      return { success: false, error: 'Authentication required.' };
    }
    const res = await cancelPremiumPreRegistrationServer(user.id);
    if (res.ok) {
      setMyPremiumPreReg(res.registration || null);
      if (typeof res.totalRegistered === 'number') {
        const nextTotal = res.totalRegistered;
        setPremiumCampaign(prev =>
          prev
            ? {
                ...prev,
                totalRegistered: nextTotal,
                milestones:
                  res.milestones && res.milestones.length > 0
                    ? res.milestones
                    : prev.milestones.map(m => ({ ...m, achieved: nextTotal >= m.targetCount })),
              }
            : prev
        );
      } else {
        void refreshPremiumCampaign();
      }
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not cancel pre-registration.' };
  };

  const attemptFuturePremiumCheckout = async (
    planInterval: PremiumPlanInterval,
    countryCode?: string
  ) => {
    return initFutureRazorpayCheckoutServer({
      userId: user?.id,
      planInterval,
      countryCode:
        countryCode ||
        selectedPremiumCountry ||
        premiumCampaign?.selectedPricing?.countryCode ||
        'GLOBAL',
    });
  };

  // Initial public Premium campaign hydration + live global counter refresh
  useEffect(() => {
    void refreshPremiumCampaign();
  }, []);

  useEffect(() => {
    const shouldPoll =
      !isAuthenticated ||
      activeTab === 'premium' ||
      activeTab === 'dashboard' ||
      showPremiumPreRegModal;
    if (!shouldPoll) return;

    const timer = setInterval(() => {
      void fetchPremiumLiveCountServer().then(res => {
        if (res.ok && typeof res.totalRegistered === 'number') {
          const nextTotal = res.totalRegistered;
          setPremiumCampaign(prev =>
            prev
              ? {
                  ...prev,
                  totalRegistered: nextTotal,
                  milestones:
                    res.milestones && res.milestones.length > 0
                      ? res.milestones
                      : prev.milestones.map(m => ({
                          ...m,
                          achieved: nextTotal >= m.targetCount,
                        })),
                  checkedAt: new Date().toISOString(),
                }
              : prev
          );
        }
      });
    }, 15000);

    return () => clearInterval(timer);
  }, [isAuthenticated, activeTab, showPremiumPreRegModal]);

  return (
    <GameContext.Provider
      value={{
        user,
        isAuthLoading,
        isAuthenticated,
        stats,
        habits,
        quests,
        buffs,
        kingdoms,
        fitnessSessions,
        meals,
        waterGlasses,
        achievements,
        guilds,
        chatMessages,
        transactions,
        shopItems,
        friends,
        blockedUsers,
        guildInvites,
        selectedPublicProfileId,
        notifications,
        unreadNotificationsCount,
        unifiedBackendReady,
        activeTab,
        socialSubTab,
        setSocialSubTab,
        characterSubTab,
        setCharacterSubTab,
        guildsSubTab,
        setGuildsSubTab,
        eventsSubTab,
        setEventsSubTab,
        progressionSubTab,
        setProgressionSubTab,
        questHubSubTab,
        setQuestHubSubTab,
        visionSubTab,
        setVisionSubTab,
        identityState,
        identityLoading,
        refreshIdentityState,
        syncVerifiedIdentitySnapshot,
        selectIdentityTitle,
        selectSecondaryIdentityTitle,
        featureIdentityBadges,
        claimGlobalRareBadge,
        notificationPreferences,
        notificationCategoryCounts,
        refreshNotificationsState,
        saveServerNotificationPreferences,
        dismissNotification,
        navigateFromNotification,
        seasonState,
        seasonLoading,
        refreshSeasonState,
        claimSeasonChallenge,
        claimSeasonMilestone,
        unlockSeasonElite,
        initSeasonPremiumCheckout,
        confirmSeasonPremiumCheckout,
        feedData,
        feedFilter,
        feedLoading,
        refreshActivityFeed,
        shareFeedWorkoutNote,
        reactToFeedPost,
        commentOnFeedPost,
        deleteFeedPost,
        updateFeedCommentPermission,
        workoutParties,
        workoutPartyHistory,
        partiesLoading,
        refreshWorkoutParties,
        createWorkoutParty,
        joinWorkoutPartyByCode,
        inviteToWorkoutParty,
        startWorkoutParty,
        saveWorkoutPartySummary,
        leaveWorkoutParty,
        submitWorkoutPartyProgress,
        sendWorkoutPartyMessage,
        cosmeticsState,
        refreshCosmeticsState,
        equipCosmetic,
        unequipCosmeticSlot,
        claimCosmeticMilestone,
        saveHumanAvatarConfig,
        unlockModernGear,
        saveLoadout,
        equipLoadout,
        duplicateLoadout,
        deleteLoadout,
        communityDecisionPolls,
        communityDecisionArchive,
        refreshCommunityDecisions,
        castCommunityDecisionVote,
        reportCommunityDecisionPoll,
        trophyShowcase,
        hiddenAchievements,
        refreshTrophyShowcase,
        updatePinnedTrophies,
        territoryWarsState,
        refreshTerritoryWars,
        registerGuildTerritoryWar,
        selectTerritoryMission,
        claimCommunityChallenge,
        walletState,
        cardsState,
        refreshCardsState,
        openCardPack,
        setFavoriteCards,
        claimCardAchievement,
        marketplaceState,
        refreshMarketplaceState,
        toggleMarketplaceWishlist,
        purchaseMarketplaceItem,
        attemptMarketplaceRmCheckout,
        collectionState,
        refreshCollectionState,
        claimCollectionMilestone,
        friendshipLevels,
        refreshFriendshipsExtended,
        claimFriendshipCoopMission,
        prestigeState,
        refreshPrestigeState,
        unlockPrestigeTier,
        claimPrestigeChallenge,
        seasonalRecap,
        refreshSeasonalRecap,
        updateSeasonalRecapVisibility,
        claimRankedDivisionReward,
        tournaments,
        refreshTournaments,
        createTournament,
        joinTournament,
        spectatorMatches,
        followedCompetitorIds,
        refreshSpectatorMatches,
        sendSpectatorCheer,
        toggleFollowCompetitor,
        giveEndorsement,
        reportEndorsementAbuse,
        queryAdvancedLeaderboard,
        skillTreeState,
        skillTreeLoading,
        lastSkillAwardBanner,
        dismissSkillAwardBanner,
        refreshSkillTreeState,
        reconcileSkillTree,
        unlockSkillNode,
        upgradeConstellationNode,
        claimSkillMilestone,
        logVerifiedStudySession,
        dungeonState,
        dungeonLoading,
        refreshDungeonState,
        equipDungeonLoadout,
        startDungeonBattle,
        saveDungeonProgress,
        clearDungeonRoom,
        failDungeonEncounter,
        playDungeonTurn,
        resetDungeonBattle,
        weeklyBossState,
        weeklyBossLoading,
        refreshWeeklyBossState,
        claimWeeklyBossReward,
        rivalsState,
        rivalsLoading,
        refreshRivalsState,
        joinRivalsQuickMatch,
        cancelRivalsQuickMatch,
        challengeFriendRival,
        respondRivalInvite,
        cancelRivalInvite,
        confirmRivalReady,
        submitBattleReps,
        heartbeatRivalBattle,
        disconnectRivalBattle,
        claimRivalBattleReward,
        blockRivalUser,
        mentorMessages,
        mentorQuests,
        mentorWeeklyAnalysis,
        mentorLoading,
        mentorError,
        refreshAiMentorState,
        sendAiMentorMessage,
        requestMentorWeeklyAnalysis,
        acceptMentorQuest,
        communityEventState,
        communityEventLoading,
        refreshCommunityEventState,
        claimCommunityMilestone,
        museumData,
        museumLoading,
        refreshMuseumRecords,
        reconcileMuseum,
        inspectPlayerMuseumRecords,
        fitnessIntelState,
        fitnessIntelLoading,
        fitnessTimeframe,
        mentorWorkoutRec,
        mentorProgressAnalysis,
        mentorDailyGuidance,
        refreshFitnessIntelligence,
        saveFitnessProfile,
        logStructuredWorkout,
        editStructuredWorkout,
        deleteStructuredWorkout,
        fetchWorkoutAuditTrail,
        generateFitnessTrainingPlan,
        updatePlannedWorkoutSession,
        requestMentorWorkoutRecommendation,
        requestMentorProgressAnalysis,
        requestMentorDailyGuidance,
        dynamicDailyQuests,
        dynamicQuestHistory,
        aiMentorMemory,
        isGeneratingDailyQuests,
        questGenerationError,
        mentorGreeting,
        generateTodaysAiQuests,
        submitDynamicQuestEvidence,
        claimDynamicQuest,
        dailyReport,
        isGeneratingDailyReport,
        dailyReportError,
        generateTodaysDailyReport,
        hallOfLegends,
        legendAnnouncements,
        recentGlobalUnlockCelebration,
        hallLoading,
        equippedLegendMap,
        refreshHallOfLegends,
        claimGlobalExclusiveAchievement,
        equipGlobalLegendTitle,
        dismissGlobalUnlockCelebration,
        showAuthModal,
        authMode,
        activeBuffs,
        selectedHeroId,
        heroLocked,
        heroSelectedAt,
        heroEntitlement,
        refreshHeroEntitlement,
        showHeroSelectModal,
        setShowHeroSelectModal,
        selectPlayableHero,
        animationEffectsState,
        activeAnimationFx,
        triggerAnimationFx,
        refreshAnimationEffectsState,
        purchaseAnimationEffect,
        equipAnimationEffect,
        uploadProfileAvatar,
        removeProfileAvatar,
        rpgAttributes,
        reclaimHonorQuest,
        claimReclaimHonorReward,
        campaignProgress,
        evaluateChapterRequirements,
        claimCampaignChapterReward,
        tutorialState,
        startTutorial,
        nextTutorialStep,
        prevTutorialStep,
        skipTutorial,
        completeTutorial,
        cloudStatus,
        lastSavedAt,
        showMigrationModal,
        migrationSummary,
        showSupabaseConfigModal,
        setShowSupabaseConfigModal,
        setActiveTab,
        setShowAuthModal,
        authError,
        clearAuthError,
        authCallbackError,
        clearAuthCallbackError,
        loginWithSupabase,
        loginWithGoogleWithSupabase,
        registerWithSupabase,
        resetPasswordWithSupabase,
        logout,
        recheckAuthSession,
        performMigration,
        skipMigration,
        triggerManualCloudSave,
        updateUser,
        finishOnboarding,
        toggleHabitComplete,
        createHabit,
        deleteHabit,
        isHabitClaimedForCurrentPeriod,
        claimQuest,
        purchaseShopItem,
        activateBuff,
        logFitnessSession,
        logMeal,
        deleteMeal,
        addWaterGlass,
        resetWaterGlasses,
        startBossBattle,
        attackBoss,
        discoverBossWeakness,
        resetBossBattle,
        claimAchievement,
        openPublicProfile,
        closePublicProfile,
        getPublicPlayerProfile,
        refreshSocialState,
        fetchLeaderboard,
        sendChatMessage,
        reportChatMessage,
        toggleGuildMembership,
        leaveGuild,
        createGuild,
        getGuildDetails,
        requestJoinGuild,
        respondGuildRequest,
        inviteToGuild,
        respondGuildInvite,
        disbandGuild,
        updateGuildDetails,
        manageGuildMember,
        createGuildChallenge,
        searchChampions,
        sendFriendRequest,
        cancelFriendRequest,
        respondFriendRequest,
        removeFriend,
        blockUser,
        unblockUser,
        markNotificationRead,
        toggleSound,
        resetAllData,
        exportData,
        myManualPresence,
        myEffectivePresence,
        autoAwayEnabled,
        autoAwayMinutes,
        presenceMap,
        setManualPresenceStatus,
        updatePresencePreferences,
        getPlayerPresence,
        queryPresencesBatch,
        previewPublicProfileAs,
        premiumCampaign,
        premiumLoading,
        myPremiumPreReg,
        selectedPremiumCountry,
        showPremiumPreRegModal,
        setShowPremiumPreRegModal,
        pendingPremiumPreregIntent,
        setPremiumCountryCode,
        refreshPremiumCampaign,
        requestPreRegisterFlow,
        preRegisterForPremium,
        cancelPremiumPreRegistration,
        attemptFuturePremiumCheckout,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGame = () => {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return context;
};
