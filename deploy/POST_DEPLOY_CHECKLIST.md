# Checklist po mergu / wdrożeniu VPS

Uruchom na serwerze (jako root):

```bash
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
```

Skrypt sam stosuje **wszystkie** pliki z `supabase/migrations/` przez `install-database.sh` i przebudowuje edge (`game-action`, `send-game-chat`, **`game-chat-promo`**, itd.).

## Migracje kluczowe (grudzień 2026)

| Plik | Co daje |
|------|---------|
| `20261226140000_game_wait_5min_public_stats.sql` | Oczekiwanie w grach 5 min, `get_public_platform_stats`, mapa krajów |
| `20261226170000_game_login_chat_promo.sql` | Login w rankingu, czat systemowy / promo, join po loginie |
| `20261226180000_ranking_earned_find_login.sql` | `DROP` + nowy `list_season_ranking` z `total_points_earned`, `find_user_by_login` |
| `20261226210000_game_multi_seat_participant.sql` | RLS 3–4 graczy (`game_state.players`), RPC sync z `game_state` |
| `20261226220000_settle_and_lobby_multi_seat.sql` | `settle_game_room` dla 3–4 os., `seated_players` w lobby |
| `20261226230000_kulki_solo_session.sql` | Kulki solo: `start_kulki_solo_session`, `kulki_solo_shot` |
| `20261226250000_game_rooms_prepare_insert_catalog_repair.sql` | Pełna whitelista typów gier (m.in. **mahjong**) w triggerze `game_rooms_prepare_insert` — naprawa **Unknown game type** w E2E / lobby |
| `20261226260000_game_rooms_prepare_insert_pan_four.sql` | **Pan** — `max_players` do 4 (lobby `1/4`, nie `1/2`) |
| `20261228160000_game_waiting_room_ttl_setting.sql` | TTL pokoi waiting (`games_waiting_room_ttl_minutes`), `abandon_stale_game_rooms` |
| `20261225120000_affiliate_sync_hub_keys.sql` | Przełączniki sync **webepartners.pl** / Afin, `webepartners_api_key` |
| `20261225180000_webepartners_api_email.sql` | `webepartners_api_email` (login Basic Auth API v3) |
| `20261229130000_hide_webepartners_afin_settings.sql` | RLS: credentiale webepartners/afin tylko dla moderatora |
| `20261230220000_legal_content_and_lobby_abandon.sql` | CMS: `legal_*` (polityka, regulamin, zasady gier); lobby seat count |
| `20261230230000_abandon_stale_server_update_flag.sql` | Cron `abandon_stale` + flaga `netpunkt.game_room_server_update` |
| `20261231020000_game_stale_active_and_distinct_players.sql` | Porzucanie **active** bez ruchu; unikalni gracze z `game_state` |

**Edge `game-action` (bez migracji SQL):** po zmianach w `stateRedact.ts` przebuduj funkcję przez `update-vps.sh`.

Nowsze zmiany frontu (lobby E2E, regulamin/czat) nie wymagają osobnej migracji — wystarczy `update-vps.sh` z aktualnym `main`.

## Po deploy — szybka weryfikacja

Zbiorczo (po `vps-git-sync` + `update-vps.sh`):

```bash
sudo bash /opt/netpunkt-src/deploy/run-post-merge-checklist-vps.sh
```

1. Strona główna: liczniki „na żywo”, link **Strefa gier**.
2. Gry: lobby z tabelą, czat z filtrem linków.
3. Panel admin → Gry: opcjonalnie włącz **reklamę na czacie** (tekst + URL + interwał).
4. Ranking: kolumna zarobionych netPunkt z ikoną (wymaga migracji `…180000`).
5. Profil → Znajomi: wyszukiwanie po **loginie** lub e-mailu (wymaga `find_user_by_login`).
6. Po zmianach w **edge `game-action`** (redakcja stanu gier) — `update-vps.sh` przebudowuje funkcje; bez tego karty/słowa mogą wyciekać w API.
7. **Kulki solo:** zakładka Gry solo → gra do 50 pkt (migracja `…26230000`).
8. **TTL lobby:** Admin → Ustawienia → Gry → minuty oczekiwania; stare pokoje znikają z listy (front co ~45 s lub cron — poniżej).
9. Opcjonalnie na dev: `psql … -f supabase/tests/game_settle_points_test.sql` oraz `kulki_solo_session_test.sql`.

### Cron — porzucanie pokoi bez otwartej Strefy gier

