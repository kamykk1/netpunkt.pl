# Roadmap: nowoczesny, prosty i bezpieczny netpunkt.pl

Pełna przebudowa „jak Kurnik” to wieloetapowy program, nie jeden deploy. Poniżej priorytety i stan.

## Zrobione w tej iteracji

- **Katalog gier** (`src/lib/gameCatalog.js`) — jedna definicja typów MP (lobby + tworzenie pokoju).
- **Gomoku** i **Reversi** — silnik w `game-action`, UI, zasady, migracja triggera `game_rooms_prepare_insert` (literaki/domino/tysiąc/gomoku/reversi).
- **SEO podstawy** — `robots.txt`, `sitemap.xml`, `usePageSeo`, bogatsze meta w `index.html`.
- **Deploy edge** — `netpunkt-edge` + synchronizacja `ALLOWED_ORIGINS` (patrz `deploy/fix-vps-edge-functions.sh`).

## Faza A — stabilność (większość w main, grudzień 2026)

| Temat | Stan |
|--------|------|
| Ukryty stan kart/słów | **Zrobione** — Literaki/Domino/Tysiąc + karciane (`stateRedact` + `game_view`) |
| 3–4 graczy | **Zrobione** — RLS, settle, lobby `seated_players` (`…26210000` / `…26220000`) |
| Testy | SQL: settle 4 os.; E2E gry (`run-e2e-games-vps.sh`); rdzeń **53** (`run-e2e-core-vps.sh`); extended (`run-e2e-extended-vps.sh`); pełny `run-e2e-vps.sh` |

## Faza B — gry Kurnik (kolejność biznesowa)

1. ~~**Kulki solo**~~ — **zrobione** (`…26230000`)
2. ~~**358 / Makao / Pan**~~ — lobby + w grze: `games-makao-multi`, `games-game358-multi`, `games-pan-multi` (konta E2E _2…_4 w `e2e.env.example`)
3. ~~**Mahjong**~~ — lobby, multi, wymiana tur, wygrana + opcjonalny E2E rig
4. ~~**Brydż / Kierki**~~ — **zrobione** (`games-kierki-multi`, `games-bridge-multi`, lobby Brydż w `games-karciane-lobby`)

Każda gra: edge `game-action` → migracja triggera → komponent React → wpis w `gameCatalog` → zasady → SEO (opcjonalny URL `/Games?type=…`).

## Faza C — SEO i wydajność

- ~~Strony publiczne per gra~~ — `/Gra/:slug` (SPA + JSON-LD), `scripts/generate-game-sitemap.mjs`
- ~~JSON-LD `WebApplication` + `BreadcrumbList`~~ — `useJsonLd`, `/Games` + `/GameRulesHub`
- ~~Podział bundla (`React.lazy` dla gier)~~ — `lazyGameComponents.js` + `Suspense` w `Games.jsx`
- ~~Core Web Vitals (landing)~~ — bez framer-motion na `/`, lazy banery/stats/AdSense, font w `index.html`, AdSense tylko po zgodzie (`adsenseLoader`)

## Faza D — UX „nowoczesny”

- ~~Wspólny layout planszy~~ — `GameBoardShell` w Strefie gier (multiplayer)
- ~~Ciemny/jasny motyw gier~~ — przełącznik w shellu, `localStorage`
- ~~Lobby z filtrami i szybkim matchmakingiem~~ — filtr + **Szybkie dołączenie** w nagłówku lobby (`quickJoinLobby`)

## Faza E — jakość i regresja (zamknięta, grudzień 2026)

