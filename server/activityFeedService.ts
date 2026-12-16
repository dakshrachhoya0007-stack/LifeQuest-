import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveVerifiedCaller } from './authGuard.ts';
import type {
  AnnouncementCategory,
  AnnouncementPriority,
  AnnouncementStatus,
  CharacterClass,
  CommunityReportRecord,
  FeedComment,
  FeedCommentPermission,
  FeedFilter,
  FeedListResponse,
  FeedPost,
  FeedPostCategory,
  FeedReactionKey,
  OfficialAnnouncement,
} from '../src/types/game.ts';
import type { PrivacyFieldKey, SyncedProfileRecord } from './presenceAndPrivacy.ts';

interface StoredFeedPost {
  id: string;
  authorId: string;
  authorUsername: string;
  authorClass: CharacterClass;
  authorLevel: number;
  category: FeedPostCategory;
  eventKey: string;
  title: string;
  summary: string;
  imageUrl?: string | null;
  highlightValue?: string | null;
  privacyScope: 'everyone' | 'friends' | 'nobody';
  commentPermission: FeedCommentPermission;
  verified: boolean;
  editedAt?: string | null;
  isHidden?: boolean;
  hiddenReason?: string | null;
  reactionsByEmoji: Record<FeedReactionKey, string[]>;
  comments: FeedComment[];
  createdAt: string;
}

interface ActivityFeedLedgerFile {
  posts: StoredFeedPost[];
}

const VALID_REACTIONS = new Set<FeedReactionKey>(['like', '🔥', '⚔️', '🏆', '💪']);
const VALID_COMMENT_PERMS = new Set<FeedCommentPermission>(['everyone', 'friends', 'nobody']);
const VALID_FILTERS = new Set<FeedFilter>([
  'all',
  'latest',
  'popular',
  'announcements',
  'friends',
  'achievements',
  'workouts',
  'competitions',
]);
const VALID_ANNOUNCEMENT_CATEGORIES = new Set<AnnouncementCategory>([
  'Official News',
  'Game Updates',
  'Events',
  'Maintenance',
  'Important Notices',
  'Emergency Announcements',
]);
const VALID_ANNOUNCEMENT_PRIORITIES = new Set<AnnouncementPriority>([
  'normal',
  'high',
  'critical',
  'emergency',
]);
const VALID_ANNOUNCEMENT_STATUSES = new Set<AnnouncementStatus>([
  'draft',
  'scheduled',
  'published',
  'archived',
  'expired',
]);

const sanitizeCommunityImageUrl = (raw: unknown): { ok: boolean; value: string | null; error?: string } => {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { ok: true, value: null };
  }
  const str = String(raw).trim();
  if (str.length > 550_000) {
    return { ok: false, value: null, error: 'Image attachment exceeds maximum allowed size (~400 KB).' };
  }
  if (/^https?:\/\/[^\s<>'"]+$/i.test(str) || /^\/assets\/[a-zA-Z0-9_./-]+$/.test(str)) {
    return { ok: true, value: str };
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(str)) {
    return { ok: true, value: str };
  }
  return {
    ok: false,
    value: null,
    error: 'Image must be an https:// URL or PNG/JPEG/WEBP/GIF upload.',
  };
};

const priorityWeight = (p: AnnouncementPriority): number => {
  switch (p) {
    case 'emergency':
      return 4;
    case 'critical':
      return 3;
    case 'high':
      return 2;
    default:
      return 1;
  }
};

export interface ActivityFeedDeps {
  privacyHelper: {
    getRelationForUsers: (
      targetId: string,
      viewerId: string | null
    ) => { relation: 'self' | 'friends' | 'none' | 'blocked'; blockedByMe: boolean };
    getProfileSnapshot: (userId: string) => SyncedProfileRecord | null;
    canViewFieldForUsers: (
      targetId: string,
      viewerId: string | null,
      field: PrivacyFieldKey
    ) => boolean;
    broadcastDomainEvent: (eventType: string, payload: unknown, targetUserIds?: string[]) => void;
  };
  onSocialInteraction?: (params: {
    recipientUserId: string;
    actorUserId: string;
    actorUsername: string;
    kind: 'like' | 'reaction' | 'comment';
    postId: string;
    postTitle: string;
    detail?: string;
  }) => Promise<void>;
}

const categoryToPrivacyField = (cat: FeedPostCategory): PrivacyFieldKey => {
  switch (cat) {
    case 'workout':
      return 'workoutHistory';
    case 'record':
      return 'personalRecords';
    case 'achievement':
      return 'achievements';
    case 'level_up':
      return 'level';
    case 'competition':
    case 'milestone':
    default:
      return 'achievements';
  }
};

