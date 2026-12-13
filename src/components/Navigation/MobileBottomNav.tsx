import React from 'react';
import {
  Dumbbell,
  LayoutDashboard,
  Menu,
  Scroll,
  Users,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMenu }) => {
  const { activeTab, setActiveTab } = useGame();

  const items = [
    {
      id: 'dashboard',
      label: 'Command',
      icon: LayoutDashboard,
      isActive: activeTab === 'dashboard',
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
    {
      id: 'social',
      label: 'Social',
      icon: Users,
      isActive:
        activeTab === 'social' ||
        activeTab === 'leaderboard' ||
        activeTab === 'friends' ||
        activeTab === 'activity-feed' ||
        activeTab === 'workout-parties' ||
        activeTab === 'friendships' ||
        activeTab === 'chat' ||
        activeTab === 'rivals',
    },
  ];

  return (
    <nav
      aria-label="Mobile Primary Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0B1018]/96 backdrop-blur-md border-t border-[#1C2935] px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-md mx-auto grid grid-cols-5 gap-1">
        {items.map(item => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                item.isActive
                  ? 'text-[#F5F7FA] bg-[#15202B] border border-[#00E5FF]/35'
                  : 'text-[#687586] hover:text-[#A3AFBF]'
              }`}
            >
              <Icon
                className={`w-4 h-4 ${item.isActive ? 'text-[#00E5FF]' : 'text-current'}`}
              />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          className="min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#A3AFBF] hover:text-[#F5F7FA] transition-colors cursor-pointer"
          aria-label="Open all features menu"
        >
          <Menu className="w-4 h-4 text-[#00E5FF]" />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
};
