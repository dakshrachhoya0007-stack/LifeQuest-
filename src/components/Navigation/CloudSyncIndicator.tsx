import React from 'react';
import { Cloud, CloudOff, RefreshCw, AlertCircle } from 'lucide-react';

export type CloudSyncStatus = 'saved' | 'saving' | 'error' | 'offline' | 'unconfigured';

interface CloudSyncIndicatorProps {
  status: CloudSyncStatus;
  lastSavedAt?: Date | null;
  onClickConfig: () => void;
  onRetrySave?: () => void;
}

export const CloudSyncIndicator: React.FC<CloudSyncIndicatorProps> = ({
  status,
  lastSavedAt,
  onClickConfig,
  onRetrySave,
}) => {
  const getBadge = () => {
    switch (status) {
      case 'saved':
        return {
          icon: <Cloud className="w-3.5 h-3.5 text-[#A3FF12]" />,
          label: 'Saved',
          textColor: 'text-[#A3FF12]',
          bgColor: 'bg-[#0B1018] border-[#A3FF12]/40',
          title: `Progress saved (${lastSavedAt ? lastSavedAt.toLocaleTimeString() : 'Up to date'})`,
        };
      case 'saving':
        return {
          icon: <RefreshCw className="w-3.5 h-3.5 text-[#00E5FF] animate-spin" />,
          label: 'Saving...',
          textColor: 'text-[#00E5FF]',
          bgColor: 'bg-[#0B1018] border-[#00E5FF]/45',
          title: 'Saving hero progression...',
        };
      case 'error':
        return {
          icon: <AlertCircle className="w-3.5 h-3.5 text-[#FF5263]" />,
          label: 'Sync Issue',
          textColor: 'text-[#FF5263]',
          bgColor: 'bg-[#0B1018] border-[#FF5263]/45',
          title: 'Unable to sync right now. Click to retry.',
        };
      case 'unconfigured':
      case 'offline':
      default:
        return {
          icon: <CloudOff className="w-3.5 h-3.5 text-[#A3AFBF]" />,
          label: 'Offline',
          textColor: 'text-[#A3AFBF]',
          bgColor: 'bg-[#0B1018] border-[#1C2935]',
          title: 'Saving progress locally on this device.',
        };
    }
  };

  const badge = getBadge();

  return (
    <button
      onClick={status === 'error' && onRetrySave ? onRetrySave : onClickConfig}
      title={badge.title}
      className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors hover:brightness-125 focus:outline-none ${badge.bgColor}`}
    >
      {badge.icon}
      <span className={`text-[11px] font-semibold ${badge.textColor}`}>{badge.label}</span>
    </button>
  );
};
