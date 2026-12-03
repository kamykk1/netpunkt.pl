#!/usr/bin/env bash
# Wypisuje wartości do Cursor Publish / lokalnego .env (po install-database.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/deploy/stack/.env"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "Brak $ENV_FILE — uruchom: bash deploy/install-database.sh" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
echo ""
echo "=== Cursor Publish (netpunkt-podglad) ==="
echo "VITE_SUPABASE_URL=${API_EXTERNAL_URL}"
echo ""
echo "NIE ustawiaj VITE_SUPABASE_ANON_KEY w Publish — klucz pobierze aplikacja z:"
echo "  ${API_EXTERNAL_URL}/functions/v1/public-client-config"
echo ""
echo "=== Lokalny dev (.env w repo) ==="
echo "VITE_SUPABASE_URL=${API_EXTERNAL_URL}"
echo "VITE_SUPABASE_ANON_KEY=${ANON_KEY}"
echo ""
echo "Szczegóły: deploy/stack/credentials.txt"