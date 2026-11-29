import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useGame } from '../../context/GameContext';
import { getHeroArtwork } from '../../assets/images';
import { getHeroById } from '../../data/heroesData';
import {
  LayoutDashboard,
  User,
  Apple,
  Camera,
  Flame,
  Trophy,
  Users,
  Settings,
  X,
  Flag,
  Award,
  Crown,
  Lock,
  Landmark,
  Brain,
  Calendar,
  Bell,
  Scroll,
  Swords,
  MessageSquare,
} from 'lucide-react';
import { LegendTitleBadge } from '../Social/LegendTitleBadge';
import { PresenceBadge } from '../Brand/PresenceBadge';
import { LQ_EASE } from '../Motion/RpgMotionPrimitives';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  subtitle?: string;
  goldHighlight?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const {
    activeTab,
    setActiveTab,
    user,
    stats,
    selectedHeroId,
    heroLocked,
    setShowHeroSelectModal,
    friends,
    guildInvites,
    quests,
    achievements,
    dynamicDailyQuests,
    hallOfLegends,
    equippedLegendMap,
    rivalsState,
    unreadNotificationsCount,
    myEffectivePresence,
    seasonState,
  } = useGame();
  const prefersReduced = useReducedMotion();
  const heroDef = getHeroById(selectedHeroId);

  const incomingFriendCount = friends.filter(
    f => f.status === 'pending' && f.direction === 'incoming'
  ).length;
  const pendingRivalsCount = rivalsState?.stats?.pendingIncomingCount || 0;

  const claimableQuestsCount = quests.filter(q => q.completed && !q.claimed).length;
  const claimableAiQuestsCount = dynamicDailyQuests.filter(q => q.completed && !q.claimed).length;
  const claimableAchievementsCount = achievements.filter(a => a.unlocked && !a.claimed).length;
  const eligibleLegendsCount = hallOfLegends.filter(
    h => h.eligibleToClaim && h.status !== 'claimed'
  ).length;
  const claimableProgressionCount =
    claimableQuestsCount + claimableAiQuestsCount + claimableAchievementsCount;

  const claimableSeasonCount = seasonState
    ? Object.values(seasonState.playerProgress.challengeProgress || {}).filter(
        c => c.completed && !c.claimed
      ).length +
      seasonState.season.milestones.filter(
        m =>
          seasonState.playerProgress.seasonXp >= m.requiredSeasonXp &&
          (!seasonState.playerProgress.claimedMilestoneIds.includes(m.id) ||
            (Boolean(seasonState.playerProgress.eliteUnlocked) &&
              Boolean(m.eliteRewardLabel) &&
              !(seasonState.playerProgress.claimedEliteMilestoneIds || []).includes(m.id)))
      ).length
    : 0;

  const equippedLegend = user
    ? user.legendTitle
      ? {
          titleTag: user.legendTitle,
          titleStyle: user.legendTitleStyle || ('gold' as const),
          emblemIcon: user.legendEmblem || 'Crown',
        }
      : equippedLegendMap[user.id]
    : undefined;

  const navGroups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: 'Adventure',
      items: [
        {
          id: 'dashboard',
          label: 'Command Center',
          icon: LayoutDashboard,
        },
        {
          id: 'character',
          label: 'Character Profile',
          subtitle: 'Hero Dossier & Trophies',
          icon: User,
        },
        {
          id: 'progression',
          label: 'Progression',
          subtitle: 'Quests, Achievements & Skills',
          icon: Scroll,
          badge: claimableProgressionCount,
          goldHighlight: claimableProgressionCount > 0,
        },
        {
          id: 'boss-battles',
          label: 'Dungeons',
          subtitle: '10-Tier 2D Boss Trials',
          icon: Flame,
        },
        {
          id: 'museum',
          label: 'Record Museum',
          icon: Landmark,
        },
      ],
    },
    {
      title: 'Wellness',
      items: [
        {
          id: 'vision-training',
          label: 'Vision Training',
          subtitle: 'AI Media, Camera & Meal Vision',
          icon: Camera,
        },
        { id: 'nutrition', label: 'Nutrition & Meal', icon: Apple },
        { id: 'mentor', label: 'AI Fitness Mentor', icon: Brain },
      ],
    },
    {
      title: 'Fellowship',
      items: [
        {
          id: 'social',
          label: 'Social',
          subtitle: 'Leaderboard, Parties & Friends',
          icon: Users,
          badge: incomingFriendCount,
        },
        {
          id: 'chat',
          label: 'Chat',
          subtitle: 'Guild, Tavern & Whispers',
          icon: MessageSquare,
        },
        {
          id: 'seasons',
          label: 'Battle Pass',
          subtitle: '50-Tier Seasonal Rewards',
          icon: Crown,
          badge: claimableSeasonCount,
          goldHighlight: claimableSeasonCount > 0,
        },
        {
          id: 'rivals',
          label: 'Fight in Rivals',
          subtitle: '2D PvP Duel Arena',
          icon: Swords,
          badge: pendingRivalsCount,
        },
        { id: 'guilds', label: 'Guilds', icon: Flag, badge: guildInvites.length },
        { id: 'events', label: 'Community Events', icon: Calendar },
      ],
    },
    {
      title: 'System',
      items: [
        {
          id: 'hall-of-legends',
          label: 'Hall of Legends',
          icon: Award,
          badge: eligibleLegendsCount,
          goldHighlight: eligibleLegendsCount > 0,
        },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: Bell,
          badge: unreadNotificationsCount,
        },
        { id: 'settings', label: 'Settings & Privacy', icon: Settings },
      ],
    },
  ];

  const handleSelect = (id: string) => {
    setActiveTab(id);
    onClose();
  };

  const isNavItemActive = (id: string) => {
    if (id === 'seasons') {
      return activeTab === 'seasons' || activeTab === 'battle-pass';
    }
    if (id === 'chat') {
      return activeTab === 'chat';
    }
    if (id === 'social') {
      return (
        activeTab === 'social' ||
        activeTab === 'leaderboard' ||
        activeTab === 'friends' ||
        activeTab === 'activity-feed' ||
        activeTab === 'workout-parties' ||
        activeTab === 'friendships'
      );
    }
    if (id === 'progression') {
      return (
        activeTab === 'progression' ||
        activeTab === 'quests' ||
        activeTab === 'achievements' ||
        activeTab === 'skill-tree'
      );
    }
    if (id === 'boss-battles') {
      return activeTab === 'boss-battles' || activeTab === 'dungeons';
    }
    if (id === 'character') {
      return (
        activeTab === 'character' ||
        activeTab === 'customization' ||
        activeTab === 'cards' ||
        activeTab === 'trophies'
      );
    }
    if (id === 'guilds') {
      return activeTab === 'guilds' || activeTab === 'territory-wars';
    }
    if (id === 'events') {
      return activeTab === 'events' || activeTab === 'decisions';
    }
    if (id === 'vision-training') {
      return activeTab === 'vision-training' || activeTab === 'aether-vision';
    }
    return activeTab === id;
  };

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = isNavItemActive(item.id);

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelect(item.id)}
        className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors group cursor-pointer ${
          isActive ? 'text-[#F2F7FF]' : 'text-[#94A8C7] hover:text-[#F2F7FF] hover:bg-[#102440]/65'
        }`}
      >
        {isActive && (
          <motion.span
            layoutId={prefersReduced ? undefined : 'sidebar-active-pill'}
            transition={{ duration: 0.2, ease: LQ_EASE }}
            aria-hidden="true"
            className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#1677FF]/25 to-[#00D9FF]/10 border border-[#00D9FF]/55 shadow-[0_6px_18px_-8px_rgba(0,217,255,0.45)]"
          />
        )}

        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 transition-colors ${
              isActive
                ? 'text-[#00D9FF]'
                : item.goldHighlight
                ? 'text-[#FBBF24]'
                : 'text-[#647A9E] group-hover:text-[#00D9FF]'
            }`}
          />
          <div className="min-w-0 text-left">
            <span className="block truncate whitespace-nowrap font-semibold">
              {item.label}
            </span>
            {item.subtitle && (
              <span className="block truncate text-[10px] text-[#647A9E] font-normal">
                {item.subtitle}
              </span>
            )}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-1.5 shrink-0">
          {item.badge !== undefined && item.badge > 0 && (
            <span
              className={`text-[10px] font-mono px-1.5 py-0.2 rounded font-bold tabular-nums ${
                item.goldHighlight
                  ? 'bg-[#F59E0B] text-[#061225]'
                  : 'bg-[#1677FF] text-[#F2F7FF]'
              }`}
            >
              {item.badge}
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-[#061225]/82 backdrop-blur-xs lg:hidden transition-opacity"
        />
      )}

      {/* Sidebar Rail */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-[#0A1930] border-r border-[#1E3A63] flex flex-col transition-transform duration-200 ease-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:static lg:h-[calc(100vh-61px)] lg:sticky lg:top-[61px]`}
      >
        {/* Mobile Drawer Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1E3A63] lg:hidden">
          <span className="font-['Cinzel'] font-bold text-[#00D9FF] text-base tracking-[0.16em]">
            FITNESSFIGHT
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94A8C7] hover:text-[#F2F7FF] hover:bg-[#102440] cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Player Identity Card */}
        {user && (
          <div className="p-3.5 mx-3 my-3 rounded-xl bg-[#102440]/80 border border-[#1E3A63] space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                <img
                  src={getHeroArtwork(selectedHeroId, user.characterClass)}
                  alt={heroDef.name}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-lg object-cover object-top border border-[#00D9FF]/50"
                />
                <PresenceBadge
                  status={myEffectivePresence}
                  size="xs"
                  className="absolute -bottom-0.5 -right-0.5"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-bold text-[#F2F7FF] truncate">{user.username}</p>
                {equippedLegend && (
                  <LegendTitleBadge
                    title={equippedLegend.titleTag}
                    style={equippedLegend.titleStyle}
                    emblemIcon={equippedLegend.emblemIcon}
                    size="xs"
                  />
                )}
                <p className="text-[11px] text-[#38D9F5] font-medium flex items-center gap-1 tabular-nums truncate">
                  <Award className="w-3 h-3 text-[#00D9FF] shrink-0" />
                  Lv.{stats.level} · {heroDef.name}
                </p>
              </div>
            </div>
            {heroLocked ? (
              <div className="w-full py-1 px-2.5 rounded-lg bg-[#061225]/85 border border-[#1E3A63] text-[10px] font-['Cinzel'] font-semibold uppercase tracking-wider text-[#94A8C7] flex items-center justify-center gap-1.5">
                <Lock className="w-3 h-3 text-[#00D9FF]" />
                Champion Bound
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowHeroSelectModal(true);
                  onClose();
                }}
                className="lq-btn-secondary w-full py-1.5 rounded-lg text-[10px] font-['Cinzel'] font-bold uppercase tracking-wider cursor-pointer"
              >
                Choose Champion
              </button>
            )}
          </div>
        )}

        {/* Navigation Groups */}
        <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
          {navGroups.map(group => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-['Cinzel'] font-bold uppercase tracking-[0.16em] text-[#647A9E]">
                {group.title}
              </p>
              <div className="space-y-0.5">{group.items.map(renderNavButton)}</div>
            </div>
          ))}
        </nav>

        {/* Quiet Footer */}
        <div className="px-4 py-3 border-t border-[#1E3A63] text-[11px] text-[#647A9E] flex items-center justify-between">
          <span>FITNESSFIGHT</span>
          <span className="font-mono text-[#38D9F5] tabular-nums">{stats.aetherRank}</span>
        </div>
      </aside>
    </>
  );
};
