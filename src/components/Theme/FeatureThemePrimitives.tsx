import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useGame } from '../../context/GameContext';
import {
  FEATURE_THEMES,
  FeatureTheme,
  FeatureThemeId,
  resolveFeatureTheme,
} from '../../theme/featureTheme';
import { LQ_EASE } from '../Motion/RpgMotionPrimitives';

export function useActiveFeatureTheme(explicitId?: FeatureThemeId): FeatureTheme {
  const {
    activeTab,
    progressionSubTab,
    socialSubTab,
    characterSubTab,
    eventsSubTab,
    guildsSubTab,
  } = useGame();

  return useMemo(() => {
    if (explicitId) return FEATURE_THEMES[explicitId];
    return resolveFeatureTheme({
      activeTab,
      progressionSubTab,
      socialSubTab,
      characterSubTab,
      eventsSubTab,
      guildsSubTab,
    });
  }, [
    explicitId,
    activeTab,
    progressionSubTab,
    socialSubTab,
    characterSubTab,
    eventsSubTab,
    guildsSubTab,
  ]);
}

interface FeatureBannerProps {
  children: React.ReactNode;
  className?: string;
  themeId?: FeatureThemeId;
  'data-tutorial-id'?: string;
}

export const FeatureBanner: React.FC<FeatureBannerProps> = ({
  children,
  className = '',
  themeId,
  ...rest
}) => {
  const theme = useActiveFeatureTheme(themeId);
  return (
    <div
      {...rest}
      className={`lq-feature-banner relative isolate overflow-hidden rounded-2xl bg-[#131926] p-5 sm:p-6 transition-colors duration-200 ${className}`}
      data-feature-theme={theme.id}
      style={{
        border: `1px solid rgba(${theme.primaryRgb}, 0.28)`,
        backgroundImage: `radial-gradient(ellipse 72% 96% at 6% 0%, rgba(${theme.primaryRgb}, 0.14), transparent 64%), radial-gradient(ellipse 58% 82% at 94% 100%, rgba(${theme.secondaryRgb}, 0.08), transparent 62%)`,
        boxShadow: `0 18px 42px -20px rgba(0, 0, 0, 0.92), 0 0 28px -18px rgba(${theme.primaryRgb}, 0.28), inset 0 1px 0 rgba(248, 250, 252, 0.05)`,
      }}
    >
      {children}
    </div>
  );
};

interface FeatureSurfaceCardProps {
  children: React.ReactNode;
  className?: string;
  themeId?: FeatureThemeId;
  highlighted?: boolean;
}

export const FeatureSurfaceCard: React.FC<FeatureSurfaceCardProps> = ({
  children,
  className = '',
  themeId,
  highlighted = false,
}) => {
  const theme = useActiveFeatureTheme(themeId);
  return (
    <div
      className={`lq-feature-card rounded-2xl bg-[#131926] transition-all duration-200 ${className}`}
      style={{
        border: highlighted ? `1px solid rgba(${theme.primaryRgb}, 0.55)` : '1px solid #222B3B',
        boxShadow: highlighted
          ? `0 18px 36px -18px rgba(0, 0, 0, 0.92), 0 0 22px -12px rgba(${theme.primaryRgb}, 0.34)`
          : '0 12px 30px -18px rgba(0, 0, 0, 0.88)',
      }}
    >
      {children}
    </div>
  );
};

export interface FeatureTabOption<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface FeatureTabBarProps<T extends string> {
  tabs: FeatureTabOption<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel?: string;
  className?: string;
  themeId?: FeatureThemeId;
  layoutId?: string;
}

export function FeatureTabBar<T extends string>({
  tabs,
  activeId,
  onSelect,
  ariaLabel = 'Section navigation',
  className = '',
  themeId,
  layoutId = 'feature-tab-pill',
}: FeatureTabBarProps<T>) {
  const theme = useActiveFeatureTheme(themeId);
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`lq-feature-tabbar flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-xl bg-[#0D111A] border border-[#222B3B] overflow-x-auto max-w-full ${className}`}
    >
      {tabs.map(tab => {
        const Icon = tab.icon;
        const isActive = activeId === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            type="button"
            onClick={() => onSelect(tab.id)}
            className="relative flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
            style={{
              color: isActive ? '#F8FAFC' : '#CBD5E1',
            }}
          >
            {isActive && (
              <motion.span
                layoutId={prefersReduced ? undefined : layoutId}
                transition={{ duration: 0.2, ease: LQ_EASE }}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-[#192233]"
                style={{
                  border: `1px solid rgba(${theme.primaryRgb}, 0.58)`,
                  boxShadow: `0 0 18px -8px rgba(${theme.primaryRgb}, 0.45)`,
                }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              {Icon && (
                <span style={{ color: isActive ? theme.accentTextHex : '#94A3B8' }}>
                  <Icon className="w-4 h-4 shrink-0" />
                </span>
              )}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums"
                  style={{
                    backgroundColor: isActive ? theme.primaryHex : '#192233',
                    color: isActive ? theme.contrastTextHex : theme.accentTextHex,
                  }}
                >
                  {tab.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
