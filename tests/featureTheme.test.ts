import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURE_THEMES,
  GLOBAL_BRAND,
  resolveFeatureTheme,
  resolveFeatureThemeId,
} from '../src/theme/featureTheme.ts';

test('GLOBAL_BRAND defines the Black Neon surface, primary neon, and semantic tokens', () => {
  assert.equal(GLOBAL_BRAND.bgBase, '#050609');
  assert.equal(GLOBAL_BRAND.bgSecondary, '#0B1018');
  assert.equal(GLOBAL_BRAND.bgSurface, '#111A24');
  assert.equal(GLOBAL_BRAND.bgInteractive, '#15202B');
  assert.equal(GLOBAL_BRAND.borderSubtle, '#1C2935');
  assert.equal(GLOBAL_BRAND.brandPrimary, '#00E5FF');
  assert.equal(GLOBAL_BRAND.brandBright, '#00E5FF');
  assert.equal(GLOBAL_BRAND.brandSecondary, '#A3FF12');
  assert.equal(GLOBAL_BRAND.brandGold, '#FFB547');
  assert.equal(GLOBAL_BRAND.accentEmerald, '#A3FF12');
  assert.equal(GLOBAL_BRAND.accentMagenta, '#FF3CAC');
  assert.equal(GLOBAL_BRAND.accentRuby, '#FF5263');
  assert.equal(GLOBAL_BRAND.accentAmber, '#FFB547');
});

test('All 13 feature themes define valid hex palettes in the Black Neon system', () => {
  const expectedIds = [
    'dashboard',
    'fitness',
    'skill-tree',
    'quests',
    'achievements',
    'boss-battles',
    'rivals',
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

test('resolveFeatureThemeId maps primary tabs and progression sub-tabs to their Black Neon identities', () => {
  assert.equal(resolveFeatureThemeId({ activeTab: 'dashboard' }), 'dashboard');
  assert.equal(resolveFeatureThemeId({ activeTab: 'vision-training' }), 'dashboard');
  assert.equal(resolveFeatureThemeId({ activeTab: 'fitness' }), 'dashboard');
  assert.equal(resolveFeatureThemeId({ activeTab: 'nutrition' }), 'fitness');
  assert.equal(resolveFeatureThemeId({ activeTab: 'aether-vision' }), 'dashboard');
  assert.equal(resolveFeatureThemeId({ activeTab: 'skill-tree' }), 'skill-tree');
  assert.equal(resolveFeatureThemeId({ activeTab: 'quests' }), 'quests');
  assert.equal(resolveFeatureThemeId({ activeTab: 'achievements' }), 'achievements');
  assert.equal(
    resolveFeatureThemeId({ activeTab: 'progression', progressionSubTab: 'skill-tree' }),
    'skill-tree'
  );
  assert.equal(
    resolveFeatureThemeId({ activeTab: 'progression', progressionSubTab: 'achievements' }),
    'quests'
  );
  assert.equal(
    resolveFeatureThemeId({ activeTab: 'progression', progressionSubTab: 'quests' }),
    'quests'
  );
  assert.equal(resolveFeatureThemeId({ activeTab: 'dungeons' }), 'boss-battles');
  assert.equal(resolveFeatureThemeId({ activeTab: 'boss-battles' }), 'boss-battles');
  assert.equal(resolveFeatureThemeId({ activeTab: 'rivals' }), 'rivals');
  assert.equal(resolveFeatureThemeId({ activeTab: 'social' }), 'social');
  assert.equal(resolveFeatureThemeId({ activeTab: 'battle-pass' }), 'social');
  assert.equal(resolveFeatureThemeId({ activeTab: 'activity-feed' }), 'social');
  assert.equal(resolveFeatureThemeId({ activeTab: 'events' }), 'events');
  assert.equal(resolveFeatureThemeId({ activeTab: 'mentor' }), 'mentor');
  assert.equal(resolveFeatureThemeId({ activeTab: 'museum' }), 'museum');
  assert.equal(resolveFeatureThemeId({ activeTab: 'character' }), 'character');
  assert.equal(resolveFeatureThemeId({ activeTab: 'premium' }), 'premium');

  assert.equal(resolveFeatureTheme({ activeTab: 'dashboard' }).primaryHex, '#00E5FF');
  assert.equal(resolveFeatureTheme({ activeTab: 'dungeons' }).primaryHex, '#FF5263');
  assert.equal(resolveFeatureTheme({ activeTab: 'nutrition' }).primaryHex, '#A3FF12');
  assert.equal(resolveFeatureTheme({ activeTab: 'skill-tree' }).primaryHex, '#00E5FF');
  assert.equal(resolveFeatureTheme({ activeTab: 'social' }).primaryHex, '#00E5FF');
  assert.equal(resolveFeatureTheme({ activeTab: 'quests' }).primaryHex, '#00E5FF');
  assert.equal(resolveFeatureTheme({ activeTab: 'premium' }).primaryHex, '#FF3CAC');
});
