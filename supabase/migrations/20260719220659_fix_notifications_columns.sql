/*
# Fix notifications inserts: use only existing columns

The auto_enroll trigger and partner-postback edge function insert into
public.notifications with a `reference_type` column that does not exist.
The notifications table only has: id, user_id, title, message, type,
is_read, link, created_by, created_date, updated_date.

This migration re-creates the trigger function without reference_type.
*/

CREATE OR REPLACE FUNCTION public.auto_enroll_confirmed_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_contest_id UUID;
BEGIN
  IF NEW.status = 'confirmed' AND (OLD IS NULL OR OLD.status <> 'confirmed') THEN
    SELECT id INTO v_contest_id
      FROM public.contests
      WHERE status = 'active'
        AND (end_date IS NULL OR end_date > now())
      ORDER BY created_date DESC
      LIMIT 1;

    IF v_contest_id IS NOT NULL THEN
      INSERT INTO public.contest_participants (contest_id, user_id, source, entry_reason, partner_slug)
      VALUES (v_contest_id, NEW.user_id, 'confirmed_transaction',
              COALESCE(NEW.action_description, 'Potwierdzona transakcja partnerska'),
              NEW.partner_slug)
      ON CONFLICT (contest_id, user_id) DO NOTHING;

      INSERT INTO public.notifications (user_id, type, title, message, is_read, created_date, updated_date)
      SELECT NEW.user_id, 'achievement', 'Automatycznie dołączyłeś do konkursu!',
             CONCAT('Twoja potwierdzona transakcja (', COALESCE(NEW.partner_slug,'partner'),
             ') zakwalifikowała Cię do trwającego konkursu.'), false, now(), now()
      WHERE NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = NEW.user_id AND n.title = 'Automatycznie dołączyłeś do konkursu!'
          AND n.created_date > now() - interval '1 hour'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.auto_enroll_confirmed_user() FROM anon, authenticated;
