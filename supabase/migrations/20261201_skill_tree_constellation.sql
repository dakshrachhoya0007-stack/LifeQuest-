-- ==============================================================================
-- LIFEQUEST SKILL TREE 3.0 — THE LIVING CONSTELLATION
-- Purely additive migration preserving all existing attributes, nodes,
-- milestones, quests, achievements, and player XP/Gold records.
-- Server-authoritative catalog table + atomic skill point transactions + RLS.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. AUTHORITATIVE CATALOG & PROGRESSION TABLES
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.constellation_skill_catalog (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL CHECK (branch_id IN ('strength', 'agility', 'vitality', 'discipline')),
  linked_attribute_id TEXT NOT NULL CHECK (
    linked_attribute_id IN ('strength', 'endurance', 'discipline', 'focus', 'resilience', 'vitality')
  ),
  name TEXT NOT NULL,
  tier INTEGER NOT NULL CHECK (tier BETWEEN 1 AND 5),
  is_milestone BOOLEAN NOT NULL DEFAULT false,
  max_level INTEGER NOT NULL CHECK (max_level BETWEEN 1 AND 5),
  point_cost_per_level INTEGER NOT NULL CHECK (point_cost_per_level BETWEEN 1 AND 5),
  prerequisites TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  min_attribute_level INTEGER NOT NULL DEFAULT 1 CHECK (min_attribute_level BETWEEN 1 AND 10),
  min_verified_activities INTEGER NOT NULL DEFAULT 0 CHECK (min_verified_activities >= 0)
);

