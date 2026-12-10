import type { Request } from 'express';

const verifiedTokenCache = new Map<
  string,
  { userId: string; email?: string; appRole?: string; expiresAt: number }
>();

export function isSupabaseAuthConfigured(): boolean {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  return Boolean(supabaseUrl && anonKey);
}

export async function verifySupabaseBearerUser(
  token: string,
  opts?: { bypassCache?: boolean }
): Promise<{ userId: string; email?: string; appRole?: string } | null> {
  if (!token) return null;
  if (!opts?.bypassCache) {
    const cached = verifiedTokenCache.get(token);
    if (cached && cached.expiresAt > Date.now()) {
      return { userId: cached.userId, email: cached.email, appRole: cached.appRole };
    }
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
    const rawAppRole = data?.app_metadata?.role;
    const appRole =
      typeof rawAppRole === 'string' && rawAppRole.trim()
        ? rawAppRole.trim().toLowerCase()
        : undefined;
    verifiedTokenCache.set(token, {
      userId: uid,
      email,
      appRole,
      expiresAt: Date.now() + 60_000,
    });
    if (verifiedTokenCache.size > 500) {
      const oldestKey = verifiedTokenCache.keys().next().value;
      if (oldestKey) verifiedTokenCache.delete(oldestKey);
    }
    return { userId: uid, email, appRole };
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

const ADMIN_DB_ROLES = new Set(['super_admin', 'admin']);

/**
 * Verifies admin authorization via fail-closed server secret header or
 * existing verified Supabase database role (`super_admin` / `admin` / `profiles.is_admin`)
 * using the caller's own verified JWT under RLS (never auto-grants by email).
 */
export async function resolveVerifiedAdmin(
  req: Request,
  envVarNames: string[] = ['LIFEQUEST_ADMIN_KEY', 'LIFEQUEST_ADMIN_SECRET']
): Promise<{
  ok: boolean;
  userId?: string;
  email?: string;
  method?:
    | 'secret_key'
    | 'app_metadata_role'
    | 'profile_super_admin'
    | 'profile_is_admin'
    | 'db_role_rpc';
}> {
  if (verifyAdminHeader(req, envVarNames)) {
    const caller = await resolveVerifiedCaller(req).catch(() => ({ ok: false as const }));
    return {
      ok: true,
      userId: caller.ok ? caller.userId : 'system-admin',
      email: caller.ok ? caller.email : undefined,
      method: 'secret_key',
    };
  }

  const authHeader = String(req.headers['authorization'] || '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!bearer) {
    return { ok: false };
  }

  const verified = await verifySupabaseBearerUser(bearer);
  if (!verified) {
    return { ok: false };
  }

  // Server-signed app_metadata.role (never user_metadata, never email)
  if (verified.appRole && ADMIN_DB_ROLES.has(verified.appRole)) {
    return {
      ok: true,
      userId: verified.userId,
      email: verified.email,
      method: 'app_metadata_role',
    };
  }

  // Verify existing database role using caller's own JWT + anon key (strictly honors RLS)
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  if (supabaseUrl && anonKey) {
    const baseUrl = supabaseUrl.replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(
        `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(
          verified.userId
        )}&select=is_admin,role`,
        {
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${bearer}`,
          },
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        const rows = await resp.json().catch(() => null);
        const row = Array.isArray(rows) ? rows[0] : null;
        const dbRole =
          typeof row?.role === 'string' ? row.role.trim().toLowerCase() : '';
        if (ADMIN_DB_ROLES.has(dbRole)) {
          return {
            ok: true,
            userId: verified.userId,
            email: verified.email,
            method: 'profile_super_admin',
          };
        }
        if (row?.is_admin === true) {
          return {
            ok: true,
            userId: verified.userId,
            email: verified.email,
            method: 'profile_is_admin',
          };
        }
      }

      // Check RLS-protected RPC (also covers user_roles table if present in DB)
      const rpcResp = await fetch(`${baseUrl}/rest/v1/rpc/rpc_check_is_feedback_admin`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: controller.signal,
      });
      if (rpcResp.ok) {
        const rpcData = await rpcResp.json().catch(() => false);
        if (rpcData === true) {
          return {
            ok: true,
            userId: verified.userId,
            email: verified.email,
            method: 'db_role_rpc',
          };
        }
      }
    } catch {
      // fail closed
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false };
}

export interface SuperAdminAuthResult {
  ok: boolean;
  status: 200 | 401 | 403;
  userId?: string;
  email?: string;
  appRole?: string;
  bearerToken?: string;
  error?: string;
}

export type SuperAdminTokenVerifier = (
  token: string
) => Promise<{ userId: string; email?: string; appRole?: string } | null>;

/**
 * Strictly validates Superadmin Command Centre requests using ONLY trusted
 * Supabase Auth `app_metadata.role === 'super_admin'`.
 * - Never trusts `user_metadata`, hardcoded emails, `x-lifequest-user-id`, or static secret keys.
 * - Bypasses token cache so role revocation takes effect immediately after refresh/update.
 */
export async function resolveVerifiedSuperAdmin(
  req: Request,
  customVerifier?: SuperAdminTokenVerifier
): Promise<SuperAdminAuthResult> {
  const authHeader = String(req.headers['authorization'] || '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!bearer) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required: missing session bearer token.',
    };
  }

  if (!customVerifier && !isSupabaseAuthConfigured()) {
    return {
      ok: false,
      status: 401,
      error: 'Supabase authentication is not configured on the server.',
    };
  }

  const verified = customVerifier
    ? await customVerifier(bearer)
    : await verifySupabaseBearerUser(bearer, { bypassCache: true });

  if (!verified || !verified.userId) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid or expired authentication session.',
    };
  }

  if (verified.appRole !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      userId: verified.userId,
      email: verified.email,
      appRole: verified.appRole,
      error: 'Forbidden: app_metadata.role = "super_admin" is required.',
    };
  }

  return {
    ok: true,
    status: 200,
    userId: verified.userId,
    email: verified.email,
    appRole: verified.appRole,
    bearerToken: bearer,
  };
}

export type VerifiedUserRole = 'super_admin' | 'admin' | 'community_tester' | 'player';

export interface ResolvedUserRoleResult {
  authenticated: boolean;
  userId: string | null;
  email?: string;
  role: VerifiedUserRole;
  isAdmin: boolean;
  isCommunityTester: boolean;
  bearerToken?: string;
}

/**
 * Resolves the caller's verified 3-tier RBAC role:
 * - Tier 1: super_admin / admin (app_metadata.role or verified DB profiles.role / rpc_check_is_feedback_admin)
 * - Tier 2: community_tester (app_metadata.role or verified DB profiles.role / rpc_check_is_community_tester)
 * - Tier 3: player (default authenticated user)
 * Never trusts user_metadata or client-supplied role fields.
 */
export async function resolveVerifiedUserRole(
  req: Request,
  opts?: {
    customVerifier?: SuperAdminTokenVerifier;
    localRoleResolver?: (userId: string) => VerifiedUserRole | undefined;
  }
): Promise<ResolvedUserRoleResult> {
  const authHeader = String(req.headers['authorization'] || '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const supabaseConfigured = isSupabaseAuthConfigured();

  let userId: string | null = null;
  let email: string | undefined;
  let appRole: string | undefined;

  if (bearer) {
    const verified = opts?.customVerifier
      ? await opts.customVerifier(bearer)
      : await verifySupabaseBearerUser(bearer, { bypassCache: true });

    if (verified && verified.userId) {
      userId = verified.userId;
      email = verified.email;
      appRole = verified.appRole?.trim().toLowerCase();
    } else if (supabaseConfigured || opts?.customVerifier) {
      return {
        authenticated: false,
        userId: null,
        role: 'player',
        isAdmin: false,
        isCommunityTester: false,
      };
    }
  } else if (supabaseConfigured) {
    return {
      authenticated: false,
      userId: null,
      role: 'player',
      isAdmin: false,
      isCommunityTester: false,
    };
  }

  if (!userId) {
    const fallback = await resolveVerifiedCaller(req).catch(() => ({
      ok: false as const,
      userId: undefined,
      email: undefined,
    }));
    if (!fallback.ok || !fallback.userId) {
      return {
        authenticated: false,
        userId: null,
        role: 'player',
        isAdmin: false,
        isCommunityTester: false,
      };
    }
    userId = fallback.userId;
    email = fallback.email;
  }

  if (appRole === 'super_admin') {
    return {
      authenticated: true,
      userId,
      email,
      role: 'super_admin',
      isAdmin: true,
      isCommunityTester: true,
      bearerToken: bearer || undefined,
    };
  }
  if (appRole === 'admin') {
    return {
      authenticated: true,
      userId,
      email,
      role: 'admin',
      isAdmin: true,
      isCommunityTester: true,
      bearerToken: bearer || undefined,
    };
  }
  if (appRole === 'community_tester') {
    return {
      authenticated: true,
      userId,
      email,
      role: 'community_tester',
      isAdmin: false,
      isCommunityTester: true,
      bearerToken: bearer || undefined,
    };
  }

  // Check verified DB role under caller's JWT + RLS when Supabase is configured
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  if (supabaseUrl && anonKey && bearer) {
    const baseUrl = supabaseUrl.replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(
        `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=is_admin,role`,
        {
          headers: { apikey: anonKey, Authorization: `Bearer ${bearer}` },
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        const rows = await resp.json().catch(() => null);
        const row = Array.isArray(rows) ? rows[0] : null;
        const dbRole = typeof row?.role === 'string' ? row.role.trim().toLowerCase() : '';
        if (dbRole === 'super_admin') {
          return {
            authenticated: true,
            userId,
            email,
            role: 'super_admin',
            isAdmin: true,
            isCommunityTester: true,
            bearerToken: bearer,
          };
        }
        if (dbRole === 'admin' || row?.is_admin === true) {
          return {
            authenticated: true,
            userId,
            email,
            role: 'admin',
            isAdmin: true,
            isCommunityTester: true,
            bearerToken: bearer,
          };
        }
        if (dbRole === 'community_tester') {
          return {
            authenticated: true,
            userId,
            email,
            role: 'community_tester',
            isAdmin: false,
            isCommunityTester: true,
            bearerToken: bearer,
          };
        }
      }

      const testerRpc = await fetch(`${baseUrl}/rest/v1/rpc/rpc_check_is_community_tester`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: controller.signal,
      });
      if (testerRpc.ok) {
        const allowed = await testerRpc.json().catch(() => false);
        if (allowed === true) {
          return {
            authenticated: true,
            userId,
            email,
            role: 'community_tester',
            isAdmin: false,
            isCommunityTester: true,
            bearerToken: bearer,
          };
        }
      }
    } catch {
      // fail closed to player
    } finally {
      clearTimeout(timer);
    }
  }

  // Offline/Node test mode local role mirror lookup (never active when Supabase is live)
  if (!supabaseConfigured && opts?.localRoleResolver) {
    const localRole = opts.localRoleResolver(userId);
    if (localRole === 'super_admin' || localRole === 'admin') {
      return {
        authenticated: true,
        userId,
        email,
        role: localRole,
        isAdmin: true,
        isCommunityTester: true,
        bearerToken: bearer || undefined,
      };
    }
    if (localRole === 'community_tester') {
      return {
        authenticated: true,
        userId,
        email,
        role: 'community_tester',
        isAdmin: false,
        isCommunityTester: true,
        bearerToken: bearer || undefined,
      };
    }
  }

  return {
    authenticated: true,
    userId,
    email,
    role: 'player',
    isAdmin: false,
    isCommunityTester: false,
    bearerToken: bearer || undefined,
  };
}

export async function resolveVerifiedTesterOrAdmin(
  req: Request,
  opts?: {
    customVerifier?: SuperAdminTokenVerifier;
    localRoleResolver?: (userId: string) => VerifiedUserRole | undefined;
  }
): Promise<
  | ({ ok: true; status: 200 } & ResolvedUserRoleResult)
  | { ok: false; status: 401 | 403; error: string }
> {
  const resolved = await resolveVerifiedUserRole(req, opts);
  if (!resolved.authenticated || !resolved.userId) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required to access the Community Testing Hub.',
    };
  }
  if (!resolved.isCommunityTester && !resolved.isAdmin) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: community_tester or super_admin role required.',
    };
  }
  return { ok: true, status: 200, ...resolved };
}


