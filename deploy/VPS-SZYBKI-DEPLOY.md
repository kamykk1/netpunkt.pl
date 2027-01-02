# VPS — szybki deploy po merge (netpunkt.pl)

Ścieżka domyślna: `/opt/netpunkt-src`.

## 1. Kod + build

**Nie używaj `git pull` w `/opt/netpunkt-src`** — przy lokalnych commitach na VPS dostaniesz „divergent branches”. Zamiast tego:

```bash
sudo bash /opt/netpunkt-src/deploy/vps-git-sync.sh main
# albo tylko:
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
```

(`update-vps.sh` robi `fetch` + `reset --hard` tak jak sync.)

Jeśli `vps-install-service-crons.sh: No such file` — **zawsze najpierw krok 1** (stary checkout).

## 2. Crony serwisowe (lobby TTL + cashback)

```bash
# Sekret crona (jeśli smoke: „SYNC_CRON_SECRET musi mieć ≥16 znaków”):
sudo bash /opt/netpunkt-src/deploy/ensure-sync-cron-secret-vps.sh
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
sudo bash /opt/netpunkt-src/deploy/vps-install-service-crons.sh
```

## 3. Crony sklepu (ceny + digest tygodniowy)

Po migracji `20261231180000_shop_platform_enhancements`:

```bash
sudo bash /opt/netpunkt-src/deploy/ensure-shop-cron-secrets-vps.sh
sudo bash /opt/netpunkt-src/deploy/verify-shop-cron-secrets-vps.sh
sudo bash /opt/netpunkt-src/deploy/run-shop-prices-sync-vps.sh
sudo bash /opt/netpunkt-src/deploy/vps-install-service-crons.sh   # dodaje crony sklepu
```

Smoke: `bash deploy/verify-shop-orders-flow-vps.sh` (publiczny URL) lub w stacku `run-shop-prices-sync-vps.sh`.

## 4. Smoke ogólny

```bash
sudo bash /opt/netpunkt-src/deploy/post-deploy-smoke-vps.sh
```

Oczekiwane: `update_policies = 0`, crony abandon + cashback w `crontab -l`, sekcja cashback-sync w smoke (sekret + edge).

```bash
sudo bash /opt/netpunkt-src/deploy/verify-cashback-sync-vps.sh
```

## 5. Mahjong E2E 6/6 (opcjonalnie)

```bash
# deploy/stack/.env
ALLOW_MAHJONG_E2E_RIG=1
# /etc/netpunkt/e2e.env
MAHJONG_E2E_RIG=1
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
sudo bash /opt/netpunkt-src/deploy/verify-mahjong-e2e-rig-vps.sh
```

## 6. Cashback sync ręcznie

```bash
sudo bash /opt/netpunkt-src/deploy/run-cashback-sync-vps.sh
```

Skrypt woła **bramkę lokalną** (`127.0.0.1:8000`), **po jednej sieci afiliacyjnej** na request — unika 504 (limit CPU edge). Oczekiwane: `cashback-sync OK`. **504** z panelu admin: `fix-vps-nginx-api-proxy.sh`. Ostrzeżenie Vite o chunk >500 kB nie blokuje wdrożenia.

Klucze **webepartners.pl** (e-mail + API) zapisuj w panelu **Partnerzy → Synchronizacja sieci** (toast „Zapisano.”), nie w „Programy partnerskie”. Szczegóły: `POST_DEPLOY_CHECKLIST.md` → sekcja webepartners.

Po deploy (Faza G + lobby + smoke — jeden skrypt):

```bash
sudo bash /opt/netpunkt-src/deploy/run-post-merge-checklist-vps.sh
```

**Faza H — sklep + SMTP + cashback:**

```bash
sudo bash /opt/netpunkt-src/deploy/run-faza-h-complete-checklist-vps.sh
# albo osobno:
sudo bash /opt/netpunkt-src/deploy/run-faza-h-operational-checklist-vps.sh
sudo bash /opt/netpunkt-src/deploy/run-faza-h-cashback-checklist-vps.sh
RUN_WEBEPARTNERS_SYNC=1 sudo bash /opt/netpunkt-src/deploy/run-faza-h-cashback-checklist-vps.sh
```

Sam Faza G: `verify-faza-g-vps.sh`. Lobby: `run-abandon-empty-lobbies-vps.sh` lub **Admin → Ustawienia → Gry → Wyczyść wiszące pokoje**.

## 7. Regresja E2E (przed większym release)

Wymaga `/etc/netpunkt/e2e.env` (konta testowe) — patrz `E2E-KONTA-VPS.md`.

```bash
sudo bash /opt/netpunkt-src/deploy/run-e2e-prod-vps.sh
```

Rdzeń + extended (bez pełnego `run-e2e-vps.sh` z całą paczką gier multi).

Powiązane: `POST_DEPLOY_CHECKLIST.md`, `E2E-KONTA-VPS.md`.