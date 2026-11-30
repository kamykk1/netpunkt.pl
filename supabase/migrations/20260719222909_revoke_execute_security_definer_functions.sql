/*
# Restrict EXECUTE on SECURITY DEFINER functions

## Problem
Multiple SECURITY DEFINER functions were callable by the `anon` and
`authenticated` roles via the PostgREST RPC endpoint (`/rest/v1/rpc/...`).
Because SECURITY DEFINER functions run with the function owner's privileges,
this let any unauthenticated or signed-in user invoke privileged logic.

## Fix
Classified each function by who legitimately needs to call it, then
REVOKE'd EXECUTE from roles that should not have it. The `service_role`
key (used by edge functions) always bypasses these grants, so edge
functions are unaffected.

### REVOKE from BOTH anon AND authenticated (not callable via RPC):
- `auto_enroll_confirmed_user()` — trigger function only.
- `guard_user_profile_fields()` — trigger function only.
- `is_admin()` — used inside RLS policies and other functions; never RPC.
- `award_points_for_user(...)` — called only from the partner-postback
  edge function via the service_role key.
- `draw_contest_winner(uuid)` — called only from the draw-contest-winner
  edge function via the service_role key. (The RPC already checks
  `is_admin()` internally as defense-in-depth.)
- `get_campaign_recipients(uuid)` — called only from the send-campaign
  edge function via the service_role key.

### REVOKE from anon, KEEP authenticated (user-facing, auth required):
- `award_points(...)` — awards points to the calling user (auth.uid()).
- `award_referral_bonus(...)` — awards referral bonus; called from
  authenticated client context.

### Admin-only via authenticated RPC (REVOKE anon, keep authenticated,
function body enforces is_admin()):
- `admin_award_points(...)` — body already raises for non-admins.
- `generate_random_login(integer)` — adds an is_admin() guard to the
  body in this migration (it had none).

## Security
- No SECURITY DEFINER function is now reachable by `anon`.
- Trigger-only functions are unreachable via RPC entirely.
- Edge functions continue to work because they use the service_role key,
  which bypasses EXECUTE grants.
*/

-- ── Revoke from BOTH anon AND authenticated (trigger-only / edge-function-only) ──
REVOKE EXECUTE ON FUNCTION public.auto_enroll_confirmed_user() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_user_profile_fields() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.draw_contest_winner(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_campaign_recipients(uuid) FROM anon, authenticated;

-- ── Revoke from anon only (user-facing, keep authenticated) ──
REVOKE EXECUTE ON FUNCTION public.award_points(numeric, text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.award_referral_bonus(uuid, numeric, text) FROM anon;

-- ── Revoke from anon only (admin RPC via authenticated; body enforces is_admin) ──
REVOKE EXECUTE ON FUNCTION public.admin_award_points(uuid, numeric, text) FROM anon;

-- ── generate_random_login: revoke anon + add is_admin() guard, keep authenticated ──
REVOKE EXECUTE ON FUNCTION public.generate_random_login(integer) FROM anon;

CREATE OR REPLACE FUNCTION public.generate_random_login(
  p_count INTEGER DEFAULT 5
)
RETURNS TABLE (login TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Tylko administrator może generować losowe loginy.';
  END IF;

  IF p_count < 1 OR p_count > 100 THEN
    RAISE EXCEPTION 'Liczba musi być między 1 a 100.';
  END IF;

  RETURN QUERY
  WITH adjectives AS (
    SELECT * FROM (VALUES
      ('Szczesliwy'), ('Mistrz'), ('Pro'), ('Gryzak'), ('Bystry'),
      ('Zwyciezki'), ('Lider'), ('Wygrany'), ('Cool'), ('Topowy'),
      ('Ekskluzywny'), ('Mocny'), ('Szybki'), ('Epicki'), ('Legendarny')
    ) AS t(adj)
  ),
  nouns AS (
    SELECT * FROM (VALUES
      ('Gracz'), ('Tygrys'), ('Orzel'), ('Lis'), ('Wilk'),
      ('Smok'), ('Lew'), ('Reks'), ('Borsuk'), ('Jastrzab'),
      ('Krol'), ('Boss'), ('Master'), ('Ninja'), ('Samuraj')
    ) AS t(noun)
  ),
  combos AS (
    SELECT lower(a.adj || '_' || n.noun || lpad((random()*999)::int::text, 3, '0')) AS login
    FROM adjectives a CROSS JOIN nouns n
    ORDER BY random()
    LIMIT p_count
  )
  SELECT c.login FROM combos c
  WHERE NOT EXISTS (
    SELECT 1 FROM auth.users au WHERE split_part(au.email, '@', 1) = c.login
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.generate_random_login(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.generate_random_login(integer) TO authenticated;
