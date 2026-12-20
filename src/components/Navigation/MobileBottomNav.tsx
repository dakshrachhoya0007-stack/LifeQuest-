import React from 'react';
import {
  Dumbbell,
  LayoutDashboard,
  Menu,
  Scroll,
  Swords,
  LockKeyhole,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMenu }) => {
  const { activeTab, setActiveTab, user } = useGame();

  const items = [
    {
      id: 'dashboard',
      label: 'Command',
      icon: LayoutDashboard,
      isActive: activeTab === 'dashboard',
    },
    {
      id: 'battle',
      label: 'BATTLE',
      icon: Swords,
      isActive: activeTab === 'battle',
    },
    {
      id: 'fitness-intelligence',
      label: 'Fitness',
      icon: Dumbbell,
      isActive:
        activeTab === 'fitness-intelligence' ||
        activeTab === 'fitness' ||
        activeTab === 'vision-training' ||
        activeTab === 'aether-vision' ||
        activeTab === 'nutrition',
    },
    {
      id: 'progression',
      label: 'Quests',
      icon: Scroll,
      isActive:
        activeTab === 'progression' ||
        activeTab === 'quests' ||
        activeTab === 'achievements' ||
        activeTab === 'skill-tree',
    },
  ];

  return (
    <nav
      aria-label="Mobile Primary Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0D111A]/96 backdrop-blur-md border-t border-[#222B3B] px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-md mx-auto grid grid-cols-5 gap-1">
        {items.map(item => {
          const Icon = item.icon;
          const isLocked = !user && item.id !== 'dashboard';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-label={isLocked ? `${item.label}, locked. Sign in to unlock.` : item.label}
              className={`relative min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                item.isActive
                  ? 'text-[#F8FAFC] bg-[#192233] border border-[#3B82F6]/50'
                  : 'text-[#94A3B8] hover:text-[#CBD5E1]'
              }`}
            >
              <Icon
                className={`w-4 h-4 ${
                  item.isActive
                    ? item.id === 'battle'
                      ? 'text-[#EF4444]'
                      : 'text-[#3B82F6]'
                    : 'text-current'
                }`}
              />
              <span className="truncate max-w-full px-1">{item.label}</span>
              {isLocked && (
                <LockKeyhole className="absolute top-1 right-2 w-3 h-3 text-[#64748B]" aria-hidden="true" />
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          className="min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors cursor-pointer"
          aria-label="Open all features menu"
        >
          <Menu className="w-4 h-4 text-[#3B82F6]" />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
};
