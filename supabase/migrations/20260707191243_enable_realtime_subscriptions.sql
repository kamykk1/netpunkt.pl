/*
# Enable Supabase Realtime on key tables

## Purpose
Game rooms, game chats, notifications, and tournament participants use
real-time subscriptions (postgres_changes). For these to fire correctly,
each table needs REPLICA IDENTITY FULL so UPDATE/DELETE payloads include
the full row, and each table must be added to the supabase_realtime publication.

## Tables affected
- game_rooms (multiplayer game state sync)
- game_chats (in-game chat messages)
- notifications (push notification delivery)
- tournament_participants (live tournament updates)
*/

ALTER TABLE game_rooms REPLICA IDENTITY FULL;
ALTER TABLE game_chats REPLICA IDENTITY FULL;
ALTER TABLE notifications REPLICA IDENTITY FULL;
ALTER TABLE tournament_participants REPLICA IDENTITY FULL;

DO $$
BEGIN
  -- Add tables to realtime publication if not already present
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'game_rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE game_rooms;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'game_chats'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE game_chats;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'tournament_participants'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE tournament_participants;
  END IF;
END $$;