```bash
sudo bash /opt/netpunkt-src/deploy/abandon-stale-game-rooms-cron.sh
sudo bash /opt/netpunkt-src/deploy/vps-install-service-crons.sh
# (pojedynczo: install-abandon-stale-game-rooms-cron.sh, install-cashback-sync-cron.sh)
```

## Testy E2E na VPS (Playwright)

**Nie** uruchamiaj `npm run test:e2e` z katalogu domowego (`~`) — brak tam `package.json`. Użyj skryptu z repo:

```bash
sudo mkdir -p /etc/netpunkt
sudo cp /opt/netpunkt-src/deploy/e2e.env.example /etc/netpunkt/e2e.env
sudo nano /etc/netpunkt/e2e.env   # prawdziwe E2E_TEST_EMAIL / E2E_TEST_PASSWORD (nie „...”)
sudo chmod 600 /etc/netpunkt/e2e.env

# Pełny zestaw (serial, HTTPS):
sudo bash /opt/netpunkt-src/deploy/run-e2e-vps.sh

# Rdzeń regresji (smoke + auth + nawigacja + gry, 53 testy):
sudo bash /opt/netpunkt-src/deploy/run-e2e-core-vps.sh

# Extended + admin (72 testy):
sudo bash /opt/netpunkt-src/deploy/run-e2e-extended-vps.sh

# Zalecane przed release: rdzeń + extended:
sudo bash /opt/netpunkt-src/deploy/run-e2e-prod-vps.sh

# Tylko gry (solo, lobby, karciane, Mahjong/Makao/358/Pan multi, KiK):
sudo bash /opt/netpunkt-src/deploy/run-e2e-games-vps.sh

# Wybrane pliki:
sudo bash /opt/netpunkt-src/deploy/run-e2e-vps.sh e2e/games-mahjong-lobby.spec.js
sudo bash /opt/netpunkt-src/deploy/run-e2e-vps.sh e2e/games-mahjong-multi.spec.js
sudo bash /opt/netpunkt-src/deploy/run-e2e-vps.sh e2e/games-karciane-lobby.spec.js e2e/games-solo-kulki.spec.js
```

Dla testów **multi** w `e2e.env`: `E2E_TEST_EMAIL_2` (Mahjong, Makao, KiK); opcjonalnie `_3` (3-5-8), `_4` (Pan). Brakujące konta na VPS:

```bash
sudo bash /opt/netpunkt-src/deploy/provision-e2e-test-users.sh
sudo bash /opt/netpunkt-src/deploy/verify-e2e-test-users.sh
```

Pełna instrukcja: **`deploy/E2E-KONTA-VPS.md`** i `deploy/e2e.env.example`.

Krótka kolejność po merge: **`deploy/VPS-SZYBKI-DEPLOY.md`**.

Po zmianach w RLS / RPC gier:

```bash
sudo bash /opt/netpunkt-src/deploy/verify-game-rls-vps.sh
```

Szczegóły: **`docs/GAME-SECURITY-RLS.md`**.

Po `update-vps.sh` możesz uruchomić zbiorczy smoke:

```bash
sudo bash /opt/netpunkt-src/deploy/post-deploy-smoke-vps.sh
```

**Cashback — sync ofert:** pusty sekret → `ensure-sync-cron-secret-vps.sh` → `update-vps.sh` → `verify-cashback-sync-vps.sh` → `run-cashback-sync-vps.sh` (cron: `vps-install-service-crons.sh`).

### Faza G — szybki smoke (po `update-vps.sh`)

```bash
sudo bash /opt/netpunkt-src/deploy/verify-faza-g-vps.sh
```

Opcjonalnie z testem sync webepartners (wymaga kluczy w panelu):

```bash
sudo RUN_WEBEPARTNERS_SYNC=1 bash /opt/netpunkt-src/deploy/verify-faza-g-vps.sh
```

Składowe: sitemap (`verify-seo-landing-vps.sh`), edge `send-welcome-email` (`verify-transactional-email-vps.sh`). **Brak kanału wysyłki nie psuje exit kodu** — Resend **albo** SMTP serwera (wzór: `email-outbound.env.example`):

```bash
# Opcja B — bez Resend, przez Postfix/relay na VPS:
SMTP_HOST=127.0.0.1
SMTP_PORT=25
ADMIN_EMAIL=noreply@twoja-domena.pl
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
REQUIRE_OUTBOUND=1 sudo bash /opt/netpunkt-src/deploy/verify-faza-g-vps.sh
```

