#!/usr/bin/env bash
# Zakłada brakujące konta testowe Playwright (E2E_TEST_EMAIL_2 … _4) w Supabase Auth,
# tworzy wpisy user_profiles (punkty na gry) i uzupełnia /etc/netpunkt/e2e.env.
#
# Wymagania:
#   - Konto 1: E2E_TEST_EMAIL + E2E_TEST_PASSWORD już w /etc/netpunkt/e2e.env (działające logowanie).
#   - Stack Docker jak przy upsert-admin (deploy/stack/.env).
#
# Uruchomienie na VPS:
#   sudo bash /opt/netpunkt-src/deploy/provision-e2e-test-users.sh
#
# Dla kont 2–4 bez ręcznych adresów używa plus-addressingu: user+e2eN@domena (ta sama skrzynka co konto 1).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK="$ROOT/deploy/stack"
ENV_FILE="$STACK/.env"
E2E_ENV="${NETPUNKT_E2E_ENV:-/etc/netpunkt/e2e.env}"
E2E_POINTS_BALANCE="${E2E_POINTS_BALANCE:-50000}"

die() { printf '\033[0;31m[BŁĄD]\033[0m %s\n' "$*" >&2; exit 1; }
info() { printf '\033[0;36m[INFO]\033[0m %s\n' "$*"; }

