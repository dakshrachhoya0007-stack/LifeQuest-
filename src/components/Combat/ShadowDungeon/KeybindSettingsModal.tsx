import React, { useEffect, useState } from 'react';
import { Keyboard, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import {
  DEFAULT_KEY_BINDINGS,
  KEYBINDING_LABELS,
  formatKeyCodeLabel,
  type ControlActionKey,
  type KeyBindingsMap,
} from './types';

interface KeybindSettingsModalProps {
  isOpen: boolean;
  bindings: KeyBindingsMap;
  soundEnabled: boolean;
  showTouchControls: boolean;
  onToggleSound: () => void;
  onToggleTouchControls: () => void;
  onChangeBindings: (next: KeyBindingsMap) => void;
  onClose: () => void;
}

export const KeybindSettingsModal: React.FC<KeybindSettingsModalProps> = ({
  isOpen,
  bindings,
  soundEnabled,
  showTouchControls,
  onToggleSound,
  onToggleTouchControls,
  onChangeBindings,
  onClose,
}) => {
  const [listeningKey, setListeningKey] = useState<ControlActionKey | null>(null);

  useEffect(() => {
    if (!isOpen || !listeningKey) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningKey(null);
        return;
      }
      const next: KeyBindingsMap = { ...bindings };
      const prevOwner = (Object.keys(next) as ControlActionKey[]).find(
        k => k !== listeningKey && next[k] === e.code
      );
      if (prevOwner) {
        next[prevOwner] = next[listeningKey];
      }
      next[listeningKey] = e.code;
      onChangeBindings(next);
      setListeningKey(null);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, listeningKey, bindings, onChangeBindings]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Combat Controls & Audio Settings"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#1C2935] bg-[#111A24] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1C2935] pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-[#00E5FF]" />
            <h3 className="font-['Space_Grotesk'] text-lg font-black tracking-wide text-[#F5F7FA]">
              Shadow Combat Controls
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setListeningKey(null);
              onClose();
            }}
            className="rounded-lg border border-[#1C2935] p-1.5 text-[#A3AFBF] transition hover:border-[#00E5FF]/40 hover:text-[#F5F7FA] cursor-pointer"
            aria-label="Close controls modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2 max-h-[54vh] overflow-y-auto pr-1">
          {(Object.keys(KEYBINDING_LABELS) as ControlActionKey[]).map(actionKey => {
            const meta = KEYBINDING_LABELS[actionKey];
            const isListening = listeningKey === actionKey;
            return (
              <div
                key={actionKey}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#1C2935] bg-[#0B1018] px-3.5 py-2.5"
              >
                <div>
                  <div className="text-xs font-bold text-[#F5F7FA]">{meta.label}</div>
                  <div className="text-[11px] text-[#A3AFBF]">{meta.hint}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setListeningKey(isListening ? null : actionKey)}
                  className={`min-w-[96px] rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition cursor-pointer ${
                    isListening
                      ? 'border-[#FFB547] bg-[#FFB547]/20 text-[#FFB547]'
                      : 'border-[#00E5FF]/35 bg-[#00E5FF]/15 text-[#00E5FF] hover:border-[#00E5FF]'
                  }`}
                >
                  {isListening ? 'Press key...' : formatKeyCodeLabel(bindings[actionKey])}
                </button>
              </div>
            );
          })}
        </div>

        {/* Audio & Touch Overlay Toggles */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onToggleSound}
            className="flex items-center justify-between rounded-xl border border-[#1C2935] bg-[#0B1018] px-3.5 py-2.5 text-xs font-semibold text-[#F5F7FA] transition hover:border-[#00E5FF]/40 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[#A3FF12]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#FF5263]" />
              )}
              Combat SFX
            </span>
            <span className={soundEnabled ? 'text-[#A3FF12]' : 'text-[#FF5263]'}>
              {soundEnabled ? 'ON' : 'MUTED'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTouchControls}
            className="flex items-center justify-between rounded-xl border border-[#1C2935] bg-[#0B1018] px-3.5 py-2.5 text-xs font-semibold text-[#F5F7FA] transition hover:border-[#00E5FF]/40 cursor-pointer"
          >
            <span>On-Screen Touch Pad</span>
            <span className={showTouchControls ? 'text-[#00E5FF]' : 'text-[#A3AFBF]'}>
              {showTouchControls ? 'VISIBLE' : 'AUTO'}
            </span>
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#1C2935] pt-3">
          <button
            type="button"
            onClick={() => {
              setListeningKey(null);
              onChangeBindings({ ...DEFAULT_KEY_BINDINGS });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C2935] px-3 py-1.5 text-xs font-semibold text-[#A3AFBF] transition hover:border-[#00E5FF]/40 hover:text-[#F5F7FA] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>

          <button
            type="button"
            onClick={() => {
              setListeningKey(null);
              onClose();
            }}
            className="rounded-lg bg-[#00E5FF] px-4 py-1.5 text-xs font-bold text-[#050609] shadow-md transition hover:brightness-110 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
