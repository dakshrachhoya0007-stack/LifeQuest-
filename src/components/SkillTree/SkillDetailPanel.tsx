import React from 'react';
import {
  CONSTELLATION_BRANCH_MAP,
  evaluateConstellationNode,
  getConstellationNodeById,
} from '../../data/constellationSkillTree';
import type {
  ConstellationNodeDefinition,
  ConstellationProgressSummary,
  PlayerAttributeProgress,
  SkillAttributeId,
} from '../../types/game';
import { BRANCH_EMBLEM_IMAGE_PATHS, ConstellationGlyphIcon } from './ConstellationGlyphs';
import {
  ArrowRight,
  Check,
  Crown,
  Lock,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';

interface SkillDetailPanelProps {
  node: ConstellationNodeDefinition | null;
  constellation: ConstellationProgressSummary;
  attributes: Record<SkillAttributeId, PlayerAttributeProgress>;
  isMutating: boolean;
  feedback: { type: 'success' | 'error'; message: string } | null;
  onUpgradeOrUnlock: (node: ConstellationNodeDefinition) => void;
  onSelectPrerequisite: (prereqId: string) => void;
  onClose: () => void;
}

export const SkillDetailPanel: React.FC<SkillDetailPanelProps> = ({
  node,
  constellation,
  attributes,
  isMutating,
  feedback,
  onUpgradeOrUnlock,
  onSelectPrerequisite,
  onClose,
}) => {
  if (!node) return null;

  const branch = CONSTELLATION_BRANCH_MAP[node.branchId];
  const attrProgress = attributes[node.linkedAttributeId];
  const evaluation = evaluateConstellationNode(
    node,
    constellation.nodeLevels,
    attributes,
    constellation.availableSkillPoints
  );

  const isMaxed = evaluation.currentLevel >= node.maxLevel;
  const isUnlocked = evaluation.currentLevel >= 1;
  const canAction = !isMaxed && evaluation.requirementsMet && evaluation.canAfford;

  const nextLevel = Math.min(node.maxLevel, evaluation.currentLevel + 1);
  const currentBenefit =
    evaluation.currentLevel > 0 ? node.benefitsPerLevel[evaluation.currentLevel - 1] : null;
  const nextBenefit = !isMaxed ? node.benefitsPerLevel[nextLevel - 1] : null;

  const attrPct = attrProgress ? attrProgress.progressPercent : 0;

  return (
    <aside
      aria-label="Skill inspection panel"
      className="flex flex-col h-full bg-[#0B1018]/96 backdrop-blur-xl border border-[#1C2935] rounded-2xl shadow-2xl overflow-hidden text-[#F5F7FA]"
    >
      {/* Top Hero Header with Branch Crest Artwork */}
      <div className="relative p-5 border-b border-[#1C2935] bg-gradient-to-br from-[#111A24] to-[#0B1018]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            background: `radial-gradient(circle at 85% 20%, rgba(${branch.glowRgba}, 0.4), transparent 65%)`,
          }}
        />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            {/* Custom Node Artwork Crest */}
            <div className="relative w-14 h-14 rounded-2xl shrink-0 bg-[#050609] border border-[#00E5FF]/40 flex items-center justify-center overflow-hidden shadow-lg">
              {BRANCH_EMBLEM_IMAGE_PATHS[node.branchId] && (
                <img
                  src={BRANCH_EMBLEM_IMAGE_PATHS[node.branchId]}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-30"
                />
              )}
              <span
                className="relative z-10 flex items-center justify-center"
                style={{
                  color: isMaxed
                    ? '#FFB547'
                    : isUnlocked
                    ? branch.primaryHex
                    : evaluation.visualState === 'available'
                    ? '#00E5FF'
                    : '#A3AFBF',
                }}
              >
                <ConstellationGlyphIcon glyph={node.glyph} className="w-7 h-7" />
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#A3AFBF]">
                <span className="font-semibold" style={{ color: branch.primaryHex }}>
                  {branch.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Tier {node.tier}</span>
                {node.isMilestone && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#FF3CAC] font-semibold">Keystone</span>
                  </>
                )}
              </div>

              <h3 className="font-['Space_Grotesk'] font-bold text-lg sm:text-xl text-[#F5F7FA] leading-tight mt-0.5 text-balance">
                {evaluation.isHiddenMystery ? `${node.name} (Locked Node)` : node.name}
              </h3>

              <p className="text-xs text-[#A3AFBF] mt-0.5">
                {node.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close skill panel"
            className="p-2 rounded-lg text-[#687586] hover:text-[#F5F7FA] hover:bg-white/5 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Rank Progress Strip */}
        <div className="relative z-10 mt-4 pt-3 border-t border-[#1C2935] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-label={`Rank ${evaluation.currentLevel} of ${node.maxLevel}`}>
            {Array.from({ length: node.maxLevel }).map((_, i) => {
              const filled = i < evaluation.currentLevel;
              return (
                <span
                  key={i}
                  className="h-2 w-6 rounded-full transition-colors"
                  style={{
                    backgroundColor: filled
                      ? isMaxed
                        ? '#FFB547'
                        : branch.primaryHex
                      : 'rgba(255,255,255,0.1)',
                  }}
                />
              );
            })}
          </div>
          <div className="text-xs font-mono tabular-nums text-[#F5F7FA]">
            Rank {evaluation.currentLevel}/{node.maxLevel}
            <span className="mx-1.5 text-[#687586]" aria-hidden="true">·</span>
            <span
              className="font-semibold"
              style={{
                color: isMaxed
                  ? '#FFB547'
                  : isUnlocked
                  ? '#A3FF12'
                  : evaluation.visualState === 'available'
                  ? '#00E5FF'
                  : '#687586',
              }}
            >
              {isMaxed
                ? 'Max Mastery'
                : isUnlocked
                ? 'Active'
                : evaluation.visualState === 'available'
                ? 'Ready to Unlock'
                : evaluation.visualState === 'discovered'
                ? 'Discovered'
                : 'Locked'}
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable Inspection Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {evaluation.isHiddenMystery && (
          <div className="rounded-xl bg-[#111A24] border border-[#00E5FF]/35 p-3 text-xs text-[#A3AFBF]">
            Unlock prior nodes in <strong className="text-[#F5F7FA]">{branch.regionTitle}</strong> to reveal its full path.
          </div>
        )}

        <p className="text-sm text-[#A3AFBF] leading-relaxed">
          {node.description}
        </p>

        {/* Active & Next Level Progression Benefits */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#00E5FF]">
            Progression Benefits
          </div>
          {currentBenefit && (
            <div className="rounded-xl bg-[#111A24] border border-[#A3FF12]/35 p-3 text-xs text-[#F5F7FA]">
              <div className="text-[10px] uppercase tracking-wider text-[#A3FF12] font-semibold mb-1">
                Active Effect
              </div>
              {currentBenefit}
            </div>
          )}
          {nextBenefit && (
            <div className="rounded-xl bg-[#111A24] border border-[#1C2935] p-3 text-xs text-[#F5F7FA]">
              <div className="text-[10px] uppercase tracking-wider text-[#00E5FF] font-semibold mb-1">
                {evaluation.currentLevel === 0 ? 'Unlock Effect (Lv.1)' : `Next Rank Preview (Lv.${nextLevel})`}
              </div>
              {nextBenefit}
            </div>
          )}
          <div className="space-y-1 pt-1">
            {node.benefitsPerLevel.map((line, idx) => {
              const rank = idx + 1;
              const achieved = evaluation.currentLevel >= rank;
              return (
                <div
                  key={rank}
                  className={`text-[11px] flex items-start gap-2 ${
                    achieved ? 'text-[#F5F7FA]' : 'text-[#687586]'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {achieved ? (
                      <Check className="w-3.5 h-3.5 text-[#A3FF12]" />
                    ) : (
                      <span className="inline-block w-3.5 text-center font-mono">·</span>
                    )}
                  </span>
                  <span>{line}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Unlock Requirements & Attribute Progress */}
        <div className="space-y-3 pt-2 border-t border-[#1C2935]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#00E5FF]">
              Unlock Requirements
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#A3AFBF]">
              Cost: {isMaxed ? 'Complete' : `${evaluation.nextCost} SP`}
            </span>
          </div>

          <ul className="space-y-2 text-xs">
            {/* Skill Points Check */}
            {!isMaxed && (
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[#A3AFBF]">
                  {evaluation.canAfford ? (
                    <Check className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#FF5263] shrink-0" />
                  )}
                  <span>Skill Points Required</span>
                </span>
                <span className="font-mono tabular-nums text-[#F5F7FA]">
                  {constellation.availableSkillPoints} / {evaluation.nextCost} SP
                </span>
              </li>
            )}

            {/* Attribute Level Check */}
            <li className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#A3AFBF]">
                {(attrProgress?.level || 1) >= node.minAttributeLevel ? (
                  <Check className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#687586] shrink-0" />
                )}
                <span className="capitalize">{node.linkedAttributeId} Level {node.minAttributeLevel}</span>
              </span>
              <span className="font-mono tabular-nums text-[#A3AFBF]">
                Lv.{attrProgress?.level || 1}
              </span>
            </li>

            {/* Verified Activities Check */}
            {node.minVerifiedActivities > 0 && (
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[#A3AFBF]">
                  {(attrProgress?.totalActivities || 0) >= node.minVerifiedActivities ? (
                    <Check className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#687586] shrink-0" />
                  )}
                  <span>Verified Activities</span>
                </span>
                <span className="font-mono tabular-nums text-[#A3AFBF]">
                  {attrProgress?.totalActivities || 0} / {node.minVerifiedActivities}
                </span>
              </li>
            )}

            {/* Interactive Prerequisite Nodes */}
            {node.prerequisites.map(pid => {
              const prereq = getConstellationNodeById(pid);
              const met = (constellation.nodeLevels[pid] || 0) >= 1;
              return (
                <li key={pid} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[#A3AFBF] min-w-0">
                    {met ? (
                      <Check className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#687586] shrink-0" />
                    )}
                    <span className="truncate">Prerequisite: {prereq?.name || pid}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectPrerequisite(pid)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#00E5FF] hover:text-[#A3FF12] shrink-0 cursor-pointer"
                  >
                    Inspect
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Progress toward next attribute level */}
          {attrProgress && (
            <div className="pt-2">
              <div className="flex items-center justify-between text-[11px] text-[#687586] mb-1.5 tabular-nums">
                <span className="capitalize">
                  {node.linkedAttributeId} Progress to Lv.{Math.min(10, attrProgress.level + 1)}
                </span>
                <span className="font-mono">{attrPct}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#15202B] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${attrPct}%`,
                    backgroundColor: branch.primaryHex,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <p className="text-[11px] text-[#687586]">
          Title: <span className="text-[#FFB547] font-semibold">{node.masteryTitle}</span>
        </p>
      </div>

      {/* Footer Action Bar */}
      <div className="p-4 border-t border-[#1C2935] bg-[#0B1018] space-y-2.5">
        {feedback && (
          <div
            role="status"
            className={`px-3 py-2 rounded-xl border text-xs ${
              feedback.type === 'success'
                ? 'bg-[#A3FF12]/10 border-[#A3FF12]/40 text-[#A3FF12]'
                : 'bg-[#FF5263]/10 border-[#FF5263]/40 text-[#FF5263]'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {isMaxed ? (
          <div className="w-full py-2.5 px-4 rounded-xl bg-[#FFB547]/12 border border-[#FFB547]/45 text-[#FFB547] flex items-center justify-center gap-2 text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider">
            <Crown className="w-4 h-4 shrink-0" />
            Maximum Mastery Achieved
          </div>
        ) : isUnlocked && evaluation.requirementsMet && evaluation.canAfford ? (
          <button
            type="button"
            disabled={isMutating}
            onClick={() => onUpgradeOrUnlock(node)}
            className="w-full py-3 px-4 rounded-xl bg-[#00E5FF] hover:bg-[#33ECFF] active:scale-[0.99] transition-all text-[#050609] font-['Space_Grotesk'] font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            {isMutating
              ? 'Upgrading Node...'
              : `Upgrade to Level ${nextLevel} (${evaluation.nextCost} SP)`}
          </button>
        ) : evaluation.requirementsMet && evaluation.canAfford ? (
          <button
            type="button"
            disabled={isMutating}
            onClick={() => onUpgradeOrUnlock(node)}
            className="w-full py-3 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#B4FF3D] active:scale-[0.99] transition-all text-[#050609] font-['Space_Grotesk'] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Shield className="w-4 h-4 shrink-0" />
            {isMutating
              ? 'Activating Node...'
              : `Unlock Skill (${evaluation.nextCost} SP)`}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="w-full py-2.5 px-4 rounded-xl bg-[#111A24] border border-[#1C2935] text-[#687586] font-['Space_Grotesk'] font-bold text-xs uppercase tracking-wider cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            {!evaluation.requirementsMet
              ? 'Requirements Not Yet Met'
              : `Need ${evaluation.nextCost} Skill Points`}
          </button>
        )}
      </div>
    </aside>
  );
};
