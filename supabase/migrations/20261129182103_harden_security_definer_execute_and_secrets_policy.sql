/*
# Hardening: zawężenie EXECUTE na funkcjach SECURITY DEFINER + deny-all na game_room_secrets

1. Kontekst
   Audyt ostrzega, że funkcje SECURITY DEFINER są wykonywalne przez
   `authenticated` (a niektóre przez `anon`). Po przeglądzie kodu frontendu
   i treści funkcji:

   a) Wewnętrzne, nigdy nie wywoływane z przeglądarki (frontend ich nie używa):
      - `_get_daily_bonus_setting` (pomocnicza dla bonusu dziennego)
      - `abandon_stale_game_rooms` (wywoływana przez cron/base44, nie klienta)
      - `admin_update_user` (nigdy nie używana w frontendzie — panel admina
        korzysta z base44, nie z tego RPC)
      - `calculate_financial_points` (nigdy nie używana w frontendzie)
      - `is_admin` (używana tylko wewnętrznie przez polityki i funkcje)
      Te funkcje tracą EXECUTE dla anon/authenticated — zostaje service_role.

   b) Używane przez frontend z wewnętrznymi zabezpieczeniami (auth.uid(),
      walidacja, limity) — zostają dla `authenticated` zgodnie z projektem, ale
      odbieramy EXECUTE anonowi, który ich nie potrzebuje:
      - `abandon_game_room`, `settle_game_room` (sprawdzają uczestnictwo),
      - `claim_reward`, `spend_points` (konto z auth.uid()),
      - `claim_solo_game_reward` (limity punktowe per gra),
      - `claim_daily_login_bonus`, `get_daily_bonus_status` (auth.uid()),
      - `sync_game_achievements` (auth.uid()),
      - `determine_highest_loan_winner` (panel admina),
      - `cashback_request_payout` (auth.uid() + saldo).

   Ostrzeżenia dla tej grupy (b) są zamierzone — funkcje muszą być dostępne
   dla zalogowanych, a bezpieczeństwo sprawdzają wewnątrz.

2. Zmiany
   - REVOKE EXECUTE dla anon i authenticated na funkcjach z grupy (a) + GRANT
     dla service_role.
   - REVOKE EXECUTE dla anon na funkcjach z grupy (b).
   - `game_room_secrets` (flotki graczy — dane prywatne): brak polityk = domyślna
     odmowa dostępu przez API; dodajemy jawną politykę deny-all (FOR SELECT
     USING (false)) dla czytelności audytu. Zapisy odbywają się wyłącznie przez
     funkcje serwerowe (bypass RLS jako owner).

3. Bez zmian
   - Schemat tabel, kolumny, funkcje cashback — bez zmian.
*/

-- Grupa (a): wyłącznie serwer
REVOKE EXECUTE ON FUNCTION public._get_daily_bonus_setting(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._get_daily_bonus_setting(text, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.abandon_stale_game_rooms() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.abandon_stale_game_rooms() TO service_role;

REVOKE EXECUTE ON FUNCTION public.admin_update_user(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid, jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.calculate_financial_points(text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_financial_points(text, numeric) TO service_role;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;

-- Grupa (b): tylko zalogowani
REVOKE EXECUTE ON FUNCTION public.abandon_game_room(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.settle_game_room(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.claim_reward(text, numeric, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.spend_points(numeric, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.claim_solo_game_reward(text, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.claim_daily_login_bonus() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_daily_bonus_status() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sync_game_achievements() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.determine_highest_loan_winner(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.cashback_request_payout(numeric, text, text) FROM PUBLIC, anon;

-- game_room_secrets: jawna odmowa dla API (dane flotek tylko przez funkcje serwerowe)
DROP POLICY IF EXISTS "secrets_deny_all" ON public.game_room_secrets;
CREATE POLICY "secrets_deny_all" ON public.game_room_secrets
FOR SELECT
TO anon, authenticated
USING (false);