INSERT INTO public.constellation_skill_catalog (
  id, branch_id, linked_attribute_id, name, tier, is_milestone, max_level, point_cost_per_level, prerequisites, min_attribute_level, min_verified_activities
) VALUES
  -- Strength
  ('con-str-1', 'strength', 'strength', 'Iron Foundation', 1, false, 3, 1, ARRAY[]::TEXT[], 1, 0),
  ('con-str-2', 'strength', 'strength', 'Power Surge', 2, false, 3, 1, ARRAY['con-str-1'], 1, 1),
  ('con-str-3', 'strength', 'strength', 'Iron Grip', 2, false, 3, 1, ARRAY['con-str-1'], 2, 1),
  ('con-str-4', 'strength', 'strength', 'Forged Strength', 3, false, 3, 1, ARRAY['con-str-2'], 3, 3),
  ('con-str-5', 'strength', 'strength', 'Momentum Cleave', 3, false, 3, 1, ARRAY['con-str-2','con-str-3'], 4, 4),
  ('con-str-6', 'strength', 'strength', 'Titan''s Resolve', 4, false, 4, 2, ARRAY['con-str-4'], 5, 6),
  ('con-str-7', 'strength', 'strength', 'Colossus Core', 4, false, 4, 2, ARRAY['con-str-5'], 6, 8),
  ('con-str-8', 'strength', 'strength', 'Unbreakable Force', 5, true, 5, 2, ARRAY['con-str-6','con-str-7'], 8, 10),
  -- Agility
  ('con-agi-1', 'agility', 'endurance', 'Swift Steps', 1, false, 3, 1, ARRAY[]::TEXT[], 1, 0),
  ('con-agi-2', 'agility', 'endurance', 'Reflex Awakening', 2, false, 3, 1, ARRAY['con-agi-1'], 1, 1),
  ('con-agi-3', 'agility', 'endurance', 'Wind Step', 2, false, 3, 1, ARRAY['con-agi-1'], 2, 1),
  ('con-agi-4', 'agility', 'endurance', 'Flow State', 3, false, 3, 1, ARRAY['con-agi-2'], 3, 3),
  ('con-agi-5', 'agility', 'endurance', 'Kinetic Orb', 3, false, 3, 1, ARRAY['con-agi-2','con-agi-3'], 4, 4),
  ('con-agi-6', 'agility', 'endurance', 'Lightning Movement', 4, false, 4, 2, ARRAY['con-agi-4'], 5, 6),
  ('con-agi-7', 'agility', 'endurance', 'Tempest Crest', 4, false, 4, 2, ARRAY['con-agi-5'], 6, 8),
  ('con-agi-8', 'agility', 'endurance', 'Phantom Agility', 5, true, 5, 2, ARRAY['con-agi-6','con-agi-7'], 8, 10),
  -- Vitality
  ('con-vit-1', 'vitality', 'vitality', 'Living Core', 1, false, 3, 1, ARRAY[]::TEXT[], 1, 0),
  ('con-vit-2', 'vitality', 'vitality', 'Endurance Awakening', 2, false, 3, 1, ARRAY['con-vit-1'], 1, 1),
  ('con-vit-3', 'vitality', 'vitality', 'Spring Droplet', 2, false, 3, 1, ARRAY['con-vit-1'], 2, 1),
  ('con-vit-4', 'vitality', 'resilience', 'Resilient Body', 3, false, 3, 1, ARRAY['con-vit-2'], 2, 2),
  ('con-vit-5', 'vitality', 'vitality', 'Breath Spiral', 3, false, 3, 1, ARRAY['con-vit-2','con-vit-3'], 4, 4),
  ('con-vit-6', 'vitality', 'vitality', 'Recovery Mastery', 4, false, 4, 2, ARRAY['con-vit-4'], 5, 6),
  ('con-vit-7', 'vitality', 'resilience', 'Phoenix Flame', 4, false, 4, 2, ARRAY['con-vit-5'], 5, 6),
  ('con-vit-8', 'vitality', 'vitality', 'Eternal Vitality', 5, true, 5, 2, ARRAY['con-vit-6','con-vit-7'], 8, 10),
  -- Discipline
  ('con-dis-1', 'discipline', 'discipline', 'First Commitment', 1, false, 3, 1, ARRAY[]::TEXT[], 1, 0),
  ('con-dis-2', 'discipline', 'discipline', 'Unbroken Will', 2, false, 3, 1, ARRAY['con-dis-1'], 1, 1),
  ('con-dis-3', 'discipline', 'focus', 'Focus Awakening', 2, false, 3, 1, ARRAY['con-dis-1'], 2, 1),
  ('con-dis-4', 'discipline', 'discipline', 'Citadel Key', 3, false, 3, 1, ARRAY['con-dis-2'], 3, 3),
  ('con-dis-5', 'discipline', 'focus', 'Scholar Tome', 3, false, 3, 1, ARRAY['con-dis-2','con-dis-3'], 4, 4),
  ('con-dis-6', 'discipline', 'discipline', 'Relentless Discipline', 4, false, 4, 2, ARRAY['con-dis-4'], 5, 6),
  ('con-dis-7', 'discipline', 'focus', 'Cosmic Compass', 4, false, 4, 2, ARRAY['con-dis-5'], 6, 8),
  ('con-dis-8', 'discipline', 'discipline', 'Ascended Mind', 5, true, 5, 2, ARRAY['con-dis-6','con-dis-7'], 8, 10)
ON CONFLICT (id) DO UPDATE SET
  branch_id = EXCLUDED.branch_id,
  linked_attribute_id = EXCLUDED.linked_attribute_id,
  name = EXCLUDED.name,
  tier = EXCLUDED.tier,
  is_milestone = EXCLUDED.is_milestone,
  max_level = EXCLUDED.max_level,
  point_cost_per_level = EXCLUDED.point_cost_per_level,
  prerequisites = EXCLUDED.prerequisites,
  min_attribute_level = EXCLUDED.min_attribute_level,
  min_verified_activities = EXCLUDED.min_verified_activities;

CREATE TABLE IF NOT EXISTS public.player_constellation_nodes (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES public.constellation_skill_catalog(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL CHECK (branch_id IN ('strength', 'agility', 'vitality', 'discipline')),
  current_level INTEGER NOT NULL DEFAULT 1 CHECK (current_level BETWEEN 1 AND 5),
  max_level INTEGER NOT NULL DEFAULT 3 CHECK (max_level BETWEEN 1 AND 5),
  points_spent INTEGER NOT NULL DEFAULT 1 CHECK (points_spent >= 0),
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, node_id)
);

CREATE INDEX IF NOT EXISTS idx_player_constellation_nodes_user
  ON public.player_constellation_nodes(user_id, branch_id);

