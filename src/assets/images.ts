import bossVoidStalkerImg from './images/boss_void_stalker_1794456198816.jpg';
import heroAetheriaWorldImg from './images/hero_aetheria_world_1794456197879.jpg';
import aetheriaSkyVistaImg from './images/aetheria_sky_vista_1794654027147.jpg';
import aetheriaCitadelKingdomImg from './images/aetheria_citadel_kingdom_1794654027955.jpg';
import aetheriaForegroundTerraceImg from './images/aetheria_foreground_terrace_1794654029174.jpg';
import aetheriaChampionShowcaseImg from './images/aetheria_champion_showcase_1794654029784.jpg';
import weeklyBossTitanImg from './images/weekly_boss_titan_1794920809847.jpg';
import recordsMuseumHallImg from './images/records_museum_hall_1794920809521.jpg';
import territoryAetheriaMapImg from './images/territory_aetheria_map_1795022646231.jpg';
import wardrobeSanctumBgImg from './images/wardrobe_sanctum_bg_1795022646444.jpg';
import realmCitadelGatheringImg from './images/realm_citadel_gathering_1795022646872.jpg';
import type { PlayableHeroId } from '../types/game';
import {
  HUMAN_STARTER_PRESETS,
  getModernEquipmentById,
  getSkinToneSwatch,
  getStarterPresetForHero,
} from '../data/humanCharacterData';

/**
 * Generates a lightweight, deterministic modern human SVG portrait data URI
 * for fallback <img> tags so no legacy medieval knight imagery is ever rendered.
 */
