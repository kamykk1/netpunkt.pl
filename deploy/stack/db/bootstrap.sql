-- Przygotowanie świeżej bazy pod migracje netpunkt.
-- Publikacja realtime jest wymagana przez migracje, nawet gdy serwis realtime nie działa.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

-- Placeholder auth.users (legacy FK w starych migracjach). Nie jest kontem logowania.
-- Administratora tworzysz: ADMIN_EMAIL=… ADMIN_PASSWORD=… bash deploy/upsert-admin.sh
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
  'bootstrap-placeholder@local.invalid',
  '',
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Bootstrap Placeholder"}'::jsonb,
  now(),
  now(),
  '',
  '',
  '',
  ''
)
ON CONFLICT (id) DO NOTHING;
