/*
  # F15 — the profile guard bypass is now transaction-local

  Several server-side functions raised `app.bypass_guard` with the third
  `set_config` argument set to false, which makes the setting last for the whole
  database session rather than the current transaction. If such a function
  raised an error after setting it, the bypass stayed active on that pooled
  connection and a later request from any member could update guarded profile
  columns directly.

  This rewrites the existing function bodies in place, changing only the scope
  argument, so behaviour is otherwise identical.
*/

DO $$
DECLARE
  r record;
  new_def text;
BEGIN
  FOR r IN
    SELECT p.oid, p.proname, pg_get_functiondef(p.oid) AS def
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prokind = 'f'
       AND pg_get_functiondef(p.oid) ~ 'set_config\(\s*''app\.bypass_guard'''
  LOOP
    new_def := regexp_replace(
      r.def,
      '(set_config\(\s*''app\.bypass_guard''\s*,\s*''[a-z]+''\s*,\s*)false(\s*\))',
      '\1true\2',
      'g'
    );
    IF new_def IS DISTINCT FROM r.def THEN
      EXECUTE new_def;
      RAISE NOTICE 'bypass_guard scoped to transaction in %', r.proname;
    END IF;
  END LOOP;
END $$;
