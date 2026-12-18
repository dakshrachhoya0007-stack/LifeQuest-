import React from 'react';
import { Crown, Flame, Shield, Star, Swords } from 'lucide-react';
import type { CompetitiveRankTier } from '../../types/game';
import { getCompetitiveRankDef, resolveCompetitiveRank } from '../../data/battleData';

interface RankTierBadgeProps {
  rankTier?: CompetitiveRankTier | string | null;
  battlePoints?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showProgress?: boolean;
  showPointsLabel?: boolean;
  className?: string;
}

export const RankTierBadge: React.FC<RankTierBadgeProps> = ({
  rankTier,
  battlePoints,
  size = 'md',
  showProgress = false,
  showPointsLabel = true,
  className = '',
}) => {
  const resolved =
    typeof battlePoints === 'number'
      ? resolveCompetitiveRank(battlePoints)
      : null;
  const def = resolved ? resolved.def : getCompetitiveRankDef(rankTier);
  const effectivePoints = resolved ? resolved.points : def.minPoints;

  const renderGlyph = () => {
    const iconCls = size === 'xs' ? 'w-3 h-3' : size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';
    if (def.majorGroup === 'Grandmaster') return <Crown className={iconCls} />;
    if (def.majorGroup === 'Master' || def.majorGroup === 'Heroic') return <Flame className={iconCls} />;
    if (def.majorGroup === 'Diamond' || def.majorGroup === 'Platinum') return <Star className={iconCls} />;
    if (def.majorGroup === 'Gold' || def.majorGroup === 'Silver') return <Swords className={iconCls} />;
    return <Shield className={iconCls} />;
  };

  if (size === 'xs' || size === 'sm') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border font-['Space_Grotesk'] font-bold whitespace-nowrap ${
          size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        } ${className}`}
        style={{
          color: def.accentHex,
          borderColor: `${def.accentHex}55`,
          background: `linear-gradient(135deg, ${def.accentHex}1A, #0D111A)`,
        }}
      >
        {renderGlyph()}
        <span>{def.tier}</span>
        {showPointsLabel && typeof battlePoints === 'number' && (
          <span className="font-mono text-[#CBD5E1] tabular-nums">· {effectivePoints} BP</span>
        )}
      </span>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center gap-3">
        <div
          className={`rounded-xl border flex items-center justify-center shrink-0 ${
            size === 'lg' ? 'w-14 h-14' : 'w-10 h-10'
          }`}
          style={{
            color: def.accentHex,
            borderColor: `${def.accentHex}88`,
            background: `radial-gradient(circle at 30% 25%, ${def.glowHex}35, #0D111A 75%)`,
            boxShadow: `0 0 20px -6px ${def.glowHex}66`,
          }}
        >
          {renderGlyph()}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`font-['Space_Grotesk'] font-black tracking-tight ${
                size === 'lg' ? 'text-xl' : 'text-sm'
              }`}
              style={{ color: def.accentHex }}
            >
              {def.tier}
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#131926] border border-[#222B3B] text-[#CBD5E1]">
              {def.shortLabel}
            </span>
          </div>
          {showPointsLabel && (
            <p className="text-xs font-mono text-[#CBD5E1] tabular-nums mt-0.5">
              {effectivePoints.toLocaleString()} BP
              {resolved && resolved.nextThreshold !== null && (
                <span className="text-[#94A3B8]">
                  {' '}
                  · {resolved.pointsToNext} BP to next tier
                </span>
              )}
            </p>
          )}
        </div>
      </div>

      {showProgress && resolved && (
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-[#07090F] border border-[#222B3B] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${resolved.progressPercent}%`,
                background: `linear-gradient(90deg, ${def.accentHex}, ${def.glowHex})`,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-[#94A3B8] tabular-nums">
            <span>{resolved.pointsInDivision} / 100 BP Division</span>
            <span>{resolved.nextThreshold ? `Next: ${resolved.nextThreshold} BP` : 'Apex Tier'}</span>
          </div>
        </div>
      )}
    </div>
  );
};
