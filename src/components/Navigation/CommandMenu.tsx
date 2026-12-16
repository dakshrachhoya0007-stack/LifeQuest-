import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Apple,
  Award,
  Bell,
  Brain,
  Calendar,
  Camera,
  Crown,
  Dumbbell,
  Flag,
  Flame,
  GitBranch,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Zap,
  Swords,
  User,
  Users,
  X,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { RpgModalWrapper } from '../Motion/RpgMotionPrimitives';

interface CommandDestination {
  id: string;
  label: string;
  group: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

interface CommandMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CommandMenu: React.FC<CommandMenuProps> = ({ isOpen, onClose }) => {
  const {
    user,
    setActiveTab,
    setProgressionSubTab,
    setSocialSubTab,
    setShowPremiumPreRegModal,
  } = useGame();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const destinations = useMemo<CommandDestination[]>(() => {
    const go = (tab: string) => {
      setActiveTab(tab);
      onClose();
    };

    const items: CommandDestination[] = [
      {
        id: 'dashboard',
        label: 'Command Center (Dashboard)',
        group: 'Core',
        keywords: 'home overview xp level stats streak',
        icon: LayoutDashboard,
        onSelect: () => go('dashboard'),
      },
      {
        id: 'fitness-intelligence',
        label: 'Fitness Intelligence & Workout Logger',
        group: 'Fitness',
        keywords: 'workout log exercises analytics planner history',
        icon: Dumbbell,
        onSelect: () => go('fitness-intelligence'),
      },
      {
        id: 'vision-training',
        label: 'Aether Vision Camera Training',
        group: 'Fitness',
        keywords: 'camera ai reps squat pushup plank',
        icon: Camera,
        onSelect: () => go('vision-training'),
      },
      {
        id: 'nutrition',
        label: 'Nutrition & Hydration Log',
        group: 'Fitness',
        keywords: 'food meal water calories protein',
        icon: Apple,
        onSelect: () => go('nutrition'),
      },
      {
        id: 'quests',
        label: 'Quest Board & Daily Challenges',
        group: 'Progression',
        keywords: 'quests bounties daily challenges rewards',
        icon: Zap,
        onSelect: () => {
          setProgressionSubTab('quests');
          go('progression');
        },
      },
      {
        id: 'skill-tree',
        label: 'Neural Skill Matrix',
        group: 'Progression',
        keywords: 'skills attributes constellation nodes strength endurance',
        icon: GitBranch,
        onSelect: () => {
          setProgressionSubTab('skill-tree');
          go('progression');
        },
      },
      {
        id: 'hall-of-legends',
        label: 'Achievements & Hall of Legends',
        group: 'Progression',
        keywords: 'achievements titles legends honors',
        icon: Award,
        onSelect: () => go('hall-of-legends'),
      },
      {
        id: 'museum',
        label: 'Personal Records Vault',
        group: 'Progression',
        keywords: 'records pr personal best milestones',
        icon: Landmark,
        onSelect: () => go('museum'),
      },
      {
        id: 'boss-battles',
        label: 'Dungeons & Weekly Boss Battles',
        group: 'Combat',
        keywords: 'dungeons boss raid combat fight shadow',
        icon: Flame,
        onSelect: () => go('boss-battles'),
      },
      {
        id: 'battle',
        label: 'BATTLE — Tournaments, Guild Wars & Arena PvP',
        group: 'Combat',
        keywords: 'battle country tournament guild war arena 1v1 2v2 4v4 ranked',
        icon: Swords,
        onSelect: () => go('battle'),
      },
      {
        id: 'store',
        label: 'Store — Animation Effects & Marketplace',
        group: 'Core',
        keywords: 'store shop animation effects cosmetics marketplace gold',
        icon: ShoppingBag,
        onSelect: () => go('store'),
      },
      {
        id: 'social',
        label: 'Social Hub & Top 10 Leaderboard',
        group: 'Social',
        keywords: 'friends leaderboard feed parties social',
        icon: Users,
        onSelect: () => {
          setSocialSubTab('leaderboard');
          go('social');
        },
      },
      {
        id: 'chat',
        label: 'Squad & Channel Chat',
        group: 'Social',
        keywords: 'chat messages whisper guild',
        icon: MessageSquare,
        onSelect: () => go('chat'),
      },
      {
        id: 'guilds',
        label: 'Guilds & Territory Wars',
        group: 'Social',
        keywords: 'guilds clan territory',
        icon: Flag,
        onSelect: () => go('guilds'),
      },
      {
        id: 'events',
        label: 'Community Events',
        group: 'Social',
        keywords: 'events community challenges',
        icon: Calendar,
        onSelect: () => go('events'),
      },
      {
        id: 'seasons',
        label: 'Battle Pass & Seasonal Progression',
        group: 'Progression',
        keywords: 'season battle pass tiers rewards',
        icon: Crown,
        onSelect: () => go('seasons'),
      },
      {
        id: 'mentor',
        label: 'AI Fitness Mentor',
        group: 'Intelligence',
        keywords: 'ai coach mentor guidance workout plan gemini',
        icon: Brain,
        onSelect: () => go('mentor'),
      },
      {
        id: 'character',
        label: 'Operator Profile & Dossier',
        group: 'Identity',
        keywords: 'profile character avatar rank buffs trophies',
        icon: User,
        onSelect: () => go('character'),
      },
      {
        id: 'notifications',
        label: 'Notification Center',
        group: 'System',
        keywords: 'alerts notifications unread',
        icon: Bell,
        onSelect: () => go('notifications'),
      },
      {
        id: 'settings',
        label: 'Settings & Privacy',
        group: 'System',
        keywords: 'settings account privacy units audio',
        icon: Settings,
        onSelect: () => go('settings'),
      },
      {
        id: 'feedback',
        label: 'Feedback & Bug Centre',
        group: 'System',
        keywords: 'feedback bug report support',
        icon: LifeBuoy,
        onSelect: () => go('feedback'),
      },
      {
        id: 'premium',
        label: 'Founding Member Pre-Registration',
        group: 'System',
        keywords: 'premium founding member pre-register',
        icon: Crown,
        onSelect: () => {
          setShowPremiumPreRegModal(true);
          onClose();
        },
      },
    ];

    if (user?.appRole === 'super_admin') {
      items.push({
        id: 'superadmin',
        label: 'Superadmin Command Centre',
        group: 'Administration',
        keywords: 'admin superadmin moderation users audit',
        icon: ShieldCheck,
        onSelect: () => go('superadmin'),
      });
    }

    return items;
  }, [user?.appRole, setActiveTab, setProgressionSubTab, setSocialSubTab, setShowPremiumPreRegModal, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return destinations;
    return destinations.filter(
      d =>
        d.label.toLowerCase().includes(q) ||
        d.group.toLowerCase().includes(q) ||
        d.keywords.toLowerCase().includes(q)
    );
  }, [destinations, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => (filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].onSelect();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <RpgModalWrapper isOpen={isOpen} onClose={onClose} panelClassName="w-full max-w-xl">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick navigation command menu"
        onKeyDown={handleKeyDown}
        className="rounded-2xl bg-[#111A24] border border-[#1C2935] shadow-[0_28px_64px_-16px_rgba(0,0,0,0.95)] overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#1C2935] bg-[#0B1018]">
          <Search className="w-4 h-4 text-[#00E5FF] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Jump to screen, workout, quest, skill matrix, or mentor..."
            className="w-full bg-transparent text-sm text-[#F5F7FA] placeholder:text-[#687586] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[#687586] hover:text-[#F5F7FA] cursor-pointer"
            aria-label="Close command menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#687586]">
              No matching screens found for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#15202B] text-[#F5F7FA]'
                      : 'text-[#A3AFBF] hover:bg-[#15202B]/60'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        selected ? 'text-[#00E5FF]' : 'text-[#687586]'
                      }`}
                    />
                    <span className="text-sm font-medium truncate">{item.label}</span>
                  </span>
                  <span className="text-[11px] font-mono text-[#687586] shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[#1C2935] bg-[#0B1018] flex items-center justify-between text-[11px] text-[#687586] font-mono">
          <span>↑↓ Navigate · Enter Select</span>
          <span>Esc Close</span>
        </div>
      </div>
    </RpgModalWrapper>
  );
};
