import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Flame,
  Lock,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  aetheriaForegroundTerraceImg,
  bossVoidStalkerImg,
  heroAetheriaWorldImg,
  weeklyBossTitanImg,
} from '../../assets/images';
import {
  DUNGEON_DIFFICULTY_CONFIGS,
  MAX_DAILY_DUNGEON_COMPLETIONS,
  SHADOW_ARMORS,
  SHADOW_WEAPONS,
  getBossSpecForDungeonLevel,
  isArmorUnlockedForProgress,
  isWeaponUnlockedForProgress,
} from '../../data/shadowDungeonData';
import type { DungeonBossSpec, DungeonDifficultyTier } from '../../types/game';
import { formatDungeonHp } from '../../utils/numberFormat';
import { ShadowCombatArena } from '../Combat/ShadowDungeon/ShadowCombatArena';
import { buildPlayerCombatProfile } from '../Combat/ShadowDungeon/fitnessEquipmentBridge';
import { WeeklyBossRaidPanel } from './WeeklyBossRaidPanel';
import { FeatureBanner, FeatureTabBar } from '../Theme/FeatureThemePrimitives';
import { RpgSubTabTransition } from '../Motion/RpgMotionPrimitives';

const BOSS_ARTWORK_MAP: Record<DungeonBossSpec['artworkKey'], string> = {
  void_stalker: bossVoidStalkerImg,
  mountain_titan: aetheriaForegroundTerraceImg,
  abyssal_hydra: weeklyBossTitanImg,
  dune_sovereign: bossVoidStalkerImg,
  void_sovereign: heroAetheriaWorldImg,
};

const RARITY_ACCENT: Record<string, string> = {
  Common: 'text-[#A3AFBF] border-[#1C2935]',
  Rare: 'text-[#00E5FF] border-[#00E5FF]/35',
  Epic: 'text-[#00E5FF] border-[#00E5FF]/40',
  Legendary: 'text-[#FFB547] border-[#FFB547]/45',
  Mythic: 'text-[#FF5263] border-[#FF5263]/45',
  Eternal: 'text-[#FF3CAC] border-[#FF3CAC]/50',
};

