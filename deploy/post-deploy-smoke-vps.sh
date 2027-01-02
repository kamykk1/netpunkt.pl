#!/usr/bin/env bash
# Szybki smoke po update-vps.sh (RLS gier + opcjonalnie Mahjong E2E rig).
#
#   sudo bash /opt/netpunkt-src/deploy/post-deploy-smoke-vps.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ ! -f "$ROOT/deploy/vps-install-service-crons.sh" ]]; then
  echo "UWAGA: checkout na VPS jest stary (brak vps-install-service-crons.sh)." >&2
  echo "  sudo bash $ROOT/deploy/vps-git-sync.sh main && sudo bash $ROOT/deploy/update-vps.sh" >&2
fi

echo "=== npm audit (high+) ==="
if (cd "$ROOT" && npm audit --audit-level=high); then
  echo "OK: brak podatności high/critical w lockfile"
else
  echo "UWAGA: npm audit zgłasza high/critical — zmerguj fix zależności (npm audit fix) i update-vps." >&2
fi

echo "=== RLS gier ==="
bash "$ROOT/deploy/verify-game-rls-vps.sh"

echo "=== Lobby / wiszące mecze (informacyjnie) ==="
if [[ -x "$ROOT/deploy/verify-game-lobby-cleanup-vps.sh" ]]; then
  RUN_ABANDON=0 bash "$ROOT/deploy/verify-game-lobby-cleanup-vps.sh" || \
    echo "Lobby cleanup — uruchom update-vps.sh, potem RUN_ABANDON=1 deploy/run-abandon-empty-lobbies-vps.sh" >&2
else
  echo "Brak verify-game-lobby-cleanup-vps.sh — zaktualizuj repo (vps-git-sync main)." >&2
fi

echo "=== Mahjong E2E rig (opcjonalnie) ==="
if bash "$ROOT/deploy/verify-mahjong-e2e-rig-vps.sh"; then
  :
else
  echo "Mahjong rig nieaktywny — test wygranej pozostanie skipped (OK na produkcji)." >&2
  echo "  Pełny rig: MAHJONG_E2E_RIG=1 w /etc/netpunkt/e2e.env + update-vps.sh" >&2
fi

echo "=== Sklep marketplace (crony cen, informacyjnie) ==="
if bash "$ROOT/deploy/verify-shop-cron-secrets-vps.sh"; then
  :
else
  echo "Sklep — sekrety cronów: sudo bash $ROOT/deploy/ensure-shop-cron-secrets-vps.sh" >&2
fi
if bash "$ROOT/deploy/verify-shop-orders-flow-vps.sh" 2>/dev/null; then
  :
else
  echo "Sklep — edge sync cen (opcjonalny publiczny smoke z BASE_URL)." >&2
fi

echo "=== Cashback sync (konfiguracja) ==="
if bash "$ROOT/deploy/verify-cashback-sync-vps.sh"; then
  :
else
  echo "Cashback sync wymaga SYNC_CRON_SECRET + update-vps — patrz UWAGA powyżej." >&2
  echo "  sudo bash $ROOT/deploy/ensure-sync-cron-secret-vps.sh && sudo bash $ROOT/deploy/update-vps.sh" >&2
fi

echo "=== Cron root (informacyjnie) ==="
CRON_ROOT="$(crontab -l 2>/dev/null || true)"
for marker in abandon-stale-game-rooms-cron.sh run-cashback-sync-vps.sh run-shop-prices-sync-vps.sh run-shop-alert-emails-vps.sh; do
  if printf '%s\n' "$CRON_ROOT" | grep -Fq "$marker"; then
    echo "OK: cron zawiera $marker"
  else
    echo "Brak crona: $marker — po sync kodu: sudo bash $ROOT/deploy/vps-install-service-crons.sh" >&2
  fi
done

echo "=== Kampanie e-mail (Resend, informacyjnie) ==="
if bash "$ROOT/deploy/verify-resend-campaign-vps.sh"; then
  :
else
  echo "Resend nie skonfigurowany — OK jeśli nie używasz kampanii; patrz deploy/stack/email-resend.env.example" >&2
fi

echo "=== Faza G — SEO + maile powitalne (informacyjnie) ==="
if bash "$ROOT/deploy/verify-seo-landing-vps.sh"; then
  :
else
  echo "SEO smoke — sprawdź sitemap / build; patrz verify-seo-landing-vps.sh" >&2
fi
if bash "$ROOT/deploy/verify-transactional-email-vps.sh"; then
  :
else
  echo "Transactional e-mail — Resend lub edge send-welcome-email; patrz POST_DEPLOY_CHECKLIST.md" >&2
fi

echo "=== Smoke zakończony ==="
echo "Pełna checklist Fazy G: bash $ROOT/deploy/verify-faza-g-vps.sh"