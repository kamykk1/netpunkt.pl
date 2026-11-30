/*
# Create admin profile for pkamecki@o2.pl
#
# Auth user was created via the Admin API (edge function).
# user_profiles rows are normally created by the Login.jsx upsert on
# first signup. Since this user was created server-side, we insert the
# profile row here with is_moderator = true, matching the existing
# admin (6440fc91...). is_moderator = true is the highest admin flag —
# is_admin() checks it and the AdminPanel grants access when role=admin
# OR is_moderator=true.
#
# The guard_user_profile_fields() trigger only blocks is_moderator
# ESCALATION on UPDATE (NEW.is_moderator IS DISTINCT FROM OLD.is_moderator),
# so a fresh INSERT with is_moderator = true is allowed.
*/

INSERT INTO public.user_profiles (
  id, display_name, referral_code, is_moderator,
  membership_level, points_balance, total_points_earned,
  created_date, updated_date
)
VALUES (
  '7588d989-55ac-42aa-bd83-e63265561a84',
  'Piotr Kamecki',
  'PKAMEK01',
  true,
  5,
  0,
  0,
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
  SET is_moderator    = true,
      display_name    = EXCLUDED.display_name,
      membership_level = 5,
      updated_date    = now();
