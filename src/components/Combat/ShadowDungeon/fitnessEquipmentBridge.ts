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

  // Combat scaling from real-world attributes + floor parity (soft-capped so skill always decides outcomes)
  const floorParity = params.dungeonLevel * 2.55;
  const effectiveHeroLv = Math.min(25, params.heroLevel) + Math.max(0, params.heroLevel - 25) * 0.35;
  const effectiveStr = Math.min(35, attrs.strength) + Math.max(0, attrs.strength - 35) * 0.4;
  const strPower = effectiveStr * 0.62 + skillStrengthLv * 1.35;
  const agiPower = attrs.agility * 0.6 + skillEnduranceLv * 1.25;
  const intPower = attrs.intelligence * 0.55 + skillFocusLv * 1.35;
  const rawPower = 20 + effectiveHeroLv * 0.72 + strPower + floorParity;

  const atkBuffMult = 1 + Math.min(0.4, atkBuffPct / 100);
  const baseLightDamage = Math.max(
    14,
    Math.round(rawPower * weapon.damageMult * atkBuffMult * 0.58)
  );
  const baseHeavyDamage = Math.max(
    24,
    Math.round((rawPower * 1.02 + effectiveStr * 0.35) * weapon.damageMult * atkBuffMult)
  );
  const baseSpecialDamage = Math.max(
    36,
    Math.round((rawPower + intPower * 0.8) * weapon.specialMultiplier * atkBuffMult * 0.56)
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
            params.dungeonLevel * 7) *
            (1 + armor.defenseBonusPct * 0.004)
        );

  const maxStamina = Math.round(96 + Math.min(32, attrs.vitality * 0.45 + skillEnduranceLv * 1.6));
  const staminaRegenPerSec = Math.round(
    (20 + Math.min(10, attrs.vitality * 0.16 + skillEnduranceLv * 0.75)) * (1 + armor.staminaRegenBonusPct / 100)
  );

  const moveSpeed = Math.round(252 + Math.min(78, agiPower * 1.3));
  const jumpVelocity = -605 - Math.min(48, attrs.agility * 0.95);
  const dodgeSpeed = Math.round((520 + Math.min(95, attrs.agility * 1.9)) * armor.dodgeDistanceMult);
  // Clean reaction i-frames (0.21-0.25s) inside 0.34s dodge so recovery frames remain punishable against dodge-spam
  const dodgeIframesSec = Math.min(0.25, 0.20 + attrs.agility * 0.0014);
  const dodgeCooldownSec = Math.max(0.74, 1.0 - attrs.agility * 0.004);
  const specialCooldownSec = Math.max(4.8, 7.2 - attrs.intelligence * 0.028 - skillFocusLv * 0.12);

  const defenseMitigation = Math.min(
    0.34,
    0.04 +
      attrs.resilience * 0.0024 +
      skillResilienceLv * 0.0075 +
      armor.defenseBonusPct / 135 +
      defBuffPct / 260
  );

  const critChance = Math.min(
    0.36,
    0.07 + attrs.agility * 0.0022 + (weapon.critBonus + critBuffPct) / 115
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
