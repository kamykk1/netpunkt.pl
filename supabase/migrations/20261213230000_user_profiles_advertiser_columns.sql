-- Migracja 20261207250000 dodała guard_user_profile_fields() odwołujący się do advertiser_plan,
-- ale nie dodała kolumn — na VPS każdy UPDATE user_profiles kończy się błędem rekordu.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS advertiser_plan text,
  ADD COLUMN IF NOT EXISTS advertiser_entity_type text,
  ADD COLUMN IF NOT EXISTS billing_email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS advertiser_country text,
  ADD COLUMN IF NOT EXISTS company_regon text,
  ADD COLUMN IF NOT EXISTS company_krs text,
  ADD COLUMN IF NOT EXISTS company_city text,
  ADD COLUMN IF NOT EXISTS company_postal text,
  ADD COLUMN IF NOT EXISTS advertiser_first_name text,
  ADD COLUMN IF NOT EXISTS advertiser_last_name text,
  ADD COLUMN IF NOT EXISTS pesel text,
  ADD COLUMN IF NOT EXISTS id_number text,
  ADD COLUMN IF NOT EXISTS personal_address text,
  ADD COLUMN IF NOT EXISTS personal_city text,
  ADD COLUMN IF NOT EXISTS personal_postal text,
  ADD COLUMN IF NOT EXISTS birth_date date;