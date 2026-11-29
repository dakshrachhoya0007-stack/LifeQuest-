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
 * without ever reducing or resetting existing player level or XP.
 */
export function reconcileLoadedStatsProgression<
  T extends { level: number; playerXP: number; playerXPNextLevel: number },
>(stats: T): T {
  const safeLevel = Math.max(1, Math.floor(Number(stats.level) || 1));
  const safeXp = Math.max(0, Math.round(Number(stats.playerXP) || 0));
  const curveReq = getXpRequiredForLevel(safeLevel);
  const existingReq = Math.max(0, Math.round(Number(stats.playerXPNextLevel) || 0));

  return {
    ...stats,
    level: safeLevel,
    playerXP: safeXp,
    playerXPNextLevel: Math.max(existingReq, curveReq),
  };
}
