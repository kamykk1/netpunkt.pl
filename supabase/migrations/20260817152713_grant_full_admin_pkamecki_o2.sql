/*
# Grant full admin rights to p.kamecki@o2.pl

## Context
User p.kamecki@o2.pl (auth id b0036330-c386-4503-94f9-dd71b296f951)
already has is_moderator = true (the flag is_admin() checks). This
migration bumps membership_level to 5 to match other admins and
ensures is_blocked = false.

## Security
One-time admin provisioning. Uses the app.bypass_guard GUC to bypass
the guard_user_profile_fields() trigger on the is_moderator field
(not strictly needed since is_moderator is already true, but kept
for safety in case the trigger guards membership_level too).
*/

DO $$
BEGIN
  PERFORM set_config('app.bypass_guard', 'on', false);

  UPDATE public.user_profiles
    SET is_moderator    = true,
        is_blocked      = false,
        membership_level = 5,
        updated_date    = now()
    WHERE id = 'b0036330-c386-4503-94f9-dd71b296f951';

  PERFORM set_config('app.bypass_guard', 'off', false);
END $$;
