import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import {
  Dumbbell,
  Flame,
  Footprints,
  Hand,
  Heart,
  Sparkles,
  Target,
  Trophy,
  User,
  Wind,
  ChevronDown,
  ChevronUp,
  Bell,
  Swords,
  Palette,
} from 'lucide-react';
import {
  Buff,
  PlayableHeroId,
  PlayerStats,
  RpgAttributeKey,
  RpgAttributes,
  UserAccount,
} from '../../types/game';
import { getHeroById, RPG_ATTRIBUTE_META } from '../../data/heroesData';
import { aetheriaCitadelKingdomImg } from '../../assets/images';
import { LegendTitleBadge } from '../Social/LegendTitleBadge';
import { useGame } from '../../context/GameContext';
import { AnimatedCounter, AnimatedProgressBar } from '../Motion/RpgMotionPrimitives';
import {
  getNameEffectClass,
  NITRO_PROFILE_THEMES,
  normalizeNitroProfile,
  PROFILE_BADGE_PRESETS,
} from '../../data/nitroProfileThemes';
import { computeCharacterDisplayStats } from '../../utils/combatDamageScaling';
import { PresenceBadge } from '../Brand/PresenceBadge';

interface HeroCommandStageProps {
  user: UserAccount | null;
  stats: PlayerStats;
  selectedHeroId: PlayableHeroId;
  heroLocked: boolean;
  rpgAttributes: RpgAttributes;
  activeBuffs: Buff[];
  onNavigate: (tab: string) => void;
  equippedIdentityTitle?: { name: string; rarity: string } | null;
  equippedSecondaryTitle?: { name: string; rarity: string } | null;
  prestigeTier?: number;
  unreadNotificationsCount?: number;
}

const ATTR_ICON_MAP: Record<RpgAttributeKey, React.ComponentType<{ className?: string }>> = {
  strength: Dumbbell,
  discipline: Target,
  intelligence: Sparkles,
  vitality: Heart,
  agility: Wind,
  resilience: Flame,
};

const ATTRIBUTE_SUBTITLE_MAP: Record<RpgAttributeKey, string> = {
  strength: 'Physical Force',
  discipline: 'Willpower',
  intelligence: 'Tactical Mind',
  vitality: 'Recovery & Stamina',
  agility: 'Speed & Mobility',
  resilience: 'Endurance & Defense',
};

