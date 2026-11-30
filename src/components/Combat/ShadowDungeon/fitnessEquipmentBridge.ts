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
  const floorParity = params.dungeonLevel * 3.8;
  const strPower = attrs.strength * 1.45 + skillStrengthLv * 2.6;
  const agiPower = attrs.agility * 0.9 + skillEnduranceLv * 1.8;
  const intPower = attrs.intelligence * 0.8 + skillFocusLv * 2.2;
  const rawPower = 22 + params.heroLevel * 3.2 + strPower + floorParity;

  const atkBuffMult = 1 + Math.min(0.6, atkBuffPct / 100);
  const baseLightDamage = Math.max(
    14,
    Math.round(rawPower * weapon.damageMult * atkBuffMult * 0.85)
  );
  const baseHeavyDamage = Math.max(
    24,
    Math.round((rawPower * 1.55 + attrs.strength * 0.9) * weapon.damageMult * atkBuffMult)
  );
  const baseSpecialDamage = Math.max(
    40,
    Math.round((rawPower + intPower) * weapon.specialMultiplier * atkBuffMult * 0.88)
  );

  const maxHp =
    params.serverMaxHp && params.serverMaxHp > 0
      ? params.serverMaxHp
      : Math.round(
          (230 +
            params.heroLevel * 18 +
            attrs.resilience * 3 +
            attrs.vitality * 2 +
            params.dungeonLevel * 10) *
            (1 + armor.defenseBonusPct * 0.004)
        );

  const maxStamina = Math.round(100 + Math.min(40, attrs.vitality * 0.6 + skillEnduranceLv * 2));
  const staminaRegenPerSec = Math.round(
    (18 + attrs.vitality * 0.25 + skillEnduranceLv * 1.1) * (1 + armor.staminaRegenBonusPct / 100)
  );

  const moveSpeed = Math.round(255 + Math.min(95, agiPower * 1.6));
  const jumpVelocity = -610 - Math.min(60, attrs.agility * 1.2);
  const dodgeSpeed = Math.round((560 + Math.min(120, attrs.agility * 2.5)) * armor.dodgeDistanceMult);
  const dodgeIframesSec = Math.min(0.42, 0.24 + attrs.agility * 0.003);
  const dodgeCooldownSec = Math.max(0.48, 0.85 - attrs.agility * 0.006);
  const specialCooldownSec = Math.max(3.6, 6.2 - attrs.intelligence * 0.03 - skillFocusLv * 0.12);

  const defenseMitigation = Math.min(
    0.58,
    0.06 +
      attrs.resilience * 0.004 +
      skillResilienceLv * 0.012 +
      armor.defenseBonusPct / 100 +
      defBuffPct / 200
  );

  const critChance = Math.min(
    0.55,
    0.1 + attrs.agility * 0.0035 + (weapon.critBonus + critBuffPct) / 100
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
