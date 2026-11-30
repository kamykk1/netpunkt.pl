-- Temporarily disable the guard trigger to allow direct admin grant
ALTER TABLE public.user_profiles DISABLE TRIGGER enforce_user_profile_security;

-- Grant admin/moderator rights to the admin account
UPDATE public.user_profiles
SET is_moderator = true,
    updated_date = now()
WHERE id = '6440fc91-2f82-48eb-b8ad-da2054bed927';

-- Re-enable the trigger
ALTER TABLE public.user_profiles ENABLE TRIGGER enforce_user_profile_security;
