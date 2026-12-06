-- ============================================================================
-- Migration: 20261214_global_premium_preregistration.sql
-- Purpose:
--   LIFEQUEST — GLOBAL PREMIUM PRE-REGISTRATION & LIVE REGISTRATION COUNTER
--   1. public.premium_pricing_config (India base ₹150/month = 15000 paise +
--      commercially sensible regional pricing in smallest currency units).
--   2. public.premium_pre_registrations (one registration per user per campaign,
--      server-resolved currency & price snapshot, strict RLS + immutability).
--   3. public.premium_campaign_milestones (configurable public milestones,
--      honestly evaluated against real registration counts).
--   4. public.premium_subscriptions (future-ready Razorpay monthly, yearly,
--      and lifetime membership records — NEVER activated by pre-registration).
--   5. Public aggregate RPC (zero PII) + authenticated registration RPC +
--      Super Admin analytics & regional pricing management RPCs.
-- Safety:
--   - Purely additive, idempotent, strictly scoped to LIFEQUEST tables.
--   - Does not touch NEXORA or existing player XP/Gold/progression.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. REGIONAL PRICING CONFIGURATION TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.premium_pricing_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code TEXT NOT NULL UNIQUE CHECK (char_length(btrim(country_code)) BETWEEN 2 AND 12),
  country_name TEXT NOT NULL CHECK (char_length(btrim(country_name)) BETWEEN 2 AND 100),
  region_group TEXT NOT NULL DEFAULT 'International',
  currency_code TEXT NOT NULL CHECK (char_length(btrim(currency_code)) = 3),
  currency_symbol TEXT NOT NULL CHECK (char_length(btrim(currency_symbol)) BETWEEN 1 AND 8),
  minor_unit_multiplier INTEGER NOT NULL DEFAULT 100 CHECK (minor_unit_multiplier IN (1, 100, 1000)),
  monthly_amount_minor INTEGER NOT NULL CHECK (monthly_amount_minor > 0),
  yearly_amount_minor INTEGER NULL CHECK (yearly_amount_minor IS NULL OR yearly_amount_minor > 0),
  lifetime_amount_minor INTEGER NULL CHECK (lifetime_amount_minor IS NULL OR lifetime_amount_minor > 0),
  is_available BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  price_guarantee_mode TEXT NOT NULL DEFAULT 'indicative'
    CHECK (price_guarantee_mode IN ('indicative', 'launch_locked')),
  config_version INTEGER NOT NULL DEFAULT 1 CHECK (config_version >= 1),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_premium_pricing_active
  ON public.premium_pricing_config (is_active, is_available, country_code);

ALTER TABLE public.premium_pricing_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active regional pricing" ON public.premium_pricing_config;
CREATE POLICY "Public read active regional pricing"
  ON public.premium_pricing_config
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_super_admin()
    OR (is_active = true AND is_available = true)
  );

DROP POLICY IF EXISTS "Superadmin manages regional pricing" ON public.premium_pricing_config;
CREATE POLICY "Superadmin manages regional pricing"
  ON public.premium_pricing_config
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

REVOKE ALL ON public.premium_pricing_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.premium_pricing_config TO anon, authenticated;

-- Seed sensible commercial regional pricing (India ₹150/month base + localized international tiers)
INSERT INTO public.premium_pricing_config (
  country_code, country_name, region_group, currency_code, currency_symbol,
  minor_unit_multiplier, monthly_amount_minor, yearly_amount_minor, lifetime_amount_minor,
  is_available, is_active, price_guarantee_mode, config_version
)
VALUES
  ('IN', 'India', 'India', 'INR', '₹', 100, 15000, 150000, 399900, true, true, 'indicative', 1),
  ('US', 'United States', 'North America', 'USD', '$', 100, 499, 4999, 12999, true, true, 'indicative', 1),
  ('GB', 'United Kingdom', 'United Kingdom', 'GBP', '£', 100, 399, 3999, 9999, true, true, 'indicative', 1),
  ('DE', 'Germany', 'Europe', 'EUR', '€', 100, 449, 4499, 11499, true, true, 'indicative', 1),
  ('FR', 'France', 'Europe', 'EUR', '€', 100, 449, 4499, 11499, true, true, 'indicative', 1),
  ('ES', 'Spain', 'Europe', 'EUR', '€', 100, 449, 4499, 11499, true, true, 'indicative', 1),
  ('IT', 'Italy', 'Europe', 'EUR', '€', 100, 449, 4499, 11499, true, true, 'indicative', 1),
  ('NL', 'Netherlands', 'Europe', 'EUR', '€', 100, 449, 4499, 11499, true, true, 'indicative', 1),
  ('EU', 'European Union', 'Europe', 'EUR', '€', 100, 449, 4499, 11499, true, true, 'indicative', 1),
  ('CA', 'Canada', 'North America', 'CAD', 'C$', 100, 699, 6999, 16999, true, true, 'indicative', 1),
  ('AU', 'Australia', 'Asia-Pacific', 'AUD', 'A$', 100, 749, 7499, 17999, true, true, 'indicative', 1),
  ('SG', 'Singapore', 'Asia-Pacific', 'SGD', 'S$', 100, 649, 6499, 15999, true, true, 'indicative', 1),
  ('AE', 'United Arab Emirates', 'Middle East', 'AED', 'AED ', 100, 1799, 17999, 44900, true, true, 'indicative', 1),
  ('JP', 'Japan', 'Asia-Pacific', 'JPY', '¥', 1, 680, 6800, 16800, true, true, 'indicative', 1),
  ('BR', 'Brazil', 'Latin America', 'BRL', 'R$', 100, 1990, 19900, 49900, true, true, 'indicative', 1),
  ('GLOBAL', 'International (Other)', 'Global', 'USD', '$', 100, 499, 4999, 12999, true, true, 'indicative', 1)