CREATE TABLE IF NOT EXISTS public.skill_point_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('unlock', 'upgrade')),
  node_id TEXT NOT NULL REFERENCES public.constellation_skill_catalog(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL CHECK (delta < 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_skill_point_transactions_user_time
  ON public.skill_point_transactions(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY (READ OWN DATA ONLY; MUTATIONS STRICTLY VIA SERVER RPC)
-- ------------------------------------------------------------------------------

ALTER TABLE public.constellation_skill_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_constellation_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_point_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read constellation catalog" ON public.constellation_skill_catalog;
CREATE POLICY "Authenticated read constellation catalog"
  ON public.constellation_skill_catalog
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users read own constellation nodes" ON public.player_constellation_nodes;
CREATE POLICY "Users read own constellation nodes"
  ON public.player_constellation_nodes
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own skill point transactions" ON public.skill_point_transactions;
CREATE POLICY "Users read own skill point transactions"
  ON public.skill_point_transactions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON public.constellation_skill_catalog FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.constellation_skill_catalog TO authenticated;

REVOKE ALL ON public.player_constellation_nodes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.player_constellation_nodes TO authenticated;

REVOKE ALL ON public.skill_point_transactions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.skill_point_transactions TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. INTERNAL SKILL POINT & CONSTELLATION BUILDERS
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.internal_compute_constellation_summary(p_uid UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base INTEGER := 3;
  v_attr_levels INTEGER := 0;
  v_total_activities INTEGER := 0;
  v_milestones INTEGER := 0;
  v_quests INTEGER := 0;
  v_achievements INTEGER := 0;
  v_external_bonus INTEGER := 0;
  v_earned INTEGER := 3;
  v_spent INTEGER := 0;
  v_available INTEGER := 3;
  v_node_levels JSONB := '{}'::jsonb;
  v_txs JSONB := '[]'::jsonb;
BEGIN
  SELECT
    COALESCE(SUM(GREATEST(0, level - 1)), 0),
    COALESCE(SUM(GREATEST(0, total_activities)), 0)
  INTO v_attr_levels, v_total_activities
  FROM public.player_attribute_progress
  WHERE user_id = p_uid;

  SELECT COUNT(*) INTO v_milestones
  FROM public.player_skill_milestones
  WHERE user_id = p_uid;

  SELECT COUNT(*) INTO v_quests
  FROM public.player_quest_progress
  WHERE user_id = p_uid AND claimed = true;

  SELECT COUNT(*) INTO v_achievements
  FROM public.player_achievements
  WHERE user_id = p_uid AND claimed = true;

  v_external_bonus := LEAST(40, FLOOR((v_quests + v_achievements) / 2.0)::INTEGER);
  v_earned := v_base + v_attr_levels + FLOOR(v_total_activities / 3.0)::INTEGER + v_milestones + v_external_bonus;

  SELECT COALESCE(SUM(points_spent), 0) INTO v_spent
  FROM public.player_constellation_nodes
  WHERE user_id = p_uid;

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
      'attributeLevels', v_attr_levels,
      'verifiedActivities', FLOOR(v_total_activities / 3.0)::INTEGER,
      'milestonesAndQuests', v_milestones + v_external_bonus
    ),
    'nodeLevels', v_node_levels,
    'recentPointTransactions', v_txs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.internal_compute_constellation_summary(UUID) FROM PUBLIC, anon, authenticated;

-- Extend internal_build_skill_tree_state cleanly with 'constellation' payload
CREATE OR REPLACE FUNCTION public.internal_build_skill_tree_state(p_uid UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tz TEXT;
  v_today TEXT;
  v_attrs JSONB := '{}'::jsonb;
  v_attr TEXT;
  v_row public.player_attribute_progress%ROWTYPE;
  v_daily_xp INTEGER;
  v_nodes TEXT[];
  v_milestones TEXT[];
  v_events JSONB;
  v_constellation JSONB;
BEGIN
  SELECT COALESCE(NULLIF(trim(timezone), ''), 'UTC') INTO v_tz
  FROM public.profiles WHERE id = p_uid;
  v_today := public.resolve_period_key('daily', COALESCE(v_tz, 'UTC'));

  FOREACH v_attr IN ARRAY ARRAY['strength', 'endurance', 'discipline', 'focus', 'resilience', 'vitality']
  LOOP
    INSERT INTO public.player_attribute_progress (user_id, attribute_id)
    VALUES (p_uid, v_attr)
    ON CONFLICT (user_id, attribute_id) DO NOTHING;

    SELECT * INTO v_row
    FROM public.player_attribute_progress
    WHERE user_id = p_uid AND attribute_id = v_attr;

    SELECT COALESCE(SUM(xp_awarded), 0) INTO v_daily_xp
    FROM public.skill_activity_ledger
    WHERE user_id = p_uid AND attribute_id = v_attr AND daily_bucket = v_today;

    v_attrs := jsonb_set(
      v_attrs,
      ARRAY[v_attr],
      jsonb_build_object(
        'attributeId', v_attr,
        'xp', v_row.xp,
        'level', v_row.level,
        'totalActivities', v_row.total_activities,
        'dailyXpEarned', v_daily_xp,
        'lastActivityAt', v_row.last_activity_at
      )
    );
  END LOOP;

  SELECT COALESCE(array_agg(node_id ORDER BY unlocked_at), ARRAY[]::TEXT[])
  INTO v_nodes
  FROM public.player_skill_nodes
  WHERE user_id = p_uid;

  SELECT COALESCE(array_agg(milestone_id ORDER BY claimed_at), ARRAY[]::TEXT[])
  INTO v_milestones
  FROM public.player_skill_milestones
  WHERE user_id = p_uid;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'idempotencyKey', idempotency_key,
        'activityType', activity_type,
        'attributeId', attribute_id,
        'sourceType', source_type,
        'sourceId', source_id,
        'xpAwarded', xp_awarded,
        'safetyCapped', safety_capped,
        'dailyBucket', daily_bucket,
        'createdAt', created_at
      )
      ORDER BY created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_events
  FROM (
    SELECT * FROM public.skill_activity_ledger
    WHERE user_id = p_uid
    ORDER BY created_at DESC
    LIMIT 30
  ) recent;

  v_constellation := public.internal_compute_constellation_summary(p_uid);

  RETURN jsonb_build_object(
    'attributes', v_attrs,
    'unlockedNodeIds', to_jsonb(v_nodes),
    'claimedMilestoneIds', to_jsonb(v_milestones),
    'recentEvents', v_events,
    'constellation', v_constellation
  );
END;
$$;

REVOKE ALL ON FUNCTION public.internal_build_skill_tree_state(UUID) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 4. ATOMIC SERVER-AUTHORITATIVE CONSTELLATION UNLOCK / UPGRADE RPC
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_upgrade_constellation_node(
  p_node_id TEXT,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_cat public.constellation_skill_catalog%ROWTYPE;
  v_existing_tx public.skill_point_transactions%ROWTYPE;
  v_existing_node public.player_constellation_nodes%ROWTYPE;
  v_attr public.player_attribute_progress%ROWTYPE;
  v_prereq TEXT;
  v_summary JSONB;
  v_available INTEGER;
  v_current_level INTEGER := 0;
  v_new_level INTEGER := 1;
  v_new_balance INTEGER;
  v_tx_type TEXT;
  v_branch_unlocked_before INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 4 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Valid idempotency key is required.');
  END IF;

  -- Lock profile row to prevent concurrent balance race exploits
  PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;

  -- Idempotency check
  SELECT * INTO v_existing_tx
  FROM public.skill_point_transactions
  WHERE user_id = v_uid AND idempotency_key = trim(p_idempotency_key);

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'alreadyProcessed', true,
      'nodeId', v_existing_tx.node_id,
      'action', v_existing_tx.tx_type,
      'state', public.internal_build_skill_tree_state(v_uid)
    );
  END IF;

  SELECT * INTO v_cat
  FROM public.constellation_skill_catalog
  WHERE id = trim(COALESCE(p_node_id, ''));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Constellation skill node not found.');
  END IF;

  -- Ensure attribute row exists & check requirements
  INSERT INTO public.player_attribute_progress (user_id, attribute_id)
  VALUES (v_uid, v_cat.linked_attribute_id)
  ON CONFLICT (user_id, attribute_id) DO NOTHING;

  SELECT * INTO v_attr
  FROM public.player_attribute_progress
  WHERE user_id = v_uid AND attribute_id = v_cat.linked_attribute_id;

  IF v_attr.level < v_cat.min_attribute_level THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Requires %s Level %s (currently Level %s).', initcap(v_cat.linked_attribute_id), v_cat.min_attribute_level, v_attr.level)
    );
  END IF;

  IF v_attr.total_activities < v_cat.min_verified_activities THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Requires %s verified %s activities (%s/%s).', v_cat.min_verified_activities, v_cat.linked_attribute_id, v_attr.total_activities, v_cat.min_verified_activities)
    );
  END IF;

  -- Verify all prerequisite nodes are unlocked
  IF v_cat.prerequisites IS NOT NULL THEN
    FOREACH v_prereq IN ARRAY v_cat.prerequisites
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.player_constellation_nodes
        WHERE user_id = v_uid AND node_id = v_prereq AND current_level >= 1
      ) THEN
        RETURN jsonb_build_object(
          'success', false,
          'error', format('Requires prerequisite node "%s" to be unlocked first.', v_prereq)
        );
      END IF;
    END LOOP;
  END IF;

  SELECT * INTO v_existing_node
  FROM public.player_constellation_nodes
  WHERE user_id = v_uid AND node_id = v_cat.id
  FOR UPDATE;

  IF FOUND THEN
    v_current_level := v_existing_node.current_level;
  END IF;

  IF v_current_level >= v_cat.max_level THEN
    RETURN jsonb_build_object('success', false, 'error', format('"%s" is already at maximum level.', v_cat.name));
  END IF;

  v_summary := public.internal_compute_constellation_summary(v_uid);
  v_available := COALESCE((v_summary->>'availableSkillPoints')::INTEGER, 0);

  IF v_available < v_cat.point_cost_per_level THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Insufficient Skill Points: requires %s SP (%s available).', v_cat.point_cost_per_level, v_available)
    );
  END IF;

  SELECT COUNT(*) INTO v_branch_unlocked_before
  FROM public.player_constellation_nodes
  WHERE user_id = v_uid AND branch_id = v_cat.branch_id AND current_level >= 1;

  v_new_level := v_current_level + 1;
  v_new_balance := v_available - v_cat.point_cost_per_level;
  v_tx_type := CASE WHEN v_current_level = 0 THEN 'unlock' ELSE 'upgrade' END;

  INSERT INTO public.player_constellation_nodes (
    user_id, node_id, branch_id, current_level, max_level, points_spent
  ) VALUES (
    v_uid, v_cat.id, v_cat.branch_id, v_new_level, v_cat.max_level, v_cat.point_cost_per_level
  )
  ON CONFLICT (user_id, node_id) DO UPDATE SET
    current_level = v_new_level,
    points_spent = public.player_constellation_nodes.points_spent + v_cat.point_cost_per_level,
    updated_at = now();

  INSERT INTO public.skill_point_transactions (
    user_id, idempotency_key, tx_type, node_id, delta, balance_after, description
  ) VALUES (
    v_uid,
    trim(p_idempotency_key),
    v_tx_type,
    v_cat.id,
    -v_cat.point_cost_per_level,
    v_new_balance,
    format('%s %s to Lv.%s', initcap(v_tx_type), v_cat.name, v_new_level)
  );

  RETURN jsonb_build_object(
    'success', true,
    'alreadyProcessed', false,
    'action', v_tx_type,
    'nodeId', v_cat.id,
    'newLevel', v_new_level,
    'costSpent', v_cat.point_cost_per_level,
    'branchActivated', (v_current_level = 0 AND v_branch_unlocked_before = 0),
    'milestoneCompleted', (v_cat.is_milestone AND v_current_level = 0),
    'state', public.internal_build_skill_tree_state(v_uid)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_upgrade_constellation_node(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_upgrade_constellation_node(TEXT, TEXT) TO authenticated;

COMMIT;
