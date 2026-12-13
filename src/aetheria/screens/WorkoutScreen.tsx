import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Dumbbell,
  Flame,
  Pause,
  Play,
  Plus,
  Share2,
  SkipForward,
  Sparkles,
  Swords,
  Timer,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import { WORKOUT_PROGRAMS } from '../data/initialAetheriaData';
import type { WorkoutProgram } from '../data/aetheriaTypes';
import {
  BadgeChip,
  Card,
  DangerButton,
  IconButton,
  Input,
  Modal,
  PrimaryButton,
  ProgressBar,
  ProgressRing,
  SecondaryButton,
  Stepper,
} from '../components/ui';

type WorkoutStage = 'picker' | 'active' | 'complete';

export const WorkoutScreen: React.FC = () => {
  const { settings, completeWorkoutSession, setSubView, pushToast } = useAetheria();

  const [stage, setStage] = useState<WorkoutStage>('picker');
  const [program, setProgram] = useState<WorkoutProgram>(WORKOUT_PROGRAMS[0]);
  const [exIdx, setExIdx] = useState(0);
  const [setNum, setSetNum] = useState(1);
  const [currentWeight, setCurrentWeight] = useState(WORKOUT_PROGRAMS[0].exercises[0].weightKg);
  const [currentReps, setCurrentReps] = useState(WORKOUT_PROGRAMS[0].exercises[0].reps);

  const [elapsedSec, setElapsedSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const [restRemaining, setRestRemaining] = useState(0);
  const [completedExercises, setCompletedExercises] = useState<string[]>([]);
  const [totalVolumeKg, setTotalVolumeKg] = useState(0);
  const [liveXp, setLiveXp] = useState(0);

  const [showEndModal, setShowEndModal] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState('Dungeon Kettlebell Circuit');
  const [customExercise, setCustomExercise] = useState('Goblet Squat');
  const [summaryStats, setSummaryStats] = useState({
    durationSec: 0,
    volumeKg: 0,
    calories: 0,
    damage: 0,
    xp: 0,
    forgeXp: 0,
  });

  useEffect(() => {
    if (stage !== 'active' || paused) return;
    const id = setInterval(() => {
      setElapsedSec(s => s + 1);
      setRestRemaining(r => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [stage, paused]);

  const startProgram = (prog: WorkoutProgram) => {
    setProgram(prog);
    setExIdx(0);
    setSetNum(1);
    setCurrentWeight(prog.exercises[0]?.weightKg ?? 0);
    setCurrentReps(prog.exercises[0]?.reps ?? 10);
    setElapsedSec(0);
    setPaused(false);
    setRestRemaining(0);
    setCompletedExercises([]);
    setTotalVolumeKg(0);
    setLiveXp(25);
    setStage('active');
  };

  const finishWorkout = (finalVolume: number) => {
    const durationMin = Math.max(12, Math.round(elapsedSec / 60) || program.durationMin);
    const calories = Math.round(durationMin * 8.4 + finalVolume * 0.04);
    const damage = Math.round(program.bossDamageEstimate + finalVolume * 0.12);
    const earnedXp = program.xpReward + Math.round(liveXp * 0.25);
    const earnedForge = program.forgeXpReward;

    setSummaryStats({
      durationSec: elapsedSec || program.durationMin * 60,
      volumeKg: Math.round(finalVolume),
      calories,
      damage,
      xp: earnedXp,
      forgeXp: earnedForge,
    });

    completeWorkoutSession({
      title: program.title,
      durationSec: elapsedSec || program.durationMin * 60,
      volumeKg: Math.round(finalVolume),
      caloriesBurned: calories,
      xpEarned: earnedXp,
      forgeXpEarned: earnedForge,
      bossDamageDealt: damage,
    });
    setStage('complete');
  };

  const activeEx = program.exercises[exIdx] || program.exercises[0];

  const handleCompleteSet = () => {
    const effWeight = currentWeight > 0 ? currentWeight : 45;
    const setVolume = effWeight * currentReps;
    const nextVolume = totalVolumeKg + setVolume;
    setTotalVolumeKg(nextVolume);
    setLiveXp(x => x + 28);

    if (setNum < activeEx.sets) {
      setSetNum(s => s + 1);
      setRestRemaining(45);
      // Sound cue: set_complete_chime.wav
      return;
    }

    const nextCompleted = [...completedExercises, activeEx.id];
    setCompletedExercises(nextCompleted);

    if (exIdx + 1 < program.exercises.length) {
      const nextEx = program.exercises[exIdx + 1];
      setExIdx(i => i + 1);
      setSetNum(1);
      setCurrentWeight(nextEx.weightKg);
      setCurrentReps(nextEx.reps);
      setRestRemaining(60);
    } else {
      finishWorkout(nextVolume);
    }
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  /* ---------------- 1. WORKOUT PICKER ---------------- */
  if (stage === 'picker') {
    const recommended = WORKOUT_PROGRAMS[0];
    const customList = WORKOUT_PROGRAMS.slice(1);

    return (
      <div className="space-y-4 animate-page-enter pb-4">
        <div className="flex items-center justify-between gap-2">
          <IconButton aria-label="Back to Home" onClick={() => setSubView(null)}>
            <ArrowLeft className="w-4 h-4" />
          </IconButton>
          <span className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#B8A9D9]">
            Battle Training Grounds
          </span>
          <div className="w-11" />
        </div>

        {/* Recommended Quest */}
        <Card variant="highlighted" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <BadgeChip tone="gold" icon={<Sparkles className="w-3 h-3" />}>
              Today’s Recommended Quest
            </BadgeChip>
            <span className="text-[12px] font-rajdhani font-bold text-[#F5F3FF] tabular-nums">
              {recommended.durationMin} min
            </span>
          </div>

          <div>
            <h2 className="font-cinzel font-bold text-[22px] text-[#F5F3FF]">
              {recommended.title}
            </h2>
            <p className="text-[13px] text-[#B8A9D9] mt-1">
              {recommended.exercises.length} compound movements · Deals ~{recommended.bossDamageEstimate} Boss DMG
            </p>
          </div>

          <div className="flex items-center gap-4 text-[13px] font-rajdhani font-bold tabular-nums">
            <span className="text-[#DDD6FE]">+{recommended.xpReward} XP</span>
            <span className="text-[#FDE68A]">+{recommended.forgeXpReward} Forge XP</span>
          </div>

          <PrimaryButton
            onClick={() => startProgram(recommended)}
            leftIcon={<Play className="w-4 h-4 fill-current" />}
          >
            Start Today’s Quest
          </PrimaryButton>
        </Card>

        {/* Custom Program List */}
        <div className="flex items-center justify-between pt-1">
          <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
            Training Styles
          </h3>
          <button
            type="button"
            onClick={() => setCustomModalOpen(true)}
            className="text-[12px] font-semibold text-[#A78BFA] inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
          >
            <Plus className="w-3.5 h-3.5" /> Custom Session
          </button>
        </div>

        <div className="space-y-3">
          {customList.map(prog => (
            <Card key={prog.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <BadgeChip tone="violet">{prog.category}</BadgeChip>
                  <span className="text-[11px] text-[#7C6B9E] tabular-nums">
                    {prog.durationMin} min
                  </span>
                </div>
                <h4 className="font-rajdhani font-bold text-[17px] text-[#F5F3FF] mt-1.5 truncate">
                  {prog.title}
                </h4>
                <p className="text-[12px] text-[#B8A9D9] tabular-nums">
                  +{prog.xpReward} XP · +{prog.forgeXpReward} Forge XP
                </p>
              </div>
              <SecondaryButton onClick={() => startProgram(prog)} className="px-4 shrink-0">
                Start
              </SecondaryButton>
            </Card>
          ))}
        </div>

        {/* Custom Builder Modal */}
        <Modal
          isOpen={customModalOpen}
          onClose={() => setCustomModalOpen(false)}
          title="Custom Training Quest"
        >
          <div className="space-y-4">
            <Input
              label="Session Title"
              value={customName}
              onChange={e => setCustomName(e.target.value)}
            />
            <Input
              label="Primary Exercise"
              value={customExercise}
              onChange={e => setCustomExercise(e.target.value)}
            />
            <PrimaryButton
              onClick={() => {
                setCustomModalOpen(false);
                startProgram({
                  id: `prog_custom_${Date.now()}`,
                  title: customName.trim() || 'Custom Arena Session',
                  category: 'Custom',
                  durationMin: 25,
                  xpReward: 220,
                  forgeXpReward: 100,
                  bossDamageEstimate: 500,
                  exercises: [
                    {
                      id: 'ex-custom-1',
                      name: customExercise.trim() || 'Power Movement',
                      muscleGroup: 'Full Body',
                      sets: 3,
                      reps: 10,
                      weightKg: 20,
                      cue: 'Move with crisp control and steady breathing.',
                    },
                  ],
                });
              }}
            >
              Launch Custom Quest
            </PrimaryButton>
          </div>
        </Modal>
      </div>
    );
  }

  /* ---------------- 2. ACTIVE WORKOUT ---------------- */
  if (stage === 'active') {
    const unitLabel = settings.unitsWeight;
    const displayWeight =
      unitLabel === 'lb' ? Math.round(currentWeight * 2.205) : currentWeight;

    return (
      <div className="space-y-4 animate-page-enter pb-6">
        {/* Live Top Strip */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IconButton
              aria-label={paused ? 'Resume workout' : 'Pause workout'}
              onClick={() => setPaused(p => !p)}
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </IconButton>
            <div>
              <div className="text-[11px] text-[#B8A9D9]">{program.title}</div>
              <div className="font-rajdhani font-bold text-[18px] text-[#F5F3FF] tabular-nums flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-[#A78BFA]" />
                <span>{formatClock(elapsedSec)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <BadgeChip tone="gold" icon={<Sparkles className="w-3 h-3" />}>
              +{liveXp} XP
            </BadgeChip>
            <button
              type="button"
              onClick={() => setShowEndModal(true)}
              className="min-h-[40px] px-3 rounded-[12px] bg-[#F43F5E]/20 border border-[#F43F5E]/40 text-[#FDA4AF] text-[12px] font-rajdhani font-bold uppercase cursor-pointer"
            >
              End
            </button>
          </div>
        </div>

        {/* Active Exercise Card */}
        <Card variant="highlighted" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <BadgeChip tone="violet">
              Set {setNum} of {activeEx.sets}
            </BadgeChip>
            <span className="text-[12px] text-[#B8A9D9]">{activeEx.muscleGroup}</span>
          </div>

          <h2 className="font-cinzel font-bold text-[23px] text-[#F5F3FF] leading-tight">
            {activeEx.name}
          </h2>

          {/* Animated Exercise Form Visual */}
          <div className="h-32 rounded-[16px] bg-[#140B24] border border-[#A78BFA]/20 flex items-center justify-between px-4 overflow-hidden relative">
            <div className="max-w-[65%] z-10">
              <div className="text-[11px] font-rajdhani font-bold uppercase tracking-wider text-[#A78BFA]">
                Form Cue
              </div>
              <p className="text-[12px] text-[#B8A9D9] mt-1 leading-snug">{activeEx.cue}</p>
            </div>
            <div className="w-20 h-20 rounded-full bg-[#241540] border border-[#8B5CF6]/50 flex items-center justify-center relative shrink-0">
              <Dumbbell className="w-9 h-9 text-[#FBBF24] animate-bounce" />
            </div>
          </div>

          {/* Weight & Reps Steppers */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Stepper
              label={`Weight (${unitLabel})`}
              value={displayWeight}
              onChange={next =>
                setCurrentWeight(unitLabel === 'lb' ? Math.round(next / 2.205) : next)
              }
              min={0}
              max={400}
              step={unitLabel === 'lb' ? 5 : 2}
              unit={unitLabel}
            />
            <Stepper
              label="Reps"
              value={currentReps}
              onChange={setCurrentReps}
              min={1}
              max={60}
              step={1}
            />
          </div>

          <PrimaryButton
            onClick={handleCompleteSet}
            leftIcon={<Check className="w-5 h-5" />}
          >
            Complete Set
          </PrimaryButton>
        </Card>

        {/* Rest Timer Ring */}
        {restRemaining > 0 && (
          <Card className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <ProgressRing value={restRemaining} max={60} size={64} strokeWidth={5} color="#38BDF8">
                <span className="font-rajdhani font-bold text-[16px] tabular-nums text-[#F5F3FF]">
                  {restRemaining}s
                </span>
              </ProgressRing>
              <div>
                <div className="font-rajdhani font-bold text-[16px] text-[#F5F3FF]">
                  Recovery Rest Timer
                </div>
                <div className="text-[12px] text-[#B8A9D9]">Breathe deep before next set</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRestRemaining(r => r + 15)}
                className="min-h-[40px] px-3 rounded-xl bg-[#241540] border border-[#38BDF8]/40 text-[#7DD3FC] text-[12px] font-rajdhani font-bold cursor-pointer"
              >
                +15s
              </button>
              <button
                type="button"
                onClick={() => setRestRemaining(0)}
                aria-label="Skip rest"
                className="min-h-[40px] px-3 rounded-xl bg-[#140B24] border border-white/15 text-[#B8A9D9] text-[12px] font-rajdhani font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" /> Skip
              </button>
            </div>
          </Card>
        )}

        {/* Exercise Checklist Below */}
        <Card className="space-y-2.5">
          <h4 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[14px] text-[#B8A9D9]">
            Quest Sequence ({completedExercises.length}/{program.exercises.length})
          </h4>
          {program.exercises.map((ex, i) => {
            const done = completedExercises.includes(ex.id);
            const isCurrent = i === exIdx;
            return (
              <div
                key={ex.id}
                className={`flex items-center justify-between gap-2 p-2.5 rounded-[14px] ${
                  isCurrent ? 'bg-[#241540] border border-[#A78BFA]/45' : 'bg-[#140B24]/60'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      done
                        ? 'bg-[#34D399] text-[#0B0615]'
                        : isCurrent
                        ? 'bg-[#8B5CF6] text-white'
                        : 'bg-white/10 text-[#7C6B9E]'
                    }`}
                  >
                    {done ? '✓' : i + 1}
                  </span>
                  <span className="text-[13px] font-medium text-[#F5F3FF] truncate">
                    {ex.name}
                  </span>
                </div>
                <span className="text-[12px] font-rajdhani font-bold text-[#B8A9D9] tabular-nums shrink-0">
                  {ex.sets} × {ex.reps}
                </span>
              </div>
            );
          })}
        </Card>

        {/* Pause / End Confirmation Modal */}
        <Modal
          isOpen={showEndModal}
          onClose={() => setShowEndModal(false)}
          title="End Training Early?"
        >
          <div className="space-y-4">
            <p className="text-[13px] text-[#B8A9D9]">
              Finish now to bank your completed volume and boss damage, or resume your remaining sets.
            </p>
            <div className="space-y-2.5">
              <PrimaryButton onClick={() => finishWorkout(Math.max(400, totalVolumeKg))}>
                Finish & Claim Earned XP
              </PrimaryButton>
              <DangerButton
                fullWidth
                onClick={() => {
                  setShowEndModal(false);
                  setStage('picker');
                }}
              >
                Discard Session
              </DangerButton>
              <SecondaryButton fullWidth onClick={() => setShowEndModal(false)}>
                Resume Workout
              </SecondaryButton>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  /* ---------------- 3. QUEST COMPLETE CELEBRATION ---------------- */
  return (
    <div className="space-y-4 animate-page-enter pb-6 text-center relative overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        {Array.from({ length: 14 }).map((_, idx) => (
          <span
            key={idx}
            className="absolute w-2 h-2 rounded-sm"
            style={{
              left: `${(idx * 19 + 6) % 94}%`,
              top: `${(idx * 9) % 25}%`,
              backgroundColor: idx % 2 === 0 ? '#FBBF24' : '#8B5CF6',
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ['--tx' as any]: `${(idx % 2 === 0 ? 1 : -1) * 28}px`,
              animation: `confettiFall ${1.8 + (idx % 3) * 0.35}s ease-out infinite`,
            }}
          />
        ))}
      </div>

      <Card variant="highlighted" className="py-7 space-y-4 relative z-10">
        <div className="w-16 h-16 mx-auto rounded-full bg-[#34D399]/20 border border-[#34D399] flex items-center justify-center text-[#34D399] shadow-[0_0_28px_rgba(52,211,153,0.45)]">
          <Sparkles className="w-8 h-8" />
        </div>

        <div>
          <p className="font-rajdhani font-bold uppercase tracking-[0.18em] text-[12px] text-[#FBBF24]">
            {program.title}
          </p>
          <h2 className="font-cinzel font-bold text-[28px] text-[#F5F3FF] mt-1">
            QUEST COMPLETE
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 text-left">
          <div className="p-3 rounded-[16px] bg-[#140B24] border border-white/10">
            <div className="text-[11px] text-[#B8A9D9]">Duration</div>
            <div className="font-rajdhani font-bold text-[20px] text-[#F5F3FF] tabular-nums">
              {formatClock(summaryStats.durationSec)}
            </div>
          </div>
          <div className="p-3 rounded-[16px] bg-[#140B24] border border-white/10">
            <div className="text-[11px] text-[#B8A9D9]">Total Volume</div>
            <div className="font-rajdhani font-bold text-[20px] text-[#F5F3FF] tabular-nums">
              {summaryStats.volumeKg.toLocaleString()} kg
            </div>
          </div>
          <div className="p-3 rounded-[16px] bg-[#140B24] border border-white/10">
            <div className="text-[11px] text-[#B8A9D9]">Calories Burned</div>
            <div className="font-rajdhani font-bold text-[20px] text-[#FBBF24] tabular-nums flex items-center gap-1">
              <Flame className="w-4 h-4" />
              {summaryStats.calories} kcal
            </div>
          </div>
          <div className="p-3 rounded-[16px] bg-[#140B24] border border-[#F43F5E]/35">
            <div className="text-[11px] text-[#FDA4AF]">Boss Damage</div>
            <div className="font-rajdhani font-bold text-[20px] text-[#F43F5E] tabular-nums flex items-center gap-1">
              <Swords className="w-4 h-4" />-{summaryStats.damage} HP
            </div>
          </div>
        </div>

        <div className="p-4 rounded-[18px] bg-[#241540] border border-[#FBBF24]/50 flex items-center justify-around">
          <div>
            <div className="text-[11px] text-[#B8A9D9]">XP Earned</div>
            <div className="font-rajdhani font-bold text-[24px] text-[#DDD6FE] tabular-nums">
              +{summaryStats.xp}
            </div>
          </div>
          <div className="h-9 w-px bg-white/10" />
          <div>
            <div className="text-[11px] text-[#B8A9D9]">Forge XP</div>
            <div className="font-rajdhani font-bold text-[24px] text-[#FDE68A] tabular-nums flex items-center gap-1">
              <Coins className="w-5 h-5 text-[#FBBF24]" />+{summaryStats.forgeXp}
            </div>
          </div>
        </div>

        {/* Loot Drop Card */}
        <div className="p-3.5 rounded-[16px] bg-[#140B24] border border-[#A78BFA]/45 text-left flex items-center justify-between">
          <div>
            <div className="text-[10px] font-rajdhani font-bold uppercase tracking-widest text-[#A78BFA]">
              Loot Drop Revealed
            </div>
            <div className="font-cinzel font-bold text-[15px] text-[#FDE68A]">
              Obsidian Ember Shard
            </div>
          </div>
          <BadgeChip tone="gold">Rare Drop</BadgeChip>
        </div>

        <ProgressBar value={100} max={100} fillGradient="linear-gradient(90deg, #34D399, #8B5CF6)" />

        <div className="grid grid-cols-2 gap-3 pt-1">
          <SecondaryButton
            leftIcon={<Share2 className="w-4 h-4" />}
            onClick={() =>
              pushToast({
                title: 'Quest Summary Copied',
                subtitle: 'Ready to share with Vanguard of Aetheria!',
                tone: 'violet',
              })
            }
          >
            Share
          </SecondaryButton>
          <PrimaryButton onClick={() => setSubView(null)}>Back to Home</PrimaryButton>
        </div>
      </Card>
    </div>
  );
};
