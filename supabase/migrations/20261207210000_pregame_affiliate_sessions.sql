/*
  Sesje reklam przed grą — statystyki wyświetleń i kliknięć (monetyzacja Admitad / MyLead).
*/

CREATE TABLE IF NOT EXISTS public.pregame_ad_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_context text,
  offer_id uuid REFERENCES public.affiliate_offers(id) ON DELETE SET NULL,
  source_network text,
  tracking_subid text,
  duration_required_sec integer NOT NULL DEFAULT 8,
  clicked boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pregame_ad_sessions_user_day
  ON public.pregame_ad_sessions (user_id, created_date DESC);

ALTER TABLE public.pregame_ad_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pregame_ad_sessions_select_own ON public.pregame_ad_sessions;
CREATE POLICY pregame_ad_sessions_select_own ON public.pregame_ad_sessions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.pregame_ad_sessions FROM authenticated, anon;