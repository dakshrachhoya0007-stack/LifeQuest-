import React from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Flame,
  Lock,
  Settings,
  ShoppingBag,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import { HERO_CLASS_OPTIONS } from '../data/initialAetheriaData';
import { Avatar, BadgeChip, Card, ProgressBar, SecondaryButton } from '../components/ui';

export const ProfileScreen: React.FC = () => {
  const { profile, game, settings, setSubView } = useAetheria();
  const classMeta = HERO_CLASS_OPTIONS.find(c => c.id === profile.heroClass) || HERO_CLASS_OPTIONS[0];
  const equippedGear = game.armory.filter(item => item.equipped);

  const weights = game.weightHistory;
  const minW = Math.min(...weights.map(w => w.weightKg)) - 0.5;
  const maxW = Math.max(...weights.map(w => w.weightKg)) + 0.5;

  const linePoints = weights
    .map((pt, i) => {
      const x = (i / Math.max(1, weights.length - 1)) * 280 + 10;
      const y = 90 - ((pt.weightKg - minW) / Math.max(0.5, maxW - minW)) * 70;
      return `${x},${y}`;
    })
    .join(' ');

  const areaPoints = `10,96 ${linePoints} 290,96`;
  const maxWeeklyXp = Math.max(...game.weeklyXpHistory.map(d => d.xp), 400);

  return (
    <div className="lq-profile-view space-y-4 animate-page-enter pb-4">
      {/* Big Hero Header */}
      <Card variant="highlighted" className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <Avatar
              src={profile.avatar_url}
              name={profile.username}
              level={game.level}
              size="xl"
              ringColor="#FBBF24"
              showHalo={game.armory.some(i => i.id === 'arm-cos-aura' && i.equipped)}
            />
            <div>
              <h2 className="font-cinzel font-bold text-[22px] text-[#F5F3FF]">
                {profile.username}
              </h2>
              <div className="flex items-center flex-wrap gap-1.5 mt-1">
                <BadgeChip tone="violet">{classMeta.name}</BadgeChip>
                <BadgeChip tone="gold">{game.rankTitle}</BadgeChip>
              </div>
              <p className="text-[11px] text-[#7C6B9E] mt-1">Joined {profile.joinDate}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSubView('settings')}
            aria-label="Open Settings"
            className="w-11 h-11 rounded-[14px] bg-[#140B24] border border-[#A78BFA]/25 flex items-center justify-center text-[#B8A9D9] hover:text-[#F5F3FF] cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {/* Equipped Gear Chips */}
        <div className="pt-1 border-t border-white/10">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-rajdhani font-bold uppercase tracking-wider text-[#B8A9D9]">
              Equipped Loadout
            </span>
            <button
              type="button"
              onClick={() => setSubView('armory')}
              className="text-[12px] font-semibold text-[#FBBF24] inline-flex items-center gap-1 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" /> Manage Gear
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {equippedGear.map(gear => (
              <BadgeChip key={gear.id} tone="muted">
                {gear.name} ({gear.statLine})
              </BadgeChip>
            ))}
          </div>
        </div>
      </Card>

      {/* Stats Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Workouts', value: `${28 + game.workoutSessions.length}`, icon: <TrendingUp className="w-4 h-4 text-[#F43F5E]" /> },
          { label: 'Calories Burned', value: '14,820', icon: <Flame className="w-4 h-4 text-[#FBBF24]" /> },
          { label: 'Streak Record', value: `${game.streakDays} Days`, icon: <Award className="w-4 h-4 text-[#A78BFA]" /> },
          {
            label: 'Quests Done',
            value: `${19 + game.quests.filter(q => q.status === 'done').length}`,
            icon: <CheckCircle2 className="w-4 h-4 text-[#34D399]" />,
          },
        ].map(stat => (
          <Card key={stat.label} className="p-3.5">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] text-[#B8A9D9]">{stat.label}</span>
              {stat.icon}
            </div>
            <div className="font-rajdhani font-bold text-[22px] text-[#F5F3FF] tabular-nums">
              {stat.value}
            </div>
          </Card>
        ))}
      </div>

      {/* Charts: Weight Over Time (Line) & Weekly XP (Bar) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
              Weight Trend
            </h3>
            <span className="font-rajdhani font-bold text-[14px] text-[#34D399] tabular-nums">
              {settings.unitsWeight === 'lb'
                ? `${Math.round(profile.bodyGoals.weightKg * 2.205)} lb`
                : `${profile.bodyGoals.weightKg} kg`}
            </span>
          </div>

          <svg viewBox="0 0 300 105" className="w-full h-28 overflow-visible" aria-label="Weight over time line chart">
            <defs>
              <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <polygon points={areaPoints} fill="url(#weightAreaGrad)" />
            <polyline
              fill="none"
              stroke="#A78BFA"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={linePoints}
            />
            {weights.map((pt, i) => {
              const x = (i / Math.max(1, weights.length - 1)) * 280 + 10;
              const y = 90 - ((pt.weightKg - minW) / Math.max(0.5, maxW - minW)) * 70;
              return <circle key={pt.label} cx={x} cy={y} r="3.5" fill="#FBBF24" />;
            })}
          </svg>
          <div className="flex justify-between text-[10px] text-[#7C6B9E] px-1">
            {weights.map(w => (
              <span key={w.label}>{w.label}</span>
            ))}
          </div>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
              Weekly XP
            </h3>
            <span className="font-rajdhani font-bold text-[13px] text-[#A78BFA] tabular-nums">
              {game.weeklyXpHistory.reduce((s, d) => s + d.xp, 0).toLocaleString()} XP
            </span>
          </div>

          <div className="h-28 flex items-end justify-between gap-2 pt-3">
            {game.weeklyXpHistory.map(bar => {
              const hPct = Math.max(14, Math.round((bar.xp / maxWeeklyXp) * 100));
              return (
                <div key={bar.day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <div
                    className="w-full max-w-[26px] rounded-t-[8px] transition-all duration-500"
                    style={{
                      height: `${hPct}%`,
                      background: 'linear-gradient(180deg, #A78BFA 0%, #6D28D9 100%)',
                    }}
                    title={`${bar.day}: ${bar.xp} XP`}
                  />
                  <span className="text-[10px] text-[#7C6B9E]">{bar.day}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Achievements Grid */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[16px] text-[#F5F3FF]">
            Achievements
          </h3>
          <span className="text-[12px] font-rajdhani font-bold text-[#FBBF24] tabular-nums">
            {game.achievements.filter(a => a.unlocked).length}/{game.achievements.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {game.achievements.map(ach => (
            <div
              key={ach.id}
              className={`p-3 rounded-[16px] border space-y-2 ${
                ach.unlocked
                  ? 'bg-[#241540]/85 border-[#FBBF24]/45'
                  : 'bg-[#140B24]/80 border-white/10 opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-8 h-8 rounded-[10px] flex items-center justify-center ${
                      ach.unlocked
                        ? 'bg-[#FBBF24]/20 text-[#FBBF24]'
                        : 'bg-white/5 text-[#7C6B9E]'
                    }`}
                  >
                    {ach.unlocked ? <Sparkles className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </span>
                  <div>
                    <div className="text-[13px] font-semibold text-[#F5F3FF]">{ach.title}</div>
                    <div className="text-[11px] text-[#B8A9D9]">{ach.description}</div>
                  </div>
                </div>
                <span className="text-[11px] font-rajdhani font-bold text-[#FDE68A] tabular-nums shrink-0">
                  +{ach.rewardForgeXp}
                </span>
              </div>

              <ProgressBar
                value={ach.progress}
                max={ach.target}
                height={6}
                rightLabel={`${ach.progress}/${ach.target}`}
                fillGradient={
                  ach.unlocked
                    ? 'linear-gradient(90deg, #FDE68A, #F59E0B)'
                    : 'linear-gradient(90deg, #8B5CF6, #A78BFA)'
                }
              />
            </div>
          ))}
        </div>
      </Card>

      {/* Transaction / History List */}
      <Card className="space-y-3">
        <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
          Ledger History
        </h3>
        <div className="space-y-2">
          {game.transactions.slice(0, 8).map(tx => (
            <div
              key={tx.id}
              className="flex items-center justify-between gap-2 py-2 border-b border-white/5 last:border-0 text-[12px]"
            >
              <div>
                <div className="text-[#F5F3FF] font-medium">{tx.title}</div>
                <div className="text-[11px] text-[#7C6B9E]">{tx.timestamp}</div>
              </div>
              <div className="flex items-center gap-2 font-rajdhani font-bold tabular-nums shrink-0">
                {tx.xpDelta > 0 && <span className="text-[#A78BFA]">+{tx.xpDelta} XP</span>}
                {tx.forgeXpDelta !== 0 && (
                  <span
                    className={`inline-flex items-center gap-0.5 ${
                      tx.forgeXpDelta > 0 ? 'text-[#FDE68A]' : 'text-[#F43F5E]'
                    }`}
                  >
                    <Coins className="w-3 h-3" />
                    {tx.forgeXpDelta > 0 ? `+${tx.forgeXpDelta}` : tx.forgeXpDelta}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <SecondaryButton fullWidth onClick={() => setSubView('settings')}>
        Account & App Settings
      </SecondaryButton>
    </div>
  );
};
