# Aktualizacja Netpunkt na VPS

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

## Standardowa aktualizacja (jako root)

Do czasu scalenia PR z poprawkami SP/cashback używaj gałęzi `cursor/fix-ad-view-security-50a1`; po merge ustaw `NETPUNKT_GIT_BRANCH='main'`.

```bash
export NETPUNKT_REPO_URL='https://github.com/kamykk1/netpunkt.pl.git'
export NETPUNKT_GIT_BRANCH='cursor/fix-ad-view-security-50a1'
export NETPUNKT_APP_DIR='/var/www/netpunkt.pl'
export NETPUNKT_SRC_DIR='/opt/netpunkt-src'

sudo -E bash /opt/netpunkt-src/deploy/update-vps.sh
```

Jeśli repozytorium nie jest jeszcze sklonowane:

```bash
export NETPUNKT_REPO_URL='https://github.com/kamykk1/netpunkt.pl.git'
export NETPUNKT_GIT_BRANCH='cursor/fix-ad-view-security-50a1'
export NETPUNKT_APP_DIR='/var/www/netpunkt.pl'
export NETPUNKT_SRC_DIR='/opt/netpunkt-src'

sudo git clone --branch "$NETPUNKT_GIT_BRANCH" --depth 1 "$NETPUNKT_REPO_URL" "$NETPUNKT_SRC_DIR"
sudo bash "$NETPUNKT_SRC_DIR/deploy/install-vps.sh" netpunkt.pl
```

## Administrator (hasło tylko w terminalu, nie w repo)

```bash
cd /opt/netpunkt-src
sudo ADMIN_EMAIL='p.kamecki@o2.pl' ADMIN_PASSWORD='TwojeHaslo' bash deploy/upsert-admin.sh
```

## Aktualizacja zatrzymała się na „301 Moved Permanently” przy adminie

Migracje mogły przejść, ale **build frontendu się nie wykonał**. Na VPS uruchom ponownie (po `git pull` z poprawką deploy) albo ręcznie dokończ build:

```bash
cd /opt/netpunkt-src
source deploy/stack/.env
export VITE_SUPABASE_URL="${API_EXTERNAL_URL}"
export VITE_SUPABASE_ANON_KEY="${ANON_KEY}"
npm ci && npm run build
rm -rf /var/www/netpunkt.pl/*
cp -a dist/. /var/www/netpunkt.pl/
chown -R www-data:www-data /var/www/netpunkt.pl
grep -rl "Sprawdź połączenie SP" /var/www/netpunkt.pl/assets/
```

W `.env` pole `API_EXTERNAL_URL` powinno być **`https://netpunkt.pl`** (nie `http://`), żeby przeglądarka nie trafiała na przekierowania.

## Po aktualizacji — sprawdzenie

1. `https://netpunkt.pl` — strona główna  
2. `https://netpunkt.pl/login` — logowanie  
3. `docker compose -f /opt/netpunkt-src/deploy/stack/docker-compose.yml --env-file /opt/netpunkt-src/deploy/stack/.env ps` — kontenery `Up`

## Publish (podgląd Cursor)

- Adres: `https://netpunkt-podglad.apps.grok.bot/login`  
- Secrets: `NETPUNKT_ANON_KEY` + `VITE_SUPABASE_URL` w ustawieniach Publish  
- W `deploy/stack/.env` na VPS pole `ALLOWED_ORIGINS` musi zawierać  
  `https://netpunkt-podglad.apps.grok.bot`