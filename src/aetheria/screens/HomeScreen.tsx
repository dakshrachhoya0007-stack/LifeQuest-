import React, { useState } from 'react';
import {
  Award,
  Brain,
  CheckCircle2,
  Droplets,
  Dumbbell,
  Flame,
  Heart,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Utensils,
  Wind,
  X,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import { HERO_CLASS_OPTIONS } from '../data/initialAetheriaData';
import {
  Avatar,
  BadgeChip,
  Card,
  CurrencyPill,
  PrimaryButton,
  ProgressBar,
  QuestCard,
  SkeletonCard,
  StatBar,
  STAT_COLORS,
} from '../components/ui';

export const HomeScreen: React.FC = () => {
  const {
    profile,
    game,
    isLoadingSkeleton,
    triggerLoadingPreview,
    setSubView,
    setActiveTab,
    dismissTutorial,
    pushToast,
    grantRewards,
  } = useAetheria();

  const [tutorialStep, setTutorialStep] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dailyBonusClaimed, setDailyBonusClaimed] = useState(false);

  const classMeta = HERO_CLASS_OPTIONS.find(c => c.id === profile.heroClass) || HERO_CLASS_OPTIONS[0];
  const todayQuests = game.quests.filter(q => q.tier === 'daily').slice(0, 4);
  const completedTodayCount = todayQuests.filter(q => q.status === 'done').length;
  const activeKingdom =
    game.kingdoms.find(k => k.id === game.activeKingdomId) || game.kingdoms[1] || game.kingdoms[0];

  const handlePullRefresh = () => {
    setRefreshing(true);
    triggerLoadingPreview();
    setTimeout(() => {
      setRefreshing(false);
      pushToast({ title: 'Citadel Synced', subtitle: 'All quests and buffs up to date.', tone: 'violet' });
    }, 900);
  };

  if (isLoadingSkeleton) {
    return (
      <div className="space-y-3">
        <SkeletonCard lines={4} />
        <SkeletonCard lines={2} />
        <SkeletonCard lines={3} />
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-page-enter">
      {/* Pull-to-refresh Rune Bar */}
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-[#B8A9D9] font-medium">
          Citadel Overview · {classMeta.name}
        </span>
        <button
          type="button"
          onClick={handlePullRefresh}
          className="min-h-[36px] px-3 rounded-full bg-[#1A0F2E] border border-[#A78BFA]/25 text-[11px] font-rajdhani font-bold uppercase tracking-wider text-[#B8A9D9] hover:text-[#F5F3FF] inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.96] transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#A78BFA] ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Syncing Runes...' : 'Refresh'}</span>
        </button>
      </div>

      {/* First-Visit Guided Tutorial Tooltip */}
      {!game.tutorialCompleted && (
        <Card variant="highlighted" className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[#FBBF24] font-rajdhani font-bold uppercase text-[13px] tracking-wider">
              <Sparkles className="w-4 h-4" />
              <span>Hero Guide ({tutorialStep + 1}/3)</span>
            </div>
            <button
              type="button"
              onClick={dismissTutorial}
              aria-label="Dismiss tutorial"
              className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-[#B8A9D9] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[13px] text-[#F5F3FF]">
            {tutorialStep === 0 &&
              'Every real-world workout, meal, and habit earns XP to level up and Forge XP to unlock mythic gear in the Armory.'}
            {tutorialStep === 1 &&
              'Tap any of Today’s Quests below or hit the glowing + button at the bottom to log sets, food, water, or habits.'}
            {tutorialStep === 2 &&
              'Your workout volume deals live damage to Kingdom Bosses. Head to Kingdoms anytime to unleash your Boss Strike.'}
          </p>
          <div className="flex items-center justify-end gap-2">
            {tutorialStep < 2 ? (
              <button
                type="button"
                onClick={() => setTutorialStep(s => s + 1)}
                className="min-h-[36px] px-4 rounded-xl bg-[#8B5CF6] text-white text-[12px] font-rajdhani font-bold uppercase tracking-wider cursor-pointer"
              >
                Next Tip
              </button>
            ) : (
              <button
                type="button"
                onClick={dismissTutorial}
                className="min-h-[36px] px-4 rounded-xl bg-[#34D399] text-[#0B0615] text-[12px] font-rajdhani font-bold uppercase tracking-wider cursor-pointer"
              >
                Got It
              </button>
            )}
          </div>
        </Card>
      )}

      {/* Top Hero Card */}
      <div className="rounded-[22px] p-4 aetheria-hero-card relative overflow-hidden">
        <div className="flex items-start gap-3.5">
          <Avatar
            src={profile.avatar_url}
            name={profile.username}
            level={game.level}
            size="xl"
            ringColor="#FBBF24"
            showHalo={game.armory.some(i => i.id === 'arm-cos-aura' && i.equipped)}
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-cinzel font-bold text-[22px] text-[#F5F3FF] truncate">
                {profile.username}
              </h2>
              <CurrencyPill amount={game.forgeXp} onClick={() => setSubView('armory')} />
            </div>

            <div className="flex items-center flex-wrap gap-1.5 mt-1">
              <BadgeChip tone="violet" icon={<Shield className="w-3 h-3" />}>
                {classMeta.name}
              </BadgeChip>
              <BadgeChip tone="gold" icon={<Award className="w-3 h-3" />}>
                {game.rankTitle}
              </BadgeChip>
              <span className="text-[11px] font-rajdhani font-bold text-[#B8A9D9] tabular-nums ml-0.5">
                {game.aetherPoints.toLocaleString()} Aether Pts
              </span>
            </div>

            <div className="mt-3">
              <ProgressBar
                value={game.xp}
                max={game.xpToNext}
                leftLabel={`Level ${game.level}`}
                rightLabel={`${game.xp.toLocaleString()} / ${game.xpToNext.toLocaleString()} XP`}
                fillGradient="linear-gradient(90deg, #8B5CF6 0%, #FBBF24 100%)"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Streak Row */}
      <Card className="flex items-center justify-between gap-3 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-[14px] bg-[#FBBF24]/15 border border-[#FBBF24]/40 flex items-center justify-center text-[#FBBF24]">
            <Flame className="w-5 h-5 fill-[#FBBF24]" />
          </div>
          <div>
            <div className="font-rajdhani font-bold text-[16px] text-[#F5F3FF] tabular-nums">
              {game.streakDays} day streak
            </div>
            <div className="text-[11px] text-[#B8A9D9]">+12% Boss Damage active</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5" aria-label="Weekly streak progress">
          {game.weekStreakDots.map((dot, idx) => (
            <div key={idx} className="flex flex-col items-center gap-1">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-rajdhani font-bold ${
                  dot.state === 'done'
                    ? 'bg-[#FBBF24] text-[#0B0615] shadow-[0_0_10px_rgba(251,191,36,0.55)]'
                    : dot.state === 'today'
                    ? 'bg-[#241540] border-2 border-[#FBBF24] text-[#FDE68A] animate-ring-pulse'
                    : 'bg-[#140B24] border border-white/10 text-[#7C6B9E]'
                }`}
              >
                {dot.state === 'done' ? '✓' : dot.day}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Daily Bonus Banner + Today's Quests */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[16px] text-[#F5F3FF]">
            Today’s Quests
          </h3>
          <button
            type="button"
            onClick={() => setActiveTab('quests')}
            className="text-[12px] font-semibold text-[#A78BFA] hover:text-[#F5F3FF] cursor-pointer min-h-[36px]"
          >
            View All
          </button>
        </div>

        <Card variant="highlighted" className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[12px] font-semibold text-[#FDE68A] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#FBBF24]" />
              <span>Daily Bonus: complete all 4 for +200 Forge XP</span>
            </div>
            <span className="font-rajdhani font-bold text-[13px] text-[#F5F3FF] tabular-nums">
              {completedTodayCount}/4
            </span>
          </div>
          <ProgressBar
            value={completedTodayCount}
            max={4}
            height={8}
            fillGradient="linear-gradient(90deg, #FDE68A, #F59E0B)"
          />
          {completedTodayCount === 4 && !dailyBonusClaimed && (
            <PrimaryButton
              onClick={() => {
                setDailyBonusClaimed(true);
                grantRewards({
                  xp: 120,
                  forgeXp: 200,
                  title: 'Daily All-4 Quest Bonus',
                });
                pushToast({
                  title: 'Daily Bonus Claimed!',
                  subtitle: '+200 Forge XP & +120 XP awarded.',
                  tone: 'gold',
                });
              }}
              className="mt-2"
            >
              Claim +200 Forge XP Bonus
            </PrimaryButton>
          )}
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {todayQuests.map(quest => {
            const icon =
              quest.id === 'q-daily-workout' ? (
                <Dumbbell className="w-5 h-5" />
              ) : quest.id === 'q-daily-hydration' ? (
                <Droplets className="w-5 h-5" />
              ) : quest.category === 'nutrition' ? (
                <Utensils className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              );

            const accent =
              quest.id === 'q-daily-workout'
                ? '#F43F5E'
                : quest.id === 'q-daily-hydration'
                ? '#38BDF8'
                : quest.category === 'nutrition'
                ? '#34D399'
                : '#A78BFA';

            return (
              <QuestCard
                key={quest.id}
                icon={icon}
                title={quest.title}
                subtitle={quest.subtitle}
                xpReward={quest.xpReward}
                forgeXpReward={quest.forgeXpReward}
                difficulty={quest.difficulty}
                status={quest.status}
                progress={quest.progress}
                target={quest.target}
                accentColor={accent}
                onClick={() => {
                  if (quest.targetSubView) setSubView(quest.targetSubView);
                  else setActiveTab('quests');
                }}
              />
            );
          })}
        </div>
      </section>

      {/* Two-column responsive split on wider tablets/desktop: Hero Stats + Current Boss */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
        {/* Hero Stats */}
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[16px] text-[#F5F3FF]">
              Hero Stats
            </h3>
            <button
              type="button"
              onClick={() => setSubView('armory')}
              className="text-[12px] font-semibold text-[#FBBF24] hover:underline cursor-pointer"
            >
              Armory Gear
            </button>
          </div>
          <StatBar
            icon={<Dumbbell className="w-4 h-4" />}
            name="Strength"
            value={game.stats.strength}
            color={STAT_COLORS.strength}
          />
          <StatBar
            icon={<Wind className="w-4 h-4" />}
            name="Endurance"
            value={game.stats.endurance}
            color={STAT_COLORS.endurance}
          />
          <StatBar
            icon={<Heart className="w-4 h-4" />}
            name="Vitality"
            value={game.stats.vitality}
            color={STAT_COLORS.vitality}
          />
          <StatBar
            icon={<Shield className="w-4 h-4" />}
            name="Discipline"
            value={game.stats.discipline}
            color={STAT_COLORS.discipline}
          />
          <StatBar
            icon={<Brain className="w-4 h-4" />}
            name="Wisdom"
            value={game.stats.wisdom}
            color={STAT_COLORS.wisdom}
          />
        </Card>

        {/* Current Boss Teaser Card */}
        <Card noPadding className="flex flex-col justify-between overflow-hidden">
          <div className="relative h-36 bg-[#140B24]">
            <img
              src={activeKingdom.artUrl}
              alt={activeKingdom.bossName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1A0F2E] via-[#1A0F2E]/40 to-transparent" />
            <div className="absolute top-3 left-3">
              <BadgeChip tone="danger" icon={<Swords className="w-3 h-3" />}>
                Active Boss · {activeKingdom.kingdomName}
              </BadgeChip>
            </div>
          </div>
          <div className="p-4 space-y-3">
            <div>
              <h3 className="font-cinzel font-bold text-[18px] text-[#F5F3FF]">
                {activeKingdom.bossName}
              </h3>
              <p className="text-[12px] text-[#B8A9D9]">
                Deal damage by working out today
              </p>
            </div>
            <ProgressBar
              value={activeKingdom.hpCurrent}
              max={activeKingdom.hpMax}
              leftLabel="Boss HP"
              rightLabel={`${activeKingdom.hpCurrent.toLocaleString()} / ${activeKingdom.hpMax.toLocaleString()}`}
              fillGradient="linear-gradient(90deg, #F43F5E 0%, #FB7185 100%)"
            />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSubView('workout')}
                className="min-h-[44px] rounded-[14px] bg-[#8B5CF6] text-white font-rajdhani font-bold uppercase text-[13px] tracking-wider cursor-pointer active:scale-[0.96] transition"
              >
                Train to Strike
              </button>
              <button
                type="button"
                onClick={() => setSubView('boss-fight')}
                className="min-h-[44px] rounded-[14px] bg-[#241540] border border-[#F43F5E]/45 text-[#FDA4AF] font-rajdhani font-bold uppercase text-[13px] tracking-wider cursor-pointer active:scale-[0.96] transition"
              >
                Boss Arena
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* Active Buffs Horizontal Scroller */}
      <section className="space-y-2.5 pb-2">
        <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[16px] text-[#F5F3FF]">
          Active Buffs
        </h3>
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {game.buffs.map(buff => (
            <div
              key={buff.id}
              className="shrink-0 rounded-[16px] px-3.5 py-2.5 bg-[#1A0F2E]/90 border border-[#A78BFA]/25 flex items-center gap-2.5"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: buff.color, boxShadow: `0 0 8px ${buff.color}` }}
              />
              <div>
                <div className="text-[12px] font-semibold text-[#F5F3FF] whitespace-nowrap">
                  {buff.name} · <span style={{ color: buff.color }}>{buff.effectLabel}</span>
                </div>
                <div className="text-[11px] text-[#7C6B9E] whitespace-nowrap">
                  {buff.statBoost} · {buff.expiresIn}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
