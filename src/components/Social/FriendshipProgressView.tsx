import React, { useEffect, useState } from 'react';
import { useGame } from '../../context/GameContext';
import {
  COOP_FRIENDSHIP_MISSIONS,
  FRIENDSHIP_LEVEL_THRESHOLDS,
} from '../../data/aaaGamingData';
import { PresenceBadge } from '../Brand/PresenceBadge';
import { Character2DAvatar } from '../Character/Character2DAvatar';
import { extractCustomAvatarUrl } from '../../data/nitroProfileThemes';
import { FeatureSurfaceCard } from '../Theme/FeatureThemePrimitives';
import { AnimatedProgressBar } from '../Motion/RpgMotionPrimitives';
import { Award, History, ShieldCheck, Users } from 'lucide-react';

export const FriendshipProgressView: React.FC = () => {
  const {
    friendshipLevels,
    refreshFriendshipsExtended,
    claimFriendshipCoopMission,
    openPublicProfile,
    getPlayerPresence,
  } = useGame();

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void refreshFriendshipsExtended();
  }, []);

  const flash = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3200);
  };

  const handleClaimCoopMission = async (friendId: string, missionId: string) => {
    const key = `${friendId}-${missionId}`;
    setBusyKey(key);
    const res = await claimFriendshipCoopMission(friendId, missionId);
    setBusyKey(null);
    if (res.success) flash('success', 'Cooperative Friendship Mission claimed!');
    else flash('error', res.error || 'Complete more verified cooperative sessions first.');
  };

  return (
    <div className="space-y-6">
      <FeatureSurfaceCard className="p-4 sm:p-5 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#A3FF12] font-semibold">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          Co-op Progress · Lv. 1–6
        </div>
        <h2 className="font-['Space_Grotesk'] font-black text-xl text-[#F5F7FA]">
          MUTUAL FRIENDSHIP LEVELS
        </h2>
      </FeatureSurfaceCard>

      {notice && (
        <div
          className={`rounded-xl px-4 py-3 text-xs border ${
            notice.type === 'success'
              ? 'bg-[#A3FF12]/15 border-[#A3FF12]/45 text-[#A3FF12]'
              : 'bg-[#FF5263]/15 border-[#FF5263]/45 text-[#FF5263]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {friendshipLevels.length === 0 ? (
        <div className="lq-surface rounded-2xl p-10 text-center space-y-2">
          <Users className="w-7 h-7 text-[#00E5FF] mx-auto" />
          <p className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">No Mutual Companion Progress Yet</p>
          <p className="text-xs text-[#A3AFBF]">
            Add friends and complete a Workout Party or Arena battle together to start leveling up your mutual bond.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {friendshipLevels.map(record => {
            const tierMeta =
              FRIENDSHIP_LEVEL_THRESHOLDS.find(t => t.level === record.friendshipLevel) ||
              FRIENDSHIP_LEVEL_THRESHOLDS[0];
            const pct = Math.min(
              100,
              Math.round((record.friendshipXp / Math.max(1, record.nextLevelXp)) * 100)
            );
            const presence = getPlayerPresence(record.friendId).status;

            return (
              <div
                key={record.pairKey}
                className="lq-card rounded-2xl p-5 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="relative">
                      <Character2DAvatar
                        characterClass={record.friendClass}
                        customAvatarUrl={extractCustomAvatarUrl(record.friendAvatarUrl)}
                        size="sm"
                        showFrame={false}
                        showAura={false}
                      />
                      <PresenceBadge
                        status={presence}
                        size="xs"
                        className="absolute -bottom-0.5 -right-0.5"
                      />
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => openPublicProfile(record.friendId)}
                        className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] hover:text-[#00E5FF] transition-colors cursor-pointer"
                      >
                        {record.friendUsername}
                      </button>
                      <p className="text-xs text-[#00E5FF] font-semibold">
                        Level {record.friendshipLevel} · {tierMeta.title}
                      </p>
                      <p className="text-[11px] text-[#A3AFBF] tabular-nums">
                        {record.totalCoopActivities} Verified Shared Sessions · Unlocks: {tierMeta.rewardLabel}
                      </p>
                    </div>
                  </div>

                  <div className="min-w-[220px] space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-[#A3AFBF]">Friendship XP</span>
                      <span className="text-[#00E5FF] font-bold">
                        {record.friendshipXp} / {record.nextLevelXp}
                      </span>
                    </div>
                    <AnimatedProgressBar
                      percentage={pct}
                      className="h-2 rounded-full bg-[#050609] border border-[#1C2935] overflow-hidden"
                      barClassName="bg-[#00E5FF]"
                    />
                  </div>
                </div>

                {/* Coop Missions */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#1C2935]/60">
                  {COOP_FRIENDSHIP_MISSIONS.map(m => {
                    const claimed = record.completedMissionIds.includes(m.id);
                    const eligible = record.totalCoopActivities >= m.targetActivities && !claimed;
                    const busy = busyKey === `${record.friendId}-${m.id}`;

                    return (
                      <div
                        key={m.id}
                        className="rounded-xl bg-[#050609]/80 border border-[#1C2935] p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between text-[11px] text-[#00E5FF]">
                            <span className="font-semibold flex items-center gap-1">
                              <Award className="w-3.5 h-3.5" />
                              +{m.friendshipXpReward} Bond XP
                            </span>
                            <span className="font-mono tabular-nums">
                              {Math.min(record.totalCoopActivities, m.targetActivities)}/{m.targetActivities}
                            </span>
                          </div>
                          <h4 className="font-['Space_Grotesk'] font-bold text-xs text-[#F5F7FA] mt-1">{m.title}</h4>
                          <p className="text-[11px] text-[#A3AFBF] mt-1">{m.description}</p>
                        </div>

                        <button
                          type="button"
                          disabled={!eligible || busy}
                          onClick={() => void handleClaimCoopMission(record.friendId, m.id)}
                          className={`py-1.5 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                            claimed
                              ? 'bg-[#A3FF12]/15 border border-[#A3FF12]/45 text-[#A3FF12]'
                              : eligible
                              ? 'lq-btn lq-btn-primary py-1.5 px-3 text-xs cursor-pointer'
                              : 'bg-[#0B1018] border border-[#1C2935] text-[#687586]'
                          }`}
                        >
                          {claimed ? 'Completed' : eligible ? 'Claim Bond XP' : 'In Progress'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Bond History */}
                {record.recentHistory.length > 0 && (
                  <div className="pt-2 border-t border-[#1C2935] space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#A3AFBF] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#00E5FF]" />
                      Recent Cooperative History
                    </p>
                    <div className="space-y-1 text-xs">
                      {record.recentHistory.slice(0, 4).map(h => (
                        <div key={h.id} className="flex items-center justify-between tabular-nums">
                          <span className="text-[#A3AFBF]">{h.label}</span>
                          <span className="font-mono text-[#A3FF12]">+{h.xpAwarded} XP</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

