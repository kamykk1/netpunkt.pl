/*
# Fix multiplayer room creation and joining

1. Modified Tables
- `game_rooms`: added `max_players` (integer, default 2). The room form sends this value when creating a room (e.g. Ludo supports 2-4 players), but the column was missing, so room creation failed.

2. Security
- Granted UPDATE on `game_rooms` to `authenticated`. Players must update their room when joining and during play. Access is still limited by the existing `rooms_update` policy, which only allows the room creator, the two players, or an admin to change a row.
*/

ALTER TABLE game_rooms ADD COLUMN IF NOT EXISTS max_players integer NOT NULL DEFAULT 2;

GRANT UPDATE ON game_rooms TO authenticated;
