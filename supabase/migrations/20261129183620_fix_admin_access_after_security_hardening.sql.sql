/*
# Restore admin access broken by SECURITY DEFINER EXECUTE revokes

1. Problem
- The previous hardening migration revoked EXECUTE on `is_admin()` from
  `authenticated`. `is_admin()` is also used inside dozens of RLS policies
  (user_profiles "users_select_own", achievements, withdrawal_holds,
  offerwall_networks, financial_point_rules, paid shop tables, email templates,
  ...). When the calling role cannot execute the function, every policy that
  references it errors out (permission denied) — so admins could no longer
  read user profiles and the admin panel showed "Brak dostępu".

2. Fix
- Grant EXECUTE on `is_admin()` back to `authenticated`. The function is
  SECURITY DEFINER, takes no arguments, and simply reads the caller's own
  profile flag, so it is safe to call: it reveals nothing and is a building
  block of the policies themselves. It stays revoked from `anon`.

3. Other revokes restored (functions the frontend legitimately calls as the
  signed-in user; each verifies authorization internally):
- `admin_update_user(uuid, jsonb)` — the admin user editor calls it from the
  browser; the function itself checks `is_admin()` on the caller.
- `abandon_stale_game_rooms()` — the Games page calls it to clean up
  abandoned rooms; it is idempotent and grants no privileges.
4. Everything else stays locked to `service_role` only.
*/

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid, jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION public.abandon_stale_game_rooms() TO authenticated;