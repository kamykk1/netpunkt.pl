-- Separate in-game nickname (game_nick) shown in game rooms, distinct from display_name.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS game_nick text;

GRANT SELECT, UPDATE ON public.user_profiles TO authenticated;
-- game_nick is a plain nickname, safe for members to set on their own profile.