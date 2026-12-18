import type {
  Buff,
  PlayableHeroId,
  RpgAttributes,
} from '../types/game.ts';

export type RpgAttributeBonuses = Record<keyof RpgAttributes, number>;

export interface ZeroBasedAttributeInput {
  heroId: PlayableHeroId | string;
  level: number;
  currentStreak: number;
  totalWorkoutsCompleted: number;
  totalVerifiedReps: number;
  totalBossesDefeated: number;
  waterGlasses: number;
  fitnessSessions: Array<{
    exerciseType?: string;
    repetitions?: number;
    timestamp?: string;
    verifiedWithAetherVision?: boolean;
  }>;
  meals: Array<{
    nutritionEstimate?: {
      isImageEstimate?: boolean;
    };
  }>;
  claimedPeriodHabitsCount: number;
  claimedMindfulnessHabitsCount: number;
  claimedRecoveryHabitsCount: number;
  claimedQuestsCount: number;
  reclaimHonorClaimed: boolean;
  discoveredBossWeaknessesCount: number;
  attributeBonuses?: Partial<RpgAttributeBonuses> | null;
}

export const EMPTY_ATTRIBUTE_BONUSES: RpgAttributeBonuses = {
  strength: 0,
  discipline: 0,
  intelligence: 0,
  vitality: 0,
  agility: 0,
  resilience: 0,
};

/**
 * Update 06:
 * Every character starts with a base value of 1 in all six RPG attributes.
 * Verified real-world progress, earned bonuses, and hero affinities add on top of that baseline;
 * a new account therefore starts evenly at 1 Strength, Discipline, Intelligence, Vitality,
 * Agility, and Resilience rather than receiving a zero-stat character.
 */
export function computeZeroBasedRpgAttributes(input: ZeroBasedAttributeInput): RpgAttributes {
  const bonuses = {
    ...EMPTY_ATTRIBUTE_BONUSES,
    ...(input.attributeBonuses || {}),
  };

  const verifiedSessions = (input.fitnessSessions || []).filter(s => s.verifiedWithAetherVision);
  const strengthDailyBuckets = verifiedSessions.reduce<
    Record<string, { sessions: number; reps: number }>
  >((acc, s) => {
    const dayKey = String(s.timestamp || '').slice(0, 10) || 'today';
    const cur = acc[dayKey] || { sessions: 0, reps: 0 };
    cur.sessions += 1;
    cur.reps += Math.max(0, Number(s.repetitions || 0));
    acc[dayKey] = cur;
    return acc;
  }, {});

  // Update 06 moderate daily caps (up from 2/50 to 3/75/day; still prevents 1-day farming)
  const cappedStrengthWorkouts =
    Object.keys(strengthDailyBuckets).length > 0
      ? Object.values(strengthDailyBuckets).reduce((sum, b) => sum + Math.min(3, b.sessions), 0)
      : Math.min(Math.max(0, input.totalWorkoutsCompleted || 0), 3);
  const cappedStrengthReps =
    Object.keys(strengthDailyBuckets).length > 0
      ? Object.values(strengthDailyBuckets).reduce((sum, b) => sum + Math.min(75, b.reps), 0)
      : Math.min(Math.max(0, input.totalVerifiedReps || 0), 75);

  const hasStrengthTrainingHistory = cappedStrengthWorkouts > 0 || cappedStrengthReps > 0;
  const hasDisciplineHistory =
    input.claimedPeriodHabitsCount > 0 ||
    input.currentStreak > 0 ||
    input.claimedQuestsCount > 0 ||
    input.reclaimHonorClaimed;
  const hasIntelHistory =
    input.claimedMindfulnessHabitsCount > 0 ||
    input.meals.some(m => Boolean(m.nutritionEstimate?.isImageEstimate)) ||
    verifiedSessions.length > 0 ||
    input.discoveredBossWeaknessesCount > 0;
  const hasVitalityHistory =
    input.meals.length > 0 ||
    input.waterGlasses > 0 ||
    input.claimedRecoveryHabitsCount > 0;
  const agilitySessionsCount = (input.fitnessSessions || []).filter(s =>
    ['running', 'walking', 'cycling', 'jumping_jack', 'lunge'].includes(String(s.exerciseType || ''))
  ).length;
  const hasAgilityHistory = agilitySessionsCount > 0 || (input.totalWorkoutsCompleted || 0) >= 2;
  const hasResilienceHistory =
    input.currentStreak > 0 ||
    input.totalBossesDefeated > 0 ||
    verifiedSessions.length > 0 ||
    input.claimedPeriodHabitsCount > 0;

  // A universal base point gives every new character a fair, playable starting profile.
  // All progression formulas below remain additive, so existing earned progress is preserved.
  return {
    strength:
      1 +
      Math.floor(cappedStrengthWorkouts / 2) +
      Math.floor(cappedStrengthReps / 40) +
      (hasStrengthTrainingHistory ? Math.floor(Math.max(1, input.level) / 2) : 0) +
      (input.heroId === 'fallen_knight' && hasStrengthTrainingHistory ? 2 : 0) +
      Math.max(0, Number(bonuses.strength || 0)),
    discipline:
      1 +
      Math.max(0, input.claimedPeriodHabitsCount) * 2 +
      Math.max(0, input.currentStreak) * 2 +
      Math.max(0, input.claimedQuestsCount) * 2 +
      (input.reclaimHonorClaimed ? 2 : 0) +
      (input.heroId === 'paladin' && hasDisciplineHistory ? 1 : 0) +
      Math.max(0, Number(bonuses.discipline || 0)),
    intelligence:
      1 +
      Math.max(0, input.claimedMindfulnessHabitsCount) * 2 +
      input.meals.filter(m => Boolean(m.nutritionEstimate?.isImageEstimate)).length * 2 +
      verifiedSessions.length +
      Math.max(0, input.discoveredBossWeaknessesCount) +
      (input.heroId === 'arcane_mage' && hasIntelHistory ? 3 : 0) +
      Math.max(0, Number(bonuses.intelligence || 0)),
    vitality:
      1 +
      input.meals.length * 2 +
      Math.floor(Math.max(0, input.waterGlasses) / 2) +
      Math.max(0, input.claimedRecoveryHabitsCount) * 2 +
      (input.heroId === 'ranger' && hasVitalityHistory ? 1 : 0) +
      Math.max(0, Number(bonuses.vitality || 0)),
    agility:
      1 +
      agilitySessionsCount * 2 +
      Math.floor(Math.max(0, input.totalWorkoutsCompleted) / 2) +
      ((input.heroId === 'shadowblade' || input.heroId === 'ranger') && hasAgilityHistory ? 2 : 0) +
      Math.max(0, Number(bonuses.agility || 0)),
    resilience:
      1 +
      Math.max(0, input.currentStreak) * 2 +
      Math.max(0, input.totalBossesDefeated) * 3 +
      (hasResilienceHistory ? Math.floor(Math.max(1, input.level) / 2) : 0) +
      ((input.heroId === 'paladin' || input.heroId === 'fallen_knight') && hasResilienceHistory ? 2 : 0) +
      Math.max(0, Number(bonuses.resilience || 0)),
  };
}

