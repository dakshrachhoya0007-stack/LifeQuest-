-- ============================================================================
-- LIFEQUEST UI, PROFILE, ECONOMY & BATTLE REWORK MIGRATION (2026-12-17)
-- 1. Supabase Storage bucket `avatars` + user-scoped RLS (PNG/JPEG/WebP <= 2MB)
-- 2. Premium Character Entitlement (`is_premium`, `grandfathered_heroes`, RPCs)
-- 3. Purchasable Store Animation Effects (`player_animation_effects` + atomic Gold RPCs)
-- 4. Hardened `guard_profiles_admin_columns()` protecting `is_premium` & hero columns
-- Strictly additive & idempotent. Preserves all existing players, currency & records.
-- ============================================================================

-- 1. Extend public.profiles additively
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_premium boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS premium_tier text,
  ADD COLUMN IF NOT EXISTS equipped_animations jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS grandfathered_heroes text[] NOT NULL DEFAULT ARRAY[]::text[];

-- Grandfather all pre-existing onboarded players' already-selected character presets
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    UPDATE public.profiles
    SET grandfathered_heroes = ARRAY(
      SELECT DISTINCT x
      FROM unnest(COALESCE(grandfathered_heroes, ARRAY[]::text[]) || ARRAY[selected_hero_id]) AS x
      WHERE x IS NOT NULL AND x <> ''
    )
    WHERE selected_hero_id IS NOT NULL
      AND selected_hero_id <> ''
      AND NOT (selected_hero_id = ANY(COALESCE(grandfathered_heroes, ARRAY[]::text[])));
  END IF;
END $$;

-- 2. Harden guard_profiles_admin_columns() so non-admin clients cannot tamper with
--    role, is_admin, competitive_suspended, is_premium, grandfathered_heroes, or hero columns
CREATE OR REPLACE FUNCTION public.guard_profiles_admin_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_super_admin()
     OR auth.role() = 'service_role'
     OR current_setting('app.trusted_rpc', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.role := OLD.role;
    NEW.is_admin := OLD.is_admin;
    NEW.account_status := OLD.account_status;
    NEW.moderation_note := OLD.moderation_note;
    NEW.competitive_suspended := OLD.competitive_suspended;
    NEW.competitive_suspended_reason := OLD.competitive_suspended_reason;
    NEW.competitive_suspended_until := OLD.competitive_suspended_until;
    NEW.is_premium := OLD.is_premium;
    NEW.premium_tier := OLD.premium_tier;
    NEW.grandfathered_heroes := OLD.grandfathered_heroes;
    NEW.selected_hero_id := OLD.selected_hero_id;
    NEW.hero_locked := OLD.hero_locked;
    NEW.hero_selected_at := OLD.hero_selected_at;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.role := 'player';
    NEW.is_admin := false;
    NEW.account_status := 'active';
    NEW.moderation_note := NULL;
    NEW.competitive_suspended := false;
    NEW.competitive_suspended_reason := NULL;
    NEW.competitive_suspended_until := NULL;
    NEW.is_premium := false;
    NEW.premium_tier := NULL;
    NEW.grandfathered_heroes := ARRAY[]::text[];
  END IF;
  RETURN NEW;
END;
$$;

-- 3. Supabase Storage `avatars` Bucket + Strictly Owner-Scoped RLS Policies
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read access for player avatars" ON storage.objects;
CREATE POLICY "Public read access for player avatars"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Authenticated users upload own avatar" ON storage.objects;
CREATE POLICY "Authenticated users upload own avatar"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Authenticated users update own avatar" ON storage.objects;
CREATE POLICY "Authenticated users update own avatar"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Authenticated users delete own avatar" ON storage.objects;
CREATE POLICY "Authenticated users delete own avatar"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Owner-only RPC for setting or clearing custom avatar_url safely
CREATE OR REPLACE FUNCTION public.rpc_set_profile_avatar(p_avatar_url text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean text := NULLIF(trim(COALESCE(p_avatar_url, '')), '');
  v_prof public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_clean IS NOT NULL THEN
    IF length(v_clean) > 1000 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Avatar URL exceeds maximum length.');
    END IF;
    IF NOT (
      v_clean ~* '^https://[^/]+/storage/v1/object/public/avatars/' || v_uid::text || '/'
      OR v_clean ~* '^/api/uploads/avatars/[a-zA-Z0-9._-]+$'
    ) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Avatar URL must reference your owned avatar upload.');
    END IF;
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);

  UPDATE public.profiles
  SET avatar_url = v_clean,
      updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found.');
  END IF;

  RETURN jsonb_build_object('success', true, 'avatarUrl', v_prof.avatar_url);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_set_profile_avatar(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_set_profile_avatar(text) TO authenticated;

-- 4. Purchasable Store Animation Effects (Cosmetic-only, paid with Gold)
CREATE TABLE IF NOT EXISTS public.player_animation_effects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  effect_id text NOT NULL,
  slot text NOT NULL CHECK (
    slot IN (
      'character_entrance',
      'victory',
      'level_up',
      'profile_showcase',
      'match_victory',
      'xp_gain',
      'defeat_effect'
    )
  ),
  price_gold_paid integer NOT NULL CHECK (price_gold_paid > 0),
  purchased_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, effect_id)
);

