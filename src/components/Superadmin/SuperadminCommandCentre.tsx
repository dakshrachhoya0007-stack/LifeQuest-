import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Crown,
  Database,
  FlaskConical,
  Lock,
  MessageSquareText,
  Pin,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  deleteSuperadminTestingAnnouncement,
  fetchSuperadminAnalytics,
  fetchSuperadminAuditLogs,
  fetchSuperadminFeedback,
  fetchSuperadminOverview,
  fetchSuperadminPremiumAnalytics,
  fetchSuperadminSystemHealth,
  fetchSuperadminTestingAnnouncements,
  fetchSuperadminUsers,
  sendSuperadminPremiumLaunchNotice,
  updateSuperadminFeedback,
  updateSuperadminUserRole,
  updateSuperadminUserStatus,
  upsertSuperadminPremiumPricing,
  upsertSuperadminTestingAnnouncement,
  verifySuperadminSession,
  type SuperadminSessionResult,
} from '../../services/superadminService';
import { formatCurrencyFromMinor } from '../../data/premiumPricingData';
import {
  FEEDBACK_CATEGORY_OPTIONS,
  FEEDBACK_PRIORITY_OPTIONS,
} from '../../services/feedbackService';
import type {
  CommunityTestingAnnouncement,
  FeedbackPriority,
  FeedbackReportRecord,
  FeedbackReportStatus,
  PremiumPriceGuaranteeMode,
  SuperadminAccountStatus,
  SuperadminAnalyticsPayload,
  SuperadminAuditLogEntry,
  SuperadminOverviewPayload,
  SuperadminPremiumAnalyticsPayload,
  SuperadminSystemHealthPayload,
  SuperadminUserRecord,
} from '../../types/game';

type SuperadminSection =
  | 'overview'
  | 'feedback'
  | 'users'
  | 'testing'
  | 'analytics'
  | 'premium'
  | 'health'
  | 'audit';

interface SuperadminCommandCentreProps {
  onExitToGame: () => void;
  onRequireSignIn?: () => void;
}

const SECTION_NAV: Array<{
  id: SuperadminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: ShieldCheck },
  { id: 'feedback', label: 'Feedback Management', icon: MessageSquareText },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'testing', label: 'Testing Hub Admin', icon: FlaskConical },
  { id: 'analytics', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'premium', label: 'Premium Pre-Reg', icon: Crown },
  { id: 'health', label: 'System Health', icon: Activity },
  { id: 'audit', label: 'Security & Audit Logs', icon: Lock },
];

const MANAGED_STATUS_OPTIONS: FeedbackReportStatus[] = [
  'Pending',
  'Reviewing',
  'Resolved',
  'Rejected',
];

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatUptime(seconds: number | null): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return 'Unavailable';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return `${hrs}h ${mins}m ${secs}s`;
}

function statusToneClass(status: string): string {
  switch (status) {
    case 'Resolved':
    case 'Closed':
    case 'active':
    case 'healthy':
    case 'connected':
    case 'configured':
      return 'text-[#16A34A] border-[#16A34A]/40 bg-[#16A34A]/10';
    case 'Reviewing':
    case 'Under Review':
    case 'In Progress':
    case 'flagged':
      return 'text-[#D97706] border-[#D97706]/40 bg-[#D97706]/10';
    case 'Rejected':
    case 'suspended':
    case 'unavailable':
    case 'missing':
    case 'critical':
    case 'error':
      return 'text-[#DC2626] border-[#DC2626]/40 bg-[#DC2626]/10';
    default:
      return 'text-[#E7B94F] border-[#E7B94F]/40 bg-[#E7B94F]/10';
  }
}

