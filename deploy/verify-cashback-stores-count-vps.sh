#!/usr/bin/env bash
# Liczba sklepów/kuponów cashback w bazie (po syncu) + flaga auto-import.
#
#   sudo bash /opt/netpunkt-src/deploy/verify-cashback-stores-count-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }
info() { echo "INFO: $*"; }

cd "$STACK_DIR"
compose=(docker compose)
if ! "${compose[@]}" ps --status running db 2>/dev/null | grep -q db; then
  warn "Kontener bazy nie działa"
  exit 1
fi

psql_q() {
  "${compose[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -tA -c "$1" </dev/null
}

auto="$(psql_q "SELECT lower(trim(coalesce(setting_value,''))) FROM public.site_settings WHERE setting_key='cashback_auto_import_stores' LIMIT 1;")"
if [[ "$auto" == "true" || "$auto" == "1" ]]; then
  ok "cashback_auto_import_stores włączone"
else
  info "cashback_auto_import_stores wyłączone — sync aktualizuje tylko istniejące sklepy (stores:0 w JSON jest normalne)"
fi

echo "=== Sklepy per sieć ==="
psql_q "SELECT network, count(*)::text FROM public.cashback_stores GROUP BY network ORDER BY network;" | while IFS='|' read -r net cnt; do
  [[ -z "${net// }" ]] && continue
  ok "${net}: ${cnt} sklepów"
done

total="$(psql_q "SELECT count(*)::text FROM public.cashback_stores;")"
coupons="$(psql_q "SELECT count(*)::text FROM public.cashback_coupons;")"
info "Łącznie: ${total:-0} sklepów, ${coupons:-0} kuponów"

if [[ "${REQUIRE_CASHBACK_STORES:-0}" == "1" && "${total:-0}" -eq 0 ]]; then
  warn "Brak sklepów w bazie — włącz auto-import i uruchom sync"
fi

[[ "$FAIL" -eq 0 ]] || exit 1
echo "Liczby cashback OK."