CREATE INDEX IF NOT EXISTS idx_player_animation_effects_user
  ON public.player_animation_effects (user_id, purchased_at DESC);

ALTER TABLE public.player_animation_effects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Players view own animation effects" ON public.player_animation_effects;
CREATE POLICY "Players view own animation effects"
  ON public.player_animation_effects
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.player_animation_effects FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.rpc_purchase_animation_effect(
  p_effect_id text,
  p_price_gold integer,
  p_slot text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_effect_id text := trim(COALESCE(p_effect_id, ''));
  v_slot text := trim(COALESCE(p_slot, ''));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_effect_id = '' OR p_price_gold IS NULL OR p_price_gold <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid animation purchase parameters.');
  END IF;

  IF v_slot NOT IN (
    'character_entrance',
    'victory',
    'level_up',
    'profile_showcase',
    'match_victory',
    'xp_gain',
    'defeat_effect'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid animation slot.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.player_animation_effects
    WHERE user_id = v_uid AND effect_id = v_effect_id
  ) THEN
    RETURN jsonb_build_object('success', false, 'duplicate', true, 'error', 'Animation effect already owned.');
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found.');
  END IF;

  IF COALESCE(v_prof.gold, 0) < p_price_gold THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Insufficient Gold (%s/%s).', COALESCE(v_prof.gold, 0), p_price_gold)
    );
  END IF;

  UPDATE public.profiles
  SET gold = COALESCE(gold, 0) - p_price_gold,
      updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  INSERT INTO public.player_animation_effects (user_id, effect_id, slot, price_gold_paid)
  VALUES (v_uid, v_effect_id, v_slot, p_price_gold);

  RETURN jsonb_build_object(
    'success', true,
    'effectId', v_effect_id,
    'slot', v_slot,
    'goldBalance', v_prof.gold
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_purchase_animation_effect(text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_purchase_animation_effect(text, integer, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_equip_animation_effect(
  p_slot text,
  p_effect_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_slot text := trim(COALESCE(p_slot, ''));
  v_effect_id text := NULLIF(trim(COALESCE(p_effect_id, '')), '');
  v_equipped jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_slot NOT IN (
    'character_entrance',
    'victory',
    'level_up',
    'profile_showcase',
    'match_victory',
    'xp_gain',
    'defeat_effect'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid animation slot.');
  END IF;

  IF v_effect_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.player_animation_effects
      WHERE user_id = v_uid AND effect_id = v_effect_id AND slot = v_slot
    ) THEN
      RETURN jsonb_build_object('success', false, 'error', 'You do not own a compatible effect for this slot.');
    END IF;
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);

  UPDATE public.profiles
  SET equipped_animations = COALESCE(equipped_animations, '{}'::jsonb) ||
      CASE
        WHEN v_effect_id IS NULL THEN jsonb_build_object(v_slot, NULL)
        ELSE jsonb_build_object(v_slot, v_effect_id)
      END,
      updated_at = now()
  WHERE id = v_uid
  RETURNING equipped_animations INTO v_equipped;

  RETURN jsonb_build_object('success', true, 'equippedAnimations', COALESCE(v_equipped, '{}'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_equip_animation_effect(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_equip_animation_effect(text, text) TO authenticated;

-- 5. Premium 3D Character Entitlement + Grandfathering RPCs
--    Free characters: fallen_knight, shadowblade
--    Premium characters: arcane_mage, ranger, paladin
CREATE OR REPLACE FUNCTION public.rpc_select_playable_hero(p_hero_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_is_premium_hero boolean;
  v_has_premium boolean := false;
  v_is_grandfathered boolean := false;
  v_mapped_class text;
  v_sub_active boolean := false;
  v_converted_active boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_hero_id IS NULL OR p_hero_id NOT IN ('fallen_knight', 'shadowblade', 'arcane_mage', 'ranger', 'paladin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid character preset.');
  END IF;

  PERFORM set_config('app.trusted_rpc', 'true', true);

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found.');
  END IF;

  v_is_premium_hero := p_hero_id IN ('arcane_mage', 'ranger', 'paladin');
  v_is_grandfathered :=
    COALESCE(v_prof.selected_hero_id = p_hero_id, false)
    OR (p_hero_id = ANY(COALESCE(v_prof.grandfathered_heroes, ARRAY[]::text[])));

  IF to_regclass('public.premium_subscriptions') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.premium_subscriptions ps
      WHERE ps.user_id = v_uid AND ps.status = 'active'
    ) INTO v_sub_active;
  END IF;

  IF to_regclass('public.premium_pre_registrations') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.premium_pre_registrations pr
      WHERE pr.user_id = v_uid AND pr.status = 'converted_to_paid'
    ) INTO v_converted_active;
  END IF;

  v_has_premium := COALESCE(v_prof.is_premium, false) OR v_sub_active OR v_converted_active;

  IF v_is_premium_hero AND NOT v_has_premium AND NOT v_is_grandfathered THEN
    RETURN jsonb_build_object(
      'success', false,
      'premiumRequired', true,
      'selectedHeroId', COALESCE(v_prof.selected_hero_id, 'fallen_knight'),
      'error', 'This 3D character is exclusive to LIFEQUEST Premium members.'
    );
  END IF;

  v_mapped_class := CASE p_hero_id
    WHEN 'fallen_knight' THEN 'Warrior'
    WHEN 'shadowblade' THEN 'Ranger'
    WHEN 'arcane_mage' THEN 'Mage'
    WHEN 'ranger' THEN 'Ranger'
    WHEN 'paladin' THEN 'Guardian'
    ELSE 'Warrior'
  END;

  UPDATE public.profiles
  SET
    selected_hero_id = p_hero_id,
    hero_locked = true,
    hero_selected_at = COALESCE(hero_selected_at, now()),
    character_class = v_mapped_class,
    grandfathered_heroes = ARRAY(
      SELECT DISTINCT x
      FROM unnest(COALESCE(grandfathered_heroes, ARRAY[]::text[]) || ARRAY[p_hero_id]) AS x
      WHERE x IS NOT NULL AND x <> ''
    ),
    updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  IF to_regclass('public.game_states') IS NOT NULL THEN
    INSERT INTO public.game_states (user_id, client_preferences)
    VALUES (
      v_uid,
      jsonb_build_object(
        'selectedHeroId', p_hero_id,
        'heroLocked', true,
        'heroSelectionPending', false
      )
    )
    ON CONFLICT (user_id) DO UPDATE SET
      client_preferences = COALESCE(public.game_states.client_preferences, '{}'::jsonb) || jsonb_build_object(
        'selectedHeroId', p_hero_id,
        'heroLocked', true,
        'heroSelectionPending', false
      ),
      state_version = public.game_states.state_version + 1,
      updated_at = now();
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'selectedHeroId', p_hero_id,
    'heroLocked', true,
    'heroSelectedAt', v_prof.hero_selected_at,
    'characterClass', v_mapped_class,
    'isPremium', v_has_premium,
    'profile', to_jsonb(v_prof)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_select_playable_hero(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_select_playable_hero(text) TO authenticated;

-- Update rpc_lock_hero_selection to respect the same Premium & grandfathering checks
CREATE OR REPLACE FUNCTION public.rpc_lock_hero_selection(p_hero_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN public.rpc_select_playable_hero(p_hero_id);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_lock_hero_selection(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_lock_hero_selection(text) TO authenticated;

-- 6. Safe custom-uploaded avatar propagation (preserves OAuth photo stripping while exposing uploaded avatars)
CREATE OR REPLACE FUNCTION public.is_safe_custom_avatar_url(p_url text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN NULLIF(trim(COALESCE(p_url, '')), '') IS NULL THEN NULL
    WHEN p_url ~* '^/api/uploads/avatars/[a-zA-Z0-9._-]+$' THEN p_url
    WHEN p_url ~* '^https://[^/]+/storage/v1/object/public/avatars/' THEN p_url
    ELSE NULL
  END;
$$;

DROP FUNCTION IF EXISTS public.rpc_get_leaderboard(TEXT, INTEGER, INTEGER);
CREATE OR REPLACE FUNCTION public.rpc_get_leaderboard(
  p_scope TEXT DEFAULT 'global',
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  username TEXT,
  avatar_url TEXT,
  character_class TEXT,
  level INTEGER,
  aether_rank TEXT,
  streak INTEGER,
  score BIGINT,
  is_current_user BOOLEAN,
  legend_title TEXT,
  legend_style TEXT,
  legend_emblem TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_scope TEXT := lower(COALESCE(p_scope, 'global'));
  v_my_guild_id TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT guild_id INTO v_my_guild_id FROM public.guild_members WHERE guild_members.user_id = v_uid LIMIT 1;

  RETURN QUERY
  WITH friend_ids AS (
    SELECT v_uid AS fid
    UNION
    SELECT CASE WHEN f.requester_id = v_uid THEN f.addressee_id ELSE f.requester_id END AS fid
    FROM public.friendships f
    WHERE f.status = 'accepted' AND (f.requester_id = v_uid OR f.addressee_id = v_uid)
  ),
  window_xp AS (
    SELECT
      et.user_id,
      COALESCE(SUM(et.delta), 0)::BIGINT AS earned_xp
    FROM public.economy_transactions et
    WHERE et.currency = 'PLAYER_XP'
      AND et.delta > 0
      AND (
        (v_scope = 'weekly' AND et.created_at >= date_trunc('week', now() AT TIME ZONE 'UTC'))
        OR (v_scope = 'monthly' AND et.created_at >= date_trunc('month', now() AT TIME ZONE 'UTC'))
      )
    GROUP BY et.user_id
  ),
  filtered AS (
    SELECT
      p.id,
      p.username,
      public.is_safe_custom_avatar_url(p.avatar_url) AS safe_avatar,
      p.character_class,
      p.level,
      p.aether_rank,
      p.current_streak,
      p.equipped_legend_title,
      p.equipped_legend_style,
      p.equipped_legend_emblem,
      CASE
        WHEN v_scope IN ('weekly', 'monthly') THEN COALESCE(wx.earned_xp, 0)
        ELSE (p.total_xp + p.current_streak * 25)::BIGINT
      END AS computed_score
    FROM public.profiles p
    LEFT JOIN window_xp wx ON wx.user_id = p.id
    WHERE (p.leaderboard_visible = true OR p.id = v_uid)
      AND (COALESCE(p.profile_visibility, 'public') <> 'private' OR p.id = v_uid)
      AND NOT EXISTS (
        SELECT 1 FROM public.user_blocks ub
        WHERE (ub.blocker_id = v_uid AND ub.blocked_id = p.id)
           OR (ub.blocker_id = p.id AND ub.blocked_id = v_uid)
      )
      AND (
        v_scope IN ('global', 'weekly', 'monthly')
        OR (v_scope = 'friends' AND EXISTS (SELECT 1 FROM friend_ids fi WHERE fi.fid = p.id))
        OR (v_scope = 'guild' AND v_my_guild_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.guild_members gm WHERE gm.guild_id = v_my_guild_id AND gm.user_id = p.id
        ))
      )
  )
  SELECT
    ROW_NUMBER() OVER (ORDER BY f.computed_score DESC, f.level DESC, f.current_streak DESC, f.username ASC) AS rank,
    f.id AS user_id,
    f.username,
    f.safe_avatar AS avatar_url,
    f.character_class,
    f.level,
    f.aether_rank,
    f.current_streak AS streak,
    f.computed_score AS score,
    (f.id = v_uid) AS is_current_user,
    f.equipped_legend_title AS legend_title,
    f.equipped_legend_style AS legend_style,
    f.equipped_legend_emblem AS legend_emblem
  FROM filtered f
  ORDER BY rank ASC
  LIMIT LEAST(100, GREATEST(1, COALESCE(p_limit, 50)))
  OFFSET GREATEST(0, COALESCE(p_offset, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_leaderboard(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_get_leaderboard(TEXT, INTEGER, INTEGER) TO authenticated;

DROP FUNCTION IF EXISTS public.rpc_search_champions(TEXT, INTEGER, INTEGER);
CREATE OR REPLACE FUNCTION public.rpc_search_champions(
  p_query TEXT DEFAULT '',
  p_limit INTEGER DEFAULT 40,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  username TEXT,
  avatar_url TEXT,
  character_class TEXT,
  level INTEGER,
  aether_rank TEXT,
  current_streak INTEGER,
  bio TEXT,
  profile_visibility TEXT,
  relationship_status TEXT,
  friendship_id UUID,
  guild_id TEXT,
  guild_name TEXT,
  guild_tag TEXT,
  achievement_count BIGINT,
  legend_title TEXT,
  legend_style TEXT,
  legend_emblem TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_q TEXT := '%' || lower(trim(COALESCE(p_query, ''))) || '%';
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  RETURN QUERY
  SELECT
    p.id,
    p.username,
    public.is_safe_custom_avatar_url(p.avatar_url) AS avatar_url,
    p.character_class,
    p.level,
    p.aether_rank,
    p.current_streak,
    COALESCE(p.bio, '') AS bio,
    COALESCE(p.profile_visibility, 'public') AS profile_visibility,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM public.user_blocks ub
        WHERE (ub.blocker_id = v_uid AND ub.blocked_id = p.id)
           OR (ub.blocker_id = p.id AND ub.blocked_id = v_uid)
      ) THEN 'blocked'
      WHEN f.status = 'accepted' THEN 'friends'
      WHEN f.status = 'pending' AND f.requester_id = v_uid THEN 'request_sent'
      WHEN f.status = 'pending' AND f.addressee_id = v_uid THEN 'request_received'
      ELSE 'none'
    END AS relationship_status,
    f.id AS friendship_id,
    g.id AS guild_id,
    g.name AS guild_name,
    g.tag AS guild_tag,
    (
      SELECT COUNT(*) FROM public.player_achievements pa
      WHERE pa.user_id = p.id AND pa.unlocked = true
    ) AS achievement_count,
    p.equipped_legend_title AS legend_title,
    p.equipped_legend_style AS legend_style,
    p.equipped_legend_emblem AS legend_emblem
  FROM public.profiles p
  LEFT JOIN public.friendships f
    ON ((f.requester_id = v_uid AND f.addressee_id = p.id)
     OR (f.addressee_id = v_uid AND f.requester_id = p.id))
  LEFT JOIN public.guild_members gm ON gm.user_id = p.id
  LEFT JOIN public.guilds g ON g.id = gm.guild_id
  WHERE p.id <> v_uid
    AND COALESCE(p.profile_visibility, 'public') <> 'private'
    AND (p.leaderboard_visible = true OR f.status = 'accepted')
    AND NOT EXISTS (
      SELECT 1 FROM public.user_blocks ub
      WHERE (ub.blocker_id = v_uid AND ub.blocked_id = p.id)
         OR (ub.blocker_id = p.id AND ub.blocked_id = v_uid)
    )
    AND (
      v_q = '%%'
      OR lower(p.username) LIKE v_q
      OR lower(COALESCE(p.character_name, '')) LIKE v_q
      OR lower(p.character_class) LIKE v_q
    )
  ORDER BY
    CASE WHEN f.status = 'accepted' THEN 0 WHEN f.status = 'pending' THEN 1 ELSE 2 END ASC,
    p.level DESC,
    p.total_xp DESC,
    p.username ASC
  LIMIT LEAST(60, GREATEST(1, COALESCE(p_limit, 40)))
  OFFSET GREATEST(0, COALESCE(p_offset, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_search_champions(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_search_champions(TEXT, INTEGER, INTEGER) TO authenticated;

DROP FUNCTION IF EXISTS public.rpc_get_champion_profiles(UUID[]);
CREATE OR REPLACE FUNCTION public.rpc_get_champion_profiles(p_user_ids UUID[])
RETURNS TABLE (
  id UUID,
  username TEXT,
  avatar_url TEXT,
  character_class TEXT,
  level INTEGER,
  aether_rank TEXT,
  current_streak INTEGER,
  legend_title TEXT,
  legend_style TEXT,
  legend_emblem TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  RETURN QUERY
  SELECT
    p.id,
    p.username,
    public.is_safe_custom_avatar_url(p.avatar_url) AS avatar_url,
    p.character_class,
    p.level,
    p.aether_rank,
    p.current_streak,
    p.equipped_legend_title AS legend_title,
    p.equipped_legend_style AS legend_style,
    p.equipped_legend_emblem AS legend_emblem
  FROM public.profiles p
  WHERE p.id = ANY(COALESCE(p_user_ids, ARRAY[]::UUID[]))
    AND (
      p.id = v_uid
      OR p.leaderboard_visible = true
      OR EXISTS (
        SELECT 1 FROM public.friendships f
        WHERE (f.requester_id = v_uid AND f.addressee_id = p.id)
           OR (f.addressee_id = v_uid AND f.requester_id = p.id)
      )
      OR EXISTS (
        SELECT 1 FROM public.guild_members gm1
        JOIN public.guild_members gm2 ON gm1.guild_id = gm2.guild_id
        WHERE gm1.user_id = v_uid AND gm2.user_id = p.id
      )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_champion_profiles(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_get_champion_profiles(UUID[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_get_guild_details(p_guild_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_guild public.guilds%ROWTYPE;
  v_my_role TEXT;
  v_members JSONB;
  v_challenges JSONB;
  v_requests JSONB := '[]'::jsonb;
  v_invites JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT * INTO v_guild FROM public.guilds WHERE id = p_guild_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Guild not found.');
  END IF;

  SELECT role INTO v_my_role FROM public.guild_members WHERE guild_id = p_guild_id AND user_id = v_uid;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'userId', p.id,
    'username', p.username,
    'avatarUrl', public.is_safe_custom_avatar_url(p.avatar_url),
    'characterClass', p.character_class,
    'level', p.level,
    'aetherRank', p.aether_rank,
    'legendTitle', p.equipped_legend_title,
    'legendTitleStyle', p.equipped_legend_style,
    'legendEmblem', p.equipped_legend_emblem,
    'role', gm.role,
    'weeklyContribution', gm.weekly_contribution,
    'joinedAt', gm.joined_at
  ) ORDER BY
    CASE gm.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END ASC,
    gm.weekly_contribution DESC,
    gm.joined_at ASC
  ), '[]'::jsonb)
  INTO v_members
  FROM public.guild_members gm
  JOIN public.profiles p ON p.id = gm.user_id
  WHERE gm.guild_id = p_guild_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', gc.id,
    'title', gc.title,
    'periodKey', gc.period_key,
    'targetValue', gc.target_value,
    'currentValue', gc.current_value,
    'rewardGold', gc.reward_gold,
    'rewardPlayerXp', gc.reward_player_xp,
    'completed', gc.completed
  ) ORDER BY gc.created_at DESC), '[]'::jsonb)
  INTO v_challenges
  FROM public.guild_challenges gc
  WHERE gc.guild_id = p_guild_id;

  IF v_my_role IN ('leader', 'officer') THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', gjr.id,
      'userId', p.id,
      'username', p.username,
      'characterClass', p.character_class,
      'level', p.level,
      'aetherRank', p.aether_rank,
      'message', gjr.message,
      'createdAt', gjr.created_at
    ) ORDER BY gjr.created_at ASC), '[]'::jsonb)
    INTO v_requests
    FROM public.guild_join_requests gjr
    JOIN public.profiles p ON p.id = gjr.user_id
    WHERE gjr.guild_id = p_guild_id AND gjr.status = 'pending';

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', gi.id,
      'inviteeId', p.id,
      'inviteeName', p.username,
      'inviteeClass', p.character_class,
      'inviteeLevel', p.level,
      'createdAt', gi.created_at
    ) ORDER BY gi.created_at DESC), '[]'::jsonb)
    INTO v_invites
    FROM public.guild_invites gi
    JOIN public.profiles p ON p.id = gi.invitee_id
    WHERE gi.guild_id = p_guild_id AND gi.status = 'pending';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'guild', jsonb_build_object(
      'id', v_guild.id,
      'name', v_guild.name,
      'tag', v_guild.tag,
      'emblem', v_guild.emblem,
      'level', v_guild.level,
      'guildXp', v_guild.guild_xp,
      'membersCount', jsonb_array_length(v_members),
      'maxMembers', v_guild.max_members,
      'description', v_guild.description,
      'weeklyQuestName', v_guild.weekly_quest_name,
      'weeklyQuestProgress', v_guild.weekly_quest_progress,
      'weeklyQuestMax', v_guild.weekly_quest_max,
      'isMember', v_my_role IS NOT NULL,
      'myRole', v_my_role,
      'ownerId', v_guild.owner_id,
      'isPublic', COALESCE(v_guild.is_public, true),
      'minLevel', COALESCE(v_guild.min_level, 1)
    ),
    'members', v_members,
    'challenges', v_challenges,
    'joinRequests', v_requests,
    'pendingInvites', v_invites
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_guild_details(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_get_guild_details(TEXT) TO authenticated;