export const SuperadminCommandCentre: React.FC<SuperadminCommandCentreProps> = ({
  onExitToGame,
  onRequireSignIn,
}) => {
  const [authChecking, setAuthChecking] = useState(true);
  const [sessionCheck, setSessionCheck] = useState<SuperadminSessionResult | null>(null);
  const [activeSection, setActiveSection] = useState<SuperadminSection>('overview');

  // Overview state
  const [overview, setOverview] = useState<SuperadminOverviewPayload | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Feedback state
  const [feedbackRows, setFeedbackRows] = useState<FeedbackReportRecord[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [fbSearch, setFbSearch] = useState('');
  const [fbStatusFilter, setFbStatusFilter] = useState('');
  const [fbCategoryFilter, setFbCategoryFilter] = useState('');
  const [fbSortDir, setFbSortDir] = useState<'desc' | 'asc'>('desc');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<FeedbackReportStatus>('Pending');
  const [editPriority, setEditPriority] = useState<FeedbackPriority>('Medium');
  const [editResponse, setEditResponse] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPublicApproved, setEditPublicApproved] = useState(false);
  const [fbSaving, setFbSaving] = useState(false);
  const [fbSaveMessage, setFbSaveMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Users state
  const [users, setUsers] = useState<SuperadminUserRecord[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [moderationStatus, setModerationStatus] = useState<SuperadminAccountStatus>('active');
  const [moderationReason, setModerationReason] = useState('');
  const [userSaving, setUserSaving] = useState(false);
  const [userSaveMessage, setUserSaveMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [assignedRole, setAssignedRole] = useState<'player' | 'community_tester'>('player');
  const [roleReason, setRoleReason] = useState('');
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleSaveMsg, setRoleSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Testing Hub Announcements state
  const [testingAnnouncements, setTestingAnnouncements] = useState<CommunityTestingAnnouncement[]>([]);
  const [testingLoading, setTestingLoading] = useState(false);
  const [testingError, setTestingError] = useState<string | null>(null);
  const [testingDraft, setTestingDraft] = useState<{
    id?: string;
    title: string;
    body: string;
    focusArea: string;
    versionTag: string;
    isPinned: boolean;
    isActive: boolean;
  }>({
    title: '',
    body: '',
    focusArea: "Today's Training & Attribute Sync",
    versionTag: 'v2.0',
    isPinned: true,
    isActive: true,
  });
  const [testingSaving, setTestingSaving] = useState(false);
  const [testingSaveMsg, setTestingSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Analytics state
  const [analytics, setAnalytics] = useState<SuperadminAnalyticsPayload | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  // System Health state
  const [health, setHealth] = useState<SuperadminSystemHealthPayload | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<SuperadminAuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditActionFilter, setAuditActionFilter] = useState('');

  // Premium Pre-Registration Analytics & Regional Pricing state
  const [premiumAnalytics, setPremiumAnalytics] = useState<
    (SuperadminPremiumAnalyticsPayload & { paymentsLaunched?: boolean }) | null
  >(null);
  const [premiumLoading, setPremiumLoading] = useState(false);
  const [premiumError, setPremiumError] = useState<string | null>(null);
  const [premStatusFilter, setPremStatusFilter] = useState('');
  const [premCountryFilter, setPremCountryFilter] = useState('');
  const [priceForm, setPriceForm] = useState<{
    countryCode: string;
    countryName: string;
    regionGroup: string;
    currencyCode: string;
    currencySymbol: string;
    minorUnitMultiplier: number;
    monthlyAmountMinor: number;
    yearlyAmountMinor: string;
    lifetimeAmountMinor: string;
    isAvailable: boolean;
    isActive: boolean;
    priceGuaranteeMode: PremiumPriceGuaranteeMode;
  }>({
    countryCode: 'IN',
    countryName: 'LIFEQUEST — Founding Member',
    regionGroup: 'Founding Member',
    currencyCode: 'INR',
    currencySymbol: '₹',
    minorUnitMultiplier: 100,
    monthlyAmountMinor: 9900,
    yearlyAmountMinor: '',
    lifetimeAmountMinor: '',
    isAvailable: true,
    isActive: true,
    priceGuaranteeMode: 'launch_locked',
  });
  const [priceSaving, setPriceSaving] = useState(false);
  const [priceSaveMsg, setPriceSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [launchTitle, setLaunchTitle] = useState('LIFEQUEST Premium Launch Update');
  const [launchBody, setLaunchBody] = useState(
    'LIFEQUEST Premium launch window is approaching. Open the Premium hub to review your regional tier.'
  );
  const [launchSending, setLaunchSending] = useState(false);
  const [launchNoticeMsg, setLaunchNoticeMsg] = useState<string | null>(null);

  const revalidateAccess = useCallback(async () => {
    setAuthChecking(true);
    const verified = await verifySuperadminSession(true);
    setSessionCheck(verified);
    setAuthChecking(false);
    return verified;
  }, []);

  useEffect(() => {
    void revalidateAccess();
  }, [revalidateAccess]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    const res = await fetchSuperadminOverview();
    if (res.success && res.data) {
      setOverview(res.data);
    } else {
      if (res.statusCode === 401 || res.statusCode === 403) {
        setSessionCheck(prev => (prev ? { ...prev, authorized: false, statusCode: res.statusCode!, error: res.error } : null));
      }
      setOverviewError(res.error || 'Overview unavailable.');
    }
    setOverviewLoading(false);
  }, []);

  const loadFeedback = useCallback(async () => {
    setFeedbackLoading(true);
    setFeedbackError(null);
    const res = await fetchSuperadminFeedback({
      status: fbStatusFilter,
      category: fbCategoryFilter,
      search: fbSearch,
      sort: fbSortDir,
    });
    if (res.success) {
      setFeedbackRows(res.reports);
    } else {
      if (res.statusCode === 401 || res.statusCode === 403) {
        setSessionCheck(prev => (prev ? { ...prev, authorized: false, statusCode: res.statusCode!, error: res.error } : null));
      }
      setFeedbackError(res.error || 'Could not load feedback submissions.');
    }
    setFeedbackLoading(false);
  }, [fbCategoryFilter, fbSearch, fbSortDir, fbStatusFilter]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    const res = await fetchSuperadminUsers({ search: userSearch, limit: 100, offset: 0 });
    if (res.success) {
      setUsers(res.users);
      setUsersTotal(res.total);
    } else {
      if (res.statusCode === 401 || res.statusCode === 403) {
        setSessionCheck(prev => (prev ? { ...prev, authorized: false, statusCode: res.statusCode!, error: res.error } : null));
      }
      setUsersError(res.error || 'Could not load player records.');
    }
    setUsersLoading(false);
  }, [userSearch]);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    const res = await fetchSuperadminAnalytics();
    if (res.success && res.data) {
      setAnalytics(res.data);
    } else {
      if (res.statusCode === 401 || res.statusCode === 403) {
        setSessionCheck(prev => (prev ? { ...prev, authorized: false, statusCode: res.statusCode!, error: res.error } : null));
      }
      setAnalyticsError(res.error || 'Analytics unavailable.');
    }
    setAnalyticsLoading(false);
  }, []);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    const res = await fetchSuperadminSystemHealth();
    if (res.success && res.data) {
      setHealth(res.data);
    } else {
      if (res.statusCode === 401 || res.statusCode === 403) {
        setSessionCheck(prev => (prev ? { ...prev, authorized: false, statusCode: res.statusCode!, error: res.error } : null));
      }
      setHealthError(res.error || 'System health unavailable.');
    }
    setHealthLoading(false);
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    const res = await fetchSuperadminAuditLogs({ action: auditActionFilter || undefined, limit: 120 });
    if (res.success) {
      setAuditLogs(res.logs);
    } else {
      if (res.statusCode === 401 || res.statusCode === 403) {
        setSessionCheck(prev => (prev ? { ...prev, authorized: false, statusCode: res.statusCode!, error: res.error } : null));
      }
      setAuditError(res.error || 'Audit logs unavailable.');
    }
    setAuditLoading(false);
  }, [auditActionFilter]);

  const loadPremiumAnalytics = useCallback(async () => {
    setPremiumLoading(true);
    setPremiumError(null);
    const res = await fetchSuperadminPremiumAnalytics({
      status: premStatusFilter || undefined,
      countryCode: premCountryFilter || undefined,
    });
    if (res.success && res.data) {
      setPremiumAnalytics(res.data);
    } else {
      if (res.statusCode === 401 || res.statusCode === 403) {
        setSessionCheck(prev =>
          prev ? { ...prev, authorized: false, statusCode: res.statusCode!, error: res.error } : null
        );
      }
      setPremiumError(res.error || 'Premium analytics unavailable.');
    }
    setPremiumLoading(false);
  }, [premCountryFilter, premStatusFilter]);

  const loadTestingAnnouncements = useCallback(async () => {
    setTestingLoading(true);
    setTestingError(null);
    const res = await fetchSuperadminTestingAnnouncements();
    if (res.success) {
      setTestingAnnouncements(res.announcements);
    } else {
      if (res.statusCode === 401 || res.statusCode === 403) {
        setSessionCheck(prev =>
          prev ? { ...prev, authorized: false, statusCode: res.statusCode!, error: res.error } : null
        );
      }
      setTestingError(res.error || 'Could not load testing announcements.');
    }
    setTestingLoading(false);
  }, []);

  useEffect(() => {
    if (!sessionCheck?.authorized) return;
    if (activeSection === 'overview') void loadOverview();
    else if (activeSection === 'feedback') void loadFeedback();
    else if (activeSection === 'users') void loadUsers();
    else if (activeSection === 'testing') void loadTestingAnnouncements();
    else if (activeSection === 'analytics') void loadAnalytics();
    else if (activeSection === 'premium') void loadPremiumAnalytics();
    else if (activeSection === 'health') void loadHealth();
    else if (activeSection === 'audit') void loadAuditLogs();
  }, [
    activeSection,
    sessionCheck?.authorized,
    loadOverview,
    loadFeedback,
    loadUsers,
    loadTestingAnnouncements,
    loadAnalytics,
    loadPremiumAnalytics,
    loadHealth,
    loadAuditLogs,
  ]);

  const selectedReport = feedbackRows.find(r => r.id === selectedReportId) || null;
  const selectedUser = users.find(u => u.id === selectedUserId) || null;

  useEffect(() => {
    if (!selectedReport) return;
    setEditStatus(selectedReport.status);
    setEditPriority(selectedReport.priority);
    setEditResponse(selectedReport.adminResponse || '');
    setEditNotes(selectedReport.adminNotes || '');
    setEditPublicApproved(selectedReport.isPublicApproved);
    setFbSaveMessage(null);
  }, [selectedReport?.id]);

  useEffect(() => {
    if (!selectedUser) return;
    setModerationStatus(selectedUser.accountStatus);
    setModerationReason(selectedUser.moderationNote || '');
    setUserSaveMessage(null);
    setAssignedRole(selectedUser.appRole === 'community_tester' ? 'community_tester' : 'player');
    setRoleReason('');
    setRoleSaveMsg(null);
  }, [selectedUser?.id]);

  const handleSaveFeedbackUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setFbSaving(true);
    setFbSaveMessage(null);
    const res = await updateSuperadminFeedback({
      reportId: selectedReport.id,
      status: editStatus,
      priority: editPriority,
      adminResponse: editResponse.trim(),
      adminNotes: editNotes,
      isPublicApproved:
        selectedReport.category === 'Feature Request' ? editPublicApproved : undefined,
    });
    if (res.success) {
      setFbSaveMessage({ type: 'ok', text: `Saved ${selectedReport.ticketNumber} and recorded audit log.` });
      await loadFeedback();
    } else {
      setFbSaveMessage({ type: 'err', text: res.error || 'Update failed.' });
    }
    setFbSaving(false);
  };

  const handleSaveUserModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setUserSaving(true);
    setUserSaveMessage(null);
    const res = await updateSuperadminUserStatus({
      userId: selectedUser.id,
      accountStatus: moderationStatus,
      reason: moderationReason,
    });
    if (res.success) {
      setUserSaveMessage({
        type: 'ok',
        text: `Updated status to "${moderationStatus}" and logged audit event.`,
      });
      await loadUsers();
    } else {
      setUserSaveMessage({ type: 'err', text: res.error || 'Unable to update account status.' });
    }
    setUserSaving(false);
  };

  const handleSaveUserRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || selectedUser.appRole === 'super_admin') return;
    setRoleSaving(true);
    setRoleSaveMsg(null);
    const res = await updateSuperadminUserRole({
      userId: selectedUser.id,
      role: assignedRole,
      reason: roleReason,
    });
    if (res.success) {
      setUsers(prev =>
        prev.map(u => (u.id === selectedUser.id ? { ...u, appRole: assignedRole } : u))
      );
      setRoleSaveMsg({
        type: 'ok',
        text: `Assigned role "${assignedRole}" and recorded audit log.`,
      });
      await loadUsers();
    } else {
      setRoleSaveMsg({ type: 'err', text: res.error || 'Unable to assign role.' });
    }
    setRoleSaving(false);
  };

  // Loading state during strict session revalidation
  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#050816] text-[#F2F7FF] flex items-center justify-center p-6">
        <div className="w-full max-w-md border border-[#6638B8]/40 bg-[#090F24] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#E7B94F] animate-pulse" />
            <h1 className="font-['Cinzel'] text-base font-bold tracking-wider text-[#F2F7FF]">
              Verifying Superadmin Credentials
            </h1>
          </div>
          <p className="text-xs text-[#94A8C7] leading-relaxed">
            Revalidating trusted Supabase Auth session claims and database security policies.
          </p>
          <div className="h-2 bg-[#050816] rounded overflow-hidden border border-[#1E2E58]">
            <div className="h-full w-1/2 bg-gradient-to-r from-[#6638B8] to-[#E7B94F] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Strict 401 / 403 Access Denied view — renders ZERO admin data
  if (!sessionCheck?.authorized) {
    const isUnauthenticated = sessionCheck?.statusCode === 401;
    return (
      <div className="min-h-screen bg-[#050816] text-[#F2F7FF] flex items-center justify-center p-6">
        <div className="w-full max-w-lg border border-[#DC2626]/45 bg-[#090F24] rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-lg bg-[#DC2626]/12 border border-[#DC2626]/40 text-[#DC2626] shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-widest text-[#DC2626]">
                HTTP {sessionCheck?.statusCode || 403} · Restricted Zone
              </div>
              <h1 className="font-['Cinzel'] text-xl font-bold text-[#F2F7FF]">
                Superadmin Access Denied
              </h1>
            </div>
          </div>

          <p className="text-sm text-[#B8C4DB] leading-relaxed">
            {sessionCheck?.error ||
              'Access to /superadmin requires an authenticated Supabase account with trusted app_metadata.role = "super_admin".'}
          </p>

          <div className="border-t border-[#1E2E58] pt-4 text-xs font-mono text-[#94A8C7] space-y-1">
            <div>Session Status: {sessionCheck?.userId ? 'Authenticated' : 'Unauthenticated'}</div>
            {sessionCheck?.email && <div>Account: {sessionCheck.email}</div>}
            <div>Verified Role: {sessionCheck?.role || 'none'}</div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isUnauthenticated && onRequireSignIn && (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="px-4 py-2 rounded-lg bg-[#6638B8] hover:bg-[#7A49CE] text-[#F2F7FF] text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
              >
                Sign In with Superadmin Account
              </button>
            )}
            <button
              type="button"
              onClick={() => void revalidateAccess()}
              className="px-4 py-2 rounded-lg border border-[#E7B94F]/50 bg-[#E7B94F]/10 hover:bg-[#E7B94F]/20 text-[#E7B94F] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Revalidate Session
            </button>
            <button
              type="button"
              onClick={onExitToGame}
              className="px-4 py-2 rounded-lg border border-[#1E2E58] bg-[#0D152E] hover:border-[#38D9F5] text-[#B8C4DB] hover:text-[#F2F7FF] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to LIFEQUEST
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentSectionTitle =
    SECTION_NAV.find(s => s.id === activeSection)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#050816] text-[#F2F7FF] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#6638B8]/35 bg-[#070B1E]/95 backdrop-blur-md px-4 sm:px-6 py-3">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg border border-[#E7B94F]/60 bg-[#140E26] flex items-center justify-center text-[#E7B94F] shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-mono text-[#94A8C7] truncate">
                LIFEQUEST / Superadmin / <span className="text-[#E7B94F]">{currentSectionTitle}</span>
              </div>
              <h1 className="font-['Cinzel'] text-sm sm:text-base font-bold tracking-wider text-[#F2F7FF] truncate">
                Superadmin Command Centre
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex flex-col text-right pr-2 border-r border-[#1E2E58]">
              <span className="text-xs font-semibold text-[#F2F7FF] truncate max-w-[200px]">
                {sessionCheck.email || sessionCheck.userId}
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#E7B94F]">
                app_metadata: super_admin
              </span>
            </div>

            <button
              type="button"
              onClick={() => void revalidateAccess()}
              className="px-3 py-1.5 rounded-lg border border-[#6638B8]/45 bg-[#120D24] hover:border-[#A855F7] text-[#E2D9F3] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="Refresh JWT token and reverify super_admin permissions"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#E7B94F]" />
              <span className="hidden sm:inline">Revalidate</span>
            </button>

            <button
              type="button"
              onClick={onExitToGame}
              className="px-3 py-1.5 rounded-lg border border-[#1E2E58] bg-[#0D152E] hover:border-[#38D9F5] text-[#B8C4DB] hover:text-[#F2F7FF] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to App</span>
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Body */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex flex-col lg:flex-row">
        {/* Workspace Sidebar Rail (240px on desktop) */}
        <aside className="lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-[#6638B8]/25 bg-[#070B1E]/75 p-3 lg:p-4">
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#94A8C7] px-2 pb-2 hidden lg:block">
            Command Modules
          </div>
          <nav
            aria-label="Superadmin Sections"
            className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0"
          >
            {SECTION_NAV.map(item => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                    active
                      ? 'bg-[#191134] border-[#E7B94F]/55 text-[#F2F7FF]'
                      : 'bg-transparent border-transparent text-[#94A8C7] hover:bg-[#0D152E] hover:text-[#F2F7FF]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#E7B94F]' : 'text-[#7F8FB0]'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-6">
          {/* 1. OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-['Cinzel'] text-lg font-bold text-[#F2F7FF]">
                    Realm Operations Overview
                  </h2>
                  <p className="text-xs text-[#94A8C7] mt-0.5">
                    Live database metrics from Supabase. No synthetic or placeholder counts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  disabled={overviewLoading}
                  className="px-3 py-1.5 rounded-lg border border-[#6638B8]/40 bg-[#090F24] hover:border-[#E7B94F]/60 text-xs font-semibold text-[#F2F7FF] flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {overviewError && (
                <div className="border border-[#DC2626]/45 bg-[#DC2626]/10 rounded-xl p-4 text-xs text-[#FCA5A5]">
                  {overviewError}
                </div>
              )}

              {/* Single-elevation metric strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#6638B8]/35 bg-[#090F24] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#6638B8]/25">
                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A8C7]">
                    Total Players
                  </div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-[#F2F7FF]">
                    {overview?.metrics.totalUsers ?? (overviewLoading ? '…' : 'Unavailable')}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#38D9F5]">
                    {typeof overview?.metrics.activeUsers7d === 'number'
                      ? `${overview.metrics.activeUsers7d} active (7d)`
                      : 'Unavailable'}
                  </div>
                </div>

                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A8C7]">
                    Total Feedback
                  </div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-[#F2F7FF]">
                    {overview?.metrics.feedbackTotal ?? (overviewLoading ? '…' : 'Unavailable')}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#16A34A]">
                    {typeof overview?.metrics.feedbackResolved === 'number'
                      ? `${overview.metrics.feedbackResolved} resolved`
                      : 'Unavailable'}
                  </div>
                </div>

                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A8C7]">
                    Pending / Reviewing
                  </div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-[#E7B94F]">
                    {overview
                      ? (overview.metrics.feedbackPending ?? 0) +
                        (overview.metrics.feedbackReviewing ?? 0)
                      : overviewLoading
                      ? '…'
                      : 'Unavailable'}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#94A8C7]">
                    {overview
                      ? `${overview.metrics.feedbackPending ?? 0} pending · ${overview.metrics.feedbackReviewing ?? 0} reviewing`
                      : 'Unavailable'}
                  </div>
                </div>

                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A8C7]">
                    Error Events (24h)
                  </div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-[#F2F7FF]">
                    {overview?.metrics.errorEvents24h ?? (overviewLoading ? '…' : 'Unavailable')}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#94A8C7]">
                    {typeof overview?.metrics.auditEventsTotal === 'number'
                      ? `${overview.metrics.auditEventsTotal} audit records`
                      : 'Unavailable'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Recent Feedback */}
                <section className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#6638B8]/25 flex items-center justify-between">
                    <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                      Latest Feedback Tickets
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveSection('feedback')}
                      className="text-[11px] font-semibold text-[#38D9F5] hover:underline cursor-pointer"
                    >
                      Manage All →
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7]">
                        <tr>
                          <th className="py-2.5 px-4">Ticket</th>
                          <th className="py-2.5 px-3">Subject</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-4 text-right">Created</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2E58]/70">
                        {(!overview || overview.recentFeedback.length === 0) ? (
                          <tr>
                            <td colSpan={4} className="py-8 px-4 text-center text-[#94A8C7]">
                              {overviewLoading ? 'Loading recent feedback...' : 'No feedback submissions recorded yet.'}
                            </td>
                          </tr>
                        ) : (
                          overview.recentFeedback.map(item => (
                            <tr
                              key={item.id}
                              onClick={() => {
                                setSelectedReportId(item.id);
                                setActiveSection('feedback');
                              }}
                              className="hover:bg-[#111834] cursor-pointer transition-colors"
                            >
                              <td className="py-2.5 px-4 font-mono tabular-nums text-[#38D9F5] whitespace-nowrap">
                                {item.ticket_number}
                              </td>
                              <td className="py-2.5 px-3 text-[#F2F7FF] font-medium max-w-[220px] truncate">
                                {item.title}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2 py-0.5 text-[10px] font-mono border rounded ${statusToneClass(
                                    item.status
                                  )}`}
                                >
                                  {item.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#94A8C7] whitespace-nowrap">
                                {formatDateTime(item.created_at)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Recent Audit Logs */}
                <section className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#6638B8]/25 flex items-center justify-between">
                    <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                      Recent Superadmin Audit Trail
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveSection('audit')}
                      className="text-[11px] font-semibold text-[#38D9F5] hover:underline cursor-pointer"
                    >
                      View Audit Log →
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7]">
                        <tr>
                          <th className="py-2.5 px-4">Action</th>
                          <th className="py-2.5 px-3">Target</th>
                          <th className="py-2.5 px-4 text-right">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2E58]/70">
                        {(!overview || overview.recentAuditLogs.length === 0) ? (
                          <tr>
                            <td colSpan={3} className="py-8 px-4 text-center text-[#94A8C7]">
                              {overviewLoading
                                ? 'Loading audit activity...'
                                : 'No superadmin audit actions logged yet.'}
                            </td>
                          </tr>
                        ) : (
                          overview.recentAuditLogs.map(log => (
                            <tr key={log.id} className="hover:bg-[#111834] transition-colors">
                              <td className="py-2.5 px-4 font-mono text-[#E7B94F] whitespace-nowrap">
                                {log.action}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[#B8C4DB] truncate max-w-[200px]">
                                {log.targetTable ? `${log.targetTable}:${String(log.targetId || '').slice(0, 8)}` : '—'}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#94A8C7] whitespace-nowrap">
                                {formatDateTime(log.createdAt)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* 2. FEEDBACK MANAGEMENT */}
          {activeSection === 'feedback' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-['Cinzel'] text-lg font-bold text-[#F2F7FF]">
                    Feedback &amp; Issue Triage
                  </h2>
                  <p className="text-xs text-[#94A8C7] mt-0.5">
                    Inspect reports from <span className="font-mono text-[#E7B94F]">feedback_submissions</span>, update resolution statuses, and post administrator replies.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadFeedback()}
                  disabled={feedbackLoading}
                  className="px-3 py-1.5 rounded-lg border border-[#6638B8]/40 bg-[#090F24] hover:border-[#E7B94F]/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${feedbackLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {/* Filter Toolbar */}
              <div className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl p-3 flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-[#94A8C7] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fbSearch}
                    onChange={e => setFbSearch(e.target.value)}
                    placeholder="Search subject, message, ticket #, or player..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] focus:border-[#E7B94F] text-xs text-[#F2F7FF] outline-none"
                  />
                </div>

                <select
                  value={fbCategoryFilter}
                  onChange={e => setFbCategoryFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF] outline-none"
                >
                  <option value="">All Categories</option>
                  {FEEDBACK_CATEGORY_OPTIONS.map(cat => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <select
                  value={fbStatusFilter}
                  onChange={e => setFbStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF] outline-none"
                >
                  <option value="">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Reviewing">Reviewing</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Submitted">Submitted (Legacy)</option>
                  <option value="Under Review">Under Review</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Closed">Closed</option>
                </select>

                <select
                  value={fbSortDir}
                  onChange={e => setFbSortDir(e.target.value === 'asc' ? 'asc' : 'desc')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF] outline-none"
                >
                  <option value="desc">Newest First</option>
                  <option value="asc">Oldest First</option>
                </select>

                <button
                  type="button"
                  onClick={() => void loadFeedback()}
                  className="px-3 py-1.5 rounded-lg bg-[#6638B8] hover:bg-[#7A49CE] text-xs font-semibold text-[#F2F7FF] whitespace-nowrap cursor-pointer"
                >
                  Apply Filters
                </button>
              </div>

              {feedbackError && (
                <div className="border border-[#DC2626]/45 bg-[#DC2626]/10 rounded-xl p-3 text-xs text-[#FCA5A5]">
                  {feedbackError}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Feedback Table */}
                <div
                  className={`${
                    selectedReport ? 'xl:col-span-7' : 'xl:col-span-12'
                  } border border-[#6638B8]/35 bg-[#090F24] rounded-xl overflow-hidden`}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7]">
                        <tr>
                          <th className="py-2.5 px-3">Ticket</th>
                          <th className="py-2.5 px-3">Subject</th>
                          <th className="py-2.5 px-3">Category</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Submitted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2E58]/70">
                        {feedbackLoading && feedbackRows.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-[#94A8C7]">
                              Loading feedback submissions...
                            </td>
                          </tr>
                        ) : feedbackRows.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-[#94A8C7]">
                              No feedback submissions matched your filters.
                            </td>
                          </tr>
                        ) : (
                          feedbackRows.map(row => {
                            const active = row.id === selectedReportId;
                            return (
                              <tr
                                key={row.id}
                                onClick={() => setSelectedReportId(row.id)}
                                className={`cursor-pointer transition-colors ${
                                  active ? 'bg-[#191134]' : 'hover:bg-[#101836]'
                                }`}
                              >
                                <td className="py-2.5 px-3 font-mono tabular-nums text-[#38D9F5] whitespace-nowrap">
                                  {row.ticketNumber}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold text-[#F2F7FF] truncate max-w-[240px]">
                                    {row.title}
                                  </div>
                                  <div className="text-[11px] text-[#94A8C7] truncate max-w-[240px]">
                                    {row.username || row.userEmail || (row.userId ? row.userId.slice(0, 8) : 'Guest')}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-[#B8C4DB] whitespace-nowrap">
                                  {row.category}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[10px] font-mono border rounded ${statusToneClass(
                                      row.status
                                    )}`}
                                  >
                                    {row.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#94A8C7] whitespace-nowrap">
                                  {formatDateTime(row.createdAt)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Selected Ticket Inspector & Response Composer */}
                {selectedReport && (
                  <aside className="xl:col-span-5 border border-[#E7B94F]/40 bg-[#090F24] rounded-xl p-4 sm:p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-[#1E2E58] pb-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono text-[#38D9F5]">
                          {selectedReport.ticketNumber} · {selectedReport.category}
                        </div>
                        <h3 className="text-sm font-bold text-[#F2F7FF] mt-0.5 break-words">
                          {selectedReport.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedReportId(null)}
                        className="text-xs text-[#94A8C7] hover:text-[#F2F7FF] px-2 py-1 border border-[#1E2E58] rounded cursor-pointer"
                      >
                        Close
                      </button>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] border-b border-[#1E2E58] pb-3">
                      <div>
                        <dt className="text-[#94A8C7] font-mono uppercase">Report ID</dt>
                        <dd className="font-mono text-[#F2F7FF] truncate">{selectedReport.id}</dd>
                      </div>
                      <div>
                        <dt className="text-[#94A8C7] font-mono uppercase">Submitter</dt>
                        <dd className="text-[#F2F7FF] truncate">
                          {selectedReport.username || 'Guest'}{' '}
                          {selectedReport.userEmail ? `(${selectedReport.userEmail})` : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#94A8C7] font-mono uppercase">Submitted At</dt>
                        <dd className="font-mono tabular-nums text-[#B8C4DB]">
                          {formatDateTime(selectedReport.createdAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#94A8C7] font-mono uppercase">Resolved At</dt>
                        <dd className="font-mono tabular-nums text-[#B8C4DB]">
                          {formatDateTime(selectedReport.resolvedAt)}
                        </dd>
                      </div>
                    </dl>

                    <div className="space-y-2 text-xs">
                      <div className="text-[10px] font-mono uppercase text-[#E7B94F]">
                        Player Message
                      </div>
                      <p className="p-3 rounded-lg bg-[#050816] border border-[#1E2E58] text-[#E2E8F0] whitespace-pre-wrap leading-relaxed">
                        {selectedReport.description}
                      </p>
                      {selectedReport.reproductionSteps && (
                        <div>
                          <div className="text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                            Reproduction Steps
                          </div>
                          <p className="p-2.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-[#B8C4DB] whitespace-pre-wrap">
                            {selectedReport.reproductionSteps}
                          </p>
                        </div>
                      )}
                    </div>

                    {selectedReport.replies && selectedReport.replies.length > 0 && (
                      <div className="space-y-2 border-t border-[#1E2E58] pt-3">
                        <div className="text-[10px] font-mono uppercase text-[#94A8C7]">
                          Response &amp; Resolution History ({selectedReport.replies.length})
                        </div>
                        <div className="space-y-2 max-h-44 overflow-y-auto">
                          {selectedReport.replies.map(rep => (
                            <div
                              key={rep.id}
                              className="p-2.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between text-[10px] font-mono text-[#94A8C7]">
                                <span className="text-[#E7B94F]">
                                  {rep.senderRole === 'admin' ? 'Administrator' : 'Player'}
                                  {rep.isInternal ? ' (Internal)' : ''}
                                </span>
                                <span className="tabular-nums">{formatDateTime(rep.createdAt)}</span>
                              </div>
                              <p className="text-[#E2E8F0] whitespace-pre-wrap">{rep.message}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <form onSubmit={handleSaveFeedbackUpdate} className="space-y-3 border-t border-[#1E2E58] pt-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                            Status
                          </label>
                          <select
                            value={editStatus}
                            onChange={e => setEditStatus(e.target.value as FeedbackReportStatus)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF]"
                          >
                            {MANAGED_STATUS_OPTIONS.map(st => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                            {!MANAGED_STATUS_OPTIONS.includes(editStatus) && (
                              <option value={editStatus}>{editStatus}</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                            Priority
                          </label>
                          <select
                            value={editPriority}
                            onChange={e => setEditPriority(e.target.value as FeedbackPriority)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF]"
                          >
                            {FEEDBACK_PRIORITY_OPTIONS.map(p => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {selectedReport.category === 'Feature Request' && (
                        <label className="flex items-center gap-2 text-xs text-[#B8C4DB] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editPublicApproved}
                            onChange={e => setEditPublicApproved(e.target.checked)}
                            className="rounded border-[#1E2E58] bg-[#050816]"
                          />
                          Approve for public Community Suggestions voting
                        </label>
                      )}

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                          Administrator Response (Visible to Player &amp; Saved to History)
                        </label>
                        <textarea
                          rows={3}
                          value={editResponse}
                          onChange={e => setEditResponse(e.target.value)}
                          placeholder="Write an official resolution or follow-up response..."
                          className="w-full px-3 py-2 rounded-lg bg-[#050816] border border-[#1E2E58] focus:border-[#E7B94F] text-xs text-[#F2F7FF] outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                          Internal Admin Notes (Superadmin Only)
                        </label>
                        <textarea
                          rows={2}
                          value={editNotes}
                          onChange={e => setEditNotes(e.target.value)}
                          placeholder="Private triage notes..."
                          className="w-full px-3 py-2 rounded-lg bg-[#050816] border border-[#1E2E58] focus:border-[#E7B94F] text-xs text-[#F2F7FF] outline-none"
                        />
                      </div>

                      {fbSaveMessage && (
                        <div
                          className={`p-2.5 rounded-lg text-xs border ${
                            fbSaveMessage.type === 'ok'
                              ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#86EFAC]'
                              : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5]'
                          }`}
                        >
                          {fbSaveMessage.text}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={fbSaving}
                        className="w-full py-2 rounded-lg bg-[#E7B94F] hover:bg-[#F3C966] text-[#050816] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60 transition-colors"
                      >
                        {fbSaving ? 'Saving Update...' : 'Save Status & Response'}
                      </button>
                    </form>
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* 3. USER MANAGEMENT */}
          {activeSection === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-['Cinzel'] text-lg font-bold text-[#F2F7FF]">
                    Player Directory &amp; Account Inspection
                  </h2>
                  <p className="text-xs text-[#94A8C7] mt-0.5">
                    Read-only progression inspection ({usersTotal} total profiles). Direct XP editing, role escalation, and user deletion are disabled by design.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadUsers()}
                  disabled={usersLoading}
                  className="px-3 py-1.5 rounded-lg border border-[#6638B8]/40 bg-[#090F24] hover:border-[#E7B94F]/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              <div className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl p-3 flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-[#94A8C7] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search username, email, class, or user UUID..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] focus:border-[#E7B94F] text-xs text-[#F2F7FF] outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadUsers()}
                  className="px-3 py-1.5 rounded-lg bg-[#6638B8] hover:bg-[#7A49CE] text-xs font-semibold text-[#F2F7FF] cursor-pointer"
                >
                  Search Players
                </button>
              </div>

              {usersError && (
                <div className="border border-[#DC2626]/45 bg-[#DC2626]/10 rounded-xl p-3 text-xs text-[#FCA5A5]">
                  {usersError}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <div
                  className={`${
                    selectedUser ? 'xl:col-span-8' : 'xl:col-span-12'
                  } border border-[#6638B8]/35 bg-[#090F24] rounded-xl overflow-hidden`}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7]">
                        <tr>
                          <th className="py-2.5 px-3">Champion</th>
                          <th className="py-2.5 px-3">Class</th>
                          <th className="py-2.5 px-3 text-right">Level</th>
                          <th className="py-2.5 px-3 text-right">Total XP</th>
                          <th className="py-2.5 px-3 text-right">Feedback</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Joined</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2E58]/70">
                        {usersLoading && users.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-[#94A8C7]">
                              Loading registered players...
                            </td>
                          </tr>
                        ) : users.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-[#94A8C7]">
                              No matching player accounts found.
                            </td>
                          </tr>
                        ) : (
                          users.map(u => {
                            const active = u.id === selectedUserId;
                            return (
                              <tr
                                key={u.id}
                                onClick={() => setSelectedUserId(u.id)}
                                className={`cursor-pointer transition-colors ${
                                  active ? 'bg-[#191134]' : 'hover:bg-[#101836]'
                                }`}
                              >
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold text-[#F2F7FF] truncate max-w-[180px]">
                                    {u.username || 'Unnamed'}
                                    {u.appRole === 'super_admin' && (
                                      <span className="ml-2 text-[10px] font-mono text-[#E7B94F]">
                                        [super_admin]
                                      </span>
                                    )}
                                    {u.appRole === 'community_tester' && (
                                      <span className="ml-2 text-[10px] font-mono text-[#38D9F5]">
                                        [community_tester]
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-mono text-[#94A8C7] truncate max-w-[180px]">
                                    {u.email || u.id}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-[#B8C4DB] whitespace-nowrap">
                                  {u.characterClass}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F2F7FF]">
                                  {u.level}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#38D9F5]">
                                  {u.totalXp.toLocaleString()}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B8C4DB]">
                                  {u.feedbackCount}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[10px] font-mono border rounded ${statusToneClass(
                                      u.accountStatus
                                    )}`}
                                  >
                                    {u.accountStatus}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#94A8C7] whitespace-nowrap">
                                  {formatDateTime(u.createdAt)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selectedUser && (
                  <aside className="xl:col-span-4 border border-[#E7B94F]/40 bg-[#090F24] rounded-xl p-4 sm:p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-[#1E2E58] pb-3">
                      <div>
                        <div className="text-[11px] font-mono text-[#E7B94F]">Player Dossier</div>
                        <h3 className="text-sm font-bold text-[#F2F7FF] mt-0.5">
                          {selectedUser.username}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedUserId(null)}
                        className="text-xs text-[#94A8C7] hover:text-[#F2F7FF] px-2 py-1 border border-[#1E2E58] rounded cursor-pointer"
                      >
                        Close
                      </button>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-[11px]">
                      <div className="col-span-2">
                        <dt className="text-[#94A8C7] font-mono uppercase">User ID</dt>
                        <dd className="font-mono text-[#F2F7FF] break-all">{selectedUser.id}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[#94A8C7] font-mono uppercase">Email</dt>
                        <dd className="font-mono text-[#B8C4DB] break-all">
                          {selectedUser.email || 'Unavailable'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#94A8C7] font-mono uppercase">Level / XP</dt>
                        <dd className="font-mono tabular-nums text-[#38D9F5]">
                          Lv.{selectedUser.level} ({selectedUser.totalXp.toLocaleString()} XP)
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#94A8C7] font-mono uppercase">Workouts / Streak</dt>
                        <dd className="font-mono tabular-nums text-[#F2F7FF]">
                          {selectedUser.totalWorkoutsCompleted} · {selectedUser.currentStreak}d
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#94A8C7] font-mono uppercase">Aether Rank</dt>
                        <dd className="text-[#F2F7FF]">{selectedUser.aetherRank}</dd>
                      </div>
                      <div>
                        <dt className="text-[#94A8C7] font-mono uppercase">Feedback Count</dt>
                        <dd className="font-mono tabular-nums text-[#F2F7FF]">
                          {selectedUser.feedbackCount}
                        </dd>
                      </div>
                    </dl>

                    <form onSubmit={handleSaveUserModeration} className="space-y-3 border-t border-[#1E2E58] pt-3">
                      <div className="text-[10px] font-mono uppercase text-[#E7B94F]">
                        Audited Account Status Review
                      </div>
                      <select
                        value={moderationStatus}
                        onChange={e => setModerationStatus(e.target.value as SuperadminAccountStatus)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF]"
                      >
                        <option value="active">Active</option>
                        <option value="flagged">Flagged for Review</option>
                        <option value="suspended">Suspended</option>
                      </select>
                      <textarea
                        rows={2}
                        value={moderationReason}
                        onChange={e => setModerationReason(e.target.value)}
                        placeholder="Moderation note / justification (recorded in audit log)..."
                        className="w-full px-3 py-2 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF] outline-none"
                      />
                      {userSaveMessage && (
                        <div
                          className={`p-2 rounded-lg text-xs border ${
                            userSaveMessage.type === 'ok'
                              ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#86EFAC]'
                              : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5]'
                          }`}
                        >
                          {userSaveMessage.text}
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={userSaving}
                        className="w-full py-2 rounded-lg border border-[#E7B94F]/60 bg-[#E7B94F]/12 hover:bg-[#E7B94F]/22 text-[#E7B94F] text-xs font-bold uppercase tracking-wider cursor-pointer"
                      >
                        {userSaving ? 'Updating...' : 'Apply Audited Status'}
                      </button>
                    </form>

                    {selectedUser.appRole !== 'super_admin' && (
                      <form onSubmit={handleSaveUserRole} className="space-y-3 border-t border-[#1E2E58] pt-3">
                        <div className="text-[10px] font-mono uppercase text-[#38D9F5]">
                          3-Tier Community Tester Access
                        </div>
                        <p className="text-[11px] text-[#94A8C7] leading-relaxed">
                          Grant or revoke <span className="font-mono text-[#F2F7FF]">community_tester</span> access for QA directives in Feedback Centre. Admin elevation is disabled here.
                        </p>
                        <select
                          value={assignedRole}
                          onChange={e =>
                            setAssignedRole(
                              e.target.value === 'community_tester' ? 'community_tester' : 'player'
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF]"
                        >
                          <option value="player">Regular Player (player)</option>
                          <option value="community_tester">Community Tester (community_tester)</option>
                        </select>
                        <input
                          type="text"
                          value={roleReason}
                          onChange={e => setRoleReason(e.target.value)}
                          placeholder="Reason for role update (audit logged)..."
                          className="w-full px-3 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF] outline-none"
                        />
                        {roleSaveMsg && (
                          <div
                            className={`p-2 rounded-lg text-xs border ${
                              roleSaveMsg.type === 'ok'
                                ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#86EFAC]'
                                : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5]'
                            }`}
                          >
                            {roleSaveMsg.text}
                          </div>
                        )}
                        <button
                          type="submit"
                          disabled={roleSaving}
                          className="w-full py-2 rounded-lg bg-[#6638B8] hover:bg-[#7A49CE] text-[#F2F7FF] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                        >
                          {roleSaving ? 'Updating Role...' : 'Save Tester Role'}
                        </button>
                      </form>
                    )}
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* 4. REPORTS & ANALYTICS */}
          {activeSection === 'analytics' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-['Cinzel'] text-lg font-bold text-[#F2F7FF]">
                    Reports &amp; Platform Analytics
                  </h2>
                  <p className="text-xs text-[#94A8C7] mt-0.5">
                    Real-time SQL aggregations computed directly from Supabase tables.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadAnalytics()}
                  disabled={analyticsLoading}
                  className="px-3 py-1.5 rounded-lg border border-[#6638B8]/40 bg-[#090F24] hover:border-[#E7B94F]/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${analyticsLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {analyticsError && (
                <div className="border border-[#DC2626]/45 bg-[#DC2626]/10 rounded-xl p-4 text-xs text-[#FCA5A5]">
                  {analyticsError}
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#6638B8]/35 bg-[#090F24] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#6638B8]/25">
                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-[#94A8C7]">Total Tickets</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-[#F2F7FF]">
                    {analytics?.totalFeedback ?? (analyticsLoading ? '…' : 'Unavailable')}
                  </div>
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-[#94A8C7]">Resolved</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-[#16A34A]">
                    {analytics?.resolvedFeedback ?? (analyticsLoading ? '…' : 'Unavailable')}
                  </div>
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-[#94A8C7]">Resolution Rate</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-[#E7B94F]">
                    {analytics ? `${analytics.resolutionRatePct}%` : analyticsLoading ? '…' : 'Unavailable'}
                  </div>
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-[#94A8C7]">Avg Resolution</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-[#38D9F5]">
                    {analytics
                      ? analytics.avgResolutionHours !== null
                        ? `${analytics.avgResolutionHours}h`
                        : 'Unavailable'
                      : analyticsLoading
                      ? '…'
                      : 'Unavailable'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {[
                  { title: 'By Status', rows: analytics?.byStatus || [] },
                  { title: 'By Category', rows: analytics?.byCategory || [] },
                  { title: 'By Priority', rows: analytics?.byPriority || [] },
                ].map(group => {
                  const maxVal = Math.max(1, ...group.rows.map(r => r.count));
                  return (
                    <section
                      key={group.title}
                      className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl p-4 space-y-3"
                    >
                      <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F] border-b border-[#1E2E58] pb-2">
                        {group.title}
                      </h3>
                      {group.rows.length === 0 ? (
                        <p className="text-xs text-[#94A8C7] py-4 text-center">
                          No records available.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {group.rows.map(item => (
                            <div key={item.label} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-[#E2E8F0]">{item.label}</span>
                                <span className="font-mono tabular-nums text-[#38D9F5]">
                                  {item.count}
                                </span>
                              </div>
                              <div className="h-1.5 bg-[#050816] rounded overflow-hidden border border-[#1E2E58]">
                                <div
                                  className="h-full bg-gradient-to-r from-[#6638B8] to-[#E7B94F]"
                                  style={{
                                    width: `${Math.max(4, Math.round((item.count / maxVal) * 100))}%`,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>

              <section className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-[#6638B8]/25">
                  <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                    14-Day Submission &amp; Signup Timeline (UTC)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7]">
                      <tr>
                        <th className="py-2 px-4">Date</th>
                        <th className="py-2 px-4 text-right">Feedback Submissions</th>
                        <th className="py-2 px-4 text-right">New Player Accounts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2E58]/70">
                      {(analytics?.dailyActivity || []).map(pt => (
                        <tr key={pt.day} className="hover:bg-[#101836]">
                          <td className="py-2 px-4 font-mono tabular-nums text-[#B8C4DB]">{pt.day}</td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-[#E7B94F]">
                            {pt.feedbackCount}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-[#38D9F5]">
                            {pt.newUsers}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* 5. SYSTEM HEALTH */}
          {activeSection === 'health' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-['Cinzel'] text-lg font-bold text-[#F2F7FF]">
                    System Health &amp; Service Diagnostics
                  </h2>
                  <p className="text-xs text-[#94A8C7] mt-0.5">
                    Real connectivity probes, server configuration status, and recent database/runtime errors.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadHealth()}
                  disabled={healthLoading}
                  className="px-3 py-1.5 rounded-lg border border-[#E7B94F]/50 bg-[#E7B94F]/10 hover:bg-[#E7B94F]/20 text-[#E7B94F] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
                  Run Live Check
                </button>
              </div>

              {healthError && (
                <div className="border border-[#DC2626]/45 bg-[#DC2626]/10 rounded-xl p-4 text-xs text-[#FCA5A5]">
                  {healthError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 border border-[#6638B8]/35 bg-[#090F24] rounded-xl divide-y md:divide-y-0 md:divide-x divide-[#6638B8]/25">
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-[#94A8C7] flex items-center gap-1.5">
                      <Server className="w-3.5 h-3.5 text-[#38D9F5]" /> API Server
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono border rounded ${statusToneClass(
                        health?.server.status || 'unavailable'
                      )}`}
                    >
                      {health?.server.status || 'Unavailable'}
                    </span>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#B8C4DB]">
                    Uptime: {formatUptime(health?.server.uptimeSeconds ?? null)}
                  </div>
                  <div className="text-[11px] font-mono text-[#94A8C7]">
                    Runtime: {health?.server.nodeVersion || 'Unavailable'}
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-[#94A8C7] flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-[#E7B94F]" /> Supabase Database
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono border rounded ${statusToneClass(
                        health?.database.status || 'unavailable'
                      )}`}
                    >
                      {health?.database.status || 'Unavailable'}
                    </span>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#B8C4DB]">
                    RPC Latency:{' '}
                    {typeof health?.database.latencyMs === 'number'
                      ? `${health.database.latencyMs} ms`
                      : 'Unavailable'}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#94A8C7]">
                    Errors (24h): {health?.database.errorCount24h ?? 'Unavailable'}
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-[#94A8C7] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#A855F7]" /> AI Provider
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono border rounded ${statusToneClass(
                        health?.aiProvider.status || 'unavailable'
                      )}`}
                    >
                      {health?.aiProvider.status || 'Unavailable'}
                    </span>
                  </div>
                  <div className="text-xs text-[#B8C4DB]">
                    {health?.aiProvider.provider || 'Gemini AI'}
                  </div>
                  <div className="text-[11px] font-mono text-[#94A8C7]">
                    Checked: {formatDateTime(health?.checkedAt)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <section className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#6638B8]/25 flex items-center justify-between">
                    <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                      Feedback Delivery / Submission Errors
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-[#94A8C7]">
                      {health?.database.failedFeedbackSubmissions.length ?? 0}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7]">
                        <tr>
                          <th className="py-2 px-4">Ticket</th>
                          <th className="py-2 px-3">Error</th>
                          <th className="py-2 px-4 text-right">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2E58]/70">
                        {!health || health.database.failedFeedbackSubmissions.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="py-8 text-center text-[#94A8C7]">
                              No failed feedback submission records detected.
                            </td>
                          </tr>
                        ) : (
                          health.database.failedFeedbackSubmissions.map(fe => (
                            <tr key={fe.id}>
                              <td className="py-2 px-4 font-mono text-[#38D9F5] whitespace-nowrap">
                                {fe.ticket_number}
                              </td>
                              <td className="py-2 px-3 text-[#FCA5A5]">
                                {fe.email_error || fe.email_status}
                              </td>
                              <td className="py-2 px-4 text-right font-mono tabular-nums text-[#94A8C7]">
                                {formatDateTime(fe.created_at)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#6638B8]/25 flex items-center justify-between">
                    <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                      Recent System Error Events
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-[#94A8C7]">
                      {(health?.database.recentErrorEvents.length ?? 0) +
                        (health?.runtimeBufferErrors.length ?? 0)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7]">
                        <tr>
                          <th className="py-2 px-4">Severity / Source</th>
                          <th className="py-2 px-3">Message</th>
                          <th className="py-2 px-4 text-right">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2E58]/70">
                        {(() => {
                          const combined = [
                            ...(health?.database.recentErrorEvents || []).map(ev => ({
                              id: ev.id,
                              severity: ev.severity,
                              source: ev.source,
                              message: ev.message,
                              createdAt: ev.created_at,
                            })),
                            ...(health?.runtimeBufferErrors || []).map(ev => ({
                              id: ev.id,
                              severity: ev.severity,
                              source: ev.source,
                              message: ev.message,
                              createdAt: ev.createdAt,
                            })),
                          ];
                          if (combined.length === 0) {
                            return (
                              <tr>
                                <td colSpan={3} className="py-8 text-center text-[#94A8C7]">
                                  No runtime or database error events logged.
                                </td>
                              </tr>
                            );
                          }
                          return combined.slice(0, 20).map(ev => (
                            <tr key={ev.id}>
                              <td className="py-2 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-block px-1.5 py-0.5 text-[10px] font-mono border rounded mr-2 ${statusToneClass(
                                    ev.severity
                                  )}`}
                                >
                                  {ev.severity}
                                </span>
                                <span className="font-mono text-[#B8C4DB]">{ev.source}</span>
                              </td>
                              <td className="py-2 px-3 text-[#E2E8F0]">{ev.message}</td>
                              <td className="py-2 px-4 text-right font-mono tabular-nums text-[#94A8C7] whitespace-nowrap">
                                {formatDateTime(ev.createdAt)}
                              </td>
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* 6. SECURITY & AUDIT LOGS */}
          {activeSection === 'audit' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-['Cinzel'] text-lg font-bold text-[#F2F7FF]">
                    Security &amp; Immutable Audit Logs
                  </h2>
                  <p className="text-xs text-[#94A8C7] mt-0.5">
                    Append-only <span className="font-mono text-[#E7B94F]">superadmin_audit_logs</span> protected by RLS and database immutability triggers.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={auditActionFilter}
                    onChange={e => setAuditActionFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#090F24] border border-[#1E2E58] text-xs text-[#F2F7FF]"
                  >
                    <option value="">All Actions</option>
                    <option value="feedback.update">feedback.update</option>
                    <option value="user.account_status_update">user.account_status_update</option>
                    <option value="premium.pricing_update">premium.pricing_update</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadAuditLogs()}
                    disabled={auditLoading}
                    className="px-3 py-1.5 rounded-lg border border-[#6638B8]/40 bg-[#090F24] hover:border-[#E7B94F]/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {auditError && (
                <div className="border border-[#DC2626]/45 bg-[#DC2626]/10 rounded-xl p-4 text-xs text-[#FCA5A5]">
                  {auditError}
                </div>
              )}

              <div className="border border-[#6638B8]/35 bg-[#090F24] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7]">
                      <tr>
                        <th className="py-2.5 px-4">Timestamp</th>
                        <th className="py-2.5 px-3">Admin</th>
                        <th className="py-2.5 px-3">Action</th>
                        <th className="py-2.5 px-3">Target</th>
                        <th className="py-2.5 px-4">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2E58]/70">
                      {auditLoading && auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-[#94A8C7]">
                            Loading immutable audit trail...
                          </td>
                        </tr>
                      ) : auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-[#94A8C7]">
                            No superadmin actions recorded yet.
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map(log => (
                          <tr key={log.id} className="hover:bg-[#101836]">
                            <td className="py-2.5 px-4 font-mono tabular-nums text-[#94A8C7] whitespace-nowrap">
                              {formatDateTime(log.createdAt)}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#B8C4DB] whitespace-nowrap">
                              {log.adminEmail || log.adminId.slice(0, 8)}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#E7B94F] whitespace-nowrap">
                              {log.action}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#38D9F5] whitespace-nowrap">
                              {log.targetTable || '—'}
                              {log.targetId ? `:${log.targetId.slice(0, 8)}` : ''}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-[11px] text-[#94A8C7] max-w-[360px] truncate">
                              {JSON.stringify(log.details || {})}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. PREMIUM PRE-REGISTRATION ANALYTICS & REGIONAL PRICING */}
          {activeSection === 'premium' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-['Cinzel'] text-lg font-bold text-[#F2F7FF] flex items-center gap-2">
                    <Crown className="w-5 h-5 text-[#E7B94F]" />
                    Founding Member Pre-Registration (₹99)
                  </h2>
                  <p className="text-xs text-[#94A8C7] mt-0.5">
                    Live pre-registrations, historical campaign breakdowns, and single-plan Founding Member configuration (₹99 INR).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void loadPremiumAnalytics()}
                  disabled={premiumLoading}
                  className="px-3.5 py-1.5 rounded-lg border border-[#6638B8]/40 bg-[#090F24] hover:border-[#E7B94F]/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${premiumLoading ? 'animate-spin' : ''}`} />
                  Refresh Premium Stats
                </button>
              </div>

              {premiumError && (
                <div className="border border-[#DC2626]/45 bg-[#DC2626]/10 rounded-xl p-4 text-xs text-[#FCA5A5]">
                  {premiumError}
                </div>
              )}

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  {
                    label: 'Total Active Pre-Regs',
                    value: premiumAnalytics?.metrics.totalActive ?? 0,
                    tone: 'text-[#E7B94F]',
                  },
                  {
                    label: 'Registered Today',
                    value: premiumAnalytics?.metrics.registeredToday ?? 0,
                    tone: 'text-[#38D9F5]',
                  },
                  {
                    label: 'Registered This Week',
                    value: premiumAnalytics?.metrics.registeredThisWeek ?? 0,
                    tone: 'text-[#16A34A]',
                  },
                  {
                    label: 'Cancelled',
                    value: premiumAnalytics?.metrics.cancelledCount ?? 0,
                    tone: 'text-[#94A8C7]',
                  },
                  {
                    label: 'Converted Paid',
                    value: premiumAnalytics?.metrics.convertedCount ?? 0,
                    tone: 'text-[#C084FC]',
                  },
                ].map(card => (
                  <div
                    key={card.label}
                    className="rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-4 space-y-1"
                  >
                    <p className="text-[11px] uppercase tracking-wider text-[#94A8C7]">
                      {card.label}
                    </p>
                    <p className={`text-2xl font-['Cinzel'] font-black tabular-nums ${card.tone}`}>
                      {card.value.toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>

              {/* 14-Day Daily Growth Chart + Country & Currency Breakdowns */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-6 rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                      14-Day Daily Pre-Registration Growth
                    </h3>
                    <span className="text-[11px] font-mono text-[#94A8C7]">
                      Razorpay Checkout:{' '}
                      <strong className="text-[#E7B94F]">
                        {premiumAnalytics?.paymentsLaunched ? 'LIVE' : 'PRE-LAUNCH'}
                      </strong>
                    </span>
                  </div>

                  {(() => {
                    const rows = premiumAnalytics?.dailyGrowth || [];
                    const maxDaily = Math.max(1, ...rows.map(r => r.newRegistrations));
                    return (
                      <div className="space-y-3">
                        <div className="h-36 flex items-end gap-1.5 pt-4 border-b border-[#1E2E58]">
                          {rows.map(d => {
                            const hPct = Math.max(4, Math.round((d.newRegistrations / maxDaily) * 100));
                            return (
                              <div
                                key={d.day}
                                title={`${d.day}: ${d.newRegistrations} new (${d.cumulativeRegistrations} cumulative)`}
                                className="flex-1 flex flex-col items-center justify-end h-full group"
                              >
                                <span className="text-[9px] font-mono text-[#94A8C7] opacity-0 group-hover:opacity-100 mb-1 tabular-nums">
                                  {d.newRegistrations}
                                </span>
                                <div
                                  className="w-full rounded-t bg-gradient-to-t from-[#6638B8] to-[#E7B94F] transition-all"
                                  style={{ height: `${hPct}%` }}
                                />
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono text-[#647A9E]">
                          <span>{rows[0]?.day || '—'}</span>
                          <span>Daily New Signups</span>
                          <span>{rows[rows.length - 1]?.day || '—'}</span>
                        </div>
                      </div>
                    );
                  })()}
                </section>

                <section className="lg:col-span-3 rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-5 space-y-3">
                  <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                    By Country
                  </h3>
                  <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                    {!premiumAnalytics || premiumAnalytics.byCountry.length === 0 ? (
                      <p className="text-xs text-[#94A8C7]">No country registrations yet.</p>
                    ) : (
                      premiumAnalytics.byCountry.map(item => (
                        <div key={item.countryCode} className="space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[#E2E8F0]">
                              {item.countryName} ({item.countryCode})
                            </span>
                            <span className="font-mono font-bold text-[#E7B94F] tabular-nums">
                              {item.count}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                <section className="lg:col-span-3 rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-5 space-y-3">
                  <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                    By Currency
                  </h3>
                  <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                    {!premiumAnalytics || premiumAnalytics.byCurrency.length === 0 ? (
                      <p className="text-xs text-[#94A8C7]">No currency breakdown yet.</p>
                    ) : (
                      premiumAnalytics.byCurrency.map(item => (
                        <div key={item.currencyCode} className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[#E2E8F0]">{item.currencyCode}</span>
                          <span className="font-mono font-bold text-[#38D9F5] tabular-nums">
                            {item.count}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>

              {/* Active Founding Member Plan Configuration (Preserving Historical Config History) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <section className="xl:col-span-7 rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#6638B8]/25 pb-3">
                    <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F] flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5" />
                      Active Campaign Plan · LIFEQUEST — Founding Member
                    </h3>
                    <span className="text-[11px] font-mono text-[#16A34A]">Single Active Plan</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-[#94A8C7] block">Plan Name</span>
                      <span className="font-semibold text-[#F2F7FF]">LIFEQUEST — Founding Member</span>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-[#94A8C7] block">Price</span>
                      <span className="font-mono font-bold text-[#E7B94F] tabular-nums">₹99 INR</span>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-[#94A8C7] block">Historical Records</span>
                      <span className="text-[#C4B7E0]">Preserved read-only</span>
                    </div>
                  </div>
                  <div className="border-t border-[#1E2E58] pt-3 space-y-1.5 text-xs text-[#C4B7E0]">
                    <p className="font-semibold text-[#F2F7FF]">Included Founding Member Benefits</p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 list-disc list-inside text-[#94A8C7]">
                      <li>Exclusive founding-member status</li>
                      <li>Early access benefits</li>
                      <li>Special founding-member profile badge</li>
                      <li>Priority access to selected future features</li>
                      <li>Exclusive community recognition</li>
                    </ul>
                  </div>
                </section>

                <section className="xl:col-span-5 rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-5 space-y-4">
                  <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                    Founding Member Campaign Config (INR)
                  </h3>
                  <form
                    onSubmit={async e => {
                      e.preventDefault();
                      setPriceSaving(true);
                      setPriceSaveMsg(null);
                      const res = await upsertSuperadminPremiumPricing({
                        countryCode: 'IN',
                        countryName: priceForm.countryName.trim() || 'LIFEQUEST — Founding Member',
                        regionGroup: 'Founding Member',
                        currencyCode: 'INR',
                        currencySymbol: '₹',
                        minorUnitMultiplier: 100,
                        monthlyAmountMinor: 9900,
                        yearlyAmountMinor: null,
                        lifetimeAmountMinor: null,
                        isAvailable: priceForm.isAvailable,
                        isActive: priceForm.isActive,
                        priceGuaranteeMode: 'launch_locked',
                      });
                      setPriceSaving(false);
                      if (res.success) {
                        setPriceSaveMsg({
                          type: 'ok',
                          text: `Saved Founding Member ₹99 INR config (v${res.pricing?.configVersion ?? '?'}).`,
                        });
                        await loadPremiumAnalytics();
                      } else {
                        setPriceSaveMsg({ type: 'err', text: res.error || 'Failed to save config.' });
                      }
                    }}
                    className="space-y-3 text-xs"
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1 col-span-2">
                        <span className="text-[#94A8C7] block">Plan Display Name</span>
                        <input
                          value={priceForm.countryName}
                          onChange={e => setPriceForm(p => ({ ...p, countryName: e.target.value }))}
                          className="w-full px-2.5 py-1.5 rounded bg-[#050816] border border-[#1E2E58] text-[#F2F7FF]"
                          required
                        />
                      </label>
                      <div>
                        <span className="text-[#94A8C7] block mb-1">Active Price</span>
                        <div className="px-2.5 py-1.5 rounded bg-[#050816] border border-[#1E2E58] text-[#E7B94F] font-mono tabular-nums">
                          ₹99 (9900 paise INR)
                        </div>
                      </div>
                      <div>
                        <span className="text-[#94A8C7] block mb-1">Guarantee</span>
                        <div className="px-2.5 py-1.5 rounded bg-[#050816] border border-[#1E2E58] text-[#C084FC] font-mono">
                          launch_locked
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={priceForm.isAvailable}
                          onChange={e =>
                            setPriceForm(p => ({ ...p, isAvailable: e.target.checked }))
                          }
                        />
                        <span>Pre-Registration Open</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={priceForm.isActive}
                          onChange={e => setPriceForm(p => ({ ...p, isActive: e.target.checked }))}
                        />
                        <span>Active</span>
                      </label>
                    </div>

                    {priceSaveMsg && (
                      <p className={priceSaveMsg.type === 'ok' ? 'text-[#16A34A]' : 'text-[#FCA5A5]'}>
                        {priceSaveMsg.text}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={priceSaving}
                      className="w-full py-2 rounded-lg bg-gradient-to-r from-[#E7B94F] to-[#FFD978] text-[#170F29] font-bold uppercase tracking-wider cursor-pointer"
                    >
                      {priceSaving ? 'Saving...' : 'Sync Founding Member Config'}
                    </button>
                  </form>
                </section>
              </div>

              {/* Launch Readiness Notification Dispatcher + Registrations Table */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <section className="xl:col-span-8 rounded-xl border border-[#6638B8]/35 bg-[#090F24] overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#6638B8]/25 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                      Latest Pre-Registrations
                    </h3>
                    <div className="flex items-center gap-2">
                      <select
                        value={premStatusFilter}
                        onChange={e => setPremStatusFilter(e.target.value)}
                        className="px-2 py-1 rounded bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF]"
                      >
                        <option value="">All Statuses</option>
                        <option value="registered">Registered</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="converted_to_paid">Converted Paid</option>
                      </select>
                      <input
                        value={premCountryFilter}
                        onChange={e => setPremCountryFilter(e.target.value.toUpperCase())}
                        placeholder="Country (e.g. IN)"
                        className="w-28 px-2 py-1 rounded bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF] font-mono"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1E2E58] text-[10px] font-mono uppercase text-[#94A8C7] sticky top-0 bg-[#090F24]">
                        <tr>
                          <th className="py-2 px-3">Player</th>
                          <th className="py-2 px-3">Country</th>
                          <th className="py-2 px-3">Price</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3 text-right">Registered</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2E58]/70">
                        {!premiumAnalytics || premiumAnalytics.latestRegistrations.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-[#94A8C7]">
                              No matching pre-registrations yet.
                            </td>
                          </tr>
                        ) : (
                          premiumAnalytics.latestRegistrations.map(row => (
                            <tr key={row.id} className="hover:bg-[#101836]">
                              <td className="py-2 px-3">
                                <span className="font-semibold text-[#F2F7FF] block">
                                  {row.username || row.userId.slice(0, 8)}
                                </span>
                                {row.email && (
                                  <span className="text-[10px] font-mono text-[#94A8C7]">
                                    {row.email}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-[#E2E8F0]">
                                {row.countryName} ({row.countryCode})
                              </td>
                              <td className="py-2 px-3 font-mono text-[#E7B94F] tabular-nums">
                                {formatCurrencyFromMinor({
                                  amountMinor: row.displayedAmountMinor,
                                  currencyCode: row.displayCurrency,
                                  minorUnitMultiplier: row.minorUnitMultiplier,
                                })}
                              </td>
                              <td className="py-2 px-3 font-mono uppercase text-[11px] text-[#38D9F5]">
                                {row.status}
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-[#94A8C7] whitespace-nowrap">
                                {formatDateTime(row.registeredAt)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="xl:col-span-4 rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-5 space-y-3">
                  <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F] flex items-center gap-1.5">
                    <Send className="w-3.5 h-3.5" />
                    Notify Pre-Registered Cohort
                  </h3>
                  <p className="text-xs text-[#94A8C7]">
                    Send a real in-app launch announcement to every user with an active Premium pre-registration.
                  </p>
                  <input
                    value={launchTitle}
                    onChange={e => setLaunchTitle(e.target.value)}
                    placeholder="Notification title"
                    className="w-full px-3 py-2 rounded bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF]"
                  />
                  <textarea
                    rows={3}
                    value={launchBody}
                    onChange={e => setLaunchBody(e.target.value)}
                    placeholder="Announcement body"
                    className="w-full px-3 py-2 rounded bg-[#050816] border border-[#1E2E58] text-xs text-[#F2F7FF]"
                  />
                  {launchNoticeMsg && (
                    <p className="text-xs text-[#16A34A]">{launchNoticeMsg}</p>
                  )}
                  <button
                    type="button"
                    disabled={launchSending}
                    onClick={async () => {
                      setLaunchSending(true);
                      setLaunchNoticeMsg(null);
                      const res = await sendSuperadminPremiumLaunchNotice({
                        title: launchTitle,
                        body: launchBody,
                      });
                      setLaunchSending(false);
                      if (res.success) {
                        setLaunchNoticeMsg(
                          `Dispatched to ${res.notificationsCreated ?? 0} of ${res.targetedUsers ?? 0} pre-registered players.`
                        );
                      } else {
                        setLaunchNoticeMsg(res.error || 'Could not dispatch launch notice.');
                      }
                    }}
                    className="w-full py-2 rounded-lg bg-[#6638B8] hover:brightness-110 text-xs font-bold text-[#F2F7FF] cursor-pointer"
                  >
                    {launchSending ? 'Sending...' : 'Send Launch Notification'}
                  </button>
                </section>
              </div>
            </div>
          )}

          {/* 8. COMMUNITY TESTING HUB ADMIN */}
          {activeSection === 'testing' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-['Cinzel'] text-lg font-bold text-[#F2F7FF] flex items-center gap-2">
                    <FlaskConical className="w-5 h-5 text-[#E7B94F]" />
                    Community Testing Hub Directives
                  </h2>
                  <p className="text-xs text-[#94A8C7] mt-0.5">
                    Publish testing instructions and focus areas visible only to verified <span className="font-mono text-[#38D9F5]">community_tester</span> accounts and administrators.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadTestingAnnouncements()}
                  disabled={testingLoading}
                  className="px-3 py-1.5 rounded-lg border border-[#6638B8]/40 bg-[#090F24] hover:border-[#E7B94F]/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {testingError && (
                <div className="border border-[#DC2626]/45 bg-[#DC2626]/10 rounded-xl p-4 text-xs text-[#FCA5A5]">
                  {testingError}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <section className="xl:col-span-5 rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-5 space-y-4">
                  <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                    {testingDraft.id ? 'Edit Testing Announcement' : 'Publish Testing Announcement'}
                  </h3>
                  <form
                    onSubmit={async e => {
                      e.preventDefault();
                      setTestingSaving(true);
                      setTestingSaveMsg(null);
                      const res = await upsertSuperadminTestingAnnouncement(testingDraft);
                      setTestingSaving(false);
                      if (res.success) {
                        setTestingSaveMsg({
                          type: 'ok',
                          text: 'Saved testing directive for Community Testers.',
                        });
                        setTestingDraft({
                          title: '',
                          body: '',
                          focusArea: "Today's Training & Attribute Sync",
                          versionTag: 'v2.0',
                          isPinned: true,
                          isActive: true,
                        });
                        await loadTestingAnnouncements();
                      } else {
                        setTestingSaveMsg({
                          type: 'err',
                          text: res.error || 'Could not save announcement.',
                        });
                      }
                    }}
                    className="space-y-3 text-xs"
                  >
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                        Title
                      </label>
                      <input
                        type="text"
                        required
                        value={testingDraft.title}
                        onChange={e => setTestingDraft(p => ({ ...p, title: e.target.value }))}
                        placeholder="e.g., Verify Attribute XP Sync & Founding Member Flow"
                        className="w-full px-3 py-2 rounded-lg bg-[#050816] border border-[#1E2E58] text-[#F2F7FF] outline-none focus:border-[#E7B94F]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                          Focus Area
                        </label>
                        <input
                          type="text"
                          value={testingDraft.focusArea}
                          onChange={e => setTestingDraft(p => ({ ...p, focusArea: e.target.value }))}
                          className="w-full px-3 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] text-[#F2F7FF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                          Version Tag
                        </label>
                        <input
                          type="text"
                          value={testingDraft.versionTag}
                          onChange={e => setTestingDraft(p => ({ ...p, versionTag: e.target.value }))}
                          className="w-full px-3 py-1.5 rounded-lg bg-[#050816] border border-[#1E2E58] font-mono text-[#E7B94F]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#94A8C7] mb-1">
                        Testing Instructions
                      </label>
                      <textarea
                        rows={4}
                        required
                        value={testingDraft.body}
                        onChange={e => setTestingDraft(p => ({ ...p, body: e.target.value }))}
                        placeholder="Specify steps testers should verify and what edge cases to log..."
                        className="w-full px-3 py-2 rounded-lg bg-[#050816] border border-[#1E2E58] text-[#F2F7FF] outline-none focus:border-[#E7B94F]"
                      />
                    </div>

                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-1.5 cursor-pointer text-[#B8C4DB]">
                        <input
                          type="checkbox"
                          checked={testingDraft.isPinned}
                          onChange={e => setTestingDraft(p => ({ ...p, isPinned: e.target.checked }))}
                        />
                        <span>Pinned Directive</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-[#B8C4DB]">
                        <input
                          type="checkbox"
                          checked={testingDraft.isActive}
                          onChange={e => setTestingDraft(p => ({ ...p, isActive: e.target.checked }))}
                        />
                        <span>Active in Tester Hub</span>
                      </label>
                    </div>

                    {testingSaveMsg && (
                      <div
                        className={`p-2 rounded-lg border ${
                          testingSaveMsg.type === 'ok'
                            ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#86EFAC]'
                            : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5]'
                        }`}
                      >
                        {testingSaveMsg.text}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={testingSaving}
                        className="flex-1 py-2 rounded-lg bg-gradient-to-r from-[#E7B94F] to-[#FFD978] text-[#170F29] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                      >
                        {testingSaving ? 'Saving...' : testingDraft.id ? 'Update Directive' : 'Publish Directive'}
                      </button>
                      {testingDraft.id && (
                        <button
                          type="button"
                          onClick={() =>
                            setTestingDraft({
                              title: '',
                              body: '',
                              focusArea: "Today's Training & Attribute Sync",
                              versionTag: 'v2.0',
                              isPinned: true,
                              isActive: true,
                            })
                          }
                          className="px-3 py-2 rounded-lg border border-[#1E2E58] text-[#94A8C7] hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </section>

                <section className="xl:col-span-7 rounded-xl border border-[#6638B8]/35 bg-[#090F24] p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-[#6638B8]/25 pb-2.5">
                    <h3 className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#E7B94F]">
                      Published Directives ({testingAnnouncements.length})
                    </h3>
                  </div>

                  {testingAnnouncements.length === 0 ? (
                    <p className="text-xs text-[#94A8C7] py-8 text-center">
                      No Community Testing Hub directives published yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {testingAnnouncements.map(ann => (
                        <div
                          key={ann.id}
                          className="rounded-xl border border-[#1E2E58] bg-[#050816] p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2 text-[11px] font-mono">
                                <span className="text-[#E7B94F] flex items-center gap-1">
                                  {ann.isPinned && <Pin className="w-3 h-3" />}
                                  {ann.focusArea}
                                </span>
                                <span className="text-[#38D9F5]">{ann.versionTag}</span>
                                <span className={ann.isActive ? 'text-[#16A34A]' : 'text-[#94A8C7]'}>
                                  {ann.isActive ? 'active' : 'hidden'}
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-[#F2F7FF]">{ann.title}</h4>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setTestingDraft({
                                    id: ann.id,
                                    title: ann.title,
                                    body: ann.body,
                                    focusArea: ann.focusArea,
                                    versionTag: ann.versionTag,
                                    isPinned: ann.isPinned,
                                    isActive: ann.isActive,
                                  })
                                }
                                className="px-2.5 py-1 rounded border border-[#1E2E58] text-[11px] text-[#38D9F5] hover:border-[#38D9F5] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await deleteSuperadminTestingAnnouncement(ann.id);
                                  if (res.success) {
                                    await loadTestingAnnouncements();
                                  }
                                }}
                                className="p-1.5 rounded border border-[#DC2626]/40 text-[#FCA5A5] hover:bg-[#DC2626]/15 cursor-pointer"
                                title="Delete testing announcement"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-[#B8C4DB] whitespace-pre-wrap">{ann.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
