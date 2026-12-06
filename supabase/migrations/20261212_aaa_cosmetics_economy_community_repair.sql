-- ============================================================================
-- Migration: 20261212_aaa_cosmetics_economy_community_repair.sql
-- Purpose (LIFEQUEST AAA System Repair & Feature Implementation Blueprint):
--   1. Battle Pass Cosmetic Equipment Ownership Guard (rpc_equip_cosmetic)
--   2. Skill Point Economy Rebalance + Gold-backed Skill Point Exchange
--      - Stops infinite SP minting from repeatable activities
--      - One-time grandfather preservation for existing accounts
--      - Atomic Gold -> Skill Point Exchange with economy_config & FOR UPDATE
--   3. Community Posts (image_url, edited_at, is_hidden), Moderation Reports,
--      Official Announcements, & Superadmin Community Management RPCs
-- Rules:
--   - Idempotent, additive, strictly scoped to LIFEQUEST tables.
--   - Preserves all existing player XP, levels, unlocked skills, cosmetics,
--     and NEXORA data.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. ECONOMY CONFIG & GRANDFATHERED SKILL POINT WALLETS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.economy_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.economy_config (key, value)
VALUES (
  'skill_point_exchange',
  '{
    "currency": "GOLD",
    "packs": [
      { "id": "sp_1", "label": "Astral Spark", "spAmount": 1, "goldCost": 150, "bonusTag": null },
      { "id": "sp_3", "label": "Constellation Trio", "spAmount": 3, "goldCost": 420, "bonusTag": "Save 30 Gold" },
      { "id": "sp_5", "label": "Sanctum Bundle", "spAmount": 5, "goldCost": 675, "bonusTag": "Save 75 Gold" }
    ]
  }'::jsonb
)
ON CONFLICT (key) DO UPDATE SET
  value = EXCLUDED.value,
  updated_at = now();

ALTER TABLE public.economy_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated read economy config" ON public.economy_config;
CREATE POLICY "Authenticated read economy config"
  ON public.economy_config
  FOR SELECT TO authenticated
  USING (true);

REVOKE ALL ON public.economy_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.economy_config TO authenticated;

