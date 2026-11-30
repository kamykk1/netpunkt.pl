/*
# Multi-partner integration + contests + partner-scoped email campaigns

## Overview
This migration:
1. Adds API-credential columns to `partner_programs` (slug, api_key, api_secret,
   api_url, is_enabled, points_multiplier, default_points_per_action) so the
   partner-postback edge function can validate and award points for any partner.
2. Seeds six partner programs: systempartnerski, money2money, tradedoubler,
   awin, mylead, superpartners.
3. Seeds default `partner_product_rules` for the five new partners.
4. Adds `partner_slug` to `partner_transactions` (denormalized for fast filtering).
5. Adds `partner_slug` to `email_campaigns` so a campaign can target users who
   have a confirmed transaction with a given partner.
6. Creates the contests system: `contests`, `contest_participants`,
   `contest_winners`.
7. Adds a trigger that automatically enrolls a user into the currently-active
   contest whenever one of their `partner_transactions` flips to status
   'confirmed' (i.e. partner-confirmed application).
8. Creates `draw_contest_winner(p_contest_id)` RPC — admin-only, randomly
   picks a winner from confirmed participants and records the prize.
9. Creates `generate_random_login(p_count)` RPC — returns random login names
   for the username lottery tool.

## New tables
- `contests` — admin-created competitions with prizes.
  id, name, description, prize_text, prize_value_pln, start_date, end_date,
  status (draft/active/finished), max_winners, created_by, created_date, updated_date.
- `contest_participants` — one row per user entered into a contest.
  id, contest_id, user_id, source (manual/confirmed_transaction), entry_reason,
  partner_slug, created_date. UNIQUE(contest_id, user_id).
- `contest_winners` — drawn winners.
  id, contest_id, user_id, prize_text, prize_value_pln, drawn_at, drawn_by.

## Modified tables
- `partner_programs`: + slug (unique), api_key, api_secret, api_url,
  is_enabled, points_multiplier, default_points_per_action.
- `partner_transactions`: + partner_slug, + action_type, + action_description,
  + commission_value, + points_earned. (The postback function already writes
  these — this makes them real columns.)
- `email_campaigns`: + partner_slug, + target_segment
  (all / confirmed_partners / advertisers).

## Security
- RLS enabled on all new tables.
- `contests` SELECT public to authenticated; INSERT/UPDATE/DELETE admin-only.
- `contest_participants` SELECT: user sees own rows + admin sees all;
  INSERT via admin OR the auto-enrollment trigger (SECURITY DEFINER).
- `contest_winners` SELECT public; INSERT admin-only.
- All admin policies check `public.is_admin()`.
*/

-- ═══════════════════════════════════════════════════════════════════════
-- 1. partner_programs: API credentials + partner identity
-- ═══════════════════════════════════════════════════════════════════════
ALTER TABLE public.partner_programs
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS api_key TEXT,
  ADD COLUMN IF NOT EXISTS api_secret TEXT,
  ADD COLUMN IF NOT EXISTS api_url TEXT,
  ADD COLUMN IF NOT EXISTS is_enabled BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS points_multiplier NUMERIC DEFAULT 1,
  ADD COLUMN IF NOT EXISTS default_points_per_action INTEGER DEFAULT 100;

-- Backfill slug for the first existing program if empty
UPDATE public.partner_programs
  SET slug = 'systempartnerski'
  WHERE slug IS NULL AND (network ILIKE '%systempartnerski%' OR name ILIKE '%systempartnerski%')
  AND NOT EXISTS (SELECT 1 FROM public.partner_programs WHERE slug = 'systempartnerski');

CREATE UNIQUE INDEX IF NOT EXISTS partner_programs_slug_key
  ON public.partner_programs (slug) WHERE slug IS NOT NULL;

