/*
  Czat w grach — wysyłka wyłącznie przez edge send-game-chat (moderacja serwerowa).
  Klient nie może wstawiać wierszy bezpośrednio do game_chats.
*/

DROP POLICY IF EXISTS chats_insert ON public.game_chats;
DROP POLICY IF EXISTS "chats_insert" ON public.game_chats;

CREATE POLICY chats_insert ON public.game_chats
  FOR INSERT TO authenticated
  WITH CHECK (false);