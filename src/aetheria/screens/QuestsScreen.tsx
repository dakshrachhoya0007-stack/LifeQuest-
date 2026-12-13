import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Coins,
  Dumbbell,
  Lock,
  ShoppingBag,
  Sparkles,
  Star,
  Utensils,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import type { AetheriaQuest, QuestCategory, QuestTier } from '../data/aetheriaTypes';
import {
  BadgeChip,
  BottomSheet,
  Card,
  EmptyState,
  PrimaryButton,
  ProgressBar,
  QuestCard,
  SecondaryButton,
  SegmentedControl,
} from '../components/ui';

export const QuestsScreen: React.FC = () => {
  const { game, acceptQuest, completeQuest, setSubView } = useAetheria();
  const [tier, setTier] = useState<QuestTier>('daily');
  const [categoryFilter, setCategoryFilter] = useState<'all' | QuestCategory>('all');
  const [selectedQuest, setSelectedQuest] = useState<AetheriaQuest | null>(null);

  const filteredQuests = useMemo(
    () =>
      game.quests.filter(q => {
        if (q.tier !== tier) return false;
        if (categoryFilter !== 'all' && q.category !== categoryFilter) return false;
        return true;
      }),
    [game.quests, tier, categoryFilter]
  );

  return (
    <div className="space-y-4 animate-page-enter">
      {/* Segmented Control: Daily | Weekly | Epic */}
      <SegmentedControl
        options={[
          { id: 'daily', label: 'Daily' },
          { id: 'weekly', label: 'Weekly' },
          { id: 'epic', label: 'Epic' },
        ]}
        value={tier}
        onChange={setTier}
      />

      {/* Category Filter Chips + Armory Shortcut */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
        <div className="flex items-center gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'workout', label: 'Workout' },
            { id: 'nutrition', label: 'Nutrition' },
            { id: 'habits', label: 'Habits' },
          ].map(chip => {
            const active = categoryFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setCategoryFilter(chip.id as 'all' | QuestCategory)}
                className={`min-h-[38px] px-3.5 rounded-full text-[12px] font-semibold border whitespace-nowrap cursor-pointer transition ${
                  active
                    ? 'bg-[#8B5CF6] border-[#A78BFA] text-white shadow-[0_4px_14px_rgba(139,92,246,0.4)]'
                    : 'bg-[#1A0F2E] border-[#A78BFA]/20 text-[#B8A9D9] hover:text-[#F5F3FF]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSubView('armory')}
          className="min-h-[38px] px-3 rounded-full bg-[#241540] border border-[#FBBF24]/40 text-[#FDE68A] text-[12px] font-rajdhani font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5 text-[#FBBF24]" />
          <span>Armory</span>
        </button>
      </div>

      {/* Quests List */}
      {filteredQuests.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-6 h-6" />}
          title="No Matching Quests"
          message="Try another filter to reveal available quests in Aetheria."
          ctaLabel="Show All"
          onCta={() => setCategoryFilter('all')}
        />
      ) : (
        <div className="space-y-3">
          {filteredQuests.map(quest => {
            const icon =
              quest.category === 'workout' ? (
                <Dumbbell className="w-5 h-5" />
              ) : quest.category === 'nutrition' ? (
                <Utensils className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              );

            const accent =
              quest.category === 'workout'
                ? '#F43F5E'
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
                expiresIn={quest.expiresIn}
                accentColor={accent}
                onClick={() => setSelectedQuest(quest)}
              />
            );
          })}
        </div>
      )}

      {/* Quest Detail BottomSheet */}
      <BottomSheet
        isOpen={selectedQuest !== null}
        onClose={() => setSelectedQuest(null)}
        title="Quest Scroll"
      >
        {selectedQuest && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <BadgeChip tone={selectedQuest.status === 'done' ? 'success' : 'violet'}>
                {selectedQuest.tier.toUpperCase()} · {selectedQuest.status.replace('_', ' ').toUpperCase()}
              </BadgeChip>
              <span className="inline-flex items-center gap-0.5 text-[#FBBF24]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-3.5 h-3.5 ${
                      i < selectedQuest.difficulty ? 'fill-[#FBBF24]' : 'text-[#7C6B9E]/35'
                    }`}
                  />
                ))}
              </span>
            </div>

            <div>
              <h4 className="font-cinzel font-bold text-[20px] text-[#F5F3FF]">
                {selectedQuest.title}
              </h4>
              <p className="text-[13px] text-[#B8A9D9] mt-1.5 leading-relaxed">
                {selectedQuest.description}
              </p>
            </div>

            <ProgressBar
              value={selectedQuest.progress}
              max={selectedQuest.target}
              leftLabel="Quest Progress"
              rightLabel={`${selectedQuest.progress} / ${selectedQuest.target}`}
            />

            <Card className="space-y-2.5">
              <div className="text-[12px] font-rajdhani font-bold uppercase tracking-wider text-[#B8A9D9]">
                Requirements
              </div>
              {selectedQuest.requirements.map(req => (
                <div key={req.id} className="flex items-center gap-2.5 text-[13px]">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                      req.completed
                        ? 'bg-[#34D399]/20 border-[#34D399] text-[#34D399]'
                        : 'bg-[#140B24] border-white/20 text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                  <span className={req.completed ? 'text-[#B8A9D9] line-through' : 'text-[#F5F3FF]'}>
                    {req.label}
                  </span>
                </div>
              ))}
            </Card>

            <Card variant="highlighted" className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#B8A9D9]">Quest Rewards</span>
              <div className="flex items-center gap-3 font-rajdhani font-bold text-[14px] tabular-nums">
                <span className="text-[#DDD6FE] inline-flex items-center gap-1">
                  <Sparkles className="w-4 h-4 text-[#A78BFA]" />+{selectedQuest.xpReward} XP
                </span>
                <span className="text-[#FDE68A] inline-flex items-center gap-1">
                  <Coins className="w-4 h-4 text-[#FBBF24]" />+{selectedQuest.forgeXpReward}
                </span>
              </div>
            </Card>

            {selectedQuest.lootLabel && (
              <div className="text-[12px] text-[#FDE68A] font-medium">
                Bonus Loot Drop: {selectedQuest.lootLabel}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              {selectedQuest.status === 'locked' ? (
                <SecondaryButton fullWidth disabled leftIcon={<Lock className="w-4 h-4" />}>
                  Reach Required Level to Unlock
                </SecondaryButton>
              ) : selectedQuest.status === 'done' ? (
                <SecondaryButton fullWidth disabled leftIcon={<Check className="w-4 h-4" />}>
                  Quest Already Claimed
                </SecondaryButton>
              ) : (
                <>
                  {selectedQuest.status === 'available' && (
                    <SecondaryButton
                      fullWidth
                      onClick={() => {
                        acceptQuest(selectedQuest.id);
                        setSelectedQuest({ ...selectedQuest, status: 'in_progress' });
                      }}
                    >
                      Accept Quest
                    </SecondaryButton>
                  )}

                  <PrimaryButton
                    onClick={() => {
                      completeQuest(selectedQuest.id);
                      setSelectedQuest(null);
                    }}
                  >
                    Complete Quest Now
                  </PrimaryButton>

                  {selectedQuest.targetSubView && (
                    <SecondaryButton
                      fullWidth
                      onClick={() => {
                        const target = selectedQuest.targetSubView;
                        setSelectedQuest(null);
                        if (target) setSubView(target);
                      }}
                    >
                      Open {selectedQuest.category} Screen
                    </SecondaryButton>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