export const BossBattleView: React.FC = () => {
  const {
    user,
    stats,
    selectedHeroId,
    rpgAttributes,
    skillTreeState,
    activeBuffs,
    cosmeticsState,
    dungeonState,
    dungeonLoading,
    refreshDungeonState,
    equipDungeonLoadout,
    startDungeonBattle,
    saveDungeonProgress,
    clearDungeonRoom,
    failDungeonEncounter,
    resetDungeonBattle,
    toggleSound,
    setActiveTab,
  } = useGame();

  const [mode, setMode] = useState<'dungeons' | 'weekly'>('dungeons');
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DungeonDifficultyTier>('normal');
  const [armoryOpen, setArmoryOpen] = useState<boolean>(false);
  const [showRoadmap, setShowRoadmap] = useState<boolean>(false);
  const [equipBusyId, setEquipBusyId] = useState<string | null>(null);
  const [arenaError, setArenaError] = useState<string | null>(null);

  useEffect(() => {
    void refreshDungeonState();
  }, [user?.id]);

  useEffect(() => {
    if (dungeonState?.dungeonLevel) {
      setSelectedLevel(dungeonState.activeEncounter?.level || dungeonState.dungeonLevel);
    }
    const syncedTier = dungeonState?.activeEncounter?.difficultyTier || dungeonState?.difficultyTier;
    if (syncedTier) {
      setSelectedDifficulty(syncedTier);
    }
  }, [
    dungeonState?.dungeonLevel,
    dungeonState?.activeEncounter?.level,
    dungeonState?.activeEncounter?.difficultyTier,
    dungeonState?.difficultyTier,
  ]);

  const frontierLevel = dungeonState?.dungeonLevel ?? 1;
  const highestCleared = dungeonState?.highestClearedLevel ?? 0;
  const maxSelectableLevel = dungeonState?.maxSelectableLevel ?? 1;
  const totalWins = dungeonState?.totalWins ?? 0;
  const dailyCompletionsToday = dungeonState?.dailyCompletionsToday ?? 0;
  const dailyCompletionLimit = dungeonState?.dailyCompletionLimit ?? MAX_DAILY_DUNGEON_COMPLETIONS;
  const dailyRemaining = dungeonState?.dailyRemaining ?? Math.max(0, dailyCompletionLimit - dailyCompletionsToday);
  const verifiedPlayerStrength = dungeonState?.playerStrength ?? rpgAttributes.strength;
  const activeEnc = dungeonState?.activeEncounter ?? null;
  const bossSpec = dungeonState?.bossSpec;
  const bossTiers = dungeonState?.bossTiers ?? [];

  const equippedWeaponId =
    activeEnc?.equippedWeaponId || dungeonState?.equippedWeaponId || 'shadow_gauntlets';
  const equippedArmorId =
    activeEnc?.equippedArmorId || dungeonState?.equippedArmorId || 'initiate_shroud';

  const unlockedWeaponIds = useMemo(() => {
    if (dungeonState?.unlockedWeaponIds?.length) {
      return new Set(dungeonState.unlockedWeaponIds);
    }
    return new Set(
      SHADOW_WEAPONS.filter(w => isWeaponUnlockedForProgress(w.id, highestCleared)).map(w => w.id)
    );
  }, [dungeonState?.unlockedWeaponIds, highestCleared]);

  const unlockedArmorIds = useMemo(() => {
    if (dungeonState?.unlockedArmorIds?.length) {
      return new Set(dungeonState.unlockedArmorIds);
    }
    return new Set(
      SHADOW_ARMORS.filter(a => isArmorUnlockedForProgress(a.id, highestCleared)).map(a => a.id)
    );
  }, [dungeonState?.unlockedArmorIds, highestCleared]);

  const displayLevel = activeEnc?.level ?? selectedLevel ?? frontierLevel;
  const currentTierIdx = Math.floor((displayLevel - 1) / 10);
  const tierStart = currentTierIdx * 10 + 1;
  const tierEnd = tierStart + 9;
  const stageInTier = ((displayLevel - 1) % 10) + 1;

  const previewBossSpec = useMemo(
    () => getBossSpecForDungeonLevel(selectedLevel, selectedDifficulty),
    [selectedLevel, selectedDifficulty]
  );
  const tierTemplate =
    bossTiers[currentTierIdx % Math.max(1, bossTiers.length)] ||
    (bossSpec
      ? {
          tierNumber: bossSpec.tierNumber,
          levelStart: bossSpec.tierStart,
          levelEnd: bossSpec.tierEnd,
          bossName: bossSpec.bossName,
          bossTitle: bossSpec.bossTitle,
          realmName: bossSpec.realmName,
          artworkKey: bossSpec.artworkKey,
          difficulty: bossSpec.difficulty,
        }
      : {
          tierNumber: previewBossSpec.tierNumber,
          levelStart: previewBossSpec.tierStart,
          levelEnd: previewBossSpec.tierEnd,
          bossName: previewBossSpec.template.bossName,
          bossTitle: previewBossSpec.template.bossTitle,
          realmName: previewBossSpec.template.realmName,
          artworkKey: previewBossSpec.template.artworkKey,
          difficulty: previewBossSpec.template.difficulty,
        });

  const combatProfile = useMemo(
    () =>
      buildPlayerCombatProfile({
        heroId: selectedHeroId,
        heroLevel: stats.level,
        dungeonLevel: displayLevel,
        rpgAttributes,
        skillTreeState,
        activeBuffs,
        appearance: cosmeticsState?.appearance,
        equippedWeaponId,
        equippedArmorId,
        serverMaxHp: activeEnc?.playerMaxHp,
      }),
    [
      selectedHeroId,
      stats.level,
      displayLevel,
      rpgAttributes,
      skillTreeState,
      activeBuffs,
      cosmeticsState?.appearance,
      equippedWeaponId,
      equippedArmorId,
      activeEnc?.playerMaxHp,
    ]
  );

  const handleStartEncounter = async (levelToEnter: number, difficultyOverride?: DungeonDifficultyTier) => {
    setArenaError(null);
    const res = await startDungeonBattle(levelToEnter, difficultyOverride || selectedDifficulty);
    if (!res.success) {
      setArenaError(res.error || 'Could not enter Shadow Dungeon floor.');
    }
  };

  const handleEquipLoadout = async (params: { weaponId?: string; armorId?: string }) => {
    const key = params.weaponId || params.armorId || '';
    setArenaError(null);
    setEquipBusyId(key);
    try {
      const res = await equipDungeonLoadout(params);
      if (!res.success) {
        setArenaError(res.error || 'Could not equip shadow gear.');
      }
    } finally {
      setEquipBusyId(null);
    }
  };

  const activeBossArt =
    BOSS_ARTWORK_MAP[activeEnc?.artworkKey || previewBossSpec.template.artworkKey] ||
    bossVoidStalkerImg;

  const showActiveArena = Boolean(activeEnc && activeEnc.rooms?.length > 0);

  return (
    <div className="lq-dungeons-view space-y-6 pb-8">
      <FeatureBanner themeId="boss-battles">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#A78BFA]">
              Real-Time 2D Shadow Combat · Multi-Room Gauntlet
            </span>
            <h1 className="mt-1 font-['Space_Grotesk'] text-2xl font-black tracking-tight text-[#F8FAFC] sm:text-3xl">
              SHADOW DUNGEONS
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-right font-mono text-xs tabular-nums">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Frontier</div>
              <div className="text-lg font-black text-[#A78BFA]">Lv. {frontierLevel}</div>
            </div>
            <div className="h-7 w-px bg-[#222B3B]" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Cleared</div>
              <div className="text-lg font-black text-[#F8FAFC]">{highestCleared}</div>
            </div>
            <div className="h-7 w-px bg-[#222B3B]" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Victories</div>
              <div className="text-lg font-black text-[#FBBF24]">{totalWins}</div>
            </div>
            <div className="h-7 w-px bg-[#222B3B]" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Daily Clears</div>
              <div className={`text-lg font-black ${dailyRemaining <= 0 ? 'text-[#EF4444]' : 'text-[#22D3EE]'}`}>
                {dailyCompletionsToday} / {dailyCompletionLimit}
              </div>
            </div>
            <div className="h-7 w-px bg-[#222B3B]" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Verified STR</div>
              <div className="text-lg font-black text-[#34D399]">{verifiedPlayerStrength}</div>
            </div>
          </div>
        </div>
      </FeatureBanner>

      <FeatureTabBar
        themeId="boss-battles"
        layoutId="dungeons-mode-tab"
        activeId={mode}
        onSelect={setMode}
        tabs={[
          { id: 'dungeons', label: 'Shadow Dungeons', icon: Swords },
          { id: 'weekly', label: 'Weekly Raid Boss', icon: Trophy },
        ]}
        className="w-fit"
      />

      <RpgSubTabTransition tabKey={mode}>
        {mode === 'weekly' ? (
          <WeeklyBossRaidPanel />
        ) : (
          <div className="space-y-6">
            {/* Floor Tier Progression & Quick Launch Header */}
            <div className="rounded-2xl border border-[#222B3B] bg-[#131926] p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-4 border-b border-[#222B3B] pb-4 md:flex-row md:items-center">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#A78BFA]">
                    <Flame className="h-3.5 w-3.5 text-[#FBBF24]" />
                    <span>
                      Tier {currentTierIdx + 1} · Floors {tierStart}–{tierEnd}
                    </span>
                    <span className="text-[#64748B]">·</span>
                    <span className="text-[#FBBF24]">{tierTemplate.difficulty}</span>
                  </div>
                  <h2 className="mt-1 font-['Space_Grotesk'] text-xl font-black tracking-tight text-[#F8FAFC]">
                    {activeEnc?.bossName || previewBossSpec.template.bossName}
                  </h2>
                  <p className="text-xs text-[#CBD5E1]">
                    {previewBossSpec.template.bossTitle} — {previewBossSpec.template.realmName} ·{' '}
                    {tierEnd >= 100
                      ? 'Final 10th Boss Tier (Floors 91–100) — Sovereign unleashes Phase 2 Enrage at 50% HP.'
                      : `3 chambers per floor · Next Boss Tier unlocks at Floor ${tierEnd + 1}.`}
                  </p>
                </div>

                {/* Floor Selector, Loadout Toggle & Quick Launch */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setArmoryOpen(v => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      armoryOpen
                        ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FBBF24]'
                        : 'border-[#222B3B] bg-[#0D111A] text-[#CBD5E1] hover:border-[#8B5CF6]/55 hover:text-[#F8FAFC]'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5 text-[#FBBF24]" />
                    <span>{armoryOpen ? 'Hide Shadow Armory' : 'Shadow Armory'}</span>
                  </button>

                  <label className="text-xs font-medium text-[#CBD5E1]" htmlFor="dungeon-floor-select">
                    Floor
                  </label>
                  <select
                    id="dungeon-floor-select"
                    value={selectedLevel}
                    onChange={e => setSelectedLevel(Number(e.target.value))}
                    className="rounded-lg border border-[#222B3B] bg-[#0D111A] px-3 py-1.5 font-mono text-xs font-bold text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                  >
                    {Array.from({ length: maxSelectableLevel }, (_, i) => i + 1).map(lv => (
                      <option key={lv} value={lv}>
                        Floor {lv} {lv <= highestCleared ? '(Cleared)' : '(Frontier)'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={
                      dungeonLoading ||
                      dailyRemaining <= 0 ||
                      verifiedPlayerStrength < previewBossSpec.requiredStrength
                    }
                    onClick={() => void handleStartEncounter(selectedLevel)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#8B5CF6] to-[#A855F7] px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-[#8B5CF6]/25 transition hover:brightness-110 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    {dailyRemaining <= 0
                      ? 'Daily Limit Reached'
                      : verifiedPlayerStrength < previewBossSpec.requiredStrength
                      ? `Needs ${previewBossSpec.requiredStrength} STR`
                      : activeEnc && activeEnc.status === 'active'
                      ? `Restart Floor ${selectedLevel}`
                      : `Enter Floor ${selectedLevel}`}
                  </button>
                </div>
              </div>

              {/* Difficulty Tier Selection + 10-Stage Progress Pip Rail */}
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1C2935] bg-[#0B1018] px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-[#687586]">
                      Combat Difficulty:
                    </span>
                    {(['normal', 'hard', 'nightmare', 'hell'] as DungeonDifficultyTier[]).map(tierKey => {
                      const cfg = DUNGEON_DIFFICULTY_CONFIGS[tierKey];
                      const active = selectedDifficulty === tierKey;
                      return (
                        <button
                          key={tierKey}
                          type="button"
                          onClick={() => setSelectedDifficulty(tierKey)}
                          className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold transition cursor-pointer ${
                            active
                              ? 'text-[#F5F7FA] shadow-sm'
                              : 'border-[#1C2935] bg-[#0B1018] text-[#687586] hover:border-[#00E5FF]/35 hover:text-[#A3AFBF]'
                          }`}
                          style={
                            active
                              ? {
                                  borderColor: cfg.accentHex,
                                  backgroundColor: `${cfg.accentHex}24`,
                                  color: cfg.accentHex,
                                }
                              : undefined
                          }
                        >
                          {cfg.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] text-[#A3AFBF]">
                    {DUNGEON_DIFFICULTY_CONFIGS[selectedDifficulty].tagline}
                  </span>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-[11px] text-[#A3AFBF]">
                    <span>
                      Boss Tier Progress: Stage <strong className="text-[#F5F7FA]">{stageInTier}</strong> / 10
                    </span>
                    <span className="font-mono text-[#A78BFA]">
                      {tierEnd >= 100 && 10 - stageInTier === 0
                        ? 'Floor 100 Final Sovereign Chamber'
                        : 10 - stageInTier === 0
                        ? 'Boss Ascends Next Floor'
                        : `${10 - stageInTier} more floor${10 - stageInTier === 1 ? '' : 's'} until next boss`}
                    </span>
                  </div>
                  <div className="grid grid-cols-10 gap-1.5">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const lv = tierStart + idx;
                      const cleared = lv <= highestCleared;
                      const unlocked = lv <= maxSelectableLevel;
                      const current = lv === displayLevel;
                      return (
                        <button
                          key={lv}
                          type="button"
                          disabled={!unlocked || dungeonLoading}
                          onClick={() => {
                            setSelectedLevel(lv);
                            void handleStartEncounter(lv);
                          }}
                          className={`flex h-8 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums transition ${
                            current
                              ? 'border border-[#00E5FF] bg-[#00E5FF]/20 text-[#F5F7FA] shadow-[0_0_12px_rgba(0,229,255,0.22)] cursor-pointer'
                              : cleared
                              ? 'border border-[#A3FF12]/40 bg-[#A3FF12]/15 text-[#A3FF12] hover:bg-[#A3FF12]/25 cursor-pointer'
                              : unlocked
                              ? 'border border-[#FFB547]/40 bg-[#FFB547]/15 text-[#FFB547] hover:bg-[#FFB547]/25 cursor-pointer'
                              : 'cursor-not-allowed border border-[#1C2935] bg-[#0B1018] text-[#687586]'
                          }`}
                          title={`Dungeon Floor ${lv}`}
                        >
                          {unlocked ? lv : <Lock className="h-3 w-3" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {arenaError && (
              <div className="rounded-xl border border-[#FF5263]/40 bg-[#FF5263]/10 px-4 py-2.5 text-xs font-medium text-[#FF5263]">
                {arenaError}
              </div>
            )}

            {/* Shadow Armory Loadout Drawer */}
            {armoryOpen && (
              <div className="rounded-2xl border border-[#FFB547]/30 bg-[#0B1018] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C2935] pb-3">
                  <div>
                    <h3 className="font-['Space_Grotesk'] text-lg font-black text-[#F5F7FA]">
                      SHADOW ARMORY &amp; LOADOUT
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-[#A3AFBF]">
                    <span>Light: <strong className="text-[#00E5FF]">{combatProfile.baseLightDamage}</strong></span>
                    <span>Heavy: <strong className="text-[#FFB547]">{combatProfile.baseHeavyDamage}</strong></span>
                    <span>Special: <strong className="text-[#FF3CAC]">{combatProfile.baseSpecialDamage}</strong></span>
                    <span>Armor: <strong className="text-[#A3FF12]">{Math.round(combatProfile.defenseMitigation * 100)}%</strong></span>
                  </div>
                </div>

                {/* Weapons Grid */}
                <div>
                  <div className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-[#00E5FF]">
                    Shadow Weapons ({SHADOW_WEAPONS.filter(w => unlockedWeaponIds.has(w.id)).length}/{SHADOW_WEAPONS.length} Unlocked)
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {SHADOW_WEAPONS.map(w => {
                      const unlocked = unlockedWeaponIds.has(w.id);
                      const equipped = equippedWeaponId === w.id;
                      const rarityClass = RARITY_ACCENT[w.rarity] || RARITY_ACCENT.Common;
                      return (
                        <div
                          key={w.id}
                          className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                            equipped
                              ? 'border-[#FFB547]/65 bg-[#FFB547]/10'
                              : unlocked
                              ? 'border-[#1C2935] bg-[#111A24] hover:border-[#00E5FF]/40'
                              : 'border-[#1C2935] bg-[#050609] opacity-60'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-[#F5F7FA]">{w.name}</div>
                                <div className={`text-[10px] font-mono font-bold uppercase ${rarityClass.split(' ')[0]}`}>
                                  {w.rarity} · {w.comboMax}-Hit Chain
                                </div>
                              </div>
                              {equipped ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#FFB547]/50 bg-[#FFB547]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FFB547]">
                                  <Check className="h-3 w-3" /> Equipped
                                </span>
                              ) : !unlocked ? (
                                <Lock className="h-3.5 w-3.5 text-[#687586] shrink-0" />
                              ) : null}
                            </div>
                            <p className="mt-1.5 text-xs text-[#A3AFBF]">{w.description}</p>
                            <div className="mt-2 rounded-lg border border-[#1C2935] bg-[#050609] px-2.5 py-1.5 text-[11px]">
                              <span className="font-semibold text-[#00E5FF]">{w.specialName}:</span>{' '}
                              <span className="text-[#A3AFBF]">{w.specialDesc}</span>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[#1C2935]">
                            <div className="font-mono text-[10px] text-[#687586] tabular-nums">
                              DMG {Math.round(w.damageMult * 100)}% · SPD {Math.round(w.speedMult * 100)}% · Reach {w.reachPx}px
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                disabled={equipped || equipBusyId === w.id}
                                onClick={() => void handleEquipLoadout({ weaponId: w.id })}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                  equipped
                                    ? 'bg-[#FFB547]/20 text-[#FFB547] cursor-default'
                                    : 'bg-[#00E5FF] text-[#050609] hover:brightness-110 cursor-pointer'
                                }`}
                              >
                                {equipped ? 'Active' : equipBusyId === w.id ? 'Equipping...' : 'Equip'}
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono text-[#687586]">
                                {w.unlockRequirementText}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Armors Grid */}
                <div>
                  <div className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-[#FFB547]">
                    Shadow Armor ({SHADOW_ARMORS.filter(a => unlockedArmorIds.has(a.id)).length}/{SHADOW_ARMORS.length} Unlocked)
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                    {SHADOW_ARMORS.map(a => {
                      const unlocked = unlockedArmorIds.has(a.id);
                      const equipped = equippedArmorId === a.id;
                      const rarityClass = RARITY_ACCENT[a.rarity] || RARITY_ACCENT.Common;
                      return (
                        <div
                          key={a.id}
                          className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                            equipped
                              ? 'border-[#FFB547]/65 bg-[#FFB547]/10'
                              : unlocked
                              ? 'border-[#1C2935] bg-[#111A24] hover:border-[#00E5FF]/40'
                              : 'border-[#1C2935] bg-[#050609] opacity-60'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-[#F5F7FA]">{a.name}</div>
                                <div className={`text-[10px] font-mono font-bold uppercase ${rarityClass.split(' ')[0]}`}>
                                  {a.rarity}
                                </div>
                              </div>
                              {!unlocked && <Lock className="h-3.5 w-3.5 text-[#687586] shrink-0" />}
                            </div>
                            <p className="mt-1.5 text-xs text-[#A3AFBF]">{a.description}</p>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[#1C2935]">
                            <div className="font-mono text-[10px] text-[#687586] tabular-nums">
                              +{a.defenseBonusPct}% DEF · +{a.staminaRegenBonusPct}% Stam
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                disabled={equipped || equipBusyId === a.id}
                                onClick={() => void handleEquipLoadout({ armorId: a.id })}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                  equipped
                                    ? 'bg-[#FFB547]/20 text-[#FFB547] cursor-default'
                                    : 'bg-[#00E5FF] text-[#050609] hover:brightness-110 cursor-pointer'
                                }`}
                              >
                                {equipped ? 'Active' : equipBusyId === a.id ? 'Equipping...' : 'Equip'}
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono text-[#687586]">
                                {a.unlockRequirementText}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Main Real-Time 2D Shadow Combat Arena OR Pre-Battle Launch Hero */}
            {showActiveArena && activeEnc ? (
              <ShadowCombatArena
                encounter={activeEnc}
                playerName={user?.characterName || user?.username || 'Champion'}
                profile={combatProfile}
                soundEnabled={stats.soundEnabled}
                onToggleSound={toggleSound}
                onSaveProgress={saveDungeonProgress}
                onRoomClear={clearDungeonRoom}
                onEncounterDefeat={failDungeonEncounter}
                onAdvanceNextFloor={nextLv => {
                  setSelectedLevel(nextLv);
                  void handleStartEncounter(nextLv);
                }}
                onRetryFloor={lv => {
                  void handleStartEncounter(lv);
                }}
                onExitArena={() => {
                  void resetDungeonBattle();
                }}
              />
            ) : (
              <div className="relative overflow-hidden rounded-2xl border border-[#1C2935] bg-gradient-to-br from-[#111A24] via-[#0B1018] to-[#050609] p-6 sm:p-8">
                <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[1fr_auto]">
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-widest text-[#00E5FF]">
                      <Sparkles className="h-3.5 w-3.5 text-[#FFB547]" />
                      <span>
                        Floor {selectedLevel} Ready · Tier {previewBossSpec.tierNumber} ({previewBossSpec.template.realmName})
                      </span>
                    </div>

                    <div>
                      <h3 className="font-['Space_Grotesk'] text-2xl font-black tracking-tight text-[#F5F7FA] sm:text-3xl">
                        Conquer {previewBossSpec.template.bossName}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-[#A3AFBF]">
                        {previewBossSpec.template.bossTitle} · {previewBossSpec.template.realmName}
                      </p>
                    </div>

                    {/* 3-Chamber Gauntlet Route Preview */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C2935] bg-[#0B1018] px-3 py-1.5 font-mono text-[11px] text-[#F5F7FA]">
                        <Swords className="h-3.5 w-3.5 text-[#00E5FF]" />
                        <span>1. Outer Threshold</span>
                      </div>
                      <span className="text-[#687586]">→</span>
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C2935] bg-[#0B1018] px-3 py-1.5 font-mono text-[11px] text-[#F5F7FA]">
                        <Flame className="h-3.5 w-3.5 text-[#FFB547]" />
                        <span>2. Sanctum Gauntlet</span>
                      </div>
                      <span className="text-[#687586]">→</span>
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF5263]/35 bg-[#FF5263]/10 px-3 py-1.5 font-mono text-[11px] text-[#FF5263]">
                        <Skull className="h-3.5 w-3.5 text-[#FF5263]" />
                        <span>3. Throne Chamber (Boss)</span>
                      </div>
                    </div>

                    {/* Live Boss Scaling, Strength Gate & Loadout Combat Modifiers */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#A3AFBF]">
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#FF5263] tabular-nums">
                        <Skull className="h-3.5 w-3.5 text-[#FF5263]" />
                        Boss HP: {formatDungeonHp(previewBossSpec.bossMaxHp)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono font-bold tabular-nums ${
                          verifiedPlayerStrength >= previewBossSpec.requiredStrength
                            ? 'text-[#A3FF12]'
                            : 'text-[#FF5263]'
                        }`}
                      >
                        <Zap className="h-3.5 w-3.5" />
                        Strength: {verifiedPlayerStrength} / {previewBossSpec.requiredStrength} STR
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono font-bold tabular-nums ${
                          dailyRemaining > 0 ? 'text-[#00E5FF]' : 'text-[#FF5263]'
                        }`}
                      >
                        Daily Clears Left: {dailyRemaining}/{dailyCompletionLimit}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 text-[#A3FF12]" />
                        {combatProfile.fitnessSummary.resBonusLabel}
                      </span>
                      <span className="font-mono text-[#00E5FF]">
                        {combatProfile.weapon.name} · {combatProfile.armor.name}
                      </span>
                      {combatProfile.fitnessSummary.buffBonusLabel && (
                        <span className="font-mono text-[#FFB547]">
                          Buffs: {combatProfile.fitnessSummary.buffBonusLabel}
                        </span>
                      )}
                      <span className="font-mono text-[#FFB547] tabular-nums">
                        Clear Reward: +{previewBossSpec.rewardXp} XP · +{previewBossSpec.rewardGold} Gold
                      </span>
                    </div>

                    {(dailyRemaining <= 0 || verifiedPlayerStrength < previewBossSpec.requiredStrength) && (
                      <div className="rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 px-4 py-2.5 text-xs text-[#FFB547]">
                        {dailyRemaining <= 0
                          ? `Daily limit reached: You have completed ${dailyCompletionsToday}/${dailyCompletionLimit} dungeon floors today. Daily clears reset at midnight in your timezone.`
                          : `Strength Gate: Floor ${selectedLevel} requires ${previewBossSpec.requiredStrength} STR (your verified Strength is ${verifiedPlayerStrength} STR). Complete AI-verified Aither Vision workouts to boost Strength!`}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        disabled={
                          dungeonLoading ||
                          dailyRemaining <= 0 ||
                          verifiedPlayerStrength < previewBossSpec.requiredStrength
                        }
                        onClick={() => void handleStartEncounter(selectedLevel)}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#00E5FF] px-6 py-3 text-sm font-extrabold text-[#050609] shadow-lg shadow-[#00E5FF]/15 transition hover:brightness-110 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Swords className="h-4 w-4" />
                        {dailyRemaining <= 0
                          ? 'Daily Limit Reached (2/2)'
                          : verifiedPlayerStrength < previewBossSpec.requiredStrength
                          ? `Requires ${previewBossSpec.requiredStrength} STR`
                          : `Enter Shadow Dungeon · Floor ${selectedLevel}`}
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setArmoryOpen(v => !v)}
                        className="rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 px-4 py-3 text-xs font-semibold text-[#FFB547] transition hover:bg-[#FFB547]/20 cursor-pointer"
                      >
                        {armoryOpen ? 'Close Shadow Armory' : 'Change Weapon & Armor'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vision-training')}
                        className="rounded-xl border border-[#1C2935] bg-[#0B1018] px-4 py-3 text-xs font-semibold text-[#A3AFBF] transition hover:border-[#00E5FF]/50 hover:text-[#F5F7FA] cursor-pointer"
                      >
                        Train in Vision Training
                      </button>
                    </div>
                  </div>

                  <div className="mx-auto h-48 w-48 overflow-hidden rounded-2xl border-2 border-[#00E5FF]/40 shadow-[0_0_24px_rgba(0,229,255,0.16)]">
                    <img
                      src={activeBossArt}
                      alt={previewBossSpec.template.bossName}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 10-Tier Bosses Roadmap (Floors 1-100, Collapsible) */}
            {bossTiers.length > 0 && (
              <div className="rounded-xl border border-[#1C2935] bg-[#0B1018] p-4">
                <button
                  type="button"
                  onClick={() => setShowRoadmap(v => !v)}
                  aria-expanded={showRoadmap}
                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="text-xs font-bold uppercase tracking-widest text-[#A3AFBF]">
                    Floor Roadmap (1–100) · New Boss Every 10 Floors
                  </span>
                  <span className="text-xs font-semibold text-[#00E5FF]">
                    {showRoadmap ? 'Hide' : 'Show'}
                  </span>
                </button>
                {showRoadmap && (
                  <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#1C2935] bg-[#1C2935] sm:grid-cols-5">
                    {bossTiers.map(tier => {
                      const isCurrent = tier.tierNumber === currentTierIdx + 1;
                      const unlocked = maxSelectableLevel >= tier.levelStart;
                      return (
                        <div
                          key={tier.tierNumber}
                          className={`px-3.5 py-3 transition ${
                            isCurrent
                              ? 'bg-[#15202B]'
                              : unlocked
                              ? 'bg-[#111A24]'
                              : 'bg-[#050609] opacity-55'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase">
                            <span className={isCurrent ? 'text-[#00E5FF]' : 'text-[#A3AFBF]'}>
                              Fl.{tier.levelStart}–{tier.levelEnd}
                            </span>
                            <span className="text-[#FFB547]">{tier.difficulty}</span>
                          </div>
                          <div className="mt-1 truncate text-xs font-bold text-[#F5F7FA]">
                            {tier.bossName}
                          </div>
                          <div className="truncate text-[11px] text-[#687586]">{tier.realmName}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </RpgSubTabTransition>
    </div>
  );
};
