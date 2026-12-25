-- ComperiaLead: API zamiast samego XML; wygaszanie wiszących wdrożeń

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('cl_data_source', 'api', 'text', 'comperialead', 'Źródło ofert: api lub xml'),
  ('cl_api_base_url', 'https://finapi.comperialead.pl', 'text', 'comperialead', 'Baza URL API ComperiaLead'),
  ('cl_publisher_domain', 'https://kamykk1.produktyfinansowe.pl', 'text', 'comperialead', 'Domena wydawcy (Plugin-Domain)'),
  ('cl_api_token', '', 'text', 'comperialead', 'Wspólny token API (opcjonalnie)'),
  ('cl_api_key_kredyt_gotowkowy', '', 'text', 'comperialead', 'Token API — kredyty gotówkowe'),
  ('cl_api_key_kredyt_konsolidacyjny', '', 'text', 'comperialead', 'Token API — kredyty konsolidacyjne'),
  ('cl_api_key_konto_osobiste', '', 'text', 'comperialead', 'Token API — konta osobiste'),
  ('cl_api_key_konto_firmowe', '', 'text', 'comperialead', 'Token API — konta firmowe'),
  ('cl_api_key_konto_oszczednosciowe', '', 'text', 'comperialead', 'Token API — konta oszczędnościowe'),
  ('cl_api_key_lokata', '', 'text', 'comperialead', 'Token API — lokaty'),
  ('cl_api_key_kredyt_hipoteczny', '', 'text', 'comperialead', 'Token API — kredyty hipoteczne')
ON CONFLICT (setting_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.expire_stale_deployment_requests(p_max_hours int DEFAULT 3)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_n int;
BEGIN
  UPDATE public.deployment_requests
  SET
    status = 'failed',
    finished_at = COALESCE(finished_at, now()),
    log_excerpt = COALESCE(NULLIF(trim(log_excerpt), ''), 'Przekroczono czas oczekiwania (status running/pending).')
  WHERE status IN ('pending', 'running')
    AND COALESCE(started_at, created_date) < (now() - make_interval(hours => GREATEST(1, LEAST(p_max_hours, 24))));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_deployment_requests(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_stale_deployment_requests(int) TO authenticated;

-- Lobby gier: nie ujawniaj loginów w publicznej liście oczekujących pokoi
CREATE OR REPLACE FUNCTION public.list_public_waiting_game_rooms(p_limit int DEFAULT 40)
RETURNS TABLE (
  id uuid,
  game_type text,
  game_mode text,
  player1_id text,
  player1_name text,
  player2_id text,
  player2_name text,
  player1_login text,
  player2_login text,
  status text,
  winner_id text,
  bet_points numeric,
  current_turn text,
  chat_enabled boolean,
  is_private boolean,
  time_per_move integer,
  point_limit numeric,
  player1_elo numeric,
  player2_elo numeric,
  max_players integer,
  created_by uuid,
  created_date timestamptz,
  updated_date timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    gr.id,
    gr.game_type,
    gr.game_mode,
    gr.player1_id,
    gr.player1_name,
    gr.player2_id,
    gr.player2_name,
    NULL::text AS player1_login,
    NULL::text AS player2_login,
    gr.status,
    gr.winner_id,
    gr.bet_points,
    gr.current_turn,
    gr.chat_enabled,
    gr.is_private,
    gr.time_per_move,
    gr.point_limit,
    gr.player1_elo,
    gr.player2_elo,
    gr.max_players,
    gr.created_by,
    gr.created_date,
    gr.updated_date
  FROM public.game_rooms gr
  WHERE gr.status = 'waiting'
    AND COALESCE(gr.is_private, false) = false
    AND gr.created_date > (now() - interval '72 hours')
  ORDER BY gr.created_date DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 40), 100));
$$;