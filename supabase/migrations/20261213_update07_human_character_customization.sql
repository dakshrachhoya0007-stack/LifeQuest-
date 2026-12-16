-- Additive, non-destructive migration adding 3D modern human avatar config JSONB persistence
-- Preserves all existing player profiles, XP, Gold, workouts, achievements, and RLS policies.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_config JSONB DEFAULT NULL;

COMMENT ON COLUMN public.profiles.avatar_config IS
  'Stores validated 3D human character appearance, hair, face preset, proportions, and modern athletic gear IDs.';
