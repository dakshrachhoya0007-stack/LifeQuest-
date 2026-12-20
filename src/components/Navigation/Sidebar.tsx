import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useGame } from '../../context/GameContext';
import { getHeroById } from '../../data/heroesData';
import {
  LayoutDashboard,
  User,
  Apple,
  Camera,
  Flame,
  Users,
  Settings,
  X,
  Flag,
  Award,
  Crown,
  Landmark,
  Brain,
  Calendar,
  Bell,
  Scroll,
  Swords,
  MessageSquare,
  LifeBuoy,
  Dumbbell,
  ShieldCheck,
  ShoppingBag,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  LockKeyhole,
} from 'lucide-react';
import { LegendTitleBadge } from '../Social/LegendTitleBadge';
import { LQ_EASE } from '../Motion/RpgMotionPrimitives';
import {
  normalizeNitroProfile,
  resolveUserCustomAvatarUrl,
} from '../../data/nitroProfileThemes';
import { Character2DAvatar } from '../Character/Character2DAvatar';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  subtitle?: string;
  goldHighlight?: boolean;
  magentaHighlight?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onClose,
  collapsed = false,
  onToggleCollapse,
}) => {
  const {
    activeTab,
    setActiveTab,
    user,
    stats,
    selectedHeroId,
    friends,
    guildInvites,
    quests,
    achievements,
    dynamicDailyQuests,
    hallOfLegends,
    equippedLegendMap,
    unreadNotificationsCount,
    myEffectivePresence,
    seasonState,
    cosmeticsState,
  } = useGame();
  const prefersReduced = useReducedMotion();
  const heroDef = getHeroById(selectedHeroId);
  const nitro = normalizeNitroProfile(user?.nitroProfile);
  const customAvatarUrl = resolveUserCustomAvatarUrl(user);

  const incomingFriendCount = friends.filter(
    f => f.status === 'pending' && f.direction === 'incoming'
  ).length;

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
          label: 'Dashboard',
          icon: LayoutDashboard,
        },
        {
          id: 'character',
          label: 'Profile',
          subtitle: 'Photo, Bio, Stats & Themes',
          icon: User,
        },
        {
          id: 'store',
          label: 'Store',
          subtitle: 'Animation Effects & Items',
          icon: ShoppingBag,
        },
        {
          id: 'progression',
          label: 'Quests & Skills',
          subtitle: 'Quests, Achievements & Matrix',
          icon: Scroll,
          badge: claimableProgressionCount,
          goldHighlight: claimableProgressionCount > 0,
        },
        {
          id: 'battle',
          label: 'BATTLE',
          subtitle: 'Country, Guild War & Arena',
          icon: Swords,
          magentaHighlight: true,
        },
        {
          id: 'boss-battles',
          label: 'Dungeons',
          subtitle: '10-Tier Combat Trials',
          icon: Flame,
        },
        {
          id: 'museum',
          label: 'Records Vault',
          icon: Landmark,
        },
      ],
    },
    {
      title: 'Wellness',
      items: [
        {
          id: 'fitness-intelligence',
          label: 'Fitness',
          subtitle: 'Training, Logs & Analytics',
          icon: Dumbbell,
        },
        {
          id: 'vision-training',
          label: 'Vision Training',
          subtitle: 'Camera Rep Verification',
          icon: Camera,
        },
        { id: 'nutrition', label: 'Nutrition', icon: Apple },
        { id: 'mentor', label: 'AI Mentor', icon: Brain },
      ],
    },
    {
      title: 'Fellowship',
      items: [
        {
          id: 'social',
          label: 'Social',
          subtitle: 'Leaderboard, Feed & Friends',
          icon: Users,
          badge: incomingFriendCount,
        },
        {
          id: 'chat',
          label: 'Chat',
          subtitle: 'Squad & Channels',
          icon: MessageSquare,
        },
        {
          id: 'seasons',
          label: 'Battle Pass',
          subtitle: 'Seasonal Progression',
          icon: Crown,
          badge: claimableSeasonCount,
          magentaHighlight: claimableSeasonCount > 0,
        },
        { id: 'guilds', label: 'Guilds', icon: Flag, badge: guildInvites.length },
        { id: 'events', label: 'Events', icon: Calendar },
      ],
    },
    {
      title: 'System',
      items: [
        {
          id: 'hall-of-legends',
          label: 'Achievements',
          icon: Award,
          badge: eligibleLegendsCount,
          magentaHighlight: eligibleLegendsCount > 0,
        },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: Bell,
          badge: unreadNotificationsCount,
        },
        {
          id: 'feedback',
          label: 'Feedback Centre',
          icon: LifeBuoy,
        },
        ...(user?.appRole === 'super_admin'
          ? [
              {
                id: 'superadmin',
                label: 'Admin Dashboard',
                subtitle: 'Superadmin Console',
                icon: ShieldCheck,
                goldHighlight: true,
              },
            ]
          : []),
        { id: 'settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const handleSelect = (id: string) => {
    setActiveTab(id);
    onClose();
  };

  const isNavItemActive = (id: string) => {
    if (id === 'seasons') return activeTab === 'seasons' || activeTab === 'battle-pass';
    if (id === 'chat') return activeTab === 'chat';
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
    if (id === 'boss-battles') return activeTab === 'boss-battles' || activeTab === 'dungeons';
    if (id === 'store') return activeTab === 'store' || activeTab === 'marketplace';
    if (id === 'character') {
      return (
        activeTab === 'character' ||
        activeTab === 'cards' ||
        activeTab === 'trophies'
      );
    }
    if (id === 'guilds') return activeTab === 'guilds' || activeTab === 'territory-wars';
    if (id === 'events') return activeTab === 'events' || activeTab === 'decisions';
    if (id === 'vision-training') {
      return activeTab === 'vision-training' || activeTab === 'aether-vision';
    }
    return activeTab === id;
  };

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = isNavItemActive(item.id);
    const isLocked = !user && item.id !== 'dashboard';

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelect(item.id)}
        title={isLocked ? `${item.label} · Sign in to unlock` : collapsed ? item.label : undefined}
        aria-label={isLocked ? `${item.label}, locked. Sign in to unlock.` : item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`relative w-full flex items-center ${
          collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
        } rounded-xl text-xs font-medium transition-all duration-150 group cursor-pointer ${
          isActive
            ? 'text-[#F8FAFC]'
            : 'text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#192233]/80'
        }`}
      >
        {isActive && (
          <motion.span
            layoutId={prefersReduced ? undefined : 'sidebar-active-pill'}
            transition={{ duration: 0.18, ease: LQ_EASE }}
            aria-hidden="true"
            className="absolute inset-0 rounded-xl bg-[#192233] border border-[#3B82F6]/60 shadow-[0_0_18px_-8px_rgba(59,130,246,0.5)]"
          />
        )}

        <span
          aria-hidden="true"
          className={`absolute -left-1.5 top-1/2 -translate-y-1/2 w-[3px] rounded-r-full transition-all duration-150 ${
            isActive ? 'h-5 bg-[#3B82F6]' : 'h-0 group-hover:h-3 bg-[#222B3B]'
          }`}
        />

        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
              isActive
                ? 'text-[#60A5FA]'
                : item.id === 'battle'
                ? 'text-[#EF4444]'
                : item.id === 'boss-battles'
                ? 'text-[#8B5CF6]'
                : item.id === 'store'
                ? 'text-[#F59E0B]'
                : item.id === 'mentor'
                ? 'text-[#06B6D4]'
                : item.id === 'social' || item.id === 'guilds'
                ? 'text-[#A855F7]'
                : item.magentaHighlight
                ? 'text-[#A855F7]'
                : item.goldHighlight
                ? 'text-[#F59E0B]'
                : 'text-[#94A3B8] group-hover:text-[#F8FAFC]'
            }`}
          />
          {!collapsed && (
            <div className="min-w-0 text-left">
              <span className="block truncate whitespace-nowrap font-semibold">{item.label}</span>
              {item.subtitle && (
                <span className="block truncate text-[10px] text-[#94A3B8] font-normal">
                  {item.subtitle}
                </span>
              )}
            </div>
          )}
        </div>

        {!collapsed && item.badge !== undefined && item.badge > 0 && (
          <span
            className={`relative z-10 text-[10px] font-mono px-1.5 py-0.5 rounded-md font-bold tabular-nums shrink-0 ${
              item.magentaHighlight
                ? 'bg-[#8B5CF6] text-white'
                : item.goldHighlight
                ? 'bg-[#F59E0B] text-[#07090F]'
                : 'bg-[#3B82F6] text-white'
            }`}
          >
            {item.badge}
          </span>
        )}
        {isLocked && (
          <LockKeyhole
            aria-hidden="true"
            className={`relative z-10 w-3.5 h-3.5 shrink-0 text-[#64748B] ${collapsed ? 'absolute top-1 right-1' : ''}`}
          />
        )}
      </button>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-[#07090F]/80 backdrop-blur-xs lg:hidden transition-opacity"
        />
      )}

      {/* Sidebar Rail */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 ${
          collapsed ? 'lg:w-[76px] w-64' : 'w-64'
        } bg-[#0D111A] border-r border-[#222B3B] flex flex-col transition-all duration-200 ease-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:static lg:h-[calc(100vh-57px)] lg:sticky lg:top-[57px] shrink-0`}
      >
        {/* Mobile Drawer Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#222B3B] lg:hidden">
          <span className="font-['Space_Grotesk'] font-bold text-[#F8FAFC] text-base tracking-[0.14em]">
            LIFEQUEST
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#192233] cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Desktop Collapse Toggle */}
        {onToggleCollapse && (
          <div className="hidden lg:flex items-center justify-between px-3 pt-3 pb-1">
            {!collapsed && (
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#687586] px-1">
                Navigation
              </span>
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              className={`p-1.5 rounded-lg text-[#687586] hover:text-[#F5F7FA] hover:bg-[#15202B] transition-colors cursor-pointer ${
                collapsed ? 'mx-auto' : ''
              }`}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>
        )}

        {/* Player Identity Card */}
        {user && !collapsed && (
          <div className="mx-3 my-2.5 rounded-xl bg-[#111A24] border border-[#1C2935] p-3 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleSelect('character')}
                className="shrink-0 focus:outline-none cursor-pointer"
                title="Open Athlete Profile"
              >
                <Character2DAvatar
                  heroId={selectedHeroId}
                  characterClass={user.characterClass}
                  appearance={cosmeticsState?.appearance}
                  customAvatarUrl={customAvatarUrl}
                  nitroFrameId={nitro.frameId}
                  displayName={user.characterName || user.username}
                  size="sm"
                  presenceStatus={myEffectivePresence}
                />
              </button>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-semibold text-[#F5F7FA] truncate">{user.characterName || user.username}</p>
                {equippedLegend && (
                  <LegendTitleBadge
                    title={equippedLegend.titleTag}
                    style={equippedLegend.titleStyle}
                    emblemIcon={equippedLegend.emblemIcon}
                    size="xs"
                  />
                )}
                <p className="text-[11px] text-[#A3AFBF] font-mono tabular-nums truncate">
                  Lv.{stats.level} · {stats.aetherRank}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSelect('character')}
                className="lq-btn lq-btn-secondary flex-1 py-1.5 rounded-lg text-[11px] font-semibold text-[#00E5FF] cursor-pointer"
              >
                Open Player Profile
              </button>
            </div>
          </div>
        )}

        {user && collapsed && (
          <div className="hidden lg:flex justify-center py-2">
            <button
              type="button"
              onClick={() => handleSelect('character')}
              className="focus:outline-none cursor-pointer"
              title={`${user.username} · Lv.${stats.level}`}
            >
              <Character2DAvatar
                heroId={selectedHeroId}
                characterClass={user.characterClass}
                appearance={cosmeticsState?.appearance}
                customAvatarUrl={customAvatarUrl}
                nitroFrameId={nitro.frameId}
                displayName={user.characterName || user.username}
                size="sm"
                presenceStatus={myEffectivePresence}
                className="scale-90"
              />
            </button>
          </div>
        )}

        {/* Navigation Groups */}
        <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
          {navGroups.map(group => (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#687586]">
                  {group.title}
                </p>
              )}
              <div className="space-y-0.5">{group.items.map(renderNavButton)}</div>
            </div>
          ))}
        </nav>

        {/* Quiet Footer */}
        <div className="px-4 py-3 border-t border-[#1C2935] text-[11px] text-[#687586] flex items-center justify-between">
          {!collapsed && <span className="font-semibold tracking-wider">LIFEQUEST</span>}
          <span className={`font-mono text-[#00E5FF] tabular-nums ${collapsed ? 'mx-auto text-[10px]' : ''}`}>
            {stats.aetherRank}
          </span>
        </div>
      </aside>
    </>
  );
};
