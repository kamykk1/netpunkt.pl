-- user_achievements.achievement_id is NOT NULL, but game achievements exist as
-- client-side definitions, not rows in achievements. Relax to nullable.
ALTER TABLE public.user_achievements
  ALTER COLUMN achievement_id DROP NOT NULL;