#!/usr/bin/env bash
# Stawia bazę netpunkt w Dockerze: Postgres, logowanie i API zgodne z klientem Supabase.
# Uruchom z katalogu repozytorium albo dowolnego miejsca:
#   bash deploy/install-database.sh
# Na VPS woła ten skrypt deploy/install-vps.sh.
# Zmienne, które można podać przed startem: API_EXTERNAL_URL, SITE_URL, PUBLIC_ORIGIN,
# GATEWAY_PORT, EDGE_FUNCTIONS_PORT, ADMIN_EMAIL, ADMIN_PASSWORD.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK="$ROOT/deploy/stack"
ENV_FILE="$STACK/.env"
CREDENTIALS="$STACK/credentials.txt"
WRITE_FRONTEND_ENV=1

for arg in "$@"; do
  case "$arg" in
    --no-frontend-env) WRITE_FRONTEND_ENV=0 ;;
    --local-dev) export GOTRUE_MAILER_AUTOCONFIRM=true ;;
    -h|--help)
      echo "Użycie: bash deploy/install-database.sh [--no-frontend-env] [--local-dev]"
      echo "  --local-dev  potwierdzaj e-mail przy rejestracji bez wysyłki (tylko dev)"
      exit 0
      ;;
    *)
      echo "Nieznany argument: $arg" >&2
      exit 1
      ;;
  esac
done

info() { printf '\033[0;32m[INFO]\033[0m %s\n' "$*"; }
die() { printf '\033[0;31m[BŁĄD]\033[0m %s\n' "$*" >&2; exit 1; }

if docker info >/dev/null 2>&1; then
  DOCKER=(docker)
elif sudo docker info >/dev/null 2>&1; then
  DOCKER=(sudo docker)
else
  if command -v systemctl >/dev/null 2>&1; then
    sudo systemctl start docker >/dev/null 2>&1 || true
  fi
  if command -v service >/dev/null 2>&1; then
    sudo service docker start >/dev/null 2>&1 || true
  fi
  if docker info >/dev/null 2>&1; then
    DOCKER=(docker)
  elif sudo docker info >/dev/null 2>&1; then
    DOCKER=(sudo docker)
  else
    die "Docker nie działa. Zainstaluj docker.io i uruchom usługę docker."
  fi
fi

compose() {
  "${DOCKER[@]}" compose --env-file "$ENV_FILE" "$@"
}

