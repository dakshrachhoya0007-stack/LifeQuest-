import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Droplets,
  Flame,
  Heart,
  Moon,
  Plus,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import type { HabitItem } from '../data/aetheriaTypes';
import {
  BadgeChip,
  BottomSheet,
  Card,
  EmptyState,
  IconButton,
  Input,
  PrimaryButton,
} from '../components/ui';

const ICON_OPTIONS: Array<{ id: HabitItem['icon']; label: string; el: React.ReactNode }> = [
  { id: 'sun', label: 'Morning', el: <Sun className="w-4 h-4" /> },
  { id: 'flame', label: 'Active', el: <Flame className="w-4 h-4" /> },
  { id: 'book', label: 'Focus', el: <BookOpen className="w-4 h-4" /> },
  { id: 'moon', label: 'Sleep', el: <Moon className="w-4 h-4" /> },
  { id: 'droplet', label: 'Hydrate', el: <Droplets className="w-4 h-4" /> },
  { id: 'heart', label: 'Mindful', el: <Heart className="w-4 h-4" /> },
];

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const HabitsScreen: React.FC = () => {
  const { game, toggleHabit, addHabit, setSubView } = useAetheria();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<HabitItem['icon']>('sun');
  const [frequency, setFrequency] = useState<HabitItem['frequency']>('daily');
  const [reminderTime, setReminderTime] = useState('08:00');
  const [nameError, setNameError] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setNameError('Enter a habit name (2+ characters).');
      return;
    }
    addHabit({ name, icon, frequency, reminderTime });
    setName('');
    setNameError('');
    setSheetOpen(false);
  };

  return (
    <div className="space-y-4 animate-page-enter pb-6">
      <div className="flex items-center justify-between gap-2">
        <IconButton aria-label="Back to Home" onClick={() => setSubView(null)}>
          <ArrowLeft className="w-4 h-4" />
        </IconButton>
        <span className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#B8A9D9]">
          Daily Rituals & Habits
        </span>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="min-h-[42px] px-3.5 rounded-[14px] bg-[#8B5CF6] text-white font-rajdhani font-bold uppercase text-[12px] inline-flex items-center gap-1 cursor-pointer active:scale-[0.95]"
        >
          <Plus className="w-4 h-4" /> New Habit
        </button>
      </div>

      {game.habits.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-7 h-7" />}
          title="No Rituals Forged Yet"
          message="Build daily micro-habits to strengthen your Discipline stat and keep your streak glowing."
          ctaLabel="+ New Habit"
          onCta={() => setSheetOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {game.habits.map(habit => {
            const iconObj = ICON_OPTIONS.find(o => o.id === habit.icon) || ICON_OPTIONS[0];
            return (
              <Card
                key={habit.id}
                variant={habit.completedToday ? 'highlighted' : 'default'}
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[14px] bg-[#241540] border border-[#A78BFA]/30 flex items-center justify-center text-[#A78BFA] shrink-0">
                      {iconObj.el}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-rajdhani font-bold text-[16px] text-[#F5F3FF] truncate">
                        {habit.name}
                      </h3>
                      <div className="flex items-center gap-2 text-[11px] text-[#B8A9D9] tabular-nums">
                        <span className="text-[#FBBF24] font-semibold">{habit.streak}d streak</span>
                        <span>·</span>
                        <span>+{habit.xpReward} XP</span>
                        <span>·</span>
                        <span>{habit.reminderTime}</span>
                      </div>
                    </div>
                  </div>

                  {/* Big Circular Check Button */}
                  <button
                    type="button"
                    aria-label={
                      habit.completedToday
                        ? `Uncheck ${habit.name}`
                        : `Complete ${habit.name}`
                    }
                    onClick={() => toggleHabit(habit.id)}
                    className={`w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all duration-200 active:scale-[0.9] cursor-pointer shrink-0 ${
                      habit.completedToday
                        ? 'bg-[#34D399] border-[#6EE7B7] text-[#0B0615] shadow-[0_0_20px_rgba(52,211,153,0.6)]'
                        : 'bg-[#140B24] border-[#A78BFA]/45 text-transparent hover:border-[#A78BFA]'
                    }`}
                  >
                    <Check className="w-5 h-5" strokeWidth={3} />
                  </button>
                </div>

                {/* Weekly Heatmap Grid */}
                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/5">
                  <span className="text-[11px] text-[#7C6B9E] capitalize">{habit.frequency}</span>
                  <div className="flex items-center gap-1.5">
                    {habit.weeklyHeatmap.map((done, i) => (
                      <div key={i} className="flex flex-col items-center gap-0.5">
                        <span
                          className={`w-5 h-5 rounded-[6px] text-[10px] font-rajdhani font-bold flex items-center justify-center ${
                            done
                              ? 'bg-[#8B5CF6] text-white shadow-[0_0_8px_rgba(139,92,246,0.5)]'
                              : 'bg-[#140B24] border border-white/10 text-[#7C6B9E]'
                          }`}
                        >
                          {DAYS[i]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* + New Habit Sheet */}
      <BottomSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} title="Forge New Habit">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Habit Name"
            placeholder="e.g. 20-Min Sunset Walk"
            value={name}
            onChange={e => {
              setName(e.target.value);
              setNameError('');
            }}
            error={nameError}
          />

          <div>
            <div className="text-[12px] font-medium text-[#B8A9D9] mb-2">Icon</div>
            <div className="grid grid-cols-6 gap-2">
              {ICON_OPTIONS.map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIcon(opt.id)}
                  className={`h-11 rounded-[12px] flex items-center justify-center border cursor-pointer ${
                    icon === opt.id
                      ? 'bg-[#8B5CF6] border-[#A78BFA] text-white'
                      : 'bg-[#140B24] border-white/10 text-[#B8A9D9]'
                  }`}
                  title={opt.label}
                >
                  {opt.el}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[12px] font-medium text-[#B8A9D9] mb-2">Frequency</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'daily', label: 'Daily' },
                { id: 'weekdays', label: 'Weekdays' },
                { id: 'weekends', label: 'Weekends' },
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFrequency(f.id as HabitItem['frequency'])}
                  className={`min-h-[42px] rounded-[12px] text-[12px] font-semibold border cursor-pointer ${
                    frequency === f.id
                      ? 'bg-[#8B5CF6]/25 border-[#A78BFA] text-[#F5F3FF]'
                      : 'bg-[#140B24] border-white/10 text-[#B8A9D9]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <Input
            label="Reminder Time"
            type="time"
            value={reminderTime}
            onChange={e => setReminderTime(e.target.value)}
          />

          <div className="flex items-center justify-between text-[12px] text-[#B8A9D9]">
            <span>Reward per completion</span>
            <BadgeChip tone="gold">+50 XP · +20 Forge XP</BadgeChip>
          </div>

          <PrimaryButton type="submit">Create Habit Ritual</PrimaryButton>
        </form>
      </BottomSheet>
    </div>
  );
};
