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

/**
 * Generates a crisp lightweight Black Neon geometric monogram SVG data URI
 * as fallback artwork when a player has not uploaded a custom profile photo.
 */
export const buildAthleteEmblemSvgDataUri = (
  monogram: string,
  accentHex: string,
  secondaryHex: string
): string => {
  const safeGlyph = (monogram || 'LQ').slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g" cx="50%" cy="32%" r="68%"><stop offset="0%" stop-color="${accentHex}" stop-opacity="0.28"/><stop offset="65%" stop-color="#0B1018"/><stop offset="100%" stop-color="#050609"/></radialGradient><linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${accentHex}"/><stop offset="100%" stop-color="${secondaryHex}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><polygon points="50,12 84,31 84,69 50,88 16,69 16,31" fill="#0B1018" stroke="url(#ring)" stroke-width="2.4"/><polygon points="50,20 76,35 76,65 50,80 24,65 24,35" fill="none" stroke="${accentHex}" stroke-opacity="0.35" stroke-width="1"/><text x="50" y="57" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="28" fill="#F5F7FA" letter-spacing="1">${safeGlyph}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const heroFallenKnightImg = buildAthleteEmblemSvgDataUri('VG', '#00E5FF', '#A3FF12');
export const heroShadowbladeImg = buildAthleteEmblemSvgDataUri('SB', '#A3FF12', '#00E5FF');
export const heroArcaneMageImg = buildAthleteEmblemSvgDataUri('AR', '#FF3CAC', '#00E5FF');
export const heroRangerImg = buildAthleteEmblemSvgDataUri('ST', '#A3FF12', '#FFB547');
export const heroPaladinImg = buildAthleteEmblemSvgDataUri('BS', '#FFB547', '#00E5FF');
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
  if (heroId && heroId in HERO_ARTWORK_BY_ID) {
    return HERO_ARTWORK_BY_ID[heroId as PlayableHeroId];
  }
  return getRpgAvatarForClass(characterClass || undefined);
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
