/*
  Publikacja / security review:
  - game_rooms: brak UPDATE z klienta (trigger + REVOKE + usunięcie policies).
  - Nie zmienia logiki edge game-action (service_role omija trigger).
*/

DROP POLICY IF EXISTS rooms_update ON public.game_rooms;
DROP POLICY IF EXISTS "rooms_update" ON public.game_rooms;

REVOKE UPDATE ON TABLE public.game_rooms FROM authenticated;
REVOKE UPDATE (player1_login, player2_login) ON public.game_rooms FROM authenticated;

CREATE OR REPLACE FUNCTION public.game_rooms_reject_client_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Aktualizacja pokoju gry dozwolona wyłącznie po stronie serwera.';
END;
$function$;

DROP TRIGGER IF EXISTS game_rooms_reject_client_update ON public.game_rooms;
CREATE TRIGGER game_rooms_reject_client_update
  BEFORE UPDATE ON public.game_rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.game_rooms_reject_client_update();