ON CONFLICT (country_code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. CAMPAIGN MILESTONES TABLE (CONFIGURABLE, HONEST TARGET EVALUATION)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.premium_campaign_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_key TEXT NOT NULL DEFAULT 'lifequest_premium_launch_v1',
  target_count INTEGER NOT NULL CHECK (target_count > 0),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 100),
  reward_summary TEXT NOT NULL CHECK (char_length(btrim(reward_summary)) BETWEEN 2 AND 240),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_key, target_count)
);

ALTER TABLE public.premium_campaign_milestones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active campaign milestones" ON public.premium_campaign_milestones;
CREATE POLICY "Public read active campaign milestones"
  ON public.premium_campaign_milestones
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_super_admin());

DROP POLICY IF EXISTS "Superadmin manages campaign milestones" ON public.premium_campaign_milestones;
CREATE POLICY "Superadmin manages campaign milestones"
  ON public.premium_campaign_milestones
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

REVOKE ALL ON public.premium_campaign_milestones FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.premium_campaign_milestones TO anon, authenticated;

INSERT INTO public.premium_campaign_milestones (campaign_key, target_count, title, reward_summary, sort_order)
VALUES
  ('lifequest_premium_launch_v1', 250, 'Vanguard Vanguard Cohort', 'Priority launch invitation batch unlocked for early pre-registrants.', 1),
  ('lifequest_premium_launch_v1', 1000, 'Citadel Founders Emblem', 'Planned launch-day Founders Profile Frame concept unlocked on launch release.', 2),
  ('lifequest_premium_launch_v1', 2500, 'Aetheria Community Bonus', 'Planned launch-day 2x Community XP Weekend celebration upon official release.', 3),
  ('lifequest_premium_launch_v1', 5000, 'Global Launch Showcase', 'Expanded regional currency rollout & priority server capacity allocation.', 4)
ON CONFLICT (campaign_key, target_count) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. PREMIUM PRE-REGISTRATIONS TABLE (UNIQUE PER USER + STRICT RLS)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.premium_pre_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_key TEXT NOT NULL DEFAULT 'lifequest_premium_launch_v1',
  country_code TEXT NOT NULL,
  country_name TEXT NOT NULL,
  display_currency TEXT NOT NULL,
  displayed_amount_minor INTEGER NOT NULL CHECK (displayed_amount_minor > 0),
  minor_unit_multiplier INTEGER NOT NULL DEFAULT 100,
  pricing_config_version INTEGER NOT NULL DEFAULT 1,
  price_guarantee_mode TEXT NOT NULL DEFAULT 'indicative'
    CHECK (price_guarantee_mode IN ('indicative', 'launch_locked')),
  detection_method TEXT NOT NULL DEFAULT 'manual'
    CHECK (detection_method IN ('geo_header', 'locale_timezone', 'manual')),
  status TEXT NOT NULL DEFAULT 'registered'
    CHECK (status IN ('registered', 'cancelled', 'converted_to_paid')),
  terms_accepted BOOLEAN NOT NULL DEFAULT true CHECK (terms_accepted = true),
  terms_accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at TIMESTAMPTZ NULL,
  notification_sent_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_premium_prereg_user_campaign UNIQUE (user_id, campaign_key)
);

CREATE INDEX IF NOT EXISTS idx_premium_prereg_campaign_status
  ON public.premium_pre_registrations (campaign_key, status, registered_at DESC);

CREATE INDEX IF NOT EXISTS idx_premium_prereg_country
  ON public.premium_pre_registrations (country_code, display_currency);

ALTER TABLE public.premium_pre_registrations ENABLE ROW LEVEL SECURITY;

