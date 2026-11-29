import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Flame,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Zap,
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
    'Enter the Dungeon floor and engage using Punch, Leg Attack, or Defence / Step Back.'
  );
  const [recentLogs, setRecentLogs] = useState<string[]>([]);
  const [lastAction, setLastAction] = useState<DungeonCombatAction | null>(null);
  const [lastOutcome, setLastOutcome] = useState<{
    playerDamage: number;
    bossDamage: number;
    isCrit?: boolean;
    isDefended?: boolean;
    isCountered?: boolean;
    guardBroken?: boolean;
    bossBlocked?: boolean;
    isSpecialAttack?: boolean;
    seq: number;
  } | null>(null);
  const [lastRewardBanner, setLastRewardBanner] = useState<string | null>(null);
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
    setLastOutcome(null);
    const res = await startDungeonBattle(levelToEnter);
    if (!res.success) {
      setArenaError(res.error || 'Could not enter Dungeon floor.');
      return;
    }
    const started = res.state?.activeEncounter;
    const msg = started
      ? `Entered Dungeon Level ${started.level} — ${started.bossName} stands before you!`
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
        guardBroken: outcome.guardBroken,
        bossBlocked: outcome.bossBlocked,
        isSpecialAttack: outcome.isSpecialAttack,
        seq: seqRef.current,
      });
      setCombatLog(outcome.combatLog);
      setRecentLogs(prev => [outcome.combatLog, ...prev].slice(0, 6));
      if (outcome.bossDefeated && outcome.rewards) {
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
              Battle 10 ascending boss tiers across 100 dungeon floors in real-time 2D side-view combat powered by your training attributes.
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
          <div className="space-y-6">
            {/* Clean 10-Level Tier Progression Strip (Minimal, No Nested Card Clutter) */}
            <div className="rounded-2xl border border-cyan-400/20 bg-[#0A1930]/80 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-4 md:flex-row md:items-center">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                    <Flame className="h-3.5 w-3.5" />
                    <span>
                      Tier {currentTierIdx + 1} · Levels {tierStart}–{tierEnd}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-amber-300">{tierTemplate.difficulty}</span>
                  </div>
                  <h2 className="mt-1 text-xl font-black tracking-tight text-white">
                    {activeEnc?.bossName || tierTemplate.bossName}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {tierTemplate.bossTitle} — {tierTemplate.realmName} ·{' '}
                    {tierEnd >= 100
                      ? 'Final 10th Boss Tier (Levels 91–100) — Level 100 unleashes Phase 2 Enrage at 50% HP!'
                      : `Same boss persists across Levels ${tierStart}–${tierEnd}; next boss unlocks at Level ${tierEnd + 1}.`}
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
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    Boss Tier Progress: Stage <strong className="text-white">{stageInTier}</strong> / 10
                  </span>
                  <span className="font-mono text-cyan-300">
                    {tierEnd >= 100 && 10 - stageInTier === 0
                      ? 'Level 100 Final Sovereign Floor!'
                      : 10 - stageInTier === 0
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

            {/* Main 2D Arcade Combat Stage OR Pre-Battle Launch Hero */}
            {activeEnc ? (
              <ArcadeBattleStage
                mode="dungeon"
                arenaTheme={activeEnc.artworkKey}
                tierNumber={activeEnc.tierNumber}
                dungeonLevel={activeEnc.level}
                arenaLabel="DUNGEON ARENA"
                roundOrLevelBadge={`Level ${activeEnc.level} · Tier ${activeEnc.tierNumber} (${activeEnc.tierRangeLabel})`}
                player={{
                  name: user?.characterName || user?.username || 'Champion',
                  subtitle: heroDef.name,
                  badgeText: `Hero Lv.${stats.level}`,
                  imageUrl: heroPortrait,
                  hp: activeEnc.playerHp,
                  maxHp: activeEnc.playerMaxHp,
                  stamina: activeEnc.playerStamina,
                  maxStamina: 100,
                }}
                opponent={{
                  name: activeEnc.bossName,
                  subtitle: `${activeEnc.bossTitle} · ${activeEnc.realmName}`,
                  badgeText: `Dungeon Lv.${activeEnc.level}`,
                  imageUrl: activeBossArt,
                  hp: activeEnc.bossHp,
                  maxHp: activeEnc.bossMaxHp,
                }}
                turnCount={activeEnc.turnCount}
                comboCount={activeEnc.comboCount}
                telegraphActive={activeEnc.telegraphActive}
                telegraphText={activeEnc.telegraphText}
                bossGuarding={activeEnc.bossGuarding}
                bossPhase={activeEnc.phase}
                adaptedStrike={activeEnc.adaptedStrike}
                status={activeEnc.status}
                busy={turnBusy}
                combatLog={combatLog}
                recentLogs={recentLogs}
                lastAction={lastAction}
                lastOutcome={lastOutcome}
                onAction={action => void handleCombatAction(action)}
                victoryActionLabel={
                  activeEnc.level >= 100
                    ? 'Replay Level 100 Final Boss'
                    : `Advance to Level ${activeEnc.level + 1}`
                }
                onVictoryAction={() => void handleStartEncounter(Math.min(100, activeEnc.level + 1))}
                defeatActionLabel={`Retry Level ${activeEnc.level}`}
                onDefeatAction={() => void handleStartEncounter(activeEnc.level)}
                onReset={() => void resetDungeonBattle()}
                rewardBanner={lastRewardBanner}
              />
            ) : (
              <div className="relative overflow-hidden rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-[#0A1930] via-[#0B2042] to-[#061225] p-6 sm:p-8">
                <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[1fr_auto]">
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        Floor {selectedLevel} Ready · {tierTemplate.tierNumber ? `Tier ${tierTemplate.tierNumber}` : 'Tier 1'}
                      </span>
                    </div>
                    <h3 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                      Face {tierTemplate.bossName}
                    </h3>
                    <p className="max-w-xl text-sm text-slate-300">
                      {bossSpec?.lore || 'Test your real-world Strength, Agility, and Resilience in turn-based 2D arcade combat.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Zap className="h-3.5 w-3.5 text-cyan-300" />
                        STR <strong className="font-mono text-white">{rpgAttributes.strength}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 text-emerald-300" />
                        RES <strong className="font-mono text-white">{rpgAttributes.resilience}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-amber-200">
                        Reward: +{bossSpec?.rewardXp ?? 88} XP · +{bossSpec?.rewardGold ?? 57} Gold
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        disabled={dungeonLoading}
                        onClick={() => void handleStartEncounter(selectedLevel)}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00D9FF] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110 disabled:opacity-50"
                      >
                        <Swords className="h-4 w-4" />
                        Start Dungeon Level {selectedLevel}
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vision-training')}
                        className="rounded-xl border border-white/15 bg-[#061225]/70 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/50 hover:text-white"
                      >
                        Train in Vision Training
                      </button>
                    </div>
                  </div>

                  <div className="mx-auto h-48 w-48 overflow-hidden rounded-2xl border-2 border-cyan-400/40 shadow-[0_0_40px_rgba(0,217,255,0.18)]">
                    <img
                      src={activeBossArt}
                      alt={tierTemplate.bossName}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 10-Tier Bosses Roadmap (Levels 1-100, Clean Minimal Grid) */}
            {bossTiers.length > 0 && (
              <div className="border-t border-white/10 pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
                    10-Tier Bosses Roadmap (Levels 1–100)
                  </h3>
                  <span className="text-xs text-slate-500">New boss every 10 levels</span>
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
                            ? 'bg-[#0E274B]'
                            : unlocked
                            ? 'bg-[#0A1930]/95'
                            : 'bg-[#071324] opacity-55'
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
