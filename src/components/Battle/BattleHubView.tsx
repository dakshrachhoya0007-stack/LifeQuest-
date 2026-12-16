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
} from '../../services/battleService';
import type {
  BattleOverviewResponse,
  CountryTournament,
  GuildWarRecord,
} from '../../types/game';
import { CountryTournamentsTab } from './CountryTournamentsTab';
import { GuildWarsTab } from './GuildWarsTab';
import { ArenaPvpTab } from './ArenaPvpTab';

export type BattleModeTab = 'tournaments' | 'guild_wars' | 'arena';

export const BattleHubView: React.FC = () => {
  const { user, guilds } = useGame();
  const [subTab, setSubTab] = useState<BattleModeTab>('arena');
  const [overview, setOverview] = useState<BattleOverviewResponse | null>(null);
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
      const [ov, tr, gw] = await Promise.all([
        fetchBattleOverviewServer(),
        fetchCountryTournamentsServer(),
        fetchGuildWarsServer(),
      ]);
      setOverview(ov);
      setTournaments(tr.tournaments);
      setGuildWarsData(gw);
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
    <div className="max-w-[1380px] mx-auto space-y-6">
      <FeatureBanner className="rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00E5FF]">
              Competitive Play · {overview?.seasonName || 'Season 1'}
            </div>
            <h1 className="font-['Space_Grotesk'] font-black text-2xl sm:text-3xl text-[#F5F7FA] tracking-tight">
              BATTLE
            </h1>
            <p className="text-xs sm:text-sm text-[#A3AFBF]">
              Compete in Country Battle, Guild War, or real-time 1v1, 2v2, and 4v4 Arena.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {overview && (
              <div className="px-4 py-2.5 rounded-xl bg-[#0B1018] border border-[#1C2935] flex items-center gap-2 text-xs font-mono">
                <Coins className="w-4 h-4 text-[#FFB547]" />
                <span className="font-bold text-[#F5F7FA] tabular-nums">
                  {overview.battleCoins.toLocaleString()} BC
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={loadAllBattleData}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#111A24] border border-[#1C2935] text-xs font-semibold text-[#A3AFBF] hover:text-[#F5F7FA] flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Sync
            </button>
          </div>
        </div>
      </FeatureBanner>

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
                  ? 'bg-[#00E5FF] text-[#050609] border-[#00E5FF]'
                  : 'bg-[#111A24] text-[#A3AFBF] border-[#1C2935] hover:text-[#F5F7FA] hover:border-[#00E5FF]/40'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {error && (
        <div className="p-4 rounded-2xl bg-[#FF5263]/10 border border-[#FF5263]/40 text-xs text-[#FF5263]">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="p-12 rounded-2xl bg-[#111A24] border border-[#1C2935] text-center text-xs text-[#A3AFBF]">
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