CREATE TABLE IF NOT EXISTS public.player_skill_point_wallets (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  legacy_preserved_sp INTEGER NOT NULL DEFAULT 0 CHECK (legacy_preserved_sp >= 0),
  purchased_sp INTEGER NOT NULL DEFAULT 0 CHECK (purchased_sp >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.player_skill_point_wallets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own skill point wallet" ON public.player_skill_point_wallets;
CREATE POLICY "Users read own skill point wallet"
  ON public.player_skill_point_wallets
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

REVOKE ALL ON public.player_skill_point_wallets FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.player_skill_point_wallets TO authenticated;

-- Extend skill_point_transactions to support 'purchase' and 'legacy_grant' without node_id
ALTER TABLE public.skill_point_transactions
  ALTER COLUMN node_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS gold_spent INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.skill_point_transactions
  DROP CONSTRAINT IF EXISTS skill_point_transactions_tx_type_check;
ALTER TABLE public.skill_point_transactions
  ADD CONSTRAINT skill_point_transactions_tx_type_check
  CHECK (tx_type IN ('unlock', 'upgrade', 'purchase', 'legacy_grant'));

ALTER TABLE public.skill_point_transactions
  DROP CONSTRAINT IF EXISTS skill_point_transactions_delta_check;
ALTER TABLE public.skill_point_transactions
  ADD CONSTRAINT skill_point_transactions_delta_check
  CHECK (delta <> 0);

-- One-time grandfather backfill for existing accounts with prior progression
INSERT INTO public.player_skill_point_wallets (user_id, legacy_preserved_sp, purchased_sp)
SELECT
  p.id AS user_id,
  GREATEST(
    0,
    GREATEST(
      COALESCE(attr.attr_levels, 0)
      + LEAST(120, FLOOR(COALESCE(attr.total_activities, 0) / 2.0)::INTEGER)
      + COALESCE(ms.milestone_count, 0)
      + LEAST(40, FLOOR((COALESCE(q.quest_count, 0) + COALESCE(a.ach_count, 0)) / 2.0)::INTEGER),
      GREATEST(0, COALESCE(cn.spent_sp, 0) - 3)
    )
  ) AS legacy_preserved_sp,
  0 AS purchased_sp
FROM public.profiles p
LEFT JOIN (
  SELECT
    user_id,
    COALESCE(SUM(GREATEST(0, level - 1)), 0)::INTEGER AS attr_levels,
    COALESCE(SUM(GREATEST(0, total_activities)), 0)::INTEGER AS total_activities
  FROM public.player_attribute_progress
  GROUP BY user_id
) attr ON attr.user_id = p.id
LEFT JOIN (
  SELECT user_id, COUNT(*)::INTEGER AS milestone_count
  FROM public.player_skill_milestones
  GROUP BY user_id
) ms ON ms.user_id = p.id
LEFT JOIN (
  SELECT user_id, COUNT(*)::INTEGER AS quest_count
  FROM public.player_quest_progress
  WHERE claimed = true
  GROUP BY user_id
) q ON q.user_id = p.id
LEFT JOIN (
  SELECT user_id, COUNT(*)::INTEGER AS ach_count
  FROM public.player_achievements
  WHERE claimed = true
  GROUP BY user_id
) a ON a.user_id = p.id
LEFT JOIN (
  SELECT user_id, COALESCE(SUM(points_spent), 0)::INTEGER AS spent_sp
  FROM public.player_constellation_nodes
  GROUP BY user_id
) cn ON cn.user_id = p.id
WHERE NOT EXISTS (
  SELECT 1 FROM public.player_skill_point_wallets w WHERE w.user_id = p.id
)
AND (
  COALESCE(attr.total_activities, 0) > 0
  OR COALESCE(attr.attr_levels, 0) > 0
  OR COALESCE(ms.milestone_count, 0) > 0
  OR COALESCE(cn.spent_sp, 0) > 0
);

-- Replace internal_compute_constellation_summary to end repeatable SP minting
-- while preserving 100% of grandfathered legacy SP + Gold-purchased SP.
CREATE OR REPLACE FUNCTION public.internal_compute_constellation_summary(p_uid UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base INTEGER := 3;
  v_legacy INTEGER := 0;
  v_purchased INTEGER := 0;
  v_earned INTEGER := 3;
  v_spent INTEGER := 0;
  v_available INTEGER := 3;
  v_node_levels JSONB := '{}'::jsonb;
  v_txs JSONB := '[]'::jsonb;
BEGIN
  SELECT
    COALESCE(legacy_preserved_sp, 0),
    COALESCE(purchased_sp, 0)
  INTO v_legacy, v_purchased
  FROM public.player_skill_point_wallets
  WHERE user_id = p_uid;

  v_legacy := GREATEST(0, COALESCE(v_legacy, 0));
  v_purchased := GREATEST(0, COALESCE(v_purchased, 0));

  SELECT COALESCE(SUM(points_spent), 0) INTO v_spent
  FROM public.player_constellation_nodes
  WHERE user_id = p_uid;

  v_earned := v_base + v_legacy + v_purchased;
  v_available := GREATEST(0, v_earned - v_spent);

  SELECT COALESCE(jsonb_object_agg(node_id, current_level), '{}'::jsonb)
  INTO v_node_levels
  FROM public.player_constellation_nodes
  WHERE user_id = p_uid AND current_level > 0;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'idempotencyKey', idempotency_key,
        'txType', tx_type,
        'nodeId', node_id,
        'delta', delta,
        'balanceAfter', balance_after,
        'goldSpent', COALESCE(gold_spent, 0),
        'description', description,
        'createdAt', created_at
      ) ORDER BY created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_txs
  FROM (
    SELECT * FROM public.skill_point_transactions
    WHERE user_id = p_uid
    ORDER BY created_at DESC
    LIMIT 30
  ) t;

  RETURN jsonb_build_object(
    'earnedSkillPoints', v_earned,
    'spentSkillPoints', v_spent,
    'availableSkillPoints', v_available,
    'pointSourcesBreakdown', jsonb_build_object(
      'baseAwakening', v_base,
      'attributeLevels', 0,
      'verifiedActivities', 0,
      'activityMastery', 0,
      'milestonesAndQuests', 0,
      'milestones', 0,
      'legacyEarned', v_legacy,
      'purchasedWithGold', v_purchased
    ),
    'nodeLevels', v_node_levels,
    'recentPointTransactions', v_txs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.internal_compute_constellation_summary(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.rpc_get_skill_point_exchange_config()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg JSONB;
BEGIN
  SELECT value INTO v_cfg
  FROM public.economy_config
  WHERE key = 'skill_point_exchange';

  RETURN COALESCE(
    v_cfg,
    '{
      "currency": "GOLD",
      "packs": [
        { "id": "sp_1", "label": "Astral Spark", "spAmount": 1, "goldCost": 150, "bonusTag": null },
        { "id": "sp_3", "label": "Constellation Trio", "spAmount": 3, "goldCost": 420, "bonusTag": "Save 30 Gold" },
        { "id": "sp_5", "label": "Sanctum Bundle", "spAmount": 5, "goldCost": 675, "bonusTag": "Save 75 Gold" }
      ]
    }'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_skill_point_exchange_config() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_get_skill_point_exchange_config() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_purchase_skill_points(
  p_pack_id TEXT,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_pack_id TEXT := btrim(COALESCE(p_pack_id, ''));
  v_idem TEXT := btrim(COALESCE(p_idempotency_key, ''));
  v_cfg JSONB;
  v_pack JSONB;
  v_sp_amount INTEGER;
  v_gold_cost INTEGER;
  v_pack_label TEXT;
  v_prof public.profiles%ROWTYPE;
  v_existing_tx public.skill_point_transactions%ROWTYPE;
  v_new_gold INTEGER;
  v_summary JSONB;
  v_new_avail INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF length(v_idem) < 4 THEN
    RETURN jsonb_build_object('success', false, 'error', 'A valid idempotencyKey is required.');
  END IF;

  v_cfg := public.rpc_get_skill_point_exchange_config();
  SELECT elem INTO v_pack
  FROM jsonb_array_elements(COALESCE(v_cfg->'packs', '[]'::jsonb)) elem
  WHERE elem->>'id' = v_pack_id
  LIMIT 1;

  IF v_pack IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unknown Skill Point Exchange bundle.');
  END IF;

  v_sp_amount := GREATEST(1, (v_pack->>'spAmount')::INTEGER);
  v_gold_cost := GREATEST(1, (v_pack->>'goldCost')::INTEGER);
  v_pack_label := COALESCE(v_pack->>'label', v_pack_id);

  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_prof
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Player profile not found.');
  END IF;

  SELECT * INTO v_existing_tx
  FROM public.skill_point_transactions
  WHERE user_id = v_uid AND idempotency_key = v_idem
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'alreadyProcessed', true,
      'spGranted', GREATEST(0, v_existing_tx.delta),
      'goldSpent', COALESCE(v_existing_tx.gold_spent, v_gold_cost),
      'pack', v_pack,
      'goldBalance', v_prof.gold_balance,
      'state', public.internal_build_skill_tree_state(v_uid)
    );
  END IF;

  IF COALESCE(v_prof.gold_balance, 0) < v_gold_cost THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Insufficient Gold. Need %s Gold, have %s Gold.', v_gold_cost, COALESCE(v_prof.gold_balance, 0))
    );
  END IF;

  v_new_gold := v_prof.gold_balance - v_gold_cost;

  UPDATE public.profiles
  SET gold_balance = v_new_gold, updated_at = now()
  WHERE id = v_uid;

  INSERT INTO public.economy_transactions (
    user_id, currency, delta, balance_after, source_type, source_id, description
  )
  VALUES (
    v_uid,
    'GOLD',
    -v_gold_cost,
    v_new_gold,
    'skill_point_exchange',
    v_pack_id,
    format('Skill Point Exchange: %s (+%s SP)', v_pack_label, v_sp_amount)
  );

  INSERT INTO public.player_skill_point_wallets (user_id, legacy_preserved_sp, purchased_sp, updated_at)
  VALUES (v_uid, 0, v_sp_amount, now())
  ON CONFLICT (user_id) DO UPDATE SET
    purchased_sp = public.player_skill_point_wallets.purchased_sp + EXCLUDED.purchased_sp,
    updated_at = now();

  v_summary := public.internal_compute_constellation_summary(v_uid);
  v_new_avail := GREATEST(0, COALESCE((v_summary->>'availableSkillPoints')::INTEGER, v_sp_amount));

  INSERT INTO public.skill_point_transactions (
    user_id, idempotency_key, tx_type, node_id, delta, balance_after, gold_spent, description
  )
  VALUES (
    v_uid,
    v_idem,
    'purchase',
    NULL,
    v_sp_amount,
    v_new_avail,
    v_gold_cost,
    format('Exchanged %s Gold for +%s Skill Points (%s)', v_gold_cost, v_sp_amount, v_pack_label)
  );

  RETURN jsonb_build_object(
    'success', true,
    'alreadyProcessed', false,
    'spGranted', v_sp_amount,
    'goldSpent', v_gold_cost,
    'pack', v_pack,
    'goldBalance', v_new_gold,
    'state', public.internal_build_skill_tree_state(v_uid)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_purchase_skill_points(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_purchase_skill_points(TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. COSMETIC EQUIP OWNERSHIP VALIDATION RPC
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_equip_cosmetic(
  p_slot TEXT,
  p_cosmetic_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_slot TEXT := btrim(COALESCE(p_slot, ''));
  v_cosmetic_id TEXT := btrim(COALESCE(p_cosmetic_id, ''));
  v_is_starter BOOLEAN := false;
  v_owns BOOLEAN := false;
  v_row public.player_character_appearance%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_slot NOT IN ('hairstyle', 'outfit', 'color', 'frame', 'banner', 'aura') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid cosmetic slot.');
  END IF;

  v_is_starter := v_cosmetic_id IN (
    'hair_warden_crest',
    'outfit_novice_tunic',
    'color_obsidian_gold',
    'frame_bronze_crest',
    'banner_nightfall_keep',
    'aura_none_embers'
  );

  IF v_cosmetic_id <> '' AND NOT v_is_starter THEN
    SELECT EXISTS (
      SELECT 1 FROM public.player_cosmetic_inventory
      WHERE user_id = v_uid AND cosmetic_id = v_cosmetic_id
    ) INTO v_owns;

    IF NOT v_owns THEN
      RETURN jsonb_build_object('success', false, 'code', 403, 'error', 'You do not own this cosmetic item.');
    END IF;
  END IF;

  INSERT INTO public.player_character_appearance (user_id)
  VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  IF v_slot = 'hairstyle' THEN
    UPDATE public.player_character_appearance SET hairstyle_id = NULLIF(v_cosmetic_id, ''), updated_at = now() WHERE user_id = v_uid RETURNING * INTO v_row;
  ELSIF v_slot = 'outfit' THEN
    UPDATE public.player_character_appearance SET outfit_id = NULLIF(v_cosmetic_id, ''), updated_at = now() WHERE user_id = v_uid RETURNING * INTO v_row;
  ELSIF v_slot = 'color' THEN
    UPDATE public.player_character_appearance SET color_id = NULLIF(v_cosmetic_id, ''), updated_at = now() WHERE user_id = v_uid RETURNING * INTO v_row;
  ELSIF v_slot = 'frame' THEN
    UPDATE public.player_character_appearance SET frame_id = NULLIF(v_cosmetic_id, ''), updated_at = now() WHERE user_id = v_uid RETURNING * INTO v_row;
  ELSIF v_slot = 'banner' THEN
    UPDATE public.player_character_appearance SET banner_id = NULLIF(v_cosmetic_id, ''), updated_at = now() WHERE user_id = v_uid RETURNING * INTO v_row;
  ELSIF v_slot = 'aura' THEN
    UPDATE public.player_character_appearance SET aura_id = NULLIF(v_cosmetic_id, ''), updated_at = now() WHERE user_id = v_uid RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object('success', true, 'appearance', to_jsonb(v_row));
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_equip_cosmetic(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_equip_cosmetic(TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. COMMUNITY POSTS, MODERATION REPORTS & OFFICIAL ANNOUNCEMENTS
-- ----------------------------------------------------------------------------

ALTER TABLE public.activity_feed_posts
  ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS hidden_reason TEXT DEFAULT NULL;

ALTER TABLE public.activity_feed_posts
  DROP CONSTRAINT IF EXISTS activity_feed_posts_category_check;
ALTER TABLE public.activity_feed_posts
  ADD CONSTRAINT activity_feed_posts_category_check
  CHECK (category IN ('workout', 'record', 'achievement', 'competition', 'milestone', 'level_up', 'community_post'));

DROP POLICY IF EXISTS "Feed posts visible respecting privacy and blocks" ON public.activity_feed_posts;
CREATE POLICY "Feed posts visible respecting privacy and blocks"
  ON public.activity_feed_posts FOR SELECT TO authenticated
  USING (
    (is_hidden = false OR author_id = auth.uid() OR public.is_super_admin())
    AND NOT EXISTS (
      SELECT 1 FROM public.user_blocks b
      WHERE (b.blocker_id = auth.uid() AND b.blocked_id = author_id)
         OR (b.blocker_id = author_id AND b.blocked_id = auth.uid())
    )
    AND (
      author_id = auth.uid()
      OR public.is_super_admin()
      OR privacy_scope = 'everyone'
      OR (
        privacy_scope = 'friends'
        AND EXISTS (
          SELECT 1 FROM public.friendships f
          WHERE f.status = 'accepted'
            AND ((f.requester_id = auth.uid() AND f.addressee_id = author_id)
              OR (f.addressee_id = auth.uid() AND f.requester_id = author_id))
        )
      )
    )
  );

DROP POLICY IF EXISTS "Authors update own feed posts" ON public.activity_feed_posts;
CREATE POLICY "Authors update own feed posts"
  ON public.activity_feed_posts FOR UPDATE TO authenticated
  USING (auth.uid() = author_id OR public.is_super_admin())
  WITH CHECK (auth.uid() = author_id OR public.is_super_admin());

CREATE TABLE IF NOT EXISTS public.community_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id TEXT NOT NULL REFERENCES public.activity_feed_posts(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 400),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dismissed', 'resolved_hidden', 'resolved_deleted')),
  resolution_note TEXT,
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (post_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_community_reports_status_created
  ON public.community_reports(status, created_at DESC);

ALTER TABLE public.community_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own community reports" ON public.community_reports;
CREATE POLICY "Users read own community reports"
  ON public.community_reports FOR SELECT TO authenticated
  USING (auth.uid() = reporter_id OR public.is_super_admin());

DROP POLICY IF EXISTS "Users insert own community reports" ON public.community_reports;
CREATE POLICY "Users insert own community reports"
  ON public.community_reports FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reporter_id AND status = 'pending');

DROP POLICY IF EXISTS "Superadmin updates community reports" ON public.community_reports;
CREATE POLICY "Superadmin updates community reports"
  ON public.community_reports FOR UPDATE TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE TABLE IF NOT EXISTS public.official_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 2 AND 4000),
  category TEXT NOT NULL CHECK (category IN (
    'Official News',
    'Game Updates',
    'Events',
    'Maintenance',
    'Important Notices',
    'Emergency Announcements'
  )),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high', 'critical', 'emergency')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'published', 'archived', 'expired')),
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  notify_players BOOLEAN NOT NULL DEFAULT false,
  scheduled_at TIMESTAMPTZ DEFAULT NULL,
  published_at TIMESTAMPTZ DEFAULT NULL,
  expires_at TIMESTAMPTZ DEFAULT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_official_announcements_active
  ON public.official_announcements(status, is_pinned DESC, priority, published_at DESC);

ALTER TABLE public.official_announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read published announcements" ON public.official_announcements;
CREATE POLICY "Authenticated read published announcements"
  ON public.official_announcements FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (
      status IN ('published', 'scheduled')
      AND (scheduled_at IS NULL OR scheduled_at <= now())
      AND (expires_at IS NULL OR expires_at > now())
    )
  );

DROP POLICY IF EXISTS "Superadmin manages announcements" ON public.official_announcements;
CREATE POLICY "Superadmin manages announcements"
  ON public.official_announcements FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE OR REPLACE FUNCTION public.rpc_report_community_post(
  p_post_id TEXT,
  p_reason TEXT,
  p_details TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.community_reports%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.community_reports (post_id, reporter_id, reason, details, status)
  VALUES (
    btrim(p_post_id),
    v_uid,
    left(btrim(COALESCE(p_reason, 'Inappropriate content')), 400),
    NULLIF(left(btrim(COALESCE(p_details, '')), 1000), ''),
    'pending'
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('success', true, 'report', to_jsonb(v_row));
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('success', false, 'error', 'You have already reported this post.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_report_community_post(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_report_community_post(TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_list_active_announcements()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows JSONB := '[]'::jsonb;
BEGIN
  UPDATE public.official_announcements
  SET status = 'published', published_at = COALESCE(published_at, now()), updated_at = now()
  WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= now();

  UPDATE public.official_announcements
  SET status = 'expired', updated_at = now()
  WHERE status = 'published' AND expires_at IS NOT NULL AND expires_at <= now();

  SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.is_pinned DESC,
    CASE a.priority
      WHEN 'emergency' THEN 4
      WHEN 'critical' THEN 3
      WHEN 'high' THEN 2
      ELSE 1
    END DESC,
    COALESCE(a.published_at, a.created_at) DESC), '[]'::jsonb)
  INTO v_rows
  FROM public.official_announcements a
  WHERE a.status = 'published'
    AND (a.expires_at IS NULL OR a.expires_at > now());

  RETURN jsonb_build_object('announcements', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_list_active_announcements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_list_active_announcements() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_get_community_overview()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_posts_total INTEGER := 0;
  v_active_announcements INTEGER := 0;
  v_pending_reports INTEGER := 0;
  v_hidden_posts INTEGER := 0;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_posts_total FROM public.activity_feed_posts WHERE is_hidden = false;
  SELECT COUNT(*) INTO v_hidden_posts FROM public.activity_feed_posts WHERE is_hidden = true;
  SELECT COUNT(*) INTO v_active_announcements
  FROM public.official_announcements
  WHERE status = 'published' AND (expires_at IS NULL OR expires_at > now());
  SELECT COUNT(*) INTO v_pending_reports FROM public.community_reports WHERE status = 'pending';

  RETURN jsonb_build_object(
    'totalPosts', v_posts_total,
    'hiddenPosts', v_hidden_posts,
    'activeAnnouncements', v_active_announcements,
    'pendingReports', v_pending_reports
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_get_community_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_get_community_overview() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_list_community_reports(
  p_status TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'postId', r.post_id,
      'reporterId', r.reporter_id,
      'reason', r.reason,
      'details', r.details,
      'status', r.status,
      'resolutionNote', r.resolution_note,
      'resolvedAt', r.resolved_at,
      'createdAt', r.created_at,
      'postTitle', p.title,
      'postSummary', p.summary,
      'postAuthorUsername', p.author_username,
      'postIsHidden', p.is_hidden
    ) ORDER BY r.created_at DESC
  ), '[]'::jsonb)
  INTO v_rows
  FROM public.community_reports r
  LEFT JOIN public.activity_feed_posts p ON p.id = r.post_id
  WHERE p_status IS NULL OR btrim(p_status) = '' OR r.status = btrim(p_status);

  RETURN jsonb_build_object('reports', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_list_community_reports(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_list_community_reports(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_resolve_community_report(
  p_report_id UUID,
  p_action TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_action TEXT := btrim(COALESCE(p_action, ''));
  v_rep public.community_reports%ROWTYPE;
  v_new_status TEXT;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required' USING ERRCODE = '42501';
  END IF;

  IF v_action NOT IN ('dismiss', 'hide_post', 'delete_post') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid moderation action.');
  END IF;

  SELECT * INTO v_rep FROM public.community_reports WHERE id = p_report_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Report not found.');
  END IF;

  IF v_action = 'dismiss' THEN
    v_new_status := 'dismissed';
  ELSIF v_action = 'hide_post' THEN
    v_new_status := 'resolved_hidden';
    UPDATE public.activity_feed_posts
    SET is_hidden = true, hidden_reason = COALESCE(NULLIF(btrim(p_note), ''), v_rep.reason)
    WHERE id = v_rep.post_id;
  ELSIF v_action = 'delete_post' THEN
    v_new_status := 'resolved_deleted';
  END IF;

  UPDATE public.community_reports
  SET
    status = v_new_status,
    resolution_note = NULLIF(btrim(COALESCE(p_note, '')), ''),
    resolved_by = v_uid,
    resolved_at = now()
  WHERE id = p_report_id
  RETURNING * INTO v_rep;

  IF v_action = 'delete_post' THEN
    DELETE FROM public.activity_feed_posts WHERE id = v_rep.post_id;
  END IF;

  INSERT INTO public.superadmin_audit_logs (admin_id, action, target_table, target_id, details)
  VALUES (
    v_uid,
    'community_report_' || v_action,
    'community_reports',
    p_report_id::text,
    jsonb_build_object('postId', v_rep.post_id, 'status', v_new_status, 'note', p_note)
  );

  RETURN jsonb_build_object('success', true, 'status', v_new_status);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_resolve_community_report(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_resolve_community_report(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_list_announcements()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.official_announcements
  SET status = 'published', published_at = COALESCE(published_at, now()), updated_at = now()
  WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= now();

  UPDATE public.official_announcements
  SET status = 'expired', updated_at = now()
  WHERE status = 'published' AND expires_at IS NOT NULL AND expires_at <= now();

  SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.is_pinned DESC, a.created_at DESC), '[]'::jsonb)
  INTO v_rows
  FROM public.official_announcements a;

  RETURN jsonb_build_object('announcements', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_list_announcements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_list_announcements() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_upsert_announcement(
  p_id UUID DEFAULT NULL,
  p_title TEXT DEFAULT '',
  p_body TEXT DEFAULT '',
  p_category TEXT DEFAULT 'Official News',
  p_priority TEXT DEFAULT 'normal',
  p_status TEXT DEFAULT 'draft',
  p_is_pinned BOOLEAN DEFAULT false,
  p_notify_players BOOLEAN DEFAULT false,
  p_scheduled_at TIMESTAMPTZ DEFAULT NULL,
  p_expires_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.official_announcements%ROWTYPE;
  v_pub_at TIMESTAMPTZ := CASE WHEN p_status = 'published' THEN now() ELSE NULL END;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required' USING ERRCODE = '42501';
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.official_announcements (
      title, body, category, priority, status, is_pinned, notify_players,
      scheduled_at, published_at, expires_at, created_by
    )
    VALUES (
      btrim(p_title), btrim(p_body), p_category, p_priority, p_status,
      COALESCE(p_is_pinned, false), COALESCE(p_notify_players, false),
      p_scheduled_at, v_pub_at, p_expires_at, v_uid
    )
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.official_announcements
    SET
      title = btrim(p_title),
      body = btrim(p_body),
      category = p_category,
      priority = p_priority,
      status = p_status,
      is_pinned = COALESCE(p_is_pinned, false),
      notify_players = COALESCE(p_notify_players, false),
      scheduled_at = p_scheduled_at,
      published_at = CASE WHEN p_status = 'published' THEN COALESCE(published_at, now()) ELSE published_at END,
      expires_at = p_expires_at,
      updated_at = now()
    WHERE id = p_id
    RETURNING * INTO v_row;
  END IF;

  INSERT INTO public.superadmin_audit_logs (admin_id, action, target_table, target_id, details)
  VALUES (
    v_uid,
    CASE WHEN p_id IS NULL THEN 'announcement_created' ELSE 'announcement_updated' END,
    'official_announcements',
    v_row.id::text,
    jsonb_build_object('title', v_row.title, 'status', v_row.status, 'priority', v_row.priority, 'isPinned', v_row.is_pinned)
  );

  RETURN jsonb_build_object('success', true, 'announcement', to_jsonb(v_row));
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_upsert_announcement(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_upsert_announcement(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_delete_announcement(
  p_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super_admin role required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.official_announcements WHERE id = p_id;

  INSERT INTO public.superadmin_audit_logs (admin_id, action, target_table, target_id, details)
  VALUES (v_uid, 'announcement_deleted', 'official_announcements', p_id::text, '{}'::jsonb);

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_superadmin_delete_announcement(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_superadmin_delete_announcement(UUID) TO authenticated;

COMMIT;