### webepartners.pl (Faza G — katalog cashback)

1. Panel admin → **Partnerzy i sklep** → **Synchronizacja sieci**.
2. Karta **webepartners.pl (API v3)** — wpisz **e-mail konta** i **klucz API** (menu API w panelu webepartners). Zapis: klik poza pole, Tab lub Enter → toast **„Zapisano.”** (#208).
3. W tabeli sieci włącz **Cashback — import programów** dla webepartners.pl.
4. **Synchronizuj cashback + sklep** lub na VPS: `sudo bash /opt/netpunkt-src/deploy/run-cashback-sync-vps.sh` (sieć `webepartners` osobno jak w skrypcie).
5. **Cashback i kupony** — zatwierdź i włącz nowe sklepy (auto-import dodaje jako nieaktywne).

Jeśli zapis się nie udaje: konto musi mieć **Moderator** w Admin → Użytkownicy (`is_moderator` w bazie = `is_admin()` dla RPC).

Podgląd konfiguracji (bez sekretów): `sudo bash /opt/netpunkt-src/deploy/verify-affiliate-hub-vps.sh`

Test tylko webepartners na VPS (po uzupełnieniu kluczy):  
`sudo bash /opt/netpunkt-src/deploy/verify-webepartners-cashback-vps.sh`  
W panelu: **Zapisz dane API** → **Synchronizuj webepartners.pl** — komunikat o auth przy złym haśle.

### MTA (Postfix) — wysyłka bez Resend

```bash
sudo bash /opt/netpunkt-src/deploy/install-postfix-local-mta-vps.sh
```

W `deploy/stack/.env`: `SMTP_HOST=127.0.0.1`, `SMTP_PORT=25`, `ADMIN_EMAIL=noreply@twoja-domena.pl` → `update-vps.sh`.

Weryfikacja: `sudo bash /opt/netpunkt-src/deploy/verify-smtp-outbound-vps.sh`. **SPF/DKIM:** `sudo bash deploy/install-opendkim-postfix-vps.sh twoja-domena.pl` → rekordy w DNS → `verify-spf-dkim-dns-vps.sh` — szczegóły: `deploy/docs/SMTP-DNS-VPS.md`.

### Porzucanie pustych lobby (5 min)

Cron: `install-abandon-stale-game-rooms-cron.sh`. Ręcznie: `run-abandon-empty-lobbies-vps.sh`.  
TTL w panelu: **Ustawienia → Gry** — `games_waiting_room_ttl_minutes` (lobby, domyślnie 5) oraz `games_stale_active_ttl_minutes` (wiszące mecze **active**, domyślnie 30). Jednorazowo: `sudo bash /opt/netpunkt-src/deploy/run-abandon-empty-lobbies-vps.sh` (statystyki + abandon). Weryfikacja: `verify-game-lobby-cleanup-vps.sh`.

### Kampanie e-mail (Faza G)

1. **Komunikacja → Szablony emaili** — aktywuj / wygeneruj szablon (PL+EN).
2. **Kampanie email** — wybierz szablon z listy lub własną treść HTML; temat i znaczniki `{{login}}`, `{{points_balance}}` są podstawiane przy wysyłce.
3. **Wysyłka:** `RESEND_API_KEY` **lub** `SMTP_HOST` (+ port/user jak GoTrue) — `deploy/stack/email-outbound.env.example`, potem `update-vps.sh`.
4. `sudo bash /opt/netpunkt-src/deploy/verify-resend-campaign-vps.sh`
5. Bez kanału wiadomości trafiają do **email_campaign_outbox** (pending).
6. Przed masową wysyłką: w edycji kampanii użyj **Policz odbiorców** (RPC po migracji `20261229180000`).
7. Po rejestracji: **welcome** / **welcome_advertiser** — ten sam kanał co kampanie (Resend lub SMTP).

### SEO / landing (Faza G)

1. Po `update-vps.sh` build regeneruje `sitemap.xml` (w tym `/Games` i `/Gra/*`).
2. `sudo bash /opt/netpunkt-src/deploy/verify-seo-landing-vps.sh` — sprawdza publiczny sitemap i stronę główną.
3. Ręcznie: `/` → sekcja **Popularne gry online**; `/GameRulesHub` → skróty multiplayer.

Opcjonalny test Mahjong **wygrana** (bez flag test jest pomijany): `ALLOW_MAHJONG_E2E_RIG=1` w `deploy/stack/.env`, `MAHJONG_E2E_RIG=1` w `/etc/netpunkt/e2e.env`, potem `update-vps.sh`. Weryfikacja: `verify-mahjong-e2e-rig-vps.sh`.

### Sklep marketplace (#236–#238)

Po `update-vps.sh` (migracje do `20261231180000_shop_platform_enhancements`):

1. `sudo bash /opt/netpunkt-src/deploy/ensure-shop-cron-secrets-vps.sh`
2. `sudo bash /opt/netpunkt-src/deploy/verify-shop-cron-secrets-vps.sh`
3. `sudo bash /opt/netpunkt-src/deploy/run-shop-prices-sync-vps.sh` — oczekiwane: `sync-shop-product-prices OK`
4. `sudo bash /opt/netpunkt-src/deploy/vps-install-service-crons.sh` — crony sync cen (co 6 h) i digest (pon 08:00)
5. `sudo bash /opt/netpunkt-src/deploy/verify-shop-platform-vps.sh` — sekrety + sync cen + digest
6. `BASE_URL=https://twoja-domena.pl bash /opt/netpunkt-src/deploy/verify-shop-orders-flow-vps.sh` — 401 na zły secret cen

Migracja `20261231190000_shop_price_history_public_rpc` — wykres historii ceny w oknie zakupu (/Shop).

Ręcznie: profil `#shop-orders` / `#shop-watches`, admin zamówień (CSV, statusy, maile z linkiem śledzenia), admin sklep — **Historia cen (portale)**, analityka — lejek zakupowy; dialog zakupu — wykres historii ceny.

Maile statusów zamówień (`shop_order_status`, migracja `20261231210000`) i alertów watch / lista życzeń (`shop_product_alert`, migracja `20261231230000`; kolejka `20261231220000`): **Admin → Szablony e-mail**, Resend lub SMTP (`verify-transactional-email-vps.sh`). Cron `run-shop-alert-emails-vps.sh` (co 15 min) lub pole `alert_emails` w odpowiedzi `sync-shop-product-prices`.

Cotygodniowy digest (pon 08:00, `run-shop-weekly-digest-vps.sh`): in-app + opcjonalnie e-mail (`shop_weekly_digest`, `shop_weekly_digest_send_email` w ustawieniach sklepu w adminie, migracja `20261231240000`). Gdy JSON ma `emails_failed` > 0: `verify-transactional-email-vps.sh` (Resend/SMTP w `deploy/stack/.env`, potem `update-vps.sh`). Po udanym `emails_sent` na zewnętrzne skrzynki (np. o2.pl) sprawdź DNS: `verify-spf-dkim-dns-vps.sh`; adresy `*@netpunkt.pl` w logu Postfix mogą być `deferred` — patrz `deploy/docs/SMTP-DNS-VPS.md` §6.

Na VPS **nie** `git pull` w `/opt/netpunkt-src` — użyj `vps-git-sync.sh main` lub `update-vps.sh` (reset do origin).

### Faza H — jeden przebieg (sklep + SMTP po #257)

```bash
sudo bash /opt/netpunkt-src/deploy/run-faza-h-operational-checklist-vps.sh
sudo SEND_SMTP_TEST=1 TEST_EMAIL=twoj@gmail.com bash /opt/netpunkt-src/deploy/run-faza-h-operational-checklist-vps.sh
```

Cashback (po kluczach w panelu):

```bash
sudo bash /opt/netpunkt-src/deploy/run-faza-h-cashback-checklist-vps.sh
RUN_WEBEPARTNERS_SYNC=1 sudo bash /opt/netpunkt-src/deploy/run-faza-h-cashback-checklist-vps.sh
```

Wszystko naraz (sklep + cashback + `run-post-merge-checklist-vps.sh`):

```bash
sudo bash /opt/netpunkt-src/deploy/run-faza-h-complete-checklist-vps.sh
```

Domknięcie + liczby sklepów w bazie (+ opcjonalnie E2E):

```bash
sudo bash /opt/netpunkt-src/deploy/verify-cashback-stores-count-vps.sh
RUN_WEBEPARTNERS_SYNC=1 sudo bash /opt/netpunkt-src/deploy/run-faza-h-closeout-vps.sh
RUN_E2E_PROD=1 sudo bash /opt/netpunkt-src/deploy/run-faza-h-closeout-vps.sh
```

## Metadane wdrożenia

Po `update-vps.sh` w `site_settings`: `app_deployed_git_sha`, `app_deployed_at`, `app_deployed_branch`.