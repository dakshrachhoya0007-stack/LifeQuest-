import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useGame } from '../../context/GameContext';
import { NOTIFICATION_CATEGORY_META } from '../../data/polish2Data';
import { MANUAL_PRESENCE_OPTIONS } from '../../utils/presence';
import { GoldenWorldTreeEmblem } from '../Brand/GoldenWorldTreeEmblem';
import { PresenceBadge } from '../Brand/PresenceBadge';
import { extractCustomAvatarUrl, normalizeNitroProfile } from '../../data/nitroProfileThemes';
import { Character2DAvatar } from '../Character/Character2DAvatar';
import {
  AnimatedCounter,
  AnimatedProgressBar,
  LQ_EASE,
  RpgDropdown,
} from '../Motion/RpgMotionPrimitives';
import {
  Volume2,
  VolumeX,
  Menu,
  Coins,
  Bell,
  Check,
  X,
  UserPlus,
  Shield,
  Trash2,
  User,
  Settings,
  ChevronDown,
  LifeBuoy,
  Search,
  Palette,
  Crown,
} from 'lucide-react';

interface TopBarProps {
  onToggleSidebar: () => void;
  onOpenCommandMenu?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onToggleSidebar, onOpenCommandMenu }) => {
  const {
    user,
    stats,
    activeTab,
    setActiveTab,
    toggleSound,
    setShowAuthModal,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    dismissNotification,
    navigateFromNotification,
    friends,
    respondFriendRequest,
    guildInvites,
    respondGuildInvite,
    myManualPresence,
    myEffectivePresence,
    setManualPresenceStatus,
    selectedHeroId,
    cosmeticsState,
    myPremiumPreReg,
    setShowPremiumPreRegModal,
  } = useGame();

  const prefersReduced = useReducedMotion();
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showPresenceMenu, setShowPresenceMenu] = useState(false);

  const pendingIncomingFriends = friends.filter(
    f => f.status === 'pending' && f.direction === 'incoming'
  );
  const totalBadgeCount =
    unreadNotificationsCount + pendingIncomingFriends.length + guildInvites.length;

  const xpPercentage = Math.min(
    100,
    Math.round((stats.playerXP / Math.max(1, stats.playerXPNextLevel)) * 100)
  );

  const primaryNavLinks: Array<{ id: string; label: string; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'battle', label: 'BATTLE' },
    { id: 'fitness-intelligence', label: 'Fitness' },
    { id: 'progression', label: 'Quests' },
    { id: 'boss-battles', label: 'Dungeons' },
    { id: 'store', label: 'Store' },
  ];

  const isNavActive = (id: string) => {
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
    if (id === 'fitness-intelligence') {
      return (
        activeTab === 'fitness-intelligence' ||
        activeTab === 'fitness' ||
        activeTab === 'vision-training' ||
        activeTab === 'aether-vision'
      );
    }
    return activeTab === id;
  };

  const userNitro = normalizeNitroProfile(user?.nitroProfile);
  const customAvatarUrl = extractCustomAvatarUrl(userNitro.customAvatarUrl || user?.googleAvatar);
  const preRegReserved =
    myPremiumPreReg?.status === 'registered' ||
    myPremiumPreReg?.status === 'converted_to_paid';

  return (
    <header className="sticky top-0 z-40 w-full bg-[#0B1018]/95 backdrop-blur-md border-b border-[#1C2935] px-4 sm:px-6 py-2.5">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark & Mobile Drawer Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="lg:hidden p-2 rounded-lg bg-[#111A24] border border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA] hover:border-[#00E5FF] transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="group flex items-center gap-2.5 text-left focus:outline-none cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-[#111A24] border border-[#1C2935] flex items-center justify-center group-hover:border-[#00E5FF] transition-colors">
              <GoldenWorldTreeEmblem className="w-5 h-5" />
            </div>
            <span className="font-['Space_Grotesk'] font-bold tracking-[0.14em] text-base text-[#F5F7FA] group-hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0">
              LIFEQUEST
            </span>
          </button>
        </div>

        {/* Zone 2: Clean Single-Row Navigation Links */}
        <nav
          aria-label="Primary Navigation Links"
          className="hidden xl:flex items-center gap-6 text-xs font-medium tracking-wide"
        >
          {primaryNavLinks.map(link => {
            const active = isNavActive(link.id);
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => setActiveTab(link.id)}
                className={`relative py-2 whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active ? 'text-[#F5F7FA] font-semibold' : 'text-[#A3AFBF] hover:text-[#F5F7FA]'
                }`}
              >
                <span>{link.label}</span>
                {link.badge !== undefined && link.badge > 0 && (
                  <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded bg-[#FF5263] text-[#050609] font-bold">
                    {link.badge}
                  </span>
                )}
                {active && (
                  <motion.span
                    layoutId={prefersReduced ? undefined : 'topbar-active-underline'}
                    transition={{ duration: 0.18, ease: LQ_EASE }}
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[1px] h-0.5 rounded-full bg-[#00E5FF]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Command Menu, Progression HUD & Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {onOpenCommandMenu && (
            <button
              type="button"
              onClick={onOpenCommandMenu}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#111A24] border border-[#1C2935] text-xs text-[#A3AFBF] hover:text-[#F5F7FA] hover:border-[#00E5FF] transition-colors cursor-pointer"
              title="Open Quick Command Menu (⌘K)"
            >
              <Search className="w-3.5 h-3.5 text-[#687586]" />
              <span>Quick Jump</span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#050609] border border-[#1C2935] text-[#687586]">
                ⌘K
              </kbd>
            </button>
          )}

          {/* Audio Toggle */}
          <button
            type="button"
            onClick={toggleSound}
            className="lq-btn p-2 rounded-lg bg-[#111A24] border border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA] hover:border-[#00E5FF] cursor-pointer"
            title={stats.soundEnabled ? 'Mute Sound FX' : 'Enable Sound FX'}
            aria-label="Toggle Sound"
          >
            {stats.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#00E5FF]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#687586]" />
            )}
          </button>

          {/* Subtle Pre-Registration Icon Trigger */}
          <button
            type="button"
            onClick={() => setShowPremiumPreRegModal(true)}
            className="lq-btn relative p-2 rounded-lg bg-[#111A24] border border-[#1C2935] text-[#FFB547] hover:border-[#FFB547] hover:text-[#F5F7FA] cursor-pointer"
            title={preRegReserved ? 'Founding Member Reserved' : 'Founding Member Pre-Registration'}
            aria-label="Founding Member Pre-Registration"
          >
            <Crown className="w-4 h-4" />
            {preRegReserved && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#A3FF12] border border-[#0B1018]"
              />
            )}
          </button>

          {/* Notifications Bell */}
          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifMenu(v => !v);
                  setShowPresenceMenu(false);
                }}
                className="lq-btn relative p-2 rounded-lg bg-[#111A24] border border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA] hover:border-[#00E5FF] cursor-pointer"
                title="Notifications & Requests"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {totalBadgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FF5263] border border-[#0B1018] text-[#050609] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {totalBadgeCount > 9 ? '9+' : totalBadgeCount}
                  </span>
                )}
              </button>

              <RpgDropdown
                isOpen={showNotifMenu}
                className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-[#111A24] border border-[#1C2935] rounded-2xl shadow-[0_24px_54px_rgba(0,0,0,0.92)] p-4 z-50 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-[#1C2935] pb-2">
                  <span className="font-['Space_Grotesk'] font-semibold text-xs text-[#F5F7FA] uppercase tracking-wider">
                    Notifications
                  </span>
                  <div className="flex items-center gap-2">
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead()}
                        className="text-[11px] text-[#00E5FF] hover:text-[#F5F7FA] font-semibold cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowNotifMenu(false)}
                      className="text-[#687586] hover:text-[#F5F7FA] cursor-pointer"
                      aria-label="Close notifications"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {pendingIncomingFriends.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] uppercase tracking-wider text-[#687586] font-semibold flex items-center gap-1">
                      <UserPlus className="w-3 h-3 text-[#00E5FF]" /> Friend Requests
                    </span>
                    {pendingIncomingFriends.map(req => (
                      <div
                        key={req.friendshipId}
                        className="p-2.5 rounded-xl bg-[#15202B] border border-[#1C2935] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F5F7FA] truncate">
                            {req.champion.username}
                          </p>
                          <p className="text-[10px] text-[#A3AFBF]">
                            Lv.{req.champion.level} {req.champion.characterClass}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => respondFriendRequest(req.friendshipId, true)}
                            className="p-1.5 rounded-lg bg-[#A3FF12] hover:brightness-110 text-[#050609] cursor-pointer"
                            title="Accept"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => respondFriendRequest(req.friendshipId, false)}
                            className="p-1.5 rounded-lg bg-[#FF5263]/20 hover:bg-[#FF5263]/35 text-[#FF5263] cursor-pointer"
                            title="Decline"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {guildInvites.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] uppercase tracking-wider text-[#687586] font-semibold flex items-center gap-1">
                      <Shield className="w-3 h-3 text-[#00E5FF]" /> Guild Invites
                    </span>
                    {guildInvites.map(inv => (
                      <div
                        key={inv.inviteId}
                        className="p-2.5 rounded-xl bg-[#15202B] border border-[#1C2935] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F5F7FA] truncate">
                            [{inv.guildTag}] {inv.guildName}
                          </p>
                          <p className="text-[10px] text-[#A3AFBF] truncate">
                            Invited by {inv.inviterName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => respondGuildInvite(inv.inviteId, true)}
                            className="p-1.5 rounded-lg bg-[#A3FF12] hover:brightness-110 text-[#050609] cursor-pointer"
                            title="Accept guild invite"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => respondGuildInvite(inv.inviteId, false)}
                            className="p-1.5 rounded-lg bg-[#FF5263]/20 hover:bg-[#FF5263]/35 text-[#FF5263] cursor-pointer"
                            title="Decline guild invite"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="max-h-60 overflow-y-auto space-y-2">
                  {notifications.filter(n => !n.dismissedAt).length === 0 &&
                  pendingIncomingFriends.length === 0 &&
                  guildInvites.length === 0 ? (
                    <p className="text-xs text-[#687586] text-center py-4">No alerts right now.</p>
                  ) : (
                    notifications
                      .filter(n => !n.dismissedAt)
                      .slice(0, 8)
                      .map(n => {
                        const catLabel =
                          (n.category && NOTIFICATION_CATEGORY_META[n.category]?.label) || 'Alert';
                        return (
                          <div
                            key={n.id}
                            className={`p-2.5 rounded-xl border text-xs transition-colors flex items-start justify-between gap-2 ${
                              n.readAt
                                ? 'bg-[#0B1018] border-[#1C2935] text-[#A3AFBF]'
                                : 'bg-[#15202B] border-[#00E5FF]/50 text-[#F5F7FA]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                navigateFromNotification(n);
                                setShowNotifMenu(false);
                              }}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 text-[10px]">
                                <span className="font-semibold uppercase tracking-wider text-[#687586]">
                                  {catLabel}
                                </span>
                                {!n.readAt && (
                                  <>
                                    <span className="text-[#687586]" aria-hidden="true">·</span>
                                    <span className="text-[#00E5FF] font-semibold">Unread</span>
                                  </>
                                )}
                              </div>
                              <span className="font-semibold text-[#F5F7FA] block mt-0.5 truncate">
                                {n.title}
                              </span>
                              <p className="text-[11px] text-[#A3AFBF] mt-0.5 line-clamp-2">
                                {n.body}
                              </p>
                            </button>
                            <div className="flex flex-col gap-1 shrink-0">
                              {!n.readAt && (
                                <button
                                  type="button"
                                  onClick={() => void markNotificationRead(n.id)}
                                  className="p-1 rounded text-[#A3FF12] hover:text-[#F5F7FA] hover:bg-[#A3FF12]/15 cursor-pointer"
                                  title="Mark read"
                                  aria-label="Mark notification read"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void dismissNotification(n.id)}
                                className="p-1 rounded text-[#687586] hover:text-[#FF5263] hover:bg-[#FF5263]/15 cursor-pointer"
                                title="Dismiss"
                                aria-label="Dismiss notification"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>

                <div className="pt-2 border-t border-[#1C2935]">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('notifications');
                      setShowNotifMenu(false);
                    }}
                    className="lq-btn-secondary w-full py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Open Notification Center
                  </button>
                </div>
              </RpgDropdown>
            </div>
          )}

          {/* Compact Level, XP & Currency HUD */}
          <div className="hidden sm:flex items-center gap-3 bg-[#111A24] border border-[#1C2935] rounded-xl px-3 py-1">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold font-mono text-[#00E5FF] bg-[#0B1018] px-2 py-0.5 rounded border border-[#1C2935] tabular-nums">
                Lv.{stats.level}
              </span>
              <div className="flex flex-col min-w-[92px]">
                <div className="flex items-center justify-between text-[11px] text-[#A3AFBF] gap-1.5 font-mono tabular-nums">
                  <AnimatedCounter value={stats.playerXP} className="text-[#F5F7FA] font-semibold" />
                  <span className="text-[#687586]">/ {stats.playerXPNextLevel}</span>
                </div>
                <AnimatedProgressBar
                  percentage={xpPercentage}
                  className="w-full bg-[#050609] h-1.5 rounded-full overflow-hidden mt-0.5 border border-[#1C2935]"
                  barClassName="bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]"
                  shimmer={false}
                  glowTip={false}
                />
              </div>
            </div>

            <div className="w-px h-5 bg-[#1C2935]" />

            <div
              className="flex items-center gap-1.5"
              title="Gold Credits earned from quests, nutrition & dungeons"
            >
              <Coins className="w-4 h-4 text-[#FFB547]" />
              <AnimatedCounter
                value={stats.gold}
                className="font-mono tabular-nums text-xs font-bold text-[#FFB547]"
              />
            </div>
          </div>

          {/* Player Avatar & Presence Selector */}
          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowPresenceMenu(v => !v);
                  setShowNotifMenu(false);
                }}
                className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-xl bg-[#111A24] border border-[#1C2935] hover:border-[#00E5FF] transition-colors focus:outline-none cursor-pointer"
                title="Player Status & Profile"
              >
                <Character2DAvatar
                  heroId={selectedHeroId}
                  characterClass={user.characterClass}
                  appearance={cosmeticsState?.appearance}
                  customAvatarUrl={customAvatarUrl}
                  nitroFrameId={userNitro.frameId}
                  size="sm"
                  presenceStatus={myEffectivePresence}
                  className="scale-75 -my-1.5 -mx-1"
                />
                <ChevronDown className="w-3.5 h-3.5 text-[#687586] hidden sm:block" />
              </button>

              <RpgDropdown
                isOpen={showPresenceMenu}
                className="absolute right-0 mt-2 w-64 bg-[#111A24] border border-[#1C2935] rounded-2xl shadow-[0_24px_54px_rgba(0,0,0,0.92)] p-3.5 z-50 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-[#1C2935] pb-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F5F7FA] truncate">{user.username}</p>
                    <PresenceBadge status={myEffectivePresence} showLabel size="xs" className="mt-0.5" />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPresenceMenu(false)}
                    className="text-[#687586] hover:text-[#F5F7FA] p-1 cursor-pointer"
                    aria-label="Close presence menu"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-[#687586] px-1">
                    Presence Status
                  </p>
                  {MANUAL_PRESENCE_OPTIONS.map(option => {
                    const active = myManualPresence === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          void setManualPresenceStatus(option);
                          setShowPresenceMenu(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#00E5FF]/14 text-[#F5F7FA] border border-[#00E5FF]/50'
                            : 'text-[#A3AFBF] hover:bg-[#15202B] hover:text-[#F5F7FA] border border-transparent'
                        }`}
                      >
                        <PresenceBadge status={option} showLabel size="sm" />
                        {active && <Check className="w-3.5 h-3.5 text-[#00E5FF]" />}
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-[#1C2935] pt-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('character');
                      setShowPresenceMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#A3AFBF] hover:bg-[#15202B] hover:text-[#F5F7FA] transition-colors cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-[#00E5FF]" />
                    Athlete Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('customization');
                      setShowPresenceMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#A3AFBF] hover:bg-[#15202B] hover:text-[#00E5FF] transition-colors cursor-pointer"
                  >
                    <Palette className="w-3.5 h-3.5 text-[#A3FF12]" />
                    Customize 3D Avatar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('settings');
                      setShowPresenceMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#A3AFBF] hover:bg-[#15202B] hover:text-[#F5F7FA] transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#A3AFBF]" />
                    Settings &amp; Privacy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('feedback');
                      setShowPresenceMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#A3AFBF] hover:bg-[#15202B] hover:text-[#FFB547] transition-colors cursor-pointer"
                  >
                    <LifeBuoy className="w-3.5 h-3.5 text-[#FFB547]" />
                    Feedback Centre
                  </button>
                </div>
              </RpgDropdown>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuthModal(true, 'login')}
              className="lq-btn-primary px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
