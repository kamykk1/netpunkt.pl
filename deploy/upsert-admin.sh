#!/usr/bin/env bash
# Tworzy lub podnosi uprawnienia moderatora (hasło tylko ze zmiennych środowiska).
# Na VPS / lokalnie:
#   ADMIN_EMAIL='twoj@email.pl' ADMIN_PASSWORD='TwojeHaslo' bash deploy/upsert-admin.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK="$ROOT/deploy/stack"
ENV_FILE="$STACK/.env"
CREDENTIALS="$STACK/credentials.txt"

if [[ -z "${ADMIN_EMAIL:-}" || -z "${ADMIN_PASSWORD:-}" ]]; then
  echo "Ustaw ADMIN_EMAIL i ADMIN_PASSWORD w środowisku." >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Brak $ENV_FILE — najpierw: bash deploy/install-database.sh" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

die() { printf '\033[0;31m[BŁĄD]\033[0m %s\n' "$*" >&2; exit 1; }

if [[ -n "${NETPUNKT_AUTH_INTERNAL_URL:-}" ]]; then
  AUTH_INTERNAL="${NETPUNKT_AUTH_INTERNAL_URL%/}"
else
  AUTH_INTERNAL="http://127.0.0.1:${GATEWAY_PORT:-8000}"
fi

if docker info >/dev/null 2>&1; then
  DOCKER=(docker)
elif sudo docker info >/dev/null 2>&1; then
  DOCKER=(sudo docker)
else
  die "Docker nie działa."
fi

compose() {
  (cd "$STACK" && "${DOCKER[@]}" compose --env-file "$ENV_FILE" "$@")
}

psql_exec() {
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"
}

signup_body="$(ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_PASSWORD="$ADMIN_PASSWORD" node --input-type=module -e 'process.stdout.write(JSON.stringify({email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}))')"

signup_response="$(curl -sS -X POST "${AUTH_INTERNAL}/auth/v1/signup" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d "$signup_body")"

user_id="$(SIGNUP_RESPONSE="$signup_response" node --input-type=module -e '
let d={}; try{d=JSON.parse(process.env.SIGNUP_RESPONSE||"")}catch{}
const id=d.user?.id||d.id||""; if(id) process.stdout.write(id);
')"

if [[ -z "$user_id" ]]; then
  login_response="$(curl -sS -X POST "${AUTH_INTERNAL}/auth/v1/token?grant_type=password" \
    -H "apikey: ${ANON_KEY}" \
    -H "Authorization: Bearer ${ANON_KEY}" \
    -H "Content-Type: application/json" \
    -d "$signup_body")"
  user_id="$(LOGIN_RESPONSE="$login_response" node --input-type=module -e '
let d={}; try{d=JSON.parse(process.env.LOGIN_RESPONSE||"")}catch{}
const id=d.user?.id||""; if(id) process.stdout.write(id);
')"
fi

[[ -n "$user_id" ]] || { echo "Signup/login failed: $signup_response" >&2; exit 1; }

psql_exec <<SQL
DO \$\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'enforce_user_profile_security') THEN
    ALTER TABLE public.user_profiles DISABLE TRIGGER enforce_user_profile_security;
  END IF;
END \$\$;
INSERT INTO public.user_profiles (id, display_name, login, referral_code, is_moderator, membership_level, created_date, updated_date)
VALUES ('${user_id}', 'Administrator', 'admin', upper(substr(md5('${user_id}'), 1, 8)), true, 5, now(), now())
ON CONFLICT (id) DO UPDATE SET is_moderator = true, updated_date = now();
DO \$\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'enforce_user_profile_security') THEN
    ALTER TABLE public.user_profiles ENABLE TRIGGER enforce_user_profile_security;
  END IF;
END \$\$;
SQL

umask 077
{
  echo ""
  echo "=== Administrator ($(date -u +%Y-%m-%dT%H:%M:%SZ)) ==="
  echo "E-mail: ${ADMIN_EMAIL}"
  echo "Panel: ${SITE_URL:-$API_EXTERNAL_URL}/login → AdminPanel"
} >> "$CREDENTIALS"

echo "OK: ${ADMIN_EMAIL} jest administratorem (id=${user_id})."