const buildHumanPortraitSvgDataUri = (presetIndex: number): string => {
  const preset = HUMAN_STARTER_PRESETS[presetIndex] || HUMAN_STARTER_PRESETS[0];
  const cfg = preset.config;
  const skin = getSkinToneSwatch(cfg.skinToneId);
  const top = getModernEquipmentById(cfg.topId, 'top');
  const jacket =
    cfg.jacketId && cfg.jacketId !== 'jacket_none'
      ? getModernEquipmentById(cfg.jacketId, 'jacket')
      : undefined;
  const accent = cfg.accentHex || top?.accentHex || '#00E5FF';
  const topHex = jacket?.primaryHex || top?.primaryHex || '#15202B';
  const hairHex = cfg.hairColorHex || '#17191F';
  const eyeHex = cfg.eyeColorHex || '#38251A';

  const backHair =
    cfg.hairStyleId === 'high_ponytail'
      ? `<path d="M58 24 C74 22 80 42 75 68 C68 62 64 46 60 36 Z" fill="${hairHex}"/>`
      : cfg.hairStyleId === 'braided_locs'
      ? `<g fill="${hairHex}"><rect x="24" y="34" width="6" height="40" rx="3"/><rect x="30" y="36" width="5.5" height="40" rx="2.7"/><rect x="64.5" y="36" width="5.5" height="40" rx="2.7"/><rect x="70" y="34" width="6" height="40" rx="3"/></g>`
      : cfg.hairStyleId === 'wavy_medium'
      ? `<path d="M26 32 C22 50 24 66 32 72 L68 72 C76 66 78 50 74 32 Z" fill="${hairHex}"/>`
      : '';

  const frontHair =
    cfg.hairStyleId === 'textured_quiff'
      ? `<path d="M29 41 C28 20 56 14 71 26 C73 31 71 38 70 41 C63 32 45 30 33 36 Z" fill="${hairHex}"/>`
      : cfg.hairStyleId === 'high_ponytail'
      ? `<circle cx="57" cy="24" r="4" fill="${accent}"/><path d="M29.5 40 C30 21 70 21 70.5 40 C64 30 36 30 29.5 40 Z" fill="${hairHex}"/>`
      : `<path d="M29.5 40 C29 21 71 21 70.5 40 C66 32 60 28 50 29 C40 28 34 32 29.5 40 Z" fill="${hairHex}"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="${accent}" stop-opacity="0.24"/><stop offset="65%" stop-color="#0B1018"/><stop offset="100%" stop-color="#050609"/></radialGradient></defs><rect width="100" height="100" fill="url(#g)"/>${backHair}<path d="M14 100 C16 80 34 76 50 76 C66 76 84 80 86 100 Z" fill="${topHex}"/><path d="M38 78 Q50 85 62 78" fill="none" stroke="${accent}" stroke-width="1.5"/><rect x="43.5" y="61" width="13" height="14" rx="4" fill="${skin.baseHex}"/><path d="M30 42 C30 23 70 23 70 42 C70 54 64 65 50 68 C36 65 30 54 30 42 Z" fill="${skin.baseHex}"/><circle cx="40" cy="45.8" r="2.3" fill="${eyeHex}"/><circle cx="60" cy="45.8" r="2.3" fill="${eyeHex}"/><path d="M44.5 59 Q50 57.6 55.5 59 Q50 62.2 44.5 59 Z" fill="${skin.lipHex}"/>${frontHair}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const heroFallenKnightImg = buildHumanPortraitSvgDataUri(0);
export const heroShadowbladeImg = buildHumanPortraitSvgDataUri(1);
export const heroArcaneMageImg = buildHumanPortraitSvgDataUri(2);
export const heroRangerImg = buildHumanPortraitSvgDataUri(3);
export const heroPaladinImg = buildHumanPortraitSvgDataUri(4);
export const characterWarriorAvatarImg = heroFallenKnightImg;

export {
  bossVoidStalkerImg,
  heroAetheriaWorldImg,
  aetheriaSkyVistaImg,
  aetheriaCitadelKingdomImg,
  aetheriaForegroundTerraceImg,
  aetheriaChampionShowcaseImg,
  weeklyBossTitanImg,
  recordsMuseumHallImg,
  territoryAetheriaMapImg,
  wardrobeSanctumBgImg,
  realmCitadelGatheringImg,
};

export const HERO_ARTWORK_BY_ID: Record<PlayableHeroId, string> = {
  fallen_knight: heroFallenKnightImg,
  shadowblade: heroShadowbladeImg,
  arcane_mage: heroArcaneMageImg,
  ranger: heroRangerImg,
  paladin: heroPaladinImg,
};

const ASSET_MAP: Record<string, string> = {
  'boss_void_stalker_unarmed_1795496345102.jpg': bossVoidStalkerImg,
  'boss_void_stalker_1794456198816.jpg': bossVoidStalkerImg,
  'character_warrior_unarmed_1795496345129.jpg': characterWarriorAvatarImg,
  'character_warrior_avatar_1794456200715.jpg': characterWarriorAvatarImg,
  'rpg_avatar_mage_1794581190659.jpg': heroArcaneMageImg,
  'rpg_avatar_ranger_1794581192080.jpg': heroRangerImg,
  'rpg_avatar_guardian_1794581192736.jpg': heroPaladinImg,
  'hero_aetheria_world_1794456197879.jpg': heroAetheriaWorldImg,
  'blacksmith_forge_1794456199237.jpg': aetheriaForegroundTerraceImg,
  'aetheria_sky_vista_1794654027147.jpg': aetheriaSkyVistaImg,
  'aetheria_citadel_kingdom_1794654027955.jpg': aetheriaCitadelKingdomImg,
  'aetheria_foreground_terrace_1794654029174.jpg': aetheriaForegroundTerraceImg,
  'aetheria_champion_unarmed_1795496343779.jpg': heroFallenKnightImg,
  'aetheria_champion_showcase_1794654029784.jpg': heroFallenKnightImg,
  'hero_fallen_knight_unarmed_1795496329090.jpg': heroFallenKnightImg,
  'hero_fallen_knight_1794719347838.jpg': heroFallenKnightImg,
  'hero_shadowblade_unarmed_1795496329716.jpg': heroShadowbladeImg,
  'hero_shadowblade_1794719348979.jpg': heroShadowbladeImg,
  'hero_arcane_mage_unarmed_1795496329723.jpg': heroArcaneMageImg,
  'hero_arcane_mage_1794719350182.jpg': heroArcaneMageImg,
  'hero_ranger_unarmed_1795496329811.jpg': heroRangerImg,
  'hero_ranger_1794719350899.jpg': heroRangerImg,
  'hero_paladin_unarmed_1795496329740.jpg': heroPaladinImg,
  'hero_paladin_1794719351246.jpg': heroPaladinImg,
  'weekly_boss_titan_solo_1795496362067.jpg': weeklyBossTitanImg,
  'weekly_boss_titan_1794920809847.jpg': weeklyBossTitanImg,
  'records_museum_hall_1794920809521.jpg': recordsMuseumHallImg,
  'territory_aetheria_map_1795022646231.jpg': territoryAetheriaMapImg,
  'wardrobe_sanctum_bg_1795022646444.jpg': wardrobeSanctumBgImg,
  'realm_citadel_gathering_1795022646872.jpg': realmCitadelGatheringImg,
};

export const getHeroArtwork = (
  heroId?: PlayableHeroId | string | null,
  characterClass?: string | null
): string => {
  const preset = getStarterPresetForHero(heroId, characterClass);
  return HERO_ARTWORK_BY_ID[preset.mappedHeroId] || heroFallenKnightImg;
};

export const getRpgAvatarForClass = (characterClass?: string): string => {
  switch (characterClass) {
    case 'Mage':
      return heroArcaneMageImg;
    case 'Ranger':
      return heroRangerImg;
    case 'Guardian':
      return heroPaladinImg;
    case 'Warrior':
    default:
      return heroFallenKnightImg;
  }
};

export const getChampionShowcaseImage = (): string => heroFallenKnightImg;

/**
 * Resolves stored or legacy `/src/assets/images/...` paths to modern bundled URLs.
 */
export const resolveAssetUrl = (path?: string | null, fallback: string = heroFallenKnightImg): string => {
  if (!path || !path.trim()) return fallback;
  if (path.includes('/src/assets/images/')) {
    const filename = path.split('/').pop()?.split('?')[0] || '';
    if (ASSET_MAP[filename]) {
      return ASSET_MAP[filename];
    }
  }
  return path.trim();
};
