#!/usr/bin/env bash
# Wywołuje edge send-shop-weekly-digest (secret z site_settings).
#
#   sudo bash /opt/netpunkt-src/deploy/run-shop-weekly-digest-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${NETPUNKT_STACK_ENV:-$ROOT/deploy/stack/.env}"
STACK_DIR="${NETPUNKT_STACK_DIR:-$ROOT/deploy/stack}"

set -a
# shellcheck source=/dev/null
[[ -f "$ENV_FILE" ]] && source "$ENV_FILE"
set +a

BASE="${PUBLIC_ORIGIN:-${API_EXTERNAL_URL:-}}"
GATEWAY_PORT="${GATEWAY_PORT:-8000}"
if [[ -z "${BASE// }" ]]; then
  echo "Ustaw PUBLIC_ORIGIN lub API_EXTERNAL_URL w $ENV_FILE" >&2
  exit 1
fi

cd "$STACK_DIR"
compose=(docker compose)
SECRET="$("${compose[@]}" exec -T db psql -U postgres -d postgres -tA -c \
  "SELECT trim(setting_value) FROM public.site_settings WHERE setting_key = 'shop_weekly_digest_secret' LIMIT 1;" </dev/null | tr -d '[:space:]')"

if [[ ${#SECRET} -lt 16 ]]; then
  echo "shop_weekly_digest_secret w bazie musi mieć ≥16 znaków — ensure-shop-cron-secrets-vps.sh" >&2
  exit 1
fi

PUBLIC_HOST="${BASE#*://}"
PUBLIC_HOST="${PUBLIC_HOST%%/*}"

if [[ "${SHOP_SYNC_USE_PUBLIC:-0}" == "1" ]]; then
  URL="${BASE%/}/functions/v1/send-shop-weekly-digest"
  CURL_EXTRA=()
else
  URL="http://127.0.0.1:${GATEWAY_PORT}/functions/v1/send-shop-weekly-digest"
  CURL_EXTRA=(-H "Host: ${PUBLIC_HOST}")
fi

echo "$(date -Is) POST $URL"
code="$(curl -sS -o /tmp/netpunkt-shop-digest.json -w '%{http_code}' -X POST "$URL" \
  "${CURL_EXTRA[@]}" \
  -H "x-shop-digest-secret: ${SECRET}")"
echo "HTTP $code"
head -c 500 /tmp/netpunkt-shop-digest.json 2>/dev/null; echo

if [[ "$code" != "200" ]]; then
  exit 1
fi

if command -v python3 >/dev/null 2>&1 && [[ -f /tmp/netpunkt-shop-digest.json ]]; then
  failed="$(python3 - <<'PY'
import json
try:
    d = json.load(open("/tmp/netpunkt-shop-digest.json"))
    print(int(d.get("emails_failed") or 0))
except Exception:
    print(0)
PY
)"
  if [[ "${failed:-0}" -gt 0 ]]; then
    echo "UWAGA: emails_failed=$failed (powiadomienia in-app OK) — Resend/SMTP na edge:" >&2
    python3 - <<'PY' >&2
import json
try:
    d = json.load(open("/tmp/netpunkt-shop-digest.json"))
    err = d.get("email_error_sample")
    if err:
        print("  ", err[:300])
except Exception:
    pass
PY
    echo "  sudo bash $ROOT/deploy/verify-transactional-email-vps.sh" >&2
    echo "  PATRZ: deploy/stack/email-outbound.env.example + update-vps.sh" >&2
  fi
  sent="$(python3 - <<'PY'
import json
try:
    d = json.load(open("/tmp/netpunkt-shop-digest.json"))
    print(int(d.get("emails_sent") or 0))
except Exception:
    print(0)
PY
)"
  if [[ "${sent:-0}" -gt 0 ]]; then
    echo "Digest: emails_sent=$sent (sprawdź też kolejkę Postfix dla adresów @domena serwera)."
    if [[ -x "$ROOT/deploy/warn-postfix-mailq-deferred-vps.sh" ]]; then
      bash "$ROOT/deploy/warn-postfix-mailq-deferred-vps.sh" || true
    fi
  fi
fi

echo "send-shop-weekly-digest OK"