# Aktualizacja Netpunkt na VPS

**Pełna instalacja na nowym VPS:** zobacz [`deploy/INSTALACJA-VPS.md`](INSTALACJA-VPS.md) — jedna komenda `install-fresh-vps.sh`.

**Katalog strony (pliki HTML/JS):** `/var/www/netpunkt.pl` — **nginx na serwerze musi mieć ten sam `root`** (u Ciebie często jest `/var/www/netpunkt` bez `.pl`; wtedy strona serwuje stary JS).  
**Synchronizacja:** `sudo bash deploy/sync-nginx-www-root.sh` albo w nginx: `root /var/www/netpunkt.pl;`  
**Kod źródłowy (git):** `/opt/netpunkt-src`  
**Konfiguracja Docker (baza/API):** `/opt/netpunkt-src/deploy/stack`

## Jednorazowo (pierwsza aktualizacja po zmianie ścieżki)

Jeśli nginx wskazuje jeszcze na stary katalog (`/var/www/netpunkt`), popraw `root` w  
`/etc/nginx/sites-available/netpunkt` na:

```nginx
root /var/www/netpunkt.pl;
```

Potem: `nginx -t && systemctl reload nginx`

## Aktualizacja z panelu administracyjnego

Po migracji `20261205200000` i usłudze `netpunkt-deployment-watcher.service`:

1. Zaloguj się jako admin → **Ustawienia** → karta **Aktualizacja aplikacji (VPS)**.
2. Porównaj wersję na serwerze z GitHub i kliknij **Zainstaluj aktualizację z GitHub**.
3. Watcher uruchamia `deploy/update-vps.sh` — **baza Docker (wolumen `db-data`) nie jest kasowana**.

Włączenie watchera (jednorazowo na VPS):

```bash
chmod +x /opt/netpunkt-src/deploy/deployment-watcher.sh
cp /opt/netpunkt-src/deploy/systemd/netpunkt-deployment-watcher.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now netpunkt-deployment-watcher.service
```

## Gdy `deploy/*.sh` nie istnieje w `/opt/netpunkt-src`

Stary katalog lub niedokończony klon — skrypty są tylko w repozytorium Git. **Bootstrap (root):**

```bash
curl -fsSL "https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/bootstrap-vps-src.sh" | bash -s main
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
sudo bash /opt/netpunkt-src/deploy/verify-vps-health.sh
```

Ręcznie (bez curl):

```bash
mkdir -p /etc/netpunkt
cat > /etc/netpunkt/update.env <<'EOF'
NETPUNKT_REPO_URL=https://github.com/kamykk1/netpunkt.pl.git
NETPUNKT_GIT_BRANCH=main
NETPUNKT_APP_DIR=/var/www/netpunkt.pl
NETPUNKT_SRC_DIR=/opt/netpunkt-src
NETPUNKT_LEGACY_APP_DIR=/var/www/netpunkt
EOF
rm -rf /opt/netpunkt-src
git clone --branch main --depth 1 https://github.com/kamykk1/netpunkt.pl.git /opt/netpunkt-src
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
```

Diagnostyka: `ls -la /opt/netpunkt-src` i `test -d /opt/netpunkt-src/deploy && echo OK || echo brak deploy`.

## Błąd `fatal: ambiguous argument 'origin/main': unknown revision`

Przy **płytkim klonie** (`--depth 1`) ref `origin/main` istnieje dopiero po `git fetch origin main`, nie po samym `git fetch origin`.

**Nie używaj:**

```bash
cd /opt/netpunkt-src && git fetch origin && git reset --hard origin/main   # może się wywalić
```

**Zamiast tego (root):**

```bash
sudo bash /opt/netpunkt-src/deploy/set-vps-git-branch.sh main
sudo bash /opt/netpunkt-src/deploy/vps-git-sync.sh main
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
```

Albo jednorazowo odśwież całe repo:

```bash
curl -fsSL "https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/bootstrap-vps-src.sh" | bash -s main
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
```

## Standardowa aktualizacja (jako root)

**Zalecane (gałąź + update w jednym kroku):**

```bash
sudo bash /opt/netpunkt-src/deploy/set-vps-git-branch.sh cursor/game-catalog-expansion-50a1
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
sudo bash /opt/netpunkt-src/deploy/verify-vps-health.sh
```

Po scaleniu PR z katalogiem gier przełącz na `main`:

```bash
sudo bash /opt/netpunkt-src/deploy/set-vps-git-branch.sh main
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
```

Gałąź trzymana jest w `/etc/netpunkt/update.env` (działa zwykłe `sudo`, bez `sudo -E`).

```bash
export NETPUNKT_REPO_URL='https://github.com/kamykk1/netpunkt.pl.git'
export NETPUNKT_GIT_BRANCH='cursor/game-catalog-expansion-50a1'
export NETPUNKT_APP_DIR='/var/www/netpunkt.pl'
export NETPUNKT_SRC_DIR='/opt/netpunkt-src'

**Uwaga:** na wielu VPS `sudo -E` **nie** przenosi `NETPUNKT_GIT_BRANCH` — skrypt ściąga wtedy `main` i wywali edge (`no such service: edge`).

Ustaw gałąź trwale (jednorazowo):

```bash
sudo bash /opt/netpunkt-src/deploy/set-vps-git-branch.sh cursor/literaki-financial-login-50a1
```

albo ręcznie `/etc/netpunkt/update.env`, potem:

```bash
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
```

Alternatywa bez pliku: `sudo NETPUNKT_GIT_BRANCH=cursor/literaki-financial-login-50a1 bash /opt/netpunkt-src/deploy/update-vps.sh`

Jeśli repozytorium nie jest jeszcze sklonowane:

```bash
export NETPUNKT_REPO_URL='https://github.com/kamykk1/netpunkt.pl.git'
export NETPUNKT_GIT_BRANCH='cursor/literaki-financial-login-50a1'
export NETPUNKT_APP_DIR='/var/www/netpunkt.pl'
export NETPUNKT_SRC_DIR='/opt/netpunkt-src'

