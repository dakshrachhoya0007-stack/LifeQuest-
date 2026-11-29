import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Lock,
  Swords,
  Trophy,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  aetheriaForegroundTerraceImg,
  bossVoidStalkerImg,
  getHeroArtwork,
  heroAetheriaWorldImg,
  weeklyBossTitanImg,
} from '../../assets/images';
import { getHeroById } from '../../data/heroesData';
import type { DungeonBossSpec, DungeonCombatAction } from '../../types/game';
import { ArcadeBattleStage } from '../Combat/ArcadeBattleStage';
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

export const BossBattleView: React.FC = () => {
  const {
    user,
    stats,
    selectedHeroId,
    rpgAttributes,
    dungeonState,
    dungeonLoading,
    refreshDungeonState,
    startDungeonBattle,
    playDungeonTurn,
    resetDungeonBattle,
    setActiveTab,
  } = useGame();

  const [mode, setMode] = useState<'dungeons' | 'weekly'>('dungeons');
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [turnBusy, setTurnBusy] = useState<boolean>(false);
  const [combatLog, setCombatLog] = useState<string>(
    'Stage ready — fight using Punch, Kick, or Defence / Step Back.'
  );
  const [recentLogs, setRecentLogs] = useState<string[]>([]);
  const [lastAction, setLastAction] = useState<DungeonCombatAction | null>(null);
  const [lastOutcome, setLastOutcome] = useState<{
    playerDamage: number;
    bossDamage: number;
    isCrit?: boolean;
    isDefended?: boolean;
    isCountered?: boolean;
    seq: number;
  } | null>(null);
  const [lastRewardBanner, setLastRewardBanner] = useState<string | null>(null);
  const [lastRewards, setLastRewards] = useState<{
    xp: number;
    gold: number;
    firstTimeLevelClear?: boolean;
  } | null>(null);
  const [peakCombo, setPeakCombo] = useState<number>(0);
  const [arenaError, setArenaError] = useState<string | null>(null);
  const seqRef = useRef<number>(1);

  useEffect(() => {
    void refreshDungeonState();
  }, [user?.id]);

  useEffect(() => {
    if (dungeonState?.dungeonLevel) {
      setSelectedLevel(dungeonState.activeEncounter?.level || dungeonState.dungeonLevel);
    }
  }, [dungeonState?.dungeonLevel, dungeonState?.activeEncounter?.level]);

  useEffect(() => {
    if (dungeonState?.activeEncounter?.comboCount) {
      setPeakCombo(prev => Math.max(prev, dungeonState.activeEncounter?.comboCount ?? 0));
    }
  }, [dungeonState?.activeEncounter?.comboCount]);

  const heroDef = getHeroById(selectedHeroId);
  const heroPortrait = getHeroArtwork(selectedHeroId, user?.characterClass);

  const frontierLevel = dungeonState?.dungeonLevel ?? 1;
  const highestCleared = dungeonState?.highestClearedLevel ?? 0;
  const maxSelectableLevel = dungeonState?.maxSelectableLevel ?? 1;
  const totalWins = dungeonState?.totalWins ?? 0;
  const activeEnc = dungeonState?.activeEncounter ?? null;
  const bossSpec = dungeonState?.bossSpec;
  const bossTiers = dungeonState?.bossTiers ?? [];

  const displayLevel = activeEnc?.level ?? selectedLevel ?? frontierLevel;
  const currentTierIdx = Math.floor((displayLevel - 1) / 10);
  const tierStart = currentTierIdx * 10 + 1;
  const tierEnd = tierStart + 9;
  const stageInTier = ((displayLevel - 1) % 10) + 1;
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
          tierNumber: 1,
          levelStart: 1,
          levelEnd: 10,
          bossName: 'Void Beast Mal’Drak',
          bossTitle: 'Scourge of the Ancient Roots',
          realmName: 'Forest of Discipline',
          artworkKey: 'void_stalker' as const,
          difficulty: 'Novice',
        });

  const handleStartEncounter = async (levelToEnter: number) => {
    setArenaError(null);
    setLastRewardBanner(null);
    setLastRewards(null);
    setLastOutcome(null);
    setPeakCombo(0);
    const res = await startDungeonBattle(levelToEnter);
    if (!res.success) {
      setArenaError(res.error || 'Could not enter Dungeon floor.');
      return;
    }
    const started = res.state?.activeEncounter;
    const msg = started
      ? `FIGHT! Dungeon Level ${started.level} — ${started.bossName} confronts you!`
      : `Dungeon Level ${levelToEnter} engaged!`;
    setCombatLog(msg);
    setRecentLogs([msg]);
  };

  const handleCombatAction = async (action: DungeonCombatAction) => {
    if (turnBusy) return;
    setArenaError(null);
    setTurnBusy(true);
    setLastAction(action);
    try {
      const outcome = await playDungeonTurn(action);
      if (!outcome.success) {
        setArenaError(outcome.error || 'Combat action failed.');
        return;
      }
      seqRef.current += 1;
      setLastOutcome({
        playerDamage: outcome.playerDamage,
        bossDamage: outcome.bossDamage,
        isCrit: outcome.isCrit,
        isDefended: outcome.isDefended,
        isCountered: outcome.isCountered,
        seq: seqRef.current,
      });
      setCombatLog(outcome.combatLog);
      setRecentLogs(prev => [outcome.combatLog, ...prev].slice(0, 6));
      if (outcome.bossDefeated && outcome.rewards) {
        setLastRewards(outcome.rewards);
        setLastRewardBanner(
          `+${outcome.rewards.xp} XP · +${outcome.rewards.gold} Gold${
            outcome.rewards.firstTimeLevelClear ? ' · Next Floor Unlocked!' : ''
          }`
        );
      }
    } finally {
      setTurnBusy(false);
    }
  };

  const activeBossArt =
    BOSS_ARTWORK_MAP[activeEnc?.artworkKey || tierTemplate.artworkKey] || bossVoidStalkerImg;

  const estimatedPlayerMaxHp = Math.max(
    120,
    110 + stats.level * 14 + Math.round(rpgAttributes.resilience * 2.2)
  );
  const estimatedBossMaxHp = bossSpec?.bossMaxHp ?? Math.round(145 + displayLevel * 38);

  return (
    <div className="space-y-6 pb-8">
      <FeatureBanner themeId="boss-battles">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#38D9F5]">
              2D Arcade Combat · Tiered Progression
            </span>
            <h1 className="mt-1 font-['Cinzel'] text-2xl font-black tracking-tight text-[#F2F7FF] sm:text-3xl">
              DUNGEONS
            </h1>
            <p className="mt-1 max-w-xl text-xs text-[#94A8C7] sm:text-sm">
              Battle ascending 10-level dungeon bosses in 2D arcade combat powered by your training attributes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-right font-mono text-xs">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Frontier</div>
              <div className="text-lg font-black text-cyan-300">Lv. {frontierLevel}</div>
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
          </div>
        </div>
      </FeatureBanner>

      <FeatureTabBar
        themeId="boss-battles"
        layoutId="dungeons-mode-tab"
        activeId={mode}
        onSelect={setMode}
        tabs={[
          { id: 'dungeons', label: 'Level Dungeons', icon: Swords },
          { id: 'weekly', label: 'Weekly Raid Boss', icon: Trophy },
        ]}
        className="w-fit"
      />

      <RpgSubTabTransition tabKey={mode}>
        {mode === 'weekly' ? (
          <WeeklyBossRaidPanel />
        ) : (
          <div className="space-y-5">
            {/* Compact Tier & Floor Selector Strip */}
            <div className="rounded-2xl border border-cyan-400/20 bg-[#0A1930]/80 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-3.5 md:flex-row md:items-center">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                    <Flame className="h-3.5 w-3.5" />
                    <span>
                      Tier {currentTierIdx + 1} · Levels {tierStart}–{tierEnd}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-amber-300">{tierTemplate.difficulty}</span>
                  </div>
                  <h2 className="mt-1 text-lg font-black tracking-tight text-white sm:text-xl">
                    {activeEnc?.bossName || tierTemplate.bossName}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {tierTemplate.bossTitle} — {tierTemplate.realmName}
                  </p>
                </div>

                {/* Floor Selector & Quick Launch */}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs font-medium text-slate-400" htmlFor="dungeon-floor-select">
                    Floor
                  </label>
                  <select
                    id="dungeon-floor-select"
                    value={selectedLevel}
                    onChange={e => setSelectedLevel(Number(e.target.value))}
                    className="rounded-lg border border-white/15 bg-[#061225] px-3 py-1.5 font-mono text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {Array.from({ length: maxSelectableLevel }, (_, i) => i + 1).map(lv => (
                      <option key={lv} value={lv}>
                        Level {lv} {lv <= highestCleared ? '(Cleared)' : '(Frontier)'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={dungeonLoading}
                    onClick={() => void handleStartEncounter(selectedLevel)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-50"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    {activeEnc && activeEnc.status === 'active'
                      ? `Restart Lv.${selectedLevel}`
                      : `Enter Lv.${selectedLevel}`}
                  </button>
                </div>
              </div>

              {/* 10-Stage Progress Pip Rail */}
              <div className="mt-3.5">
                <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    Stage <strong className="text-white">{stageInTier}</strong> / 10 in Tier {currentTierIdx + 1}
                  </span>
                  <span className="font-mono text-cyan-300">
                    {10 - stageInTier === 0
                      ? 'Boss Ascends Next Level!'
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
                        className={`flex h-8 items-center justify-center rounded-lg font-mono text-xs font-bold transition ${
                          current
                            ? 'border border-cyan-300 bg-cyan-500/25 text-white shadow-[0_0_12px_rgba(0,217,255,0.3)]'
                            : cleared
                            ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : unlocked
                            ? 'border border-blue-400/40 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25'
                            : 'cursor-not-allowed border border-white/5 bg-[#061225]/70 text-slate-600'
                        }`}
                        title={`Dungeon Level ${lv}`}
                      >
                        {unlocked ? lv : <Lock className="h-3 w-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {arenaError && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200">
                {arenaError}
              </div>
            )}

            {/* ALWAYS-ON 2D ARCADE BATTLE STAGE (Ready / Active / Victory / Defeat) */}
            <ArcadeBattleStage
              arenaLabel="DUNGEON ARENA"
              roundOrLevelBadge={
                activeEnc
                  ? `Level ${activeEnc.level} · Tier ${activeEnc.tierNumber} (${activeEnc.tierRangeLabel})`
                  : `Level ${selectedLevel} · Tier ${currentTierIdx + 1} (${tierStart}–${tierEnd})`
              }
              player={{
                name: user?.characterName || user?.username || 'Champion',
                subtitle: heroDef.name,
                badgeText: `STR ${rpgAttributes.strength} · RES ${rpgAttributes.resilience}`,
                levelLabel: `Lv.${stats.level}`,
                imageUrl: heroPortrait,
                hp: activeEnc ? activeEnc.playerHp : estimatedPlayerMaxHp,
                maxHp: activeEnc ? activeEnc.playerMaxHp : estimatedPlayerMaxHp,
                stamina: activeEnc ? activeEnc.playerStamina : 100,
                maxStamina: 100,
              }}
              opponent={{
                name: activeEnc?.bossName || tierTemplate.bossName,
                subtitle: activeEnc
                  ? `${activeEnc.bossTitle} · ${activeEnc.realmName}`
                  : `${tierTemplate.bossTitle} · ${tierTemplate.realmName}`,
                badgeText: tierTemplate.difficulty,
                levelLabel: `Lv.${activeEnc?.level ?? selectedLevel}`,
                imageUrl: activeBossArt,
                hp: activeEnc ? activeEnc.bossHp : estimatedBossMaxHp,
                maxHp: activeEnc ? activeEnc.bossMaxHp : estimatedBossMaxHp,
              }}
              turnCount={activeEnc?.turnCount ?? 0}
              comboCount={activeEnc?.comboCount ?? 0}
              telegraphActive={activeEnc?.telegraphActive ?? false}
              telegraphText={activeEnc?.telegraphText ?? null}
              status={activeEnc ? activeEnc.status : 'ready'}
              busy={turnBusy || dungeonLoading}
              combatLog={combatLog}
              recentLogs={recentLogs}
              lastAction={lastAction}
              lastOutcome={lastOutcome}
              onAction={action => void handleCombatAction(action)}
              readyActionLabel={`FIGHT LEVEL ${selectedLevel}`}
              onReadyAction={() => void handleStartEncounter(selectedLevel)}
              victoryActionLabel={`Advance to Level ${(activeEnc?.level ?? selectedLevel) + 1}`}
              onVictoryAction={() => void handleStartEncounter((activeEnc?.level ?? selectedLevel) + 1)}
              defeatActionLabel={`Retry Level ${activeEnc?.level ?? selectedLevel}`}
              onDefeatAction={() => void handleStartEncounter(activeEnc?.level ?? selectedLevel)}
              secondaryDefeatLabel="Train in Vision Training"
              onSecondaryDefeatAction={() => setActiveTab('vision-training')}
              onReset={() => void resetDungeonBattle()}
              rewardBanner={lastRewardBanner}
              progressionRewards={
                activeEnc?.status === 'victory'
                  ? {
                      xp: lastRewards?.xp ?? bossSpec?.rewardXp,
                      gold: lastRewards?.gold ?? bossSpec?.rewardGold,
                      levelCleared: activeEnc.level,
                      nextLevelUnlocked: activeEnc.level + 1,
                      firstTimeLevelClear: lastRewards?.firstTimeLevelClear,
                      maxCombo: Math.max(peakCombo, activeEnc.comboCount),
                      totalTurns: activeEnc.turnCount,
                    }
                  : !activeEnc
                  ? {
                      xp: bossSpec?.rewardXp ?? 88,
                      gold: bossSpec?.rewardGold ?? 57,
                    }
                  : null
              }
            />

            {/* 5-Boss Tier Roadmap (Hairline Separated, Zero Box Clutter) */}
            {bossTiers.length > 0 && (
              <div className="border-t border-white/10 pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
                    10-Level Boss Tiers Roadmap
                  </h3>
                  <span className="text-xs text-slate-500">New boss every 10 levels</span>
                </div>
                <div className="grid grid-cols-1 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0A1930]/50 sm:grid-cols-5 sm:divide-x sm:divide-y-0">
                  {bossTiers.map(tier => {
                    const isCurrent = tier.tierNumber === currentTierIdx + 1;
                    const unlocked = maxSelectableLevel >= tier.levelStart;
                    return (
                      <div
                        key={tier.tierNumber}
                        className={`px-3.5 py-3 transition ${
                          isCurrent ? 'bg-cyan-500/10' : unlocked ? '' : 'opacity-50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase">
                          <span className={isCurrent ? 'text-cyan-300' : 'text-slate-400'}>
                            Lv.{tier.levelStart}–{tier.levelEnd}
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
