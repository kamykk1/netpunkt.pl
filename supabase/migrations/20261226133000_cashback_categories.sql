-- Kategorie cashbacku (katalog jak Rabatex) + blokada ręcznej kategorii przy syncu.

CREATE TABLE IF NOT EXISTS public.cashback_categories (
  slug text PRIMARY KEY,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cashback_stores
  ADD COLUMN IF NOT EXISTS category_locked boolean NOT NULL DEFAULT false;

-- Kanoniczna lista (slug = cashback_stores.category)
INSERT INTO public.cashback_categories (slug, name, sort_order) VALUES
  ('odziez-obuwie', 'Odzież i obuwie', 10),
  ('elektronika', 'Sprzęt elektroniczny', 20),
  ('agd-rtv', 'AGD & RTV', 30),
  ('dom-ogrod', 'Dom i ogród', 40),
  ('zdrowie-uroda', 'Zdrowie i uroda', 50),
  ('sport-hobby', 'Sport i hobby', 60),
  ('rozrywka', 'Rozrywka', 70),
  ('turystyka', 'Turystyka', 80),
  ('jedzenie', 'Jedzenie', 90),
  ('dla-dzieci', 'Dla dzieci', 100),
  ('sklepy-premium', 'Sklepy premium', 110),
  ('marketplace', 'Marketplace', 120),
  ('bizuteria', 'Biżuteria i akcesoria', 130),
  ('motoryzacja', 'Motoryzacja', 140),
  ('uslugi', 'Usługi', 150),
  ('zwierzeta', 'Artykuły dla zwierząt', 160),
  ('prezenty', 'Prezenty i gadżety', 170),
  ('finanse', 'Finanse i ubezpieczenia', 180),
  ('biuro', 'Artykuły biurowe', 190),
  ('alkohole', 'Alkohole (18+)', 200),
  ('erotyka', 'Erotyka', 210),
  ('inne', 'Pozostałe', 999)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- Mapowanie starych wartości tekstowych na slugi
UPDATE public.cashback_stores SET category = CASE lower(trim(category))
  WHEN 'moda' THEN 'odziez-obuwie'
  WHEN 'dom' THEN 'dom-ogrod'
  WHEN 'uroda' THEN 'zdrowie-uroda'
  WHEN 'podroze' THEN 'turystyka'
  WHEN 'gastronomia' THEN 'jedzenie'
  WHEN 'inne' THEN 'inne'
  ELSE category
END
WHERE category IS NOT NULL;

UPDATE public.cashback_stores
SET category = 'inne'
WHERE category IS NULL
   OR trim(category) = ''
   OR NOT EXISTS (SELECT 1 FROM public.cashback_categories c WHERE c.slug = cashback_stores.category);

ALTER TABLE public.cashback_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cashback_categories_select ON public.cashback_categories;
CREATE POLICY cashback_categories_select ON public.cashback_categories
  FOR SELECT TO authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS cashback_categories_admin ON public.cashback_categories;
CREATE POLICY cashback_categories_admin ON public.cashback_categories
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT ON public.cashback_categories TO authenticated;
GRANT ALL ON public.cashback_categories TO service_role;

CREATE OR REPLACE FUNCTION public.get_public_cashback_categories()
RETURNS TABLE (
  slug text,
  name text,
  sort_order integer,
  store_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.slug,
    c.name,
    c.sort_order,
    COUNT(s.id) FILTER (WHERE s.is_active = true) AS store_count
  FROM public.cashback_categories c
  LEFT JOIN public.cashback_stores s ON s.category = c.slug
  WHERE c.is_active = true
  GROUP BY c.slug, c.name, c.sort_order
  ORDER BY c.sort_order, c.name;
$$;

REVOKE ALL ON FUNCTION public.get_public_cashback_categories() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_cashback_categories() TO authenticated;