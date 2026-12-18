import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Globe,
  Medal,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import type { CountryTournament, CountryTournamentTier } from '../../types/game';
import { BATTLE_COUNTRIES, getCountryByCode } from '../../data/battleData';
import {
  contributeCountryTournamentServer,
  joinCountryTournamentServer,
  setPlayerCountryServer,
} from '../../services/battleService';
import { BattleLiveCameraModal } from './BattleLiveCameraModal';
import { useGame } from '../../context/GameContext';

interface CountryTournamentsTabProps {
  tournaments: CountryTournament[];
  userCountryCode: string | null;
  currentUserId: string;
  onRefresh: () => Promise<void>;
}

const STAGES_TIMELINE = [
  { id: 'registration', label: 'Registration' },
  { id: 'qualification', label: 'Qualification' },
  { id: 'group_stage', label: 'Group Stage' },
  { id: 'knockout', label: 'Knockout' },
  { id: 'finals', label: 'Finals' },
  { id: 'completed', label: 'Completed' },
] as const;

export const CountryTournamentsTab: React.FC<CountryTournamentsTabProps> = ({
  tournaments,
  userCountryCode,
  currentUserId,
  onRefresh,
}) => {
  const { updateUser } = useGame();
  const [selectedCountry, setSelectedCountry] = useState(userCountryCode || '');
  const [tierFilter, setTierFilter] = useState<'all' | CountryTournamentTier>('all');
  const [savingCountry, setSavingCountry] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [cameraTournament, setCameraTournament] = useState<CountryTournament | null>(null);

  const currentCountry = getCountryByCode(userCountryCode);

  const filteredTournaments = useMemo(() => {
    if (tierFilter === 'all') return tournaments;
    return tournaments.filter(t => t.tier === tierFilter);
  }, [tournaments, tierFilter]);

  const activeList = filteredTournaments.filter(t => t.status !== 'completed' && t.status !== 'cancelled');
  const pastList = filteredTournaments.filter(t => t.status === 'completed');

  const handleSaveCountry = async () => {
    if (!selectedCountry) return;
    setSavingCountry(true);
    setFeedback(null);
    try {
      const res = await setPlayerCountryServer(selectedCountry);
      await updateUser({ countryCode: res.country.code, countryName: res.country.name });
      await onRefresh();
      setFeedback({
        kind: 'ok',
        text: `Country team locked to ${res.country.name} (${res.country.code}).`,
      });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to update country.' });
    } finally {
      setSavingCountry(false);
    }
  };

  const handleJoin = async (tournamentId: string) => {
    setBusyId(tournamentId);
    setFeedback(null);
    try {
      await joinCountryTournamentServer(tournamentId);
      await onRefresh();
      setFeedback({ kind: 'ok', text: 'Registered your nation squad for the tournament.' });
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Unable to join tournament.' });
    } finally {
      setBusyId(null);
    }
  };

  const formatCountdown = (iso: string) => {
    const diff = Date.parse(iso) - Date.now();
    if (!Number.isFinite(diff) || diff <= 0) return 'Ended';
    const days = Math.floor(diff / 86_400_000);
    const hrs = Math.floor((diff % 86_400_000) / 3_600_000);
    return days > 0 ? `${days}d ${hrs}h left` : `${hrs}h left`;
  };

  return (
    <div className="space-y-6">
      {/* User-Controlled Country Team Selection */}
      <div className="p-5 rounded-2xl bg-[#0D111A] border border-[#222B3B] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#F97316]">
            <Globe className="w-4 h-4" />
            Country Team Membership (User-Controlled)
          </div>
          <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F8FAFC]">
            {currentCountry
              ? `Representing ${currentCountry.name} (${currentCountry.code}) · ${currentCountry.continent}`
              : 'Select Your National Team'}
          </h3>
          <p className="text-xs text-[#CBD5E1]">
            All verified tournament fitness sessions contribute directly to your selected nation&apos;s global score.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCountry}
            onChange={e => setSelectedCountry(e.target.value)}
            aria-label="Select Country Team"
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#131926] border border-[#222B3B] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="">Choose country...</option>
            {BATTLE_COUNTRIES.map(c => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.code}) · {c.continent}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedCountry || savingCountry}
            onClick={handleSaveCountry}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#EF4444] to-[#F97316] text-[#07090F] font-bold text-xs uppercase tracking-wider hover:brightness-110 cursor-pointer disabled:opacity-40"
          >
            {savingCountry ? 'Saving...' : currentCountry ? 'Update Country' : 'Confirm Country'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-[#10B981]/10 border-[#10B981]/45 text-[#10B981]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/45 text-[#EF4444]'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tier Filter */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: 'All Tiers' },
            { id: 'world', label: 'World Championships' },
            { id: 'continental', label: 'Continental Cups' },
            { id: 'weekly', label: 'Weekly International' },
            { id: 'national', label: 'National Series' },
          ] as const
        ).map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTierFilter(item.id)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              tierFilter === item.id
                ? 'bg-[#EF4444] text-[#07090F] border-[#EF4444]'
                : 'bg-[#0D111A] text-[#CBD5E1] border-[#222B3B] hover:border-[#F97316]/50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Active & Scheduled Tournaments */}
      {activeList.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#0D111A] border border-[#222B3B] text-center text-xs text-[#94A3B8]">
          No active tournaments match this tier filter.
        </div>
      ) : (
        <div className="space-y-5">
          {activeList.map(t => {
            const myEntry = t.participants.find(p => p.userId === currentUserId);
            const stageIdx = Math.max(
              0,
              STAGES_TIMELINE.findIndex(s => s.id === t.stage)
            );
            return (
              <div
                key={t.id}
                className="p-5 rounded-2xl bg-[#0D111A] border border-[#222B3B] space-y-5"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span className="text-[#F97316] uppercase font-bold">{t.tier}</span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#10B981] uppercase">{t.status}</span>
                      {t.continentFilter && (
                        <>
                          <span className="text-[#94A3B8]">·</span>
                          <span className="text-[#FBBF24]">{t.continentFilter} Only</span>
                        </>
                      )}
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#CBD5E1] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                        {formatCountdown(t.endsAt)}
                      </span>
                    </div>
                    <h3 className="font-['Space_Grotesk'] font-black text-xl text-[#F8FAFC]">
                      {t.title}
                    </h3>
                    <p className="text-xs text-[#CBD5E1]">{t.subtitle}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="px-3.5 py-2 rounded-xl bg-[#131926] border border-[#222B3B] text-xs font-mono tabular-nums">
                      Pool: <strong className="text-[#FBBF24]">{t.rewardBattleCoins} BC</strong>
                    </div>
                    {!myEntry ? (
                      <button
                        type="button"
                        disabled={busyId === t.id || !userCountryCode}
                        onClick={() => handleJoin(t.id)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EF4444] text-[#07090F] font-bold text-xs uppercase tracking-wider hover:brightness-110 cursor-pointer disabled:opacity-40"
                      >
                        {busyId === t.id
                          ? 'Joining...'
                          : !userCountryCode
                          ? 'Select Country Above'
                          : 'Join Tournament'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={t.status !== 'active'}
                        onClick={() => setCameraTournament(t)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#EF4444] to-[#F97316] text-[#07090F] font-bold text-xs uppercase tracking-wider flex items-center gap-2 hover:brightness-110 cursor-pointer disabled:opacity-40"
                      >
                        <Camera className="w-4 h-4" />
                        Log Verified Workout
                      </button>
                    )}
                  </div>
                </div>

                {/* Stage Progression Bar */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {STAGES_TIMELINE.map((st, idx) => {
                    const reached = idx <= stageIdx;
                    const current = idx === stageIdx;
                    return (
                      <div
                        key={st.id}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-mono text-center ${
                          current
                            ? 'bg-[#192233] border-[#EF4444] text-[#F97316] font-bold'
                            : reached
                            ? 'bg-[#131926] border-[#10B981]/45 text-[#10B981]'
                            : 'bg-[#131926] border-[#222B3B] text-[#94A3B8]'
                        }`}
                      >
                        {st.label}
                      </div>
                    );
                  })}
                </div>

                {/* Global Country Standings + Player Contribution */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 p-4 rounded-xl bg-[#131926] border border-[#222B3B] space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#F8FAFC] flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-[#FBBF24]" />
                        Global Country Standings
                      </span>
                      <span className="font-mono text-[#94A3B8] tabular-nums">
                        {t.participants.length} athletes entered
                      </span>
                    </div>
                    {t.countryScores.length === 0 ? (
                      <p className="text-xs text-[#94A3B8] py-3">
                        No verified nation workouts submitted yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {t.countryScores.map(c => (
                          <div
                            key={c.countryCode}
                            className={`px-3 py-2 rounded-lg border flex items-center justify-between text-xs ${
                              c.countryCode === userCountryCode
                                ? 'bg-[#192233] border-[#3B82F6]/60'
                                : 'bg-[#0D111A] border-[#222B3B]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono font-bold text-[#F97316] tabular-nums">
                                #{c.rank}
                              </span>
                              <span className="font-semibold text-[#F8FAFC]">
                                {c.countryName} ({c.countryCode})
                              </span>
                              <span className="text-[11px] font-mono text-[#94A3B8]">
                                {c.contributorsCount} active
                              </span>
                            </div>
                            <span className="font-mono font-bold text-[#10B981] tabular-nums">
                              {c.points.toLocaleString()} pts
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-[#131926] border border-[#222B3B] space-y-3">
                    <span className="font-bold text-xs text-[#F8FAFC] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#F97316]" />
                      Your Contribution
                    </span>
                    {myEntry ? (
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#CBD5E1]">Country Squad</span>
                          <strong className="text-[#F97316]">
                            {myEntry.countryName} ({myEntry.countryCode})
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#CBD5E1]">Verified Points</span>
                          <strong className="font-mono text-[#10B981] tabular-nums">
                            {myEntry.points.toLocaleString()}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#CBD5E1]">Verified Workouts</span>
                          <strong className="font-mono text-[#F8FAFC] tabular-nums">
                            {myEntry.verifiedWorkouts}
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#94A3B8]">
                        Join this tournament with your selected country to begin scoring verified points.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Past Completed Tournaments */}
      <div className="p-5 rounded-2xl bg-[#0D111A] border border-[#222B3B] space-y-3">
        <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F8FAFC] flex items-center gap-2">
          <Medal className="w-4 h-4 text-[#FBBF24]" />
          TOURNAMENT HISTORY &amp; RESULTS
        </h4>
        {pastList.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            Completed Country Tournaments and national champions will appear here once concluded.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pastList.map(t => (
              <div
                key={t.id}
                className="p-4 rounded-xl bg-[#131926] border border-[#222B3B] space-y-1 text-xs"
              >
                <p className="font-bold text-[#F8FAFC]">{t.title}</p>
                <p className="font-mono text-[#FBBF24]">
                  Champion:{' '}
                  {t.winnerCountryName
                    ? `${t.winnerCountryName} (${t.winnerCountryCode})`
                    : 'No verified entries'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <BattleLiveCameraModal
        isOpen={Boolean(cameraTournament)}
        title={cameraTournament ? `Tournament Session: ${cameraTournament.title}` : ''}
        subtitle="Complete camera-verified reps to score points for your nation."
        onClose={() => setCameraTournament(null)}
        onSubmitVerified={async telemetry => {
          if (!cameraTournament) return;
          const res = await contributeCountryTournamentServer(cameraTournament.id, telemetry);
          await onRefresh();
          setFeedback({
            kind: 'ok',
            text: `Verified! Added +${res.pointsAwarded} tournament pts & +${res.coinsEarned} Battle Coins.`,
          });
        }}
      />
    </div>
  );
};
