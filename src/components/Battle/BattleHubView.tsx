import React, { useCallback, useEffect, useState } from 'react';
import {
  Coins,
  Flag,
  Globe,
  RefreshCw,
  Swords,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import {
  fetchBattleOverviewServer,
  fetchCountryTournamentsServer,
  fetchGuildWarsServer,
  fetchRankedOverviewServer,
} from '../../services/battleService';
import type {
  BattleOverviewResponse,
  CountryTournament,
  GuildWarRecord,
  RankedOverviewResponse,
} from '../../types/game';
import { CountryTournamentsTab } from './CountryTournamentsTab';
import { GuildWarsTab } from './GuildWarsTab';
import { ArenaPvpTab } from './ArenaPvpTab';
import { RankedOverviewPanel } from './RankedOverviewPanel';

export type BattleModeTab = 'tournaments' | 'guild_wars' | 'arena';

export const BattleHubView: React.FC = () => {
  const { user, guilds } = useGame();
  const [subTab, setSubTab] = useState<BattleModeTab>('arena');
  const [overview, setOverview] = useState<BattleOverviewResponse | null>(null);
  const [rankedOverview, setRankedOverview] = useState<RankedOverviewResponse | null>(null);
  const [tournaments, setTournaments] = useState<CountryTournament[]>([]);
  const [guildWarsData, setGuildWarsData] = useState<{
    wars: GuildWarRecord[];
    myGuild: Record<string, any> | null;
    knownGuilds: Array<{ id: string; name: string; tag: string }>;
    territories: Array<Record<string, any>>;
    seasonalChampionship: Array<{
      guildId: string;
      guildName: string;
      guildTag: string;
      wins: number;
      totalPoints: number;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAllBattleData = useCallback(async () => {
    try {
      const [ov, tr, gw, rk] = await Promise.all([
        fetchBattleOverviewServer(),
        fetchCountryTournamentsServer(),
        fetchGuildWarsServer(),
        fetchRankedOverviewServer().catch(() => null),
      ]);
      setOverview(ov);
      setTournaments(tr.tournaments);
      setGuildWarsData(gw);
      if (rk) setRankedOverview(rk);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Battle data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllBattleData();
    const interval = window.setInterval(loadAllBattleData, 15000);
    return () => window.clearInterval(interval);
  }, [loadAllBattleData]);

  useEffect(() => {
    const onBattleUpdate = () => {
      loadAllBattleData();
    };
    window.addEventListener('lifequest:battle-update', onBattleUpdate);
    return () => window.removeEventListener('lifequest:battle-update', onBattleUpdate);
  }, [loadAllBattleData]);

  const fallbackMyGuild = React.useMemo(() => {
    if (guildWarsData?.myGuild) return guildWarsData.myGuild;
    const memberGuild = guilds.find(g => g.isMember);
    return memberGuild
      ? {
          id: memberGuild.id,
          name: memberGuild.name,
          tag: memberGuild.tag,
          role: memberGuild.myRole || 'member',
        }
      : null;
  }, [guildWarsData?.myGuild, guilds]);

  const tabs: Array<{
    id: BattleModeTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'tournaments', label: 'Country Battle', icon: Globe },
    { id: 'guild_wars', label: 'Guild War', icon: Flag },
    { id: 'arena', label: 'Arena', icon: Swords },
  ];

  return (
    <div className="lq-battle-view max-w-[1380px] mx-auto space-y-6">
      <FeatureBanner className="rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-wider text-[#F97316]">
              Competitive Play · {rankedOverview?.season?.seasonName || overview?.seasonName || 'Season 1'}
            </div>
            <h1 className="font-['Space_Grotesk'] font-black text-2xl sm:text-3xl text-[#F8FAFC] tracking-tight">
              BATTLE
            </h1>
            <p className="text-xs sm:text-sm text-[#CBD5E1]">
              Climb from Bronze III to Grandmaster across isolated Country Battle, Guild War, and 1v1, 2v2, and 4v4 Arena ladders.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {overview && (
              <div className="px-4 py-2.5 rounded-xl bg-[#0D111A] border border-[#222B3B] flex items-center gap-2 text-xs font-mono">
                <Coins className="w-4 h-4 text-[#FBBF24]" />
                <span className="font-bold text-[#F8FAFC] tabular-nums">
                  {overview.battleCoins.toLocaleString()} BC
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={loadAllBattleData}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#131926] border border-[#222B3B] text-xs font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-[#EF4444]/50 flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Sync
            </button>
          </div>
        </div>
      </FeatureBanner>

      {/* Competitive Ranked Season & Top 100 Ladders */}
      <RankedOverviewPanel
        rankedOverview={rankedOverview}
        currentUserId={user?.id || ''}
        userCountryCode={overview?.userCountry.code || user?.countryCode || null}
      />

      {/* Simplified 3-Tab Battle Navigation */}
      <nav aria-label="Battle Modes" className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
        {tabs.map(t => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-[#EF4444] to-[#F97316] text-[#07090F] border-transparent shadow-lg shadow-[#EF4444]/20'
                  : 'bg-[#131926] text-[#CBD5E1] border-[#222B3B] hover:text-[#F8FAFC] hover:border-[#EF4444]/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {error && (
        <div className="p-4 rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/40 text-xs text-[#EF4444]">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="p-12 rounded-2xl bg-[#0D111A] border border-[#222B3B] text-center text-xs text-[#CBD5E1]">
          Loading Battle Modes...
        </div>
      ) : (
        <>
          {subTab === 'tournaments' && (
            <CountryTournamentsTab
              tournaments={tournaments}
              userCountryCode={overview?.userCountry.code || user?.countryCode || null}
              currentUserId={user?.id || ''}
              onRefresh={loadAllBattleData}
            />
          )}

          {subTab === 'guild_wars' && guildWarsData && (
            <GuildWarsTab
              wars={guildWarsData.wars}
              myGuild={fallbackMyGuild}
              knownGuilds={guildWarsData.knownGuilds}
              territories={guildWarsData.territories}
              seasonalChampionship={guildWarsData.seasonalChampionship}
              guildRanked={rankedOverview?.standings?.guild || null}
              onRefresh={loadAllBattleData}
            />
          )}

          {subTab === 'arena' && (
            <ArenaPvpTab
              currentUserId={user?.id || ''}
              onBalanceChange={loadAllBattleData}
            />
          )}
        </>
      )}
    </div>
  );
};
