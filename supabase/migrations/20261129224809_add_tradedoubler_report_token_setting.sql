/*
# Add TradeDoubler REPORT token setting

1. Plain-English explanation
- TradeDoubler exposes commission/payoff data only through its report API,
  which needs a separate token (system REPORT) in addition to the VOUCHERS
  token already configured. This migration just creates an empty setting
  so the admin panel can save that token. No table or policy changes.

2. Modified tables (data only)
- `site_settings`: insert row `tradedoubler_report_token` = '' (no-op if exists).

3. Security
- No RLS or grant changes; row is hidden from members by the existing
  secret-settings policy.
*/

INSERT INTO site_settings (setting_key, setting_value)
VALUES ('tradedoubler_report_token', '')
ON CONFLICT (setting_key) DO NOTHING;
