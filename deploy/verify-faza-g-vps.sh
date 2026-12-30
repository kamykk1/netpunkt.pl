#!/usr/bin/env bash
# Zbiorcza weryfikacja Fazy G na VPS po update-vps.sh (nie zastępuje pełnego E2E).
#
#   sudo bash /opt/netpunkt-src/deploy/verify-faza-g-vps.sh
#   BASE_URL=https://netpunkt.pl bash deploy/verify-faza-g-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export BASE_URL="${BASE_URL:-https://netpunkt.pl}"
FAIL=0

run_step() {
  local title="$1"
  shift
  echo ""
  echo "=== $title ==="
  if "$@"; then
    echo "OK: $title"
  else
    echo "UWAGA: $title — sprawdź log powyżej (deploy/POST_DEPLOY_CHECKLIST.md)" >&2
    FAIL=1
  fi
}

run_step "SEO / landing" bash "$ROOT/deploy/verify-seo-landing-vps.sh"
run_step "E-mail (Resend/SMTP + send-welcome-email)" bash "$ROOT/deploy/verify-transactional-email-vps.sh"

echo ""
echo "=== Lobby / wiszące mecze (informacyjnie) ==="
if [[ -x "$ROOT/deploy/verify-game-lobby-cleanup-vps.sh" ]]; then
  RUN_ABANDON=0 bash "$ROOT/deploy/verify-game-lobby-cleanup-vps.sh" || echo "INFO: update-vps + run-abandon-empty-lobbies-vps.sh" >&2
else
  echo "INFO: po vps-git-sync — verify-game-lobby-cleanup-vps.sh (Admin też: Wyczyść wiszące pokoje)"
fi

echo ""
echo "=== webepartners.pl (opcjonalnie, wymaga kluczy API) ==="
echo "Panel → Synchronizacja sieci → Zapisz dane API → sync."
if [[ "${RUN_WEBEPARTNERS_SYNC:-0}" == "1" ]]; then
  run_step "Sync webepartners" bash "$ROOT/deploy/verify-webepartners-cashback-vps.sh"
else
  echo "INFO: aby wykonać test sync tutaj: RUN_WEBEPARTNERS_SYNC=1 bash $ROOT/deploy/verify-faza-g-vps.sh"
fi

echo ""
if [[ "$FAIL" -ne 0 ]]; then
  echo "Faza G — część checków nie przeszła (patrz UWAGA)." >&2
  exit 1
fi

echo "Faza G — weryfikacja VPS OK ($BASE_URL)."
echo "Opcjonalnie: Resend lub SMTP w .env + update-vps; REQUIRE_OUTBOUND=1 dla twardego checku wysyłki."