import type {
  Buff,
  CharacterAppearance,
  PlayerSkillTreeState,
  PlayableHeroId,
  RpgAttributes,
} from '../../../types/game';
import { getHeroById } from '../../../data/heroesData';
import { COSMETICS_CATALOG } from '../../../data/expansionData';
import { getShadowArmorById, getShadowWeaponById } from '../../../data/shadowDungeonData';
import { computeCappedConstellationCombatBonuses } from '../../../data/constellationSkillTree';
import { computeStrengthAttackBonus } from '../../../utils/combatDamageScaling';
import type { PlayerCombatProfile } from './types';

export function buildPlayerCombatProfile(params: {
  heroId: PlayableHeroId | string;
  heroLevel: number;
  dungeonLevel: number;
  rpgAttributes: RpgAttributes;
  skillTreeState?: PlayerSkillTreeState | null;
  activeBuffs?: Buff[];
  appearance?: CharacterAppearance | null;
  equippedWeaponId?: string | null;
  equippedArmorId?: string | null;
  serverMaxHp?: number;
}): PlayerCombatProfile {
  const hero = getHeroById(params.heroId);
  const weapon = getShadowWeaponById(params.equippedWeaponId);
  const armor = getShadowArmorById(params.equippedArmorId);
  const attrs = params.rpgAttributes;

  // Real Skill Tree integration
  const skillAttrs = params.skillTreeState?.attributes;
  const skillStrengthLv = skillAttrs?.strength?.level ?? 1;
  const skillEnduranceLv = skillAttrs?.endurance?.level ?? 1;
  const skillResilienceLv = skillAttrs?.resilience?.level ?? 1;
  const skillFocusLv = skillAttrs?.focus?.level ?? 1;

  // Active Buff integration
  const buffs = params.activeBuffs || [];
  const atkBuffPct = buffs
    .filter(b => b.effectType === 'attack')
    .reduce((s, b) => s + b.effectValue, 0);
  const defBuffPct = buffs
    .filter(b => b.effectType === 'defense')
    .reduce((s, b) => s + b.effectValue, 0);
  const critBuffPct = buffs
    .filter(b => b.effectType === 'crit')
    .reduce((s, b) => s + b.effectValue, 0);

  // Cosmetic color/aura visual reflection
  const colorCosmetic = params.appearance?.colorId
    ? COSMETICS_CATALOG.find(c => c.id === params.appearance?.colorId)
    : undefined;
  const auraCosmetic = params.appearance?.auraId
    ? COSMETICS_CATALOG.find(c => c.id === params.appearance?.auraId)
    : undefined;

  const rimHex = colorCosmetic?.accentHex || hero.accentHex || weapon.accentHex;
  const eyeHex = weapon.accentHex || hero.secondaryHex || '#00D9FF';
  const auraHex = auraCosmetic?.accentHex || hero.secondaryHex || '#A855F7';

  const constellationBonuses = computeCappedConstellationCombatBonuses(
    params.skillTreeState?.constellation
  );

  // Combat scaling from real-world attributes + floor parity (diminishing Strength & capped Skill Tree modifiers)
  const floorParity = params.dungeonLevel * 2.4;
  const effectiveHeroLv = Math.min(25, params.heroLevel) + Math.max(0, params.heroLevel - 25) * 0.3;
  const strengthAttackBonus = computeStrengthAttackBonus(attrs.strength);
  const strPower =
    strengthAttackBonus +
    Math.min(6, skillStrengthLv * 0.55) +
    constellationBonuses.attackPowerBonus * 0.65;
  const agiPower = attrs.agility * 0.45 + Math.min(6, skillEnduranceLv * 0.7);
  const intPower = attrs.intelligence * 0.4 + Math.min(6, skillFocusLv * 0.7);
  const rawPower = 18 + effectiveHeroLv * 0.65 + strPower + floorParity;

  const atkBuffMult = 1 + Math.min(0.35, atkBuffPct / 100);
  const baseLightDamage = Math.max(
    12,
    Math.round(rawPower * weapon.damageMult * atkBuffMult * 0.56)
  );
  const baseHeavyDamage = Math.max(
    20,
    Math.round((rawPower * 0.96 + strengthAttackBonus * 0.4) * weapon.damageMult * atkBuffMult)
  );
  const baseSpecialDamage = Math.max(
    32,
    Math.round((rawPower + intPower * 0.72) * weapon.specialMultiplier * atkBuffMult * 0.54)
  );

  const maxHp =
    params.serverMaxHp && params.serverMaxHp > 0
      ? params.serverMaxHp
      : Math.round(
          (185 +
            Math.min(25, params.heroLevel) * 7.5 +
            Math.max(0, params.heroLevel - 25) * 2.5 +
            attrs.resilience * 1.7 +
            attrs.vitality * 1.5 +
            params.dungeonLevel * 7 +
            constellationBonuses.maxHpBonus) *
            (1 + armor.defenseBonusPct * 0.004)
        );

  const maxStamina = Math.round(96 + Math.min(32, attrs.vitality * 0.45 + skillEnduranceLv * 1.4));
  const staminaRegenPerSec = Math.round(
    (20 + Math.min(10, attrs.vitality * 0.16 + skillEnduranceLv * 0.65)) *
      (1 + armor.staminaRegenBonusPct / 100 + constellationBonuses.staminaRegenMultBonus)
  );

  const moveSpeed = Math.round(252 + Math.min(72, agiPower * 1.25));
  const jumpVelocity = -605 - Math.min(48, attrs.agility * 0.95);
  const dodgeSpeed = Math.round((520 + Math.min(90, attrs.agility * 1.8)) * armor.dodgeDistanceMult);
  // Clean reaction i-frames (0.20-0.25s) inside 0.34s dodge so recovery frames remain punishable against dodge-spam
  const dodgeIframesSec = Math.min(0.25, 0.2 + attrs.agility * 0.0014);
  const dodgeCooldownSec = Math.max(0.74, 1.0 - attrs.agility * 0.004);
  const specialCooldownSec = Math.max(4.8, 7.2 - attrs.intelligence * 0.028 - skillFocusLv * 0.1);

  const defenseMitigation = Math.min(
    0.34,
    0.04 +
      attrs.resilience * 0.0022 +
      Math.min(0.05, skillResilienceLv * 0.005) +
      constellationBonuses.defenseMitigationBonus +
      armor.defenseBonusPct / 140 +
      Math.min(0.35, defBuffPct / 100) * 0.35
  );

  const critChance = Math.min(
    0.36,
    0.07 +
      attrs.agility * 0.002 +
      constellationBonuses.critChanceBonus +
      (weapon.critBonus + Math.min(20, critBuffPct)) / 120
  );

  const buffSummaryParts: string[] = [];
  if (atkBuffPct > 0) buffSummaryParts.push(`+${atkBuffPct}% ATK`);
  if (defBuffPct > 0) buffSummaryParts.push(`+${defBuffPct}% DEF`);
  if (critBuffPct > 0) buffSummaryParts.push(`+${critBuffPct}% CRIT`);

  return {
    heroId: hero.id,
    heroName: hero.name,
    maxHp,
    maxStamina,
    staminaRegenPerSec,
    moveSpeed,
    jumpVelocity,
    dodgeSpeed,
    dodgeIframesSec,
    dodgeCooldownSec,
    specialCooldownSec,
    baseLightDamage,
    baseHeavyDamage,
    baseSpecialDamage,
    defenseMitigation,
    critChance,
    critMult: 1.55,
    poise: armor.poiseBonus + Math.round(attrs.resilience * 0.5),
    weapon,
    armor,
    rimHex,
    eyeHex,
    auraHex,
    fitnessSummary: {
      strBonusLabel: `STR ${attrs.strength} (+${Math.round(strPower)} Power)`,
      agiBonusLabel: `AGI ${attrs.agility} (${Math.round(critChance * 100)}% Crit)`,
      resBonusLabel: `RES ${attrs.resilience} (${Math.round(defenseMitigation * 100)}% Armor)`,
      buffBonusLabel: buffSummaryParts.length > 0 ? buffSummaryParts.join(' · ') : null,
    },
  };
}
