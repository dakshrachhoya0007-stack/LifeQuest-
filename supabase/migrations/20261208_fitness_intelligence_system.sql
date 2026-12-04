-- ==============================================================================
-- LIFEQUEST — ADVANCED FITNESS INTELLIGENCE SYSTEM
-- Migration: 20261208_fitness_intelligence_system.sql
-- Scope: Strictly additive & idempotent LIFEQUEST fitness intelligence tables.
-- Zero modifications to NEXORA tables, functions, or super_admin permissions.
-- Keeps raw structured workout tracking decoupled from XP rewards.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. public.fitness_profiles (Comprehensive User Fitness Profile)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fitness_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  experience_level TEXT NOT NULL DEFAULT 'beginner'
    CHECK (experience_level IN ('beginner', 'intermediate', 'experienced')),
  training_goals TEXT[] NOT NULL DEFAULT ARRAY['general_fitness']::TEXT[],
  preferred_exercise_types TEXT[] NOT NULL DEFAULT ARRAY['bodyweight', 'cardio']::TEXT[],
  available_equipment TEXT[] NOT NULL DEFAULT ARRAY['none']::TEXT[],
  target_weekly_frequency INTEGER NOT NULL DEFAULT 3
    CHECK (target_weekly_frequency BETWEEN 1 AND 7),
  target_session_minutes INTEGER NOT NULL DEFAULT 30
    CHECK (target_session_minutes BETWEEN 10 AND 180),
  preferred_weight_unit TEXT NOT NULL DEFAULT 'kg'
    CHECK (preferred_weight_unit IN ('kg', 'lbs')),
  preferred_distance_unit TEXT NOT NULL DEFAULT 'km'
    CHECK (preferred_distance_unit IN ('km', 'mi')),
  injuries_or_limitations TEXT NOT NULL DEFAULT '',
  recovery_preference TEXT NOT NULL DEFAULT 'balanced'
    CHECK (recovery_preference IN ('gentle', 'balanced', 'high_readiness')),
  configured_by_user BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

