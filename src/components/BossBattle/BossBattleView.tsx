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
  Common: 'text-slate-300 border-slate-400/30',
  Rare: 'text-cyan-300 border-cyan-400/35',
  Epic: 'text-purple-300 border-purple-400/40',
  Legendary: 'text-amber-300 border-amber-400/45',
  Mythic: 'text-rose-300 border-rose-400/45',
  Eternal: 'text-fuchsia-300 border-fuchsia-400/50',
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
    <div className="space-y-6 pb-8">
      <FeatureBanner themeId="boss-battles">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-purple-300">
              Real-Time 2D Shadow Combat · Multi-Room Gauntlet
            </span>
            <h1 className="mt-1 font-['Cinzel'] text-2xl font-black tracking-tight text-[#F5F3FF] sm:text-3xl">
              SHADOW DUNGEONS
            </h1>
            <p className="mt-1 max-w-xl text-xs text-[#C4B5FD]/85 sm:text-sm">
              Fight through three escalating shadow chambers per floor in side-view real-time combat powered by your training stats, skill tree, and forged shadow gear.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-right font-mono text-xs tabular-nums">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Frontier</div>
              <div className="text-lg font-black text-purple-300">Lv. {frontierLevel}</div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Cleared</div>
              <div className="text-lg font-black text-white">{highestCleared}</div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Victories</div>
              <div className="text-lg font-black text-amber-300">{totalWins}</div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Daily Clears</div>
              <div className={`text-lg font-black ${dailyRemaining <= 0 ? 'text-rose-400' : 'text-cyan-300'}`}>
                {dailyCompletionsToday} / {dailyCompletionLimit}
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Verified STR</div>
              <div className="text-lg font-black text-emerald-300">{verifiedPlayerStrength}</div>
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
            <div className="rounded-2xl border border-purple-500/25 bg-[#0D1021]/90 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-4 md:flex-row md:items-center">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-300">
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                    <span>
                      Tier {currentTierIdx + 1} · Floors {tierStart}–{tierEnd}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-amber-300">{tierTemplate.difficulty}</span>
                  </div>
                  <h2 className="mt-1 font-['Cinzel'] text-xl font-black tracking-tight text-white">
                    {activeEnc?.bossName || previewBossSpec.template.bossName}
                  </h2>
                  <p className="text-xs text-slate-400">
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
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                        : 'border-white/15 bg-[#080B16] text-slate-200 hover:border-purple-400/45 hover:text-white'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5 text-amber-300" />
                    <span>{armoryOpen ? 'Hide Shadow Armory' : 'Shadow Armory'}</span>
                  </button>

                  <label className="text-xs font-medium text-slate-400" htmlFor="dungeon-floor-select">
                    Floor
                  </label>
                  <select
                    id="dungeon-floor-select"
                    value={selectedLevel}
                    onChange={e => setSelectedLevel(Number(e.target.value))}
                    className="rounded-lg border border-white/15 bg-[#070A14] px-3 py-1.5 font-mono text-xs font-bold text-white focus:border-purple-400 focus:outline-none"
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-600 via-violet-600 to-amber-500 px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-purple-900/40 transition hover:brightness-110 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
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
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070A14]/90 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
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
                              ? 'text-white shadow-sm'
                              : 'border-white/10 bg-[#0B0F1E] text-slate-400 hover:border-white/25 hover:text-slate-200'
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
                  <span className="text-[11px] text-slate-400">
                    {DUNGEON_DIFFICULTY_CONFIGS[selectedDifficulty].tagline}
                  </span>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Boss Tier Progress: Stage <strong className="text-white">{stageInTier}</strong> / 10
                    </span>
                    <span className="font-mono text-purple-300">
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
                              ? 'border border-purple-400 bg-purple-500/25 text-white shadow-[0_0_12px_rgba(168,85,247,0.3)] cursor-pointer'
                              : cleared
                              ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer'
                              : unlocked
                              ? 'border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 cursor-pointer'
                              : 'cursor-not-allowed border border-white/5 bg-[#070A14]/80 text-slate-600'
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
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200">
                {arenaError}
              </div>
            )}

            {/* Shadow Armory Loadout Drawer */}
            {armoryOpen && (
              <div className="rounded-2xl border border-amber-400/30 bg-[#0B0E1D]/95 p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <h3 className="font-['Cinzel'] text-lg font-black text-white">
                      SHADOW ARMORY &amp; COMBAT LOADOUT
                    </h3>
                    <p className="text-xs text-slate-400">
                      Equipping Shadow Weapons and Armor changes your fighter’s silhouette, attack reach, combo length, special technique, and defenses in real time.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-slate-300">
                    <span>Light: <strong className="text-cyan-300">{combatProfile.baseLightDamage}</strong></span>
                    <span>Heavy: <strong className="text-amber-300">{combatProfile.baseHeavyDamage}</strong></span>
                    <span>Special: <strong className="text-purple-300">{combatProfile.baseSpecialDamage}</strong></span>
                    <span>Armor: <strong className="text-emerald-300">{Math.round(combatProfile.defenseMitigation * 100)}%</strong></span>
                  </div>
                </div>

                {/* Weapons Grid */}
                <div>
                  <div className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-purple-300">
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
                              ? 'border-amber-400/65 bg-amber-500/10'
                              : unlocked
                              ? 'border-white/10 bg-[#080B16]/90 hover:border-purple-400/40'
                              : 'border-white/5 bg-[#060812]/80 opacity-60'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-white">{w.name}</div>
                                <div className={`text-[10px] font-mono font-bold uppercase ${rarityClass.split(' ')[0]}`}>
                                  {w.rarity} · {w.comboMax}-Hit Chain
                                </div>
                              </div>
                              {equipped ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                                  <Check className="h-3 w-3" /> Equipped
                                </span>
                              ) : !unlocked ? (
                                <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                              ) : null}
                            </div>
                            <p className="mt-1.5 text-xs text-slate-400">{w.description}</p>
                            <div className="mt-2 rounded-lg border border-white/5 bg-[#050711] px-2.5 py-1.5 text-[11px]">
                              <span className="font-semibold text-purple-300">{w.specialName}:</span>{' '}
                              <span className="text-slate-400">{w.specialDesc}</span>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-white/5">
                            <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                              DMG {Math.round(w.damageMult * 100)}% · SPD {Math.round(w.speedMult * 100)}% · Reach {w.reachPx}px
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                disabled={equipped || equipBusyId === w.id}
                                onClick={() => void handleEquipLoadout({ weaponId: w.id })}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                  equipped
                                    ? 'bg-amber-500/20 text-amber-200 cursor-default'
                                    : 'bg-purple-600/80 text-white hover:bg-purple-500 cursor-pointer'
                                }`}
                              >
                                {equipped ? 'Active' : equipBusyId === w.id ? 'Equipping...' : 'Equip'}
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono text-slate-500">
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
                  <div className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-amber-300">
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
                              ? 'border-amber-400/65 bg-amber-500/10'
                              : unlocked
                              ? 'border-white/10 bg-[#080B16]/90 hover:border-purple-400/40'
                              : 'border-white/5 bg-[#060812]/80 opacity-60'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-white">{a.name}</div>
                                <div className={`text-[10px] font-mono font-bold uppercase ${rarityClass.split(' ')[0]}`}>
                                  {a.rarity}
                                </div>
                              </div>
                              {!unlocked && <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />}
                            </div>
                            <p className="mt-1.5 text-xs text-slate-400">{a.description}</p>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-white/5">
                            <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                              +{a.defenseBonusPct}% DEF · +{a.staminaRegenBonusPct}% Stam
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                disabled={equipped || equipBusyId === a.id}
                                onClick={() => void handleEquipLoadout({ armorId: a.id })}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                  equipped
                                    ? 'bg-amber-500/20 text-amber-200 cursor-default'
                                    : 'bg-purple-600/80 text-white hover:bg-purple-500 cursor-pointer'
                                }`}
                              >
                                {equipped ? 'Active' : equipBusyId === a.id ? 'Equipping...' : 'Equip'}
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono text-slate-500">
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
              <div className="relative overflow-hidden rounded-2xl border border-purple-500/30 bg-gradient-to-br from-[#120D24] via-[#0B0F21] to-[#070914] p-6 sm:p-8">
                <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[1fr_auto]">
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-widest text-purple-300">
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                      <span>
                        Floor {selectedLevel} Ready · Tier {previewBossSpec.tierNumber} ({previewBossSpec.template.realmName})
                      </span>
                    </div>

                    <div>
                      <h3 className="font-['Cinzel'] text-2xl font-black tracking-tight text-white sm:text-3xl">
                        Conquer {previewBossSpec.template.bossName}
                      </h3>
                      <p className="mt-1.5 max-w-xl text-sm text-slate-300">
                        {previewBossSpec.template.lore}
                      </p>
                    </div>

                    {/* 3-Chamber Gauntlet Route Preview */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#070A16]/85 px-3 py-1.5 font-mono text-[11px] text-slate-200">
                        <Swords className="h-3.5 w-3.5 text-cyan-300" />
                        <span>1. Outer Threshold</span>
                      </div>
                      <span className="text-slate-600">→</span>
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#070A16]/85 px-3 py-1.5 font-mono text-[11px] text-slate-200">
                        <Flame className="h-3.5 w-3.5 text-amber-300" />
                        <span>2. Sanctum Gauntlet</span>
                      </div>
                      <span className="text-slate-600">→</span>
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-1.5 font-mono text-[11px] text-rose-200">
                        <Skull className="h-3.5 w-3.5 text-rose-400" />
                        <span>3. Throne Chamber (Boss)</span>
                      </div>
                    </div>

                    {/* Live Boss Scaling, Strength Gate & Loadout Combat Modifiers */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-rose-300 tabular-nums">
                        <Skull className="h-3.5 w-3.5 text-rose-400" />
                        Boss HP: {formatDungeonHp(previewBossSpec.bossMaxHp)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono font-bold tabular-nums ${
                          verifiedPlayerStrength >= previewBossSpec.requiredStrength
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }`}
                      >
                        <Zap className="h-3.5 w-3.5" />
                        Strength: {verifiedPlayerStrength} / {previewBossSpec.requiredStrength} STR
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono font-bold tabular-nums ${
                          dailyRemaining > 0 ? 'text-cyan-300' : 'text-rose-300'
                        }`}
                      >
                        Daily Clears Left: {dailyRemaining}/{dailyCompletionLimit}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 text-emerald-300" />
                        {combatProfile.fitnessSummary.resBonusLabel}
                      </span>
                      <span className="font-mono text-purple-300">
                        {combatProfile.weapon.name} · {combatProfile.armor.name}
                      </span>
                      {combatProfile.fitnessSummary.buffBonusLabel && (
                        <span className="font-mono text-amber-300">
                          Buffs: {combatProfile.fitnessSummary.buffBonusLabel}
                        </span>
                      )}
                      <span className="font-mono text-amber-200 tabular-nums">
                        Clear Reward: +{previewBossSpec.rewardXp} XP · +{previewBossSpec.rewardGold} Gold
                      </span>
                    </div>

                    {(dailyRemaining <= 0 || verifiedPlayerStrength < previewBossSpec.requiredStrength) && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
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
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-violet-600 to-amber-500 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-purple-900/40 transition hover:brightness-110 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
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
                        className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 cursor-pointer"
                      >
                        {armoryOpen ? 'Close Shadow Armory' : 'Change Weapon & Armor'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vision-training')}
                        className="rounded-xl border border-white/15 bg-[#070A16]/80 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:border-purple-400/50 hover:text-white cursor-pointer"
                      >
                        Train in Vision Training
                      </button>
                    </div>
                  </div>

                  <div className="mx-auto h-48 w-48 overflow-hidden rounded-2xl border-2 border-purple-400/45 shadow-[0_0_40px_rgba(168,85,247,0.22)]">
                    <img
                      src={activeBossArt}
                      alt={previewBossSpec.template.bossName}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 10-Tier Bosses Roadmap (Floors 1-100) */}
            {bossTiers.length > 0 && (
              <div className="border-t border-white/10 pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
                    10-Tier Bosses Roadmap (Floors 1–100)
                  </h3>
                  <span className="text-xs text-slate-500">New boss every 10 floors</span>
                </div>
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-5">
                  {bossTiers.map(tier => {
                    const isCurrent = tier.tierNumber === currentTierIdx + 1;
                    const unlocked = maxSelectableLevel >= tier.levelStart;
                    return (
                      <div
                        key={tier.tierNumber}
                        className={`px-3.5 py-3 transition ${
                          isCurrent
                            ? 'bg-[#1A1336]'
                            : unlocked
                            ? 'bg-[#0E1022]/95'
                            : 'bg-[#070914] opacity-55'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase">
                          <span className={isCurrent ? 'text-purple-300' : 'text-slate-400'}>
                            Fl.{tier.levelStart}–{tier.levelEnd}
                          </span>
                          <span className="text-amber-300">{tier.difficulty}</span>
                        </div>
                        <div className="mt-1 truncate text-xs font-bold text-white">
                          {tier.bossName}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">{tier.realmName}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </RpgSubTabTransition>
    </div>
  );
};
