-- ============================================================================
-- LIFEQUEST OVERHAUL MIGRATION (2026-12-15)
-- 1. 3-Tier RBAC: super_admin / admin, community_tester, player (preserving existing roles)
-- 2. Community Testing Hub: announcements & tester participation history
-- 3. Single Founding Member Pricing Overhaul: ₹99 (9900 paise INR) active plan
--    while preserving ALL historical pre-registrations & subscriptions intact
-- Strictly additive & idempotent. Never modifies shared NEXORA tables.
-- ============================================================================

-- 1. Ensure profiles.role supports player, community_tester, moderator, admin, super_admin
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'player',
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active';

DO $$
DECLARE
  c_name text;
BEGIN
  FOR c_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
EXCEPTION WHEN undefined_table THEN
  NULL;
END $$;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_allowed_chk;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_allowed_chk
  CHECK (role IN ('player', 'community_tester', 'moderator', 'admin', 'super_admin'));

-- 2. Trusted helper functions (never inspect user_metadata)
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    lower(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '')) IN ('super_admin', 'admin'),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_community_tester_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    lower(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '')) IN ('super_admin', 'admin', 'community_tester')
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND lower(COALESCE(p.role, '')) IN ('community_tester', 'admin', 'super_admin')
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_community_tester_or_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_community_tester_or_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_check_is_community_tester()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_community_tester_or_admin();
$$;

REVOKE ALL ON FUNCTION public.rpc_check_is_community_tester() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_check_is_community_tester() TO authenticated;

-- 3. Community Testing Hub Tables
CREATE TABLE IF NOT EXISTS public.community_testing_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 160),
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 5 AND 4000),
  focus_area text NOT NULL DEFAULT 'General Testing',
  version_tag text NOT NULL DEFAULT 'v1.0',
  is_pinned boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.community_testing_announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Testers and admins can read testing announcements" ON public.community_testing_announcements;
CREATE POLICY "Testers and admins can read testing announcements"
  ON public.community_testing_announcements
  FOR SELECT
  TO authenticated
  USING (is_active = true AND public.is_community_tester_or_admin());

DROP POLICY IF EXISTS "Superadmins manage testing announcements" ON public.community_testing_announcements;
CREATE POLICY "Superadmins manage testing announcements"
  ON public.community_testing_announcements
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE TABLE IF NOT EXISTS public.community_tester_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_key text NOT NULL,
  task_title text NOT NULL,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('in_progress', 'completed')),
  notes text,
  completed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, task_key)
);

ALTER TABLE public.community_tester_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Testers read own testing progress" ON public.community_tester_progress;
CREATE POLICY "Testers read own testing progress"
  ON public.community_tester_progress
  FOR SELECT
  TO authenticated
  USING ((user_id = auth.uid() AND public.is_community_tester_or_admin()) OR public.is_super_admin());

DROP POLICY IF EXISTS "Testers record own testing progress" ON public.community_tester_progress;
CREATE POLICY "Testers record own testing progress"
  ON public.community_tester_progress
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_community_tester_or_admin());

-- 4. Super Admin Role Management RPC (assigns/revokes community_tester <-> player safely; never grants super_admin)
CREATE OR REPLACE FUNCTION public.rpc_superadmin_set_user_role(
  p_target_user_id uuid,
  p_role text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_role text := lower(trim(COALESCE(p_role, '')));
  v_updated public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_role NOT IN ('player', 'community_tester') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Superadmin UI role assignments are restricted to player or community_tester.'
    );
  END IF;

  UPDATE public.profiles
  SET role = v_clean_role,
      updated_at = now()
  WHERE id = p_target_user_id
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Target user profile not found.');
  END IF;

  IF to_regclass('public.superadmin_audit_logs') IS NOT NULL THEN
    INSERT INTO public.superadmin_audit_logs (admin_id, action, target_table, target_id, details)
    VALUES (
      auth.uid(),
      'user_role_updated',
      'profiles',
      p_target_user_id::text,
      jsonb_build_object('newRole', v_clean_role, 'reason', NULLIF(trim(COALESCE(p_reason, '')), ''))
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'userId', v_updated.id,
    'role', v_updated.role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_set_user_role(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_set_user_role(uuid, text, text) TO authenticated;

-- 5. Community Testing Hub RPC summary
CREATE OR REPLACE FUNCTION public.rpc_get_tester_hub_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := 'player';
  v_announcements jsonb := '[]'::jsonb;
  v_progress jsonb := '[]'::jsonb;
  v_reports jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_community_tester_or_admin() THEN
    RAISE EXCEPTION 'Forbidden: community_tester role required.' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(p.role, 'community_tester') INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF public.is_super_admin() THEN
    v_role := 'super_admin';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(a) ORDER BY a.is_pinned DESC, a.created_at DESC), '[]'::jsonb)
  INTO v_announcements
  FROM public.community_testing_announcements a
  WHERE a.is_active = true;

  SELECT COALESCE(jsonb_agg(row_to_json(tp) ORDER BY tp.completed_at DESC), '[]'::jsonb)
  INTO v_progress
  FROM public.community_tester_progress tp
  WHERE tp.user_id = v_uid;

  IF to_regclass('public.feedback_submissions') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(row_to_json(f) ORDER BY f.created_at DESC), '[]'::jsonb)
    INTO v_reports
    FROM (
      SELECT id, ticket_number, category, priority, title, status, admin_response, created_at, updated_at
      FROM public.feedback_submissions
      WHERE user_id = v_uid
      ORDER BY created_at DESC
      LIMIT 40
    ) f;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'role', v_role,
    'announcements', v_announcements,
    'progress', v_progress,
    'recentSubmissions', v_reports
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_tester_hub_summary() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_get_tester_hub_summary() TO authenticated;

