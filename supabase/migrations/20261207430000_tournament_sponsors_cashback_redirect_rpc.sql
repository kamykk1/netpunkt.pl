-- Baza sponsorów turniejów + RPC przekierowania cashback (fallback gdy edge POST zwraca 405).

CREATE TABLE IF NOT EXISTS public.tournament_sponsors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  logo_url text,
  website_url text,
  default_prize_pool_pln numeric NOT NULL DEFAULT 0,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tournament_sponsors_active_idx ON public.tournament_sponsors (is_active, sort_order);

ALTER TABLE public.tournament_sponsors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tournament_sponsors_select ON public.tournament_sponsors;
CREATE POLICY tournament_sponsors_select ON public.tournament_sponsors
  FOR SELECT TO authenticated
  USING (is_active OR public.is_admin());

DROP POLICY IF EXISTS tournament_sponsors_admin_write ON public.tournament_sponsors;
CREATE POLICY tournament_sponsors_admin_write ON public.tournament_sponsors
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT ON public.tournament_sponsors TO authenticated;
GRANT ALL ON public.tournament_sponsors TO service_role;

-- Budowa linku afiliacyjnego (logika jak cashback-redirect edge).
CREATE OR REPLACE FUNCTION public.cashback_build_affiliate_url(
  p_affiliate_url text,
  p_subid_param text,
  p_subid_position text,
  p_subid_template text,
  p_click_id text
) RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_base text;
  v_tpl text;
  v_param text;
  v_pos text;
  v_click text;
  v_built text;
BEGIN
  v_base := btrim(coalesce(p_affiliate_url, ''));
  IF v_base = '' OR v_base !~* '^https?://' THEN
    RETURN NULL;
  END IF;
  v_tpl := coalesce(nullif(btrim(p_subid_template), ''), '{CLICK_ID}');
  v_param := coalesce(nullif(btrim(p_subid_param), ''), 'subid');
  v_pos := lower(coalesce(nullif(btrim(p_subid_position), ''), 'query'));
  v_click := coalesce(p_click_id, '');

  IF v_tpl <> '{CLICK_ID}' AND position(v_tpl in v_base) > 0 THEN
    v_built := replace(v_base, v_tpl, v_click);
    IF v_built ~* '^https?://' THEN
      RETURN v_built;
    END IF;
    RETURN NULL;
  END IF;

  IF v_pos = 'path' THEN
    IF right(v_base, 1) <> '/' THEN
      v_base := v_base || '/';
    END IF;
    v_built := v_base || v_click;
    IF v_built ~* '^https?://' THEN
      RETURN v_built;
    END IF;
    RETURN NULL;
  END IF;

  IF position('?' in v_base) > 0 THEN
    RETURN v_base || '&' || v_param || '=' || v_click;
  END IF;
  RETURN v_base || '?' || v_param || '=' || v_click;
END;
$$;

REVOKE ALL ON FUNCTION public.cashback_build_affiliate_url(text, text, text, text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.cashback_start_redirect(p_store_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_store public.cashback_stores%ROWTYPE;
  v_click_uuid uuid := gen_random_uuid();
  v_redirect text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'Brak autoryzacji. Zaloguj się, aby aktywować cashback.');
  END IF;
  IF p_store_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Nieprawidłowy identyfikator sklepu.');
  END IF;

  SELECT * INTO v_store FROM public.cashback_stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Nie znaleziono sklepu.');
  END IF;
  IF NOT v_store.is_active THEN
    RETURN jsonb_build_object('error', 'Ten sklep jest tymczasowo wyłączony.');
  END IF;

  INSERT INTO public.cashback_clicks (user_id, store_id, click_id)
  VALUES (v_uid, p_store_id, v_click_uuid);

  v_redirect := public.cashback_build_affiliate_url(
    v_store.affiliate_url,
    v_store.subid_param,
    v_store.subid_position,
    v_store.subid_template,
    v_click_uuid::text
  );

  IF v_redirect IS NULL OR v_redirect !~* '^https?://' THEN
    RETURN jsonb_build_object('error', 'Nieprawidłowy adres partnerski sklepu.');
  END IF;

  RETURN jsonb_build_object(
    'click_id', v_click_uuid,
    'redirect_url', v_redirect
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cashback_start_redirect(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cashback_start_redirect(uuid) TO authenticated;