export const HeroCommandStage: React.FC<HeroCommandStageProps> = ({
  user,
  stats,
  selectedHeroId,
  rpgAttributes,
  activeBuffs,
  onNavigate,
  equippedIdentityTitle,
  equippedSecondaryTitle,
  unreadNotificationsCount = 0,
}) => {
  const { equippedLegendMap, myEffectivePresence } = useGame();
  const prefersReduced = useReducedMotion();
  const [showAttributeSources, setShowAttributeSources] = useState(false);
  const [showHeroDetails, setShowHeroDetails] = useState(false);
  const stageRef = useRef<HTMLElement | null>(null);

  const heroDef = useMemo(() => getHeroById(selectedHeroId), [selectedHeroId]);
  const nitro = useMemo(() => normalizeNitroProfile(user?.nitroProfile), [user?.nitroProfile]);
  const nitroTheme = NITRO_PROFILE_THEMES[nitro.themeId];
  const activeBadge =
    nitro.profileBadgeId !== 'none' ? PROFILE_BADGE_PRESETS[nitro.profileBadgeId] : null;

  useEffect(() => {
    if (prefersReduced || !stageRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.hero-stage-stagger', {
        y: 12,
        opacity: 0,
        duration: 0.36,
        stagger: 0.06,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, stageRef);
    return () => ctx.revert();
  }, [prefersReduced]);

  const equippedLegend = user
    ? user.legendTitle
      ? {
          titleTag: user.legendTitle,
          titleStyle: user.legendTitleStyle || ('gold' as const),
          emblemIcon: user.legendEmblem || 'Crown',
        }
      : equippedLegendMap[user.id]
    : undefined;

  const xpPercent = Math.min(
    100,
    Math.round((stats.playerXP / Math.max(1, stats.playerXPNextLevel)) * 100)
  );
  const rankPercent = Math.min(
    100,
    Math.round((stats.aetherPoints / Math.max(1, stats.aetherPointsNextRank)) * 100)
  );

  const { totalAttack, totalDefense, critPercent } = computeCharacterDisplayStats({
    rpgAttributes,
    activeBuffs,
  });

  const maxStatScale = Math.max(40, ...RPG_ATTRIBUTE_META.map(m => rpgAttributes[m.key] + 8));
  const greetingName = user?.characterName || user?.username || heroDef.name;

  return (
    <section
      ref={stageRef}
      data-tutorial-id="castle-courtyard"
      aria-label="Player Progression and Control Panel"
      className="relative rounded-2xl overflow-hidden border border-[#1C2935] bg-[#111A24]"
    >
      {/* Restrained Atmospheric Backdrop */}
      <div className="absolute inset-0 pointer-events-none select-none">
        <img
          src={aetheriaCitadelKingdomImg}
          alt="LifeQuest Command Stage"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-10 scale-105"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 56% 72% at 50% 45%, rgba(0, 229, 255, 0.08) 0%, rgba(11, 16, 24, 0.94) 58%, #050609 100%)',
          }}
        />
      </div>

      {/* A. COMPACT HORIZONTAL PLAYER IDENTITY & PROGRESSION BAR */}
      <div className="hero-stage-stagger relative z-20 px-5 sm:px-7 py-4 border-b border-[#1C2935] bg-[#0B1018]/95 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Left: Compact Typographic Player Identity */}
        <div className="flex items-stretch gap-3.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-1 rounded-full shrink-0"
            style={{
              background: `linear-gradient(180deg, ${nitroTheme.primaryHex || '#00E5FF'} 0%, #A3FF12 100%)`,
            }}
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1
                className={`font-['Space_Grotesk'] font-bold text-lg sm:text-xl tracking-tight truncate ${getNameEffectClass(
                  nitro.nameEffectId
                )}`}
              >
                {greetingName}
              </h1>

              <PresenceBadge status={myEffectivePresence} showLabel size="xs" />

              {activeBadge && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#050609] border text-[10px] font-bold whitespace-nowrap"
                  style={{
                    color: activeBadge.accentHex,
                    borderColor: `${activeBadge.accentHex}55`,
                  }}
                >
                  {activeBadge.name}
                </span>
              )}

              {equippedLegend && (
                <LegendTitleBadge
                  title={equippedLegend.titleTag}
                  style={equippedLegend.titleStyle}
                  emblemIcon={equippedLegend.emblemIcon}
                  size="sm"
                />
              )}

              {equippedIdentityTitle && (
                <span className="text-xs font-medium text-[#00E5FF] whitespace-nowrap">
                  · {equippedIdentityTitle.name}
                </span>
              )}

              {equippedSecondaryTitle && (
                <span className="text-xs font-medium text-[#A3AFBF] whitespace-nowrap">
                  · {equippedSecondaryTitle.name}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#A3AFBF] mt-1 tabular-nums">
              {user?.username && (
                <span className="text-[#00E5FF] font-semibold">@{user.username}</span>
              )}
              {user?.username && (
                <span className="text-[#687586]" aria-hidden="true">
                  ·
                </span>
              )}
              <span className="text-[#00E5FF] font-medium">{stats.aetherRank} Rank</span>
              <span className="text-[#687586]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#A3FF12] font-semibold">{stats.currentStreak}d Streak</span>
              <span className="text-[#687586]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#FFB547] font-mono font-semibold">
                {stats.gold.toLocaleString()} Gold
              </span>
            </div>

            {user?.bio?.trim() && (
              <p className="text-xs text-[#687586] mt-1 truncate max-w-2xl">
                {user.bio.trim()}
              </p>
            )}
          </div>
        </div>

        {/* Right: Level Crest, XP Bar & Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between xl:justify-end gap-3 sm:gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-[210px] sm:min-w-[245px]">
            <div className="w-10 h-10 rounded-xl bg-[#15202B] border border-[#00E5FF]/45 flex flex-col items-center justify-center shrink-0">
              <span className="text-[9px] uppercase tracking-wider text-[#A3AFBF] leading-none">
                Lv
              </span>
              <span className="font-mono font-bold text-sm text-[#00E5FF] tabular-nums leading-tight">
                {stats.level}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[11px] font-mono mb-1 tabular-nums">
                <span className="text-[#00E5FF] font-semibold">{xpPercent}%</span>
                <span className="text-[#A3AFBF]">
                  {stats.playerXP.toLocaleString()} / {stats.playerXPNextLevel.toLocaleString()} XP
                </span>
              </div>
              <AnimatedProgressBar
                percentage={xpPercent}
                className="w-full h-2 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden"
                barClassName="bg-gradient-to-r from-[#00E5FF] to-[#A3FF12]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('boss-battles')}
              className="lq-btn lq-btn-secondary px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border-[#FF3CAC]/40 text-[#FF3CAC]"
            >
              <Swords className="w-3.5 h-3.5" />
              Dungeons
            </button>
            <button
              type="button"
              onClick={() => onNavigate('battle')}
              className="lq-btn lq-btn-secondary px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-[#FFB547]" />
              Battle
            </button>
            <button
              type="button"
              onClick={() => onNavigate('store')}
              className="lq-btn lq-btn-secondary px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border-[#FF3CAC]/35 text-[#FF3CAC]"
            >
              <Palette className="w-3.5 h-3.5" />
              Themes &amp; FX
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="lq-btn lq-btn-secondary px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-3.5 h-3.5 text-[#00E5FF]" />
              <span className="tabular-nums">
                {unreadNotificationsCount > 0 ? unreadNotificationsCount : 'Alerts'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('character')}
              className="lq-btn lq-btn-primary px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              Profile
            </button>
          </div>
        </div>
      </div>

      {/* B. RECLAIMED 2-COLUMN PROGRESSION STAGE */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch divide-y lg:divide-y-0 lg:divide-x divide-[#1C2935]">
        {/* LEFT COLUMN (5 cols): Rank, Training Style & Active Buffs */}
        <div className="hero-stage-stagger lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4 bg-[#111A24]/80">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#1C2935] pb-3">
              <div className="min-w-0">
                <span className="font-semibold text-[11px] tracking-wider text-[#00E5FF] uppercase block">
                  {heroDef.archetype}
                </span>
                <p className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] truncate">
                  {heroDef.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('character')}
                className="text-[11px] font-semibold text-[#00E5FF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Edit Profile
              </button>
            </div>

            {/* Aether Rank Progress */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#A3AFBF] font-medium">{stats.aetherRank} Rank</span>
                <span className="font-mono text-[#FFB547] text-[11px]">
                  {stats.aetherPoints.toLocaleString()} / {stats.aetherPointsNextRank.toLocaleString()} AP
                </span>
              </div>
              <AnimatedProgressBar
                percentage={rankPercent}
                className="w-full h-1.5 rounded-full bg-[#050609] overflow-hidden border border-[#1C2935]"
                barClassName="bg-[#FFB547]"
                shimmer={false}
              />
            </div>

            {/* Conditioning Style */}
            <div className="pt-3 border-t border-[#1C2935] space-y-2">
              <span className="font-semibold text-[#A3FF12] tracking-wider uppercase text-[10px] block">
                {heroDef.bodyweightDisciplines.conditioningStyle}
              </span>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <Hand className="w-3.5 h-3.5 text-[#00E5FF] shrink-0" />
                  <span className="text-[#F5F7FA] font-medium truncate">
                    {heroDef.bodyweightDisciplines.handsFocus}
                  </span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <Footprints className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                  <span className="text-[#F5F7FA] font-medium truncate">
                    {heroDef.bodyweightDisciplines.legsFocus}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Active Buffs + Collapsible Hero Lore & Abilities */}
          <div className="pt-3 border-t border-[#1C2935] space-y-2">
            {activeBuffs.length > 0 && (
              <div className="space-y-1">
                {activeBuffs.slice(0, 2).map(buff => (
                  <p key={buff.id} className="text-xs text-[#A3AFBF] truncate">
                    <span className="text-[#00E5FF] font-semibold">{buff.name}</span>
                    <span className="text-[#687586] mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#F5F7FA]">
                      +{buff.effectValue}% {buff.effectType}
                    </span>
                  </p>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowHeroDetails(v => !v)}
              className="text-[11px] font-medium text-[#00E5FF] hover:text-[#F5F7FA] flex items-center gap-1 cursor-pointer"
            >
              <span>{showHeroDetails ? 'Hide Hero Specs' : 'Hero Specs & Loadout'}</span>
              {showHeroDetails ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showHeroDetails && (
              <div className="space-y-2 pt-1 text-xs text-[#A3AFBF]">
                <p className="leading-relaxed">{heroDef.roleSummary}</p>
                <div className="space-y-1">
                  {heroDef.abilities.slice(0, 2).map(ab => (
                    <p key={ab.name} className="truncate">
                      <span className="text-[#00E5FF] font-medium">{ab.name}</span>
                      <span className="text-[#687586] mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{ab.description}</span>
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): Player Attributes Grid & Combat Readiness */}
        <div
          data-tutorial-id="character-attributes"
          className="hero-stage-stagger lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4 bg-[#111A24]/80"
        >
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#1C2935] pb-2.5">
              <h2 className="font-['Space_Grotesk'] font-bold text-sm tracking-wide uppercase text-[#F5F7FA]">
                Attributes
              </h2>
              <button
                type="button"
                onClick={() => setShowAttributeSources(s => !s)}
                className="text-[11px] text-[#00E5FF] hover:text-[#F5F7FA] flex items-center gap-1 font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {showAttributeSources ? 'Hide' : 'Details'}
                {showAttributeSources ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5">
              {RPG_ATTRIBUTE_META.map(attr => {
                const Icon = ATTR_ICON_MAP[attr.key];
                const val = rpgAttributes[attr.key];
                const pct =
                  val <= 0 ? 0 : Math.min(100, Math.max(5, Math.round((val / maxStatScale) * 100)));
                const isFocus = heroDef.attributeFocus.includes(attr.key);

                return (
                  <div key={attr.key} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-6 h-6 rounded-md bg-[#0B1018] border border-[#1C2935] flex items-center justify-center shrink-0"
                          style={{ color: attr.accentHex }}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-semibold text-xs text-[#F5F7FA] truncate">
                          {attr.label}
                        </span>
                        {isFocus && (
                          <span className="text-[10px] font-medium text-[#00E5FF] shrink-0">
                            Focus
                          </span>
                        )}
                      </div>
                      <AnimatedCounter
                        value={val}
                        className="font-mono font-bold text-sm text-[#F5F7FA] tabular-nums shrink-0"
                      />
                    </div>

                    <AnimatedProgressBar
                      percentage={pct}
                      className="w-full h-1.5 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden"
                      barClassName=""
                      barStyle={{
                        background: `linear-gradient(90deg, #00E5FF 0%, ${attr.accentHex} 100%)`,
                      }}
                      shimmer={false}
                    />

                    {showAttributeSources && (
                      <p className="text-[11px] text-[#A3AFBF] leading-snug pl-8">
                        {ATTRIBUTE_SUBTITLE_MAP[attr.key]} — {attr.realLifeSource}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Combat Readiness Strip */}
          <div className="pt-3 border-t border-[#1C2935] grid grid-cols-3 divide-x divide-[#1C2935] text-center font-mono">
            <div className="px-2">
              <span className="text-[10px] uppercase tracking-wider text-[#687586] block">
                ATK
              </span>
              <span className="text-sm font-bold text-[#FF5263] tabular-nums">
                +<AnimatedCounter value={totalAttack} />
              </span>
            </div>
            <div className="px-2">
              <span className="text-[10px] uppercase tracking-wider text-[#687586] block">
                DEF
              </span>
              <span className="text-sm font-bold text-[#A3FF12] tabular-nums">
                +<AnimatedCounter value={totalDefense} />
              </span>
            </div>
            <div className="px-2">
              <span className="text-[10px] uppercase tracking-wider text-[#687586] block">
                CRIT
              </span>
              <span className="text-sm font-bold text-[#FFB547] tabular-nums">
                <AnimatedCounter value={critPercent} />%
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
