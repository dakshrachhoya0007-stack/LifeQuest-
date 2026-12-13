import React from 'react';
import { useGame } from '../../context/GameContext';
import {
  Sparkles,
  Flame,
  Shield,
  Eye,
  Info,
} from 'lucide-react';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import { RpgStaggerGrid, RpgStaggerItem } from '../Motion/RpgMotionPrimitives';

export const BuffsView: React.FC = () => {
  const { buffs, activateBuff, setActiveTab } = useGame();

  const getBuffIcon = (iconName: string) => {
    switch (iconName) {
      case 'Flame':
        return Flame;
      case 'Shield':
        return Shield;
      case 'Eye':
        return Eye;
      default:
        return Sparkles;
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-[1360px] mx-auto">
      {/* Banner */}
      <FeatureBanner themeId="boss-battles">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1 text-xs">
              <span className="font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#00E5FF]">
                Performance Synergy
              </span>
              <span className="text-[#687586]" aria-hidden="true">·</span>
              <span className="text-[#A3AFBF] font-semibold">Habit-Powered Abilities</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-['Space_Grotesk'] text-[#F5F7FA]">
              Active RPG Buffs &amp; Modules
            </h1>
            <p className="text-xs sm:text-sm text-[#A3AFBF] max-w-2xl mt-1">
              Real-world workouts, recovery, hydration, and discipline convert into active combat boosts.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('boss-battles')}
            className="lq-btn lq-btn-primary px-5 py-2.5 rounded-xl font-bold font-['Space_Grotesk'] text-xs tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
          >
            Deploy in Combat
          </button>
        </div>
      </FeatureBanner>

      {/* Buffs Cards */}
      <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {buffs.map(buff => {
          const Icon = getBuffIcon(buff.iconName);

          return (
            <RpgStaggerItem key={buff.id}>
              <div
                className={`p-6 rounded-2xl h-full flex flex-col justify-between ${
                  buff.active ? 'lq-card border-[#A3FF12]/50' : 'lq-card lq-card-interactive'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#050609] text-[#00E5FF] flex items-center justify-center border border-[#1C2935]">
                        <Icon className="w-5 h-5 text-[#00E5FF]" />
                      </div>
                      <div>
                        <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">{buff.name}</h3>
                        <span className="text-[10px] uppercase font-bold text-[#00E5FF]">
                          {buff.rarity} Module
                        </span>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-mono font-bold uppercase ${
                        buff.active ? 'text-[#A3FF12]' : 'text-[#687586]'
                      }`}
                    >
                      {buff.active ? 'Active' : 'Ready'}
                    </span>
                  </div>

                  <p className="text-xs text-[#A3AFBF] leading-relaxed mb-4">
                    {buff.description}
                  </p>

                  <div className="lq-surface p-3 rounded-xl space-y-1.5 text-xs mb-4">
                    <div className="flex justify-between">
                      <span className="text-[#A3AFBF]">Combat Effect:</span>
                      <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                        +{buff.effectValue}% {buff.effectType.toUpperCase()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A3AFBF]">Unlock Condition:</span>
                      <span className="text-[#00E5FF]">{buff.unlockRequirement}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A3AFBF]">Duration:</span>
                      <span className="font-mono text-[#F5F7FA] tabular-nums">{buff.usesRemaining} Battle Uses Remaining</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => activateBuff(buff.id)}
                  className={`lq-btn w-full py-2.5 rounded-xl font-['Space_Grotesk'] font-bold text-xs tracking-wider cursor-pointer ${
                    buff.active
                      ? 'bg-[#A3FF12]/15 text-[#A3FF12] border border-[#A3FF12]/45 hover:bg-[#A3FF12]/25'
                      : 'lq-btn-primary'
                  }`}
                >
                  {buff.active ? 'DEACTIVATE BUFF' : 'ACTIVATE FOR COMBAT'}
                </button>
              </div>
            </RpgStaggerItem>
          );
        })}
      </RpgStaggerGrid>

      <div className="lq-surface p-4 rounded-xl text-xs text-[#A3AFBF] flex items-start gap-2">
        <Info className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" />
        <span>
          Buffs reward consistent training and recovery habits. Rest habits award Guardian&rsquo;s Recovery (+10% DEF) to promote balanced performance.
        </span>
      </div>
    </div>
  );
};
