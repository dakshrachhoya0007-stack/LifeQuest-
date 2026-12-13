import React, { useMemo, useState } from 'react';
import { ArrowLeft, Droplets, Plus, Search, Sparkles, Utensils } from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import { FOOD_CATALOG, getDateKeyOffset } from '../data/initialAetheriaData';
import type { FoodCatalogItem, MealSlot } from '../data/aetheriaTypes';
import {
  BadgeChip,
  BottomSheet,
  Card,
  EmptyState,
  IconButton,
  Input,
  PrimaryButton,
  ProgressRing,
  Stepper,
} from '../components/ui';

const MEAL_SLOTS: Array<{ id: MealSlot; label: string }> = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
];

export const NutritionScreen: React.FC = () => {
  const { game, logMeal, addWaterGlass, setSubView } = useAetheria();

  const dateTabs = useMemo(
    () =>
      [-3, -2, -1, 0, 1].map(offset => {
        const d = new Date();
        d.setDate(d.getDate() + offset);
        return {
          offset,
          key: getDateKeyOffset(offset),
          dow: offset === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
          num: d.getDate(),
        };
      }),
    []
  );

  const [selectedDateKey, setSelectedDateKey] = useState(getDateKeyOffset(0));
  const [addSheetSlot, setAddSheetSlot] = useState<MealSlot | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [servings, setServings] = useState(1);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCals, setQuickCals] = useState(350);

  const dayMeals = game.meals.filter(m => m.dateKey === selectedDateKey);
  const totals = dayMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.meal_data.calories,
      protein: acc.protein + m.meal_data.protein,
      carbs: acc.carbs + m.meal_data.carbs,
      fat: acc.fat + m.meal_data.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const calorieGoal = 2400;
  const proteinGoal = 150;
  const carbsGoal = 260;
  const fatGoal = 75;
  const glasses = game.waterGlassesByDate[selectedDateKey] ?? 0;

  const filteredFoods = FOOD_CATALOG.filter(f =>
    f.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="space-y-4 animate-page-enter pb-6">
      <div className="flex items-center justify-between gap-2">
        <IconButton aria-label="Back to Home" onClick={() => setSubView(null)}>
          <ArrowLeft className="w-4 h-4" />
        </IconButton>
        <span className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#B8A9D9]">
          Alchemist’s Fuel Table
        </span>
        <div className="w-11" />
      </div>

      {/* Horizontal Date Selector */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
        {dateTabs.map(dt => {
          const active = dt.key === selectedDateKey;
          return (
            <button
              key={dt.key}
              type="button"
              onClick={() => setSelectedDateKey(dt.key)}
              className={`flex-1 min-w-[60px] min-h-[56px] rounded-[16px] flex flex-col items-center justify-center border transition cursor-pointer ${
                active
                  ? 'bg-[#8B5CF6] border-[#A78BFA] text-white shadow-[0_6px_18px_rgba(139,92,246,0.45)]'
                  : 'bg-[#1A0F2E] border-[#A78BFA]/20 text-[#B8A9D9]'
              }`}
            >
              <span className="text-[11px] font-medium">{dt.dow}</span>
              <span className="font-rajdhani font-bold text-[17px] tabular-nums">{dt.num}</span>
            </button>
          );
        })}
      </div>

      {/* Calorie & Macro Rings */}
      <Card variant="highlighted" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <ProgressRing
            value={totals.calories}
            max={calorieGoal}
            size={112}
            strokeWidth={9}
            color="#8B5CF6"
          >
            <div>
              <div className="font-rajdhani font-bold text-[22px] text-[#F5F3FF] tabular-nums leading-none">
                {totals.calories}
              </div>
              <div className="text-[10px] text-[#B8A9D9] tabular-nums mt-0.5">
                / {calorieGoal} kcal
              </div>
            </div>
          </ProgressRing>

          <div className="flex-1 grid grid-cols-3 gap-2 text-center">
            {[
              { label: 'Protein', val: totals.protein, goal: proteinGoal, color: '#F43F5E' },
              { label: 'Carbs', val: totals.carbs, goal: carbsGoal, color: '#38BDF8' },
              { label: 'Fat', val: totals.fat, goal: fatGoal, color: '#FBBF24' },
            ].map(macro => (
              <div key={macro.label} className="flex flex-col items-center gap-1">
                <ProgressRing
                  value={macro.val}
                  max={macro.goal}
                  size={62}
                  strokeWidth={5}
                  color={macro.color}
                >
                  <span className="font-rajdhani font-bold text-[12px] text-[#F5F3FF] tabular-nums">
                    {macro.val}g
                  </span>
                </ProgressRing>
                <span className="text-[11px] text-[#B8A9D9]">{macro.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Feed Your Hero Protein Buff Banner */}
        <div className="p-3 rounded-[14px] bg-[#140B24] border border-[#34D399]/35 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12px]">
            <Sparkles className="w-4 h-4 text-[#34D399] shrink-0" />
            <span className="text-[#F5F3FF]">
              {totals.protein >= proteinGoal
                ? 'Feed Your Hero active: +10% XP Well Fed Buff!'
                : `Hit ${proteinGoal}g protein (${Math.max(0, proteinGoal - totals.protein)}g left) for +10% XP Buff`}
            </span>
          </div>
          <BadgeChip tone={totals.protein >= proteinGoal ? 'success' : 'muted'}>
            {Math.min(100, Math.round((totals.protein / proteinGoal) * 100))}%
          </BadgeChip>
        </div>
      </Card>

      {/* Water Tracker (8 glasses + wave fill) */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
              Hydration Elixir
            </h3>
            <p className="text-[12px] text-[#B8A9D9] tabular-nums">
              {glasses * 250} / 2,000 ml ({glasses}/8 glasses)
            </p>
          </div>
          <button
            type="button"
            onClick={() => addWaterGlass(selectedDateKey)}
            disabled={glasses >= 8}
            className="min-h-[44px] px-4 rounded-[14px] bg-[#38BDF8]/20 border border-[#38BDF8]/50 text-[#7DD3FC] font-rajdhani font-bold text-[13px] inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.95] disabled:opacity-45 transition"
          >
            <Droplets className="w-4 h-4" /> +250ml
          </button>
        </div>

        <div className="grid grid-cols-8 gap-2 pt-1">
          {Array.from({ length: 8 }).map((_, idx) => {
            const filled = idx < glasses;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Water glass ${idx + 1}`}
                onClick={() => addWaterGlass(selectedDateKey)}
                className={`h-11 rounded-b-[10px] rounded-t-[4px] border relative overflow-hidden cursor-pointer transition ${
                  filled ? 'border-[#38BDF8]' : 'border-white/15 bg-[#140B24]'
                }`}
              >
                {filled && (
                  <div
                    className="absolute inset-x-0 bottom-0 top-2 bg-[#38BDF8]/75 animate-water-wave"
                    style={{ borderTop: '2px solid #BAE6FD' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Meals Sections or Empty State */}
      {dayMeals.length === 0 ? (
        <EmptyState
          icon={<Utensils className="w-7 h-7" />}
          title="Your Hero Is Hungry!"
          message="Log your first meal for this date to fuel your stats and unlock buffs."
          ctaLabel="Log First Meal"
          onCta={() => setAddSheetSlot('breakfast')}
        />
      ) : null}

      <div className="space-y-3">
        {MEAL_SLOTS.map(slot => {
          const items = dayMeals.filter(m => m.slot === slot.id);
          const slotCals = items.reduce((s, m) => s + m.meal_data.calories, 0);
          return (
            <Card key={slot.id} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-rajdhani font-bold uppercase tracking-[0.06em] text-[15px] text-[#F5F3FF]">
                    {slot.label}
                  </h4>
                  <span className="text-[11px] text-[#7C6B9E] tabular-nums">
                    {slotCals} kcal logged
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setServings(1);
                    setSearchQuery('');
                    setAddSheetSlot(slot.id);
                  }}
                  className="min-h-[40px] px-3 rounded-[12px] bg-[#241540] border border-[#A78BFA]/35 text-[#DDD6FE] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-[0.95]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add food
                </button>
              </div>

              {items.map(entry => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 py-2 border-t border-white/5 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="text-[#F5F3FF] font-medium truncate">
                      {entry.meal_data.name}
                    </div>
                    <div className="text-[11px] text-[#B8A9D9] tabular-nums">
                      P {entry.meal_data.protein}g · C {entry.meal_data.carbs}g · F{' '}
                      {entry.meal_data.fat}g · {entry.meal_data.servings}x
                    </div>
                  </div>
                  <span className="font-rajdhani font-bold text-[14px] text-[#FDE68A] tabular-nums shrink-0">
                    {entry.meal_data.calories} kcal
                  </span>
                </div>
              ))}
            </Card>
          );
        })}
      </div>

      {/* Add Food Bottom Sheet */}
      <BottomSheet
        isOpen={addSheetSlot !== null}
        onClose={() => setAddSheetSlot(null)}
        title={`Add to ${addSheetSlot ? addSheetSlot.toUpperCase() : 'Meal'}`}
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7C6B9E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search foods (e.g. Salmon, Oats)..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full min-h-[46px] pl-10 pr-4 rounded-[14px] bg-[#140B24] border border-[#A78BFA]/25 text-[14px] text-[#F5F3FF] placeholder:text-[#7C6B9E]"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[12px] text-[#B8A9D9]">Servings Multiplier</span>
            <Stepper value={servings} onChange={setServings} min={1} max={4} step={1} unit="x" />
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {filteredFoods.map((food: FoodCatalogItem) => (
              <button
                key={food.id}
                type="button"
                onClick={() => {
                  if (!addSheetSlot) return;
                  logMeal(selectedDateKey, addSheetSlot, food, servings);
                  setAddSheetSlot(null);
                }}
                className="w-full p-3 rounded-[14px] bg-[#140B24] border border-white/10 hover:border-[#A78BFA] text-left flex items-center justify-between gap-2 cursor-pointer transition"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F5F3FF] truncate">
                    {food.name}
                  </div>
                  <div className="text-[11px] text-[#B8A9D9] tabular-nums">
                    {food.protein * servings}g protein · {food.servingLabel}
                  </div>
                </div>
                <span className="font-rajdhani font-bold text-[14px] text-[#FBBF24] tabular-nums shrink-0">
                  {food.calories * servings} kcal
                </span>
              </button>
            ))}
          </div>

          {/* Quick-Add Calories */}
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="text-[12px] font-rajdhani font-bold uppercase tracking-wider text-[#B8A9D9]">
              Quick-Add Custom Meal
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Name"
                placeholder="Post-workout snack"
                value={quickTitle}
                onChange={e => setQuickTitle(e.target.value)}
              />
              <Input
                label="Calories"
                type="number"
                value={String(quickCals)}
                onChange={e => setQuickCals(Math.max(50, Number(e.target.value) || 0))}
              />
            </div>
            <PrimaryButton
              onClick={() => {
                if (!addSheetSlot) return;
                logMeal(
                  selectedDateKey,
                  addSheetSlot,
                  {
                    id: `quick_${Date.now()}`,
                    name: quickTitle.trim() || 'Quick Calorie Entry',
                    calories: quickCals,
                    protein: Math.round((quickCals * 0.25) / 4),
                    carbs: Math.round((quickCals * 0.45) / 4),
                    fat: Math.round((quickCals * 0.3) / 9),
                    servingLabel: '1 portion',
                  },
                  1
                );
                setAddSheetSlot(null);
              }}
            >
              Add Custom Entry
            </PrimaryButton>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
