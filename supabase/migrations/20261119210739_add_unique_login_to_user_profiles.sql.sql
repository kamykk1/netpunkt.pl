/*
# Add unique login column to user_profiles

1. Summary
- Adds a `login` column: the public nickname shown in the game lobby and
  player lists. Users choose it at registration; only administrators can
  change it later. Uniqueness is enforced case-insensitively.

2. Modified Tables
- `user_profiles`: new `login text` column.

3. Security / Integrity
- Unique index on `lower(login)` (NULLs ignored — existing users without a
  login are unaffected).
- A trigger backfills `login` from `game_nick`/`display_name` for rows that
  never had one; after backfill, the login can only change through the
  admin-only `admin_update_user` function (the guard trigger blocks clients).
*/

ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS login text;

CREATE UNIQUE INDEX IF NOT EXISTS user_profiles_login_lower_key
ON public.user_profiles (lower(login))
WHERE login IS NOT NULL;

-- Backfill once: derive a login from existing nick/display name.
DO $$
DECLARE
r record;
v_base text;
v_candidate text;
v_n integer;
BEGIN
FOR r IN SELECT id, game_nick, display_name FROM public.user_profiles WHERE login IS NULL LOOP
  v_base := regexp_replace(COALESCE(r.game_nick, r.display_name, split_part(r.id::text, '-', 1)), '[^A-Za-z0-9_]', '', 'g');
  IF v_base IS NULL OR length(v_base) < 3 THEN
    v_base := 'user_' || left(r.id::text, 8);
  END IF;
  v_candidate := v_base;
  v_n := 0;
  WHILE EXISTS (SELECT 1 FROM public.user_profiles WHERE lower(login) = lower(v_candidate) AND id <> r.id) LOOP
    v_n := v_n + 1;
    v_candidate := v_base || v_n;
  END LOOP;
  UPDATE public.user_profiles SET login = v_candidate WHERE id = r.id;
END LOOP;
END $$;