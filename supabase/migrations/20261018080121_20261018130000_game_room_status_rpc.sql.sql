/*
# Game room status transition RPC

## Purpose
The `game_security_hardening` migration revoked UPDATE on `status` and `winner_id`
from the `authenticated` role so players cannot force-win games. However, legitimate
client flows still need to:
1. Abandon a waiting room (player leaves before game starts)
2. Mark a room active when both players are ready (Battleship ready handshake)

## Changes
- Creates `abandon_game_room(p_room_id uuid)` SECURITY DEFINER function that:
  - Verifies the caller is a participant in the room
  - Only allows abandonment if status is 'waiting' (no active games)
  - Sets status to 'abandoned'
  - Revokes EXECUTE from anon, grants to authenticated
- Grants UPDATE on `status` column to authenticated ONLY for the 'waiting' → 'active'
  transition via a separate function `activate_game_room(p_room_id uuid)`

## Security
- Both functions check `auth.uid()` is a participant
- `abandon_game_room` only works on 'waiting' rooms (can't abandon active games to force-cancel)
- `activate_game_room` only works on 'waiting' rooms, sets status to 'active'
- Both are SECURITY DEFINER with fixed search_path
*/

CREATE OR REPLACE FUNCTION public.abandon_game_room(p_room_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_room public.game_rooms%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game room not found';
  END IF;

  IF v_user != v_room.player1_id AND v_user != v_room.player2_id THEN
    RAISE EXCEPTION 'You are not a participant in this room';
  END IF;

  IF v_room.status != 'waiting' THEN
    RAISE EXCEPTION 'Can only abandon waiting rooms';
  END IF;

  UPDATE public.game_rooms
  SET status = 'abandoned', updated_date = now()
  WHERE id = p_room_id AND status = 'waiting';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.abandon_game_room FROM anon;
GRANT EXECUTE ON FUNCTION public.abandon_game_room TO authenticated;

CREATE OR REPLACE FUNCTION public.activate_game_room(p_room_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_room public.game_rooms%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game room not found';
  END IF;

  IF v_user != v_room.player1_id AND v_user != v_room.player2_id THEN
    RAISE EXCEPTION 'You are not a participant in this room';
  END IF;

  IF v_room.status != 'waiting' THEN
    RAISE EXCEPTION 'Can only activate waiting rooms';
  END IF;

  UPDATE public.game_rooms
  SET status = 'active', updated_date = now()
  WHERE id = p_room_id AND status = 'waiting';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.activate_game_room FROM anon;
GRANT EXECUTE ON FUNCTION public.activate_game_room TO authenticated;
