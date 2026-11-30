/*
# Add Admitad and cashback shop configuration

1. Purpose
- Add Admitad as a configurable affiliate network beside AWIN and TradeDoubler.
- Seed shopping cashback rules for all three networks.
- Provide a safe default configuration that remains disabled until an administrator supplies the publisher credentials and tracking links.

2. Modified tables
- `partner_programs`: add the `admitad` program with API URL and disabled-by-default status.
- `partner_product_rules`: add purchase rules for Admitad, AWIN and TradeDoubler; each rule can receive an administrator-provided tracking URL later.

3. Cashback behavior
- The user cashback page reads active `sale` rules from these three networks.
- The tracking URL uses `{SUBID}` as the placeholder for the user's referral identifier.
- Confirmed postbacks continue to award points through the existing server-side points function.

4. Security and data safety
- No credentials are inserted by this migration.
- Programs remain disabled until explicitly enabled by an administrator.
- No existing rows are deleted, renamed, or changed to remove user data.
*/

INSERT INTO public.partner_programs (slug, name, network, is_enabled, api_url, default_points_per_action, points_multiplier, status)
SELECT 'admitad', 'Admitad', 'admitad', false, 'https://api.admitad.com', 100, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.partner_programs WHERE slug = 'admitad');

INSERT INTO public.partner_product_rules (partner_slug, action_type, action_label, points_awarded, min_value_pln, is_active)
SELECT v.partner_slug, v.action_type, v.action_label, v.points_awarded, 0, false
FROM (VALUES
  ('admitad', 'sale', 'Zakupy Admitad', 400),
  ('awin', 'sale', 'Zakupy AWIN', 400),
  ('tradedoubler', 'sale', 'Zakupy TradeDoubler', 400)
) AS v(partner_slug, action_type, action_label, points_awarded)
WHERE NOT EXISTS (
  SELECT 1 FROM public.partner_product_rules r
  WHERE r.partner_slug = v.partner_slug AND r.action_type = v.action_type AND r.action_label = v.action_label
);

UPDATE public.partner_product_rules
SET is_active = false
WHERE partner_slug IN ('admitad', 'awin', 'tradedoubler')
  AND action_type = 'sale'
  AND offer_url IS NULL;
