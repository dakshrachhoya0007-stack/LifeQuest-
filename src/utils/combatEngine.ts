import type { DungeonCombatAction } from '../types/game.ts';
import { computeStrengthAttackBonus } from './combatDamageScaling.ts';

export interface UnifiedCombatTurnInput {
  action: DungeonCombatAction;
  opponentName: string;
  tierOrDifficulty: number; // 1..10 for Dungeons, 1..6 for Rivals
  combatLevel: number; // 1..100 for Dungeons, hero level for Rivals
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  opponentHp: number;
  opponentMaxHp: number;
  opponentAtk: number;
  opponentDef: number;
  turnCount: number;
  comboCount: number;
  telegraphActive: boolean;
  telegraphText: string | null;
  signatureTelegraphText: string;
  opponentGuarding: boolean;
  phase: 1 | 2;
  lastPlayerAction: DungeonCombatAction | null;
  consecutiveActionCount: number;
  heroLevel: number;
  strAttr: number;
  agiAttr: number;
  resAttr: number;
  enablePhase2Enrage?: boolean;
  phase2Title?: string;
}

export interface UnifiedCombatTurnResult {
  playerDamage: number;
  opponentDamage: number;
  isCrit: boolean;
  isDefended: boolean;
  isCountered: boolean;
  guardBroken: boolean;
  opponentBlocked: boolean;
  isSpecialAttack: boolean;
  adaptedStrike: DungeonCombatAction | null;
  nextPlayerHp: number;
  nextPlayerStamina: number;
  nextOpponentHp: number;
  nextOpponentAtk: number;
  nextTurnCount: number;
  nextComboCount: number;
  nextTelegraphActive: boolean;
  nextTelegraphText: string | null;
  nextOpponentGuarding: boolean;
  nextPhase: 1 | 2;
  nextLastPlayerAction: DungeonCombatAction;
  nextConsecutiveActionCount: number;
  opponentDefeated: boolean;
  playerDefeated: boolean;
  phase2Triggered: boolean;
  combatLog: string;
}

/**
 * Unified 2D side-view fighting mechanics shared by Dungeons (100-level progression)
 * and Fight in Rivals (PvP/Sparring arena). Strictly enforces the 3 combat moves:
 * punch, leg_attack, defence_step_back.
 */
