# LIFEQUEST Superadmin Command Centre Setup

## 1. Database Migration

Apply the migrations in order in the Supabase SQL Editor (or Supabase CLI):

1. `supabase/migrations/20261205_advanced_feedback_centre.sql`
2. `supabase/migrations/20261206_feedback_free_supabase_super_admin.sql`
3. `supabase/migrations/20261209_feedback_submissions_audit_finalize.sql`
4. `supabase/migrations/20261210_superadmin_command_centre.sql`

This preserves all existing LIFEQUEST and shared-project NEXORA tables and user data while enabling:
- Strict JWT `app_metadata.role = 'super_admin'` authorization (`public.is_super_admin()`)
- Hardened RLS policies on `feedback_submissions`, `feedback_replies`, `superadmin_audit_logs`, `system_error_events`, and `storage.objects`
- Immutable append-only `public.superadmin_audit_logs`
- `public.system_error_events` monitoring

## 2. Assign `super_admin` Role (Trusted Admin Action Only)

**Never** assign roles from frontend JavaScript, client metadata (`user_metadata`), or hardcoded email checks.

### Option A: Supabase SQL Editor

Replace `admin@example.com` with your verified Supabase Auth account email:

```sql
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role":"super_admin"}'::jsonb
WHERE email = 'admin@example.com';
```

Verify the update:

```sql
SELECT id, email, raw_app_meta_data
FROM auth.users
WHERE email = 'admin@example.com';
```

### Option B: Supabase Admin API (Server / Trusted Script Only — Never Frontend)

```ts
await supabaseAdmin.auth.admin.updateUserById(TARGET_USER_UUID, {
  app_metadata: { role: 'super_admin' },
});
```

After assigning the role, sign out and sign back in (or click **Revalidate** on `/superadmin` to call `supabase.auth.refreshSession()`).

## 3. Revoke `super_admin` Access

To revoke access immediately upon next token refresh / server validation:

```sql
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) - 'role'
WHERE email = 'admin@example.com';
```
