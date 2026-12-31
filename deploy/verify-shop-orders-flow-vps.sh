#!/usr/bin/env bash
# Smoke: zamówienia sklepu, lejek, edge sync cen.
#   BASE_URL=https://netpunkt.pl bash deploy/verify-shop-orders-flow-vps.sh
set -euo pipefail
BASE_URL="${BASE_URL:-https://netpunkt.pl}"

curl -sS -o /dev/null -w "sync_prices=%{http_code}\n" -X POST \
  "${BASE_URL}/functions/v1/sync-shop-product-prices" \
  -H "x-shop-prices-secret: invalid"
# oczekiwane 401

curl -sS -o /dev/null -w "sync_media_OPTIONS=%{http_code}\n" -X OPTIONS \
  "${BASE_URL}/functions/v1/sync-shop-product-media"

echo "OK: endpointy sklepu odpowiadają (szczegóły zamówień — profil #shop-orders po migracji)."