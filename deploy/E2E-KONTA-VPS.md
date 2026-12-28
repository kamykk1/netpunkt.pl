# Konta testowe E2E na produkcyjnym VPS

Testy Playwright (`run-e2e-games-vps.sh`, `run-e2e-core-vps.sh`, `run-e2e-extended-vps.sh`) wymagają kont w **Supabase Auth** na **serwerze z Dockerem** (`deploy/stack`), nie na maszynie Cloud Agent bez stacku.

## Wymagania

| Element | Gdzie |
|--------|--------|
| Kod | `/opt/netpunkt-src` (repo `kamykk1/netpunkt.pl`) |
| Stack | `deploy/stack/.env` (`ANON_KEY`, `SERVICE_ROLE_KEY`, Docker) |
| Konto 1 | `/etc/netpunkt/e2e.env` — **musisz je mieć wcześniej** (logowanie na `https://netpunkt.pl`) |

## 1. Plik env

```bash
sudo mkdir -p /etc/netpunkt
sudo cp /opt/netpunkt-src/deploy/e2e.env.example /etc/netpunkt/e2e.env
sudo nano /etc/netpunkt/e2e.env
sudo chmod 600 /etc/netpunkt/e2e.env
```

Ustaw co najmniej:

- `PLAYWRIGHT_BASE_URL=https://netpunkt.pl`
- `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` (hasło **≥ 10** znaków)

## Mahjong — test wygranej (E2E rig)

Test `games-mahjong-multi.spec.js` („wygrana przez Mam!”) wymaga na VPS:

```bash
# deploy/stack/.env
ALLOW_MAHJONG_E2E_RIG=1
```

Dodatkowo w `/etc/netpunkt/e2e.env`: `MAHJONG_E2E_RIG=1` (Playwright pomija test bez tej zmiennej).

Po zmianie: `sudo bash /opt/netpunkt-src/deploy/update-vps.sh` (przebudowa kontenera **edge**). Bez flag test „wygrana przez Mam!” jest **pomijany** (skip), nie fail.

## 2. Kod + konta 2–4

```bash
cd /opt/netpunkt-src
sudo bash deploy/vps-git-sync.sh main
sudo bash deploy/provision-e2e-test-users.sh
```

Skrypt:

- tworzy użytkowników **2, 3, 4** (Admin API, potwierdzony e-mail),
- zakłada `user_profiles` (domyślnie **50 000** netPunktów),
- dopisuje `E2E_TEST_EMAIL_2` … `_4` do `e2e.env`,
- na końcu uruchamia `verify-e2e-test-users.sh`.

**Domyślne maile** (gdy nie podasz ręcznie): plus aliasy od konta 1, np.  
`jan@firma.pl` → `jan+e2e2@firma.pl`, `jan+e2e3@…`, `jan+e2e4@…`.

**Hasła 2–4:** jeśli brak w pliku — `E2E_TEST_PASSWORD` + sufiks `E2eBots!` (wspólne dla botów).

## 3. Tylko weryfikacja (bez tworzenia)

```bash
sudo bash /opt/netpunkt-src/deploy/verify-e2e-test-users.sh
```

## 4. Uruchomienie testów

```bash
sudo bash /opt/netpunkt-src/deploy/run-e2e-games-vps.sh   # ~21 testów gier (multi + lobby)
sudo bash /opt/netpunkt-src/deploy/run-e2e-core-vps.sh   # rdzeń: 53 (smoke, auth, trasy, gry)
sudo bash /opt/netpunkt-src/deploy/run-e2e-extended-vps.sh  # extended-* + admin-tabs (72)
sudo bash /opt/netpunkt-src/deploy/run-e2e-prod-vps.sh   # rdzeń + extended (paczka produkcyjna)
sudo bash /opt/netpunkt-src/deploy/run-e2e-vps.sh        # pełna regresja (wszystkie specy e2e/)
```

Brak `_3` / `_4` w `e2e.env` → specy 3-5-8 / Pan są **pomijane** (skip), nie psują całej paczki.

## Typowe błędy

| Komunikat | Co zrobić |
|-----------|-----------|
| `Brak E2E_TEST_EMAIL` | Uzupełnij `/etc/netpunkt/e2e.env` |
| `Konto 1 nie loguje się` | Popraw hasło; potwierdź e-mail w Auth; zaloguj się ręcznie w przeglądarce |
| `Brak deploy/stack/.env` | Stack nie działa — `install-database` / `update-vps.sh` |
| `admin/users` / SERVICE_ROLE | Sprawdź `SERVICE_ROLE_KEY` w `stack/.env` i dostęp do `AUTH_INTERNAL` |
| `Profile not found` w grach | Uruchom ponownie `provision-e2e-test-users.sh` |

## Uwaga: Cursor Cloud ≠ VPS

Środowisko **kamykk1/cursornetpunkt.pl** w Cloud Agent to osobna maszyna — **nie** zastępuje Hostinger VPS. Provision uruchamiaj **po SSH na produkcji** (albo self-hosted worker na VPS).