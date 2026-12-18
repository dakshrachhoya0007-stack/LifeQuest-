import crypto from 'node:crypto';

export interface AiResponseCache<T = unknown> {
  get(key: string, now?: number): T | undefined;
  set(key: string, value: T, ttlMs: number, now?: number): void;
  size(): number;
}

/**
 * Build a cache key from a scope, the user id, and the request inputs.
 * Same user + same inputs = same key. Different inputs = different key.
 */
export function buildAiCacheKey(scope: string, userId: string, payload: unknown): string {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload ?? null))
    .digest('hex')
    .slice(0, 32);
  return `${scope}:${userId}:${hash}`;
}

/**
 * Small in-memory cache for AI responses.
 * It is bounded by entry count and total bytes so memory cannot grow without limit.
 */
export function createAiResponseCache<T = unknown>(
  opts: { maxEntries?: number; maxBytes?: number } = {}
): AiResponseCache<T> {
  const { maxEntries = 500, maxBytes = 8 * 1024 * 1024 } = opts;
  const entries = new Map<string, { value: T; expiresAt: number; bytes: number }>();
  let totalBytes = 0;

  const remove = (key: string) => {
    const entry = entries.get(key);
    if (!entry) return;
    entries.delete(key);
    totalBytes -= entry.bytes;
  };

  const evict = () => {
    while (entries.size > maxEntries || totalBytes > maxBytes) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      remove(oldestKey);
    }
  };

  return {
    get(key: string, now: number = Date.now()): T | undefined {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now) {
        remove(key);
        return undefined;
      }
      return entry.value;
    },

    set(key: string, value: T, ttlMs: number, now: number = Date.now()): void {
      remove(key);
      const bytes = Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8');
      if (bytes > maxBytes) return;
      entries.set(key, { value, expiresAt: now + ttlMs, bytes });
      totalBytes += bytes;
      evict();
    },

    size(): number {
      return entries.size;
    },
  };
}
