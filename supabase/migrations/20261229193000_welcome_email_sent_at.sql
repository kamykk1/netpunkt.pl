-- Idempotentny mail powitalny: jedna wysyłka na konto (edge send-welcome-email).

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS welcome_email_sent_at timestamptz;

COMMENT ON COLUMN public.user_profiles.welcome_email_sent_at IS
  'Czas wysłania szablonu welcome (Resend); NULL = jeszcze nie wysłano.';