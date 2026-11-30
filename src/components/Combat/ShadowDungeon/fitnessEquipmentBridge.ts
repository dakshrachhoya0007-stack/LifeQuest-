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

  // Combat scaling from real-world attributes + floor tier parity so floors 1..100 remain skill-expressive
  const floorParity = params.dungeonLevel * 2.8;
  const strPower = attrs.strength * 1.15 + skillStrengthLv * 2.0;
  const agiPower = attrs.agility * 0.75 + skillEnduranceLv * 1.5;
  const intPower = attrs.intelligence * 0.7 + skillFocusLv * 1.8;
  const rawPower = 18 + params.heroLevel * 2.4 + strPower + floorParity;

  const atkBuffMult = 1 + Math.min(0.5, atkBuffPct / 100);
  const baseLightDamage = Math.max(
    11,
    Math.round(rawPower * weapon.damageMult * atkBuffMult * 0.64)
  );
  const baseHeavyDamage = Math.max(
    20,
    Math.round((rawPower * 1.28 + attrs.strength * 0.65) * weapon.damageMult * atkBuffMult)
  );
  const baseSpecialDamage = Math.max(
    32,
    Math.round((rawPower + intPower) * weapon.specialMultiplier * atkBuffMult * 0.68)
  );

  const maxHp =
    params.serverMaxHp && params.serverMaxHp > 0
      ? params.serverMaxHp
      : Math.round(
          (165 +
            params.heroLevel * 12 +
            attrs.resilience * 2.2 +
            attrs.vitality * 1.8 +
            params.dungeonLevel * 7) *
            (1 + armor.defenseBonusPct * 0.004)
        );

  const maxStamina = Math.round(95 + Math.min(35, attrs.vitality * 0.5 + skillEnduranceLv * 1.8));
  const staminaRegenPerSec = Math.round(
    (15 + attrs.vitality * 0.18 + skillEnduranceLv * 0.85) * (1 + armor.staminaRegenBonusPct / 100)
  );

  const moveSpeed = Math.round(250 + Math.min(85, agiPower * 1.45));
  const jumpVelocity = -610 - Math.min(55, attrs.agility * 1.1);
  const dodgeSpeed = Math.round((540 + Math.min(110, attrs.agility * 2.2)) * armor.dodgeDistanceMult);
  // Strictly shorter than 0.28s dodge animation so player cannot retain i-frames after finishing dodge
  const dodgeIframesSec = Math.min(0.24, 0.17 + attrs.agility * 0.0018);
  const dodgeCooldownSec = Math.max(0.68, 1.02 - attrs.agility * 0.005);
  const specialCooldownSec = Math.max(4.4, 7.0 - attrs.intelligence * 0.03 - skillFocusLv * 0.12);

  const defenseMitigation = Math.min(
    0.42,
    0.04 +
      attrs.resilience * 0.003 +
      skillResilienceLv * 0.009 +
      armor.defenseBonusPct / 120 +
      defBuffPct / 240
  );

  const critChance = Math.min(
    0.45,
    0.08 + attrs.agility * 0.0028 + (weapon.critBonus + critBuffPct) / 100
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
