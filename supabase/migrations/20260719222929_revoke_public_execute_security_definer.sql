/*
# Revoke EXECUTE from PUBLIC on SECURITY DEFINER functions

## Problem
The previous migration revoked EXECUTE from the `anon` and `authenticated`
roles explicitly, but Postgres grants EXECUTE on functions to `PUBLIC` by
default. Because `anon` and `authenticated` inherit PUBLIC privileges,
the functions remained callable. The check
`has_function_privilege('anon', oid, 'EXECUTE')` still returned `yes`.

## Fix
For every SECURITY DEFINER function that should not be reachable by the
public RPC endpoint:
1. REVOKE EXECUTE FROM PUBLIC — removes the inherited default grant.
2. GRANT EXECUTE TO authenticated — restores access for signed-in users
   ONLY for the functions the frontend calls directly.

Functions called only by edge functions (via the service_role key, which
bypasses these grants) get NO grant to any client role.

### No grant at all (trigger-only or edge-function-only via service_role):
- auto_enroll_confirmed_user()   — trigger only
- guard_user_profile_fields()    — trigger only
- is_admin()                     — used in policies / other functions
- award_points_for_user(...)     — partner-postback edge function
- draw_contest_winner(uuid)      — draw-contest-winner edge function
- get_campaign_recipients(uuid)  — send-campaign edge function

### GRANT TO authenticated (user-facing):
- award_points(...)              — awards to calling user
- award_referral_bonus(...)      — referral bonus

### GRANT TO authenticated (admin RPC; body enforces is_admin()):
- admin_award_points(...)        — body raises for non-admins
- generate_random_login(integer) — body raises for non-admins

## Security
After this migration `has_function_privilege('anon', <oid>, 'EXECUTE')`
returns `no` for all ten functions, and `authenticated` has EXECUTE only
on the four functions the frontend legitimately calls.
*/

-- ── Revoke the default PUBLIC grant from ALL ten functions ──
REVOKE EXECUTE ON FUNCTION public.auto_enroll_confirmed_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_user_profile_fields() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.draw_contest_winner(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_campaign_recipients(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.generate_random_login(integer) FROM PUBLIC;

-- ── Grant back ONLY to authenticated for user-facing / admin-RPC functions ──
GRANT EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_random_login(integer) TO authenticated;