export function resolveUnifiedCombatTurn(
  input: UnifiedCombatTurnInput
): UnifiedCombatTurnResult {
  const {
    action,
    opponentName,
    tierOrDifficulty,
    combatLevel,
    playerHp,
    playerStamina,
    opponentHp,
    opponentMaxHp,
    opponentAtk,
    opponentDef,
    turnCount,
    comboCount,
    telegraphActive,
    signatureTelegraphText,
    opponentGuarding,
    phase,
    lastPlayerAction,
    consecutiveActionCount,
    heroLevel,
    strAttr,
    agiAttr,
    resAttr,
    enablePhase2Enrage = false,
    phase2Title,
  } = input;

  // 1. Track repeated offensive strike spam; higher tiers adapt faster (2 repeats at Tier 7+, else 3)
  const nextConsecutive =
    lastPlayerAction === action ? Math.max(1, consecutiveActionCount) + 1 : 1;
  const adaptThreshold = tierOrDifficulty >= 7 ? 2 : 3;
  const strikeAdapted = action !== 'defence_step_back' && nextConsecutive >= adaptThreshold;
  const adaptedStrike: DungeonCombatAction | null = strikeAdapted ? action : null;
  const adaptMult = strikeAdapted ? 0.65 : 1;

  // 2. Player attack damage, guard interaction & stamina flow
  const strBonus = computeStrengthAttackBonus(strAttr);
  const basePunchDamage = Math.round(
    22 + heroLevel * 3.1 + strBonus * 1.1 + combatLevel * 4.8
  );
  const legAttackCost = 18;
  const critChance = Math.min(0.45, 0.14 + agiAttr * 0.004);

  let playerDamage = 0;
  let opponentDamage = 0;
  let isCrit = false;
  let isDefended = false;
  let isCountered = false;
  let guardBroken = false;
  let opponentBlocked = false;
  let nextStamina = playerStamina;
  let nextCombo = comboCount;
  let actionLabel = '';

  if (action === 'punch') {
    actionLabel = 'PUNCH';
    const comboBonus = 1 + Math.min(0.3, comboCount * 0.08);
    const variance = 0.92 + Math.random() * 0.16;
    isCrit = !strikeAdapted && !opponentGuarding && Math.random() < critChance;
    const guardPenalty = opponentGuarding ? 0.52 : 1;
    opponentBlocked = opponentGuarding;
    const rawDmg =
      basePunchDamage *
      comboBonus *
      variance *
      (isCrit ? 1.45 : 1) *
      adaptMult *
      guardPenalty;
    playerDamage = Math.max(8, Math.round(rawDmg - opponentDef * 0.32));
    nextStamina = Math.min(100, playerStamina + 16);
    nextCombo = strikeAdapted || opponentGuarding ? 1 : Math.min(4, comboCount + 1);
  } else if (action === 'leg_attack') {
    actionLabel = 'LEG ATTACK';
    const hasStamina = playerStamina >= legAttackCost;
    if (hasStamina) {
      nextStamina = Math.max(0, playerStamina - legAttackCost);
    }
    const kickMultiplier = hasStamina ? 1.52 : 0.95;
    guardBroken = opponentGuarding;
    const guardBreakMult = guardBroken ? 1.25 : 1;
    isCrit = !strikeAdapted && Math.random() < Math.min(0.58, critChance + (guardBroken ? 0.2 : 0.12));
    const rawDmg =
      (basePunchDamage + agiAttr * 0.9) *
      kickMultiplier *
      (0.94 + Math.random() * 0.14) *
      (isCrit ? 1.48 : 1) *
      adaptMult *
      guardBreakMult;
    playerDamage = Math.max(12, Math.round(rawDmg - opponentDef * (guardBroken ? 0.1 : 0.25)));
    nextCombo = strikeAdapted ? 1 : hasStamina ? Math.min(4, comboCount + 1) : 1;
  } else {
    actionLabel = 'DEFENCE / STEP BACK';
    isDefended = true;
    nextStamina = Math.min(100, playerStamina + 24);
    if (telegraphActive) {
      isCountered = true;
      playerDamage = Math.max(10, Math.round(basePunchDamage * 0.72));
    }
  }

  const nextOpponentHp = Math.max(0, opponentHp - playerDamage);
  const opponentDefeated = nextOpponentHp <= 0;

  // 3. Level 100 Final Boss Phase 2 Enrage check (<= 50% HP)
  let nextPhase: 1 | 2 = phase;
  let nextOpponentAtk = opponentAtk;
  let phase2Triggered = false;
  if (
    enablePhase2Enrage &&
    !opponentDefeated &&
    nextOpponentHp <= opponentMaxHp * 0.5 &&
    phase < 2
  ) {
    nextPhase = 2;
    nextOpponentAtk = Math.round(opponentAtk * 1.22);
    phase2Triggered = true;
  }

  // 4. Opponent Counter-Turn, Special Attack Cadence & Defensive Stance Scheduling
  const isSpecialAttack = !opponentDefeated && telegraphActive;
  let nextPlayerHp = playerHp;
  const nextTurnCount = turnCount + 1;
  let nextTelegraphActive = false;
  let nextTelegraphText: string | null = null;
  let nextOpponentGuarding = false;
  let combatLog = '';

  if (!opponentDefeated) {
    const incomingMult = isSpecialAttack ? (nextPhase === 2 ? 1.75 : 1.6) : 1.0;
    const variance = 0.9 + Math.random() * 0.2;
    const mitigation = Math.min(0.35, resAttr * 0.005);
    const rawIncoming = nextOpponentAtk * incomingMult * variance * (1 - mitigation);

    if (action === 'defence_step_back') {
      opponentDamage = isSpecialAttack
        ? Math.max(2, Math.round(rawIncoming * 0.12))
        : Math.max(3, Math.round(rawIncoming * 0.24));
    } else {
      opponentDamage = Math.max(6, Math.round(rawIncoming));
    }

    nextPlayerHp = Math.max(0, playerHp - opponentDamage);

    // Progressive AI Pattern: higher tiers telegraph every 2 turns & enter Guard stances
    const telegraphCadence = tierOrDifficulty >= 6 || nextPhase === 2 ? 2 : 3;
    if (phase2Triggered) {
      nextTelegraphActive = true;
      nextTelegraphText =
        phase2Title || `PHASE 2 ENRAGE! ${opponentName} unleashes Singularity Overdrive!`;
    } else {
      nextTelegraphActive = nextTurnCount % telegraphCadence === 0;
      nextTelegraphText = nextTelegraphActive ? signatureTelegraphText : null;
    }

    // Smarter defensive behavior: higher tiers raise Guard after taking heavy combos
    const guardChance = Math.min(0.45, 0.12 + tierOrDifficulty * 0.032);
    if (!nextTelegraphActive && nextPlayerHp > 0 && action !== 'defence_step_back') {
      nextOpponentGuarding = Math.random() < guardChance;
    }

    if (action === 'defence_step_back') {
      combatLog = isCountered
        ? `Stepped back & dodged ${opponentName}'s special attack, countering for ${playerDamage} DMG! Took only ${opponentDamage} graze DMG.`
        : `Raised guard & stepped back (+24 Stamina), blocking impact down to ${opponentDamage} DMG.`;
    } else {
      const notes: string[] = [];
      if (guardBroken) notes.push('GUARD BREAK!');
      if (opponentBlocked) notes.push(`${opponentName} blocked part of punch — use LEG ATTACK to break guard!`);
      if (strikeAdapted) notes.push(`${opponentName} adapted to repeated strike — mix attacks!`);
      if (isSpecialAttack) notes.push(`${opponentName} unleashed a special attack!`);
      if (phase2Triggered) notes.push(`${opponentName} entered PHASE 2 ENRAGE!`);
      if (nextOpponentGuarding) notes.push(`${opponentName} raises a Guard Stance!`);

      combatLog = `${actionLabel} hit ${opponentName} for ${playerDamage} DMG${
        isCrit ? ' (CRIT!)' : ''
      }. Took ${opponentDamage} DMG.${notes.length > 0 ? ` ${notes.join(' ')}` : ''}`;
    }
  } else {
    combatLog = `${actionLabel} defeated ${opponentName}!`;
  }

  const playerDefeated = !opponentDefeated && nextPlayerHp <= 0;
  if (playerDefeated) {
    combatLog = `You fell against ${opponentName}. Catch your breath and challenge again!`;
  }

  return {
    playerDamage,
    opponentDamage,
    isCrit,
    isDefended,
    isCountered,
    guardBroken,
    opponentBlocked,
    isSpecialAttack,
    adaptedStrike,
    nextPlayerHp,
    nextPlayerStamina: nextStamina,
    nextOpponentHp,
    nextOpponentAtk,
    nextTurnCount,
    nextComboCount: nextCombo,
    nextTelegraphActive,
    nextTelegraphText,
    nextOpponentGuarding,
    nextPhase,
    nextLastPlayerAction: action,
    nextConsecutiveActionCount: nextConsecutive,
    opponentDefeated,
    playerDefeated,
    phase2Triggered,
    combatLog,
  };
}
