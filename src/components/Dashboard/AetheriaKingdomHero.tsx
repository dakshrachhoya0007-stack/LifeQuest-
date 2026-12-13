import React, { useMemo, useState } from 'react';
import {
  Coins,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Sparkles,
  Users,
} from 'lucide-react';
import { Buff, Kingdom, PlayableHeroId, PlayerStats, UserAccount } from '../../types/game';
import { getHeroById } from '../../data/heroesData';
import { aetheriaCitadelKingdomImg, getHeroArtwork } from '../../assets/images';
import { AtmosphereParticlesCanvas } from './AtmosphereParticlesCanvas';

interface AetheriaKingdomHeroProps {
  user: UserAccount | null;
  stats: PlayerStats;
  selectedHeroId: PlayableHeroId;
  heroLocked?: boolean;
  restorationRatio: number;
  currentKingdom: Kingdom;
  unlockedKingdomsCount: number;
  activeBuffs: Buff[];
  onNavigate: (tab: string) => void;
  onOpenHeroSelect: () => void;
}

type SanctuaryFocusMode = 'courtyard' | 'hero';

export const AetheriaKingdomHero: React.FC<AetheriaKingdomHeroProps> = ({
  user,
  stats,
  selectedHeroId,
  heroLocked = true,
  restorationRatio,
  currentKingdom,
  unlockedKingdomsCount,
  activeBuffs,
  onNavigate,
  onOpenHeroSelect,
}) => {
  const [focusMode, setFocusMode] = useState<SanctuaryFocusMode>('courtyard');
  const [hudHidden, setHudHidden] = useState(false);

  const heroDef = useMemo(() => getHeroById(selectedHeroId), [selectedHeroId]);
  const heroArtSrc = useMemo(
    () => getHeroArtwork(selectedHeroId, user?.characterClass),
    [selectedHeroId, user?.characterClass]
  );

  const xpPercent = Math.min(
    100,
    Math.round((stats.playerXP / Math.max(1, stats.playerXPNextLevel)) * 100)
  );
  const restorationPercent = Math.round(Math.max(0, Math.min(1, restorationRatio)) * 100);

  return (
    <section
      data-tutorial-id="castle-courtyard"
      aria-label="Sanctuary and Champion"
      className="relative w-full h-[500px] sm:h-[550px] lg:h-[600px] rounded-2xl overflow-hidden border border-[#1C2935] bg-[#050609] shadow-2xl select-none"
    >
      {/* Citadel Backdrop & Atmospheric Particles */}
      <div className="absolute inset-0 bg-[#050609]">
        <img
          src={aetheriaCitadelKingdomImg}
          alt="LifeQuest Command Arena"
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover object-center transition-all duration-700 ${
            focusMode === 'hero' ? 'opacity-25 scale-105 filter blur-[2px]' : 'opacity-45 scale-100'
          }`}
        />
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{
            background:
              focusMode === 'hero'
                ? `radial-gradient(circle at 50% 42%, ${heroDef.accentHex}24 0%, rgba(11,16,24, 0.9) 62%, #050609 100%)`
                : 'radial-gradient(circle at 50% 46%, rgba(17,26,36, 0.35) 0%, rgba(5,6,9, 0.88) 68%, #050609 100%)',
          }}
        />
        <AtmosphereParticlesCanvas qualityMode="rich" reducedMotion={false} />
      </div>

      {/* Featured Champion Artwork Focal Point */}
      <div className="relative z-10 h-full flex items-center justify-center px-4 pt-16 pb-32 sm:pb-28 pointer-events-none">
        <div
          className={`relative transition-all duration-500 ${
            focusMode === 'hero'
              ? 'w-56 sm:w-64 lg:w-72 aspect-[3/4]'
              : 'w-44 sm:w-52 lg:w-60 aspect-[3/4]'
          } rounded-2xl overflow-hidden border border-[#00E5FF]/45 bg-[#0B1018] shadow-2xl`}
          style={{
            boxShadow: `0 24px 60px -12px rgba(5,6,9, 0.92), 0 0 32px -10px ${heroDef.accentHex}45`,
          }}
        >
          <img
            src={heroArtSrc}
            alt={`${heroDef.name} — ${heroDef.archetype}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#050609] via-[#050609]/65 to-transparent" />
          <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <span
                className="text-[9px] font-mono uppercase tracking-widest font-bold block truncate"
                style={{ color: heroDef.accentHex }}
              >
                {heroDef.archetype}
              </span>
              <span className="font-['Space_Grotesk'] font-black text-xs sm:text-sm text-[#F5F7FA] block truncate">
                {heroDef.name}
              </span>
            </div>
            <span className="text-[9px] font-mono text-[#FFB547] shrink-0">
              {stats.aetherRank}
            </span>
          </div>
        </div>
      </div>

      {/* TOP HUD: Champion Identity & Sanctuary View Controls */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 sm:top-4 sm:left-5 sm:right-5 z-20 flex flex-wrap items-start justify-between gap-3">
        {!hudHidden ? (
          <div className="pointer-events-auto flex items-center gap-3.5 px-4 py-2.5 rounded-xl bg-[#111A24]/95 border border-[#1C2935] shadow-xl max-w-full sm:max-w-lg">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-lg font-bold font-['Space_Grotesk'] text-[#F5F7FA] tracking-wide truncate">
                  {user?.characterName || user?.username || heroDef.name}
                </h1>
                <span className="text-[11px] font-mono font-bold text-[#00E5FF] bg-[#0B1018] border border-[#00E5FF]/40 px-2 py-0.5 rounded tabular-nums">
                  Lv.{stats.level}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#00E5FF] font-medium truncate mt-0.5">
                {heroDef.name} · {heroDef.mappedClass} Class · {stats.aetherRank}
              </p>
              <p className="text-[10px] sm:text-[11px] text-[#A3AFBF] truncate mt-0.5">
                Sector:{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('boss-battles')}
                  className="text-[#FFB547] hover:text-[#F5F7FA] font-semibold transition-colors"
                >
                  {currentKingdom.name}
                </button>
                <span className="hidden sm:inline text-[#A3AFBF]/75">
                  {' '}
                  · Restored {restorationPercent}% · {unlockedKingdomsCount} Tiers Open
                </span>
              </p>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto px-3.5 py-1.5 rounded-lg bg-[#111A24]/95 border border-[#00E5FF]/35 text-xs font-['Space_Grotesk'] font-bold text-[#00E5FF] tracking-widest">
            {heroDef.name.toUpperCase()} · {currentKingdom.name.toUpperCase()}
          </div>
        )}

        {/* Sanctuary Framing Switcher & Zen Toggle */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#111A24]/95 border border-[#1C2935] shadow-xl">
          {!hudHidden && (
            <>
              <button
                type="button"
                onClick={() => setFocusMode('courtyard')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focusMode === 'courtyard'
                    ? 'bg-[#00E5FF] text-[#050609]'
                    : 'text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-[#0B1018]'
                }`}
              >
                Arena View
              </button>
              <button
                type="button"
                onClick={() => setFocusMode('hero')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focusMode === 'hero'
                    ? 'bg-[#00E5FF] text-[#050609]'
                    : 'text-[#A3AFBF] hover:text-[#F5F7FA] hover:bg-[#0B1018]'
                }`}
              >
                Hero Spotlight
              </button>

              {!heroLocked && (
                <>
                  <span className="w-px h-4 bg-[#1C2935] mx-0.5" />
                  <button
                    type="button"
                    onClick={onOpenHeroSelect}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold font-['Space_Grotesk'] bg-[#0B1018] hover:bg-[#15202B] text-[#FFB547] border border-[#FFB547]/45 flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <Users className="w-3 h-3" />
                    Choose Hero
                  </button>
                </>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setHudHidden(h => !h)}
            title={hudHidden ? 'Show HUD controls' : 'Hide HUD'}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#A3AFBF] hover:text-[#00E5FF] hover:bg-[#0B1018] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {hudHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{hudHidden ? 'Show HUD' : 'Zen'}</span>
          </button>
        </div>
      </div>

      {/* BOTTOM COMMAND BAR: XP, Currencies & Navigation */}
      {!hudHidden && (
        <div className="pointer-events-none absolute bottom-3.5 left-3.5 right-3.5 sm:bottom-4 sm:left-5 sm:right-5 z-20">
          <div className="pointer-events-auto rounded-xl bg-[#111A24]/95 border border-[#1C2935] px-4 py-3 sm:px-5 sm:py-3.5 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Hero XP & Active Buffs */}
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="font-['Space_Grotesk'] font-bold text-[#00E5FF] uppercase tracking-wider text-[11px]">
                    Progression
                  </span>
                  <span className="text-[#687586]">·</span>
                  <span className="font-mono font-semibold text-[#F5F7FA] tabular-nums">
                    {stats.playerXP.toLocaleString()} / {stats.playerXPNextLevel.toLocaleString()} XP
                  </span>
                  <span className="text-[11px] font-mono text-[#A3FF12] tabular-nums">
                    ({xpPercent}%)
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-mono text-[#FFB547]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Flame className="w-3.5 h-3.5 text-[#FFB547]" />
                    {stats.currentStreak}d Streak
                  </span>
                </div>
              </div>

              <div className="w-full h-2 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#00E5FF] to-[#A3FF12] transition-all duration-300"
                  style={{ width: `${xpPercent}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeBuffs.length > 0 ? (
                  activeBuffs.slice(0, 3).map(b => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onNavigate('character')}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#0B1018] border border-[#00E5FF]/40 text-[#F5F7FA] hover:border-[#00E5FF] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-2.5 h-2.5 text-[#00E5FF]" />
                      {b.name} (+{b.effectValue}%)
                    </button>
                  ))
                ) : (
                  <span className="text-[11px] text-[#A3AFBF] flex items-center gap-1.5">
                    {heroLocked && <Lock className="w-3 h-3 text-[#00E5FF]" />}
                    {heroDef.name} bound · Complete quests &amp; dungeon trials to advance.
                  </span>
                )}
              </div>
            </div>

            <div className="hidden lg:block w-px h-12 bg-[#1C2935] shrink-0" />

            {/* Currencies & Sanctuary Actions */}
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-4 shrink-0">
              <div className="flex items-center gap-4">
                <div className="flex flex-col">
                  <span className="text-[10px] text-[#FFB547] uppercase tracking-widest font-semibold flex items-center gap-1">
                    <Coins className="w-3 h-3" /> Gold
                  </span>
                  <span className="font-mono text-base sm:text-lg font-bold text-[#FFB547] tabular-nums">
                    {stats.gold.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('boss-battles')}
                  className="lq-btn lq-btn-primary px-3.5 py-2 text-xs font-bold font-['Space_Grotesk'] rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  Dungeons
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('progression')}
                  className="lq-btn lq-btn-secondary hidden sm:flex px-3.5 py-2 text-xs font-bold font-['Space_Grotesk'] rounded-lg items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-[#00E5FF]" />
                  Quests
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
