import type { Request } from 'express';

const verifiedTokenCache = new Map<
  string,
  { userId: string; email?: string; expiresAt: number }
>();

export function isSupabaseAuthConfigured(): boolean {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  return Boolean(supabaseUrl && anonKey);
}

export async function verifySupabaseBearerUser(
  token: string
): Promise<{ userId: string; email?: string } | null> {
  if (!token) return null;
  const cached = verifiedTokenCache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    return { userId: cached.userId, email: cached.email };
  }

  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !anonKey) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    const uid = typeof data?.id === 'string' ? data.id.trim() : '';
    if (!uid) return null;
    const email =
      typeof data?.email === 'string' && data.email.trim()
        ? data.email.trim().toLowerCase()
        : undefined;
    verifiedTokenCache.set(token, { userId: uid, email, expiresAt: Date.now() + 60_000 });
    if (verifiedTokenCache.size > 500) {
      const oldestKey = verifiedTokenCache.keys().next().value;
      if (oldestKey) verifiedTokenCache.delete(oldestKey);
    }
    return { userId: uid, email };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function verifySupabaseBearerToken(token: string): Promise<string | null> {
  const verified = await verifySupabaseBearerUser(token);
  return verified?.userId ?? null;
}

export interface CallerAuthResult {
  ok: boolean;
  userId?: string;
  email?: string;
  status?: number;
  error?: string;
}

/**
 * Verifies caller identity strictly:
 * 1. When Supabase Auth env vars are configured, a valid Bearer JWT is ALWAYS required
 *    (unverified `x-lifequest-user-id` headers without a matching valid JWT are rejected).
 * 2. When Supabase Auth env vars are not configured (offline local/test mode), requires
 *    `x-lifequest-user-id` (unless `requireSession` forces a Bearer token) and verifies it
 *    matches any declared `expectedOwnerId`.
 */
export async function resolveVerifiedCaller(
  req: Request,
  opts?: { expectedOwnerId?: string | null; requireSession?: boolean }
): Promise<CallerAuthResult> {
  const authHeader = String(req.headers['authorization'] || '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerUid = String(req.headers['x-lifequest-user-id'] || '').trim();
  const supabaseConfigured = isSupabaseAuthConfigured();

  let verifiedUser: { userId: string; email?: string } | null = null;

  if (bearer) {
    verifiedUser = await verifySupabaseBearerUser(bearer);
    if (supabaseConfigured && !verifiedUser) {
      return { ok: false, status: 401, error: 'Invalid or expired authentication token.' };
    }
  } else if (supabaseConfigured || opts?.requireSession) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required: missing valid session token.',
    };
  }

  const effectiveUid = verifiedUser?.userId || headerUid;
  if (!effectiveUid) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  if (verifiedUser?.userId && headerUid && verifiedUser.userId !== headerUid) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: caller header does not match authenticated user session.',
    };
  }

  if (opts?.expectedOwnerId && opts.expectedOwnerId.trim() && opts.expectedOwnerId.trim() !== effectiveUid) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: cannot act on behalf of another champion.',
    };
  }

  return { ok: true, userId: effectiveUid, email: verifiedUser?.email };
}

/**
 * Resolves an optional viewer user ID for public/filtered endpoints without trusting
 * spoofed viewer headers when Supabase Auth is active.
 */
export async function resolveOptionalViewerId(req: Request): Promise<string | null> {
  const authHeader = String(req.headers['authorization'] || '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (bearer) {
    return await verifySupabaseBearerToken(bearer);
  }
  if (isSupabaseAuthConfigured()) {
    return null;
  }
  const fallback = String(req.headers['x-lifequest-user-id'] || req.headers['x-viewer-id'] || '').trim();
  return fallback || null;
}

/**
 * Fail-closed admin secret verification (never falls back to hardcoded strings).
 */
export function verifyAdminHeader(req: Request, envVarNames: string[]): boolean {
  const provided = String(req.headers['x-lifequest-admin-key'] || '').trim();
  if (!provided) return false;
  for (const key of envVarNames) {
    const expected = String(process.env[key] || '').trim();
    if (expected && provided === expected) {
      return true;
    }
  }
  return false;
}

/**
 * Verifies admin authorization via fail-closed secret header OR verified Supabase email allowlist.
 */
export async function resolveVerifiedAdmin(
  req: Request,
  envVarNames: string[] = ['LIFEQUEST_ADMIN_KEY', 'LIFEQUEST_ADMIN_SECRET']
): Promise<{ ok: boolean; userId?: string; email?: string; method?: 'secret_key' | 'admin_email' }> {
  if (verifyAdminHeader(req, envVarNames)) {
    const caller = await resolveVerifiedCaller(req).catch(() => ({ ok: false as const }));
    return {
      ok: true,
      userId: caller.ok ? caller.userId : 'system-admin',
      email: caller.ok ? caller.email : undefined,
      method: 'secret_key',
    };
  }

  const allowlistRaw = String(process.env.LIFEQUEST_ADMIN_EMAILS || '').trim();
  if (!allowlistRaw) {
    return { ok: false };
  }
  const allowedEmails = new Set(
    allowlistRaw
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  );
  if (allowedEmails.size === 0) {
    return { ok: false };
  }

  const authHeader = String(req.headers['authorization'] || '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!bearer) {
    return { ok: false };
  }
  const verified = await verifySupabaseBearerUser(bearer);
  if (verified?.email && allowedEmails.has(verified.email)) {
    return {
      ok: true,
      userId: verified.userId,
      email: verified.email,
      method: 'admin_email',
    };
  }
  return { ok: false };
}
