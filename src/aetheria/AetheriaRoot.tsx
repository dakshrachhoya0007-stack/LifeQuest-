import React from 'react';
import { Home, Map, ScrollText, User, Users } from 'lucide-react';
import { AetheriaProvider, useAetheria } from './context/AetheriaContext';
import { GlobalOverlays } from './components/GlobalOverlays';
import { TabBar, TopAppBar } from './components/ui';
import { SplashScreen } from './screens/SplashScreen';
import { AuthScreen } from './screens/AuthScreen';
import { CharacterCreationScreen } from './screens/CharacterCreationScreen';
import { HomeScreen } from './screens/HomeScreen';
import { QuestsScreen } from './screens/QuestsScreen';
import { KingdomsScreen } from './screens/KingdomsScreen';
import { GuildSocialScreen } from './screens/GuildSocialScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { WorkoutScreen } from './screens/WorkoutScreen';
import { NutritionScreen } from './screens/NutritionScreen';
import { HabitsScreen } from './screens/HabitsScreen';
import { ArmoryScreen } from './screens/ArmoryScreen';
import { SettingsScreen } from './screens/SettingsScreen';

const TAB_TITLES: Record<string, string> = {
  home: 'World of Aetheria',
  quests: 'Quest Board',
  kingdoms: 'Five Kingdoms',
  guild: 'Guild & Allies',
  profile: 'Hero Chronicle',
  workout: 'Workout Forge',
  nutrition: 'Nutrition Table',
  habits: 'Daily Rituals',
  armory: 'Aetheria Armory',
  settings: 'Settings',
  'boss-fight': 'Boss Arena',
};

const AetheriaShell: React.FC = () => {
  const {
    route,
    activeTab,
    setActiveTab,
    subView,
    setSubView,
    profile,
    game,
    settings,
    setQuickLogOpen,
    setNotificationsOpen,
  } = useAetheria();

  const unreadCount = game.notifications.filter(n => !n.read).length;

  const wrapperClasses = `${settings.glowIntensity === 'subtle' ? 'no-glow-mode' : ''} ${
    settings.reducedMotion ? 'reduced-motion-mode' : ''
  }`;

  if (route === 'splash') {
    return (
      <div className={wrapperClasses}>
        <SplashScreen />
        <GlobalOverlays />
      </div>
    );
  }

  if (route === 'auth') {
    return (
      <div className={wrapperClasses}>
        <AuthScreen />
        <GlobalOverlays />
      </div>
    );
  }

  if (route === 'onboarding') {
    return (
      <div className={wrapperClasses}>
        <CharacterCreationScreen />
        <GlobalOverlays />
      </div>
    );
  }

  const currentScreenTitle = subView
    ? TAB_TITLES[subView]
    : TAB_TITLES[activeTab] || 'World of Aetheria';

  const renderMainContent = () => {
    if (subView === 'workout') return <WorkoutScreen />;
    if (subView === 'nutrition') return <NutritionScreen />;
    if (subView === 'habits') return <HabitsScreen />;
    if (subView === 'armory') return <ArmoryScreen />;
    if (subView === 'settings') return <SettingsScreen />;
    if (subView === 'boss-fight') return <KingdomsScreen arenaMode />;

    switch (activeTab) {
      case 'home':
        return <HomeScreen />;
      case 'quests':
        return <QuestsScreen />;
      case 'kingdoms':
        return <KingdomsScreen />;
      case 'guild':
        return <GuildSocialScreen />;
      case 'profile':
        return <ProfileScreen />;
      default:
        return <HomeScreen />;
    }
  };

  return (
    <div
      className={`min-h-screen bg-[#0B0615] text-[#F5F3FF] relative flex flex-col ${wrapperClasses}`}
    >
      {/* Background Starfield & Faint Top Radial Purple Glow */}
      <div
        aria-hidden="true"
        className="fixed inset-0 aetheria-starfield opacity-60 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 h-[360px] pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 0%, rgba(139,92,246,0.22) 0%, rgba(59,26,120,0.08) 50%, transparent 75%)',
        }}
      />

      <GlobalOverlays />

      <TopAppBar
        title={currentScreenTitle}
        avatarUrl={profile.avatar_url}
        username={profile.username}
        level={game.level}
        forgeXp={game.forgeXp}
        unreadCount={unreadCount}
        onAvatarClick={() => setActiveTab('profile')}
        onCurrencyClick={() => setSubView('armory')}
        onBellClick={() => setNotificationsOpen(true)}
      />

      <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-5 pt-4 pb-28">
        {renderMainContent()}
      </main>

      <TabBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickLog={() => setQuickLogOpen(true)}
        tabs={[
          { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
          { id: 'quests', label: 'Quests', icon: <ScrollText className="w-5 h-5" /> },
          { id: 'kingdoms', label: 'Kingdoms', icon: <Map className="w-5 h-5" /> },
          { id: 'guild', label: 'Guild', icon: <Users className="w-5 h-5" /> },
          { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
};

export const AetheriaRoot: React.FC = () => (
  <AetheriaProvider>
    <AetheriaShell />
  </AetheriaProvider>
);

export default AetheriaRoot;
