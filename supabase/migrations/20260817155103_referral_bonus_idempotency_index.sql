/*
  # F4 — one referral bonus per ad view

  Adds a unique index on `referral_bonuses.ad_view_id` so a second bonus for
  the same ad view cannot be inserted, even by two concurrent requests.
*/

DO $$
BEGIN
  BEGIN
    CREATE UNIQUE INDEX IF NOT EXISTS referral_bonuses_ad_view_unique
      ON public.referral_bonuses (ad_view_id)
      WHERE ad_view_id IS NOT NULL;
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'Skipping referral_bonuses unique index: pre-existing duplicates';
  END;
END $$;
