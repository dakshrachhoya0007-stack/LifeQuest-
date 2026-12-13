import React from 'react';
import {
  CheckSquare,
  Coins,
  Droplets,
  Dumbbell,
  Sparkles,
  Utensils,
  WifiOff,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import { getDateKeyOffset } from '../data/initialAetheriaData';
import { BottomSheet, PrimaryButton, SecondaryButton } from './ui';

export const GlobalOverlays: React.FC = () => {
  const {
    toasts,
    floatingXp,
    levelUpEvent,
    dismissLevelUp,
    isQuickLogOpen,
    setQuickLogOpen,
    isNotificationsOpen,
    setNotificationsOpen,
    game,
    markAllNotificationsRead,
    setSubView,
    addWaterGlass,
    isOffline,
    setIsOffline,
  } = useAetheria();

  const todayKey = getDateKeyOffset(0);

  return (
    <>
      {/* Offline Banner */}
      {isOffline && (
        <div
          role="status"
          className="sticky top-0 z-50 bg-[#F43F5E]/95 text-white text-[12px] font-medium px-4 py-2 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="w-4 h-4" />
            Offline mode — quest actions queue locally until reconnected.
          </span>
          <button
            type="button"
            onClick={() => setIsOffline(false)}
            className="underline font-semibold cursor-pointer"
          >
            Reconnect
          </button>
        </div>
      )}

      {/* Floating XP Sparkle Bursts */}
      <div className="fixed top-20 right-5 z-50 pointer-events-none flex flex-col gap-2 items-end">
        {floatingXp.map(item => (
          <div
            key={item.id}
            className="animate-xp-float px-3.5 py-1.5 rounded-full bg-[#241540]/95 border border-[#FBBF24]/65 shadow-[0_6px_22px_rgba(251,191,36,0.45)] flex items-center gap-2 text-[13px] font-rajdhani font-bold tabular-nums text-[#FDE68A]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>+{item.xp} XP</span>
            {item.forgeXp > 0 && <span className="text-[#A78BFA]">+{item.forgeXp} Forge</span>}
          </div>
        ))}
      </div>

      {/* Toast Stack */}
      <div
        aria-live="polite"
        className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-[380px] pointer-events-none space-y-2"
      >
        {toasts.map(toast => {
          const border =
            toast.tone === 'gold'
              ? 'border-[#FBBF24]/65'
              : toast.tone === 'success'
              ? 'border-[#34D399]/60'
              : toast.tone === 'danger'
              ? 'border-[#F43F5E]/70'
              : 'border-[#A78BFA]/55';
          return (
            <div
              key={toast.id}
              className={`rounded-[16px] bg-[#1A0F2E]/95 backdrop-blur-xl border ${border} px-4 py-3 shadow-[0_12px_32px_rgba(11,6,21,0.85)] animate-sheet-up`}
            >
              <div className="font-rajdhani font-bold text-[14px] text-[#F5F3FF]">
                {toast.title}
              </div>
              {toast.subtitle && (
                <div className="text-[12px] text-[#B8A9D9]">{toast.subtitle}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Quick-Log Bottom Sheet (+ FAB) */}
      <BottomSheet
        isOpen={isQuickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        title="Quick Action Log"
      >
        <div className="grid grid-cols-2 gap-3">
          {[
            {
              label: 'Log Workout',
              desc: 'Start sets & boss DMG',
              icon: <Dumbbell className="w-5 h-5 text-[#F43F5E]" />,
              color: 'border-[#F43F5E]/35',
              action: () => {
                setQuickLogOpen(false);
                setSubView('workout');
              },
            },
            {
              label: 'Log Meal',
              desc: 'Track calories & protein',
              icon: <Utensils className="w-5 h-5 text-[#34D399]" />,
              color: 'border-[#34D399]/35',
              action: () => {
                setQuickLogOpen(false);
                setSubView('nutrition');
              },
            },
            {
              label: 'Log Water (+250ml)',
              desc: '+20 XP · Fill glass',
              icon: <Droplets className="w-5 h-5 text-[#38BDF8]" />,
              color: 'border-[#38BDF8]/35',
              action: () => {
                addWaterGlass(todayKey);
                setQuickLogOpen(false);
              },
            },
            {
              label: 'Check Habit',
              desc: 'Keep streak blazing',
              icon: <CheckSquare className="w-5 h-5 text-[#A78BFA]" />,
              color: 'border-[#A78BFA]/35',
              action: () => {
                setQuickLogOpen(false);
                setSubView('habits');
              },
            },
          ].map(card => (
            <button
              key={card.label}
              type="button"
              onClick={card.action}
              className={`min-h-[92px] p-4 rounded-[20px] bg-[#241540]/85 border ${card.color} hover:border-[#A78BFA] text-left flex flex-col justify-between transition-all active:scale-[0.96] cursor-pointer`}
            >
              <div className="w-10 h-10 rounded-[12px] bg-[#140B24] flex items-center justify-center">
                {card.icon}
              </div>
              <div className="mt-2">
                <div className="font-rajdhani font-bold text-[15px] text-[#F5F3FF]">
                  {card.label}
                </div>
                <div className="text-[11px] text-[#B8A9D9]">{card.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </BottomSheet>

      {/* Notifications Bottom Sheet */}
      <BottomSheet
        isOpen={isNotificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        title="Citadel Dispatches"
      >
        <div className="space-y-3">
          {game.notifications.map(n => (
            <div
              key={n.id}
              className={`p-3.5 rounded-[16px] border ${
                n.read
                  ? 'bg-[#140B24]/70 border-white/10 opacity-75'
                  : 'bg-[#241540]/85 border-[#A78BFA]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-rajdhani font-bold text-[14px] text-[#F5F3FF]">{n.title}</h4>
                <span className="text-[11px] text-[#7C6B9E]">{n.timeAgo}</span>
              </div>
              <p className="text-[12px] text-[#B8A9D9] mt-1">{n.body}</p>
            </div>
          ))}
          <SecondaryButton
            fullWidth
            onClick={() => {
              markAllNotificationsRead();
              setNotificationsOpen(false);
            }}
          >
            Mark All Read
          </SecondaryButton>
        </div>
      </BottomSheet>

      {/* Full-Screen Level Up Burst + Gold Confetti */}
      {levelUpEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Level Up Celebration"
          className="fixed inset-0 z-50 bg-[#0B0615]/90 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(139,92,246,0.52), rgba(251,191,36,0.12) 45%, transparent 72%)',
            }}
          />

          {/* Gold Particles Confetti */}
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
            {Array.from({ length: 18 }).map((_, idx) => (
              <span
                key={idx}
                className="absolute w-2.5 h-2.5 rounded-sm"
                style={{
                  left: `${(idx * 17 + 8) % 92}%`,
                  top: `${(idx * 11) % 35}%`,
                  backgroundColor: idx % 2 === 0 ? '#FBBF24' : '#A78BFA',
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  ['--tx' as any]: `${(idx % 2 === 0 ? 1 : -1) * (20 + idx * 4)}px`,
                  animation: `confettiFall ${1.5 + (idx % 4) * 0.35}s ease-out infinite`,
                }}
              />
            ))}
          </div>

          <div className="relative z-10 max-w-xs space-y-4 animate-sheet-up">
            <div className="w-24 h-24 mx-auto rounded-full bg-[#241540] border-2 border-[#FBBF24] shadow-[0_0_48px_rgba(251,191,36,0.55)] flex items-center justify-center">
              <span className="font-cinzel font-bold text-[36px] text-[#FDE68A] tabular-nums">
                {levelUpEvent.newLevel}
              </span>
            </div>

            <h2
              className="font-cinzel font-bold text-[34px] tracking-wider bg-clip-text text-transparent"
              style={{
                backgroundImage: 'linear-gradient(135deg, #FDE68A 0%, #FBBF24 45%, #A78BFA 100%)',
              }}
            >
              LEVEL UP!
            </h2>
            <p className="text-[14px] text-[#B8A9D9]">
              Your hero ascended to Level {levelUpEvent.newLevel}. Max stamina and raid power increased!
            </p>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#241540] border border-[#FBBF24]/45 text-[#FDE68A] font-rajdhani font-bold text-[14px]">
              <Coins className="w-4 h-4 text-[#FBBF24]" />
              <span>Bonus +50 Forge XP Unlocked</span>
            </div>
            <div className="pt-2">
              <PrimaryButton onClick={dismissLevelUp}>Claim Power</PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