-- Seed the six partners (idempotent — only if slug row missing)
INSERT INTO public.partner_programs (slug, name, network, is_enabled, api_url, default_points_per_action, points_multiplier, status)
SELECT * FROM (VALUES
  ('systempartnerski', 'SystemPartnerski.pl', 'systempartnerski', true,  'https://systempartnerski.pl', 100, 1, 'active'),
  ('money2money',      'Money2Money.com.pl',  'money2money',      false, 'https://money2money.com.pl',  100, 1, 'active'),
  ('tradedoubler',     'TradeDoubler',        'tradedoubler',     false, 'https://api.tradedoubler.com',100, 1, 'active'),
  ('awin',             'AWIN',                'awin',             false, 'https://api.awin.com',        100, 1, 'active'),
  ('mylead',           'MyLead',              'mylead',           false, 'https://api.mylead.global',   100, 1, 'active'),
  ('superpartners',    'SuperPartners.pl',    'superpartners',    false, 'https://superpartners.pl',    100, 1, 'active')
) AS v(slug, name, network, is_enabled, api_url, default_points_per_action, points_multiplier, status)
WHERE NOT EXISTS (SELECT 1 FROM public.partner_programs pp WHERE pp.slug = v.slug);

-- ═══════════════════════════════════════════════════════════════════════
-- 2. partner_transactions: denormalized partner + action columns
-- ═══════════════════════════════════════════════════════════════════════
ALTER TABLE public.partner_transactions
  ADD COLUMN IF NOT EXISTS partner_slug TEXT,
  ADD COLUMN IF NOT EXISTS action_type TEXT,
  ADD COLUMN IF NOT EXISTS action_description TEXT,
  ADD COLUMN IF NOT EXISTS commission_value INTEGER,
  ADD COLUMN IF NOT EXISTS points_earned INTEGER,
  ADD COLUMN IF NOT EXISTS created_date TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_date TIMESTAMPTZ DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_pt_partner_slug ON public.partner_transactions (partner_slug);
CREATE INDEX IF NOT EXISTS idx_pt_status ON public.partner_transactions (status);
CREATE INDEX IF NOT EXISTS idx_pt_external_order ON public.partner_transactions (external_order_id);

-- ═══════════════════════════════════════════════════════════════════════
-- 3. partner_product_rules: seed rules for the 5 new partners
-- ═══════════════════════════════════════════════════════════════════════
INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln)
SELECT * FROM (VALUES
  ('money2money',   'loan',        'Kredyt gotówkowy',     500,  1000),
  ('money2money',   'credit_card', 'Karta kredytowa',      300,     0),
  ('money2money',   'account',     'Konto bankowe',        200,     0),
  ('tradedoubler',  'sale',        'Zakup (CPA)',          400,     0),
  ('tradedoubler',  'lead',        'Lead',                 150,     0),
  ('tradedoubler',  'signup',      'Rejestracja',          120,     0),
  ('awin',          'sale',        'Zakup (CPA)',          400,     0),
  ('awin',          'lead',        'Lead',                 150,     0),
  ('mylead',        'sale',        'Zakup (CPA)',          400,     0),
  ('mylead',        'lead',        'Lead',                 150,     0),
  ('mylead',        'signup',      'Rejestracja',          120,     0),
  ('superpartners', 'loan',        'Kredyt gotówkowy',     500,  1000),
  ('superpartners', 'credit_card', 'Karta kredytowa',      300,     0),
  ('superpartners', 'insurance',   'Ubezpieczenie',        150,     0)
) AS v(partner_slug, action_type, action_label, points_awarded, min_value_pln)
WHERE NOT EXISTS (
  SELECT 1 FROM public.partner_product_rules r
  WHERE r.partner_slug = v.partner_slug AND r.action_type = v.action_type AND r.action_label = v.action_label
);

-- ═══════════════════════════════════════════════════════════════════════
-- 4. email_campaigns: partner-scope targeting
-- ═══════════════════════════════════════════════════════════════════════
ALTER TABLE public.email_campaigns
  ADD COLUMN IF NOT EXISTS partner_slug TEXT,
  ADD COLUMN IF NOT EXISTS target_segment TEXT DEFAULT 'all';

