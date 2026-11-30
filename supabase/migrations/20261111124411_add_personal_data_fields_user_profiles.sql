/*
# Add personal data fields to user profiles

1. Modified Tables
- `user_profiles`
  - `first_name` (text): user's first name
  - `last_name` (text): user's last name
  - `street_address` (text): street and building/apartment number
  - `postal_code` (text): postal code
  - `city` (text): city of residence
  - `company_logo_url` (text): logo URL for advertiser company profile
  - `company_description` (text): short description of advertiser company

2. Security
- No policy or grant changes. Existing owner-scoped policies on `user_profiles` already cover these columns.
- The guard trigger does not restrict these columns, so users can edit their own data and admins can edit any user's data.

3. Notes
- All columns are nullable and added with IF NOT EXISTS, so existing rows are untouched.
- Phone number (`phone_number`) and date of birth (`date_of_birth`) already exist and are reused.
*/

ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS first_name text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS last_name text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS street_address text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS postal_code text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS company_logo_url text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS company_description text;
