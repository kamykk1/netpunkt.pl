/*
# Grant write privileges on cashback stores and coupons to authenticated admins

1. Plain-English explanation
- Admins could not approve stores or edit rates from the admin panel. The RLS
  policies allowed admin writes, but the tables were missing INSERT/UPDATE/DELETE
  privileges for the `authenticated` role, so every write failed with
  "permission denied" before RLS was even consulted.
- This migration grants only the missing privileges; it changes no data and
  does not weaken RLS (the admin policies still restrict writes to admins).

2. Modified tables (privileges only, no schema change)
- `cashback_stores`: GRANT INSERT, UPDATE, DELETE TO authenticated.
- `cashback_coupons`: GRANT INSERT, UPDATE, DELETE TO authenticated.

3. Security
- No RLS policy changes. SELECT grants and all policies stay as they were.
- Existing policies "stores_admin_write" / "coupons_admin_write" continue to
  limit writes to rows where the caller is an admin (is_admin()).
- Anonymous (`anon`) role receives no new privileges.
*/

GRANT INSERT, UPDATE, DELETE ON cashback_stores TO authenticated;
GRANT INSERT, UPDATE, DELETE ON cashback_coupons TO authenticated;
