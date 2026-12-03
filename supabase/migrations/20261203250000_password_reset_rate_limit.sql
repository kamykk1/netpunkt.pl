/*
  # Limit żądań resetu hasła (anty-spam)
*/

CREATE TABLE IF NOT EXISTS public.password_reset_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.password_reset_attempts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_password_reset_attempts_created
  ON public.password_reset_attempts (created_at);

CREATE INDEX IF NOT EXISTS idx_password_reset_attempts_lookup
  ON public.password_reset_attempts (email_hash, ip_hash, created_at);

REVOKE ALL ON public.password_reset_attempts FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT ON public.password_reset_attempts TO service_role;