import React, { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Crown,
  Flag,
  Globe,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import type { BattleEconomyState, BattleRewardCategory } from '../../types/game';
import { ARENA_DIVISIONS } from '../../data/battleData';
import { claimBattleRewardServer, equipBattleRewardServer } from '../../services/battleService';

interface BattleEconomyTabProps {
  economy: BattleEconomyState;
  onEconomyUpdated: (next: BattleEconomyState) => void;
}

const CATEGORY_OPTIONS: Array<{ id: 'all' | BattleRewardCategory; label: string }> = [
  { id: 'all', label: 'All Rewards' },
  { id: 'character_cosmetic', label: 'Cosmetics' },
  { id: 'victory_animation', label: 'Victory FX' },
  { id: 'exclusive_title', label: 'Titles' },
  { id: 'guild_banner', label: 'Guild Banners' },
  { id: 'country_badge', label: 'Country Badges' },
  { id: 'arena_skin', label: 'Arena Skins' },
  { id: 'seasonal_trophy', label: 'Trophies' },
];

export const BattleEconomyTab: React.FC<BattleEconomyTabProps> = ({
  economy,
  onEconomyUpdated,
}) => {
  const [filter, setFilter] = useState<'all' | BattleRewardCategory>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const divIndex = (d: string) =>
    Math.max(0, ARENA_DIVISIONS.findIndex(item => item.division === d));

  const items =
    filter === 'all'
      ? economy.rewardsCatalog
      : economy.rewardsCatalog.filter(r => r.category === filter);

  const handleClaim = async (rewardId: string) => {
    setBusyId(rewardId);
    setFeedback(null);
    try {
      const res = await claimBattleRewardServer(rewardId);
      onEconomyUpdated(res.economy);
      setFeedback({ kind: 'ok', text: 'Battle reward unlocked and added to your collection!' });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to unlock reward.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (rewardId: string) => {
    setBusyId(rewardId);
    setFeedback(null);
    try {
      const res = await equipBattleRewardServer(rewardId);
      onEconomyUpdated(res.economy);
      setFeedback({ kind: 'ok', text: 'Equipped competitive cosmetic loadout.' });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to equip reward.' });
    } finally {
      setBusyId(null);
    }
  };

  const isEquipped = (id: string) =>
    economy.equippedVictoryAnimationId === id ||
    economy.equippedArenaSkinId === id ||
    economy.equippedGuildBannerId === id ||
    economy.equippedCountryBadgeId === id;

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] flex items-center justify-between">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-[#687586] block">
              Available Balance
            </span>
            <p className="text-3xl font-black font-['Space_Grotesk'] text-[#FFB547] tabular-nums mt-1">
              {economy.battleCoins.toLocaleString()} BC
            </p>
            <p className="text-xs text-[#A3AFBF] mt-1">
              Lifetime earned: {economy.lifetimeEarned.toLocaleString()} BC
            </p>
          </div>
          <Coins className="w-9 h-9 text-[#FFB547]" />
        </div>

        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-2">
          <span className="text-xs font-mono uppercase tracking-wider text-[#00E5FF] block">
            Eligibility Progress
          </span>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
            <span className="text-[#A3AFBF]">Arena Wins: <strong className="text-[#F5F7FA]">{economy.eligibilityProgress.arenaWins}</strong></span>
            <span className="text-[#A3AFBF]">Peak Div: <strong className="text-[#00E5FF]">{economy.eligibilityProgress.highestDivision}</strong></span>
            <span className="text-[#A3AFBF]">Nation Pts: <strong className="text-[#F5F7FA]">{economy.eligibilityProgress.tournamentPoints}</strong></span>
            <span className="text-[#A3AFBF]">Guild Pts: <strong className="text-[#F5F7FA]">{economy.eligibilityProgress.guildWarPoints}</strong></span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#111A24] border border-[#00E5FF]/30 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#A3FF12] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-[#F5F7FA] uppercase tracking-wider">
              Strictly Fair Play · Non-Pay-to-Win
            </p>
            <p className="text-[#A3AFBF]">
              Battle Coins are earned solely from verified Arena matches, Country Tournaments, and Guild Wars. All unlocks are visual prestige—zero combat or rep multipliers.
            </p>
          </div>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {CATEGORY_OPTIONS.map(cat => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setFilter(cat.id)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              filter === cat.id
                ? 'bg-[#00E5FF] text-[#050609] border-[#00E5FF]'
                : 'bg-[#111A24] text-[#A3AFBF] border-[#1C2935] hover:border-[#00E5FF]/50'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs ${
            feedback.kind === 'ok'
              ? 'bg-[#A3FF12]/10 border-[#A3FF12]/40 text-[#A3FF12]'
              : 'bg-[#FF5263]/10 border-[#FF5263]/40 text-[#FF5263]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Rewards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {items.map(item => {
          const owned = economy.ownedRewardIds.includes(item.id);
          const equipped = isEquipped(item.id);
          const meetsWins = !item.minArenaWins || economy.eligibilityProgress.arenaWins >= item.minArenaWins;
          const meetsNation =
            !item.minTournamentPoints ||
            economy.eligibilityProgress.tournamentPoints >= item.minTournamentPoints;
          const meetsGuild =
            !item.minGuildWarPoints ||
            economy.eligibilityProgress.guildWarPoints >= item.minGuildWarPoints;
          const meetsDiv =
            !item.minArenaDivision ||
            divIndex(economy.eligibilityProgress.highestDivision) >=
              divIndex(item.minArenaDivision);
          const eligible = meetsWins && meetsNation && meetsGuild && meetsDiv;
          const canAfford = economy.battleCoins >= item.costBattleCoins;

          const CategoryIcon =
            item.category === 'guild_banner'
              ? Flag
              : item.category === 'country_badge'
              ? Globe
              : item.category === 'exclusive_title'
              ? Crown
              : item.category === 'seasonal_trophy'
              ? Trophy
              : item.category === 'arena_skin'
              ? Swords
              : item.category === 'victory_animation'
              ? Sparkles
              : Award;

          return (
            <div
              key={item.id}
              className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-10 h-10 rounded-xl bg-[#0B1018] border flex items-center justify-center shrink-0"
                      style={{ borderColor: `${item.accentHex}66` }}
                    >
                      <CategoryIcon className="w-5 h-5" style={{ color: item.accentHex }} />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider" style={{ color: item.accentHex }}>
                        {item.rarity}
                      </span>
                      <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                        {item.name}
                      </h4>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#FFB547] tabular-nums shrink-0">
                    {item.costBattleCoins} BC
                  </span>
                </div>

                <p className="text-xs text-[#A3AFBF]">{item.description}</p>
                <p className="text-[11px] font-mono text-[#687586]">
                  Requirement: {item.unlockRequirementLabel}
                </p>
              </div>

              {owned ? (
                item.category === 'character_cosmetic' ||
                item.category === 'exclusive_title' ||
                item.category === 'seasonal_trophy' ? (
                  <div className="min-h-[44px] px-4 rounded-xl bg-[#A3FF12]/10 border border-[#A3FF12]/35 text-xs font-bold text-[#A3FF12] flex items-center justify-center gap-2">
                    <Check className="w-4 h-4" />
                    Unlocked
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={equipped || busyId === item.id}
                    onClick={() => handleEquip(item.id)}
                    className={`min-h-[44px] w-full px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      equipped
                        ? 'bg-[#A3FF12]/15 border-[#A3FF12]/40 text-[#A3FF12] cursor-default'
                        : 'bg-[#15202B] border-[#00E5FF]/50 text-[#00E5FF] hover:bg-[#00E5FF] hover:text-[#050609]'
                    }`}
                  >
                    {equipped ? 'Equipped' : busyId === item.id ? 'Equipping...' : 'Equip Loadout'}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  disabled={!eligible || !canAfford || busyId === item.id}
                  onClick={() => handleClaim(item.id)}
                  className="min-h-[44px] w-full px-4 rounded-xl bg-[#00E5FF] text-[#050609] font-bold text-xs uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {busyId === item.id
                    ? 'Claiming...'
                    : !eligible
                    ? 'Requirement Locked'
                    : !canAfford
                    ? `Need ${item.costBattleCoins} BC`
                    : 'Unlock Reward'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Transaction Ledger */}
      <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-3">
        <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
          RECENT BATTLE COIN LEDGER
        </h4>
        {economy.transactions.length === 0 ? (
          <p className="text-xs text-[#687586]">
            No Battle Coin transactions recorded yet. Complete verified matches or tournaments to earn coins.
          </p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {economy.transactions.map(tx => (
              <div
                key={tx.id}
                className="px-3.5 py-2.5 rounded-xl bg-[#0B1018] border border-[#1C2935] flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="text-[#F5F7FA] font-medium truncate">{tx.source}</p>
                  <p className="text-[11px] font-mono text-[#687586]">
                    {new Date(tx.createdAt).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`font-mono font-bold tabular-nums shrink-0 ${
                    tx.delta >= 0 ? 'text-[#A3FF12]' : 'text-[#FF5263]'
                  }`}
                >
                  {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} BC
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
