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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040712]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Combat Controls & Audio Settings"
    >
      <div className="w-full max-w-lg rounded-2xl border border-purple-400/35 bg-[#0A1326] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-purple-300" />
            <h3 className="font-['Cinzel'] text-lg font-black tracking-wide text-white">
              Shadow Combat Controls
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setListeningKey(null);
              onClose();
            }}
            className="rounded-lg border border-white/10 p-1.5 text-slate-400 transition hover:border-white/25 hover:text-white cursor-pointer"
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
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061020] px-3.5 py-2.5"
              >
                <div>
                  <div className="text-xs font-bold text-white">{meta.label}</div>
                  <div className="text-[11px] text-slate-400">{meta.hint}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setListeningKey(isListening ? null : actionKey)}
                  className={`min-w-[96px] rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition cursor-pointer ${
                    isListening
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-purple-400/35 bg-purple-500/15 text-purple-200 hover:border-purple-300'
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
            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061020] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/40 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-300" />
              ) : (
                <VolumeX className="h-4 w-4 text-rose-300" />
              )}
              Combat SFX
            </span>
            <span className={soundEnabled ? 'text-emerald-300' : 'text-rose-300'}>
              {soundEnabled ? 'ON' : 'MUTED'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTouchControls}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061020] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/40 cursor-pointer"
          >
            <span>On-Screen Touch Pad</span>
            <span className={showTouchControls ? 'text-cyan-300' : 'text-slate-400'}>
              {showTouchControls ? 'VISIBLE' : 'AUTO'}
            </span>
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => {
              setListeningKey(null);
              onChangeBindings({ ...DEFAULT_KEY_BINDINGS });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-white/30 hover:text-white cursor-pointer"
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
            className="rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 px-4 py-1.5 text-xs font-bold text-white shadow-md transition hover:brightness-110 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
