#!/usr/bin/env bash
# Smoke sklepu marketplace po deploy (#238+): sekrety, sync cen, digest.
#   sudo bash /opt/netpunkt-src/deploy/verify-shop-platform-vps.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FAIL=0
warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }

echo "=== Sekrety cronów ==="
if bash "$ROOT/deploy/verify-shop-cron-secrets-vps.sh"; then
  ok "sekrety sklepu"
else
  warn "sekrety — ensure-shop-cron-secrets-vps.sh"
fi

echo "=== Pliki edge (parse + kolumny) ==="
if grep -q "SupabaseClient" "$ROOT/supabase/functions/_shared/marketplaceShopPricing.ts" 2>/dev/null; then
  ok "marketplaceShopPricing.ts parsuje się na Deno"
else
  warn "brak fixa #242 w marketplaceShopPricing.ts"
fi
if grep -q "updated_date" "$ROOT/supabase/functions/_shared/shopProductPriceSync.ts" 2>/dev/null; then
  ok "shopProductPriceSync używa updated_date"
else
  warn "brak fixa #243 — shopProductPriceSync"
fi

echo "=== Sync cen (ręczny przebieg) ==="
if bash "$ROOT/deploy/run-shop-prices-sync-vps.sh"; then
  body="$(cat /tmp/netpunkt-shop-prices-sync.json 2>/dev/null || true)"
  if command -v python3 >/dev/null 2>&1 && [[ -n "$body" ]]; then
    ok_count="$(python3 -c "import json,sys; d=json.load(sys.stdin); print(sum(1 for r in d.get('results',[]) if r.get('ok')))" <<<"$body" 2>/dev/null || echo 0)"
    fail_count="$(python3 -c "import json,sys; d=json.load(sys.stdin); print(sum(1 for r in d.get('results',[]) if not r.get('ok')))" <<<"$body" 2>/dev/null || echo 0)"
    echo "Produkty: sukces=$ok_count błąd=$fail_count"
    if [[ "${ok_count:-0}" -eq 0 && "${fail_count:-0}" -gt 0 ]]; then
      warn "żaden produkt nie zaktualizowany — sprawdź source_url w adminie"
    fi
  fi
else
  warn "run-shop-prices-sync-vps.sh nie przeszedł"
fi

echo "=== Digest (autoryzacja) ==="
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
# shellcheck source=/dev/null
[[ -f "$ENV_FILE" ]] && set -a && source "$ENV_FILE" && set +a
BASE="${PUBLIC_ORIGIN:-${API_EXTERNAL_URL:-https://netpunkt.pl}}"
code="$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${BASE%/}/functions/v1/send-shop-weekly-digest" \
  -H "x-shop-digest-secret: invalid")"
if [[ "$code" == "401" ]]; then
  ok "send-shop-weekly-digest odrzuca zły secret ($code)"
else
  warn "digest oczekiwano 401, jest $code"
fi

code="$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${BASE%/}/functions/v1/send-shop-product-alert-emails" \
  -H "x-shop-digest-secret: invalid")"
if [[ "$code" == "401" ]]; then
  ok "send-shop-product-alert-emails odrzuca zły secret ($code)"
else
  warn "alert-emails oczekiwano 401, jest $code"
fi

if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi
echo "=== Sklep marketplace: smoke OK ==="