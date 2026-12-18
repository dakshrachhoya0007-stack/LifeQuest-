export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface UserRateLimiter {
  check(userId: string, now?: number): RateLimitDecision;
}

/**
 * Simple in-memory sliding-window rate limiter keyed by user id.
 * Bounded to maxTrackedUsers so memory cannot grow without limit.
 */
export function createUserRateLimiter(opts: {
  windowMs: number;
  max: number;
  maxTrackedUsers?: number;
}): UserRateLimiter {
  const { windowMs, max, maxTrackedUsers = 10_000 } = opts;
  const hitsByUser = new Map<string, number[]>();

  return {
    check(userId: string, now: number = Date.now()): RateLimitDecision {
      const key = userId.trim() || 'anonymous';
      const previous = hitsByUser.get(key) || [];
      const recent = previous.filter(ts => now - ts < windowMs);

      if (recent.length >= max) {
        hitsByUser.set(key, recent);
        const oldest = recent[0];
        const retryAfterMs = Math.max(1000, windowMs - (now - oldest));
        return {
          allowed: false,
          limit: max,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      if (recent.length === 0) {
        hitsByUser.delete(key);
        if (hitsByUser.size >= maxTrackedUsers) {
          const oldestKey = hitsByUser.keys().next().value;
          if (oldestKey !== undefined) hitsByUser.delete(oldestKey);
        }
      }

      recent.push(now);
      hitsByUser.set(key, recent);
      return {
        allowed: true,
        limit: max,
        remaining: Math.max(0, max - recent.length),
        retryAfterSeconds: 0,
      };
    },
  };
}