/**
 * Update 06:
 * Diminishing-returns curve for Strength attribute contribution to attack damage.
 * Tier 1 (0..15): 1.00x weight
 * Tier 2 (16..40): 0.50x weight
 * Tier 3 (41+): 0.25x weight (soft-capped so high Strength never trivializes bosses)
 */
export function computeEffectiveStrength(strengthAttr: number): number {
  const safe = Math.max(0, Number(strengthAttr) || 0);
  const tier1 = Math.min(15, safe);
  const tier2 = Math.min(25, Math.max(0, safe - 15));
  const tier3 = Math.max(0, safe - 40);
  return Math.min(40, tier1 + tier2 * 0.5 + tier3 * 0.25);
}

/**
 * Substantially reduced Strength-to-Attack bonus (~0.38 damage per effective Strength point).
 * Example: STR 0 -> +0, STR 10 -> +3.8, STR 30 -> +8.6, STR 60 -> +12.4.
 */
export function computeStrengthAttackBonus(strengthAttr: number): number {
  const effective = computeEffectiveStrength(strengthAttr);
  return Math.round(effective * 0.38 * 10) / 10;
}

/**
 * Unified Character Command Center / Dossier Attack, Defense & Crit readout
 * reflecting balanced Update 06 Strength scaling and capped buff multipliers.
 */
export function computeCharacterDisplayStats(params: {
  rpgAttributes: RpgAttributes;
  activeBuffs: Buff[];
}): {
  rawAttack: number;
  rawDefense: number;
  totalAttack: number;
  totalDefense: number;
  critPercent: number;
  strengthAttackBonus: number;
} {
  const attrs = params.rpgAttributes;
  const strengthAttackBonus = computeStrengthAttackBonus(attrs.strength);
  const rawAttack = 12 + Math.round(strengthAttackBonus + attrs.agility * 0.35);
  const rawDefense = 10 + Math.round(attrs.resilience * 0.9 + attrs.discipline * 0.6);

  const atkBuffPct = Math.min(
    35,
    (params.activeBuffs || [])
      .filter(b => b.effectType === 'attack')
      .reduce((sum, b) => sum + Math.max(0, b.effectValue), 0)
  );
  const defBuffPct = Math.min(
    35,
    (params.activeBuffs || [])
      .filter(b => b.effectType === 'defense')
      .reduce((sum, b) => sum + Math.max(0, b.effectValue), 0)
  );
  const critBuffPct = Math.min(
    20,
    (params.activeBuffs || [])
      .filter(b => b.effectType === 'crit')
      .reduce((sum, b) => sum + Math.max(0, b.effectValue), 0)
  );

  return {
    rawAttack,
    rawDefense,
    totalAttack: Math.round(rawAttack * (1 + atkBuffPct / 100)),
    totalDefense: Math.round(rawDefense * (1 + defBuffPct / 100)),
    critPercent: Math.min(50, 8 + Math.round(attrs.agility * 0.22) + critBuffPct),
    strengthAttackBonus,
  };
}
