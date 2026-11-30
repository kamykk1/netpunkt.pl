/*
# Server-side game engine support: turn timers, hidden fleets, settlement by server winner

## Summary
All multiplayer game moves now go through the `game-action` edge function, which
validates every move on the server. This migration prepares the database for it.

## 1. Changes to game_rooms
- `turn_started_at` (timestamptz): when the current turn began. Used to enforce the per-move time limit.
- `settled_at` (timestamptz): set once when the stakes and ratings for a finished game are paid out.

## 2. New table game_room_secrets
- Holds hidden data that players must not read, currently Battleship fleets.
- RLS is enabled with no policies and no grants to anon or authenticated, so only the server can read or write it.

## 3. Settlement
- `settle_game_room(uuid)` replaces `record_game_result`. It takes no client-supplied outcome.
- The winner is read from `game_rooms.winner_id`, which only the server sets. Draws have no winner.
- Each finished room is settled once (guarded by `settled_at`), so stakes and ELO cannot be paid twice.

## 4. Removed
- `join_game_room`, `make_game_move`, `record_game_result`, `activate_game_room`: replaced by the edge function.

## Security
- Clients have no UPDATE rights on game_rooms (set earlier).
- Settlement requires a signed-in participant of a finished room.
*/

ALTER TABLE public.game_rooms
  ADD COLUMN IF NOT EXISTS turn_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS settled_at timestamptz;

CREATE TABLE IF NOT EXISTS public.game_room_secrets (
  room_id uuid PRIMARY KEY REFERENCES public.game_rooms(id) ON DELETE CASCADE,
  fleets jsonb NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.game_room_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_room_secrets FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_room_secrets TO service_role;

DROP FUNCTION IF EXISTS public.join_game_room(uuid);
DROP FUNCTION IF EXISTS public.make_game_move(uuid, integer);
DROP FUNCTION IF EXISTS public.activate_game_room(uuid);
DROP FUNCTION IF EXISTS public.record_game_result(uuid, boolean, boolean);

CREATE OR REPLACE FUNCTION public.settle_game_room(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_room public.game_rooms%ROWTYPE;
  v_p1 uuid;
  v_p2 uuid;
  v_opp uuid;
  v_winner uuid;
  v_loser uuid;
  v_bet numeric;
  v_ranked boolean;
  v_my_elo numeric;
  v_opp_elo numeric;
  v_my_score numeric;
  v_my_new numeric;
  v_opp_new numeric;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_room FROM public.game_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game room not found';
  END IF;

  v_p1 := NULLIF(v_room.player1_id, '')::uuid;
  v_p2 := NULLIF(v_room.player2_id, '')::uuid;

  IF v_user IS DISTINCT FROM v_p1 AND v_user IS DISTINCT FROM v_p2 THEN
    RAISE EXCEPTION 'You are not a participant in this game';
  END IF;

  IF v_room.status <> 'finished' THEN
    RAISE EXCEPTION 'Game is not finished';
  END IF;

  IF v_room.settled_at IS NOT NULL THEN
    RETURN jsonb_build_object('already_settled', true, 'elo_change', 0);
  END IF;

  UPDATE public.game_rooms SET settled_at = now() WHERE id = p_room_id;

  v_winner := NULLIF(v_room.winner_id, '')::uuid;
  v_opp := CASE WHEN v_user = v_p1 THEN v_p2 ELSE v_p1 END;
  v_loser := CASE WHEN v_winner IS NULL THEN NULL WHEN v_winner = v_p1 THEN v_p2 ELSE v_p1 END;
  v_bet := GREATEST(0, floor(COALESCE(v_room.bet_points, 0)));
  v_ranked := COALESCE(v_room.game_mode, 'classic') = 'ranked';

  IF v_bet > 0 AND v_winner IS NOT NULL AND v_loser IS NOT NULL THEN
    PERFORM set_config('app.bypass_guard', 'on', true);
    UPDATE public.user_profiles
    SET points_balance = GREATEST(0, COALESCE(points_balance, 0) - v_bet),
        updated_date = now()
    WHERE id = v_loser;
    INSERT INTO public.points_history (user_id, amount, type, description, reference_id)
    VALUES (v_loser, -v_bet, 'game_loss', 'Przegrana stawka w grze', p_room_id::text);
    PERFORM public.award_points_for_user(v_winner, v_bet, 'game_win', 'Wygrana w grze', p_room_id::text);
    PERFORM set_config('app.bypass_guard', 'off', true);
  END IF;

  UPDATE public.user_profiles
  SET games_played = COALESCE(games_played, 0) + 1, updated_date = now()
  WHERE id IN (v_p1, v_p2);

  IF v_winner IS NOT NULL THEN
    UPDATE public.user_profiles
    SET games_won = COALESCE(games_won, 0) + 1, updated_date = now()
    WHERE id = v_winner;
  END IF;

  IF v_ranked AND v_opp IS NOT NULL THEN
    SELECT COALESCE(elo_rating, 1000) INTO v_my_elo FROM public.user_profiles WHERE id = v_user;
    SELECT COALESCE(elo_rating, 1000) INTO v_opp_elo FROM public.user_profiles WHERE id = v_opp;
    v_my_score := CASE WHEN v_winner IS NULL THEN 0.5 WHEN v_winner = v_user THEN 1 ELSE 0 END;
    v_my_new  := GREATEST(0, round(v_my_elo  + 32 * (v_my_score - (1 / (1 + power(10, (v_opp_elo - v_my_elo) / 400))))));
    v_opp_new := GREATEST(0, round(v_opp_elo + 32 * ((1 - v_my_score) - (1 / (1 + power(10, (v_my_elo - v_opp_elo) / 400))))));

    UPDATE public.user_profiles
    SET elo_rating = v_my_new, season_peak_elo = GREATEST(COALESCE(season_peak_elo, 0), v_my_new), updated_date = now()
    WHERE id = v_user;
    UPDATE public.user_profiles
    SET elo_rating = v_opp_new, season_peak_elo = GREATEST(COALESCE(season_peak_elo, 0), v_opp_new), updated_date = now()
    WHERE id = v_opp;

    INSERT INTO public.elo_history (user_id, elo_before, elo_after, change, game_type, opponent_id, result, created_by)
    VALUES (v_user, v_my_elo, v_my_new, v_my_new - v_my_elo, v_room.game_type, v_opp,
            CASE WHEN v_winner IS NULL THEN 'draw' WHEN v_winner = v_user THEN 'win' ELSE 'loss' END, v_user);
    INSERT INTO public.elo_history (user_id, elo_before, elo_after, change, game_type, opponent_id, result, created_by)
    VALUES (v_opp, v_opp_elo, v_opp_new, v_opp_new - v_opp_elo, v_room.game_type, v_user,
            CASE WHEN v_winner IS NULL THEN 'draw' WHEN v_winner = v_opp THEN 'win' ELSE 'loss' END, v_user);
  END IF;

  RETURN jsonb_build_object(
    'winner', v_winner,
    'elo_change', CASE WHEN v_ranked AND v_opp IS NOT NULL THEN (v_my_new - v_my_elo) ELSE 0 END
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.settle_game_room(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.settle_game_room(uuid) TO authenticated;
