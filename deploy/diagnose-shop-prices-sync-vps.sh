#!/usr/bin/env bash
# Diagnostyka HTTP 500 na sync-shop-product-prices.
#   sudo bash /opt/netpunkt-src/deploy/diagnose-shop-prices-sync-vps.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"

echo "=== Migracja shop_platform_enhancements ==="
if [[ -f "$STACK_DIR/docker-compose.yml" ]] || [[ -f "$STACK_DIR/compose.yaml" ]]; then
  cd "$STACK_DIR"
  docker compose exec -T db psql -U postgres -d postgres -tA -c \
    "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='shop_product_price_history');" </dev/null \
    | grep -q t && echo "OK: shop_product_price_history" || echo "BRAK tabeli — uruchom update-vps.sh (migracje)"
  docker compose exec -T db psql -U postgres -d postgres -tA -c \
    "SELECT setting_key, length(trim(setting_value)) FROM site_settings WHERE setting_key LIKE 'shop_%cron%' OR setting_key='shop_use_nbp_fx';" </dev/null || true
fi

echo "=== Funkcja w repo ==="
if [[ -f "$ROOT/supabase/functions/sync-shop-product-prices/index.ts" ]]; then
  echo "OK: sync-shop-product-prices/index.ts"
else
  echo "BRAK pliku — vps-git-sync.sh main"
fi

echo "=== Edge: heavySync w routerze ==="
grep -n "sync-shop-product-prices" "$ROOT/deploy/stack/edge-main/index.ts" 2>/dev/null || echo "Brak wpisu heavySync — pull main"

echo "=== Lekki moduł cen (bez media sync) ==="
[[ -f "$ROOT/supabase/functions/_shared/shopProductPriceSync.ts" ]] && echo "OK: shopProductPriceSync.ts" || echo "BRAK — pull main + update-vps"
grep -q 'updated_date' "$ROOT/supabase/functions/_shared/shopProductPriceSync.ts" 2>/dev/null \
  && echo "OK: updated_date w sync cen (#243)" || echo "UWAGA: nadal updated_at? — pull main"

echo "=== Ostatnie logi edge (szukaj sync-shop-product-prices) ==="
if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx netpunkt-edge; then
  docker logs netpunkt-edge --tail 80 2>&1 | grep -E 'sync-shop-product-prices|edge dispatch|shop_product' || docker logs netpunkt-edge --tail 20 2>&1
else
  echo "Brak kontenera netpunkt-edge"
fi

echo "=== Recreate edge (ładuje nowy kod funkcji) ==="
echo "sudo bash $ROOT/deploy/update-vps.sh  # lub: docker compose -f $STACK_DIR/docker-compose.yml up -d --force-recreate edge"

echo "=== Ponów run (z body odpowiedzi) ==="
bash "$ROOT/deploy/run-shop-prices-sync-vps.sh" || true