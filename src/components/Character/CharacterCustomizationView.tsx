import React, { useEffect, useMemo, useState } from 'react';
import { useGame } from '../../context/GameContext';
import {
  COSMETICS_CATALOG,
  COSMETIC_MILESTONES,
  COSMETIC_RARITY_STYLE,
} from '../../data/expansionData';
import {
  HUMAN_EYE_COLORS,
  HUMAN_FACE_PRESETS,
  HUMAN_HAIR_COLORS,
  HUMAN_HAIRSTYLES,
  HUMAN_PROPORTION_LIMITS,
  HUMAN_SKIN_TONES,
  HUMAN_STARTER_PRESETS,
  MODERN_EQUIPMENT_CATALOG,
  clampHumanProportions,
  resolveHumanAvatarConfig,
} from '../../data/humanCharacterData';
import {
  IDENTITY_RARITY_STYLE,
  PLAYER_TITLES_CATALOG,
  RARE_BADGES_CATALOG,
} from '../../data/polish2Data';
import type {
  CosmeticSlot,
  HumanAvatarConfig,
  HumanGenderPresentation,
  ModernClothingCategory,
  PlayerLoadout,
} from '../../types/game';
import { Character2DAvatar } from './Character2DAvatar';
import { Character3DViewer } from '../world3d/Character3DViewer';
import {
  ArrowLeft,
  Award,
  Check,
  Coins,
  Copy,
  Crown,
  Glasses,
  Layers,
  Lock,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Shirt,
  Sliders,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { FeatureTabBar } from '../Theme/FeatureThemePrimitives';
import {
  RpgScrollReveal,
  RpgStaggerGrid,
  RpgStaggerItem,
  RpgSubTabTransition,
} from '../Motion/RpgMotionPrimitives';

type StudioSection = 'appearance' | 'clothing' | 'accessories' | 'cosmetics';
type ClothingSubCategory = Exclude<ModernClothingCategory, 'accessory'>;

const CLOTHING_SUBTABS: Array<{ id: ClothingSubCategory; label: string }> = [
  { id: 'top', label: 'Tops' },
  { id: 'jacket', label: 'Outerwear' },
  { id: 'bottom', label: 'Bottoms' },
  { id: 'shoes', label: 'Footwear' },
  { id: 'gloves', label: 'Gloves' },
];

const SLOT_TABS: Array<{ id: CosmeticSlot; label: string }> = [
  { id: 'frame', label: 'Frames' },
  { id: 'banner', label: 'Banners' },
  { id: 'aura', label: 'Auras' },
  { id: 'color', label: 'Themes' },
  { id: 'outfit', label: 'Wardrobe Sets' },
  { id: 'hairstyle', label: 'Hair Presets' },
];

const ACCENT_COLORS = [
  { label: 'Neon Cyan', hex: '#00E5FF' },
  { label: 'Electric Lime', hex: '#A3FF12' },
  { label: 'Hot Magenta', hex: '#FF3CAC' },
  { label: 'Amber Gold', hex: '#FFB547' },
  { label: 'Violet Pulse', hex: '#A78BFA' },
  { label: 'Pure White', hex: '#F5F7FA' },
];

const GENDER_OPTIONS: Array<{ id: HumanGenderPresentation; label: string }> = [
  { id: 'masculine', label: 'Masculine' },
  { id: 'feminine', label: 'Feminine' },
  { id: 'neutral', label: 'Neutral' },
];

export const CharacterCustomizationView: React.FC = () => {
  const {
    user,
    stats,
    selectedHeroId,
    setActiveTab,
    cosmeticsState,
    identityState,
    prestigeState,
    myEffectivePresence,
    refreshCosmeticsState,
    equipCosmetic,
    unequipCosmeticSlot,
    claimCosmeticMilestone,
    saveHumanAvatarConfig,
    unlockModernGear,
    saveLoadout,
    equipLoadout,
    duplicateLoadout,
    deleteLoadout,
    selectIdentityTitle,
    selectSecondaryIdentityTitle,
  } = useGame();

  const [studioSection, setStudioSection] = useState<StudioSection>('appearance');
  const [clothingCategory, setClothingCategory] = useState<ClothingSubCategory>('top');
  const [cosmeticSubTab, setCosmeticSubTab] = useState<'vault' | 'loadouts' | 'titles'>('vault');
  const [activeSlot, setActiveSlot] = useState<CosmeticSlot>('frame');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Loadout editor state
  const [editingLoadoutId, setEditingLoadoutId] = useState<string | null>(null);
  const [loadoutName, setLoadoutName] = useState('');
  const [loadoutContext, setLoadoutContext] = useState<'default' | 'competition'>('default');
  const [loadoutPrimaryTitle, setLoadoutPrimaryTitle] = useState<string | null>(null);
  const [loadoutSecondaryTitle, setLoadoutSecondaryTitle] = useState<string | null>(null);
  const [loadoutBadges, setLoadoutBadges] = useState<string[]>([]);

  useEffect(() => {
    void refreshCosmeticsState();
  }, []);

  const flash = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3400);
  };

  const unlockedSet = useMemo(() => {
    const starterIds = MODERN_EQUIPMENT_CATALOG.filter(e => e.starter).map(e => e.id);
    return new Set([...starterIds, ...(cosmeticsState?.unlockedIds || [])]);
  }, [cosmeticsState?.unlockedIds]);

  const appearance = cosmeticsState?.appearance || {
    hairstyleId: 'hair_warden_crest',
    outfitId: 'outfit_novice_tunic',
    colorId: 'color_obsidian_gold',
    frameId: 'frame_bronze_crest',
    bannerId: 'banner_nightfall_keep',
    auraId: 'aura_none_embers',
  };

  const savedHumanConfig = useMemo(
    () => resolveHumanAvatarConfig(appearance, selectedHeroId, user?.characterClass),
    [appearance, selectedHeroId, user?.characterClass]
  );

  const [draftHuman, setDraftHuman] = useState<HumanAvatarConfig>(savedHumanConfig);

  // Sync draft when server state arrives and user hasn't started editing a different value
  const savedSerialized = useMemo(() => JSON.stringify(savedHumanConfig), [savedHumanConfig]);
  const draftSerialized = useMemo(() => JSON.stringify(draftHuman), [draftHuman]);
  const hasUnsavedChanges = savedSerialized !== draftSerialized;

  useEffect(() => {
    setDraftHuman(savedHumanConfig);
  }, [savedSerialized]);

  const activeStarterPreset = useMemo(
    () => HUMAN_STARTER_PRESETS.find(p => p.id === draftHuman.presetId) || HUMAN_STARTER_PRESETS[0],
    [draftHuman.presetId]
  );

  const clothingItems = useMemo(
    () => MODERN_EQUIPMENT_CATALOG.filter(item => item.category === clothingCategory),
    [clothingCategory]
  );

  const accessoryItems = useMemo(
    () => MODERN_EQUIPMENT_CATALOG.filter(item => item.category === 'accessory'),
    []
  );

  const slotItems = useMemo(
    () => COSMETICS_CATALOG.filter(item => item.slot === activeSlot),
    [activeSlot]
  );

  const unlockedTitleSet = useMemo(
    () => new Set(identityState?.unlockedTitles.map(t => t.titleId) || []),
    [identityState?.unlockedTitles]
  );
  const unlockedBadgeList = useMemo(
    () =>
      (identityState?.unlockedBadges || [])
        .map(b => RARE_BADGES_CATALOG.find(def => def.id === b.badgeId))
        .filter((d): d is NonNullable<typeof d> => Boolean(d)),
    [identityState?.unlockedBadges]
  );

  const loadouts: PlayerLoadout[] = cosmeticsState?.loadouts || [];
  const maxLoadoutSlots = cosmeticsState?.unlockedLoadoutSlots || 3;

  const updateDraft = (patch: Partial<HumanAvatarConfig>) => {
    setDraftHuman(prev => ({
      ...prev,
      ...patch,
      proportions: patch.proportions
        ? clampHumanProportions(patch.proportions)
        : prev.proportions,
    }));
  };

  const applyStarterPreset = (presetId: string) => {
    const preset = HUMAN_STARTER_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    // Preserve any equipped unlocked items if desired or cleanly load the preset template
    setDraftHuman({
      ...preset.config,
      proportions: { ...preset.config.proportions },
      accessoryIds: [...preset.config.accessoryIds],
    });
    flash('success', `Loaded ${preset.name} template — customize freely and save when ready.`);
  };

  const handleSaveHumanConfig = async () => {
    setBusyId('save-human');
    const res = await saveHumanAvatarConfig(draftHuman);
    setBusyId(null);
    if (res.success) {
      flash('success', '3D Character appearance saved across your profile.');
    } else {
      flash('error', res.error || 'Could not save character appearance.');
    }
  };

  const handleResetDraft = () => {
    setDraftHuman(savedHumanConfig);
    flash('success', 'Reverted unsaved appearance edits.');
  };

  const handleUnlockAndEquipGear = async (itemId: string, category: ModernClothingCategory) => {
    setBusyId(`unlock-${itemId}`);
    const res = await unlockModernGear(itemId);
    setBusyId(null);
    if (!res.success) {
      flash('error', res.error || 'Could not unlock equipment.');
      return;
    }

    // Equip unlocked item immediately into draft and persist
    const nextDraft = { ...draftHuman };
    if (category === 'top') nextDraft.topId = itemId;
    else if (category === 'jacket') nextDraft.jacketId = itemId;
    else if (category === 'bottom') nextDraft.bottomId = itemId;
    else if (category === 'shoes') nextDraft.shoesId = itemId;
    else if (category === 'gloves') nextDraft.glovesId = itemId;
    else if (category === 'accessory') {
      nextDraft.accessoryIds = Array.from(new Set([...nextDraft.accessoryIds, itemId]));
    }
    setDraftHuman(nextDraft);
    await saveHumanAvatarConfig(nextDraft);
    flash('success', 'Gear unlocked and equipped!');
  };

  const handleEquipModernItem = (itemId: string, category: ModernClothingCategory) => {
    if (!unlockedSet.has(itemId)) return;
    if (category === 'top') updateDraft({ topId: itemId });
    else if (category === 'jacket') updateDraft({ jacketId: itemId });
    else if (category === 'bottom') updateDraft({ bottomId: itemId });
    else if (category === 'shoes') updateDraft({ shoesId: itemId });
    else if (category === 'gloves') updateDraft({ glovesId: itemId });
    else if (category === 'accessory') {
      const exists = draftHuman.accessoryIds.includes(itemId);
      const next = exists
        ? draftHuman.accessoryIds.filter(id => id !== itemId)
        : [...draftHuman.accessoryIds, itemId];
      updateDraft({ accessoryIds: next });
    }
  };

  const handleEquipCosmetic = async (cosmeticId: string) => {
    setBusyId(cosmeticId);
    const res = await equipCosmetic(cosmeticId);
    setBusyId(null);
    if (res.success) flash('success', 'Profile cosmetic updated.');
    else flash('error', res.error || 'Could not equip cosmetic.');
  };

  const handleUnequipSlot = async (slot: CosmeticSlot) => {
    setBusyId(`unequip-${slot}`);
    const res = await unequipCosmeticSlot(slot);
    setBusyId(null);
    if (res.success) flash('success', `Reset ${slot} slot.`);
    else flash('error', res.error || 'Could not reset slot.');
  };

  const handleClaimMilestone = async (milestoneId: string) => {
    setBusyId(milestoneId);
    const res = await claimCosmeticMilestone(milestoneId);
    setBusyId(null);
    if (res.success) flash('success', 'Wardrobe milestone cosmetic unlocked!');
    else flash('error', res.error || 'Could not claim milestone.');
  };

  const beginNewLoadout = () => {
    setEditingLoadoutId(null);
    setLoadoutName(`Studio Preset ${loadouts.length + 1}`);
    setLoadoutContext('default');
    setLoadoutPrimaryTitle(identityState?.equippedTitleId || null);
    setLoadoutSecondaryTitle(identityState?.equippedSecondaryTitleId || null);
    setLoadoutBadges(identityState?.featuredBadgeIds?.slice(0, 4) || []);
  };

  const loadPresetForEdit = (l: PlayerLoadout) => {
    setEditingLoadoutId(l.id);
    setLoadoutName(l.name);
    setLoadoutContext(l.context);
    setLoadoutPrimaryTitle(l.titleId);
    setLoadoutSecondaryTitle(l.secondaryTitleId);
    setLoadoutBadges(l.badgeIds.slice(0, 4));
  };

  const handleSaveLoadout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loadoutName.trim()) return;
    setBusyId('save-loadout');
    const res = await saveLoadout({
      id: editingLoadoutId || undefined,
      name: loadoutName.trim(),
      context: loadoutContext,
      appearance: { ...appearance, human: draftHuman },
      titleId: loadoutPrimaryTitle,
      secondaryTitleId: loadoutSecondaryTitle,
      badgeIds: loadoutBadges,
    });
    setBusyId(null);
    if (res.success) {
      flash('success', 'Loadout saved with your current 3D appearance.');
      setEditingLoadoutId(null);
      setLoadoutName('');
    } else {
      flash('error', res.error || 'Could not save loadout.');
    }
  };

  const handleEquipLoadout = async (loadoutId: string, context: 'default' | 'competition') => {
    setBusyId(`eq-${loadoutId}`);
    const res = await equipLoadout(loadoutId, context);
    setBusyId(null);
    if (res.success) {
      flash(
        'success',
        context === 'competition'
          ? 'Competition loadout bound for Battle Arena.'
          : 'Default profile loadout equipped.'
      );
    } else {
      flash('error', res.error || 'Could not equip loadout.');
    }
  };

  const handleTitleSlotSelect = async (slot: 'primary' | 'secondary', titleId: string | null) => {
    setBusyId(`title-${slot}-${titleId || 'none'}`);
    const res =
      slot === 'primary'
        ? await selectIdentityTitle(titleId)
        : await selectSecondaryIdentityTitle(titleId);
    setBusyId(null);
    if (res.success) flash('success', 'Player title updated.');
    else flash('error', res.error || 'Could not update title.');
  };

  return (
    <div className="space-y-6 pb-14 max-w-[1380px] mx-auto">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1C2935] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('character')}
            className="lq-btn lq-btn-secondary p-2.5 rounded-xl cursor-pointer"
            title="Back to Character Profile"
            aria-label="Back to Character Profile"
          >
            <ArrowLeft className="w-4 h-4 text-[#00E5FF]" />
          </button>
          <div>
            <span className="text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-[0.22em] text-[#00E5FF]">
              3D Character Customization Studio
            </span>
            <h1 className="text-2xl sm:text-3xl font-black font-['Space_Grotesk'] text-[#F5F7FA] tracking-tight mt-0.5">
              Customize Your Athlete
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-[#0B1018] border border-[#1C2935] flex items-center gap-2 text-xs font-mono">
            <Coins className="w-4 h-4 text-[#FFB547]" />
            <span className="text-[#FFB547] font-bold tabular-nums">
              {stats.gold.toLocaleString()}
            </span>
            <span className="text-[#A3AFBF]">Gold</span>
          </div>

          <FeatureTabBar
            themeId="character"
            layoutId="human-studio-pill"
            ariaLabel="Character studio sections"
            activeId={studioSection}
            onSelect={id => setStudioSection(id)}
            tabs={[
              { id: 'appearance', label: 'Appearance', icon: User },
              { id: 'clothing', label: 'Clothing', icon: Shirt },
              { id: 'accessories', label: 'Accessories', icon: Glasses },
              { id: 'cosmetics', label: 'Frames & Loadouts', icon: Layers },
            ]}
          />
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl px-4 py-3 text-xs border ${
            notice.type === 'success'
              ? 'bg-[#A3FF12]/10 border-[#A3FF12]/45 text-[#A3FF12]'
              : 'bg-[#FF5263]/12 border-[#FF5263]/45 text-[#FF5263]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Main Split Studio: Sticky 3D Preview (Left) + Controls (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Interactive 3D Viewport + Save Controls */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <div className="lq-card rounded-2xl p-4 space-y-4">
            <Character3DViewer
              config={draftHuman}
              appearance={{ ...appearance, human: draftHuman }}
              heroId={selectedHeroId}
              characterClass={user?.characterClass}
              enableZoom
              initialPreset="three_quarter"
              showCameraPresets
              showAnimationBar
              heightClassName="h-[370px] sm:h-[430px]"
            />

            {/* Identity Readout & Save Actions */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3 min-w-0">
                <Character2DAvatar
                  heroId={selectedHeroId}
                  characterClass={user?.characterClass}
                  appearance={{ ...appearance, human: draftHuman }}
                  humanConfig={draftHuman}
                  size="sm"
                  presenceStatus={myEffectivePresence}
                  prestigeTier={prestigeState?.prestigeTier || 0}
                />
                <div className="min-w-0">
                  <p className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] truncate">
                    {user?.characterName || user?.username || activeStarterPreset.name}
                  </p>
                  <p className="text-[11px] text-[#A3AFBF] truncate">
                    Template: <span className="text-[#00E5FF] font-semibold">{activeStarterPreset.name}</span>
                    {hasUnsavedChanges && (
                      <span className="ml-2 text-[#FFB547] font-mono">· Unsaved</span>
                    )}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-[#A3AFBF] shrink-0">
                Drag to rotate · Scroll to zoom
              </span>
            </div>

            <div className="flex items-center gap-2.5 pt-2 border-t border-[#1C2935]">
              <button
                type="button"
                disabled={busyId === 'save-human'}
                onClick={() => void handleSaveHumanConfig()}
                className={`lq-btn flex-1 py-2.5 px-4 rounded-xl text-xs font-['Space_Grotesk'] font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                  hasUnsavedChanges
                    ? 'bg-[#00E5FF] text-[#050609] hover:brightness-110 shadow-[0_0_24px_-6px_rgba(0,229,255,0.65)]'
                    : 'lq-btn-primary'
                }`}
              >
                <Save className="w-4 h-4 text-[#050609]" />
                {busyId === 'save-human'
                  ? 'Saving...'
                  : hasUnsavedChanges
                  ? 'Save Character'
                  : 'Character Saved'}
              </button>

              {hasUnsavedChanges && (
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="lq-btn lq-btn-secondary py-2.5 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Section Controls */}
        <div className="lg:col-span-7">
          <RpgSubTabTransition tabKey={studioSection}>
            {/* TAB 1: APPEARANCE */}
            {studioSection === 'appearance' && (
              <div className="space-y-6">
                {/* 5 Starter Human Templates */}
                <section className="lq-card rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                        Starter Presets
                      </h2>
                      <p className="text-xs text-[#A3AFBF]">
                        Pick a human starting template and tailor any facial, hair, or outfit detail.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {HUMAN_STARTER_PRESETS.map(preset => {
                      const active = draftHuman.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyStarterPreset(preset.id)}
                          className={`text-left p-3 rounded-xl border transition-all flex items-center gap-3 cursor-pointer ${
                            active
                              ? 'bg-[#15202B] border-[#00E5FF] shadow-[0_0_20px_-8px_rgba(0,229,255,0.5)]'
                              : 'bg-[#0B1018] border-[#1C2935] hover:border-[#00E5FF]/45'
                          }`}
                        >
                          <Character2DAvatar
                            humanConfig={preset.config}
                            size="sm"
                            showBanner={false}
                          />
                          <div className="min-w-0">
                            <p className="font-['Space_Grotesk'] font-bold text-xs text-[#F5F7FA] truncate">
                              {preset.name}
                            </p>
                            <p className="text-[11px] text-[#00E5FF] truncate">{preset.focusLabel}</p>
                            <p className="text-[10px] text-[#A3AFBF] truncate">{preset.tagline}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Gender Presentation & Skin Tone */}
                <section className="lq-card rounded-2xl p-5 space-y-5">
                  <div className="space-y-2.5">
                    <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      Body Frame &amp; Presentation
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      {GENDER_OPTIONS.map(opt => {
                        const active = draftHuman.genderPresentation === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateDraft({ genderPresentation: opt.id })}
                            className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#00E5FF] text-[#050609] border-[#00E5FF]'
                                : 'bg-[#0B1018] text-[#A3AFBF] border-[#1C2935] hover:text-[#F5F7FA]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-[#1C2935]">
                    <div className="flex items-center justify-between">
                      <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                        Skin Tone
                      </h3>
                      <span className="text-xs text-[#00E5FF] font-medium">
                        {HUMAN_SKIN_TONES.find(s => s.id === draftHuman.skinToneId)?.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {HUMAN_SKIN_TONES.map(swatch => {
                        const active = draftHuman.skinToneId === swatch.id;
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            onClick={() => updateDraft({ skinToneId: swatch.id })}
                            title={swatch.label}
                            aria-label={`Skin tone ${swatch.label}`}
                            className={`w-10 h-10 rounded-xl border-2 transition-transform cursor-pointer flex items-center justify-center ${
                              active
                                ? 'border-[#00E5FF] scale-105 shadow-[0_0_16px_rgba(0,229,255,0.45)]'
                                : 'border-[#1C2935] hover:border-[#A3AFBF]'
                            }`}
                            style={{ backgroundColor: swatch.baseHex }}
                          >
                            {active && <Check className="w-4 h-4 text-[#050609] drop-shadow" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Face Structure & Eyes */}
                <section className="lq-card rounded-2xl p-5 space-y-5">
                  <div className="space-y-2.5">
                    <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      Facial Structure
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {HUMAN_FACE_PRESETS.map(face => {
                        const active = draftHuman.facePresetId === face.id;
                        return (
                          <button
                            key={face.id}
                            type="button"
                            onClick={() => updateDraft({ facePresetId: face.id })}
                            className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#15202B] border-[#00E5FF]'
                                : 'bg-[#0B1018] border-[#1C2935] hover:border-[#00E5FF]/40'
                            }`}
                          >
                            <p className="font-['Space_Grotesk'] font-bold text-xs text-[#F5F7FA]">
                              {face.label}
                            </p>
                            <p className="text-[11px] text-[#A3AFBF] mt-0.5">{face.description}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-[#1C2935]">
                    <div className="flex items-center justify-between">
                      <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                        Eye Color
                      </h3>
                      <span className="text-xs text-[#00E5FF]">
                        {HUMAN_EYE_COLORS.find(e => e.hex.toUpperCase() === draftHuman.eyeColorHex.toUpperCase())?.label || 'Custom'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {HUMAN_EYE_COLORS.map(ec => {
                        const active = draftHuman.eyeColorHex.toUpperCase() === ec.hex.toUpperCase();
                        return (
                          <button
                            key={ec.id}
                            type="button"
                            onClick={() => updateDraft({ eyeColorHex: ec.hex })}
                            title={ec.label}
                            aria-label={`Eye color ${ec.label}`}
                            className={`w-9 h-9 rounded-full border-2 transition-transform cursor-pointer flex items-center justify-center ${
                              active ? 'border-[#00E5FF] scale-110' : 'border-[#1C2935] hover:border-[#A3AFBF]'
                            }`}
                            style={{ backgroundColor: ec.hex }}
                          >
                            {active && <Check className="w-3.5 h-3.5 text-[#F5F7FA]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Hairstyle & Hair Color */}
                <section className="lq-card rounded-2xl p-5 space-y-5">
                  <div className="space-y-2.5">
                    <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      Hairstyle
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {HUMAN_HAIRSTYLES.map(style => {
                        const active = draftHuman.hairStyleId === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => updateDraft({ hairStyleId: style.id })}
                            className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#15202B] border-[#00E5FF]'
                                : 'bg-[#0B1018] border-[#1C2935] hover:border-[#00E5FF]/40'
                            }`}
                          >
                            <p className="font-['Space_Grotesk'] font-bold text-xs text-[#F5F7FA]">
                              {style.label}
                            </p>
                            <p className="text-[11px] text-[#A3AFBF] mt-0.5">{style.description}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-[#1C2935]">
                    <div className="flex items-center justify-between">
                      <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                        Hair Color
                      </h3>
                      <span className="text-xs text-[#00E5FF]">
                        {HUMAN_HAIR_COLORS.find(c => c.hex.toUpperCase() === draftHuman.hairColorHex.toUpperCase())?.label || 'Custom'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {HUMAN_HAIR_COLORS.map(hc => {
                        const active = draftHuman.hairColorHex.toUpperCase() === hc.hex.toUpperCase();
                        return (
                          <button
                            key={hc.id}
                            type="button"
                            onClick={() => updateDraft({ hairColorHex: hc.hex })}
                            title={hc.label}
                            aria-label={`Hair color ${hc.label}`}
                            className={`w-9 h-9 rounded-full border-2 transition-transform cursor-pointer flex items-center justify-center ${
                              active ? 'border-[#00E5FF] scale-110' : 'border-[#1C2935] hover:border-[#A3AFBF]'
                            }`}
                            style={{ backgroundColor: hc.hex }}
                          >
                            {active && <Check className="w-3.5 h-3.5 text-[#F5F7FA] drop-shadow" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Natural Body Proportions & Accent Trim */}
                <section className="lq-card rounded-2xl p-5 space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-[#00E5FF]" />
                      Body Proportions
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft({
                          proportions: {
                            heightScale: HUMAN_PROPORTION_LIMITS.heightScale.default,
                            buildScale: HUMAN_PROPORTION_LIMITS.buildScale.default,
                            athleticismScale: HUMAN_PROPORTION_LIMITS.athleticismScale.default,
                          },
                        })
                      }
                      className="text-[11px] font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                    >
                      Reset Proportions
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    {[
                      {
                        key: 'heightScale' as const,
                        label: 'Height',
                        limits: HUMAN_PROPORTION_LIMITS.heightScale,
                      },
                      {
                        key: 'buildScale' as const,
                        label: 'Frame Width',
                        limits: HUMAN_PROPORTION_LIMITS.buildScale,
                      },
                      {
                        key: 'athleticismScale' as const,
                        label: 'Muscle Definition',
                        limits: HUMAN_PROPORTION_LIMITS.athleticismScale,
                      },
                    ].map(slider => {
                      const val = draftHuman.proportions[slider.key];
                      const pct = Math.round(val * 100);
                      return (
                        <div key={slider.key} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#A3AFBF] font-medium">{slider.label}</span>
                            <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                              {pct}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={slider.limits.min}
                            max={slider.limits.max}
                            step={0.01}
                            value={val}
                            aria-label={slider.label}
                            onChange={e =>
                              updateDraft({
                                proportions: {
                                  ...draftHuman.proportions,
                                  [slider.key]: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full accent-[#00E5FF] cursor-pointer"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-[#1C2935]">
                    <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      Neon Gear Trim Color
                    </h3>
                    <div className="flex flex-wrap gap-2.5">
                      {ACCENT_COLORS.map(ac => {
                        const active = draftHuman.accentHex?.toUpperCase() === ac.hex.toUpperCase();
                        return (
                          <button
                            key={ac.hex}
                            type="button"
                            onClick={() => updateDraft({ accentHex: ac.hex })}
                            title={ac.label}
                            aria-label={`Accent color ${ac.label}`}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-mono flex items-center gap-2 cursor-pointer ${
                              active
                                ? 'bg-[#15202B] border-[#00E5FF] text-[#F5F7FA]'
                                : 'bg-[#0B1018] border-[#1C2935] text-[#A3AFBF]'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: ac.hex }}
                            />
                            {ac.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 2: MODERN ATHLETIC CLOTHING */}
            {studioSection === 'clothing' && (
              <div className="space-y-5">
                <div className="lq-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <FeatureTabBar
                    themeId="character"
                    layoutId="clothing-cat-pill"
                    ariaLabel="Clothing categories"
                    activeId={clothingCategory}
                    onSelect={id => setClothingCategory(id)}
                    tabs={CLOTHING_SUBTABS}
                  />
                  <span className="text-[11px] font-mono text-[#A3AFBF]">
                    Cosmetic gear · Zero combat advantage
                  </span>
                </div>

                <RpgStaggerGrid key={clothingCategory} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {clothingItems.map(item => {
                    const owned = item.starter || unlockedSet.has(item.id);
                    const equippedId =
                      item.category === 'top'
                        ? draftHuman.topId
                        : item.category === 'jacket'
                        ? draftHuman.jacketId || 'jacket_none'
                        : item.category === 'bottom'
                        ? draftHuman.bottomId
                        : item.category === 'shoes'
                        ? draftHuman.shoesId
                        : draftHuman.glovesId || 'gloves_none';
                    const isEquipped = equippedId === item.id;
                    const rStyle = COSMETIC_RARITY_STYLE[item.rarity];
                    const price = item.priceGold || 100;
                    const canAfford = stats.gold >= price;

                    return (
                      <RpgStaggerItem key={item.id}>
                        <div
                          className={`${
                            isEquipped ? 'lq-card border-[#00E5FF]' : 'lq-card lq-card-interactive'
                          } rounded-2xl p-4 h-full flex flex-col justify-between gap-4`}
                        >
                          <div className="space-y-3">
                            <div
                              className="h-14 rounded-xl border border-[#F5F7FA]/10 flex items-center justify-between px-4"
                              style={{
                                background: `linear-gradient(135deg, ${item.primaryHex}, ${item.secondaryHex})`,
                              }}
                            >
                              <span
                                className="w-5 h-5 rounded-full border border-[#F5F7FA]/30"
                                style={{ backgroundColor: item.accentHex }}
                              />
                              <span className={`text-xs font-semibold ${rStyle.text}`}>
                                {item.rarity}
                              </span>
                            </div>

                            <div>
                              <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                                {item.name}
                              </h3>
                              <p className="text-xs text-[#A3AFBF] mt-1 leading-relaxed">
                                {item.description}
                              </p>
                            </div>
                          </div>

                          {owned ? (
                            <button
                              type="button"
                              disabled={isEquipped}
                              onClick={() => handleEquipModernItem(item.id, item.category)}
                              className={`lq-btn w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                                isEquipped
                                  ? 'bg-[#A3FF12]/15 text-[#A3FF12] border border-[#A3FF12]/50 cursor-default'
                                  : 'lq-btn-primary font-bold'
                              }`}
                            >
                              <Check className={`w-3.5 h-3.5 ${isEquipped ? 'text-[#A3FF12]' : 'text-[#050609]'}`} />
                              {isEquipped ? 'Equipped in Preview' : 'Wear Item'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAfford || busyId === `unlock-${item.id}`}
                              onClick={() => void handleUnlockAndEquipGear(item.id, item.category)}
                              className={`lq-btn w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                                canAfford
                                  ? 'bg-[#FFB547] text-[#050609] hover:brightness-105'
                                  : 'bg-[#050609] border border-[#1C2935] text-[#687586] cursor-not-allowed'
                              }`}
                            >
                              {canAfford ? (
                                <Coins className="w-3.5 h-3.5 text-[#050609]" />
                              ) : (
                                <Lock className="w-3.5 h-3.5" />
                              )}
                              {busyId === `unlock-${item.id}`
                                ? 'Unlocking...'
                                : `Unlock · ${price} Gold`}
                            </button>
                          )}
                        </div>
                      </RpgStaggerItem>
                    );
                  })}
                </RpgStaggerGrid>
              </div>
            )}

            {/* TAB 3: ACCESSORIES */}
            {studioSection === 'accessories' && (
              <div className="space-y-5">
                <div className="lq-card rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      Wearable Performance Accessories
                    </h2>
                    <p className="text-xs text-[#A3AFBF]">
                      Mix and match biometric watches, headphones, sport eyewear, and sweatbands.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateDraft({ accessoryIds: [] })}
                    className="lq-btn lq-btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>

                <RpgStaggerGrid className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {accessoryItems.map(item => {
                    const owned = item.starter || unlockedSet.has(item.id);
                    const isEquipped = draftHuman.accessoryIds.includes(item.id);
                    const rStyle = COSMETIC_RARITY_STYLE[item.rarity];
                    const price = item.priceGold || 100;
                    const canAfford = stats.gold >= price;

                    return (
                      <RpgStaggerItem key={item.id}>
                        <div
                          className={`${
                            isEquipped ? 'lq-card border-[#00E5FF]' : 'lq-card lq-card-interactive'
                          } rounded-2xl p-4 h-full flex flex-col justify-between gap-4`}
                        >
                          <div className="space-y-3">
                            <div
                              className="h-14 rounded-xl border border-[#F5F7FA]/10 flex items-center justify-between px-4"
                              style={{
                                background: `linear-gradient(135deg, ${item.primaryHex}, ${item.secondaryHex})`,
                              }}
                            >
                              <span
                                className="w-5 h-5 rounded-full border border-[#F5F7FA]/30"
                                style={{ backgroundColor: item.accentHex }}
                              />
                              <span className={`text-xs font-semibold ${rStyle.text}`}>
                                {item.rarity}
                              </span>
                            </div>
                            <div>
                              <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                                {item.name}
                              </h3>
                              <p className="text-xs text-[#A3AFBF] mt-1">{item.description}</p>
                            </div>
                          </div>

                          {owned ? (
                            <button
                              type="button"
                              onClick={() => handleEquipModernItem(item.id, 'accessory')}
                              className={`lq-btn w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                                isEquipped
                                  ? 'bg-[#A3FF12]/15 text-[#A3FF12] border border-[#A3FF12]/50'
                                  : 'lq-btn-primary font-bold'
                              }`}
                            >
                              <Check className={`w-3.5 h-3.5 ${isEquipped ? 'text-[#A3FF12]' : 'text-[#050609]'}`} />
                              {isEquipped ? 'Equipped (Click to Remove)' : 'Equip Accessory'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAfford || busyId === `unlock-${item.id}`}
                              onClick={() => void handleUnlockAndEquipGear(item.id, 'accessory')}
                              className={`lq-btn w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                                canAfford
                                  ? 'bg-[#FFB547] text-[#050609] hover:brightness-105'
                                  : 'bg-[#050609] border border-[#1C2935] text-[#687586] cursor-not-allowed'
                              }`}
                            >
                              {canAfford ? (
                                <Coins className="w-3.5 h-3.5 text-[#050609]" />
                              ) : (
                                <Lock className="w-3.5 h-3.5" />
                              )}
                              {busyId === `unlock-${item.id}`
                                ? 'Unlocking...'
                                : `Unlock · ${price} Gold`}
                            </button>
                          )}
                        </div>
                      </RpgStaggerItem>
                    );
                  })}
                </RpgStaggerGrid>
              </div>
            )}

            {/* TAB 4: PROFILE FRAMES, LOADOUTS & TITLES */}
            {studioSection === 'cosmetics' && (
              <div className="space-y-6">
                <div className="lq-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <FeatureTabBar
                    themeId="character"
                    layoutId="cosmetics-sub-pill"
                    ariaLabel="Profile cosmetic sub-sections"
                    activeId={cosmeticSubTab}
                    onSelect={id => setCosmeticSubTab(id)}
                    tabs={[
                      { id: 'vault', label: 'Frames & Auras', icon: Palette },
                      { id: 'loadouts', label: 'Loadouts', icon: Layers },
                      { id: 'titles', label: 'Title Vault', icon: Crown },
                    ]}
                  />
                  <span className="text-xs font-mono text-[#A3AFBF] tabular-nums">
                    {loadouts.length} / {maxLoadoutSlots} Loadouts
                  </span>
                </div>

                {cosmeticSubTab === 'vault' && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <FeatureTabBar
                        themeId="character"
                        layoutId="wardrobe-slot-pill"
                        ariaLabel="Cosmetic slots"
                        activeId={activeSlot}
                        onSelect={id => setActiveSlot(id)}
                        tabs={SLOT_TABS}
                      />

                      <button
                        type="button"
                        disabled={busyId === `unequip-${activeSlot}`}
                        onClick={() => void handleUnequipSlot(activeSlot)}
                        className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Reset {activeSlot}
                      </button>
                    </div>

                    <RpgStaggerGrid key={activeSlot} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {slotItems.map(item => {
                        const owned = unlockedSet.has(item.id);
                        const equippedId =
                          activeSlot === 'frame'
                            ? appearance.frameId
                            : activeSlot === 'banner'
                            ? appearance.bannerId
                            : activeSlot === 'aura'
                            ? appearance.auraId
                            : activeSlot === 'outfit'
                            ? appearance.outfitId
                            : activeSlot === 'hairstyle'
                            ? appearance.hairstyleId
                            : appearance.colorId;
                        const isEquipped = equippedId === item.id;
                        const rStyle = COSMETIC_RARITY_STYLE[item.rarity];

                        return (
                          <RpgStaggerItem key={item.id}>
                            <div
                              className={`${
                                isEquipped ? 'lq-card border-[#00E5FF]/55' : 'lq-card lq-card-interactive'
                              } rounded-2xl p-4 h-full flex flex-col justify-between gap-4`}
                            >
                              <div className="space-y-3">
                                <div
                                  className="h-14 rounded-xl border border-[#F5F7FA]/10 flex items-center justify-between px-4"
                                  style={{
                                    background: `linear-gradient(135deg, ${item.primaryHex}, ${item.secondaryHex})`,
                                  }}
                                >
                                  <span
                                    className="w-5 h-5 rounded-full border border-[#F5F7FA]/30"
                                    style={{ backgroundColor: item.accentHex }}
                                  />
                                  <span className={`text-xs font-semibold ${rStyle.text}`}>
                                    {item.rarity}
                                  </span>
                                </div>

                                <div>
                                  <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                                    {item.name}
                                  </h3>
                                  <p className="text-xs text-[#A3AFBF] mt-1 leading-relaxed">
                                    {item.description}
                                  </p>
                                  <p className="text-[11px] text-[#00E5FF] mt-2">
                                    Source: {item.unlockSource}
                                  </p>
                                </div>
                              </div>

                              {owned ? (
                                <button
                                  type="button"
                                  disabled={isEquipped || busyId === item.id}
                                  onClick={() => void handleEquipCosmetic(item.id)}
                                  className={`lq-btn w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                                    isEquipped
                                      ? 'bg-[#A3FF12]/15 text-[#A3FF12] border border-[#A3FF12]/50 cursor-default'
                                      : 'lq-btn-primary font-bold'
                                  }`}
                                >
                                  <Check className={`w-3.5 h-3.5 ${isEquipped ? 'text-[#A3FF12]' : 'text-[#050609]'}`} />
                                  {isEquipped ? 'Equipped' : 'Equip Cosmetic'}
                                </button>
                              ) : (
                                <div className="w-full py-2 px-3 rounded-xl bg-[#050609] border border-[#1C2935] text-xs text-[#687586] flex items-center justify-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5" />
                                  Locked
                                </div>
                              )}
                            </div>
                          </RpgStaggerItem>
                        );
                      })}
                    </RpgStaggerGrid>

                    {/* Collection Milestones */}
                    <RpgScrollReveal className="lq-card rounded-2xl p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#00E5FF]" />
                          Cosmetic Collection Milestones
                        </h3>
                        <span className="text-xs font-mono text-[#A3AFBF] tabular-nums">
                          {cosmeticsState?.unlockedIds?.length || 0} Cosmetics Owned
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {COSMETIC_MILESTONES.map(ms => {
                          const claimed = cosmeticsState?.claimedMilestoneIds?.includes(ms.id);
                          const ready =
                            (cosmeticsState?.unlockedIds?.length || 0) >= ms.requiredUnlocked && !claimed;
                          return (
                            <div
                              key={ms.id}
                              className="lq-surface rounded-xl p-4 flex flex-col justify-between gap-3"
                            >
                              <div>
                                <p className="text-xs text-[#00E5FF] font-semibold tabular-nums">
                                  {ms.requiredUnlocked}+ Cosmetics
                                </p>
                                <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] mt-0.5">
                                  {ms.title}
                                </h4>
                                <p className="text-xs text-[#A3AFBF] mt-1">{ms.rewardLabel}</p>
                              </div>
                              <button
                                type="button"
                                disabled={!ready || busyId === ms.id}
                                onClick={() => void handleClaimMilestone(ms.id)}
                                className={`lq-btn py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                                  claimed
                                    ? 'bg-[#A3FF12]/15 text-[#A3FF12] border border-[#A3FF12]/45'
                                    : ready
                                    ? 'bg-[#FFB547] text-[#050609] hover:brightness-105 font-bold'
                                    : 'lq-btn-secondary opacity-50'
                                }`}
                              >
                                {claimed ? 'Claimed' : ready ? 'Claim Reward' : 'In Progress'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </RpgScrollReveal>
                  </div>
                )}

                {cosmeticSubTab === 'loadouts' && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                          Saved Cosmetic Loadouts
                        </h3>
                        <p className="text-xs text-[#A3AFBF]">
                          Save 3D appearance, profile titles, and badges as instant presets.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={beginNewLoadout}
                        className="lq-btn lq-btn-primary px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#050609]" />
                        New Preset
                      </button>
                    </div>

                    {loadouts.length === 0 ? (
                      <div className="lq-surface rounded-2xl p-6 text-center text-xs text-[#A3AFBF]">
                        No saved loadouts yet. Save your current 3D look below.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {loadouts.map(preset => {
                          const isDefaultActive = cosmeticsState?.activeLoadoutId === preset.id;
                          const isCompActive = cosmeticsState?.competitionLoadoutId === preset.id;
                          const titleName = preset.titleId
                            ? PLAYER_TITLES_CATALOG.find(t => t.id === preset.titleId)?.name
                            : 'No Primary Title';

                          return (
                            <div
                              key={preset.id}
                              className="lq-card lq-card-interactive rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <Character2DAvatar
                                  heroId={selectedHeroId}
                                  characterClass={user?.characterClass}
                                  appearance={preset.appearance}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] truncate">
                                    {preset.name}
                                  </h4>
                                  <div className="text-[11px] text-[#A3AFBF] flex flex-wrap items-center gap-1.5 mt-0.5">
                                    <span>
                                      {preset.context === 'competition'
                                        ? 'Competition Context'
                                        : 'Profile Default'}
                                    </span>
                                    <span aria-hidden="true" className="text-[#687586]">·</span>
                                    <span>{titleName}</span>
                                    <span aria-hidden="true" className="text-[#687586]">·</span>
                                    <span className="tabular-nums">{preset.badgeIds.length} Badges</span>
                                  </div>
                                  {(isDefaultActive || isCompActive) && (
                                    <p className="text-[11px] text-[#A3FF12] font-semibold mt-1">
                                      {[
                                        isDefaultActive && 'Active Default',
                                        isCompActive && 'Active Competition',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={busyId === `eq-${preset.id}`}
                                  onClick={() => void handleEquipLoadout(preset.id, 'default')}
                                  className="lq-btn lq-btn-primary px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                  Equip Profile
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === `eq-${preset.id}`}
                                  onClick={() => void handleEquipLoadout(preset.id, 'competition')}
                                  className="lq-btn px-2.5 py-1.5 rounded-lg bg-[#0B1018] hover:bg-[#111A24] border border-[#00E5FF]/55 text-[#00E5FF] text-xs font-semibold cursor-pointer"
                                >
                                  Bind Arena
                                </button>
                                <button
                                  type="button"
                                  onClick={() => loadPresetForEdit(preset)}
                                  className="lq-btn lq-btn-secondary px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void duplicateLoadout(preset.id)}
                                  aria-label={`Duplicate ${preset.name}`}
                                  className="lq-btn lq-btn-secondary p-1.5 rounded-lg text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteLoadout(preset.id)}
                                  aria-label={`Delete ${preset.name}`}
                                  className="lq-btn p-1.5 rounded-lg bg-[#0B1018] hover:bg-[#FF5263]/15 border border-[#1C2935] hover:border-[#FF5263]/50 text-[#FF5263] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form onSubmit={handleSaveLoadout} className="lq-card rounded-2xl p-5 space-y-4">
                      <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                        {editingLoadoutId
                          ? 'Update Loadout Preset'
                          : 'Save Current 3D Look as Loadout'}
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs text-[#A3AFBF] mb-1">Loadout Name</label>
                          <input
                            type="text"
                            required
                            maxLength={40}
                            value={loadoutName}
                            onChange={e => setLoadoutName(e.target.value)}
                            placeholder="e.g. Night Sprint Kit"
                            className="lq-input w-full px-3 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-[#A3AFBF] mb-1">Target Context</label>
                          <select
                            value={loadoutContext}
                            onChange={e =>
                              setLoadoutContext(e.target.value as 'default' | 'competition')
                            }
                            className="lq-input w-full px-3 py-2 text-xs"
                          >
                            <option value="default">Profile Default</option>
                            <option value="competition">Battle &amp; Tournament Arena</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs text-[#A3AFBF] mb-1">Primary Title</label>
                          <select
                            value={loadoutPrimaryTitle || ''}
                            onChange={e => setLoadoutPrimaryTitle(e.target.value || null)}
                            className="lq-input w-full px-3 py-2 text-xs"
                          >
                            <option value="">None</option>
                            {PLAYER_TITLES_CATALOG.filter(t => unlockedTitleSet.has(t.id)).map(t => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.rarity})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs text-[#A3AFBF] mb-1">
                            Secondary Title (Optional)
                          </label>
                          <select
                            value={loadoutSecondaryTitle || ''}
                            onChange={e => setLoadoutSecondaryTitle(e.target.value || null)}
                            className="lq-input w-full px-3 py-2 text-xs"
                          >
                            <option value="">None</option>
                            {PLAYER_TITLES_CATALOG.filter(t => unlockedTitleSet.has(t.id)).map(t => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.rarity})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs text-[#A3AFBF] mb-1.5">
                          Featured Badges ({loadoutBadges.length}/4)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {unlockedBadgeList.length === 0 ? (
                            <span className="text-xs text-[#687586]">
                              Unlock badges to attach them here.
                            </span>
                          ) : (
                            unlockedBadgeList.map(badge => {
                              const selected = loadoutBadges.includes(badge.id);
                              return (
                                <button
                                  key={badge.id}
                                  type="button"
                                  onClick={() => {
                                    if (selected) {
                                      setLoadoutBadges(prev =>
                                        prev.filter(id => id !== badge.id)
                                      );
                                    } else if (loadoutBadges.length < 4) {
                                      setLoadoutBadges(prev => [...prev, badge.id]);
                                    }
                                  }}
                                  className={`lq-btn px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer ${
                                    selected
                                      ? 'bg-[#00E5FF]/15 border-[#00E5FF]/60 text-[#00E5FF]'
                                      : 'lq-btn-secondary text-[#A3AFBF]'
                                  }`}
                                >
                                  {badge.name}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busyId === 'save-loadout'}
                        className="lq-btn lq-btn-primary w-full py-2.5 px-4 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        {editingLoadoutId ? 'Save Changes' : 'Save Loadout'}
                      </button>
                    </form>
                  </div>
                )}

                {cosmeticSubTab === 'titles' && (
                  <div className="space-y-4">
                    <div className="lq-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                          Player Title Collection ({unlockedTitleSet.size} /{' '}
                          {PLAYER_TITLES_CATALOG.length})
                        </h3>
                        <p className="text-xs text-[#A3AFBF] mt-0.5">
                          Equip Primary and Secondary Titles across your Profile, Leaderboard, and Battle Arena.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleTitleSlotSelect('primary', null)}
                          className="lq-btn lq-btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          Clear Primary
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTitleSlotSelect('secondary', null)}
                          className="lq-btn lq-btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          Clear Secondary
                        </button>
                      </div>
                    </div>

                    <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {PLAYER_TITLES_CATALOG.map(title => {
                        const unlocked = unlockedTitleSet.has(title.id);
                        const isPrimary = identityState?.equippedTitleId === title.id;
                        const isSecondary = identityState?.equippedSecondaryTitleId === title.id;
                        const style = IDENTITY_RARITY_STYLE[title.rarity];

                        return (
                          <RpgStaggerItem key={title.id}>
                            <div
                              className={`${
                                isPrimary || isSecondary
                                  ? 'lq-card border-[#FFB547]/50'
                                  : 'lq-card lq-card-interactive'
                              } rounded-2xl p-4 h-full flex flex-col justify-between gap-3`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                                  <span className={`font-semibold ${style.text}`}>{title.rarity}</span>
                                  <span className="text-[#A3AFBF] capitalize">{title.category}</span>
                                </div>
                                <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-1.5">
                                  <Award className="w-3.5 h-3.5 text-[#FFB547] shrink-0" />
                                  {title.name}
                                </h4>
                                <p className="text-xs text-[#A3AFBF] mt-1 leading-relaxed">
                                  {title.description}
                                </p>
                                <p className="text-[11px] text-[#00E5FF] mt-2">
                                  Unlock: {title.unlockRequirement}
                                  {title.limitedEdition ? ' · Limited Edition' : ''}
                                </p>
                              </div>

                              {unlocked ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isPrimary || busyId === `title-primary-${title.id}`}
                                    onClick={() => void handleTitleSlotSelect('primary', title.id)}
                                    className={`lq-btn flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                      isPrimary ? 'lq-btn-primary' : 'lq-btn-secondary'
                                    }`}
                                  >
                                    {isPrimary ? 'Primary Equipped' : 'Set Primary'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSecondary || busyId === `title-secondary-${title.id}`}
                                    onClick={() =>
                                      void handleTitleSlotSelect('secondary', title.id)
                                    }
                                    className={`lq-btn flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                      isSecondary
                                        ? 'bg-[#FFB547] text-[#050609] font-bold'
                                        : 'lq-btn-secondary text-[#00E5FF]'
                                    }`}
                                  >
                                    {isSecondary ? 'Secondary Equipped' : 'Set Secondary'}
                                  </button>
                                </div>
                              ) : (
                                <div className="py-1.5 px-3 rounded-lg bg-[#050609] border border-[#1C2935] text-xs text-[#687586] flex items-center justify-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5" />
                                  Locked
                                </div>
                              )}
                            </div>
                          </RpgStaggerItem>
                        );
                      })}
                    </RpgStaggerGrid>
                  </div>
                )}
              </div>
            )}
          </RpgSubTabTransition>
        </div>
      </div>
    </div>
  );
};
