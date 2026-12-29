ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS welcome_advertiser_email_sent_at timestamptz;

COMMENT ON COLUMN public.user_profiles.welcome_advertiser_email_sent_at IS
  'Czas wysłania szablonu welcome_advertiser (Resend); NULL = jeszcze nie wysłano.';