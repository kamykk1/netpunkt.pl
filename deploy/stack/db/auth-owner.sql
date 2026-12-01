-- Obraz Postgresa tworzy funkcje auth.* jako inny właściciel.
-- GoTrue musi móc je podmienić swoimi migracjami.
ALTER SCHEMA auth OWNER TO supabase_auth_admin;
GRANT ALL ON SCHEMA auth TO supabase_auth_admin;
GRANT ALL ON ALL TABLES IN SCHEMA auth TO supabase_auth_admin;
GRANT ALL ON ALL SEQUENCES IN SCHEMA auth TO supabase_auth_admin;
GRANT ALL ON ALL ROUTINES IN SCHEMA auth TO supabase_auth_admin;

DO $$
DECLARE
  obiekt record;
BEGIN
  FOR obiekt IN
    SELECT p.oid::regprocedure AS funkcja
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth'
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO supabase_auth_admin', obiekt.funkcja);
  END LOOP;

  FOR obiekt IN
    SELECT c.relname, c.relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth'
      AND c.relkind IN ('r', 'p', 'S')
  LOOP
    IF obiekt.relkind = 'S' THEN
      EXECUTE format('ALTER SEQUENCE auth.%I OWNER TO supabase_auth_admin', obiekt.relname);
    ELSE
      EXECUTE format('ALTER TABLE auth.%I OWNER TO supabase_auth_admin', obiekt.relname);
    END IF;
  END LOOP;
END $$;
