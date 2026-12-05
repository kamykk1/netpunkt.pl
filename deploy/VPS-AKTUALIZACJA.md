# Aktualizacja Netpunkt na VPS

**Katalog strony (pliki HTML/JS):** `/var/www/netpunkt.pl`  
**Kod źródłowy (git):** `/opt/netpunkt-src`  
**Konfiguracja Docker (baza/API):** `/opt/netpunkt-src/deploy/stack`

## Jednorazowo (pierwsza aktualizacja po zmianie ścieżki)

Jeśli nginx wskazuje jeszcze na stary katalog (`/var/www/netpunkt`), popraw `root` w  
`/etc/nginx/sites-available/netpunkt` na:

```nginx
root /var/www/netpunkt.pl;
```

Potem: `nginx -t && systemctl reload nginx`

## Standardowa aktualizacja (jako root)

```bash
export NETPUNKT_REPO_URL='https://github.com/kamykk1/netpunkt.pl.git'
export NETPUNKT_GIT_BRANCH='main'
export NETPUNKT_APP_DIR='/var/www/netpunkt.pl'
export NETPUNKT_SRC_DIR='/opt/netpunkt-src'

sudo -E bash /opt/netpunkt-src/deploy/update-vps.sh
```

Jeśli repozytorium nie jest jeszcze sklonowane:

```bash
export NETPUNKT_REPO_URL='https://github.com/kamykk1/netpunkt.pl.git'
export NETPUNKT_GIT_BRANCH='main'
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

## Po aktualizacji — sprawdzenie

1. `https://netpunkt.pl` — strona główna  
2. `https://netpunkt.pl/login` — logowanie  
3. `docker compose -f /opt/netpunkt-src/deploy/stack/docker-compose.yml --env-file /opt/netpunkt-src/deploy/stack/.env ps` — kontenery `Up`

## Publish (podgląd Cursor)

- Adres: `https://netpunkt-podglad.apps.grok.bot/login`  
- Secrets: `NETPUNKT_ANON_KEY` + `VITE_SUPABASE_URL` w ustawieniach Publish  
- W `deploy/stack/.env` na VPS pole `ALLOWED_ORIGINS` musi zawierać  
  `https://netpunkt-podglad.apps.grok.bot`