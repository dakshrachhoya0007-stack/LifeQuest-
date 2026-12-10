import React, { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Clock,
  FlaskConical,
  Lightbulb,
  MessageSquarePlus,
  ShieldCheck,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import type {
  FeedbackCategory,
  FeedbackNotificationItem,
  FeedbackReportRecord,
  PublicFeatureSuggestion,
} from '../../types/game';
import {
  fetchFeedbackNotifications,
  fetchFeedbackSession,
  fetchMyFeedbackReports,
  fetchPublicSuggestions,
  markFeedbackNotificationsRead,
} from '../../services/feedbackService';
import { LQ_EASE, RpgSubTabTransition } from '../Motion/RpgMotionPrimitives';
import { FeedbackSubmitForm } from './FeedbackSubmitForm';
import { MyFeedbackDashboard } from './MyFeedbackDashboard';
import { CommunitySuggestionsView } from './CommunitySuggestionsView';
import { AdminFeedbackDashboard } from './AdminFeedbackDashboard';
import { CommunityTestingHubPanel } from './CommunityTestingHubPanel';

type CenterTab = 'submit' | 'history' | 'suggestions' | 'testing' | 'admin';

export const FeedbackCenterView: React.FC = () => {
  const { user, refreshNotificationsState } = useGame();
  const prefersReduced = useReducedMotion();

  const [activeTab, setActiveTab] = useState<CenterTab>('submit');
  const [submitInitialCategory, setSubmitInitialCategory] =
    useState<FeedbackCategory>('Bug Report');

  // Server-verified RBAC flags (never unlocked via client flag or user_metadata)
  const [isAdmin, setIsAdmin] = useState(false);
  const [isCommunityTester, setIsCommunityTester] = useState(false);

  // Player data
  const [myReports, setMyReports] = useState<FeedbackReportRecord[]>([]);
  const [myLoading, setMyLoading] = useState(false);
  const [myError, setMyError] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<FeedbackNotificationItem[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  // Community suggestions
  const [suggestions, setSuggestions] = useState<PublicFeatureSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);

  const loadPlayerData = useCallback(async () => {
    if (!user?.id) return;
    setMyLoading(true);
    setMyError(null);
    const [reportsRes, notifsRes] = await Promise.all([
      fetchMyFeedbackReports(user.id),
      fetchFeedbackNotifications(user.id),
    ]);
    if (reportsRes.success) {
      setMyReports(reportsRes.reports);
    } else {
      setMyError(reportsRes.error || 'Could not load your tickets.');
    }
    if (notifsRes.success) {
      setNotifications(notifsRes.notifications);
      setUnreadNotifCount(notifsRes.unreadCount);
    }
    setMyLoading(false);
  }, [user?.id]);

  const loadSuggestions = useCallback(async () => {
    setSuggestionsLoading(true);
    setSuggestionsError(null);
    const res = await fetchPublicSuggestions(user?.id);
    if (res.success) {
      setSuggestions(res.suggestions);
    } else {
      setSuggestionsError(res.error || 'Could not load community feature suggestions.');
    }
    setSuggestionsLoading(false);
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      const session = await fetchFeedbackSession(user?.id);
      if (active) {
        const verifiedAdmin = Boolean(session.isAdmin);
        const verifiedTester = Boolean(session.isCommunityTester || verifiedAdmin);
        setIsAdmin(verifiedAdmin);
        setIsCommunityTester(verifiedTester);
        if (!verifiedAdmin && activeTab === 'admin') {
          setActiveTab('submit');
        } else if (!verifiedTester && activeTab === 'testing') {
          setActiveTab('submit');
        }
      }
    };
    void checkSession();
    void loadPlayerData();
    void loadSuggestions();
    return () => {
      active = false;
    };
  }, [user?.id, loadPlayerData, loadSuggestions]);

  const handleMarkNotificationsRead = async (notificationId?: string) => {
    if (!user?.id) return;
    const res = await markFeedbackNotificationsRead({
      userId: user.id,
      notificationId,
      markAll: !notificationId,
    });
    if (res.success) {
      setNotifications(prev =>
        prev.map(item =>
          !notificationId || item.id === notificationId
            ? { ...item, isRead: true }
            : item
        )
      );
      setUnreadNotifCount(res.unreadCount);
      void refreshNotificationsState('all');
    }
  };

  const openCount = myReports.filter(
    r =>
      r.status === 'Pending' ||
      r.status === 'Reviewing' ||
      r.status === 'Submitted' ||
      r.status === 'Under Review' ||
      r.status === 'In Progress'
  ).length;
  const resolvedCount = myReports.filter(
    r => r.status === 'Resolved' || r.status === 'Closed'
  ).length;

  const tabs: Array<{
    id: CenterTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'submit', label: 'Submit Feedback', icon: MessageSquarePlus },
    {
      id: 'history',
      label: 'My Feedback',
      icon: Clock,
      badge: unreadNotifCount > 0 ? unreadNotifCount : myReports.length || undefined,
    },
    {
      id: 'suggestions',
      label: 'Feature Requests',
      icon: Lightbulb,
      badge: suggestions.length || undefined,
    },
    ...(isCommunityTester || isAdmin
      ? [
          {
            id: 'testing' as const,
            label: 'Testing Hub',
            icon: FlaskConical,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'admin' as const,
            label: 'Admin Triage',
            icon: ShieldCheck,
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Dark Royal Purple & Metallic Gold Header */}
      <motion.section
        initial={prefersReduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: LQ_EASE }}
        className="relative overflow-hidden rounded-2xl border border-[#6638B8]/50 bg-gradient-to-br from-[#24143D]/92 via-[#170F2B]/95 to-[#100D1C]/98 px-6 py-6 shadow-[0_24px_64px_-18px_rgba(102,56,184,0.48)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(231,185,79,0.22),transparent_70%)]"
        />
        <div className="relative z-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <span className="text-[11px] font-['Cinzel'] font-bold uppercase tracking-[0.22em] text-[#FFD978]">
              LIFEQUEST Support &amp; Player Voice
            </span>
            <h1 className="mt-1 font-['Cinzel'] text-2xl sm:text-3xl font-black tracking-wide text-[#F7F3FF]">
              FEEDBACK CENTRE
            </h1>
            <p className="mt-1 max-w-2xl text-xs sm:text-sm text-[#C4B7E0]">
              Report bugs, submit feature ideas, track live resolution updates on your tickets, and vote on upcoming community suggestions.
            </p>
          </div>

          <div className="flex items-center gap-5 font-mono text-xs tabular-nums shrink-0">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#9A8BB8]">Tickets</div>
              <div className="text-lg font-black text-white">{myReports.length}</div>
            </div>
            <div className="h-7 w-px bg-[#6638B8]/40" />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#9A8BB8]">Open</div>
              <div className="text-lg font-black text-[#FFD978]">{openCount}</div>
            </div>
            <div className="h-7 w-px bg-[#6638B8]/40" />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#9A8BB8]">Resolved</div>
              <div className="text-lg font-black text-[#35D69A]">{resolvedCount}</div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Navigation Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Feedback Centre sections"
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#6638B8]/40 bg-[#130D24]/90 p-1.5 w-fit"
      >
        {tabs.map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
                active ? 'text-[#170F29]' : 'text-[#B9ABD4] hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={prefersReduced ? undefined : 'feedback-centre-subtab-pill'}
                  transition={{ duration: 0.22, ease: LQ_EASE }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#E7B94F] to-[#FFD978] shadow-[0_4px_16px_-4px_rgba(231,185,79,0.65)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`rounded px-1.5 py-0.2 font-mono text-[10px] font-black tabular-nums ${
                      active
                        ? 'bg-[#170F29]/20 text-[#170F29]'
                        : 'bg-[#6638B8]/55 text-[#F6F1FF]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <RpgSubTabTransition tabKey={activeTab}>
        {activeTab === 'submit' && (
          <FeedbackSubmitForm
            userId={user?.id}
            username={user?.username}
            initialCategory={submitInitialCategory}
            onSubmitted={report => {
              setMyReports(prev => [report, ...prev]);
              void loadPlayerData();
              void refreshNotificationsState('all');
            }}
            onViewMyReports={() => setActiveTab('history')}
          />
        )}

        {activeTab === 'history' && (
          <MyFeedbackDashboard
            reports={myReports}
            loading={myLoading}
            error={myError}
            notifications={notifications}
            unreadNotificationsCount={unreadNotifCount}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onSwitchToSubmit={() => setActiveTab('submit')}
          />
        )}

        {activeTab === 'suggestions' && (
          <CommunitySuggestionsView
            userId={user?.id}
            suggestions={suggestions}
            loading={suggestionsLoading}
            error={suggestionsError}
            onSuggestionsChange={setSuggestions}
            onProposeIdea={() => {
              setSubmitInitialCategory('Feature Request');
              setActiveTab('submit');
            }}
          />
        )}

        {activeTab === 'testing' && (isCommunityTester || isAdmin) && (
          <CommunityTestingHubPanel
            userId={user?.id}
            onOpenSubmit={cat => {
              setSubmitInitialCategory(cat);
              setActiveTab('submit');
            }}
            onViewMyReports={() => setActiveTab('history')}
          />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminFeedbackDashboard
            userId={user?.id}
            adminName={user?.username}
            onSyncPlayerViews={() => {
              void loadPlayerData();
              void loadSuggestions();
              void refreshNotificationsState('all');
            }}
          />
        )}
      </RpgSubTabTransition>
    </div>
  );
};
