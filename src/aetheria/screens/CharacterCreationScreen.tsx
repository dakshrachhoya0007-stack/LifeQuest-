import React, { useState } from 'react';
import { ArrowLeft, Check, Sparkles } from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import {
  HAIR_STYLES,
  HERO_CLASS_OPTIONS,
  OUTFIT_COLORS,
  SKIN_TONES,
} from '../data/initialAetheriaData';
import type { DietTypeId, HeroClassId, HeroGoalId } from '../data/aetheriaTypes';
import {
  BadgeChip,
  Card,
  IconButton,
  PrimaryButton,
  SecondaryButton,
  Stepper,
} from '../components/ui';

export const CharacterCreationScreen: React.FC = () => {
  const { profile, finishCharacterCreation, setRoute } = useAetheria();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [bornReveal, setBornReveal] = useState(false);

  const [heroClass, setHeroClass] = useState<HeroClassId>(profile.heroClass || 'warrior');
  const [skinTone, setSkinTone] = useState(profile.appearance.skinTone);
  const [hairStyle, setHairStyle] = useState(profile.appearance.hairStyle);
  const [outfitColor, setOutfitColor] = useState(profile.appearance.outfitColor || '#8B5CF6');

  const [age, setAge] = useState(profile.bodyGoals.age);
  const [heightCm, setHeightCm] = useState(profile.bodyGoals.heightCm);
  const [weightKg, setWeightKg] = useState(profile.bodyGoals.weightKg);
  const [goal, setGoal] = useState<HeroGoalId>(profile.bodyGoals.goal);
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState(profile.bodyGoals.workoutsPerWeek);
  const [dietType, setDietType] = useState<DietTypeId>(profile.bodyGoals.dietType);

  const selectedClassObj =
    HERO_CLASS_OPTIONS.find(c => c.id === heroClass) || HERO_CLASS_OPTIONS[0];

  const handleBirth = () => {
    setBornReveal(true);
    setTimeout(() => {
      finishCharacterCreation({
        heroClass,
        avatar_url: selectedClassObj.portraitUrl,
        appearance: { skinTone, hairStyle, outfitColor },
        bodyGoals: { age, heightCm, weightKg, goal, workoutsPerWeek, dietType },
      });
    }, 1600);
  };

  if (bornReveal) {
    return (
      <div className="min-h-screen bg-[#0B0615] text-[#F5F3FF] flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(139,92,246,0.42), transparent 65%)',
          }}
        />
        <div className="relative z-10 max-w-sm space-y-5 animate-sheet-up">
          <div className="w-32 h-32 mx-auto rounded-full overflow-hidden border-2 border-[#FBBF24] shadow-[0_0_48px_rgba(251,191,36,0.45)]">
            <img
              src={selectedClassObj.portraitUrl}
              alt={selectedClassObj.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <p className="font-rajdhani font-bold uppercase tracking-[0.22em] text-[13px] text-[#FBBF24]">
            {selectedClassObj.name} Awakened
          </p>
          <h2 className="font-cinzel font-bold text-[30px] leading-tight text-[#F5F3FF]">
            Your hero is born
          </h2>
          <p className="text-[14px] text-[#B8A9D9]">
            Welcome to Aetheria, {profile.username}. Entering your Citadel Dashboard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0615] text-[#F5F3FF] px-5 pt-6 pb-10 pb-safe max-w-lg mx-auto flex flex-col">
      {/* Header with Back & Step Dots */}
      <div className="flex items-center justify-between mb-6">
        <IconButton
          aria-label="Previous step"
          onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2) : setRoute('auth'))}
        >
          <ArrowLeft className="w-4 h-4" />
        </IconButton>

        <div className="flex items-center gap-2" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map(idx => (
            <span
              key={idx}
              className={`h-2 rounded-full transition-all duration-200 ${
                idx === step
                  ? 'w-8 bg-[#8B5CF6] shadow-[0_0_12px_rgba(139,92,246,0.8)]'
                  : idx < step
                  ? 'w-2.5 bg-[#34D399]'
                  : 'w-2.5 bg-white/15'
              }`}
            />
          ))}
        </div>

        <span className="font-rajdhani font-bold text-[13px] text-[#B8A9D9] tabular-nums">
          {step}/3
        </span>
      </div>

      {/* Step 1: Choose Class */}
      {step === 1 && (
        <div className="flex-1 flex flex-col justify-between gap-5 animate-page-enter">
          <div>
            <p className="font-rajdhani font-bold uppercase tracking-[0.12em] text-[12px] text-[#A78BFA]">
              Step 1 · Choose Class
            </p>
            <h1 className="font-cinzel font-bold text-[24px] mt-1">Select Your Path</h1>
            <p className="text-[13px] text-[#B8A9D9] mt-1">
              Swipe or tap a class card to claim your passive bonus.
            </p>

            <div className="mt-4 flex gap-3 overflow-x-auto pb-2 snap-x">
              {HERO_CLASS_OPTIONS.map(cls => {
                const selected = cls.id === heroClass;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setHeroClass(cls.id)}
                    className={`min-w-[265px] snap-center text-left rounded-[22px] p-4 transition-all duration-200 cursor-pointer relative ${
                      selected ? 'aetheria-glass-glow' : 'aetheria-glass opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="relative h-44 rounded-[16px] overflow-hidden mb-3 bg-[#140B24]">
                      <img
                        src={cls.portraitUrl}
                        alt={cls.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#1A0F2E] via-transparent to-transparent" />
                      {selected && (
                        <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#8B5CF6] text-white flex items-center justify-center shadow">
                          <Check className="w-4 h-4" />
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-cinzel font-bold text-[19px] text-[#F5F3FF]">{cls.name}</h3>
                      <BadgeChip tone="gold">{cls.passiveBonus}</BadgeChip>
                    </div>
                    <p className="text-[12px] text-[#A78BFA] font-medium mt-0.5">{cls.title}</p>
                    <p className="text-[13px] text-[#B8A9D9] mt-2 leading-relaxed">
                      {cls.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <PrimaryButton onClick={() => setStep(2)}>Continue to Appearance</PrimaryButton>
        </div>
      )}

      {/* Step 2: Avatar Customization */}
      {step === 2 && (
        <div className="flex-1 flex flex-col justify-between gap-5 animate-page-enter">
          <div className="space-y-5">
            <div>
              <p className="font-rajdhani font-bold uppercase tracking-[0.12em] text-[12px] text-[#A78BFA]">
                Step 2 · Customize Hero
              </p>
              <h1 className="font-cinzel font-bold text-[24px] mt-1">Forge Your Visage</h1>
            </div>

            {/* Live Hero Preview */}
            <Card variant="highlighted" className="flex flex-col items-center py-5 text-center">
              <div
                className="w-28 h-28 rounded-full p-1 transition-all duration-300"
                style={{
                  background: `linear-gradient(135deg, ${outfitColor}, #FBBF24)`,
                  boxShadow: `0 0 36px ${outfitColor}66`,
                }}
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-[#140B24] relative">
                  <img
                    src={selectedClassObj.portraitUrl}
                    alt={profile.username}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 mix-blend-color opacity-25"
                    style={{ backgroundColor: outfitColor }}
                  />
                </div>
              </div>
              <div className="mt-3 font-cinzel font-bold text-[18px]">{profile.username}</div>
              <div className="text-[12px] text-[#B8A9D9]">
                {selectedClassObj.name} · {hairStyle}
              </div>
            </Card>

            {/* Skin Tone */}
            <Card className="space-y-4">
              <div>
                <div className="text-[12px] font-medium text-[#B8A9D9] mb-2">Skin Tone</div>
                <div className="flex items-center gap-3">
                  {SKIN_TONES.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSkinTone(t.hex)}
                      aria-label={t.label}
                      className={`w-11 h-11 rounded-full transition-transform cursor-pointer ${
                        skinTone === t.hex
                          ? 'ring-2 ring-[#FBBF24] ring-offset-2 ring-offset-[#1A0F2E] scale-110'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: t.hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Hair Style */}
              <div>
                <div className="text-[12px] font-medium text-[#B8A9D9] mb-2">Hair Style</div>
                <div className="grid grid-cols-2 gap-2">
                  {HAIR_STYLES.map(style => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setHairStyle(style)}
                      className={`min-h-[44px] px-3 rounded-[14px] text-[12px] font-medium border cursor-pointer transition ${
                        hairStyle === style
                          ? 'bg-[#8B5CF6]/25 border-[#A78BFA] text-[#F5F3FF]'
                          : 'bg-[#140B24] border-white/10 text-[#B8A9D9]'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              {/* Outfit Color */}
              <div>
                <div className="text-[12px] font-medium text-[#B8A9D9] mb-2">Armor Trim Color</div>
                <div className="flex items-center gap-3">
                  {OUTFIT_COLORS.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setOutfitColor(c.hex)}
                      aria-label={c.label}
                      className={`w-11 h-11 rounded-full transition-transform cursor-pointer ${
                        outfitColor === c.hex
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1A0F2E] scale-110'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
            </Card>
          </div>

          <div className="flex gap-3">
            <SecondaryButton onClick={() => setStep(1)} className="px-5">
              Back
            </SecondaryButton>
            <PrimaryButton onClick={() => setStep(3)}>Continue to Goals</PrimaryButton>
          </div>
        </div>
      )}

      {/* Step 3: Body & Goals */}
      {step === 3 && (
        <div className="flex-1 flex flex-col justify-between gap-5 animate-page-enter">
          <div className="space-y-4">
            <div>
              <p className="font-rajdhani font-bold uppercase tracking-[0.12em] text-[12px] text-[#A78BFA]">
                Step 3 · Body & Quests
              </p>
              <h1 className="font-cinzel font-bold text-[24px] mt-1">Calibrate Your Stats</h1>
            </div>

            <Card className="grid grid-cols-2 gap-4">
              <Stepper label="Age" value={age} onChange={setAge} min={14} max={90} unit="yr" />
              <Stepper
                label="Height"
                value={heightCm}
                onChange={setHeightCm}
                min={130}
                max={225}
                unit="cm"
              />
              <Stepper
                label="Weight"
                value={weightKg}
                onChange={setWeightKg}
                min={35}
                max={200}
                unit="kg"
              />
              <Stepper
                label="Workouts / wk"
                value={workoutsPerWeek}
                onChange={setWorkoutsPerWeek}
                min={1}
                max={7}
                unit="x"
              />
            </Card>

            <Card className="space-y-3">
              <div className="text-[12px] font-medium text-[#B8A9D9]">Primary Training Goal</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'lose_fat', label: 'Lose Fat' },
                  { id: 'build_muscle', label: 'Build Muscle' },
                  { id: 'stay_fit', label: 'Stay Fit' },
                ].map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGoal(item.id as HeroGoalId)}
                    className={`min-h-[44px] px-2 rounded-[14px] text-[12px] font-semibold border cursor-pointer transition ${
                      goal === item.id
                        ? 'bg-[#8B5CF6]/25 border-[#A78BFA] text-[#F5F3FF]'
                        : 'bg-[#140B24] border-white/10 text-[#B8A9D9]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="text-[12px] font-medium text-[#B8A9D9] pt-1">Diet Preference</div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'balanced', label: 'Balanced' },
                  { id: 'high_protein', label: 'High Protein' },
                  { id: 'plant_forward', label: 'Plant-Forward' },
                  { id: 'keto', label: 'Low-Carb / Keto' },
                ].map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDietType(item.id as DietTypeId)}
                    className={`min-h-[44px] px-3 rounded-[14px] text-[12px] font-semibold border cursor-pointer transition ${
                      dietType === item.id
                        ? 'bg-[#34D399]/20 border-[#34D399]/60 text-[#F5F3FF]'
                        : 'bg-[#140B24] border-white/10 text-[#B8A9D9]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </Card>
          </div>

          <PrimaryButton
            onClick={handleBirth}
            leftIcon={<Sparkles className="w-4 h-4 text-[#FBBF24]" />}
          >
            Awaken Hero
          </PrimaryButton>
        </div>
      )}
    </div>
  );
};
