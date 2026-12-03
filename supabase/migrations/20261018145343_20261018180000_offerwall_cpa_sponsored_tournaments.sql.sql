/*
# Offerwall CPA + Sponsorowane turnieje gier

## CZĘŚĆ 1: Offerwall CPA (ankiety, oferty, downloady)
### Nowe tabele:
- offerwall_networks — konfiguracja sieci CPA (CPX Research, OfferToro, Ayet Studios)
- offerwall_offers — katalog ofert synchronizowanych z sieci CPA
- offerwall_completions — ukończone oferty przez użytkowników (z deduplikacją)

### Funkcje:
- award_offerwall_points(p_completion_id) — nalicza punkty za ukończoną ofertę (idempotentna)

## CZĘŚĆ 2: Sponsorowane turnieje gier
### Modyfikacje tabel:
- tournaments: +sponsor_name, +sponsor_logo_url, +sponsor_url, +sponsor_prize_pool_pln, +is_sponsored

## Bezpieczeństwo:
- RLS: offerwall_networks — admin-only CRUD, SELECT authenticated
- offerwall_offers — SELECT authenticated, admin-only INSERT/UPDATE/DELETE
- offerwall_completions — SELECT own rows, INSERT own, admin-only UPDATE/DELETE
- Funkcje SECURITY DEFINER, SET search_path
*/

-- ============================================================
-- CZĘŚĆ 1: OFFERWALL CPA
-- ============================================================

-- 1a. Tabela: offerwall_networks
CREATE TABLE IF NOT EXISTS offerwall_networks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  api_key text,
  api_secret text,
  publisher_id text,
  postback_secret text,
  points_multiplier numeric NOT NULL DEFAULT 1.0,
  is_active boolean NOT NULL DEFAULT true,
  widget_url text,
  description text,
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE offerwall_networks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own_select" ON offerwall_networks;
-- Sekrety sieci widoczne tylko dla moderatorów (pełna lista: migracja offerwall_security_hardening).
CREATE POLICY "own_select" ON offerwall_networks FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "own_insert" ON offerwall_networks;
CREATE POLICY "own_insert" ON offerwall_networks FOR INSERT TO authenticated WITH CHECK (is_admin());

DROP POLICY IF EXISTS "own_update" ON offerwall_networks;
CREATE POLICY "own_update" ON offerwall_networks FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "own_delete" ON offerwall_networks;
CREATE POLICY "own_delete" ON offerwall_networks FOR DELETE TO authenticated USING (is_admin());

-- 1b. Tabela: offerwall_offers
CREATE TABLE IF NOT EXISTS offerwall_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id uuid REFERENCES offerwall_networks(id) ON DELETE CASCADE,
  network_slug text,
  external_offer_id text,
  title text NOT NULL,
  description text,
  category text,
  payout_usd numeric,
  points_reward integer NOT NULL DEFAULT 0,
  countries text,
  device_type text,
  icon_url text,
  offer_url text,
  estimated_minutes integer,
  difficulty text DEFAULT 'easy',
  is_active boolean NOT NULL DEFAULT true,
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE offerwall_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "oof_select" ON offerwall_offers;
CREATE POLICY "oof_select" ON offerwall_offers FOR SELECT TO authenticated USING (is_active = true);

DROP POLICY IF EXISTS "oof_insert" ON offerwall_offers;
CREATE POLICY "oof_insert" ON offerwall_offers FOR INSERT TO authenticated WITH CHECK (is_admin());

DROP POLICY IF EXISTS "oof_update" ON offerwall_offers;
CREATE POLICY "oof_update" ON offerwall_offers FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "oof_delete" ON offerwall_offers;
CREATE POLICY "oof_delete" ON offerwall_offers FOR DELETE TO authenticated USING (is_admin());

CREATE INDEX IF NOT EXISTS idx_oof_network ON offerwall_offers(network_id);
CREATE INDEX IF NOT EXISTS idx_oof_category ON offerwall_offers(category);
CREATE UNIQUE INDEX IF NOT EXISTS idx_oof_network_external ON offerwall_offers(network_id, external_offer_id) WHERE external_offer_id IS NOT NULL;