if [[ -f "$E2E_ENV" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$E2E_ENV"
  set +a
fi

[[ -n "${E2E_TEST_EMAIL:-}" && -n "${E2E_TEST_PASSWORD:-}" ]] \
  || die "Ustaw E2E_TEST_EMAIL i E2E_TEST_PASSWORD w ${E2E_ENV} (konto główne musi już działać)."

[[ "${#E2E_TEST_PASSWORD}" -ge 10 ]] \
  || die "E2E_TEST_PASSWORD musi mieć ≥10 znaków (walidacja /login)."

[[ -f "$ENV_FILE" ]] || die "Brak ${ENV_FILE} — uruchom stack (install-database / VPS)."

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

[[ -n "${SERVICE_ROLE_KEY:-}" && -n "${ANON_KEY:-}" ]] || die "Brak SERVICE_ROLE_KEY / ANON_KEY w ${ENV_FILE}."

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

derive_default_email() {
  local n="$1"
  local base="$2"
  node --input-type=module -e "
const n = Number(process.argv[1]);
const base = process.argv[2];
const at = base.lastIndexOf('@');
if (at < 1) process.exit(2);
const local = base.slice(0, at);
const domain = base.slice(at + 1);
process.stdout.write(local + '+e2e' + n + '@' + domain);
" "$n" "$base"
}

gen_test_password() {
  if [[ -n "${E2E_TEST_PASSWORD_2:-}" ]]; then
    printf '%s' "$E2E_TEST_PASSWORD_2"
    return
  fi
  # Jedno hasło dla botów 2–4 (≥10 znaków).
  local suffix='E2eBots!'
  printf '%s%s' "${E2E_TEST_PASSWORD}" "$suffix"
}

write_env_kv() {
  local key="$1"
  local val="$2"
  local file="$3"
  local tmp
  tmp="$(mktemp)"
  touch "$file"
  if [[ -s "$file" ]]; then
    grep -v "^${key}=" "$file" >"$tmp" 2>/dev/null || : >"$tmp"
  else
    : >"$tmp"
  fi
  printf '%s=%s\n' "$key" "$val" >>"$tmp"
  mv "$tmp" "$file"
  chmod 600 "$file"
}

auth_login_user_id() {
  local email="$1"
  local pass="$2"
  local body response
  body="$(EMAIL="$email" PASS="$pass" node --input-type=module -e 'process.stdout.write(JSON.stringify({email:process.env.EMAIL,password:process.env.PASS}))')"
  response="$(curl -sS -X POST "${AUTH_INTERNAL}/auth/v1/token?grant_type=password" \
    -H "apikey: ${ANON_KEY}" \
    -H "Authorization: Bearer ${ANON_KEY}" \
    -H "Content-Type: application/json" \
    -d "$body")"
  LOGIN_RESPONSE="$response" node --input-type=module -e '
let d={}; try{d=JSON.parse(process.env.LOGIN_RESPONSE||"")}catch{}
const id=d.user?.id||""; if(id) process.stdout.write(id);
'
}

admin_create_user() {
  local email="$1"
  local pass="$2"
  local body response
  body="$(EMAIL="$email" PASS="$pass" node --input-type=module -e 'process.stdout.write(JSON.stringify({email:process.env.EMAIL,password:process.env.PASS,email_confirm:true}))')"
  response="$(curl -sS -X POST "${AUTH_INTERNAL}/auth/v1/admin/users" \
    -H "apikey: ${SERVICE_ROLE_KEY}" \
    -H "Authorization: Bearer ${SERVICE_ROLE_KEY}" \
    -H "Content-Type: application/json" \
    -d "$body")"
  ADMIN_CREATE="$response" node --input-type=module -e '
let d={}; try{d=JSON.parse(process.env.ADMIN_CREATE||"")}catch{}
const id=d.id||d.user?.id||""; if(id) process.stdout.write(id);
'
}

lookup_user_id_by_email() {
  local email="$1"
  psql_exec -t -A -c "SELECT id FROM auth.users WHERE lower(trim(email)) = lower(trim('${email}')) LIMIT 1;" </dev/null \
    | tr -d '\r' | head -n1
}

ensure_user_profile() {
  local user_id="$1"
  local login_slug="$2"
  local display="$3"
  psql_exec <<SQL
DO \$\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'enforce_user_profile_security') THEN
    ALTER TABLE public.user_profiles DISABLE TRIGGER enforce_user_profile_security;
  END IF;
END \$\$;
INSERT INTO public.user_profiles (
  id, display_name, login, referral_code, membership_level, points_balance, created_date, updated_date
)
VALUES (
  '${user_id}',
  '${display}',
  '${login_slug}',
  upper(substr(md5('${user_id}'), 1, 8)),
  1,
  ${E2E_POINTS_BALANCE},
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE SET
  display_name = COALESCE(EXCLUDED.display_name, public.user_profiles.display_name),
  login = COALESCE(public.user_profiles.login, EXCLUDED.login),
  points_balance = GREATEST(COALESCE(public.user_profiles.points_balance, 0), EXCLUDED.points_balance),
  updated_date = now();
DO \$\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'enforce_user_profile_security') THEN
    ALTER TABLE public.user_profiles ENABLE TRIGGER enforce_user_profile_security;
  END IF;
END \$\$;
SQL
}

ensure_slot() {
  local n="$1"
  local email_var="E2E_TEST_EMAIL_${n}"
  local pass_var="E2E_TEST_PASSWORD_${n}"
  local email pass user_id

  # shellcheck disable=SC2086
  email="${!email_var:-}"
  if [[ -z "$email" ]]; then
    email="$(derive_default_email "$n" "$E2E_TEST_EMAIL")"
  fi

  # shellcheck disable=SC2086
  pass="${!pass_var:-}"
  if [[ -z "$pass" ]]; then
    pass="$(gen_test_password)"
  fi

  [[ "${#pass}" -ge 10 ]] || die "Hasło dla konta ${n} (${email}) ma <10 znaków."

  info "Konto ${n}: ${email} …"
  user_id="$(auth_login_user_id "$email" "$pass" || true)"
  if [[ -z "$user_id" ]]; then
    user_id="$(admin_create_user "$email" "$pass" || true)"
  fi
  if [[ -z "$user_id" ]]; then
    user_id="$(lookup_user_id_by_email "$email" || true)"
  fi
  if [[ -z "$user_id" ]]; then
    user_id="$(auth_login_user_id "$email" "$pass" || true)"
  fi
  [[ -n "$user_id" ]] \
    || die "Nie udało się utworzyć ani zalogować: ${email} (sprawdź ${AUTH_INTERNAL}/auth/v1/admin/users i SERVICE_ROLE_KEY w stack/.env)"

  ensure_user_profile "$user_id" "e2e_gracz_${n}" "E2E Gracz ${n}"

  write_env_kv "E2E_TEST_EMAIL_${n}" "$email" "$E2E_ENV"
  write_env_kv "E2E_TEST_PASSWORD_${n}" "$pass" "$E2E_ENV"
  info "OK: konto ${n} (id=${user_id})."
}

need_any=false
for n in 2 3 4; do
  ev="E2E_TEST_EMAIL_${n}"
  pv="E2E_TEST_PASSWORD_${n}"
  # shellcheck disable=SC2086
  if [[ -z "${!ev:-}" || -z "${!pv:-}" ]]; then
    need_any=true
  fi
done

if [[ "$need_any" != true ]]; then
  info "Wszystkie E2E_TEST_EMAIL_2…4 i hasła są już w ${E2E_ENV} — weryfikuję logowanie."
fi

info "Weryfikacja konta 1 (${E2E_TEST_EMAIL})…"
user1_id="$(auth_login_user_id "$E2E_TEST_EMAIL" "$E2E_TEST_PASSWORD" || true)"
[[ -n "$user1_id" ]] || die "Konto 1 nie loguje się — popraw dane w ${E2E_ENV}."
ensure_user_profile "$user1_id" "e2e_gracz_1" "E2E Gracz 1"

mkdir -p "$(dirname "$E2E_ENV")"
touch "$E2E_ENV"
chmod 600 "$E2E_ENV" 2>/dev/null || true
write_env_kv "E2E_TEST_EMAIL" "$E2E_TEST_EMAIL" "$E2E_ENV"
write_env_kv "E2E_TEST_PASSWORD" "$E2E_TEST_PASSWORD" "$E2E_ENV"
[[ -n "${PLAYWRIGHT_BASE_URL:-}" ]] && write_env_kv "PLAYWRIGHT_BASE_URL" "$PLAYWRIGHT_BASE_URL" "$E2E_ENV"
write_env_kv "PLAYWRIGHT_SKIP_SERVER" "${PLAYWRIGHT_SKIP_SERVER:-1}" "$E2E_ENV"

info "Konta 2–4: puste E2E_TEST_EMAIL_N → plus alias od ${E2E_TEST_EMAIL} (np. $(derive_default_email 2 "$E2E_TEST_EMAIL" 2>/dev/null || echo '…'))"

for n in 2 3 4; do
  ensure_slot "$n"
done

info "Zapisano ${E2E_ENV}."
if [[ -x "${ROOT}/deploy/verify-e2e-test-users.sh" ]]; then
  bash "${ROOT}/deploy/verify-e2e-test-users.sh"
else
  info "Uruchom weryfikację: sudo bash ${ROOT}/deploy/verify-e2e-test-users.sh"
fi
info "Testy gier: sudo bash ${ROOT}/deploy/run-e2e-games-vps.sh"