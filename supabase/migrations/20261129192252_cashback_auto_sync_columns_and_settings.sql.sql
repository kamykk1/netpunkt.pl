/*
# Cashback auto-sync from affiliate networks

1. Purpose
- Allows cashback stores and coupons to be imported/updated automatically
  from affiliate network APIs (Admitad, Awin, TradeDoubler) instead of being
  entered by hand in the admin panel.

2. Modified tables
- `cashback_stores`: add `external_id` (network's program/campaign id),
  `last_synced_at`. Unique index on (network, external_id) so re-syncing
  updates existing stores instead of duplicating them.
- `cashback_coupons`: add `external_id` (network's coupon id). Unique index
  on (store_id, external_id) for idempotent upserts.

3. New tables
- none.

4. Settings (site_settings keys, read by the sync function)
- `cashback_sync_enabled` ("true"/"false")
- `cashback_last_sync_at` (timestamp, updated automatically)
- `cashback_auto_import_stores` ("true"/"false") — import newly discovered
  programs as active stores automatically
- `cashback_sync_admitad`, `cashback_sync_awin`, `cashback_sync_tradedoubler`
  ("true"/"false") — per-network switches
- Network credentials already stored by the admin: `admitad_client_id`,
  `admitad_client_secret` (reused), plus `awin_api_token`,
  `tradedoubler_api_token` (new), and
  `cashback_sync_program_ids_<network>` (optional comma-separated program
  id filter).

5. Security
- No RLS changes: tables keep existing owner/admin policies. New columns are
  written only by the server-side sync function (service_role) and by admins.
- Grants unchanged (existing grants already cover table-wide columns).
*/

ALTER TABLE cashback_stores ADD COLUMN IF NOT EXISTS external_id text;
ALTER TABLE cashback_stores ADD COLUMN IF NOT EXISTS last_synced_at timestamptz;
ALTER TABLE cashback_coupons ADD COLUMN IF NOT EXISTS external_id text;

CREATE UNIQUE INDEX IF NOT EXISTS cashback_stores_network_external_id_key
  ON cashback_stores (network, external_id)
  WHERE external_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS cashback_coupons_store_external_id_key
  ON cashback_coupons (store_id, external_id)
  WHERE external_id IS NOT NULL;

INSERT INTO site_settings (setting_key, setting_value, setting_type, description)
VALUES
  ('cashback_sync_enabled', 'false', 'boolean', 'Cashback: automatyczna synchronizacja sklepów i kuponów z sieci afiliacyjnych'),
  ('cashback_last_sync_at', '', 'text', 'Cashback: data ostatniej synchronizacji'),
  ('cashback_auto_import_stores', 'false', 'boolean', 'Cashback: automatycznie dodawaj nowe programy jako sklepy'),
  ('cashback_sync_admitad', 'true', 'boolean', 'Cashback: synchronizuj kupony z Admitad'),
  ('cashback_sync_awin', 'true', 'boolean', 'Cashback: synchronizuj kupony z Awin'),
  ('cashback_sync_tradedoubler', 'true', 'boolean', 'Cashback: synchronizuj kupony z TradeDoubler'),
  ('awin_api_token', '', 'text', 'Awin: klucz API (OAuth token) do pobierania kuponów'),
  ('tradedoubler_api_token', '', 'text', 'TradeDoubler: token API do pobierania kuponów')
ON CONFLICT (setting_key) DO NOTHING;