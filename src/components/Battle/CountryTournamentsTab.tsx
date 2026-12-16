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
      <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#00E5FF]">
            <Globe className="w-4 h-4" />
            Country Team Membership (User-Controlled)
          </div>
          <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
            {currentCountry
              ? `Representing ${currentCountry.name} (${currentCountry.code}) · ${currentCountry.continent}`
              : 'Select Your National Team'}
          </h3>
          <p className="text-xs text-[#A3AFBF]">
            All verified tournament fitness sessions contribute directly to your selected nation&apos;s global score.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCountry}
            onChange={e => setSelectedCountry(e.target.value)}
            aria-label="Select Country Team"
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs text-[#F5F7FA] focus:outline-none focus:border-[#00E5FF]"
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
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00E5FF] text-[#050609] font-bold text-xs uppercase tracking-wider hover:opacity-90 cursor-pointer disabled:opacity-40"
          >
            {savingCountry ? 'Saving...' : currentCountry ? 'Update Country' : 'Confirm Country'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-[#A3FF12]/10 border-[#A3FF12]/40 text-[#A3FF12]'
              : 'bg-[#FF5263]/10 border-[#FF5263]/40 text-[#FF5263]'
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
                ? 'bg-[#00E5FF] text-[#050609] border-[#00E5FF]'
                : 'bg-[#111A24] text-[#A3AFBF] border-[#1C2935] hover:border-[#00E5FF]/50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Active & Scheduled Tournaments */}
      {activeList.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#111A24] border border-[#1C2935] text-center text-xs text-[#687586]">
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
                className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-5"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span className="text-[#00E5FF] uppercase font-bold">{t.tier}</span>
                      <span className="text-[#687586]">·</span>
                      <span className="text-[#A3FF12] uppercase">{t.status}</span>
                      {t.continentFilter && (
                        <>
                          <span className="text-[#687586]">·</span>
                          <span className="text-[#FFB547]">{t.continentFilter} Only</span>
                        </>
                      )}
                      <span className="text-[#687586]">·</span>
                      <span className="text-[#A3AFBF] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#00E5FF]" />
                        {formatCountdown(t.endsAt)}
                      </span>
                    </div>
                    <h3 className="font-['Space_Grotesk'] font-black text-xl text-[#F5F7FA]">
                      {t.title}
                    </h3>
                    <p className="text-xs text-[#A3AFBF]">{t.subtitle}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="px-3.5 py-2 rounded-xl bg-[#0B1018] border border-[#1C2935] text-xs font-mono tabular-nums">
                      Pool: <strong className="text-[#FFB547]">{t.rewardBattleCoins} BC</strong>
                    </div>
                    {!myEntry ? (
                      <button
                        type="button"
                        disabled={busyId === t.id || !userCountryCode}
                        onClick={() => handleJoin(t.id)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00E5FF] text-[#050609] font-bold text-xs uppercase tracking-wider hover:opacity-90 cursor-pointer disabled:opacity-40"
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
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#A3FF12] text-[#050609] font-bold text-xs uppercase tracking-wider flex items-center gap-2 hover:opacity-90 cursor-pointer disabled:opacity-40"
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
                            ? 'bg-[#15202B] border-[#00E5FF] text-[#00E5FF] font-bold'
                            : reached
                            ? 'bg-[#0B1018] border-[#A3FF12]/40 text-[#A3FF12]'
                            : 'bg-[#0B1018] border-[#1C2935] text-[#687586]'
                        }`}
                      >
                        {st.label}
                      </div>
                    );
                  })}
                </div>

                {/* Global Country Standings + Player Contribution */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 p-4 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#F5F7FA] flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-[#FFB547]" />
                        Global Country Standings
                      </span>
                      <span className="font-mono text-[#687586] tabular-nums">
                        {t.participants.length} athletes entered
                      </span>
                    </div>
                    {t.countryScores.length === 0 ? (
                      <p className="text-xs text-[#687586] py-3">
                        No verified nation workouts submitted yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {t.countryScores.map(c => (
                          <div
                            key={c.countryCode}
                            className={`px-3 py-2 rounded-lg border flex items-center justify-between text-xs ${
                              c.countryCode === userCountryCode
                                ? 'bg-[#15202B] border-[#00E5FF]/50'
                                : 'bg-[#111A24] border-[#1C2935]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono font-bold text-[#00E5FF] tabular-nums">
                                #{c.rank}
                              </span>
                              <span className="font-semibold text-[#F5F7FA]">
                                {c.countryName} ({c.countryCode})
                              </span>
                              <span className="text-[11px] font-mono text-[#687586]">
                                {c.contributorsCount} active
                              </span>
                            </div>
                            <span className="font-mono font-bold text-[#A3FF12] tabular-nums">
                              {c.points.toLocaleString()} pts
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-3">
                    <span className="font-bold text-xs text-[#F5F7FA] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#00E5FF]" />
                      Your Contribution
                    </span>
                    {myEntry ? (
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#A3AFBF]">Country Squad</span>
                          <strong className="text-[#00E5FF]">
                            {myEntry.countryName} ({myEntry.countryCode})
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#A3AFBF]">Verified Points</span>
                          <strong className="font-mono text-[#A3FF12] tabular-nums">
                            {myEntry.points.toLocaleString()}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#A3AFBF]">Verified Workouts</span>
                          <strong className="font-mono text-[#F5F7FA] tabular-nums">
                            {myEntry.verifiedWorkouts}
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#687586]">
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
      <div className="p-5 rounded-2xl bg-[#111A24] border border-[#1C2935] space-y-3">
        <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
          <Medal className="w-4 h-4 text-[#FFB547]" />
          TOURNAMENT HISTORY &amp; RESULTS
        </h4>
        {pastList.length === 0 ? (
          <p className="text-xs text-[#687586]">
            Completed Country Tournaments and national champions will appear here once concluded.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pastList.map(t => (
              <div
                key={t.id}
                className="p-4 rounded-xl bg-[#0B1018] border border-[#1C2935] space-y-1 text-xs"
              >
                <p className="font-bold text-[#F5F7FA]">{t.title}</p>
                <p className="font-mono text-[#FFB547]">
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
