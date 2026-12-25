-- Panel Partnerzy: odczyt/zapis api_key i api_secret przez RPC (moderator = is_admin).

ALTER TABLE public.partner_programs
  ADD COLUMN IF NOT EXISTS admin_notes text;

CREATE OR REPLACE FUNCTION public.admin_get_partner_credentials(p_program_id uuid)
RETURNS TABLE (api_key text, api_secret text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień moderatora.';
  END IF;
  RETURN QUERY
    SELECT pp.api_key, pp.api_secret
    FROM public.partner_programs pp
    WHERE pp.id = p_program_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_partner_credentials(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_partner_credentials(uuid) TO authenticated;

-- Zapis programu partnerskiego (w tym dane API) — omija ograniczenia kolumn SELECT na tabeli.
CREATE OR REPLACE FUNCTION public.admin_save_partner_program(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_id uuid;
  v_slug text;
  v_name text;
  v_key text;
  v_secret text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień moderatora.';
  END IF;

  v_slug := nullif(btrim(p_payload->>'slug'), '');
  IF v_slug IS NULL THEN
    RAISE EXCEPTION 'Pole slug jest wymagane.';
  END IF;

  v_name := nullif(btrim(p_payload->>'name'), '');
  v_key := nullif(btrim(p_payload->>'api_key'), '');
  v_secret := nullif(btrim(p_payload->>'api_secret'), '');

  SELECT id INTO v_id FROM public.partner_programs WHERE slug = v_slug LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO public.partner_programs (
      slug,
      name,
      description,
      api_url,
      api_key,
      api_secret,
      points_multiplier,
      default_points_per_action,
      admin_notes,
      is_enabled,
      status,
      updated_date
    ) VALUES (
      v_slug,
      coalesce(v_name, v_slug),
      p_payload->>'description',
      nullif(btrim(p_payload->>'api_url'), ''),
      v_key,
      v_secret,
      coalesce(nullif(p_payload->>'points_multiplier', '')::numeric, 1),
      coalesce(nullif(p_payload->>'default_points_per_action', '')::integer, 100),
      nullif(btrim(p_payload->>'admin_notes'), ''),
      coalesce((p_payload->>'is_enabled')::boolean, false),
      'active',
      now()
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.partner_programs
    SET
      name = coalesce(v_name, name),
      description = coalesce(p_payload->>'description', description),
      api_url = coalesce(nullif(btrim(p_payload->>'api_url'), ''), api_url),
      api_key = CASE WHEN v_key IS NOT NULL THEN v_key ELSE api_key END,
      api_secret = CASE WHEN v_secret IS NOT NULL THEN v_secret ELSE api_secret END,
      points_multiplier = coalesce(nullif(p_payload->>'points_multiplier', '')::numeric, points_multiplier),
      default_points_per_action = coalesce(
        nullif(p_payload->>'default_points_per_action', '')::integer,
        default_points_per_action
      ),
      admin_notes = coalesce(nullif(btrim(p_payload->>'admin_notes'), ''), admin_notes),
      is_enabled = coalesce((p_payload->>'is_enabled')::boolean, is_enabled),
      updated_date = now()
    WHERE id = v_id;
  END IF;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_save_partner_program(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_partner_program(jsonb) TO authenticated;