sudo git clone --branch "$NETPUNKT_GIT_BRANCH" --depth 1 "$NETPUNKT_REPO_URL" "$NETPUNKT_SRC_DIR"
sudo bash "$NETPUNKT_SRC_DIR/deploy/install-vps.sh" netpunkt.pl
```

## Administrator (hasło tylko w terminalu, nie w repo)

```bash
cd /opt/netpunkt-src
sudo ADMIN_EMAIL='admin@twoja-domena.pl' ADMIN_PASSWORD='TwojeHaslo' bash deploy/upsert-admin.sh
```

## Aktualizacja zatrzymała się na „301 Moved Permanently” przy adminie

Migracje mogły przejść, ale **build frontendu się nie wykonał**. Na VPS uruchom ponownie (po `git pull` z poprawką deploy) albo ręcznie dokończ build:

```bash
cd /opt/netpunkt-src
source deploy/stack/.env
# Klucz anon jest publiczny (id projektu w przeglądarce) — wczytaj go z deploy/stack/.env przy buildzie,
# nie commituj do repozytorium i nie traktuj jak hasła do API partnerskiego.
export VITE_SUPABASE_URL="${API_EXTERNAL_URL}"
export VITE_SUPABASE_ANON_KEY="${ANON_KEY}"
npm ci && npm run build
rm -rf /var/www/netpunkt.pl/*
cp -a dist/. /var/www/netpunkt.pl/
chown -R www-data:www-data /var/www/netpunkt.pl
grep -rl "Sprawdź połączenie SP" /var/www/netpunkt.pl/assets/
```

W `.env` pole `API_EXTERNAL_URL` powinno być **`https://netpunkt.pl`** (nie `http://`), żeby przeglądarka nie trafiała na przekierowania.

## Centrum finansowe / API `functions/v1` zwraca HTML lub 404

1. **Nginx na hoście** musi mieć `location /functions/v1/` → `proxy_pass http://127.0.0.1:8000` (nie tylko SPA):

   ```bash
   bash /opt/netpunkt-src/deploy/fix-vps-nginx-api-proxy.sh
   ```

2. **Bramka Docker (`netpunkt-gateway`)** musi proxyować do **edge-runtime** (Deno na porcie `9000`). Stary stack miał tylko `public-client-config` jako plik JSON — reszta dostawała 404.

   Po `git pull`:

   ```bash
   bash /opt/netpunkt-src/deploy/fix-vps-edge-functions.sh
   ```

   Oczekiwany test:

   ```bash
   source /opt/netpunkt-src/deploy/stack/.env
   curl -sS "http://127.0.0.1:8000/functions/v1/public-financial-offers" \
     -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" | head -c 200
   ```

   Powinien pojawić się JSON z `"categories"`, nie `<html>`.

3. Przy **403 Forbidden** mimo `Origin: https://netpunkt.pl` — w `.env` często zostaje stary  
   `http://` w `ALLOWED_ORIGINS`. Skrypt `fix-vps-edge-functions.sh` scala listę z `SITE_URL`;  
   ręcznie: `grep -E '^(ALLOWED_ORIGINS|SITE_URL|API_EXTERNAL_URL)=' deploy/stack/.env`

## Po aktualizacji — sprawdzenie

1. `https://netpunkt.pl` — strona główna  
2. `https://netpunkt.pl/login` — logowanie  
3. `docker compose -f /opt/netpunkt-src/deploy/stack/docker-compose.yml --env-file /opt/netpunkt-src/deploy/stack/.env ps` — kontenery `Up`, w tym **`netpunkt-edge`**

## Stripe — katalog nagród (gotówka / hybryda)

Po migracji `20261212120000_shop_orders_stripe_checkout.sql` i wdrożeniu funkcji `proxy-shop-purchase` + `shop-stripe-webhook`:

1. W **`deploy/stack/.env`** na VPS dodaj (sekrety z panelu Stripe, tryb test/live zgodnie z domeną):

   ```env
   STRIPE_SECRET_KEY=sk_live_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```

   Kontener **edge** musi je widzieć (jak pozostałe zmienne funkcji — ten sam plik `.env` co przy `update-vps.sh`).

2. W Stripe → **Developers → Webhooks** utwórz endpoint:

   `https://<twoja-domena-api>/functions/v1/shop-stripe-webhook`

   Zdarzenia: `checkout.session.completed`, `checkout.session.expired`.

3. Upewnij się, że `SITE_URL` / `ALLOWED_ORIGINS` zawiera domenę frontu (np. `https://netpunkt.pl`), żeby powrót z Checkout trafił na `/Shop?shop_payment=success`.

4. Bez `STRIPE_SECRET_KEY` zakupy za gotówkę zwracą **402**; hybryda i pełna gotówka wymagają klucza.

## Publish (podgląd Cursor)

- Adres: `https://netpunkt-podglad.apps.grok.bot/login`  
- Secrets: `NETPUNKT_ANON_KEY` + `VITE_SUPABASE_URL` w ustawieniach Publish  
- W `deploy/stack/.env` na VPS pole `ALLOWED_ORIGINS` musi zawierać  
  `https://netpunkt-podglad.apps.grok.bot`