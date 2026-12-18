import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURE_THEMES,
  GLOBAL_BRAND,
  resolveFeatureTheme,
  resolveFeatureThemeId,
} from '../src/theme/featureTheme.ts';

test('GLOBAL_BRAND defines the Charcoal surface, Electric Blue interactive, and feature colour tokens', () => {
  assert.equal(GLOBAL_BRAND.bgBase, '#07090F');
  assert.equal(GLOBAL_BRAND.bgSecondary, '#0D111A');
  assert.equal(GLOBAL_BRAND.bgSurface, '#131926');
  assert.equal(GLOBAL_BRAND.bgInteractive, '#192233');
  assert.equal(GLOBAL_BRAND.borderSubtle, '#222B3B');
  assert.equal(GLOBAL_BRAND.brandPrimary, '#3B82F6');
  assert.equal(GLOBAL_BRAND.brandBright, '#60A5FA');
  assert.equal(GLOBAL_BRAND.brandSecondary, '#10B981');
  assert.equal(GLOBAL_BRAND.brandGold, '#F59E0B');
  assert.equal(GLOBAL_BRAND.accentCyan, '#06B6D4');
  assert.equal(GLOBAL_BRAND.accentEmerald, '#10B981');
  assert.equal(GLOBAL_BRAND.accentViolet, '#8B5CF6');
  assert.equal(GLOBAL_BRAND.accentMagenta, '#A855F7');
  assert.equal(GLOBAL_BRAND.accentRuby, '#EF4444');
  assert.equal(GLOBAL_BRAND.accentOrange, '#F97316');
  assert.equal(GLOBAL_BRAND.accentAmber, '#F59E0B');
});

test('All 14 feature themes define valid hex palettes and colour-coded feature identities', () => {
  const expectedIds = [
    'dashboard',
    'fitness',
    'skill-tree',
    'quests',
    'achievements',
    'boss-battles',
    'battle',
    'store',
    'social',
    'events',
    'mentor',
    'museum',
    'character',
    'premium',
  ];

  assert.deepEqual(Object.keys(FEATURE_THEMES), expectedIds);

  for (const theme of Object.values(FEATURE_THEMES)) {
    assert.ok(/^#[0-9A-Fa-f]{6}$/.test(theme.primaryHex), `${theme.id} primaryHex valid`);
    assert.ok(/^#[0-9A-Fa-f]{6}$/.test(theme.secondaryHex), `${theme.id} secondaryHex valid`);
  }
});

test('resolveFeatureThemeId maps primary tabs to distinct colour-coded identities', () => {
  assert.equal(resolveFeatureThemeId({ activeTab: 'dashboard' }), 'dashboard');
  assert.equal(resolveFeatureThemeId({ activeTab: 'vision-training' }), 'dashboard');
  assert.equal(resolveFeatureThemeId({ activeTab: 'fitness' }), 'dashboard');
  assert.equal(resolveFeatureThemeId({ activeTab: 'nutrition' }), 'fitness');
  assert.equal(resolveFeatureThemeId({ activeTab: 'aether-vision' }), 'dashboard');
  assert.equal(resolveFeatureThemeId({ activeTab: 'skill-tree' }), 'skill-tree');
  assert.equal(resolveFeatureThemeId({ activeTab: 'quests' }), 'quests');
  assert.equal(resolveFeatureThemeId({ activeTab: 'achievements' }), 'achievements');
  assert.equal(resolveFeatureThemeId({ activeTab: 'store' }), 'store');
  assert.equal(
    resolveFeatureThemeId({ activeTab: 'progression', progressionSubTab: 'skill-tree' }),
    'skill-tree'
  );
  assert.equal(
    resolveFeatureThemeId({ activeTab: 'progression', progressionSubTab: 'achievements' }),
    'achievements'
  );
  assert.equal(
    resolveFeatureThemeId({ activeTab: 'progression', progressionSubTab: 'quests' }),
    'quests'
  );
  assert.equal(resolveFeatureThemeId({ activeTab: 'dungeons' }), 'boss-battles');
  assert.equal(resolveFeatureThemeId({ activeTab: 'boss-battles' }), 'boss-battles');
  assert.equal(resolveFeatureThemeId({ activeTab: 'battle' }), 'battle');
  assert.equal(resolveFeatureThemeId({ activeTab: 'social' }), 'social');
  assert.equal(resolveFeatureThemeId({ activeTab: 'battle-pass' }), 'social');
  assert.equal(resolveFeatureThemeId({ activeTab: 'activity-feed' }), 'social');
  assert.equal(resolveFeatureThemeId({ activeTab: 'events' }), 'events');
  assert.equal(resolveFeatureThemeId({ activeTab: 'mentor' }), 'mentor');
  assert.equal(resolveFeatureThemeId({ activeTab: 'museum' }), 'museum');
  assert.equal(resolveFeatureThemeId({ activeTab: 'character' }), 'character');
  assert.equal(resolveFeatureThemeId({ activeTab: 'premium' }), 'premium');

  // Verify required feature colour assignments
  assert.equal(resolveFeatureTheme({ activeTab: 'dashboard' }).primaryHex, '#3B82F6'); // Blue Control Panel
  assert.equal(resolveFeatureTheme({ activeTab: 'battle' }).primaryHex, '#EF4444'); // Crimson Battle
  assert.equal(resolveFeatureTheme({ activeTab: 'battle' }).secondaryHex, '#F97316'); // Orange Battle
  assert.equal(resolveFeatureTheme({ activeTab: 'dungeons' }).primaryHex, '#8B5CF6'); // Violet Dungeons
  assert.equal(resolveFeatureTheme({ activeTab: 'store' }).primaryHex, '#F59E0B'); // Gold Store
  assert.equal(resolveFeatureTheme({ activeTab: 'skill-tree' }).primaryHex, '#10B981'); // Emerald Skill Tree
  assert.equal(resolveFeatureTheme({ activeTab: 'skill-tree' }).secondaryHex, '#06B6D4'); // Cyan Skill Tree
  assert.equal(resolveFeatureTheme({ activeTab: 'mentor' }).primaryHex, '#06B6D4'); // Cyan AI Mentor
  assert.equal(resolveFeatureTheme({ activeTab: 'mentor' }).secondaryHex, '#3B82F6'); // Blue AI Mentor
  assert.equal(resolveFeatureTheme({ activeTab: 'achievements' }).primaryHex, '#F59E0B'); // Gold Achievements
  assert.equal(resolveFeatureTheme({ activeTab: 'social' }).primaryHex, '#A855F7'); // Purple Social
  assert.equal(resolveFeatureTheme({ activeTab: 'social' }).secondaryHex, '#3B82F6'); // Blue Social
});