DROP TRIGGER IF EXISTS trg_fitness_profiles_updated_at ON public.fitness_profiles;
CREATE TRIGGER trg_fitness_profiles_updated_at
  BEFORE UPDATE ON public.fitness_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 2. public.fitness_workouts (Structured Workout Tracking + Editing Support)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fitness_workouts (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL,
  exercise_name TEXT NOT NULL,
  category TEXT NOT NULL
    CHECK (category IN ('strength_weighted', 'bodyweight', 'cardio', 'endurance', 'mobility')),
  muscle_groups TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  equipment_used TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  sets_data JSONB NOT NULL DEFAULT '[]'::jsonb,
  sets_count INTEGER NOT NULL DEFAULT 1 CHECK (sets_count >= 0 AND sets_count <= 50),
  total_reps INTEGER NOT NULL DEFAULT 0 CHECK (total_reps >= 0 AND total_reps <= 5000),
  max_weight_kg NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (max_weight_kg >= 0 AND max_weight_kg <= 1000),
  volume_kg NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (volume_kg >= 0),
  volume_applicable BOOLEAN NOT NULL DEFAULT false,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0 AND duration_seconds <= 43200),
  distance_km NUMERIC(8,3) NOT NULL DEFAULT 0 CHECK (distance_km >= 0 AND distance_km <= 500),
  rest_seconds INTEGER NOT NULL DEFAULT 60 CHECK (rest_seconds >= 0 AND rest_seconds <= 1800),
  rpe NUMERIC(3,1) CHECK (rpe IS NULL OR (rpe >= 1 AND rpe <= 10)),
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'partial', 'skipped')),
  source TEXT NOT NULL DEFAULT 'structured_log' CHECK (source IN ('structured_log', 'aether_vision_sync', 'planner_session')),
  linked_vision_session_id TEXT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  idempotency_key TEXT,
  edit_count INTEGER NOT NULL DEFAULT 0 CHECK (edit_count >= 0),
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_fitness_workouts_user_performed
  ON public.fitness_workouts (user_id, performed_at DESC)
  WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_fitness_workouts_user_exercise
  ON public.fitness_workouts (user_id, exercise_id, performed_at DESC)
  WHERE is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS idx_fitness_workouts_idempotency
  ON public.fitness_workouts (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

DROP TRIGGER IF EXISTS trg_fitness_workouts_updated_at ON public.fitness_workouts;
CREATE TRIGGER trg_fitness_workouts_updated_at
  BEFORE UPDATE ON public.fitness_workouts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. public.fitness_workout_audit_logs (Immutable Audit Trail for Edits)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fitness_workout_audit_logs (
  id TEXT PRIMARY KEY,
  workout_id TEXT NOT NULL REFERENCES public.fitness_workouts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('create', 'edit', 'delete')),
  edit_reason TEXT NOT NULL DEFAULT '',
  previous_snapshot JSONB,
  new_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_fitness_workout_audit_workout
  ON public.fitness_workout_audit_logs (user_id, workout_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 4. public.fitness_personal_records (Recomputable Derived Personal Records)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fitness_personal_records (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  record_key TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  exercise_name TEXT NOT NULL,
  metric_type TEXT NOT NULL
    CHECK (metric_type IN ('max_weight', 'max_reps', 'best_volume', 'longest_duration', 'longest_distance', 'consistency_streak')),
  numeric_value NUMERIC NOT NULL DEFAULT 0,
  display_value TEXT NOT NULL,
  unit TEXT NOT NULL,
  workout_id TEXT,
  achieved_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  previous_value NUMERIC,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (user_id, record_key)
);

CREATE INDEX IF NOT EXISTS idx_fitness_pr_user_metric
  ON public.fitness_personal_records (user_id, metric_type, achieved_at DESC);

-- ------------------------------------------------------------------------------
-- 5. public.fitness_training_plans (Adaptive Weekly Training Planner)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fitness_training_plans (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start_key TEXT NOT NULL,
  title TEXT NOT NULL,
  rationale TEXT NOT NULL DEFAULT '',
  generated_by TEXT NOT NULL DEFAULT 'rule_based_fallback'
    CHECK (generated_by IN ('gemini_ai', 'rule_based_fallback', 'user_custom')),
  sessions JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_fitness_plans_user_week
  ON public.fitness_training_plans (user_id, week_start_key DESC, created_at DESC);

DROP TRIGGER IF EXISTS trg_fitness_plans_updated_at ON public.fitness_training_plans;
CREATE TRIGGER trg_fitness_plans_updated_at
  BEFORE UPDATE ON public.fitness_training_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY POLICIES (Strict Caller Isolation)
-- ------------------------------------------------------------------------------
ALTER TABLE public.fitness_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fitness_workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fitness_workout_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fitness_personal_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fitness_training_plans ENABLE ROW LEVEL SECURITY;

-- fitness_profiles
DROP POLICY IF EXISTS "Users select own fitness profile" ON public.fitness_profiles;
CREATE POLICY "Users select own fitness profile"
  ON public.fitness_profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own fitness profile" ON public.fitness_profiles;
CREATE POLICY "Users insert own fitness profile"
  ON public.fitness_profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own fitness profile" ON public.fitness_profiles;
CREATE POLICY "Users update own fitness profile"
  ON public.fitness_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- fitness_workouts
DROP POLICY IF EXISTS "Users select own fitness workouts" ON public.fitness_workouts;
CREATE POLICY "Users select own fitness workouts"
  ON public.fitness_workouts FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own fitness workouts" ON public.fitness_workouts;
CREATE POLICY "Users insert own fitness workouts"
  ON public.fitness_workouts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own fitness workouts" ON public.fitness_workouts;
CREATE POLICY "Users update own fitness workouts"
  ON public.fitness_workouts FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- fitness_workout_audit_logs (append-only for owner; never updated or deleted by clients)
DROP POLICY IF EXISTS "Users select own fitness audit logs" ON public.fitness_workout_audit_logs;
CREATE POLICY "Users select own fitness audit logs"
  ON public.fitness_workout_audit_logs FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own fitness audit logs" ON public.fitness_workout_audit_logs;
CREATE POLICY "Users insert own fitness audit logs"
  ON public.fitness_workout_audit_logs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- fitness_personal_records
DROP POLICY IF EXISTS "Users select own fitness personal records" ON public.fitness_personal_records;
CREATE POLICY "Users select own fitness personal records"
  ON public.fitness_personal_records FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own fitness personal records" ON public.fitness_personal_records;
CREATE POLICY "Users insert own fitness personal records"
  ON public.fitness_personal_records FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own fitness personal records" ON public.fitness_personal_records;
CREATE POLICY "Users update own fitness personal records"
  ON public.fitness_personal_records FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own fitness personal records" ON public.fitness_personal_records;
CREATE POLICY "Users delete own fitness personal records"
  ON public.fitness_personal_records FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- fitness_training_plans
DROP POLICY IF EXISTS "Users select own fitness training plans" ON public.fitness_training_plans;
CREATE POLICY "Users select own fitness training plans"
  ON public.fitness_training_plans FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own fitness training plans" ON public.fitness_training_plans;
CREATE POLICY "Users insert own fitness training plans"
  ON public.fitness_training_plans FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own fitness training plans" ON public.fitness_training_plans;
CREATE POLICY "Users update own fitness training plans"
  ON public.fitness_training_plans FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

COMMIT;
