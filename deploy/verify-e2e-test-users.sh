#!/usr/bin/env bash
# Sprawdza logowanie kont E2E (1–4) i obecność user_profiles — bez tworzenia użytkowników.
#
#   sudo bash /opt/netpunkt-src/deploy/verify-e2e-test-users.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK="$ROOT/deploy/stack"
ENV_FILE="$STACK/.env"
E2E_ENV="${NETPUNKT_E2E_ENV:-/etc/netpunkt/e2e.env}"

fail=0
ok() { printf '\033[0;32m[OK]\033[0m %s\n' "$*"; }
warn() { printf '\033[0;33m[POMIŃ]\033[0m %s\n' "$*"; }
bad() { printf '\033[0;31m[BŁĄD]\033[0m %s\n' "$*"; fail=1; }

[[ -f "$E2E_ENV" ]] || { bad "Brak ${E2E_ENV}"; exit 1; }
set -a
# shellcheck disable=SC1090
source "$E2E_ENV"
set +a

[[ -f "$ENV_FILE" ]] || { bad "Brak ${ENV_FILE}"; exit 1; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -n "${NETPUNKT_AUTH_INTERNAL_URL:-}" ]]; then
  AUTH_INTERNAL="${NETPUNKT_AUTH_INTERNAL_URL%/}"
else
  AUTH_INTERNAL="http://127.0.0.1:${GATEWAY_PORT:-8000}"
fi

if docker info >/dev/null 2>&1; then DOCKER=(docker)
elif sudo docker info >/dev/null 2>&1; then DOCKER=(sudo docker)
else bad "Docker nie działa."; exit 1
fi

compose() { (cd "$STACK" && "${DOCKER[@]}" compose --env-file "$ENV_FILE" "$@"); }
psql_exec() { compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }

auth_login_user_id() {
  local email="$1" pass="$2"
  local body response
  body="$(EMAIL="$email" PASS="$pass" node --input-type=module -e 'process.stdout.write(JSON.stringify({email:process.env.EMAIL,password:process.env.PASS}))')"
  response="$(curl -sS -X POST "${AUTH_INTERNAL}/auth/v1/token?grant_type=password" \
    -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" \
    -H "Content-Type: application/json" -d "$body" 2>/dev/null || true)"
  LOGIN_RESPONSE="$response" node --input-type=module -e '
let d={}; try{d=JSON.parse(process.env.LOGIN_RESPONSE||"")}catch{}
const id=d.user?.id||""; if(id) process.stdout.write(id);
'
}

profile_points() {
  local uid="$1"
  psql_exec -t -A -c "SELECT COALESCE(points_balance,0) FROM public.user_profiles WHERE id = '${uid}'::uuid LIMIT 1;" </dev/null \
    | tr -d '\r' | head -n1
}

check_slot() {
  local n="$1"
  local ev="E2E_TEST_EMAIL"
  local pv="E2E_TEST_PASSWORD"
  if [[ "$n" != "1" ]]; then
    ev="E2E_TEST_EMAIL_${n}"
    pv="E2E_TEST_PASSWORD_${n}"
  fi
  # shellcheck disable=SC2086
  local email="${!ev:-}"
  # shellcheck disable=SC2086
  local pass="${!pv:-}"

  if [[ -z "$email" || -z "$pass" ]]; then
    warn "Konto ${n}: brak ${ev} / ${pv} w ${E2E_ENV}"
    return 0
  fi

  if [[ "${#pass}" -lt 10 ]]; then
    bad "Konto ${n} (${email}): hasło < 10 znaków"
    return 0
  fi

  local uid
  uid="$(auth_login_user_id "$email" "$pass" || true)"
  if [[ -z "$uid" ]]; then
    bad "Konto ${n} (${email}): logowanie nie powiodło się"
    return 0
  fi

  local pts
  pts="$(profile_points "$uid" || true)"
  if [[ -z "$pts" ]]; then
    bad "Konto ${n} (${email}): brak wiersza user_profiles — uruchom provision-e2e-test-users.sh"
    return 0
  fi

  ok "Konto ${n} (${email}): auth + profil, saldo=${pts} netPunktów"
}

printf 'Weryfikacja E2E → %s\n' "$E2E_ENV"
check_slot 1
check_slot 2
check_slot 3
check_slot 4

if [[ "$fail" -ne 0 ]]; then
  echo "Naprawa: sudo bash ${ROOT}/deploy/provision-e2e-test-users.sh" >&2
  exit 1
fi
echo "Wszystkie skonfigurowane konta przeszły weryfikację."