| Temat | Stan |
|--------|------|
| Rdzeń E2E na VPS | **54/54** z rigiem Mahjonga (`MAHJONG_E2E_RIG=1`); bez flagi test wygranej jest pomijany — `run-e2e-core-vps.sh` |
| Copy UI w testach | Dopasowanie EarnAds / PointsHistory / Profil (`CardTitle` ≠ heading) |
| Paczka extended | **72** — `run-e2e-extended-vps.sh` |
| Produkcja (core+extended) | `run-e2e-prod-vps.sh` (53+72 z setupem) |
| Pełna regresja | `run-e2e-vps.sh` (wszystkie specy z `e2e/`) |
| CI GitHub Actions | `.github/workflows/ci.yml` — lint, build, smoke gość |
| TTL pokoi lobby | `games_waiting_room_ttl_minutes`, `games_stale_active_ttl_minutes`, `abandon_stale_game_rooms`; cron + Admin **Wyczyść wiszące pokoje** (#223–#225) |

**Weryfikacja na VPS:** po `update-vps.sh` uruchom `run-e2e-prod-vps.sh` oraz (jednorazowo) skonfiguruj cron TTL.

## Faza F — rozwój ciągły (kolejność sugerowana)

| Temat | Opis |
|--------|------|
| Mahjong do końca meczu | **Zrobione** — `canWin`, Mam!, E2E rig; VPS **6/6** na `games-mahjong-multi.spec.js` (#202 `addInitScript` dla `localStorage`) |
| Nowe gry / polerka UX | **Zrobione** — sort lobby (#178), liczniki online 3–4 os. (#180) |
| Cashback / partnerzy | **Zrobione (infra)** — UI + mosty (#197–#198), crony/sekrety (#199–#200); sync **bez 504** — lokalna bramka, sync per sieć, limity CPU edge (#201). **Dane:** sklepy zależą od kluczy API w panelu (np. MyLead `stores:0` przy pustym API) |
| Bezpieczeństwo | **Zrobione (audyt)** — `docs/GAME-SECURITY-RLS.md`, `verify-game-rls-vps.sh` (#179) |

**Faza F (grudzień 2026):** zamknięta na VPS (E2E prod + smoke).

## Faza G — monetyzacja i treść

**Kod (main, grudzień 2026):** zamknięty (#208–#216, operacje #220–#227). **Weryfikacja na prod:** `run-post-merge-checklist-vps.sh` (wewnątrz m.in. `verify-faza-g-vps.sh`).

| Temat | Stan (dev) | Do potwierdzenia na VPS |
|--------|------------|-------------------------|
| Cashback — webepartners.pl | **Zrobione** (#208, #211) | Klucze → opcj. `RUN_WEBEPARTNERS_SYNC=1 verify-faza-g-vps.sh` lub `verify-webepartners-cashback-vps.sh` |
| E-maile / kampanie | **Zrobione** (#210, #212) | `RESEND_API_KEY` **lub** SMTP/Postfix (#220–#222): `verify-smtp-outbound-vps.sh` |
| Maile powitalne | **Zrobione** (#215, #216) | `verify-transactional-email-vps.sh` (wchodzi w `verify-faza-g-vps.sh`) |
| Regulamin / polityka / zasady | **Zrobione** (#220) | Admin → **Regulamin i zasady** |
| SEO / landing | **Zrobione** (#213, #214) | `verify-seo-landing-vps.sh` |
| Czyste lobby (E2E) | **Zrobione** (#223–#225) | przycisk Admin lub `run-abandon-empty-lobbies-vps.sh` |

**Faza G — domknięcie operacyjne:** jeden przebieg na VPS po `update-vps.sh`:

```bash
sudo bash /opt/netpunkt-src/deploy/run-post-merge-checklist-vps.sh
```

## Faza H — kolejne kroki (propozycja)

| Temat | Priorytet |
|--------|-----------|
| Sklep + maile SMTP | **Zrobione (skrypty)** — `run-faza-h-operational-checklist-vps.sh` |
| Cashback operacyjnie | **Zrobione (skrypty)** — `run-faza-h-cashback-checklist-vps.sh`; pełne: `run-faza-h-complete-checklist-vps.sh` |
| Regresja prod | `run-e2e-prod-vps.sh` po checklistie Fazy G |
| Dane cashback | klucze w panelu → `RUN_WEBEPARTNERS_SYNC=1` w cashback checklist |
| Treści CMS | wypełnienie `legal_*` i banerów landing w adminie |
| Nowe gry / AI szablony | backlog produktowy — osobne zadania |

## Wdrożenie na VPS

```bash
sudo bash /opt/netpunkt-src/deploy/vps-git-sync.sh main
sudo bash /opt/netpunkt-src/deploy/update-vps.sh
sudo bash /opt/netpunkt-src/deploy/run-post-merge-checklist-vps.sh
# jeśli edge 401/CORS:
bash /opt/netpunkt-src/deploy/fix-vps-edge-functions.sh
bash /opt/netpunkt-src/deploy/fix-vps-gateway.sh
```