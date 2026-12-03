#!/usr/bin/env bash
# Ręczne podniesienie serwera w bieżącej sesji agenta (gdy start jeszcze nie działa).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:3000/; then
  echo "OK: serwer już działa na http://127.0.0.1:3000"
  exit 0
fi

echo "Uruchamiam serwer na porcie 3000..."
tmux -f /exec-daemon/tmux.portal.conf has-session -t "=vite-dev" 2>/dev/null &&
  tmux -f /exec-daemon/tmux.portal.conf kill-session -t vite-dev || true
tmux -f /exec-daemon/tmux.portal.conf new-session -d -s vite-dev -c "$ROOT" -- \
  bash -lc 'set -a; [ -f .env ] && source .env; set +a; while true; do npm run dev || sleep 2; done'

for i in $(seq 1 40); do
  if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:3000/; then
    echo "OK: http://127.0.0.1:3000"
    echo "W Cursorze: ikona wtyczki → port 3000 → Open in internal browser"
    exit 0
  fi
  sleep 0.5
done

echo "Błąd: serwer nie odpowiada — sprawdź log: tmux attach -t vite-dev" >&2
exit 1