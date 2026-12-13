import React, { useEffect, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { territoryAetheriaMapImg } from '../../assets/images';
import type { TerritoryMissionStance } from '../../types/game';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import { RpgScrollReveal } from '../Motion/RpgMotionPrimitives';
import {
  Castle,
  Crown,
  Flame,
  History,
  MapPin,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';

export const TerritoryWarsView: React.FC = () => {
  const {
    guilds,
    territoryWarsState,
    refreshTerritoryWars,
    registerGuildTerritoryWar,
    selectTerritoryMission,
  } = useGame();

  const [selectedTerritoryId, setSelectedTerritoryId] = useState<string>('ter_obsidian_mountains');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void refreshTerritoryWars();
  }, []);

  useEffect(() => {
    if (territoryWarsState?.playerStatus?.selectedTerritoryId) {
      setSelectedTerritoryId(territoryWarsState.playerStatus.selectedTerritoryId);
    }
  }, [territoryWarsState?.playerStatus?.selectedTerritoryId]);

  const flash = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3500);
  };

  const myGuild = guilds.find(g => g.isMember) || null;
  const territories = territoryWarsState?.territories || [];
  const activeTerritory =
    territories.find(t => t.id === selectedTerritoryId) || territories[0] || null;
  const playerStatus = territoryWarsState?.playerStatus;

  const handleRegisterGuild = async () => {
    if (!myGuild) {
      flash('error', 'Join or create a Guild before entering Territory Wars.');
      return;
    }
    setBusyAction('register');
    const res = await registerGuildTerritoryWar(
      myGuild.id,
      myGuild.name,
      myGuild.tag || myGuild.name.slice(0, 4).toUpperCase(),
      myGuild.membersCount || 1
    );
    setBusyAction(null);
    if (res.success) {
      flash('success', `${myGuild.name} registered for this Territory War campaign.`);
    } else {
      flash('error', res.error || 'Could not register guild.');
    }
  };

  const handleSelectMission = async (territoryId: string, stance: TerritoryMissionStance) => {
    setSelectedTerritoryId(territoryId);
    setBusyAction(`stance-${stance}`);
    const res = await selectTerritoryMission(territoryId, stance);
    setBusyAction(null);
    if (res.success) {
      flash('success', `Active war orders updated: ${stance} campaign in selected territory.`);
    } else {
      flash('error', res.error || 'Could not update territory stance.');
    }
  };

  const regionTopGuilds = activeTerritory
    ? Object.values(activeTerritory.guildScores || {})
        .sort((a, b) => b.points - a.points)
        .slice(0, 5)
    : [];

  return (
    <div className="space-y-6">
      {/* Campaign Banner */}
      <FeatureBanner themeId="social" className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
            <span className="font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#00E5FF]">
              Guild vs Guild 2D Campaign
            </span>
            <span className="text-[#687586]" aria-hidden="true">·</span>
            <span className="text-[#A3AFBF] font-mono tabular-nums">
              Min Guild Size: {territoryWarsState?.campaign.minGuildMembers ?? 2}
            </span>
          </div>
          <h2 className="text-2xl font-black font-['Space_Grotesk'] text-[#F5F7FA]">
            {territoryWarsState?.campaign.title || 'War for Aetheria'}
          </h2>
          <p className="text-xs sm:text-sm text-[#A3AFBF] max-w-2xl mt-1">
            Earn guild territory points purely through verified workouts, healthy habits, and cooperative challenges. Choose an Aetheria region and stance on the tactical map.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-[#050609] border border-[#1C2935] text-xs">
            <span className="text-[#A3AFBF]">Daily Contribution: </span>
            <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
              {playerStatus?.dailyPointsToday || 0} / {playerStatus?.dailyPointsCap || 250}
            </span>
          </div>

          {myGuild && !playerStatus?.eligible && (
            <button
              type="button"
              disabled={busyAction === 'register'}
              onClick={() => void handleRegisterGuild()}
              className="lq-btn lq-btn-primary flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Castle className="w-4 h-4 shrink-0" />
              <span>{busyAction === 'register' ? 'Enlisting...' : `Enlist [${myGuild.tag || 'GUILD'}]`}</span>
            </button>
          )}
        </div>
      </FeatureBanner>

      {notice && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-semibold ${
            notice.type === 'success'
              ? 'bg-[#A3FF12]/12 border-[#A3FF12]/45 text-[#A3FF12]'
              : 'bg-[#FF5263]/12 border-[#FF5263]/45 text-[#FF5263]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {!playerStatus?.eligible && (
        <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] px-4 py-3 text-xs text-[#A3AFBF] flex flex-wrap items-center justify-between gap-3">
          <span>
            {playerStatus?.eligibilityReason ||
              'Join an eligible Guild to contribute points and unlock bonus territory cosmetics.'}
          </span>
          {myGuild && (
            <button
              type="button"
              onClick={() => void handleRegisterGuild()}
              className="lq-btn lq-btn-primary px-3.5 py-1.5 rounded-lg font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Register Guild Now
            </button>
          )}
        </div>
      )}

      {/* 2D Interactive Tactical Map + Region Orders Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 lq-surface rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-3 text-xs">
            <span className="font-['Space_Grotesk'] font-bold text-[#F5F7FA] uppercase tracking-wider flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#00E5FF]" />
              2D Tactical Map of Aetheria
            </span>
            <span className="text-[#A3AFBF]">Click a region node to inspect &amp; deploy</span>
          </div>

          <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border border-[#1C2935] bg-[#050609]">
            <img
              src={territoryAetheriaMapImg}
              alt="2D Fantasy Map of Aetheria"
              className="absolute inset-0 w-full h-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050609]/85 via-transparent to-[#050609]/35" />

            {/* 2D SVG Tactical Overlay */}
            <svg
              viewBox="0 0 100 62.5"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              {territories.slice(0, -1).map((t, i) => {
                const next = territories[i + 1];
                return (
                  <line
                    key={`${t.id}-${next.id}`}
                    x1={t.mapX}
                    y1={(t.mapY * 62.5) / 100}
                    x2={next.mapX}
                    y2={(next.mapY * 62.5) / 100}
                    stroke="rgba(0, 229, 255, 0.52)"
                    strokeWidth="0.35"
                    strokeDasharray="1 1"
                  />
                );
              })}
            </svg>

            {/* Interactive Region Pins */}
            {territories.map(territory => {
              const isSelected = activeTerritory?.id === territory.id;
              const isPlayerAssigned = playerStatus?.selectedTerritoryId === territory.id;
              return (
                <button
                  key={territory.id}
                  type="button"
                  onClick={() => setSelectedTerritoryId(territory.id)}
                  style={{ left: `${territory.mapX}%`, top: `${territory.mapY}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-xl border text-left transition-all shadow-lg cursor-pointer ${
                    isSelected
                      ? 'bg-[#111A24]/95 border-[#00E5FF] shadow-[0_0_18px_rgba(0,229,255,0.34)] scale-105 z-20'
                      : 'bg-[#050609]/92 border-[#1C2935] hover:border-[#00E5FF]/75 z-10'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <MapPin
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isPlayerAssigned ? 'text-[#A3FF12]' : 'text-[#00E5FF]'
                      }`}
                    />
                    <span className="text-[11px] font-['Space_Grotesk'] font-bold text-[#F5F7FA] whitespace-nowrap">
                      {territory.name}
                    </span>
                    {isPlayerAssigned && (
                      <span className="text-[9px] font-mono uppercase font-bold text-[#A3FF12]">
                        Assigned
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[#A3AFBF] font-mono tabular-nums mt-0.5 whitespace-nowrap">
                    {territory.ownerGuildTag ? `[${territory.ownerGuildTag}]` : 'Unclaimed'} · {territory.totalPoints} pts
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Region Details & Stance Selector */}
        <div className="xl:col-span-5 lq-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          {activeTerritory ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#00E5FF]">
                    {activeTerritory.subtitle}
                  </div>
                  <h3 className="text-xl font-black font-['Space_Grotesk'] text-[#F5F7FA]">
                    {activeTerritory.name}
                  </h3>
                </div>
                <div className="text-right text-xs font-mono text-[#00E5FF] tabular-nums shrink-0">
                  {activeTerritory.totalPoints} pts
                </div>
              </div>

              <div className="rounded-xl bg-[#050609] border border-[#1C2935] p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A3AFBF]">Controlling Guild</span>
                  <span className="font-bold text-[#F5F7FA]">
                    {activeTerritory.ownerGuildName
                      ? `[${activeTerritory.ownerGuildTag}] ${activeTerritory.ownerGuildName}`
                      : 'Contested Frontier'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A3AFBF]">Conquest Reward</span>
                  <span className="text-[#FFB547] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#FFB547]" />
                    {activeTerritory.bonusCosmeticName}
                  </span>
                </div>
              </div>

              {/* Stance Selection */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#A3AFBF]">
                  Deploy Personal War Stance
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSelectMission(activeTerritory.id, 'offensive')}
                    className={`lq-btn flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      playerStatus?.selectedTerritoryId === activeTerritory.id &&
                      playerStatus?.selectedStance === 'offensive'
                        ? 'bg-[#FF5263]/15 border-[#FF5263] text-[#FF5263]'
                        : 'bg-[#050609] border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA] hover:border-[#FF5263]/60'
                    }`}
                  >
                    <Flame className="w-4 h-4 shrink-0" />
                    <span>Offensive Push</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSelectMission(activeTerritory.id, 'defensive')}
                    className={`lq-btn flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      playerStatus?.selectedTerritoryId === activeTerritory.id &&
                      playerStatus?.selectedStance === 'defensive'
                        ? 'bg-[#00E5FF] border-[#00E5FF] text-[#050609]'
                        : 'bg-[#050609] border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA] hover:border-[#00E5FF]'
                    }`}
                  >
                    <Shield className="w-4 h-4 shrink-0" />
                    <span>Defensive Hold</span>
                  </button>
                </div>
              </div>

              {/* Region Guild Leaderboard */}
              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-[#A3AFBF]">
                  Regional Guild Standings
                </div>
                {regionTopGuilds.length === 0 ? (
                  <p className="text-xs text-[#687586]">No verified guild points scored in this sector yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {regionTopGuilds.map((gs, idx) => (
                      <div
                        key={gs.guildId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#050609] border border-[#1C2935] text-xs"
                      >
                        <span className="font-semibold text-[#F5F7FA]">
                          #{idx + 1} [{gs.guildTag}] {gs.guildName}
                        </span>
                        <span className="font-mono text-[#00E5FF] tabular-nums">{gs.points} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Campaign Standings & Past History */}
      <RpgScrollReveal>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="lq-surface rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#00E5FF] mb-3">
              <Crown className="w-4 h-4 text-[#FFB547]" />
              <span>Overall Guild Campaign Standings</span>
            </div>
            {(territoryWarsState?.standings || []).length === 0 ? (
              <p className="text-xs text-[#687586]">No guilds have scored points yet in this campaign.</p>
            ) : (
              <div className="space-y-2">
                {territoryWarsState?.standings.map(row => (
                  <div
                    key={row.guildId}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#050609] border border-[#1C2935] hover:border-[#00E5FF] transition-colors text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-bold text-[#FFB547] tabular-nums">#{row.rank}</span>
                      <span className="font-bold text-[#F5F7FA] truncate">
                        [{row.guildTag}] {row.guildName}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[#A3AFBF] font-mono tabular-nums shrink-0">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {row.contributorsCount}
                      </span>
                      <span>{row.territoriesControlled} Sectors</span>
                      <span className="text-[#00E5FF] font-bold">{row.totalPoints} pts</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lq-surface rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-['Space_Grotesk'] font-bold uppercase tracking-wider text-[#00E5FF] mb-3">
              <History className="w-4 h-4 text-[#00E5FF]" />
              <span>Past Territory Conquests</span>
            </div>
            {(territoryWarsState?.history || []).length === 0 ? (
              <p className="text-xs text-[#687586]">Resolved campaign records will appear here at season end.</p>
            ) : (
              <div className="space-y-2">
                {territoryWarsState?.history.map(h => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#050609] border border-[#1C2935] text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#F5F7FA]">{h.territoryName}</div>
                      <div className="text-[11px] text-[#A3AFBF]">
                        {h.winningGuildName ? `Captured by [${h.winningGuildTag}] ${h.winningGuildName}` : 'Unclaimed'}
                      </div>
                    </div>
                    <span className="font-mono text-[#00E5FF] tabular-nums">{h.totalPoints} pts</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </RpgScrollReveal>
    </div>
  );
};