-- Users can strictly view ONLY their own pre-registration; super_admin via dedicated RPCs
DROP POLICY IF EXISTS "Users read own premium pre-registration" ON public.premium_pre_registrations;
CREATE POLICY "Users read own premium pre-registration"
  ON public.premium_pre_registrations
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Superadmin reads all premium pre-registrations" ON public.premium_pre_registrations;
CREATE POLICY "Superadmin reads all premium pre-registrations"
  ON public.premium_pre_registrations
  FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

-- Revoke direct client mutations; enforce all registration writes through SECURITY DEFINER RPCs
REVOKE ALL ON public.premium_pre_registrations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.premium_pre_registrations TO authenticated;

-- Defense-in-depth trigger blocking untrusted column edits on premium_pre_registrations
CREATE OR REPLACE FUNCTION public.guard_premium_prereg_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_setting('app.trusted_rpc', true), '') <> 'true'
     AND (
       current_user IN ('anon', 'authenticated')
       OR session_user IN ('anon', 'authenticated', 'authenticator')
       OR current_setting('role', true) IN ('anon', 'authenticated')
     ) THEN
    RAISE EXCEPTION 'Forbidden: premium pre-registrations must be modified through server/RPC flows.'
      USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_premium_prereg_columns ON public.premium_pre_registrations;
CREATE TRIGGER trg_guard_premium_prereg_columns
  BEFORE INSERT OR UPDATE ON public.premium_pre_registrations
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_premium_prereg_immutable_columns();

-- ----------------------------------------------------------------------------
-- 4. FUTURE-READY RAZORPAY SUBSCRIPTIONS TABLE (SEPARATE FROM PRE-REG)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.premium_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'razorpay' CHECK (provider IN ('razorpay')),
  plan_interval TEXT NOT NULL CHECK (plan_interval IN ('monthly', 'yearly', 'lifetime')),
  country_code TEXT NOT NULL,
  currency_code TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'active', 'past_due', 'cancelled', 'expired')),
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_subscription_id TEXT UNIQUE,
  verified_server_side BOOLEAN NOT NULL DEFAULT false,
  verified_at TIMESTAMPTZ NULL,
  current_period_start TIMESTAMPTZ NULL,
  current_period_end TIMESTAMPTZ NULL,
  pre_registration_id UUID REFERENCES public.premium_pre_registrations(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_premium_subscriptions_user_status
  ON public.premium_subscriptions (user_id, status, created_at DESC);

ALTER TABLE public.premium_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own premium subscriptions" ON public.premium_subscriptions;
CREATE POLICY "Users read own premium subscriptions"
  ON public.premium_subscriptions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_super_admin());

REVOKE ALL ON public.premium_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.premium_subscriptions TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. PUBLIC AGGREGATE COUNT + USER PRE-REGISTRATION RPCs
-- ----------------------------------------------------------------------------

