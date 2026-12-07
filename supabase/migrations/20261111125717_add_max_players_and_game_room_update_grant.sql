/*
# Fix multiplayer room creation and joining

1. Modified Tables
- `game_rooms`: added `max_players` (integer, default 2). The room form sends this value when creating a room (e.g. Ludo supports 2-4 players), but the column was missing, so room creation failed.

2. Security
- Dołączenie i rozgrywka odbywają się przez edge `game-action` (service_role), bez UPDATE z przeglądarki.
*/

ALTER TABLE game_rooms ADD COLUMN IF NOT EXISTS max_players integer NOT NULL DEFAULT 2;

-- UPDATE na game_rooms celowo nie jest przyznawane authenticated (integralność zakładów).
