/*
# Add optimistic-concurrency version to game rooms

1. Modified Tables
- `game_rooms`: new column `state_version` (integer, not null, default 0).

2. Purpose
- The game server increments this number on every accepted action and only writes when the number still matches what it read. Two simultaneous moves therefore cannot overwrite each other.

3. Security
- No change to policies or grants. Only the server (service role) writes this column.
*/

ALTER TABLE game_rooms ADD COLUMN IF NOT EXISTS state_version integer NOT NULL DEFAULT 0;