-- Public aggregate summary: strictly ZERO user IDs, emails, or personal rows.
CREATE OR REPLACE FUNCTION public.rpc_get_premium_prereg_public_summary(
  p_country_code TEXT DEFAULT NULL,
  p_campaign_key TEXT DEFAULT 'lifequest_premium_launch_v1'
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign TEXT := COALESCE(NULLIF(btrim(p_campaign_key), ''), 'lifequest_premium_launch_v1');
  v_requested_country TEXT := upper(btrim(COALESCE(p_country_code, '')));
  v_total_registered INTEGER := 0;
  v_pricing_rows JSONB := '[]'::jsonb;
  v_selected_pricing JSONB := NULL;
  v_milestones JSONB := '[]'::jsonb;
BEGIN
  SELECT COUNT(DISTINCT user_id)::INTEGER
  INTO v_total_registered
  FROM public.premium_pre_registrations
  WHERE campaign_key = v_campaign
    AND status IN ('registered', 'converted_to_paid');

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'countryCode', c.country_code,
        'countryName', c.country_name,
        'regionGroup', c.region_group,
        'currencyCode', c.currency_code,
        'currencySymbol', c.currency_symbol,
        'minorUnitMultiplier', c.minor_unit_multiplier,
        'monthlyAmountMinor', c.monthly_amount_minor,
        'yearlyAmountMinor', c.yearly_amount_minor,
        'lifetimeAmountMinor', c.lifetime_amount_minor,
        'isAvailable', c.is_available,
        'isActive', c.is_active,
        'priceGuaranteeMode', c.price_guarantee_mode,
        'configVersion', c.config_version,
        'updatedAt', c.updated_at
      )
      ORDER BY CASE WHEN c.country_code = 'IN' THEN 0 WHEN c.country_code = 'GLOBAL' THEN 2 ELSE 1 END, c.country_name ASC
    ),
    '[]'::jsonb
  )
  INTO v_pricing_rows
  FROM public.premium_pricing_config c
  WHERE c.is_active = true AND c.is_available = true;

  SELECT jsonb_build_object(
    'countryCode', c.country_code,
    'countryName', c.country_name,
    'regionGroup', c.region_group,
    'currencyCode', c.currency_code,
    'currencySymbol', c.currency_symbol,
    'minorUnitMultiplier', c.minor_unit_multiplier,
    'monthlyAmountMinor', c.monthly_amount_minor,
    'yearlyAmountMinor', c.yearly_amount_minor,
    'lifetimeAmountMinor', c.lifetime_amount_minor,
    'isAvailable', c.is_available,
    'isActive', c.is_active,
    'priceGuaranteeMode', c.price_guarantee_mode,
    'configVersion', c.config_version,
    'updatedAt', c.updated_at
  )
  INTO v_selected_pricing
  FROM public.premium_pricing_config c
  WHERE c.is_active = true
    AND c.is_available = true
    AND c.country_code = COALESCE(NULLIF(v_requested_country, ''), 'GLOBAL')
  LIMIT 1;

  IF v_selected_pricing IS NULL THEN
    SELECT jsonb_build_object(
      'countryCode', c.country_code,
      'countryName', c.country_name,
      'regionGroup', c.region_group,
      'currencyCode', c.currency_code,
      'currencySymbol', c.currency_symbol,
      'minorUnitMultiplier', c.minor_unit_multiplier,
      'monthlyAmountMinor', c.monthly_amount_minor,
      'yearlyAmountMinor', c.yearly_amount_minor,
      'lifetimeAmountMinor', c.lifetime_amount_minor,
      'isAvailable', c.is_available,
      'isActive', c.is_active,
      'priceGuaranteeMode', c.price_guarantee_mode,
      'configVersion', c.config_version,
      'updatedAt', c.updated_at
    )
    INTO v_selected_pricing
    FROM public.premium_pricing_config c
    WHERE c.is_active = true AND c.is_available = true AND c.country_code = 'GLOBAL'
    LIMIT 1;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'campaignKey', m.campaign_key,
        'targetCount', m.target_count,
        'title', m.title,
        'rewardSummary', m.reward_summary,
        'achieved', (v_total_registered >= m.target_count),
        'sortOrder', m.sort_order
      )
      ORDER BY m.target_count ASC
    ),
    '[]'::jsonb
  )
  INTO v_milestones
  FROM public.premium_campaign_milestones m
  WHERE m.campaign_key = v_campaign AND m.is_active = true;

  RETURN jsonb_build_object(
    'campaignKey', v_campaign,
    'totalRegistered', v_total_registered,
    'selectedPricing', v_selected_pricing,
    'supportedPricing', v_pricing_rows,
    'milestones', v_milestones,
    'paymentProvider', 'razorpay',
    'paymentsLaunched', false,
    'checkedAt', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_premium_prereg_public_summary(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_get_premium_prereg_public_summary(TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.rpc_get_my_premium_preregistration(
  p_campaign_key TEXT DEFAULT 'lifequest_premium_launch_v1'
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_campaign TEXT := COALESCE(NULLIF(btrim(p_campaign_key), ''), 'lifequest_premium_launch_v1');
  v_row public.premium_pre_registrations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_row
  FROM public.premium_pre_registrations
  WHERE user_id = v_uid AND campaign_key = v_campaign
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('registered', false, 'registration', NULL);
  END IF;

  RETURN jsonb_build_object(
    'registered', (v_row.status IN ('registered', 'converted_to_paid')),
    'registration', jsonb_build_object(
      'id', v_row.id,
      'userId', v_row.user_id,
      'campaignKey', v_row.campaign_key,
      'countryCode', v_row.country_code,
      'countryName', v_row.country_name,
      'displayCurrency', v_row.display_currency,
      'displayedAmountMinor', v_row.displayed_amount_minor,
      'minorUnitMultiplier', v_row.minor_unit_multiplier,
      'pricingConfigVersion', v_row.pricing_config_version,
      'priceGuaranteeMode', v_row.price_guarantee_mode,
      'detectionMethod', v_row.detection_method,
      'status', v_row.status,
      'termsAccepted', v_row.terms_accepted,
      'termsAcceptedAt', v_row.terms_accepted_at,
      'registeredAt', v_row.registered_at,
      'cancelledAt', v_row.cancelled_at,
      'notificationSentAt', v_row.notification_sent_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_my_premium_preregistration(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_get_my_premium_preregistration(TEXT) TO authenticated;

-- Atomic server-priced Pre-Registration RPC (ignores any frontend price; looks up regional pricing server-side)
CREATE OR REPLACE FUNCTION public.rpc_pre_register_premium(
  p_country_code TEXT,
  p_detection_method TEXT DEFAULT 'manual',
  p_terms_accepted BOOLEAN DEFAULT false,
  p_campaign_key TEXT DEFAULT 'lifequest_premium_launch_v1'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_campaign TEXT := COALESCE(NULLIF(btrim(p_campaign_key), ''), 'lifequest_premium_launch_v1');
  v_country TEXT := upper(btrim(COALESCE(p_country_code, 'GLOBAL')));
  v_method TEXT := CASE
    WHEN p_detection_method IN ('geo_header', 'locale_timezone', 'manual') THEN p_detection_method
    ELSE 'manual'
  END;
  v_pricing public.premium_pricing_config%ROWTYPE;
  v_existing public.premium_pre_registrations%ROWTYPE;
  v_inserted public.premium_pre_registrations%ROWTYPE;
  v_total INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF COALESCE(p_terms_accepted, false) IS NOT TRUE THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 400,
      'error', 'You must accept the free pre-registration terms before confirming.'
    );
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT *
  INTO v_existing
  FROM public.premium_pre_registrations
  WHERE user_id = v_uid AND campaign_key = v_campaign
  FOR UPDATE;

  IF FOUND AND v_existing.status IN ('registered', 'converted_to_paid') THEN
    SELECT COUNT(DISTINCT user_id)::INTEGER
    INTO v_total
    FROM public.premium_pre_registrations
    WHERE campaign_key = v_campaign
      AND status IN ('registered', 'converted_to_paid');

    RETURN jsonb_build_object(
      'success', false,
      'code', 409,
      'duplicate', true,
      'error', 'You are already pre-registered for LIFEQUEST Premium.',
      'totalRegistered', v_total,
      'registration', jsonb_build_object(
        'id', v_existing.id,
        'userId', v_existing.user_id,
        'campaignKey', v_existing.campaign_key,
        'countryCode', v_existing.country_code,
        'countryName', v_existing.country_name,
        'displayCurrency', v_existing.display_currency,
        'displayedAmountMinor', v_existing.displayed_amount_minor,
        'minorUnitMultiplier', v_existing.minor_unit_multiplier,
        'pricingConfigVersion', v_existing.pricing_config_version,
        'priceGuaranteeMode', v_existing.price_guarantee_mode,
        'detectionMethod', v_existing.detection_method,
        'status', v_existing.status,
        'registeredAt', v_existing.registered_at
      )
    );
  END IF;

  SELECT *
  INTO v_pricing
  FROM public.premium_pricing_config
  WHERE country_code = v_country
    AND is_active = true
    AND is_available = true
  LIMIT 1;

  IF NOT FOUND THEN
    SELECT *
    INTO v_pricing
    FROM public.premium_pricing_config
    WHERE country_code = 'GLOBAL'
      AND is_active = true
      AND is_available = true
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 503,
      'error', 'Regional Premium pricing configuration is currently unavailable.'
    );
  END IF;

  IF FOUND AND v_existing.id IS NOT NULL AND v_existing.status = 'cancelled' THEN
    UPDATE public.premium_pre_registrations
    SET
      country_code = v_pricing.country_code,
      country_name = v_pricing.country_name,
      display_currency = v_pricing.currency_code,
      displayed_amount_minor = v_pricing.monthly_amount_minor,
      minor_unit_multiplier = v_pricing.minor_unit_multiplier,
      pricing_config_version = v_pricing.config_version,
      price_guarantee_mode = v_pricing.price_guarantee_mode,
      detection_method = v_method,
      status = 'registered',
      terms_accepted = true,
      terms_accepted_at = now(),
      registered_at = now(),
      cancelled_at = NULL,
      updated_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_inserted;
  ELSE
    INSERT INTO public.premium_pre_registrations (
      user_id, campaign_key, country_code, country_name, display_currency,
      displayed_amount_minor, minor_unit_multiplier, pricing_config_version,
      price_guarantee_mode, detection_method, status, terms_accepted,
      terms_accepted_at, registered_at
    )
    VALUES (
      v_uid, v_campaign, v_pricing.country_code, v_pricing.country_name,
      v_pricing.currency_code, v_pricing.monthly_amount_minor,
      v_pricing.minor_unit_multiplier, v_pricing.config_version,
      v_pricing.price_guarantee_mode, v_method, 'registered', true,
      now(), now()
    )
    RETURNING * INTO v_inserted;
  END IF;

  SELECT COUNT(DISTINCT user_id)::INTEGER
  INTO v_total
  FROM public.premium_pre_registrations
  WHERE campaign_key = v_campaign
    AND status IN ('registered', 'converted_to_paid');

  RETURN jsonb_build_object(
    'success', true,
    'totalRegistered', v_total,
    'registration', jsonb_build_object(
      'id', v_inserted.id,
      'userId', v_inserted.user_id,
      'campaignKey', v_inserted.campaign_key,
      'countryCode', v_inserted.country_code,
      'countryName', v_inserted.country_name,
      'displayCurrency', v_inserted.display_currency,
      'displayedAmountMinor', v_inserted.displayed_amount_minor,
      'minorUnitMultiplier', v_inserted.minor_unit_multiplier,
      'pricingConfigVersion', v_inserted.pricing_config_version,
      'priceGuaranteeMode', v_inserted.price_guarantee_mode,
      'detectionMethod', v_inserted.detection_method,
      'status', v_inserted.status,
      'termsAccepted', v_inserted.terms_accepted,
      'termsAcceptedAt', v_inserted.terms_accepted_at,
      'registeredAt', v_inserted.registered_at,
      'cancelledAt', v_inserted.cancelled_at
    )
  );
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object(
    'success', false,
    'code', 409,
    'duplicate', true,
    'error', 'You are already pre-registered for LIFEQUEST Premium.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_pre_register_premium(TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_pre_register_premium(TEXT, TEXT, BOOLEAN, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_cancel_premium_pre_registration(
  p_campaign_key TEXT DEFAULT 'lifequest_premium_launch_v1'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_campaign TEXT := COALESCE(NULLIF(btrim(p_campaign_key), ''), 'lifequest_premium_launch_v1');
  v_row public.premium_pre_registrations%ROWTYPE;
  v_total INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);

  UPDATE public.premium_pre_registrations
  SET status = 'cancelled', cancelled_at = now(), updated_at = now()
  WHERE user_id = v_uid
    AND campaign_key = v_campaign
    AND status = 'registered'
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'No active pre-registration found to cancel.');
  END IF;

  SELECT COUNT(DISTINCT user_id)::INTEGER
  INTO v_total
  FROM public.premium_pre_registrations
  WHERE campaign_key = v_campaign
    AND status IN ('registered', 'converted_to_paid');

  RETURN jsonb_build_object(
    'success', true,
    'totalRegistered', v_total,
    'registration', jsonb_build_object(
      'id', v_row.id,
      'userId', v_row.user_id,
      'campaignKey', v_row.campaign_key,
      'countryCode', v_row.country_code,
      'countryName', v_row.country_name,
      'displayCurrency', v_row.display_currency,
      'displayedAmountMinor', v_row.displayed_amount_minor,
      'minorUnitMultiplier', v_row.minor_unit_multiplier,
      'pricingConfigVersion', v_row.pricing_config_version,
      'priceGuaranteeMode', v_row.price_guarantee_mode,
      'status', v_row.status,
      'registeredAt', v_row.registered_at,
      'cancelledAt', v_row.cancelled_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cancel_premium_pre_registration(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_cancel_premium_pre_registration(TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. SUPER ADMIN ANALYTICS & PRICING MANAGEMENT RPCs
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_superadmin_get_premium_prereg_analytics(
  p_campaign_key TEXT DEFAULT 'lifequest_premium_launch_v1',
  p_status TEXT DEFAULT NULL,
  p_country_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign TEXT := COALESCE(NULLIF(btrim(p_campaign_key), ''), 'lifequest_premium_launch_v1');
  v_status TEXT := NULLIF(btrim(COALESCE(p_status, '')), '');
  v_country TEXT := NULLIF(upper(btrim(COALESCE(p_country_code, ''))), '');
  v_total_active INTEGER := 0;
  v_today INTEGER := 0;
  v_week INTEGER := 0;
  v_cancelled INTEGER := 0;
  v_converted INTEGER := 0;
  v_by_country JSONB := '[]'::jsonb;
  v_by_currency JSONB := '[]'::jsonb;
  v_daily_growth JSONB := '[]'::jsonb;
  v_latest JSONB := '[]'::jsonb;
  v_pricing JSONB := '[]'::jsonb;
  v_milestones JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE status IN ('registered', 'converted_to_paid'))::INTEGER,
    COUNT(*) FILTER (WHERE status IN ('registered', 'converted_to_paid') AND registered_at >= date_trunc('day', now()))::INTEGER,
    COUNT(*) FILTER (WHERE status IN ('registered', 'converted_to_paid') AND registered_at >= now() - interval '7 days')::INTEGER,
    COUNT(*) FILTER (WHERE status = 'cancelled')::INTEGER,
    COUNT(*) FILTER (WHERE status = 'converted_to_paid')::INTEGER
  INTO v_total_active, v_today, v_week, v_cancelled, v_converted
  FROM public.premium_pre_registrations
  WHERE campaign_key = v_campaign;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'countryCode', country_code,
        'countryName', country_name,
        'count', cnt
      )
      ORDER BY cnt DESC, country_code ASC
    ),
    '[]'::jsonb
  )
  INTO v_by_country
  FROM (
    SELECT country_code, MAX(country_name) AS country_name, COUNT(*)::INTEGER AS cnt
    FROM public.premium_pre_registrations
    WHERE campaign_key = v_campaign AND status IN ('registered', 'converted_to_paid')
    GROUP BY country_code
  ) c;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'currencyCode', display_currency,
        'count', cnt
      )
      ORDER BY cnt DESC, display_currency ASC
    ),
    '[]'::jsonb
  )
  INTO v_by_currency
  FROM (
    SELECT display_currency, COUNT(*)::INTEGER AS cnt
    FROM public.premium_pre_registrations
    WHERE campaign_key = v_campaign AND status IN ('registered', 'converted_to_paid')
    GROUP BY display_currency
  ) cur;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'newRegistrations', COALESCE(r.day_count, 0),
        'cumulativeRegistrations', COALESCE(
          SUM(COALESCE(r.day_count, 0)) OVER (ORDER BY d.day ASC),
          0
        )
      )
      ORDER BY d.day ASC
    ),
    '[]'::jsonb
  )
  INTO v_daily_growth
  FROM (
    SELECT generate_series(
      date_trunc('day', now() - interval '13 days'),
      date_trunc('day', now()),
      interval '1 day'
    )::date AS day
  ) d
  LEFT JOIN (
    SELECT date_trunc('day', registered_at)::date AS day, COUNT(*)::INTEGER AS day_count
    FROM public.premium_pre_registrations
    WHERE campaign_key = v_campaign AND status IN ('registered', 'converted_to_paid')
    GROUP BY 1
  ) r ON r.day = d.day;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'userId', r.user_id,
        'username', p.username,
        'email', u.email,
        'countryCode', r.country_code,
        'countryName', r.country_name,
        'displayCurrency', r.display_currency,
        'displayedAmountMinor', r.displayed_amount_minor,
        'minorUnitMultiplier', r.minor_unit_multiplier,
        'pricingConfigVersion', r.pricing_config_version,
        'priceGuaranteeMode', r.price_guarantee_mode,
        'detectionMethod', r.detection_method,
        'status', r.status,
        'registeredAt', r.registered_at,
        'cancelledAt', r.cancelled_at,
        'notificationSentAt', r.notification_sent_at
      )
      ORDER BY r.registered_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_latest
  FROM (
    SELECT *
    FROM public.premium_pre_registrations
    WHERE campaign_key = v_campaign
      AND (v_status IS NULL OR status = v_status)
      AND (v_country IS NULL OR country_code = v_country)
    ORDER BY registered_at DESC
    LIMIT 100
  ) r
  LEFT JOIN public.profiles p ON p.id = r.user_id
  LEFT JOIN auth.users u ON u.id = r.user_id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'countryCode', c.country_code,
        'countryName', c.country_name,
        'regionGroup', c.region_group,
        'currencyCode', c.currency_code,
        'currencySymbol', c.currency_symbol,
        'minorUnitMultiplier', c.minor_unit_multiplier,
        'monthlyAmountMinor', c.monthly_amount_minor,
        'yearlyAmountMinor', c.yearly_amount_minor,
        'lifetimeAmountMinor', c.lifetime_amount_minor,
        'isAvailable', c.is_available,
        'isActive', c.is_active,
        'priceGuaranteeMode', c.price_guarantee_mode,
        'configVersion', c.config_version,
        'updatedAt', c.updated_at
      )
      ORDER BY CASE WHEN c.country_code = 'IN' THEN 0 WHEN c.country_code = 'GLOBAL' THEN 2 ELSE 1 END, c.country_name ASC
    ),
    '[]'::jsonb
  )
  INTO v_pricing
  FROM public.premium_pricing_config c;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'campaignKey', m.campaign_key,
        'targetCount', m.target_count,
        'title', m.title,
        'rewardSummary', m.reward_summary,
        'isActive', m.is_active,
        'achieved', (v_total_active >= m.target_count),
        'sortOrder', m.sort_order
      )
      ORDER BY m.target_count ASC
    ),
    '[]'::jsonb
  )
  INTO v_milestones
  FROM public.premium_campaign_milestones m
  WHERE m.campaign_key = v_campaign;

  RETURN jsonb_build_object(
    'campaignKey', v_campaign,
    'metrics', jsonb_build_object(
      'totalActive', v_total_active,
      'registeredToday', v_today,
      'registeredThisWeek', v_week,
      'cancelledCount', v_cancelled,
      'convertedCount', v_converted
    ),
    'byCountry', v_by_country,
    'byCurrency', v_by_currency,
    'dailyGrowth', v_daily_growth,
    'latestRegistrations', v_latest,
    'pricingConfigs', v_pricing,
    'milestones', v_milestones
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_get_premium_prereg_analytics(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_get_premium_prereg_analytics(TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_upsert_premium_pricing(
  p_country_code TEXT,
  p_country_name TEXT,
  p_region_group TEXT,
  p_currency_code TEXT,
  p_currency_symbol TEXT,
  p_minor_unit_multiplier INTEGER,
  p_monthly_amount_minor INTEGER,
  p_yearly_amount_minor INTEGER DEFAULT NULL,
  p_lifetime_amount_minor INTEGER DEFAULT NULL,
  p_is_available BOOLEAN DEFAULT true,
  p_is_active BOOLEAN DEFAULT true,
  p_price_guarantee_mode TEXT DEFAULT 'indicative'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_country TEXT := upper(btrim(COALESCE(p_country_code, '')));
  v_currency TEXT := upper(btrim(COALESCE(p_currency_code, '')));
  v_row public.premium_pricing_config%ROWTYPE;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required' USING ERRCODE = '42501';
  END IF;

  IF length(v_country) < 2 OR length(v_country) > 12 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Country code must be 2 to 12 characters.');
  END IF;
  IF length(v_currency) <> 3 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Currency code must be a 3-letter ISO code.');
  END IF;
  IF COALESCE(p_monthly_amount_minor, 0) <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Monthly price must be greater than zero.');
  END IF;

  INSERT INTO public.premium_pricing_config (
    country_code, country_name, region_group, currency_code, currency_symbol,
    minor_unit_multiplier, monthly_amount_minor, yearly_amount_minor, lifetime_amount_minor,
    is_available, is_active, price_guarantee_mode, config_version, updated_by, updated_at
  )
  VALUES (
    v_country,
    btrim(p_country_name),
    COALESCE(NULLIF(btrim(p_region_group), ''), 'International'),
    v_currency,
    btrim(p_currency_symbol),
    CASE WHEN p_minor_unit_multiplier IN (1, 100, 1000) THEN p_minor_unit_multiplier ELSE 100 END,
    p_monthly_amount_minor,
    p_yearly_amount_minor,
    p_lifetime_amount_minor,
    COALESCE(p_is_available, true),
    COALESCE(p_is_active, true),
    CASE WHEN p_price_guarantee_mode IN ('indicative', 'launch_locked') THEN p_price_guarantee_mode ELSE 'indicative' END,
    1,
    v_uid,
    now()
  )
  ON CONFLICT (country_code) DO UPDATE SET
    country_name = EXCLUDED.country_name,
    region_group = EXCLUDED.region_group,
    currency_code = EXCLUDED.currency_code,
    currency_symbol = EXCLUDED.currency_symbol,
    minor_unit_multiplier = EXCLUDED.minor_unit_multiplier,
    monthly_amount_minor = EXCLUDED.monthly_amount_minor,
    yearly_amount_minor = EXCLUDED.yearly_amount_minor,
    lifetime_amount_minor = EXCLUDED.lifetime_amount_minor,
    is_available = EXCLUDED.is_available,
    is_active = EXCLUDED.is_active,
    price_guarantee_mode = EXCLUDED.price_guarantee_mode,
    config_version = public.premium_pricing_config.config_version + 1,
    updated_by = v_uid,
    updated_at = now()
  RETURNING * INTO v_row;

  INSERT INTO public.superadmin_audit_logs (admin_id, action, target_table, target_id, details)
  VALUES (
    v_uid,
    'premium_pricing.upsert',
    'premium_pricing_config',
    v_row.id::text,
    jsonb_build_object(
      'countryCode', v_row.country_code,
      'currencyCode', v_row.currency_code,
      'monthlyAmountMinor', v_row.monthly_amount_minor,
      'configVersion', v_row.config_version,
      'isActive', v_row.is_active,
      'isAvailable', v_row.is_available,
      'priceGuaranteeMode', v_row.price_guarantee_mode
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'pricing', jsonb_build_object(
      'id', v_row.id,
      'countryCode', v_row.country_code,
      'countryName', v_row.country_name,
      'regionGroup', v_row.region_group,
      'currencyCode', v_row.currency_code,
      'currencySymbol', v_row.currency_symbol,
      'minorUnitMultiplier', v_row.minor_unit_multiplier,
      'monthlyAmountMinor', v_row.monthly_amount_minor,
      'yearlyAmountMinor', v_row.yearly_amount_minor,
      'lifetimeAmountMinor', v_row.lifetime_amount_minor,
      'isAvailable', v_row.is_available,
      'isActive', v_row.is_active,
      'priceGuaranteeMode', v_row.price_guarantee_mode,
      'configVersion', v_row.config_version,
      'updatedAt', v_row.updated_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_upsert_premium_pricing(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_upsert_premium_pricing(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, BOOLEAN, TEXT) TO authenticated;

-- Enable Supabase Realtime replication safely on premium_pre_registrations (RLS strictly guards row reads)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'premium_pre_registrations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.premium_pre_registrations;
    END IF;
  END IF;
END $$;

COMMIT;