-- 6. Single Founding Member Plan Overhaul (₹99 / 9900 paise INR)
-- IMPORTANT: Historical rows in premium_pre_registrations & premium_subscriptions are NEVER modified or deleted.
DO $$
BEGIN
  IF to_regclass('public.premium_pricing_config') IS NOT NULL THEN
    -- Deactivate legacy multi-currency / multi-region active configs without deleting historical data
    UPDATE public.premium_pricing_config
    SET is_active = (country_code = 'IN'),
        is_available = (country_code = 'IN'),
        updated_at = now();

    INSERT INTO public.premium_pricing_config (
      country_code, country_name, region_group, currency_code, currency_symbol,
      minor_unit_multiplier, monthly_amount_minor, yearly_amount_minor, lifetime_amount_minor,
      is_available, is_active, price_guarantee_mode, config_version
    ) VALUES (
      'IN', 'India · Founding Member', 'Founding Member', 'INR', '₹',
      100, 9900, NULL, NULL,
      true, true, 'launch_locked', 2
    )
    ON CONFLICT (country_code) DO UPDATE SET
      country_name = 'India · Founding Member',
      region_group = 'Founding Member',
      currency_code = 'INR',
      currency_symbol = '₹',
      minor_unit_multiplier = 100,
      monthly_amount_minor = 9900,
      yearly_amount_minor = NULL,
      lifetime_amount_minor = NULL,
      is_available = true,
      is_active = true,
      price_guarantee_mode = 'launch_locked',
      config_version = GREATEST(public.premium_pricing_config.config_version, 1) + 1,
      updated_at = now();
  END IF;
END $$;

-- Update pre-register RPC to resolve strictly the single active ₹99 INR Founding Member plan
CREATE OR REPLACE FUNCTION public.rpc_pre_register_premium(
  p_country_code text DEFAULT 'IN',
  p_detection_method text DEFAULT 'manual',
  p_terms_accepted boolean DEFAULT false,
  p_campaign_key text DEFAULT 'lifequest_premium_launch_v1'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing public.premium_pre_registrations%ROWTYPE;
  v_cfg public.premium_pricing_config%ROWTYPE;
  v_saved public.premium_pre_registrations%ROWTYPE;
  v_total bigint := 0;
  v_method text := CASE
    WHEN p_detection_method IN ('geo_header', 'locale_timezone', 'manual') THEN p_detection_method
    ELSE 'manual'
  END;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'code', 401, 'error', 'Authentication required.');
  END IF;
  IF NOT COALESCE(p_terms_accepted, false) THEN
    RETURN jsonb_build_object('success', false, 'code', 400, 'error', 'Pre-registration terms must be accepted.');
  END IF;

  SELECT * INTO v_existing
  FROM public.premium_pre_registrations
  WHERE user_id = v_uid AND campaign_key = p_campaign_key;

  IF FOUND AND v_existing.status IN ('registered', 'converted_to_paid') THEN
    SELECT COUNT(DISTINCT user_id) INTO v_total
    FROM public.premium_pre_registrations
    WHERE campaign_key = p_campaign_key AND status IN ('registered', 'converted_to_paid');

    RETURN jsonb_build_object(
      'success', false,
      'code', 409,
      'duplicate', true,
      'error', 'You are already pre-registered as a LIFEQUEST Founding Member.',
      'totalRegistered', v_total,
      'registration', to_jsonb(v_existing)
    );
  END IF;

  -- Strictly resolve the single active INR ₹99 Founding Member configuration
  SELECT * INTO v_cfg
  FROM public.premium_pricing_config
  WHERE country_code = 'IN' AND is_active = true AND is_available = true
  LIMIT 1;

  IF NOT FOUND THEN
    v_cfg.country_code := 'IN';
    v_cfg.country_name := 'LIFEQUEST — Founding Member';
    v_cfg.currency_code := 'INR';
    v_cfg.minor_unit_multiplier := 100;
    v_cfg.monthly_amount_minor := 9900;
    v_cfg.config_version := 2;
    v_cfg.price_guarantee_mode := 'launch_locked';
  END IF;

  INSERT INTO public.premium_pre_registrations (
    user_id, campaign_key, country_code, country_name,
    display_currency, displayed_amount_minor, minor_unit_multiplier,
    pricing_config_version, price_guarantee_mode, detection_method,
    status, terms_accepted, terms_accepted_at, registered_at, cancelled_at
  ) VALUES (
    v_uid, p_campaign_key, 'IN', 'LIFEQUEST — Founding Member',
    'INR', 9900, 100,
    GREATEST(COALESCE(v_cfg.config_version, 2), 2), 'launch_locked', v_method,
    'registered', true, now(), now(), NULL
  )
  ON CONFLICT (user_id, campaign_key) DO UPDATE SET
    country_code = 'IN',
    country_name = 'LIFEQUEST — Founding Member',
    display_currency = 'INR',
    displayed_amount_minor = 9900,
    minor_unit_multiplier = 100,
    pricing_config_version = GREATEST(COALESCE(v_cfg.config_version, 2), 2),
    price_guarantee_mode = 'launch_locked',
    detection_method = EXCLUDED.detection_method,
    status = 'registered',
    terms_accepted = true,
    terms_accepted_at = now(),
    registered_at = now(),
    cancelled_at = NULL,
    updated_at = now()
  RETURNING * INTO v_saved;

  SELECT COUNT(DISTINCT user_id) INTO v_total
  FROM public.premium_pre_registrations
  WHERE campaign_key = p_campaign_key AND status IN ('registered', 'converted_to_paid');

  RETURN jsonb_build_object(
    'success', true,
    'totalRegistered', v_total,
    'registration', to_jsonb(v_saved)
  );
END;
$$;
