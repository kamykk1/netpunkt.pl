/*
# Prevent duplicate cashback stores per network

1. Plain-English explanation
- Adds a safety net so the automatic synchronization can never create two
  rows for the same program from the same affiliate network (e.g. two
  "DeLonghi PL" entries from TradeDoubler). Duplicated stores would show
  twice on the user-facing Cashback page.
- No data is changed; existing rows already satisfy the rule (verified:
  zero duplicates among the 48 stores).

2. Modified tables (indexes only, no schema change)
- `cashback_stores`: unique index on (network, external_id).
- `cashback_coupons`: unique index on (store_id, external_id) — same
  protection for coupons within one store.

3. Security
- No RLS or privilege changes.
*/

CREATE UNIQUE INDEX IF NOT EXISTS cashback_stores_network_external_uidx
  ON cashback_stores (network, external_id);

CREATE UNIQUE INDEX IF NOT EXISTS cashback_coupons_store_external_uidx
  ON cashback_coupons (store_id, external_id);
