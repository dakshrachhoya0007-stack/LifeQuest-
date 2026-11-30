export interface XpProgressionResult {
  level: number;
  playerXP: number;
  playerXPNextLevel: number;
  levelsGained: number;
}

/**
 * Progressively scaling level curve for FITNESSFIGHT.
 * Level 1 -> 2 requires 150 XP; higher levels scale substantially steeper
 * so long-term progression feels earned while remaining achievable via
 * AI-verified training, quests, and dungeon victories.
 */
export function getXpRequiredForLevel(level: number): number {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  if (lv === 1) return 150;
  return Math.round(115 + Math.pow(lv, 1.72) * 38);
}

/**
 * Total cumulative XP earned across all completed levels prior to `level`.
 * Matches public.get_cumulative_xp_for_level(level) in PostgreSQL.
 */
export function getCumulativeXpForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  let total = 0;
  for (let lv = 1; lv < safeLevel; lv += 1) {
    total += getXpRequiredForLevel(lv);
  }
  return total;
}

/**
 * Authoritative lifetime XP calculation combining completed level curve XP + current bar XP
 * without ever undercounting below an explicit database `total_xp` value.
 */
export function computeTotalXp(
  level: number,
  playerXP: number,
  explicitTotalXp?: number | null
): number {
  const curveTotal =
    getCumulativeXpForLevel(level) + Math.max(0, Math.round(Number(playerXP) || 0));
  const explicit =
    typeof explicitTotalXp === 'number' && Number.isFinite(explicitTotalXp)
      ? Math.max(0, Math.round(explicitTotalXp))
      : 0;
  return Math.max(curveTotal, explicit);
}

/**
 * Applies earned XP while strictly preserving the player's current level
 * and existing XP bar threshold floor. Never resets or downgrades progression.
 */
export function applyPlayerXpProgression(
  currentLevel: number,
  currentXp: number,
  currentXpNextLevel: number,
  xpDelta: number
): XpProgressionResult {
  const safeLevel = Math.max(1, Math.floor(Number(currentLevel) || 1));
  const safeXp = Math.max(0, Math.round(Number(currentXp) || 0));
  const curveFloor = getXpRequiredForLevel(safeLevel);
  let nextReq = Math.max(
    1,
    Math.round(Number(currentXpNextLevel) || curveFloor),
    curveFloor
  );

  const delta = Math.max(0, Math.round(Number(xpDelta) || 0));
  if (delta === 0) {
    return {
      level: safeLevel,
      playerXP: safeXp,
      playerXPNextLevel: nextReq,
      levelsGained: 0,
    };
  }

  let level = safeLevel;
  let playerXP = safeXp + delta;
  let levelsGained = 0;

  while (playerXP >= nextReq) {
    playerXP -= nextReq;
    level += 1;
    levelsGained += 1;
    nextReq = getXpRequiredForLevel(level);
  }

  return {
    level,
    playerXP,
    playerXPNextLevel: nextReq,
    levelsGained,
  };
}

/**
 * Reconciles loaded stats onto the progressive XP requirement curve
 * without ever reducing or resetting existing player level, XP, or lifetime totalXP.
 */
export function reconcileLoadedStatsProgression<
  T extends { level: number; playerXP: number; playerXPNextLevel: number; totalXP?: number },
>(stats: T): T {
  const safeLevel = Math.max(1, Math.floor(Number(stats.level) || 1));
  const safeXp = Math.max(0, Math.round(Number(stats.playerXP) || 0));
  const curveReq = getXpRequiredForLevel(safeLevel);
  const existingReq = Math.max(0, Math.round(Number(stats.playerXPNextLevel) || 0));
  const totalXP = computeTotalXp(safeLevel, safeXp, stats.totalXP);

  return {
    ...stats,
    level: safeLevel,
    playerXP: safeXp,
    playerXPNextLevel: Math.max(existingReq, curveReq),
    totalXP,
  };
}

export interface ProfileFreshnessMarker {
  userId: string;
  totalXp: number;
  updatedAtMs: number;
  level: number;
  playerXp: number;
}

export function parseProfileUpdatedAtMs(value: unknown): number {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Guards against out-of-order async profile fetches, stale Realtime payloads, or cross-user leaks
 * overwriting newer/higher XP progression.
 */
export function shouldAcceptServerProfileUpdate(
  incomingProfile: any,
  lastMarker: ProfileFreshnessMarker | null,
  expectedUserId?: string | null
): { accept: boolean; nextMarker: ProfileFreshnessMarker | null; reason?: string } {
  if (!incomingProfile || typeof incomingProfile !== 'object') {
    return { accept: false, nextMarker: lastMarker, reason: 'invalid_profile' };
  }

  const incomingUserId = String(incomingProfile.id || expectedUserId || '');
  if (expectedUserId && incomingProfile.id && String(incomingProfile.id) !== expectedUserId) {
    return { accept: false, nextMarker: lastMarker, reason: 'user_mismatch' };
  }

  const incomingLevel = Math.max(1, Math.floor(Number(incomingProfile.level) || 1));
  const incomingXp = Math.max(0, Math.round(Number(incomingProfile.player_xp) || 0));
  const incomingTotalXp = computeTotalXp(
    incomingLevel,
    incomingXp,
    typeof incomingProfile.total_xp === 'number' ? incomingProfile.total_xp : undefined
  );
  const incomingUpdatedAtMs = parseProfileUpdatedAtMs(incomingProfile.updated_at);

  if (lastMarker && incomingUserId && lastMarker.userId === incomingUserId) {
    if (
      incomingUpdatedAtMs > 0 &&
      lastMarker.updatedAtMs > 0 &&
      incomingUpdatedAtMs < lastMarker.updatedAtMs
    ) {
      return { accept: false, nextMarker: lastMarker, reason: 'stale_timestamp' };
    }
    if (incomingTotalXp < lastMarker.totalXp) {
      return { accept: false, nextMarker: lastMarker, reason: 'stale_lower_xp' };
    }
  }

  const prevUpdatedAtMs = lastMarker && lastMarker.userId === incomingUserId ? lastMarker.updatedAtMs : 0;
  return {
    accept: true,
    nextMarker: {
      userId: incomingUserId,
      totalXp: incomingTotalXp,
      updatedAtMs: Math.max(incomingUpdatedAtMs, prevUpdatedAtMs),
      level: incomingLevel,
      playerXp: incomingXp,
    },
  };
}
