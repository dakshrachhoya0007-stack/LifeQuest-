import React, { useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  aetheriaCitadelKingdomImg,
  aetheriaForegroundTerraceImg,
  bossVoidStalkerImg,
  getHeroArtwork,
  heroAetheriaWorldImg,
} from '../../assets/images';
import { PLAYABLE_HEROES, RPG_ATTRIBUTE_META } from '../../data/heroesData';
import { PlayableHeroId } from '../../types/game';
import { AtmosphereParticlesCanvas } from '../Dashboard/AtmosphereParticlesCanvas';
import { RpgScrollReveal } from '../Motion/RpgMotionPrimitives';
import { useGame } from '../../context/GameContext';
import { PREMIUM_BENEFITS_CATALOG } from '../../data/premiumPricingData';
import { PremiumCounterBanner } from '../Premium/PremiumCounterBanner';
import {
  Activity,
  ArrowDown,
  Award,
  Camera,
  Check,
  Compass,
  Dumbbell,
  Flag,
  Flame,
  Menu,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';

import { GoldenWorldTreeEmblem } from '../Brand/GoldenWorldTreeEmblem';
export { GoldenWorldTreeEmblem };

interface WelcomeLandingProps {
  onStartJourney: () => void;
  onReturningPlayer: () => void;
}

export const WelcomeLanding: React.FC<WelcomeLandingProps> = ({
  onStartJourney,
  onReturningPlayer,
}) => {
  const {
    premiumCampaign,
    premiumLoading,
    refreshPremiumCampaign,
    requestPreRegisterFlow,
  } = useGame();
  const [selectedPreviewHeroId, setSelectedPreviewHeroId] = useState<PlayableHeroId>('fallen_knight');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const prefersReduced = useReducedMotion();

  const previewHero =
    PLAYABLE_HEROES.find(h => h.id === selectedPreviewHeroId) || PLAYABLE_HEROES[0];

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#050609] text-[#F5F7FA] selection:bg-[#00E5FF] selection:text-[#050609]">
      {/* Sticky Single-Row Top Bar */}
      <header className="sticky top-0 z-40 w-full bg-[#0B1018]/94 backdrop-blur-md border-b border-[#1C2935] shadow-[0_6px_30px_rgba(0,0,0,0.75)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Emblem + Wordmark */}
          <a
            href="#top"
            onClick={e => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-3 shrink-0 group focus:outline-none"
          >
            <GoldenWorldTreeEmblem className="w-9 h-9 transition-transform duration-300 group-hover:scale-105" />
            <div className="flex flex-col">
              <span className="font-['Space_Grotesk'] font-bold tracking-[0.16em] text-base sm:text-lg text-[#F5F7FA] group-hover:text-[#00E5FF] transition-colors whitespace-nowrap leading-none">
                LIFEQUEST
              </span>
              <span className="text-[10px] uppercase tracking-[0.18em] text-[#687586] font-semibold whitespace-nowrap mt-1">
                Performance RPG System
              </span>
            </div>
          </a>

          {/* Zone 2: Section Nav Links */}
          <nav
            aria-label="Explore LIFEQUEST sections"
            className="hidden md:flex items-center gap-7 text-xs font-['Space_Grotesk'] font-semibold tracking-wider uppercase text-[#A3AFBF]"
          >
            {[
              { id: 'world', label: 'System' },
              { id: 'heroes', label: 'Operatives' },
              { id: 'quests', label: 'Training' },
              { id: 'progression', label: 'Telemetry' },
              { id: 'social', label: 'Network' },
              { id: 'premium', label: 'Premium' },
            ].map(link => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="whitespace-nowrap shrink-0 hover:text-[#00E5FF] transition-colors cursor-pointer"
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary CTA + Mobile Toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onReturningPlayer}
              className="lq-btn lq-btn-secondary hidden sm:inline-block px-3.5 py-2 rounded-lg text-xs font-['Space_Grotesk'] font-semibold tracking-wider uppercase whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onStartJourney}
              className="lq-btn lq-btn-primary px-4 sm:px-5 py-2.5 rounded-lg font-['Space_Grotesk'] font-bold text-xs tracking-wider uppercase whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch System
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(v => !v)}
              className="md:hidden p-2 rounded-lg bg-[#111A24] border border-[#1C2935] text-[#00E5FF] cursor-pointer"
              aria-label="Toggle section menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#1C2935] bg-[#0B1018] px-4 py-4 flex flex-col gap-3">
            {[
              { id: 'world', label: 'System' },
              { id: 'heroes', label: 'Operatives' },
              { id: 'quests', label: 'Training' },
              { id: 'progression', label: 'Telemetry' },
              { id: 'social', label: 'Network' },
              { id: 'premium', label: 'Premium' },
            ].map(link => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="text-left text-xs font-['Space_Grotesk'] font-semibold uppercase tracking-widest text-[#F5F7FA] hover:text-[#00E5FF] py-1 cursor-pointer"
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onReturningPlayer}
              className="text-left text-xs font-['Space_Grotesk'] font-semibold uppercase tracking-widest text-[#00E5FF] pt-2 border-t border-[#1C2935] cursor-pointer"
            >
              Sign In to Existing Account
            </button>
          </div>
        )}
      </header>

      {/* 1. FUTURISTIC HERO SECTION */}
      <section
        id="top"
        className="relative min-h-[86vh] flex items-center justify-center overflow-hidden border-b border-[#1C2935]"
      >
        <div className="absolute inset-0 bg-[#050609]">
          <img
            src={aetheriaCitadelKingdomImg}
            alt="LIFEQUEST Cyber Performance Grid"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-30 scale-[1.03] saturate-50"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 35%, rgba(0, 229, 255, 0.14) 0%, rgba(11, 16, 24, 0.90) 56%, #050609 100%)',
            }}
          />
          <div className="absolute inset-0 cyber-grid-backdrop opacity-25" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#050609] to-transparent" />
          <AtmosphereParticlesCanvas qualityMode="rich" reducedMotion={Boolean(prefersReduced)} />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-20 sm:py-28 text-center flex flex-col items-center">
          <div className="mb-6 flex flex-col items-center gap-3">
            <GoldenWorldTreeEmblem className="w-16 h-16 sm:w-20 sm:h-20 drop-shadow-[0_0_22px_rgba(0,229,255,0.35)]" />
            <p className="text-[11px] sm:text-xs font-mono font-semibold uppercase tracking-[0.26em] text-[#00E5FF]">
              Future Performance Platform · Fitness RPG Engine
            </p>
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-['Space_Grotesk'] font-bold tracking-tight text-[#F5F7FA] leading-[1.05] max-w-4xl">
            UPGRADE REAL-WORLD FITNESS INTO{' '}
            <span className="bg-gradient-to-r from-[#00E5FF] via-[#F5F7FA] to-[#A3FF12] bg-clip-text text-transparent">
              MEASURED POWER
            </span>
          </h1>

          <p className="mt-5 text-base sm:text-lg text-[#A3AFBF] max-w-xl leading-relaxed font-normal">
            Convert workouts, AI camera reps, and nutrition discipline into live XP, skill progression, and competitive combat.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto">
            <button
              type="button"
              onClick={onStartJourney}
              className="lq-btn lq-btn-primary w-full sm:w-auto px-8 py-4 rounded-xl font-['Space_Grotesk'] font-bold text-sm sm:text-base tracking-wider uppercase hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
            >
              Start Training
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('world')}
              className="lq-btn lq-btn-secondary w-full sm:w-auto px-8 py-4 rounded-xl font-['Space_Grotesk'] font-semibold text-sm sm:text-base tracking-wider uppercase flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              Explore Platform
              <ArrowDown className="w-4 h-4 text-[#00E5FF]" />
            </button>
          </div>

          <p className="mt-6 text-xs text-[#687586] font-mono tracking-wide">
            5 Operatives · On-Device Vision AI · 100-Floor Combat Trials · Zero Mock Data
          </p>
        </div>
      </section>

      {/* 2. SYSTEM OVERVIEW SECTION */}
      <section
        id="world"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-b border-[#1C2935]"
      >
        <RpgScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="text-xs font-mono font-semibold uppercase tracking-[0.22em] text-[#00E5FF] block">
                01 · Core Architecture
              </span>
              <h2 className="text-3xl sm:text-4xl font-['Space_Grotesk'] font-bold text-[#F5F7FA] leading-tight">
                REAL EFFORT DRIVES EVERY SYSTEM
              </h2>
              <p className="text-sm sm:text-base text-[#A3AFBF] leading-relaxed">
                Every verified set, meal log, and daily protocol upgrades your attributes, unlocks skill nodes, and scales combat output.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="lq-card lq-card-interactive p-4 rounded-xl space-y-1">
                  <Compass className="w-4 h-4 text-[#00E5FF]" />
                  <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                    5 Sector Campaigns
                  </h3>
                  <p className="text-xs text-[#A3AFBF]">
                    Advance through five structured tiers powered by daily consistency.
                  </p>
                </div>
                <div className="lq-card lq-card-interactive p-4 rounded-xl space-y-1">
                  <Activity className="w-4 h-4 text-[#A3FF12]" />
                  <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                    Live Telemetry Loop
                  </h3>
                  <p className="text-xs text-[#A3AFBF]">
                    Clear boss sectors, track personal records, and climb global rankings.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-2xl overflow-hidden border border-[#1C2935] bg-[#0B1018] shadow-[0_20px_50px_rgba(0,0,0,0.88)] aspect-[16/10]">
                <img
                  src={heroAetheriaWorldImg}
                  alt="LIFEQUEST System Sector"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover saturate-75"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050609] via-transparent to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[#00E5FF] block">
                      Performance Sector
                    </span>
                    <p className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                      Verified Real-World Progression
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </RpgScrollReveal>
      </section>

      {/* 3. OPERATIVES / HEROES SECTION */}
      <section
        id="heroes"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-b border-[#1C2935] space-y-10"
      >
        <RpgScrollReveal className="space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-mono font-semibold uppercase tracking-[0.22em] text-[#00E5FF] block">
                02 · Playable Operatives
              </span>
              <h2 className="text-3xl sm:text-4xl font-['Space_Grotesk'] font-bold text-[#F5F7FA]">
                SELECT YOUR COMBAT ARCHETYPE
              </h2>
              <p className="text-sm sm:text-base text-[#A3AFBF]">
                Inspect all five operatives before locking your permanent profile build.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartJourney}
              className="lq-btn lq-btn-secondary self-start md:self-auto px-5 py-2.5 rounded-xl text-xs font-['Space_Grotesk'] font-semibold uppercase tracking-wider whitespace-nowrap cursor-pointer"
            >
              Claim Operative
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {PLAYABLE_HEROES.map(hero => {
              const isSelected = hero.id === previewHero.id;
              return (
                <button
                  key={hero.id}
                  type="button"
                  onClick={() => setSelectedPreviewHeroId(hero.id)}
                  className={`group rounded-2xl overflow-hidden border text-left transition-all bg-[#0B1018] cursor-pointer ${
                    isSelected
                      ? 'border-[#00E5FF] ring-1 ring-[#00E5FF]/50 -translate-y-1 shadow-[0_12px_28px_rgba(0,229,255,0.2)]'
                      : 'border-[#1C2935] hover:border-[#00E5FF]/55'
                  }`}
                >
                  <div className="relative aspect-[3/4] overflow-hidden bg-[#050609]">
                    <img
                      src={getHeroArtwork(hero.id)}
                      alt={`${hero.name} — ${hero.archetype}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#050609] via-[#050609]/80 to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#00E5FF] block">
                        {hero.mappedClass}
                      </span>
                      <span className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] block truncate">
                        {hero.name}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lq-card rounded-2xl p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4 flex justify-center">
              <div className="relative w-full max-w-[300px] aspect-[3/4] rounded-2xl overflow-hidden border border-[#1C2935] bg-[#050609] shadow-2xl">
                <img
                  key={previewHero.id}
                  src={getHeroArtwork(previewHero.id)}
                  alt={previewHero.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
                <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#050609] to-transparent" />
              </div>
            </div>

            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#1C2935] pb-3.5">
                <div>
                  <h3 className="font-['Space_Grotesk'] font-bold text-2xl sm:text-3xl text-[#F5F7FA]">
                    {previewHero.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#00E5FF] font-medium mt-0.5">
                    {previewHero.title} · {previewHero.archetype}
                  </p>
                </div>
                <span className="text-xs font-mono uppercase tracking-widest text-[#A3AFBF]">
                  Class: {previewHero.mappedClass}
                </span>
              </div>

              <p className="text-sm text-[#A3AFBF] leading-relaxed">
                {previewHero.greatFallOrigin}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {previewHero.abilities.map(ab => (
                  <div
                    key={ab.name}
                    className="p-3.5 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-1"
                  >
                    <span className="text-xs font-['Space_Grotesk'] font-bold text-[#F5F7FA] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[#00E5FF]" />
                      {ab.name}
                    </span>
                    <p className="text-xs text-[#A3AFBF] leading-relaxed">{ab.description}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 text-xs">
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-[#00E5FF] block">
                    Strengths
                  </span>
                  {previewHero.strengths.map(str => (
                    <p key={str} className="text-[#A3AFBF] flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-[#A3FF12] shrink-0 mt-0.5" />
                      <span>{str}</span>
                    </p>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-[#00E5FF] block">
                    Bodyweight Focus
                  </span>
                  <p className="text-[#A3AFBF]">
                    Upper: {previewHero.bodyweightDisciplines.handsFocus}
                  </p>
                  <p className="text-[#A3AFBF]">
                    Lower: {previewHero.bodyweightDisciplines.legsFocus}
                  </p>
                  <p className="text-[#00E5FF] font-mono">
                    Core Stats:{' '}
                    {previewHero.attributeFocus
                      .map(k => RPG_ATTRIBUTE_META.find(m => m.key === k)?.label || k)
                      .join(' · ')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </RpgScrollReveal>
      </section>

      {/* 4. TRAINING & MISSIONS SECTION */}
      <section
        id="quests"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-b border-[#1C2935] space-y-10"
      >
        <RpgScrollReveal className="space-y-10">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-[0.22em] text-[#00E5FF] block">
              03 · Training &amp; Combat
            </span>
            <h2 className="text-3xl sm:text-4xl font-['Space_Grotesk'] font-bold text-[#F5F7FA]">
              EVERY WORKOUT FUELS YOUR PROGRESSION
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <article className="lq-card lq-card-interactive rounded-2xl border border-[#1C2935] hover:border-[#A3FF12]/60 overflow-hidden flex flex-col">
              <div className="h-44 overflow-hidden bg-[#050609] relative">
                <img
                  src={aetheriaForegroundTerraceImg}
                  alt="Bodyweight training vision scanner"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-75 saturate-75"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1018] to-transparent" />
                <Camera className="w-5 h-5 text-[#A3FF12] absolute bottom-3 left-4" />
              </div>
              <div className="p-5 space-y-1.5 flex-1">
                <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                  Vision Training
                </h3>
                <p className="text-xs text-[#A3AFBF]">
                  On-device pose detection counts real reps and awards verified XP.
                </p>
              </div>
            </article>

            <article className="lq-card lq-card-interactive rounded-2xl border border-[#1C2935] hover:border-[#00E5FF]/60 overflow-hidden flex flex-col">
              <div className="h-44 overflow-hidden bg-[#050609] relative flex items-center justify-center p-6">
                <div className="grid grid-cols-2 gap-2.5 w-full text-xs">
                  <div className="p-2.5 rounded-lg bg-[#0B1018] border border-[#00E5FF]/40">
                    <Flame className="w-3.5 h-3.5 text-[#00E5FF] mb-1" />
                    <span className="font-semibold text-[#F5F7FA] block">Daily Targets</span>
                    <span className="text-[10px] text-[#A3AFBF]">+25 Player XP</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0B1018] border border-[#FF3CAC]/45">
                    <Compass className="w-3.5 h-3.5 text-[#FF3CAC] mb-1" />
                    <span className="font-semibold text-[#F5F7FA] block">Weekly Ops</span>
                    <span className="text-[10px] text-[#A3AFBF]">Timed Cycles</span>
                  </div>
                </div>
                <Check className="w-5 h-5 text-[#A3FF12] absolute bottom-3 left-4" />
              </div>
              <div className="p-5 space-y-1.5 flex-1">
                <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                  Habit &amp; Quest Boards
                </h3>
                <p className="text-xs text-[#A3AFBF]">
                  Track hydration, sleep, and workouts as structured daily objectives.
                </p>
              </div>
            </article>

            <article className="lq-card lq-card-interactive rounded-2xl border border-[#1C2935] hover:border-[#FF5263]/60 overflow-hidden flex flex-col">
              <div className="h-44 overflow-hidden bg-[#050609] relative">
                <img
                  src={bossVoidStalkerImg}
                  alt="Boss combat simulation"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1018] to-transparent" />
                <Dumbbell className="w-5 h-5 text-[#FF5263] absolute bottom-3 left-4" />
              </div>
              <div className="p-5 space-y-1.5 flex-1">
                <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                  Dungeon Boss Trials
                </h3>
                <p className="text-xs text-[#A3AFBF]">
                  Clear 100-floor boss gauntlets scaled directly by your fitness stats.
                </p>
              </div>
            </article>
          </div>
        </RpgScrollReveal>
      </section>

      {/* 5. PROGRESSION SECTION */}
      <section
        id="progression"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-b border-[#1C2935] space-y-10"
      >
        <RpgScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <span className="text-xs font-mono font-semibold uppercase tracking-[0.22em] text-[#00E5FF] block">
                04 · Telemetry &amp; Attributes
              </span>
              <h2 className="text-3xl sm:text-4xl font-['Space_Grotesk'] font-bold text-[#F5F7FA]">
                SIX CORE PERFORMANCE METRICS
              </h2>
              <p className="text-sm sm:text-base text-[#A3AFBF] leading-relaxed">
                Consistent training levels up all six core attributes without artificial shortcuts.
              </p>

              <div className="space-y-3 pt-2">
                <div className="lq-card p-4 rounded-xl flex items-start gap-3">
                  <Dumbbell className="w-5 h-5 text-[#00E5FF] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      Bodyweight Combat Output
                    </h3>
                    <p className="text-xs text-[#A3AFBF] mt-1">
                      Build physical output naturally through verified upper and lower-body training sessions.
                    </p>
                  </div>
                </div>
                <div className="lq-card p-4 rounded-xl flex items-start gap-3">
                  <Award className="w-5 h-5 text-[#FF3CAC] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      Rankings &amp; Rare Honors
                    </h3>
                    <p className="text-xs text-[#A3AFBF] mt-1">
                      Earn achievement milestones, Gold Credits, and division promotions as your streaks grow.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {RPG_ATTRIBUTE_META.map(attr => (
                <div
                  key={attr.key}
                  className="lq-card lq-card-interactive p-4 rounded-2xl space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                      {attr.label}
                    </span>
                    <span className="font-mono text-xs font-bold tracking-wider text-[#00E5FF]">
                      {attr.shortLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#A3AFBF] leading-relaxed">
                    {attr.description}
                  </p>
                  <p className="text-[11px] text-[#687586] pt-1 border-t border-[#1C2935]">
                    Trained via: {attr.realLifeSource}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </RpgScrollReveal>
      </section>

      {/* 6. SOCIAL NETWORK SECTION */}
      <section
        id="social"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 space-y-10"
      >
        <RpgScrollReveal className="space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-mono font-semibold uppercase tracking-[0.22em] text-[#00E5FF] block">
                05 · Competitive Network
              </span>
              <h2 className="text-3xl sm:text-4xl font-['Space_Grotesk'] font-bold text-[#F5F7FA]">
                SQUADS, RIVALS &amp; LEADERBOARDS
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="lq-card lq-card-interactive p-5 rounded-2xl space-y-2">
              <Trophy className="w-5 h-5 text-[#FFB547]" />
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                Global Leaderboards
              </h3>
              <p className="text-xs text-[#A3AFBF]">
                Live global, weekly, squad, and friend rankings.
              </p>
            </div>

            <div className="lq-card lq-card-interactive p-5 rounded-2xl space-y-2">
              <Users className="w-5 h-5 text-[#00E5FF]" />
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                1v1 Rival Duels
              </h3>
              <p className="text-xs text-[#A3AFBF]">
                Challenge rivals in live exercise battles and workout parties.
              </p>
            </div>

            <div className="lq-card lq-card-interactive p-5 rounded-2xl space-y-2">
              <Flag className="w-5 h-5 text-[#A3FF12]" />
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                Guild Raids
              </h3>
              <p className="text-xs text-[#A3AFBF]">
                Join a guild and coordinate strikes against weekly boss targets.
              </p>
            </div>
          </div>

          <div className="lq-card rounded-2xl p-8 sm:p-10 text-center space-y-5">
            <GoldenWorldTreeEmblem className="w-12 h-12 mx-auto" />
            <h3 className="font-['Space_Grotesk'] font-bold text-2xl sm:text-3xl text-[#F5F7FA]">
              READY TO START YOUR PROTOCOL?
            </h3>
            <p className="text-sm text-[#A3AFBF] max-w-xl mx-auto leading-relaxed">
              Create your account or sign back in to track workouts, earn XP, and climb the ranks.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartJourney}
                className="lq-btn lq-btn-primary w-full sm:w-auto px-8 py-3.5 rounded-xl font-['Space_Grotesk'] font-bold text-sm tracking-wider uppercase whitespace-nowrap cursor-pointer"
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={onReturningPlayer}
                className="lq-btn lq-btn-secondary w-full sm:w-auto px-8 py-3.5 rounded-xl font-['Space_Grotesk'] font-semibold text-sm tracking-wider uppercase whitespace-nowrap cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        </RpgScrollReveal>
      </section>

      {/* 7. GLOBAL FOUNDING MEMBER PRE-REGISTRATION SECTION */}
      <section
        id="premium"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-t border-[#1C2935] space-y-8"
      >
        <RpgScrollReveal className="space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-[0.22em] text-[#FF3CAC] block">
              06 · Founding Member Pre-Registration
            </span>
            <h2 className="text-3xl sm:text-4xl font-['Space_Grotesk'] font-bold text-[#F5F7FA]">
              RESERVE LIFEQUEST — FOUNDING MEMBER (₹99)
            </h2>
            <p className="text-sm sm:text-base text-[#A3AFBF] leading-relaxed">
              Reserve Founding Member access at ₹99. Pre-register free today with ₹0 charged until launch.
            </p>
          </div>

          <PremiumCounterBanner
            campaign={premiumCampaign}
            loading={premiumLoading}
            onPreRegisterClick={() => requestPreRegisterFlow('IN')}
            onRefreshClick={() => void refreshPremiumCampaign()}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {PREMIUM_BENEFITS_CATALOG.map(item => (
              <div
                key={item.id}
                className="lq-card rounded-2xl p-5 border border-[#1C2935] flex items-start justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <span className="text-[#FF3CAC]">Founding Benefit</span>
                    <span className="text-[#687586]">·</span>
                    <span className="text-[#A3AFBF]">{item.connectedSystem}</span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#A3AFBF] leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </RpgScrollReveal>
      </section>

      <footer className="border-t border-[#1C2935] bg-[#0B1018] py-7 px-4 sm:px-6 text-center text-xs text-[#687586]">
        <p>LIFEQUEST · Future Performance &amp; Fitness RPG Platform.</p>
      </footer>
    </div>
  );
};
