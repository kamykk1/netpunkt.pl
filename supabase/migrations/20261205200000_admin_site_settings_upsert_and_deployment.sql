/*
  Admin: zapis ustawień (w tym affiliate cashback) + kolejka aktualizacji aplikacji na VPS.
*/

CREATE OR REPLACE FUNCTION public.admin_upsert_site_setting(
  p_key text,
  p_value text,
  p_category text DEFAULT 'admin'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;
  IF COALESCE(trim(p_key), '') = '' THEN
    RAISE EXCEPTION 'Brak klucza ustawienia';
  END IF;
  IF length(p_key) > 200 THEN
    RAISE EXCEPTION 'Klucz ustawienia jest zbyt długi';
  END IF;

  INSERT INTO public.site_settings (
    setting_key, setting_value, setting_type, category, description, created_date, updated_date
  )
  VALUES (
    trim(p_key),
    COALESCE(p_value, ''),
    'text',
    COALESCE(nullif(trim(p_category), ''), 'admin'),
    'Ustawione z panelu administracyjnego',
    now(),
    now()
  )
  ON CONFLICT (setting_key) DO UPDATE
    SET setting_value = EXCLUDED.setting_value,
        updated_date = now();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_upsert_site_setting(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_site_setting(text, text, text) TO authenticated;

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('cashback_sync_program_ids_admitad', '', 'text', 'cashback', 'Admitad: filtr programów'),
  ('cashback_sync_program_ids_awin', '', 'text', 'cashback', 'Awin: filtr programów'),
  ('cashback_sync_program_ids_tradedoubler', '', 'text', 'cashback', 'TradeDoubler: filtr feedów'),
  ('cashback_sync_program_ids_mylead', '', 'text', 'cashback', 'MyLead: kampania'),
  ('cashback_sync_mylead', 'false', 'boolean', 'cashback', 'Sync MyLead'),
  ('mylead_api_key', '', 'text', 'cashback', 'MyLead API key'),
  ('mylead_campaign_id', '', 'text', 'cashback', 'MyLead campaign'),
  ('awin_publisher_id', '', 'text', 'cashback', 'Awin publisher id'),
  ('tradedoubler_site_id', '', 'text', 'cashback', 'TradeDoubler site id'),
  ('tradedoubler_vouchers_token', '', 'text', 'cashback', 'TradeDoubler vouchers token'),
  ('app_deployed_git_sha', '', 'text', 'deployment', 'SHA wdrożonego kodu na VPS'),
  ('app_deployed_at', '', 'text', 'deployment', 'Czas ostatniego wdrożenia'),
  ('app_deployed_branch', 'main', 'text', 'deployment', 'Gałąź Git na VPS')
ON CONFLICT (setting_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.deployment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  log_excerpt text,
  started_at timestamptz,
  finished_at timestamptz,
  created_date timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.deployment_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS deployment_requests_select ON public.deployment_requests;
CREATE POLICY deployment_requests_select ON public.deployment_requests
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS deployment_requests_insert ON public.deployment_requests;
CREATE POLICY deployment_requests_insert ON public.deployment_requests
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() AND requested_by = auth.uid());

REVOKE ALL ON public.deployment_requests FROM anon;
GRANT SELECT, INSERT ON public.deployment_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.request_app_deployment()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_running int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  SELECT count(*)::int INTO v_running
    FROM public.deployment_requests
    WHERE status IN ('pending', 'running');

  IF v_running > 0 THEN
    RAISE EXCEPTION 'Aktualizacja jest już w kolejce lub w toku';
  END IF;

  INSERT INTO public.deployment_requests (requested_by, status)
  VALUES (auth.uid(), 'pending')
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.request_app_deployment() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_app_deployment() TO authenticated;