generate_keys() {
  JWT_SECRET="$1" node --input-type=module <<'EOF'
import crypto from 'node:crypto';
const secret = process.env.JWT_SECRET;
const now = Math.floor(Date.now() / 1000);
const exp = now + 60 * 60 * 24 * 365 * 10;
function sign(role) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ role, iss: 'supabase', iat: now, exp })).toString('base64url');
  const data = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${signature}`;
}
process.stdout.write(`${sign('anon')}\n${sign('service_role')}\n`);
EOF
}

if [[ ! -f "$ENV_FILE" ]]; then
  info "Tworzę nową konfigurację bazy."
  POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-$(openssl rand -hex 24)}"
  JWT_SECRET="${JWT_SECRET:-$(openssl rand -hex 32)}"
  JWT_EXPIRY="${JWT_EXPIRY:-3600}"
  GATEWAY_PORT="${GATEWAY_PORT:-8000}"
  EDGE_FUNCTIONS_PORT="${EDGE_FUNCTIONS_PORT:-9000}"
  API_EXTERNAL_URL="${API_EXTERNAL_URL:-http://127.0.0.1:${GATEWAY_PORT}}"
  SITE_URL="${SITE_URL:-http://127.0.0.1:3000}"
  PUBLIC_ORIGIN="${PUBLIC_ORIGIN:-http://127.0.0.1:3000}"
  ADMIN_EMAIL="${ADMIN_EMAIL:-admin@netpunkt.local}"
  if [[ -z "${ADMIN_PASSWORD:-}" ]]; then
    ADMIN_PASSWORD="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 20)"
  fi
  mapfile -t KEYS < <(generate_keys "$JWT_SECRET")
  ANON_KEY="${KEYS[0]}"
  SERVICE_ROLE_KEY="${KEYS[1]}"
  PUBLISH_APP_ORIGINS="${NETPUNKT_PUBLISH_ORIGIN:-${PUBLISH_APP_ORIGINS:-}}"
  ALLOWED_ORIGINS="${PUBLIC_ORIGIN},${SITE_URL}"
  if [[ -n "${PUBLISH_APP_ORIGINS}" ]]; then
    ALLOWED_ORIGINS="${ALLOWED_ORIGINS},${PUBLISH_APP_ORIGINS}"
  fi
  umask 077
  cat > "$ENV_FILE" <<EOF
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
JWT_SECRET=${JWT_SECRET}
JWT_EXPIRY=${JWT_EXPIRY}
GATEWAY_PORT=${GATEWAY_PORT}
EDGE_FUNCTIONS_PORT=${EDGE_FUNCTIONS_PORT}
FUNCTIONS_VERIFY_JWT=true
API_EXTERNAL_URL=${API_EXTERNAL_URL}
SITE_URL=${SITE_URL}
PUBLIC_ORIGIN=${PUBLIC_ORIGIN}
ADMIN_EMAIL=${ADMIN_EMAIL}
ADMIN_PASSWORD=${ADMIN_PASSWORD}
ANON_KEY=${ANON_KEY}
SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}
# Produkcja: false. Tylko --local-dev lub jawne GOTRUE_MAILER_AUTOCONFIRM=true włącza auto-potwierdzenie.
GOTRUE_MAILER_AUTOCONFIRM=${GOTRUE_MAILER_AUTOCONFIRM:-false}
# Opcjonalny origin podglądu Publish (Cursor): export NETPUNKT_PUBLISH_ORIGIN=https://twoj-podglad.apps.grok.bot
PUBLISH_APP_ORIGINS=${PUBLISH_APP_ORIGINS}
ALLOWED_ORIGINS=${ALLOWED_ORIGINS}
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
# Cron cashback-sync (min. 16 znaków): deploy/run-cashback-sync-vps.sh
SYNC_CRON_SECRET=
# Bramka edge: FUNCTIONS_VERIFY_JWT=true + supabase/config.toml (postbacki: verify_jwt=false)
EOF
  umask 022
else
  info "Używam istniejącej konfiguracji $ENV_FILE"
  if ! grep -q '^EDGE_FUNCTIONS_PORT=' "$ENV_FILE"; then
    echo "EDGE_FUNCTIONS_PORT=9000" >> "$ENV_FILE"
  fi
  if ! grep -q '^FUNCTIONS_VERIFY_JWT=' "$ENV_FILE"; then
    echo "FUNCTIONS_VERIFY_JWT=true" >> "$ENV_FILE"
  fi
  if ! grep -q '^SYNC_CRON_SECRET=' "$ENV_FILE"; then
    echo "# Cron cashback-sync (min. 16 znaków)" >> "$ENV_FILE"
    echo "SYNC_CRON_SECRET=" >> "$ENV_FILE"
  fi
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

# Po stronie serwera auth wołamy bramkę Docker (localhost), nie publiczny URL — unikamy 301 HTTP→HTTPS przy POST.
auth_internal_base() {
  if [[ -n "${NETPUNKT_AUTH_INTERNAL_URL:-}" ]]; then
    printf '%s' "${NETPUNKT_AUTH_INTERNAL_URL%/}"
    return
  fi
  printf 'http://127.0.0.1:%s' "${GATEWAY_PORT:-8000}"
}

if [[ -z "${ALLOWED_ORIGINS// }" ]]; then
  echo "BŁĄD: ALLOWED_ORIGINS w $ENV_FILE jest puste — ustaw domeny frontu (np. https://netpunkt.pl, https://netpunkt-podglad.apps.grok.bot)." >&2
  exit 1
fi

write_public_client_config() {
  local cfg="$STACK/public-client-config.json"
  umask 077
  node -e "
    const fs=require('fs');
    fs.writeFileSync(process.argv[1], JSON.stringify({
      supabaseUrl: process.argv[2],
      anonKey: process.argv[3],
    }));
  " "$cfg" "${API_EXTERNAL_URL}" "${ANON_KEY}"
  chmod 600 "$cfg"
  umask 022
}

write_public_client_config

cd "$STACK"
info "Uruchamiam bazę."
compose up -d db
ready=0
for _ in $(seq 1 60); do
  if compose exec -T db pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done
[[ "$ready" -eq 1 ]] || die "Baza nie przyjęła połączeń."
info "Przekazuję schemat auth usłudze logowania."
compose exec -T db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$STACK/db/auth-owner.sql"
info "Uruchamiam logowanie i API."
compose up -d --force-recreate --no-deps auth rest
compose up -d --force-recreate --no-deps edge
compose up -d --force-recreate --no-deps gateway

AUTH_INTERNAL="$(auth_internal_base)"
info "Czekam, aż logowanie odpowie (${AUTH_INTERNAL}/auth/v1/health)"
ready=0
for _ in $(seq 1 90); do
  if curl -sf "${AUTH_INTERNAL}/auth/v1/health" >/dev/null; then
    ready=1
    break
  fi
  if curl -sf "${API_EXTERNAL_URL}/auth/v1/health" >/dev/null; then
    ready=1
    break
  fi
  sleep 2
done
if [[ "$ready" -ne 1 ]]; then
  compose logs --tail 100 db auth gateway || true
  die "Usługa logowania nie wstała. Sprawdź logi kontenerów netpunkt-db i netpunkt-auth."
fi

psql_exec() {
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"
}

info "Przygotowuję rejestr migracji."
psql_exec <<'SQL'
CREATE TABLE IF NOT EXISTS public.netpunkt_schema_migrations (
  filename text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
SQL

apply_sql() {
  local name="$1"
  local path="$2"
  local already
  already="$(psql_exec -tA -c "SELECT 1 FROM public.netpunkt_schema_migrations WHERE filename = '${name}'" </dev/null || true)"
  already="$(echo "$already" | tr -d '[:space:]')"
  if [[ "$already" == "1" ]]; then
    return 0
  fi
  info "Wgrywam ${name}"
  if ! psql_exec < "$path"; then
    die "Migracja nie przeszła: ${name}"
  fi
  psql_exec -c "INSERT INTO public.netpunkt_schema_migrations(filename) VALUES ('${name}')" </dev/null
}

apply_sql "bootstrap.sql" "$STACK/db/bootstrap.sql"

while IFS= read -r file; do
  apply_sql "$(basename "$file")" "$file"
done < <(find "$ROOT/supabase/migrations" -type f -name '*.sql' | sort)

info "Nadaję uprawnienia rolom API."
psql_exec < "$STACK/db/grants.sql"
psql_exec -c "NOTIFY pgrst, 'reload schema';" </dev/null

info "Zakładam konto administratora ${ADMIN_EMAIL}"
signup_body="$(ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_PASSWORD="$ADMIN_PASSWORD" node --input-type=module -e 'process.stdout.write(JSON.stringify({email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}))')"
signup_response="$(curl -sS -X POST "${AUTH_INTERNAL}/auth/v1/signup" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d "$signup_body")"

user_id="$(SIGNUP_RESPONSE="$signup_response" node --input-type=module -e '
const raw = process.env.SIGNUP_RESPONSE || "";
let data = {};
try { data = JSON.parse(raw); } catch { data = {}; }
const id = data.user?.id || data.id || "";
if (id) process.stdout.write(id);
')"

if [[ -z "$user_id" ]]; then
  login_response="$(curl -sS -X POST "${AUTH_INTERNAL}/auth/v1/token?grant_type=password" \
    -H "apikey: ${ANON_KEY}" \
    -H "Authorization: Bearer ${ANON_KEY}" \
    -H "Content-Type: application/json" \
    -d "$signup_body")"
  user_id="$(LOGIN_RESPONSE="$login_response" node --input-type=module -e '
const raw = process.env.LOGIN_RESPONSE || "";
let data = {};
try { data = JSON.parse(raw); } catch { data = {}; }
const id = data.user?.id || "";
if (id) process.stdout.write(id);
')"
fi

if [[ -z "$user_id" ]]; then
  if [[ "$WRITE_FRONTEND_ENV" -eq 0 ]]; then
    info "Pominięto bootstrap admina (aktualizacja VPS). Konto już może istnieć — w razie potrzeby: ADMIN_EMAIL=… ADMIN_PASSWORD=… bash deploy/upsert-admin.sh"
  else
    die "Nie udało się utworzyć ani zalogować administratora. Odpowiedź: ${signup_response}"
  fi
elif [[ "$WRITE_FRONTEND_ENV" -eq 0 ]]; then
  info "Aktualizacja VPS: pomijam zapis profilu bootstrap (${ADMIN_EMAIL}) — użyj deploy/upsert-admin.sh dla moderatora."
else
psql_exec <<SQL
DO \$\$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'enforce_user_profile_security'
  ) THEN
    ALTER TABLE public.user_profiles DISABLE TRIGGER enforce_user_profile_security;
  END IF;
END \$\$;
INSERT INTO public.user_profiles (
  id, display_name, login, referral_code, is_moderator, membership_level, created_date, updated_date
)
VALUES (
  '${user_id}',
  'Administrator',
  'admin',
  'ADMINLOCAL',
  true,
  5,
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
  SET is_moderator = true,
      display_name = COALESCE(public.user_profiles.display_name, 'Administrator'),
      updated_date = now();
DO \$\$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'enforce_user_profile_security'
  ) THEN
    ALTER TABLE public.user_profiles ENABLE TRIGGER enforce_user_profile_security;
  END IF;
END \$\$;
SQL
fi

if [[ "$WRITE_FRONTEND_ENV" -eq 1 ]]; then
  cat > "$ROOT/.env" <<EOF
VITE_SUPABASE_URL=${API_EXTERNAL_URL}
VITE_SUPABASE_ANON_KEY=${ANON_KEY}
EOF
  info "Zapisano $ROOT/.env dla serwera deweloperskiego Vite."
fi

umask 077
cat > "$CREDENTIALS" <<EOF
API: ${API_EXTERNAL_URL}
E-mail administratora: ${ADMIN_EMAIL}
Hasło administratora: ${ADMIN_PASSWORD}
Panel (serwer deweloperski): ${SITE_URL}/AdminPanel
EOF
umask 022

write_public_client_config
compose up -d --force-recreate --no-deps edge gateway 2>/dev/null || compose up -d --force-recreate edge gateway

info "Baza jest gotowa."
echo "  API:    ${API_EXTERNAL_URL}"
echo "  Admin:  ${ADMIN_EMAIL}"
echo "  Hasło:  ${ADMIN_PASSWORD}"
echo "  Panel:  ${SITE_URL}/AdminPanel"
