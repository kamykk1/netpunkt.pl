/*
  Publish blocker: award_points nie może być wywoływane z przeglądarki.
  Nagrody: claim_reward, award_points_for_user (tylko service_role).
*/

DROP FUNCTION IF EXISTS public.award_points(numeric, text, text, text);

REVOKE EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_points_for_user(uuid, numeric, text, text, text) TO service_role;