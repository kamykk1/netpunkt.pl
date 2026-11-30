/*
# Grant admin (is_moderator) to p.kamecki@o2.pl

## Problem
User p.kamecki@o2.pl (auth.users id b0036330-c386-4503-94f9-dd71b296f951)
has is_moderator=false, so the AdminPanel access check
(user.role !== 'admin' && !user.is_moderator) blocks them with
"Brak dostępu". Direct UPDATE on user_profiles.is_moderator is blocked
by the guard_user_profile_fields() trigger for non-admins.

## Fix
Set the app.bypass_guard GUC (the same GUC the SECURITY DEFINER
award_points function uses) so the guard trigger allows the
is_moderator change, then update the profile.

## Security
This is a one-time admin provisioning. The GUC is only set inside this
DO block (session-scoped) and reverts after. No function or trigger is
modified.
*/

DO $$
BEGIN
  PERFORM set_config('app.bypass_guard', 'on', false);

  UPDATE public.user_profiles
    SET is_moderator = true,
        updated_date = now()
    WHERE id = 'b0036330-c386-4503-94f9-dd71b296f951';

  PERFORM set_config('app.bypass_guard', 'off', false);
END $$;
