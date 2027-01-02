#!/usr/bin/env bash
# Smoke konfiguracji sieci partnerskich (bez ujawniania sekretów).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-affiliate-hub-vps.sh
#   REQUIRE_WEBEPARTNERS_KEYS=1 ...  — exit 1 gdy brak e-mail/klucza WP
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }
info() { echo "INFO: $*"; }

if [[ ! -f "$STACK_DIR/docker-compose.yml" && ! -f "$STACK_DIR/compose.yaml" ]]; then
  warn "Brak stacku Docker w $STACK_DIR"
  exit 1
fi

cd "$STACK_DIR"
compose=(docker compose)
if ! "${compose[@]}" ps --status running db 2>/dev/null | grep -q db; then
  warn "Kontener bazy nie działa"
  exit 1
fi

psql_q() {
  "${compose[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -tA -c "$1" </dev/null
}

masked_len() {
  local n
  n="$(psql_q "SELECT COALESCE(length(trim(setting_value)), 0) FROM public.site_settings WHERE setting_key = '$1' LIMIT 1;" | tr -d '[:space:]')"
  echo "${n:-0}"
}

flag_on() {
  local v
  v="$(psql_q "SELECT lower(trim(coalesce(setting_value, ''))) FROM public.site_settings WHERE setting_key = '$1' LIMIT 1;" | tr -d '[:space:]')"
  [[ "$v" == "true" || "$v" == "1" || "$v" == "yes" ]]
}

echo "=== Przełączniki sync (cashback) ==="
for key in cashback_sync_webepartners cashback_sync_afin; do
  if flag_on "$key"; then
    ok "$key włączony"
  else
    info "$key wyłączony (panel: Synchronizacja sieci)"
  fi
done

echo "=== Credentiale (tylko długość, bez wartości) ==="
for key in webepartners_api_email webepartners_api_key mylead_api_key awin_api_token admitad_client_id admitad_client_secret admitad_website_id; do
  len="$(masked_len "$key")"
  if [[ "${len:-0}" -gt 0 ]]; then
    ok "$key: ustawione (${len} znaków)"
  else
    info "$key: brak"
  fi
done

if [[ "$(masked_len webepartners_api_email)" -gt 0 && "$(masked_len webepartners_api_key)" -gt 0 ]]; then
  ok "webepartners — gotowe do sync (e-mail + klucz)"
  if flag_on cashback_sync_webepartners; then
    info "Test importu: sudo bash $ROOT/deploy/verify-webepartners-cashback-vps.sh"
  fi
else
  warn "webepartners — uzupełnij e-mail i klucz w Admin → Synchronizacja sieci"
fi

if [[ "$(masked_len admitad_client_id)" -gt 0 && "$(masked_len admitad_client_secret)" -gt 0 ]]; then
  ok "admitad — client_id + client_secret"
  info "Test: sudo bash $ROOT/deploy/run-cashback-sync-vps.sh admitad"
elif [[ "$(masked_len admitad_client_id)" -gt 0 ]]; then
  warn "admitad — brak admitad_client_secret (HTTP 500 / auth_error przy sync)"
fi

if [[ "${REQUIRE_WEBEPARTNERS_KEYS:-0}" == "1" ]]; then
  if [[ "$(masked_len webepartners_api_email)" -eq 0 || "$(masked_len webepartners_api_key)" -eq 0 ]]; then
    warn "REQUIRE_WEBEPARTNERS_KEYS=1 — brak pełnej konfiguracji"
  fi
fi

if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi

echo "Panel: Partnerzy → Synchronizacja sieci. Cron: run-cashback-sync-vps.sh"