-- 1c. Tabela: offerwall_completions
CREATE TABLE IF NOT EXISTS offerwall_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  offer_id uuid REFERENCES offerwall_offers(id) ON DELETE SET NULL,
  network_id uuid REFERENCES offerwall_networks(id) ON DELETE SET NULL,
  network_slug text,
  external_offer_id text,
  external_transaction_id text,
  title text,
  points_reward integer NOT NULL DEFAULT 0,
  payout_usd numeric,
  status text DEFAULT 'completed',
  ip_address text,
  user_agent text,
  completed_at timestamptz DEFAULT now(),
  created_date timestamptz DEFAULT now(),
  updated_date timestamptz DEFAULT now()
);

ALTER TABLE offerwall_completions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "oc_select" ON offerwall_completions;
CREATE POLICY "oc_select" ON offerwall_completions FOR SELECT TO authenticated USING (auth.uid() = user_id OR is_admin());

DROP POLICY IF EXISTS "oc_insert" ON offerwall_completions;
-- Ukończenia zapisuje wyłącznie postback (service role).
CREATE POLICY "oc_insert" ON offerwall_completions FOR INSERT TO authenticated WITH CHECK (false);

DROP POLICY IF EXISTS "oc_update" ON offerwall_completions;
CREATE POLICY "oc_update" ON offerwall_completions FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "oc_delete" ON offerwall_completions;
CREATE POLICY "oc_delete" ON offerwall_completions FOR DELETE TO authenticated USING (is_admin());

CREATE UNIQUE INDEX IF NOT EXISTS idx_oc_external_tx ON offerwall_completions(external_transaction_id) WHERE external_transaction_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_oc_user_id ON offerwall_completions(user_id);
CREATE INDEX IF NOT EXISTS idx_oc_status ON offerwall_completions(status);

-- 1d. Funkcja: award_offerwall_points
CREATE OR REPLACE FUNCTION award_offerwall_points(p_completion_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  comp record;
  v_points integer;
BEGIN
  SELECT * INTO comp FROM offerwall_completions WHERE id = p_completion_id;
  IF NOT FOUND THEN RETURN 0; END IF;
  IF comp.status = 'awarded' THEN RETURN comp.points_reward; END IF;

  v_points := comp.points_reward;
  IF v_points <= 0 THEN RETURN 0; END IF;

  UPDATE user_profiles
    SET points_balance = points_balance + v_points,
        total_points_earned = COALESCE(total_points_earned, 0) + v_points,
        updated_date = now()
    WHERE id = comp.user_id;

  INSERT INTO points_history (user_id, points_amount, transaction_type, description, reference_id, reference_type)
  VALUES (comp.user_id, v_points, 'earn',
    CONCAT('Offerwall: ', COALESCE(comp.title, comp.network_slug, 'oferta')),
    p_completion_id::text, 'offerwall_completion');

  UPDATE offerwall_completions SET status = 'awarded', updated_date = now() WHERE id = p_completion_id;

  RETURN v_points;
END;
$$;

REVOKE ALL ON FUNCTION public.award_offerwall_points(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_offerwall_points(uuid) TO service_role;

-- ============================================================
-- CZĘŚĆ 2: SPONSOROWANE TURNIEJE GIER
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tournaments' AND column_name = 'sponsor_name') THEN
    ALTER TABLE tournaments ADD COLUMN sponsor_name text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tournaments' AND column_name = 'sponsor_logo_url') THEN
    ALTER TABLE tournaments ADD COLUMN sponsor_logo_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tournaments' AND column_name = 'sponsor_url') THEN
    ALTER TABLE tournaments ADD COLUMN sponsor_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tournaments' AND column_name = 'sponsor_prize_pool_pln') THEN
    ALTER TABLE tournaments ADD COLUMN sponsor_prize_pool_pln numeric DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tournaments' AND column_name = 'is_sponsored') THEN
    ALTER TABLE tournaments ADD COLUMN is_sponsored boolean DEFAULT false;
  END IF;
END $$;
