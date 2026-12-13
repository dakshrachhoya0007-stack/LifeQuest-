import React, { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Send,
  Shield,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import {
  Avatar,
  BadgeChip,
  Card,
  EmptyState,
  Input,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  SegmentedControl,
} from '../components/ui';

type SocialSubTab = 'guild' | 'friends' | 'leaderboard' | 'chat';
type LeaderboardScope = 'weekly' | 'all_time' | 'friends';

export const GuildSocialScreen: React.FC = () => {
  const {
    profile,
    game,
    acceptFriendRequest,
    declineFriendRequest,
    addFriendByUsername,
    sendGuildChatMessage,
    toggleGuildMembership,
    pushToast,
  } = useAetheria();

  const [tab, setTab] = useState<SocialSubTab>('guild');
  const [lbScope, setLbScope] = useState<LeaderboardScope>('weekly');
  const [friendSearch, setFriendSearch] = useState('');
  const [chatText, setChatText] = useState('');
  const [newGuildName, setNewGuildName] = useState('');

  const leaderboardEntries = useMemo(() => {
    const base = [
      { id: 'lb1', username: 'LyraVane', level: 16, xp: 3120, allTimeXp: 44800, isFriend: true },
      { id: 'lb2', username: 'ZenithMonk', level: 14, xp: 2490, allTimeXp: 36900, isFriend: true },
      { id: 'lb3', username: 'AldricIron', level: 15, xp: 2810, allTimeXp: 41200, isFriend: false },
      { id: 'lb4', username: 'DorianAsh', level: 11, xp: 1740, allTimeXp: 24100, isFriend: true },
      { id: 'lb5', username: 'MiraFrost', level: 9, xp: 1390, allTimeXp: 16400, isFriend: false },
      {
        id: profile.id,
        username: profile.username,
        level: game.level,
        xp: game.xp + 340,
        allTimeXp: 29400 + game.xp,
        isFriend: true,
        isSelf: true,
      },
    ];
    const filtered = lbScope === 'friends' ? base.filter(b => b.isFriend) : base;
    return filtered.sort((a, b) =>
      lbScope === 'all_time' ? b.allTimeXp - a.allTimeXp : b.xp - a.xp
    );
  }, [game.level, game.xp, lbScope, profile.id, profile.username]);

  const selfRank = leaderboardEntries.findIndex(e => e.id === profile.id) + 1;

  return (
    <div className="space-y-4 animate-page-enter">
      <SegmentedControl
        options={[
          { id: 'guild', label: 'Guild' },
          { id: 'friends', label: 'Friends' },
          { id: 'leaderboard', label: 'Ranks' },
          { id: 'chat', label: 'Chat' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {/* 1. GUILD TAB */}
      {tab === 'guild' && (
        <div className="space-y-4">
          {!game.guild.joined ? (
            <EmptyState
              icon={<Shield className="w-7 h-7" />}
              title="No Active Guild"
              message="Join Vanguard of Aetheria or forge your own guild banner to tackle weekly raids together."
              ctaLabel="Rejoin Vanguard of Aetheria"
              onCta={() => {
                toggleGuildMembership();
                pushToast({ title: 'Joined Vanguard of Aetheria', tone: 'gold' });
              }}
            />
          ) : (
            <>
              <Card variant="highlighted" className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <BadgeChip tone="gold" icon={<Crown className="w-3 h-3" />}>
                      Citadel Guild
                    </BadgeChip>
                    <h2 className="font-cinzel font-bold text-[21px] text-[#F5F3FF] mt-1.5">
                      {game.guild.name}
                    </h2>
                    <p className="text-[12px] text-[#B8A9D9]">{game.guild.motto}</p>
                  </div>
                  <BadgeChip tone="violet" icon={<Users className="w-3 h-3" />}>
                    {game.guild.members.length}/20
                  </BadgeChip>
                </div>

                <ProgressBar
                  value={game.guild.weeklyProgressXp}
                  max={game.guild.weeklyGoalXp}
                  leftLabel="Weekly Guild Raid Goal"
                  rightLabel={`${game.guild.weeklyProgressXp.toLocaleString()} / ${game.guild.weeklyGoalXp.toLocaleString()} XP`}
                  fillGradient="linear-gradient(90deg, #8B5CF6 0%, #FBBF24 100%)"
                />
              </Card>

              <Card className="space-y-3">
                <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
                  Guild Roster
                </h3>
                <div className="space-y-2.5">
                  {game.guild.members.map(member => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-3 py-1.5 border-b border-white/5 last:border-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={member.username} level={member.level} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[14px] font-semibold text-[#F5F3FF] truncate">
                              {member.username}
                            </span>
                            {member.online && (
                              <span className="w-2 h-2 rounded-full bg-[#34D399]" title="Online" />
                            )}
                          </div>
                          <div className="text-[11px] text-[#B8A9D9]">
                            {member.role} · {member.heroClass}
                          </div>
                        </div>
                      </div>
                      <span className="font-rajdhani font-bold text-[14px] text-[#FDE68A] tabular-nums">
                        {member.weeklyXp.toLocaleString()} XP
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <SecondaryButton fullWidth onClick={toggleGuildMembership}>
                Leave Guild (Preview Empty State)
              </SecondaryButton>
            </>
          )}

          {!game.guild.joined && (
            <Card className="space-y-3">
              <Input
                label="Or Create New Guild"
                placeholder="Guild name (e.g. Astral Keepers)"
                value={newGuildName}
                onChange={e => setNewGuildName(e.target.value)}
              />
              <PrimaryButton
                onClick={() => {
                  toggleGuildMembership();
                  pushToast({
                    title: newGuildName.trim() ? `Founded ${newGuildName.trim()}` : 'Joined Guild',
                    tone: 'gold',
                  });
                }}
              >
                Create & Enter Guild
              </PrimaryButton>
            </Card>
          )}
        </div>
      )}

      {/* 2. FRIENDS TAB */}
      {tab === 'friends' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Add Friend by Username"
                  placeholder="Enter hero name..."
                  value={friendSearch}
                  onChange={e => setFriendSearch(e.target.value)}
                />
              </div>
              <PrimaryButton
                fullWidth={false}
                className="px-4 min-h-[48px]"
                onClick={() => {
                  if (addFriendByUsername(friendSearch)) setFriendSearch('');
                }}
              >
                <UserPlus className="w-4 h-4" />
              </PrimaryButton>
            </div>
          </Card>

          {game.friendRequests.length > 0 && (
            <Card variant="highlighted" className="space-y-2.5">
              <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[14px] text-[#FDE68A]">
                Request Inbox ({game.friendRequests.length})
              </h3>
              {game.friendRequests.map(req => (
                <div key={req.id} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={req.username} level={req.level} size="sm" />
                    <div>
                      <div className="text-[14px] font-semibold text-[#F5F3FF]">{req.username}</div>
                      <div className="text-[11px] text-[#B8A9D9] capitalize">{req.heroClass}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Accept friend request"
                      onClick={() => acceptFriendRequest(req.id)}
                      className="w-10 h-10 rounded-xl bg-[#34D399]/20 border border-[#34D399]/50 text-[#34D399] flex items-center justify-center cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Decline friend request"
                      onClick={() => declineFriendRequest(req.id)}
                      className="w-10 h-10 rounded-xl bg-[#F43F5E]/15 border border-[#F43F5E]/40 text-[#FDA4AF] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </Card>
          )}

          <Card className="space-y-3">
            <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
              Allies ({game.friends.length})
            </h3>
            {game.friends.map(friend => (
              <div
                key={friend.id}
                className="flex items-center justify-between gap-3 py-1.5 border-b border-white/5 last:border-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={friend.username} level={friend.level} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14px] font-semibold text-[#F5F3FF] truncate">
                        {friend.username}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          friend.online ? 'bg-[#34D399]' : 'bg-[#7C6B9E]'
                        }`}
                      />
                    </div>
                    <div className="text-[11px] text-[#B8A9D9] truncate">{friend.lastActivity}</div>
                  </div>
                </div>
                <BadgeChip tone="violet">{friend.rank}</BadgeChip>
              </div>
            ))}
          </Card>
        </div>
      )}

      {/* 3. LEADERBOARD TAB */}
      {tab === 'leaderboard' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {[
              { id: 'weekly', label: 'Weekly' },
              { id: 'all_time', label: 'All-time' },
              { id: 'friends', label: 'Friends' },
            ].map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLbScope(f.id as LeaderboardScope)}
                className={`min-h-[38px] px-4 rounded-full text-[12px] font-semibold border cursor-pointer transition ${
                  lbScope === f.id
                    ? 'bg-[#8B5CF6] border-[#A78BFA] text-white'
                    : 'bg-[#1A0F2E] border-white/15 text-[#B8A9D9]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Top 3 Podium */}
          <div className="grid grid-cols-3 gap-2 items-end pt-2">
            {[1, 0, 2].map(podiumIdx => {
              const entry = leaderboardEntries[podiumIdx];
              if (!entry) return <div key={podiumIdx} />;
              const rankNum = podiumIdx + 1;
              const ringColor =
                rankNum === 1 ? '#FBBF24' : rankNum === 2 ? '#CBD5E1' : '#D97706';
              return (
                <Card
                  key={entry.id}
                  variant={rankNum === 1 ? 'highlighted' : 'default'}
                  className={`text-center p-3 flex flex-col items-center gap-1.5 ${
                    rankNum === 1 ? 'pb-5 -mt-2' : ''
                  }`}
                >
                  <Trophy className="w-4 h-4" style={{ color: ringColor }} />
                  <Avatar name={entry.username} level={entry.level} size="sm" ringColor={ringColor} />
                  <div className="text-[12px] font-semibold text-[#F5F3FF] truncate w-full">
                    {entry.username}
                  </div>
                  <div className="font-rajdhani font-bold text-[13px] tabular-nums" style={{ color: ringColor }}>
                    {(lbScope === 'all_time' ? entry.allTimeXp : entry.xp).toLocaleString()}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Ranked List */}
          <Card className="space-y-2">
            {leaderboardEntries.map((entry, idx) => (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-2 p-2.5 rounded-[14px] ${
                  entry.id === profile.id ? 'bg-[#8B5CF6]/20 border border-[#A78BFA]/45' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 font-rajdhani font-bold text-[15px] text-[#B8A9D9] tabular-nums">
                    #{idx + 1}
                  </span>
                  <span className="text-[14px] font-semibold text-[#F5F3FF] truncate">
                    {entry.username} {entry.id === profile.id && '(You)'}
                  </span>
                </div>
                <span className="font-rajdhani font-bold text-[14px] text-[#FDE68A] tabular-nums">
                  {(lbScope === 'all_time' ? entry.allTimeXp : entry.xp).toLocaleString()} XP
                </span>
              </div>
            ))}
          </Card>

          {/* Current User Pinned Summary */}
          <Card variant="highlighted" className="flex items-center justify-between py-3">
            <span className="text-[13px] font-semibold text-[#F5F3FF]">
              Your Rank: #{selfRank} · {profile.username}
            </span>
            <span className="font-rajdhani font-bold text-[14px] text-[#FBBF24] tabular-nums">
              Level {game.level}
            </span>
          </Card>
        </div>
      )}

      {/* 4. CHAT TAB */}
      {tab === 'chat' && (
        <div className="space-y-3">
          <Card className="space-y-3 min-h-[320px] max-h-[420px] overflow-y-auto">
            {game.chatMessages.map(msg => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.isOwn ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[11px] text-[#7C6B9E] mb-1">
                  {msg.senderName} · {msg.timestamp}
                </span>
                <div
                  className={`max-w-[82%] px-3.5 py-2.5 rounded-[18px] text-[13px] leading-snug ${
                    msg.isOwn
                      ? 'text-white rounded-br-xs'
                      : 'bg-[#241540] border border-[#A78BFA]/20 text-[#F5F3FF] rounded-bl-xs'
                  }`}
                  style={
                    msg.isOwn
                      ? { background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)' }
                      : undefined
                  }
                >
                  {msg.text}
                </div>
              </div>
            ))}
          </Card>

          <form
            onSubmit={e => {
              e.preventDefault();
              if (!chatText.trim()) return;
              sendGuildChatMessage(chatText);
              setChatText('');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              aria-label="Guild message"
              placeholder="Message Vanguard of Aetheria..."
              value={chatText}
              onChange={e => setChatText(e.target.value)}
              className="flex-1 min-h-[48px] px-4 rounded-[16px] bg-[#140B24] border border-[#A78BFA]/25 text-[14px] text-[#F5F3FF] placeholder:text-[#7C6B9E]"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="w-12 h-12 rounded-[16px] bg-[#8B5CF6] text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.95] transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
