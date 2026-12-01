-- Przygotowanie świeżej bazy pod migracje netpunkt.
-- Publikacja realtime jest wymagana przez migracje, nawet gdy serwis realtime nie działa.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

-- Konto z migracji produkcyjnej (profil Piotra Kameckiego) musi istnieć w auth.users,
-- inaczej klucz obcy user_profiles.id przerywa wgrywanie schematu.
-- To nie jest konto do logowania w środowisku testowym.
INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change
)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  '7588d989-55ac-42aa-bd83-e63265561a84',
  'authenticated',
  'authenticated',
  'p.kamecki@o2.pl',
  '',
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Piotr Kamecki"}'::jsonb,
  now(),
  now(),
  '',
  '',
  '',
  ''
)
ON CONFLICT (id) DO NOTHING;
