import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Droplets,
  Dumbbell,
  Flame,
  Lock,
  Shield,
  Skull,
  Sparkles,
  Swords,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import { AETHERIA_ART } from '../data/initialAetheriaData';
import type { KingdomBoss } from '../data/aetheriaTypes';
import {
  BadgeChip,
  BottomSheet,
  Card,
  IconButton,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
} from '../components/ui';

export const KingdomsScreen: React.FC<{ arenaMode?: boolean }> = ({ arenaMode = false }) => {
  const {
    game,
    selectKingdom,
    strikeBoss,
    recoverHeroHp,
    resetBossFight,
    setSubView,
    pushToast,
  } = useAetheria();

  const [inspectedKingdom, setInspectedKingdom] = useState<KingdomBoss | null>(null);
  const [mapFailed, setMapFailed] = useState(false);

  const activeBoss =
    game.kingdoms.find(k => k.id === game.activeKingdomId) || game.kingdoms[1] || game.kingdoms[0];

  const handleStrike = (damage: number, label: string) => {
    const res = strikeBoss(activeBoss.id, damage, label);
    if (res.victory) {
      pushToast({
        title: `${activeBoss.bossName} Vanquished!`,
        subtitle: `Looted ${activeBoss.rewardLoot} (+${activeBoss.rewardForgeXp} Forge XP)`,
        tone: 'gold',
      });
    } else if (res.defeat) {
      pushToast({
        title: 'Hero Exhausted!',
        subtitle: 'Rest or hydrate to restore your HP and strike again.',
        tone: 'danger',
      });
    }
  };

  if (arenaMode) {
    const isDefeated = activeBoss.defeated || activeBoss.hpCurrent <= 0;
    const isHeroDown = !isDefeated && game.heroHp <= 0;

    return (
      <div className="space-y-4 animate-page-enter pb-4">
        <div className="flex items-center justify-between gap-2">
          <IconButton aria-label="Back to Kingdoms Map" onClick={() => setSubView(null)}>
            <ArrowLeft className="w-4 h-4" />
          </IconButton>
          <span className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[14px] text-[#B8A9D9]">
            {activeBoss.kingdomName}
          </span>
          <BadgeChip tone="danger">Lv.{activeBoss.recommendedLevel} Raid</BadgeChip>
        </div>

        {/* Boss Showcase Card */}
        <Card noPadding variant="highlighted" className="overflow-hidden">
          <div className="relative h-48 bg-[#140B24]">
            <img
              src={activeBoss.artUrl}
              alt={activeBoss.bossName}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover ${isDefeated ? 'grayscale opacity-50' : ''}`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1A0F2E] via-transparent to-transparent" />
            <div className="absolute bottom-3 left-4 right-4">
              <div className="text-[11px] font-rajdhani font-bold uppercase tracking-widest text-[#FDA4AF]">
                {activeBoss.bossTitle}
              </div>
              <h2 className="font-cinzel font-bold text-[22px] text-[#F5F3FF]">
                {activeBoss.bossName}
              </h2>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <ProgressBar
              value={activeBoss.hpCurrent}
              max={activeBoss.hpMax}
              leftLabel="Boss Health"
              rightLabel={`${activeBoss.hpCurrent.toLocaleString()} / ${activeBoss.hpMax.toLocaleString()} HP`}
              fillGradient="linear-gradient(90deg, #F43F5E 0%, #FB7185 100%)"
              height={12}
            />

            <ProgressBar
              value={game.heroHp}
              max={game.heroHpMax}
              leftLabel="Hero Energy"
              rightLabel={`${game.heroHp.toLocaleString()} / ${game.heroHpMax.toLocaleString()} HP`}
              fillGradient="linear-gradient(90deg, #34D399 0%, #38BDF8 100%)"
              height={10}
            />
          </div>
        </Card>

        {/* Victory / Defeat / Combat Actions */}
        {isDefeated ? (
          <Card variant="highlighted" className="text-center space-y-3 py-6">
            <Sparkles className="w-10 h-10 text-[#FBBF24] mx-auto" />
            <h3 className="font-cinzel font-bold text-[22px] text-[#FDE68A]">VICTORY!</h3>
            <p className="text-[13px] text-[#B8A9D9]">
              You shattered {activeBoss.bossName} and claimed{' '}
              <span className="text-[#FDE68A] font-semibold">{activeBoss.rewardLoot}</span>.
            </p>
            <div className="flex gap-2 pt-2">
              <SecondaryButton fullWidth onClick={() => setSubView(null)}>
                World Map
              </SecondaryButton>
              <PrimaryButton onClick={() => resetBossFight(activeBoss.id)}>
                Rematch Boss
              </PrimaryButton>
            </div>
          </Card>
        ) : isHeroDown ? (
          <Card className="text-center space-y-3 py-6 border-[#F43F5E]/40">
            <Skull className="w-10 h-10 text-[#F43F5E] mx-auto" />
            <h3 className="font-cinzel font-bold text-[20px] text-[#FDA4AF]">Hero Stamina Depleted</h3>
            <p className="text-[13px] text-[#B8A9D9]">
              Your hero fell in combat. Log hydration or recover at the camp before striking again.
            </p>
            <PrimaryButton onClick={recoverHeroHp}>Restore Hero Energy</PrimaryButton>
          </Card>
        ) : (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
                Unleash Activity Attacks
              </h3>
              <span className="text-[11px] text-[#B8A9D9]">Powered by daily logs</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleStrike(420, 'Kael unleashed Ironforge Strength Cleave')}
                className="min-h-[60px] p-3 rounded-[16px] bg-[#F43F5E]/18 border border-[#F43F5E]/45 hover:border-[#F43F5E] text-left cursor-pointer active:scale-[0.96] transition"
              >
                <div className="flex items-center justify-between text-[#FDA4AF] font-rajdhani font-bold text-[14px]">
                  <span className="inline-flex items-center gap-1.5">
                    <Dumbbell className="w-4 h-4" /> Strength Cleave
                  </span>
                  <span>420 DMG</span>
                </div>
                <div className="text-[11px] text-[#B8A9D9] mt-0.5">Tied to lifting sets</div>
              </button>

              <button
                type="button"
                onClick={() => handleStrike(260, 'Kael channeled Hydrated Dash Strike')}
                className="min-h-[60px] p-3 rounded-[16px] bg-[#38BDF8]/15 border border-[#38BDF8]/40 hover:border-[#38BDF8] text-left cursor-pointer active:scale-[0.96] transition"
              >
                <div className="flex items-center justify-between text-[#7DD3FC] font-rajdhani font-bold text-[14px]">
                  <span className="inline-flex items-center gap-1.5">
                    <Droplets className="w-4 h-4" /> Astral Surge
                  </span>
                  <span>260 DMG</span>
                </div>
                <div className="text-[11px] text-[#B8A9D9] mt-0.5">Hydration & Cardio buff</div>
              </button>

              <button
                type="button"
                onClick={() => handleStrike(310, 'Kael struck with 7-Day Flame Finisher')}
                className="min-h-[60px] p-3 rounded-[16px] bg-[#FBBF24]/15 border border-[#FBBF24]/45 hover:border-[#FBBF24] text-left cursor-pointer active:scale-[0.96] transition"
              >
                <div className="flex items-center justify-between text-[#FDE68A] font-rajdhani font-bold text-[14px]">
                  <span className="inline-flex items-center gap-1.5">
                    <Flame className="w-4 h-4" /> Flame Strike
                  </span>
                  <span>310 DMG</span>
                </div>
                <div className="text-[11px] text-[#B8A9D9] mt-0.5">Streak & Habit multiplier</div>
              </button>
            </div>
          </Card>
        )}

        {/* Rewards Preview */}
        <Card className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase font-rajdhani font-bold tracking-wider text-[#7C6B9E]">
              Victory Loot Preview
            </div>
            <div className="text-[13px] font-semibold text-[#FDE68A]">{activeBoss.rewardLoot}</div>
          </div>
          <div className="flex items-center gap-3 font-rajdhani font-bold text-[14px] tabular-nums">
            <span className="text-[#DDD6FE]">+{activeBoss.rewardXp} XP</span>
            <span className="text-[#FDE68A] inline-flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />+{activeBoss.rewardForgeXp}
            </span>
          </div>
        </Card>

        {/* Damage Log Feed */}
        <Card className="space-y-2.5">
          <h4 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[14px] text-[#B8A9D9]">
            Combat Log
          </h4>
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {game.damageFeed.map(entry => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 text-[12px] py-1.5 border-b border-white/5 last:border-0"
              >
                <span className={entry.actor === 'hero' ? 'text-[#F5F3FF]' : 'text-[#FDA4AF]'}>
                  {entry.label}
                </span>
                <span
                  className={`font-rajdhani font-bold tabular-nums shrink-0 ${
                    entry.actor === 'hero' ? 'text-[#34D399]' : 'text-[#F43F5E]'
                  }`}
                >
                  -{entry.amount} HP
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-page-enter">
      {/* World Map Card */}
      <Card noPadding variant="highlighted" className="overflow-hidden">
        <div className="p-4 flex items-center justify-between">
          <div>
            <h2 className="font-cinzel font-bold text-[19px] text-[#F5F3FF]">Realm of Aetheria</h2>
            <p className="text-[12px] text-[#B8A9D9]">Tap any kingdom node to inspect or challenge its Boss</p>
          </div>
          <BadgeChip tone="violet">{game.kingdoms.filter(k => k.unlocked).length}/5 Open</BadgeChip>
        </div>

        <div className="relative h-[300px] sm:h-[340px] w-full bg-[#140B24] overflow-hidden">
          {!mapFailed ? (
            <img
              src={AETHERIA_ART.worldMap}
              alt="Stylized fantasy map of Aetheria kingdoms"
              referrerPolicy="no-referrer"
              onError={() => setMapFailed(true)}
              className="w-full h-full object-cover opacity-80"
            />
          ) : null}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#1A0F2E] via-[#0B0615]/25 to-[#0B0615]/50"
          />

          {/* Glowing SVG Path Connecting 5 Kingdoms */}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
            <path
              d="M 28 30 Q 22 49 24 68 T 55 54 T 66 24 T 81 72"
              fill="none"
              stroke="#A78BFA"
              strokeWidth="0.9"
              strokeDasharray="2.5 2"
              opacity="0.75"
            />
          </svg>

          {/* 5 Interactive Kingdom Nodes */}
          {game.kingdoms.map(kingdom => {
            const isSelected = kingdom.id === game.activeKingdomId;
            return (
              <button
                key={kingdom.id}
                type="button"
                onClick={() => setInspectedKingdom(kingdom)}
                style={{
                  left: `${kingdom.mapCoords.xPct}%`,
                  top: `${kingdom.mapCoords.yPct}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 cursor-pointer group"
              >
                <span
                  className={`w-11 h-11 rounded-full flex items-center justify-center border-2 transition-transform group-hover:scale-110 ${
                    !kingdom.unlocked
                      ? 'bg-[#140B24]/90 border-white/25 text-[#7C6B9E] grayscale'
                      : kingdom.defeated
                      ? 'bg-[#34D399]/25 border-[#34D399] text-[#34D399] shadow-[0_0_18px_rgba(52,211,153,0.6)]'
                      : isSelected
                      ? 'bg-[#8B5CF6] border-[#FBBF24] text-white shadow-[0_0_22px_rgba(139,92,246,0.9)] animate-ring-pulse'
                      : 'bg-[#241540]/95 border-[#A78BFA] text-[#F5F3FF]'
                  }`}
                >
                  {!kingdom.unlocked ? (
                    <Lock className="w-4 h-4" />
                  ) : kingdom.defeated ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <Swords className="w-4 h-4" />
                  )}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#0B0615]/90 border border-white/15 text-[10px] font-rajdhani font-bold text-[#F5F3FF] whitespace-nowrap">
                  {kingdom.kingdomName}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Kingdoms List */}
      <div className="space-y-3">
        {game.kingdoms.map(kingdom => (
          <Card
            key={kingdom.id}
            variant={
              !kingdom.unlocked
                ? 'locked'
                : kingdom.id === game.activeKingdomId
                ? 'highlighted'
                : 'default'
            }
            onClick={() => setInspectedKingdom(kingdom)}
            className="cursor-pointer"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-[14px] overflow-hidden bg-[#140B24] border border-white/15 shrink-0">
                  <img
                    src={kingdom.artUrl}
                    alt={kingdom.bossName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <h3 className="font-cinzel font-bold text-[16px] text-[#F5F3FF] truncate">
                    {kingdom.kingdomName}
                  </h3>
                  <p className="text-[12px] text-[#B8A9D9] truncate">
                    {kingdom.unlocked
                      ? `${kingdom.bossName} · Lv.${kingdom.recommendedLevel}`
                      : `Reach Level ${kingdom.unlockedAtLevel} to Unlock`}
                  </p>
                </div>
              </div>

              {!kingdom.unlocked ? (
                <BadgeChip tone="muted" icon={<Lock className="w-3 h-3" />}>
                  Lv.{kingdom.unlockedAtLevel}
                </BadgeChip>
              ) : kingdom.defeated ? (
                <BadgeChip tone="success">Cleared</BadgeChip>
              ) : (
                <BadgeChip tone="danger">
                  {Math.round((kingdom.hpCurrent / kingdom.hpMax) * 100)}% HP
                </BadgeChip>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Kingdom Detail BottomSheet */}
      <BottomSheet
        isOpen={inspectedKingdom !== null}
        onClose={() => setInspectedKingdom(null)}
        title={inspectedKingdom?.kingdomName || 'Kingdom'}
      >
        {inspectedKingdom && (
          <div className="space-y-4">
            <div className="relative h-40 rounded-[18px] overflow-hidden bg-[#140B24]">
              <img
                src={inspectedKingdom.artUrl}
                alt={inspectedKingdom.bossName}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${
                  !inspectedKingdom.unlocked ? 'grayscale opacity-60' : ''
                }`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1A0F2E] via-transparent to-transparent" />
              <div className="absolute bottom-3 left-3">
                <BadgeChip tone="violet">{inspectedKingdom.kingdomSubtitle}</BadgeChip>
              </div>
            </div>

            <div>
              <h4 className="font-cinzel font-bold text-[20px] text-[#F5F3FF]">
                {inspectedKingdom.bossName}
              </h4>
              <p className="text-[12px] text-[#A78BFA] font-medium">
                Recommended Level {inspectedKingdom.recommendedLevel} · Loot: {inspectedKingdom.rewardLoot}
              </p>
              <p className="text-[13px] text-[#B8A9D9] mt-2">{inspectedKingdom.description}</p>
            </div>

            {inspectedKingdom.unlocked ? (
              <div className="space-y-2.5">
                <ProgressBar
                  value={inspectedKingdom.hpCurrent}
                  max={inspectedKingdom.hpMax}
                  leftLabel="Boss HP"
                  rightLabel={`${inspectedKingdom.hpCurrent.toLocaleString()} / ${inspectedKingdom.hpMax.toLocaleString()}`}
                  fillGradient="linear-gradient(90deg, #F43F5E 0%, #FB7185 100%)"
                />
                <PrimaryButton
                  leftIcon={<Swords className="w-4 h-4" />}
                  onClick={() => {
                    selectKingdom(inspectedKingdom.id);
                    setInspectedKingdom(null);
                    setSubView('boss-fight');
                  }}
                >
                  Enter Boss Arena
                </PrimaryButton>
              </div>
            ) : (
              <SecondaryButton fullWidth disabled leftIcon={<Shield className="w-4 h-4" />}>
                Reach Level {inspectedKingdom.unlockedAtLevel} to Unlock
              </SecondaryButton>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
