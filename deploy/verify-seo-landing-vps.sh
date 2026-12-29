#!/usr/bin/env bash
# Smoke SEO po deploy (Faza G): sitemap + landing.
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

home="$(fetch "$BASE_URL/")" || {
  warn "Nie można pobrać strony głównej"
  exit 1
}

if grep -qi 'Popularne gry online' <<<"$home"; then
  ok "landing: sekcja popularnych gier"
else
  warn "Brak tekstu „Popularne gry online” na / (SPA — sprawdź w przeglądarce po hydrate)"
fi

if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi

echo "SEO landing — podstawowy smoke OK ($BASE_URL)."