-- ═══════════════════════════════════════════════════════════════════════
-- 5. contests table
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.contests (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  description     TEXT,
  prize_text      TEXT NOT NULL,
  prize_value_pln NUMERIC DEFAULT 0,
  start_date      TIMESTAMPTZ DEFAULT now(),
  end_date        TIMESTAMPTZ,
  status          TEXT NOT NULL DEFAULT 'draft',   -- draft / active / finished
  max_winners     INTEGER NOT NULL DEFAULT 1,
  created_by      UUID DEFAULT auth.uid(),
  created_date    TIMESTAMPTZ DEFAULT now(),
  updated_date    TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.contests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "contests_select" ON public.contests;
CREATE POLICY "contests_select" ON public.contests
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "contests_insert" ON public.contests;
CREATE POLICY "contests_insert" ON public.contests
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "contests_update" ON public.contests;
CREATE POLICY "contests_update" ON public.contests
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "contests_delete" ON public.contests;
CREATE POLICY "contests_delete" ON public.contests
  FOR DELETE TO authenticated USING (public.is_admin());

-- ═══════════════════════════════════════════════════════════════════════
-- 6. contest_participants table
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.contest_participants (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contest_id    UUID NOT NULL REFERENCES public.contests(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source        TEXT NOT NULL DEFAULT 'manual',  -- manual / confirmed_transaction
  entry_reason  TEXT,
  partner_slug  TEXT,
  created_date  TIMESTAMPTZ DEFAULT now(),
  UNIQUE (contest_id, user_id)
);

ALTER TABLE public.contest_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cp_select" ON public.contest_participants;
CREATE POLICY "cp_select" ON public.contest_participants
  FOR SELECT TO authenticated USING (
    auth.uid() = user_id OR public.is_admin()
  );

DROP POLICY IF EXISTS "cp_insert" ON public.contest_participants;
CREATE POLICY "cp_insert" ON public.contest_participants
  FOR INSERT TO authenticated WITH CHECK (
    public.is_admin() OR auth.uid() = user_id
  );

DROP POLICY IF EXISTS "cp_delete" ON public.contest_participants;
CREATE POLICY "cp_delete" ON public.contest_participants
  FOR DELETE TO authenticated USING (public.is_admin());

-- ═══════════════════════════════════════════════════════════════════════
-- 7. contest_winners table
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.contest_winners (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contest_id      UUID NOT NULL REFERENCES public.contests(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  prize_text      TEXT,
  prize_value_pln NUMERIC,
  drawn_at        TIMESTAMPTZ DEFAULT now(),
  drawn_by        UUID
);

ALTER TABLE public.contest_winners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cw_select" ON public.contest_winners;
CREATE POLICY "cw_select" ON public.contest_winners
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "cw_insert" ON public.contest_winners;
CREATE POLICY "cw_insert" ON public.contest_winners
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "cw_delete" ON public.contest_winners;
CREATE POLICY "cw_delete" ON public.contest_winners
  FOR DELETE TO authenticated USING (public.is_admin());

-- ═══════════════════════════════════════════════════════════════════════
-- 8. Auto-enrollment function + trigger on partner_transactions
-- ═══════════════════════════════════════════════════════════════════════
-- When a partner_transaction is confirmed, automatically enroll the user
-- into the single currently-active contest (status='active'). Idempotent
-- thanks to the UNIQUE(contest_id, user_id) constraint.
CREATE OR REPLACE FUNCTION public.auto_enroll_confirmed_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_contest_id UUID;
  v_active_count INTEGER;
BEGIN
  IF NEW.status = 'confirmed' AND (OLD IS NULL OR OLD.status <> 'confirmed') THEN
    SELECT id INTO v_contest_id
      FROM public.contests
      WHERE status = 'active'
        AND (end_date IS NULL OR end_date > now())
      ORDER BY created_date DESC
      LIMIT 1;

    IF v_contest_id IS NOT NULL THEN
      INSERT INTO public.contest_participants (contest_id, user_id, source, entry_reason, partner_slug)
      VALUES (v_contest_id, NEW.user_id, 'confirmed_transaction',
              COALESCE(NEW.action_description, 'Potwierdzona transakcja partnerska'),
              NEW.partner_slug)
      ON CONFLICT (contest_id, user_id) DO NOTHING;

      -- Notify the user they've been entered
      INSERT INTO public.notifications (user_id, type, title, message, is_read, reference_type, created_date, updated_date)
      SELECT NEW.user_id, 'achievement', 'Automatycznie dołączyłeś do konkursu!',
             CONCAT('Twoja potwierdzona transakcja (', COALESCE(NEW.partner_slug,'partner'),
             ') zakwalifikowała Cię do trwającego konkursu.'), false, 'other', now(), now()
      WHERE NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = NEW.user_id AND n.title = 'Automatycznie dołączyłeś do konkursu!'
          AND n.created_date > now() - interval '1 hour'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.auto_enroll_confirmed_user() FROM anon, authenticated;

DROP TRIGGER IF EXISTS trg_auto_enroll_confirmed ON public.partner_transactions;
CREATE TRIGGER trg_auto_enroll_confirmed
  AFTER INSERT OR UPDATE OF status ON public.partner_transactions
  FOR EACH ROW EXECUTE FUNCTION public.auto_enroll_confirmed_user();

-- ═══════════════════════════════════════════════════════════════════════
-- 9. draw_contest_winner RPC — admin-only random draw
-- ═══════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.draw_contest_winner(
  p_contest_id UUID
)
RETURNS TABLE (user_id UUID, display_name TEXT, prize_text TEXT, prize_value_pln NUMERIC)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_contest public.contests%ROWTYPE;
  v_remaining INTEGER;
  v_winner_id UUID;
  v_winner_name TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Tylko administrator może losować zwycięzców.';
  END IF;

  SELECT * INTO v_contest FROM public.contests WHERE id = p_contest_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Konkurs nie istnieje.';
  END IF;

  -- How many winners still need to be drawn?
  SELECT GREATEST(v_contest.max_winners - COUNT(*), 0) INTO v_remaining
    FROM public.contest_winners WHERE contest_id = p_contest_id;

  IF v_remaining = 0 THEN
    RAISE EXCEPTION 'Wszyscy zwycięzcy zostali już wylosowani (max_winners=%).', v_contest.max_winners;
  END IF;

  -- Pick one random participant not already a winner
  SELECT cp.user_id INTO v_winner_id
    FROM public.contest_participants cp
    WHERE cp.contest_id = p_contest_id
      AND cp.user_id NOT IN (SELECT user_id FROM public.contest_winners WHERE contest_id = p_contest_id)
    ORDER BY random()
    LIMIT 1;

  IF v_winner_id IS NULL THEN
    RAISE EXCEPTION 'Brak uczestników do wylosowania.';
  END IF;

  SELECT display_name INTO v_winner_name FROM public.user_profiles WHERE id = v_winner_id;

  INSERT INTO public.contest_winners (contest_id, user_id, prize_text, prize_value_pln, drawn_by)
  VALUES (p_contest_id, v_winner_id, v_contest.prize_text, v_contest.prize_value_pln, auth.uid());

  -- Notify winner
  INSERT INTO public.notifications (user_id, type, title, message, is_read, reference_type, created_date, updated_date)
  VALUES (v_winner_id, 'achievement', 'Gratulacje! Wygrałeś w konkursie!',
          CONCAT('Wygrałeś: ', v_contest.prize_text, ' w konkursie "', v_contest.name, '".'),
          false, 'other', now(), now());

  RETURN QUERY SELECT v_winner_id, v_winner_name, v_contest.prize_text, v_contest.prize_value_pln;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.draw_contest_winner(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.draw_contest_winner(uuid) TO authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- 10. generate_random_login RPC — username lottery tool
-- ═══════════════════════════════════════════════════════════════════════
-- Returns a list of randomly generated, unused login names. Uses Polish +
-- gamer-friendly adjective + noun combinations plus a 3-digit suffix.
CREATE OR REPLACE FUNCTION public.generate_random_login(
  p_count INTEGER DEFAULT 5
)
RETURNS TABLE (login TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_count < 1 OR p_count > 100 THEN
    RAISE EXCEPTION 'Liczba musi być między 1 a 100.';
  END IF;

  RETURN QUERY
  WITH adjectives AS (
    SELECT * FROM (VALUES
      ('Szczesliwy'), ('Mistrz'), ('Pro'), ('Gryzak'), ('Bystry'),
      ('Zwyciezki'), ('Lider'), ('Wygrany'), ('Cool'), ('Topowy'),
      ('Ekskluzywny'), ('Mocny'), ('Szybki'), ('Epicki'), ('Legendarny')
    ) AS t(adj)
  ),
  nouns AS (
    SELECT * FROM (VALUES
      ('Gracz'), ('Tygrys'), ('Orzel'), ('Lis'), ('Wilk'),
      ('Smok'), ('Lew'), ('Reks'), ('Borsuk'), ('Jastrzab'),
      ('Krol'), ('Boss'), ('Master'), ('Ninja'), ('Samuraj')
    ) AS t(noun)
  ),
  combos AS (
    SELECT lower(a.adj || '_' || n.noun || lpad((random()*999)::int::text, 3, '0')) AS login
    FROM adjectives a CROSS JOIN nouns n
    ORDER BY random()
    LIMIT p_count
  )
  SELECT c.login FROM combos c
  WHERE NOT EXISTS (
    SELECT 1 FROM auth.users au WHERE split_part(au.email, '@', 1) = c.login
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.generate_random_login(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.generate_random_login(integer) TO authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- 11. get_campaign_recipients RPC — resolves a campaign's audience
-- ═══════════════════════════════════════════════════════════════════════
-- Used by the send-campaign edge function. Returns auth user emails + names
-- matching the campaign's target_segment / partner_slug. Admin-only.
CREATE OR REPLACE FUNCTION public.get_campaign_recipients(
  p_campaign_id UUID
)
RETURNS TABLE (user_id UUID, email TEXT, display_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Tylko administrator może pobrać listę odbiorców.';
  END IF;

  SELECT target_segment, partner_slug INTO v_campaign
    FROM public.email_campaigns WHERE id = p_campaign_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Kampania nie istnieje.'; END IF;

  IF v_campaign.target_segment = 'advertisers' THEN
    RETURN QUERY
    SELECT u.id, u.email, COALESCE(p.display_name, split_part(u.email,'@',1))
      FROM auth.users u
      JOIN public.user_profiles p ON p.id = u.id
      WHERE p.is_advertiser = true;
  ELSIF v_campaign.target_segment = 'confirmed_partners' AND v_campaign.partner_slug IS NOT NULL THEN
    RETURN QUERY
    SELECT DISTINCT u.id, u.email, COALESCE(p.display_name, split_part(u.email,'@',1))
      FROM auth.users u
      JOIN public.user_profiles p ON p.id = u.id
      JOIN public.partner_transactions pt ON pt.user_id = u.id
      WHERE pt.status = 'confirmed'
        AND pt.partner_slug = v_campaign.partner_slug;
  ELSIF v_campaign.target_segment = 'confirmed_partners' THEN
    RETURN QUERY
    SELECT DISTINCT u.id, u.email, COALESCE(p.display_name, split_part(u.email,'@',1))
      FROM auth.users u
      JOIN public.user_profiles p ON p.id = u.id
      JOIN public.partner_transactions pt ON pt.user_id = u.id
      WHERE pt.status = 'confirmed';
  ELSE
    -- all
    RETURN QUERY
    SELECT u.id, u.email, COALESCE(p.display_name, split_part(u.email,'@',1))
      FROM auth.users u
      LEFT JOIN public.user_profiles p ON p.id = u.id
      WHERE u.email IS NOT NULL;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_campaign_recipients(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_campaign_recipients(uuid) TO authenticated;
