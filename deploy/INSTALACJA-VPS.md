# Instalacja Netpunkt na VPS

Instrukcja dla **świeżego** serwera Ubuntu/Debian (Hostinger, OVH, Hetzner itd.).

## Przed instalacją

1. **VPS**: min. **2 GB RAM** (przy 1 GB instalator włączy swap).
2. **DNS**: rekord **A** dla domeny (np. `netpunkt.pl`) i opcjonalnie `www` → **IP VPS**.
3. Poczekaj, aż DNS się rozpropaguje (często 5–60 min).
4. Logowanie **SSH jako root** (lub użytkownik z `sudo`).

## Metoda 1 — jedna komenda (zalecane)

Na VPS **wklej tylko poniższy blok** (zamień domenę, e-mail i hasło):

```bash
curl -fsSL "https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/install-fresh-vps.sh" \
  | sudo env \
    ADMIN_EMAIL="admin@twoja-domena.pl" \
    ADMIN_PASSWORD='TwojeSilneHaslo123!' \
    bash -s -- twoja-domena.pl
```

Przykład dla `netpunkt.pl`:

```bash
curl -fsSL "https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/install-fresh-vps.sh" \
  | sudo env ADMIN_EMAIL="admin@netpunkt.pl" ADMIN_PASSWORD='ZmienToHaslo!' bash -s -- netpunkt.pl
```

Instalator sam:

- doinstaluje **git**, **Docker**, **nginx**, **Node 22**,
- sklonuje kod do `/opt/netpunkt-src`,
- postawi **Postgres + Auth + API + funkcje edge** w Dockerze,
- zbuduje front i skopiuje do `/var/www/netpunkt.pl`,
- skonfiguruje **nginx** (proxy `/auth/v1`, `/rest/v1`, `/functions/v1`),
- spróbuje **Let's Encrypt** (certbot),
- włączy **timer aktualizacji** z gałęzi `main` na GitHubie.

**Nie wklejaj** diagramów ze strzałkami ani tekstu typu `GitHub: merge` — to nie są komendy.

## Metoda 2 — repozytorium już na dysku

```bash
cd /opt/netpunkt-src   # lub katalog z git clone
sudo ADMIN_EMAIL=admin@twoja-domena.pl ADMIN_PASSWORD='haslo' \
  bash deploy/install-hostinger.sh twoja-domena.pl
```

## Metoda 3 — tylko odświeżenie kodu z GitHub (VPS bez plików deploy)

```bash
curl -fsSL "https://raw.githubusercontent.com/kamykk1/netpunkt.pl/main/deploy/bootstrap-vps-src.sh" \
  | sudo bash -s main
sudo bash /opt/netpunkt-src/deploy/install-vps.sh twoja-domena.pl
```

## Po instalacji

| Co | Gdzie |
|----|--------|
| Strona | `https://twoja-domena.pl` |
| Panel admina | `/AdminPanel` |
| Hasło admina | `/opt/netpunkt-src/deploy/stack/credentials.txt` |
| Konfiguracja API | `/opt/netpunkt-src/deploy/stack/.env` |
| Aktualizacja | `sudo bash /opt/netpunkt-src/deploy/update-vps.sh` |

Weryfikacja:

```bash
sudo bash /opt/netpunkt-src/deploy/verify-vps-health.sh
```

### Cursor Publish (podgląd)

```bash
bash /opt/netpunkt-src/deploy/print-vite-env.sh
```

Wklej `VITE_SUPABASE_URL` i `VITE_SUPABASE_ANON_KEY` w ustawieniach Publish. W `.env` dodaj origin podglądu do `ALLOWED_ORIGINS`.

### Stripe (katalog nagród)

Zobacz sekcję w `deploy/VPS-AKTUALIZACJA.md` — po instalacji uzupełnij `STRIPE_SECRET_KEY` i `STRIPE_WEBHOOK_SECRET`, potem:

```bash
cd /opt/netpunkt-src/deploy/stack && sudo docker compose --env-file .env up -d
```

## HTTPS nie wystartował?

Gdy DNS dopiero wskazał na serwer, po propagacji:

```bash
sudo certbot --nginx -d twoja-domena.pl -d www.twoja-domena.pl
sudo bash /opt/netpunkt-src/deploy/install-vps.sh twoja-domena.pl
```

(drugie polecenie przebuduje front z `https://` w API).

## Aktualizacje (bez kasowania bazy)

```bash
sudo bash /opt/netpunkt-src/deploy/set-vps-git-branch.sh main
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
```

Wolumen Docker **`db-data`** zawiera użytkowników i dane — **nie usuwaj** go przy zwykłym update.

## Rozwiązywanie problemów

| Problem | Rozwiązanie |
|---------|-------------|
| `/functions/v1/` zwraca HTML | `sudo bash /opt/netpunkt-src/deploy/fix-vps-nginx-api-proxy.sh` |
| Edge 404 | `sudo bash /opt/netpunkt-src/deploy/fix-vps-edge-functions.sh` |
| Stary JS na stronie | `grep root /etc/nginx/sites-available/netpunkt` → `root /var/www/netpunkt.pl;` |
| Ponowna instalacja skryptem | `sudo FORCE_REINSTALL=1 bash /opt/netpunkt-src/deploy/install-fresh-vps.sh domena.pl` |

Więcej: `deploy/VPS-AKTUALIZACJA.md`.