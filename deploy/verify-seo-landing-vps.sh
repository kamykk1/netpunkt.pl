#!/usr/bin/env bash
# Smoke SEO po deploy (Faza G): sitemap (decydujące) + opcjonalnie podpowiedź o SPA.
#
#   sudo bash /opt/netpunkt-src/deploy/verify-seo-landing-vps.sh
#   BASE_URL=https://netpunkt.pl bash deploy/verify-seo-landing-vps.sh
#
set -euo pipefail

BASE_URL="${BASE_URL:-https://netpunkt.pl}"
BASE_URL="${BASE_URL%/}"
FAIL=0

warn() { echo "UWAGA: $*" >&2; FAIL=1; }
ok() { echo "OK: $*"; }
info() { echo "INFO: $*"; }

fetch() {
  curl -fsSL --max-time 25 "$1"
}

sitemap="$(fetch "$BASE_URL/sitemap.xml")" || {
  warn "Nie można pobrać $BASE_URL/sitemap.xml"
  exit 1
}

if grep -q 'netpunkt.pl/Games</loc>' <<<"$sitemap"; then
  ok "sitemap: /Games"
else
  warn "Brak /Games w sitemap — uruchom build (npm run build) na VPS"
fi

gra_count="$(grep -c 'netpunkt.pl/Gra/' <<<"$sitemap" || true)"
if [[ "${gra_count:-0}" -ge 40 ]]; then
  ok "sitemap: $gra_count URL /Gra/*"
else
  warn "Mało stron /Gra/* w sitemap ($gra_count) — oczekiwano ~50+"
fi

# Sekcja na / jest lazy (React) — curl nie zobaczy tekstu; nie traktuj tego jako błąd deployu.
if fetch "$BASE_URL/" >/dev/null 2>&1; then
  ok "landing: / odpowiada (treść gier — lazy w przeglądarce)"
else
  warn "Nie można pobrać strony głównej"
fi

if [[ "${CHECK_LANDING_HTML_TEXT:-0}" == "1" ]]; then
  home="$(fetch "$BASE_URL/")"
  if grep -qi 'Popularne gry online' <<<"$home"; then
    ok "landing HTML: „Popularne gry online” w pierwszym HTML"
  else
    info "Brak tekstu sekcji w statycznym HTML (normalne dla Vite/React lazy)"
  fi
fi

if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi

echo "SEO landing — smoke OK ($BASE_URL). Sekcję gier potwierdź w przeglądarce na /."