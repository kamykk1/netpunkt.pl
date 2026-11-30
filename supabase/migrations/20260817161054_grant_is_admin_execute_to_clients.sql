/*
  # Fix: grant EXECUTE on is_admin() to anon and authenticated

  RLS policies on site_settings, points_history and other tables call
  is_admin() to decide whether the caller is an admin. The function was only
  granted to postgres + service_role, so every normal SELECT that touched one
  of those policies failed with "permission denied for function is_admin",
  which broke page loads for all users — including admins, who never saw the
  admin link because the page never finished loading.

  is_admin() returns a boolean and reveals nothing sensitive, so granting
  EXECUTE to anon and authenticated is safe.
*/

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
