import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  CommunityTestingAnnouncement,
  CommunityTesterProgressEntry,
  VerifiedUserRole,
} from '../src/types/game.ts';

interface TestingHubLedgerFile {
  userRoles: Record<string, { role: 'player' | 'community_tester'; updatedBy: string; reason?: string | null; updatedAt: string }>;
  announcements: CommunityTestingAnnouncement[];
  progress: CommunityTesterProgressEntry[];
}

const DEFAULT_ANNOUNCEMENTS: CommunityTestingAnnouncement[] = [
  {
    id: 'cta-seed-1',
    title: 'Update 06 & Core Fitness Overhaul — Tester Focus Checklist',
    body: 'Please test the 3-tab Fitness Intelligence flow (Today’s Training, My Progress, AI Coach), confirm workout completions credit Strength/Endurance/Discipline/Consistency attributes, and report any mobile layout overlaps with screenshots.',
    focusArea: 'Fitness Intelligence & Attributes',
    versionTag: 'v06.1-rc',
    isPinned: true,
    isActive: true,
    createdBy: 'system',
    createdAt: new Date('2026-12-09T08:00:00.000Z').toISOString(),
    updatedAt: new Date('2026-12-09T08:00:00.000Z').toISOString(),
  },
];

function getLedgerPath(rootDir: string): string {
  return path.join(rootDir, '.lifequest_testing_hub.json');
}

export function readTestingHubLedger(rootDir: string): TestingHubLedgerFile {
  const filePath = getLedgerPath(rootDir);
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return {
          userRoles: parsed.userRoles && typeof parsed.userRoles === 'object' ? parsed.userRoles : {},
          announcements: Array.isArray(parsed.announcements)
            ? parsed.announcements
            : [...DEFAULT_ANNOUNCEMENTS],
          progress: Array.isArray(parsed.progress) ? parsed.progress : [],
        };
      }
    }
  } catch {
    // ignore corrupt ledger
  }
  return {
    userRoles: {},
    announcements: [...DEFAULT_ANNOUNCEMENTS],
    progress: [],
  };
}

export function writeTestingHubLedger(rootDir: string, ledger: TestingHubLedgerFile): void {
  fs.writeFileSync(getLedgerPath(rootDir), JSON.stringify(ledger, null, 2), 'utf8');
}

export function getLocalUserRole(rootDir: string, userId: string): VerifiedUserRole | undefined {
  if (!rootDir || !userId) return undefined;
  const ledger = readTestingHubLedger(rootDir);
  return ledger.userRoles[userId]?.role;
}

export function setLocalUserRole(
  rootDir: string,
  params: { userId: string; role: 'player' | 'community_tester'; updatedBy: string; reason?: string | null }
): { userId: string; role: 'player' | 'community_tester' } {
  const ledger = readTestingHubLedger(rootDir);
  ledger.userRoles[params.userId] = {
    role: params.role,
    updatedBy: params.updatedBy,
    reason: params.reason || null,
    updatedAt: new Date().toISOString(),
  };
  writeTestingHubLedger(rootDir, ledger);
  return { userId: params.userId, role: params.role };
}

export function listLocalTestingAnnouncements(
  rootDir: string,
  includeInactive = false
): CommunityTestingAnnouncement[] {
  const ledger = readTestingHubLedger(rootDir);
  return [...ledger.announcements]
    .filter(a => includeInactive || a.isActive)
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
}

export function upsertLocalTestingAnnouncement(
  rootDir: string,
  input: {
    id?: string;
    title: string;
    body: string;
    focusArea?: string;
    versionTag?: string;
    isPinned?: boolean;
    isActive?: boolean;
    createdBy?: string | null;
  }
): CommunityTestingAnnouncement {
  const ledger = readTestingHubLedger(rootDir);
  const nowIso = new Date().toISOString();
  const existingIdx = input.id ? ledger.announcements.findIndex(a => a.id === input.id) : -1;
  if (existingIdx >= 0) {
    const existing = ledger.announcements[existingIdx];
    const updated: CommunityTestingAnnouncement = {
      ...existing,
      title: input.title.trim(),
      body: input.body.trim(),
      focusArea: input.focusArea?.trim() || existing.focusArea,
      versionTag: input.versionTag?.trim() || existing.versionTag,
      isPinned: input.isPinned ?? existing.isPinned,
      isActive: input.isActive ?? existing.isActive,
      updatedAt: nowIso,
    };
    ledger.announcements[existingIdx] = updated;
    writeTestingHubLedger(rootDir, ledger);
    return updated;
  }

  const created: CommunityTestingAnnouncement = {
    id: `cta_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    title: input.title.trim(),
    body: input.body.trim(),
    focusArea: input.focusArea?.trim() || 'General Testing',
    versionTag: input.versionTag?.trim() || 'v1.0',
    isPinned: Boolean(input.isPinned),
    isActive: input.isActive !== false,
    createdBy: input.createdBy ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  ledger.announcements.unshift(created);
  writeTestingHubLedger(rootDir, ledger);
  return created;
}

export function deleteLocalTestingAnnouncement(rootDir: string, id: string): boolean {
  const ledger = readTestingHubLedger(rootDir);
  const before = ledger.announcements.length;
  ledger.announcements = ledger.announcements.filter(a => a.id !== id);
  if (ledger.announcements.length !== before) {
    writeTestingHubLedger(rootDir, ledger);
    return true;
  }
  return false;
}

export function listLocalTesterProgress(rootDir: string, userId: string): CommunityTesterProgressEntry[] {
  const ledger = readTestingHubLedger(rootDir);
  return ledger.progress
    .filter(p => p.userId === userId)
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
}

export function upsertLocalTesterProgress(
  rootDir: string,
  params: {
    userId: string;
    taskKey: string;
    taskTitle: string;
    status?: 'in_progress' | 'completed';
    notes?: string | null;
  }
): CommunityTesterProgressEntry {
  const ledger = readTestingHubLedger(rootDir);
  const nowIso = new Date().toISOString();
  const idx = ledger.progress.findIndex(
    p => p.userId === params.userId && p.taskKey === params.taskKey
  );
  const entry: CommunityTesterProgressEntry = {
    id: idx >= 0 ? ledger.progress[idx].id : `ctp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    userId: params.userId,
    taskKey: params.taskKey,
    taskTitle: params.taskTitle,
    status: params.status === 'in_progress' ? 'in_progress' : 'completed',
    notes: params.notes?.trim() || null,
    completedAt: nowIso,
  };
  if (idx >= 0) {
    ledger.progress[idx] = entry;
  } else {
    ledger.progress.unshift(entry);
  }
  writeTestingHubLedger(rootDir, ledger);
  return entry;
}
