import type { CyberToastPayload } from '../types/game';

export interface ActiveCyberToast extends Required<Pick<CyberToastPayload, 'id' | 'title' | 'message' | 'rarity' | 'durationMs'>> {
  xpAmount?: number;
  goldAmount?: number;
  badgeText?: string;
  navigateTab?: string;
  createdAt: number;
}

type Listener = (toast: ActiveCyberToast) => void;

const listeners = new Set<Listener>();
let toastSeq = 0;

export function subscribeCyberToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function pushCyberToast(payload: CyberToastPayload): string {
  toastSeq += 1;
  const id = payload.id || `cyber-toast-${Date.now()}-${toastSeq}`;
  const toast: ActiveCyberToast = {
    id,
    title: payload.title,
    message: payload.message,
    rarity: payload.rarity || 'common',
    xpAmount: payload.xpAmount,
    goldAmount: payload.goldAmount,
    badgeText: payload.badgeText,
    navigateTab: payload.navigateTab,
    durationMs: payload.durationMs ?? (payload.rarity === 'levelup' || payload.rarity === 'legendary' ? 6200 : 4400),
    createdAt: Date.now(),
  };

  listeners.forEach(fn => {
    try {
      fn(toast);
    } catch {
      // keep toast delivery resilient
    }
  });

  return id;
}