export function createActivityFeedService(rootDir: string, deps: ActivityFeedDeps) {
  const LEDGER_PATH = path.join(rootDir, '.lifequest_activity_feed.json');
  const REPORTS_PATH = path.join(rootDir, '.lifequest_community_reports.json');
  const ANNOUNCEMENTS_PATH = path.join(rootDir, '.lifequest_announcements.json');
  const postRateWindowByUser = new Map<string, number[]>();
  let queue: Promise<void> = Promise.resolve();

  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = queue;
    queue = new Promise<void>(resolve => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const readLedger = (): ActivityFeedLedgerFile => {
    try {
      if (fs.existsSync(LEDGER_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
        if (parsed && Array.isArray(parsed.posts)) {
          return { posts: parsed.posts };
        }
      }
    } catch {
      // ignore corrupted read
    }
    return { posts: [] };
  };

  const writeLedger = (data: ActivityFeedLedgerFile) => {
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(data, null, 2), 'utf8');
  };

  const readReports = (): CommunityReportRecord[] => {
    try {
      if (fs.existsSync(REPORTS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(REPORTS_PATH, 'utf8'));
        if (parsed && Array.isArray(parsed.reports)) return parsed.reports;
      }
    } catch {
      // ignore
    }
    return [];
  };

  const writeReports = (reports: CommunityReportRecord[]) => {
    fs.writeFileSync(REPORTS_PATH, JSON.stringify({ reports }, null, 2), 'utf8');
  };

  const readAnnouncements = (): OfficialAnnouncement[] => {
    try {
      if (fs.existsSync(ANNOUNCEMENTS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(ANNOUNCEMENTS_PATH, 'utf8'));
        if (parsed && Array.isArray(parsed.announcements)) return parsed.announcements;
      }
    } catch {
      // ignore
    }
    return [];
  };

  const writeAnnouncements = (announcements: OfficialAnnouncement[]) => {
    fs.writeFileSync(ANNOUNCEMENTS_PATH, JSON.stringify({ announcements }, null, 2), 'utf8');
  };

  const reconcileAnnouncementLifecycle = (list: OfficialAnnouncement[]): { list: OfficialAnnouncement[]; changed: boolean } => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let changed = false;
    const next = list.map(a => {
      if (a.status === 'scheduled' && a.scheduledAt) {
        const schedMs = Date.parse(a.scheduledAt);
        if (!Number.isNaN(schedMs) && schedMs <= nowMs) {
          changed = true;
          return {
            ...a,
            status: 'published' as const,
            publishedAt: a.publishedAt || nowIso,
            updatedAt: nowIso,
          };
        }
      }
      if (a.status === 'published' && a.expiresAt) {
        const expMs = Date.parse(a.expiresAt);
        if (!Number.isNaN(expMs) && expMs <= nowMs) {
          changed = true;
          return {
            ...a,
            status: 'expired' as const,
            updatedAt: nowIso,
          };
        }
      }
      return a;
    });
    return { list: next, changed };
  };

  const formatPostForViewer = (post: StoredFeedPost, viewerId: string): FeedPost | null => {
    if (post.isHidden) return null;
    const rel = deps.privacyHelper.getRelationForUsers(post.authorId, viewerId).relation;
    if (rel === 'blocked') return null;

    if (rel !== 'self' && post.category !== 'community_post') {
      if (post.privacyScope === 'nobody') return null;
      if (post.privacyScope === 'friends' && rel !== 'friends') return null;

      const privField = categoryToPrivacyField(post.category);
      if (!deps.privacyHelper.canViewFieldForUsers(post.authorId, viewerId, privField)) {
        return null;
      }
    } else if (rel !== 'self') {
      if (post.privacyScope === 'nobody') return null;
      if (post.privacyScope === 'friends' && rel !== 'friends') return null;
    }

    const canSeeFitnessStats =
      rel === 'self' ||
      deps.privacyHelper.canViewFieldForUsers(post.authorId, viewerId, 'fitnessStats');

    const canComment =
      rel === 'self' ||
      (post.commentPermission === 'everyone' ||
        (post.commentPermission === 'friends' && rel === 'friends'));

    const reactions: Record<FeedReactionKey, number> = {
      like: (post.reactionsByEmoji.like || []).length,
      '🔥': (post.reactionsByEmoji['🔥'] || []).length,
      '⚔️': (post.reactionsByEmoji['⚔️'] || []).length,
      '🏆': (post.reactionsByEmoji['🏆'] || []).length,
      '💪': (post.reactionsByEmoji['💪'] || []).length,
    };

    const myReactions = (Object.keys(reactions) as FeedReactionKey[]).filter(k =>
      (post.reactionsByEmoji[k] || []).includes(viewerId)
    );

    // Filter out comments from users who blocked viewer or whom viewer blocked
    const visibleComments = post.comments.filter(
      c => deps.privacyHelper.getRelationForUsers(c.authorId, viewerId).relation !== 'blocked'
    );

    const canSeeIdentity =
      rel === 'self' ||
      deps.privacyHelper.canViewFieldForUsers(post.authorId, viewerId, 'usernameAvatar');
    const authorSnap = canSeeIdentity ? deps.privacyHelper.getProfileSnapshot(post.authorId) : null;

    return {
      id: post.id,
      authorId: post.authorId,
      authorUsername: post.authorUsername,
      authorAvatarUrl: authorSnap?.avatarUrl || null,
      authorClass: post.authorClass,
      authorLevel: deps.privacyHelper.canViewFieldForUsers(post.authorId, viewerId, 'level')
        ? post.authorLevel
        : 1,
      category: post.category,
      eventKey: post.eventKey,
      title: post.title,
      summary: post.summary,
      imageUrl: post.imageUrl || null,
      highlightValue:
        post.category === 'workout' && !canSeeFitnessStats ? 'Verified Workout' : post.highlightValue,
      privacyScope: post.privacyScope,
      commentPermission: post.commentPermission,
      canComment,
      canEdit: rel === 'self',
      canDelete: rel === 'self',
      editedAt: post.editedAt || null,
      verified: post.verified,
      reactions,
      myReactions,
      comments: visibleComments,
      createdAt: post.createdAt,
    };
  };

  /**
   * Server-trusted verified activity publication (deduped via (authorId, eventKey)).
   * Never creates fake achievements or duplicate posts.
   */
  const publishVerifiedPost = async (params: {
    authorId: string;
    authorUsername: string;
    authorClass?: CharacterClass;
    authorLevel?: number;
    category: FeedPostCategory;
    eventKey: string;
    title: string;
    summary: string;
    highlightValue?: string | null;
    commentPermission?: FeedCommentPermission;
  }): Promise<{ created: boolean; post?: StoredFeedPost }> => {
    const cleanKey = params.eventKey.trim();
    if (!params.authorId || !cleanKey) return { created: false };

    const snap = deps.privacyHelper.getProfileSnapshot(params.authorId);
    const priv = snap?.privacySettings;
    const defaultPrivacy: 'everyone' | 'friends' | 'nobody' = priv?.privateByDefault
      ? 'nobody'
      : snap?.profileVisibility === 'friends_only'
      ? 'friends'
      : snap?.profileVisibility === 'private'
      ? 'nobody'
      : 'everyone';

    const outcome = await withLock(() => {
      const ledger = readLedger();
      const dup = ledger.posts.find(
        p => p.authorId === params.authorId && p.eventKey === cleanKey
      );
      if (dup) return { created: false as const, post: dup };

      const newPost: StoredFeedPost = {
        id: `feed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        authorId: params.authorId,
        authorUsername: (params.authorUsername || snap?.username || 'Champion').slice(0, 48),
        authorClass: params.authorClass || (snap?.characterClass as CharacterClass) || 'Warrior',
        authorLevel: Math.max(1, Math.round(params.authorLevel ?? snap?.level ?? 1)),
        category: params.category,
        eventKey: cleanKey,
        title: params.title.trim().slice(0, 140),
        summary: params.summary.trim().slice(0, 420),
        highlightValue: params.highlightValue ? String(params.highlightValue).slice(0, 64) : null,
        privacyScope: defaultPrivacy,
        commentPermission:
          params.commentPermission && VALID_COMMENT_PERMS.has(params.commentPermission)
            ? params.commentPermission
            : 'everyone',
        verified: true,
        reactionsByEmoji: { like: [], '🔥': [], '⚔️': [], '🏆': [], '💪': [] },
        comments: [],
        createdAt: new Date().toISOString(),
      };

      ledger.posts.unshift(newPost);
      ledger.posts = ledger.posts.slice(0, 400);
      writeLedger(ledger);
      return { created: true as const, post: newPost };
    });

    if (outcome.created) {
      deps.privacyHelper.broadcastDomainEvent('feed:update', {
        action: 'post_created',
        postId: outcome.post.id,
        authorId: params.authorId,
      });
    }

    return outcome;
  };

  const registerRoutes = (app: Express) => {
    app.get('/api/feed/list', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const filterRaw = String(req.query.filter || 'all').trim() as FeedFilter;
      const filter: FeedFilter = VALID_FILTERS.has(filterRaw) ? filterRaw : 'all';
      const sortRaw = String(req.query.sort || '').trim();
      const sortMode = filter === 'popular' || sortRaw === 'popular' ? 'popular' : 'latest';
      const page = Math.max(1, Math.round(Number(req.query.page || 1)));
      const limit = Math.min(30, Math.max(1, Math.round(Number(req.query.limit || 10))));

      const payload: FeedListResponse = await withLock(() => {
        const ledger = readLedger();
        const visible: FeedPost[] = [];
        for (const p of ledger.posts) {
          if (filter === 'friends') {
            const rel = deps.privacyHelper.getRelationForUsers(p.authorId, auth.userId!).relation;
            if (rel !== 'friends' && rel !== 'self') continue;
          } else if (filter === 'achievements') {
            if (p.category !== 'achievement' && p.category !== 'milestone' && p.category !== 'level_up') {
              continue;
            }
          } else if (filter === 'workouts') {
            if (p.category !== 'workout' && p.category !== 'record') continue;
          } else if (filter === 'competitions') {
            if (p.category !== 'competition') continue;
          }

          const formatted = formatPostForViewer(p, auth.userId!);
          if (formatted) visible.push(formatted);
        }

        if (sortMode === 'popular') {
          visible.sort((a, b) => {
            const scoreA =
              Object.values(a.reactions).reduce((s, n) => s + n, 0) + a.comments.length * 2;
            const scoreB =
              Object.values(b.reactions).reduce((s, n) => s + n, 0) + b.comments.length * 2;
            return scoreB - scoreA || Date.parse(b.createdAt) - Date.parse(a.createdAt);
          });
        } else {
          visible.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        }

        const start = (page - 1) * limit;
        const paged = visible.slice(start, start + limit);
        return {
          posts: paged,
          page,
          limit,
          totalPosts: visible.length,
          hasMore: start + limit < visible.length,
        };
      });

      res.json({ success: true, ...payload });
    });

    app.get('/api/announcements/active', async (_req: Request, res: Response) => {
      const announcements = await withLock(() => {
        const raw = readAnnouncements();
        const { list, changed } = reconcileAnnouncementLifecycle(raw);
        if (changed) writeAnnouncements(list);
        const nowMs = Date.now();
        return list
          .filter(
            a =>
              a.status === 'published' &&
              (!a.expiresAt || Date.parse(a.expiresAt) > nowMs)
          )
          .sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            const pw = priorityWeight(b.priority) - priorityWeight(a.priority);
            if (pw !== 0) return pw;
            return (
              Date.parse(b.publishedAt || b.createdAt) -
              Date.parse(a.publishedAt || a.createdAt)
            );
          });
      });

      res.json({ success: true, announcements });
    });

    app.post('/api/feed/create-post', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const nowMs = Date.now();
      const recentWindow = (postRateWindowByUser.get(auth.userId) || []).filter(
        t => nowMs - t < 60_000
      );
      if (recentWindow.length >= 5) {
        res.status(429).json({
          success: false,
          error: 'Rate limit reached: wait a moment before publishing another community post.',
        });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      if (
        body.category === 'achievement' ||
        body.category === 'level_up' ||
        body.verified === true
      ) {
        res.status(400).json({
          success: false,
          error: 'Community posts cannot spoof verified system achievements or level-ups.',
        });
        return;
      }

      const title = String(body.title || '').trim();
      const summary = String(body.summary || body.body || '').trim();
      if (title.length < 2 || title.length > 120) {
        res.status(400).json({
          success: false,
          error: 'Post title must be between 2 and 120 characters.',
        });
        return;
      }
      if (summary.length < 2 || summary.length > 1500) {
        res.status(400).json({
          success: false,
          error: 'Post body must be between 2 and 1,500 characters.',
        });
        return;
      }

      const imgCheck = sanitizeCommunityImageUrl(body.imageUrl);
      if (!imgCheck.ok) {
        res.status(400).json({ success: false, error: imgCheck.error });
        return;
      }

      const commentPermission: FeedCommentPermission = VALID_COMMENT_PERMS.has(
        body.commentPermission
      )
        ? body.commentPermission
        : 'everyone';

      const snap = deps.privacyHelper.getProfileSnapshot(auth.userId);
      const priv = snap?.privacySettings;
      const defaultPrivacy: 'everyone' | 'friends' | 'nobody' =
        body.privacyScope === 'friends' || priv?.privateByDefault
          ? 'friends'
          : snap?.profileVisibility === 'friends_only'
          ? 'friends'
          : 'everyone';

      const created = await withLock(() => {
        const ledger = readLedger();
        const post: StoredFeedPost = {
          id: `cpost-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          authorId: auth.userId!,
          authorUsername: String(body.username || snap?.username || 'Champion').slice(0, 48),
          authorClass: (snap?.characterClass as CharacterClass) || 'Warrior',
          authorLevel: Math.max(1, Math.round(snap?.level ?? 1)),
          category: 'community_post',
          eventKey: `community:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
          title,
          summary,
          imageUrl: imgCheck.value,
          highlightValue: null,
          privacyScope: defaultPrivacy,
          commentPermission,
          verified: false,
          editedAt: null,
          isHidden: false,
          reactionsByEmoji: { like: [], '🔥': [], '⚔️': [], '🏆': [], '💪': [] },
          comments: [],
          createdAt: new Date().toISOString(),
        };
        ledger.posts.unshift(post);
        ledger.posts = ledger.posts.slice(0, 500);
        writeLedger(ledger);
        return formatPostForViewer(post, auth.userId!);
      });

      recentWindow.push(nowMs);
      postRateWindowByUser.set(auth.userId, recentWindow);

      deps.privacyHelper.broadcastDomainEvent('feed:update', {
        action: 'post_created',
        postId: created?.id,
        authorId: auth.userId,
      });

      res.json({ success: true, post: created });
    });

    app.post('/api/feed/edit', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const postId = String(body.postId || '').trim();
      const title = String(body.title || '').trim();
      const summary = String(body.summary || body.body || '').trim();

      if (!postId) {
        res.status(400).json({ success: false, error: 'Missing postId.' });
        return;
      }
      if (title.length < 2 || title.length > 120) {
        res.status(400).json({
          success: false,
          error: 'Post title must be between 2 and 120 characters.',
        });
        return;
      }
      if (summary.length < 2 || summary.length > 1500) {
        res.status(400).json({
          success: false,
          error: 'Post body must be between 2 and 1,500 characters.',
        });
        return;
      }

      const imgCheck =
        'imageUrl' in body
          ? sanitizeCommunityImageUrl(body.imageUrl)
          : { ok: true, value: undefined as unknown as string | null };
      if (!imgCheck.ok) {
        res.status(400).json({ success: false, error: imgCheck.error });
        return;
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const post = ledger.posts.find(p => p.id === postId);
        if (!post) return { status: 404, payload: { success: false, error: 'Post not found.' } };
        if (post.authorId !== auth.userId) {
          return {
            status: 403,
            payload: { success: false, error: 'Forbidden: only the original author can edit this post.' },
          };
        }
        post.title = title;
        post.summary = summary;
        if ('imageUrl' in body) {
          post.imageUrl = imgCheck.value;
        }
        if (body.commentPermission && VALID_COMMENT_PERMS.has(body.commentPermission)) {
          post.commentPermission = body.commentPermission;
        }
        post.editedAt = new Date().toISOString();
        writeLedger(ledger);
        return {
          status: 200,
          payload: { success: true, post: formatPostForViewer(post, auth.userId!) },
        };
      });

      if (result.status === 200) {
        deps.privacyHelper.broadcastDomainEvent('feed:update', { action: 'edited', postId });
      }
      res.status(result.status).json(result.payload);
    });

    app.post('/api/feed/report', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const postId = String(req.body?.postId || '').trim();
      const reason = String(req.body?.reason || '').trim();
      const details = typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 600) : null;
      if (!postId || reason.length < 3 || reason.length > 300) {
        res.status(400).json({
          success: false,
          error: 'A valid postId and report reason (3-300 chars) are required.',
        });
        return;
      }

      const snap = deps.privacyHelper.getProfileSnapshot(auth.userId);
      const outcome = await withLock(() => {
        const ledger = readLedger();
        const post = ledger.posts.find(p => p.id === postId);
        if (!post) return { status: 404, payload: { success: false, error: 'Post not found.' } };
        const reports = readReports();
        if (reports.some(r => r.postId === postId && r.reporterId === auth.userId)) {
          return {
            status: 409,
            payload: { success: false, error: 'You have already reported this post.' },
          };
        }
        const report: CommunityReportRecord = {
          id: `crep-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          postId,
          reporterId: auth.userId!,
          reporterUsername: snap?.username || String(req.body?.username || 'Champion').slice(0, 48),
          reason,
          details,
          status: 'pending',
          createdAt: new Date().toISOString(),
          postTitle: post.title,
          postSummary: post.summary,
          postAuthorId: post.authorId,
          postAuthorUsername: post.authorUsername,
          postCategory: post.category,
          postIsHidden: Boolean(post.isHidden),
        };
        reports.unshift(report);
        writeReports(reports);
        return { status: 200, payload: { success: true, report } };
      });

      res.status(outcome.status).json(outcome.payload);
    });

    // Reject unverified achievement claims; only verified server-linked notes or reflections allowed
    app.post('/api/feed/share-note', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      if (body.category === 'achievement' || body.category === 'level_up' || body.verified === true) {
        res.status(400).json({
          success: false,
          error: 'Achievements and level-ups can only be announced by verified server progression.',
        });
        return;
      }

      const verifiedRef = String(body.verifiedRef || '').trim();
      const summary = String(body.summary || '').trim();
      if (verifiedRef.length < 3 || summary.length < 4 || summary.length > 350) {
        res.status(400).json({
          success: false,
          error: 'A verified activity reference and summary (4-350 chars) are required.',
        });
        return;
      }

      const resPost = await publishVerifiedPost({
        authorId: auth.userId,
        authorUsername: String(body.username || 'Champion'),
        category: 'workout',
        eventKey: `shared:${verifiedRef}`,
        title: String(body.title || 'Verified Training Reflection').slice(0, 100),
        summary,
        highlightValue: body.highlightValue ? String(body.highlightValue).slice(0, 48) : undefined,
        commentPermission: body.commentPermission,
      });

      if (!resPost.created) {
        res.status(409).json({ success: false, error: 'This verified activity has already been posted.' });
        return;
      }

      res.json({ success: true, postId: resPost.post?.id });
    });

    app.post('/api/feed/react', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const postId = String(req.body?.postId || '').trim();
      const emoji = String(req.body?.emoji || 'like').trim() as FeedReactionKey;
      const actorUsername = String(req.body?.username || 'Champion').slice(0, 48);
      if (!postId || !VALID_REACTIONS.has(emoji)) {
        res.status(400).json({ success: false, error: 'Invalid postId or reaction.' });
        return;
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const post = ledger.posts.find(p => p.id === postId);
        if (!post) return { status: 404, payload: { success: false, error: 'Post not found.' } };

        const view = formatPostForViewer(post, auth.userId!);
        if (!view) {
          return { status: 403, payload: { success: false, error: 'You cannot interact with this post.' } };
        }

        if (!post.reactionsByEmoji[emoji]) post.reactionsByEmoji[emoji] = [];
        const list = post.reactionsByEmoji[emoji];
        const idx = list.indexOf(auth.userId!);
        let added = false;
        if (idx >= 0) {
          list.splice(idx, 1);
        } else {
          list.push(auth.userId!);
          added = true;
        }
        writeLedger(ledger);
        return {
          status: 200,
          added,
          postAuthorId: post.authorId,
          postTitle: post.title,
          payload: { success: true, post: formatPostForViewer(post, auth.userId!) },
        };
      });

      if (result.status === 200 && 'added' in result && result.added && result.postAuthorId !== auth.userId) {
        if (deps.onSocialInteraction) {
          await deps.onSocialInteraction({
            recipientUserId: result.postAuthorId!,
            actorUserId: auth.userId,
            actorUsername,
            kind: emoji === 'like' ? 'like' : 'reaction',
            postId,
            postTitle: result.postTitle!,
            detail: emoji === 'like' ? undefined : emoji,
          });
        }
      }
      if (result.status === 200) {
        deps.privacyHelper.broadcastDomainEvent('feed:update', { action: 'reaction', postId });
      }

      res.status(result.status).json(result.payload);
    });

    app.post('/api/feed/comment', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const postId = String(req.body?.postId || '').trim();
      const bodyText = String(req.body?.body || '').trim();
      const actorUsername = String(req.body?.username || 'Champion').slice(0, 48);
      if (!postId || bodyText.length < 1 || bodyText.length > 400) {
        res.status(400).json({ success: false, error: 'Comment must be 1–400 characters.' });
        return;
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const post = ledger.posts.find(p => p.id === postId);
        if (!post) return { status: 404, payload: { success: false, error: 'Post not found.' } };

        const view = formatPostForViewer(post, auth.userId!);
        if (!view || !view.canComment) {
          return {
            status: 403,
            payload: { success: false, error: 'Comments are restricted by the author.' },
          };
        }

        const comment: FeedComment = {
          id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          postId,
          authorId: auth.userId!,
          authorUsername: actorUsername,
          body: bodyText,
          createdAt: new Date().toISOString(),
        };
        post.comments.push(comment);
        post.comments = post.comments.slice(-80);
        writeLedger(ledger);
        return {
          status: 200,
          postAuthorId: post.authorId,
          postTitle: post.title,
          commentId: comment.id,
          payload: { success: true, post: formatPostForViewer(post, auth.userId!) },
        };
      });

      if (result.status === 200 && 'postAuthorId' in result && result.postAuthorId !== auth.userId) {
        if (deps.onSocialInteraction) {
          await deps.onSocialInteraction({
            recipientUserId: result.postAuthorId!,
            actorUserId: auth.userId,
            actorUsername,
            kind: 'comment',
            postId,
            postTitle: result.postTitle!,
            detail: bodyText.slice(0, 90),
          });
        }
      }
      if (result.status === 200) {
        deps.privacyHelper.broadcastDomainEvent('feed:update', { action: 'comment', postId });
      }

      res.status(result.status).json(result.payload);
    });

    app.post('/api/feed/permissions', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const postId = String(req.body?.postId || '').trim();
      const permission = String(req.body?.commentPermission || '').trim() as FeedCommentPermission;
      if (!postId || !VALID_COMMENT_PERMS.has(permission)) {
        res.status(400).json({ success: false, error: 'Invalid postId or commentPermission.' });
        return;
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const post = ledger.posts.find(p => p.id === postId);
        if (!post) return { status: 404, payload: { success: false, error: 'Post not found.' } };
        if (post.authorId !== auth.userId) {
          return { status: 403, payload: { success: false, error: 'Only the post owner may change permissions.' } };
        }
        post.commentPermission = permission;
        writeLedger(ledger);
        return { status: 200, payload: { success: true, post: formatPostForViewer(post, auth.userId!) } };
      });

      if (result.status === 200) {
        deps.privacyHelper.broadcastDomainEvent('feed:update', { action: 'permissions', postId });
      }
      res.status(result.status).json(result.payload);
    });

    app.post('/api/feed/delete', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const postId = String(req.body?.postId || '').trim();
      if (!postId) {
        res.status(400).json({ success: false, error: 'Missing postId.' });
        return;
      }

      const result = await withLock(() => {
        const ledger = readLedger();
        const idx = ledger.posts.findIndex(p => p.id === postId);
        if (idx === -1) return { status: 404, payload: { success: false, error: 'Post not found.' } };
        if (ledger.posts[idx].authorId !== auth.userId) {
          return { status: 403, payload: { success: false, error: 'Forbidden: cannot delete another adventurer’s post.' } };
        }
        ledger.posts.splice(idx, 1);
        writeLedger(ledger);
        return { status: 200, payload: { success: true } };
      });

      if (result.status === 200) {
        deps.privacyHelper.broadcastDomainEvent('feed:update', { action: 'deleted', postId });
      }
      res.status(result.status).json(result.payload);
    });
  };

  const getCommunityOverviewSync = () => {
    const ledger = readLedger();
    const rawAnn = readAnnouncements();
    const { list: annList, changed } = reconcileAnnouncementLifecycle(rawAnn);
    if (changed) writeAnnouncements(annList);
    const reports = readReports();
    const nowMs = Date.now();
    return {
      totalPosts: ledger.posts.filter(p => !p.isHidden).length,
      hiddenPosts: ledger.posts.filter(p => p.isHidden).length,
      activeAnnouncements: annList.filter(
        a => a.status === 'published' && (!a.expiresAt || Date.parse(a.expiresAt) > nowMs)
      ).length,
      pendingReports: reports.filter(r => r.status === 'pending').length,
    };
  };

  const listCommunityReportsSync = (statusFilter?: string) => {
    const ledger = readLedger();
    const postById = new Map(ledger.posts.map(p => [p.id, p]));
    return readReports()
      .filter(r => !statusFilter || r.status === statusFilter)
      .map(r => {
        const post = postById.get(r.postId);
        return {
          ...r,
          postTitle: post?.title ?? r.postTitle ?? '[Deleted Post]',
          postSummary: post?.summary ?? r.postSummary ?? '',
          postAuthorId: post?.authorId ?? r.postAuthorId ?? null,
          postAuthorUsername: post?.authorUsername ?? r.postAuthorUsername ?? 'Unknown',
          postIsHidden: Boolean(post?.isHidden),
        };
      });
  };

  const resolveCommunityReport = async (
    reportId: string,
    action: 'dismiss' | 'hide_post' | 'delete_post',
    adminId: string,
    note?: string
  ): Promise<{ ok: boolean; status?: string; postId?: string; error?: string }> => {
    const out = await withLock(() => {
      const reports = readReports();
      const idx = reports.findIndex(r => r.id === reportId);
      if (idx === -1) return { ok: false, error: 'Report not found.' };
      const target = reports[idx];
      const ledger = readLedger();
      const nowIso = new Date().toISOString();

      let nextStatus: CommunityReportRecord['status'] = 'dismissed';
      if (action === 'hide_post') {
        nextStatus = 'resolved_hidden';
        const post = ledger.posts.find(p => p.id === target.postId);
        if (post) {
          post.isHidden = true;
          post.hiddenReason = note || target.reason;
          writeLedger(ledger);
        }
      } else if (action === 'delete_post') {
        nextStatus = 'resolved_deleted';
        const nextPosts = ledger.posts.filter(p => p.id !== target.postId);
        if (nextPosts.length !== ledger.posts.length) {
          ledger.posts = nextPosts;
          writeLedger(ledger);
        }
      }

      reports[idx] = {
        ...target,
        status: nextStatus,
        resolutionNote: note || null,
        resolvedBy: adminId,
        resolvedAt: nowIso,
      };
      writeReports(reports);
      return { ok: true, status: nextStatus, postId: target.postId };
    });

    if (out.ok && (action === 'hide_post' || action === 'delete_post')) {
      deps.privacyHelper.broadcastDomainEvent('feed:update', {
        action: action === 'hide_post' ? 'hidden' : 'deleted',
        postId: out.postId,
      });
    }
    return out;
  };

  const listAnnouncementsSync = (): OfficialAnnouncement[] => {
    const raw = readAnnouncements();
    const { list, changed } = reconcileAnnouncementLifecycle(raw);
    if (changed) writeAnnouncements(list);
    return [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  };

  const upsertAnnouncement = async (
    input: {
      id?: string;
      title: string;
      body: string;
      category: AnnouncementCategory;
      priority: AnnouncementPriority;
      status: AnnouncementStatus;
      isPinned: boolean;
      notifyPlayers: boolean;
      scheduledAt?: string | null;
      expiresAt?: string | null;
    },
    adminId: string
  ): Promise<{ ok: boolean; announcement?: OfficialAnnouncement; error?: string }> => {
    const title = String(input.title || '').trim();
    const bodyText = String(input.body || '').trim();
    if (title.length < 2 || title.length > 160) {
      return { ok: false, error: 'Announcement title must be 2–160 characters.' };
    }
    if (bodyText.length < 2 || bodyText.length > 4000) {
      return { ok: false, error: 'Announcement message must be 2–4,000 characters.' };
    }
    if (!VALID_ANNOUNCEMENT_CATEGORIES.has(input.category)) {
      return { ok: false, error: 'Invalid announcement category.' };
    }
    if (!VALID_ANNOUNCEMENT_PRIORITIES.has(input.priority)) {
      return { ok: false, error: 'Invalid announcement priority.' };
    }
    if (!VALID_ANNOUNCEMENT_STATUSES.has(input.status)) {
      return { ok: false, error: 'Invalid announcement status.' };
    }

    return withLock(() => {
      const list = readAnnouncements();
      const nowIso = new Date().toISOString();
      const existingIdx = input.id ? list.findIndex(a => a.id === input.id) : -1;
      if (input.id && existingIdx === -1) {
        return { ok: false, error: 'Announcement not found.' };
      }

      const publishedAt =
        input.status === 'published'
          ? (existingIdx >= 0 ? list[existingIdx].publishedAt : null) || nowIso
          : existingIdx >= 0
          ? list[existingIdx].publishedAt || null
          : null;

      const record: OfficialAnnouncement = {
        id:
          existingIdx >= 0
            ? list[existingIdx].id
            : `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        body: bodyText,
        category: input.category,
        priority: input.priority,
        status: input.status,
        isPinned: Boolean(input.isPinned),
        notifyPlayers: Boolean(input.notifyPlayers),
        scheduledAt: input.scheduledAt || null,
        publishedAt,
        expiresAt: input.expiresAt || null,
        createdBy: existingIdx >= 0 ? list[existingIdx].createdBy : adminId,
        createdAt: existingIdx >= 0 ? list[existingIdx].createdAt : nowIso,
        updatedAt: nowIso,
      };

      if (existingIdx >= 0) {
        list[existingIdx] = record;
      } else {
        list.unshift(record);
      }
      writeAnnouncements(list);
      return { ok: true, announcement: record };
    });
  };

  const deleteAnnouncement = async (id: string): Promise<{ ok: boolean; error?: string }> => {
    return withLock(() => {
      const list = readAnnouncements();
      const next = list.filter(a => a.id !== id);
      if (next.length === list.length) {
        return { ok: false, error: 'Announcement not found.' };
      }
      writeAnnouncements(next);
      return { ok: true };
    });
  };

  return {
    registerRoutes,
    publishVerifiedPost,
    getCommunityOverviewSync,
    listCommunityReportsSync,
    resolveCommunityReport,
    listAnnouncementsSync,
    upsertAnnouncement,
    deleteAnnouncement,
  };
}
