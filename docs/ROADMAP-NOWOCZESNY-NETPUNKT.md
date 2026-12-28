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
| Testy | SQL: settle 4 os., kulki solo; E2E: `run-e2e-core-vps.sh` (smoke+auth+gry) lub `run-e2e-games-vps.sh`; pełny `run-e2e-vps.sh` (+ extended, admin) |

## Faza B — gry Kurnik (kolejność biznesowa)

1. ~~**Kulki solo**~~ — **zrobione** (`…26230000`)
2. ~~**358 / Makao / Pan**~~ — lobby + w grze: `games-makao-multi`, `games-game358-multi`, `games-pan-multi` (konta E2E _2…_4 w `e2e.env.example`)
3. ~~**Mahjong**~~ — E2E lobby + 2 konta + wymiana tur; dalej: opcjonalnie win / `run-e2e-games-vps.sh` w CI
4. **Brydż / Kierki** — Kierki: lobby E2E (`games-karciane-lobby`); dalej: multi 4 os. (faza pass) / Brydż

Każda gra: edge `game-action` → migracja triggera → komponent React → wpis w `gameCatalog` → zasady → SEO (opcjonalny URL `/Games?type=…`).

## Faza C — SEO i wydajność

- Strony publiczne per gra (SSR lub prerender dla crawlerów)
- JSON-LD `WebApplication` + `BreadcrumbList`
- Podział bundla (`React.lazy` dla gier)
- Core Web Vitals (LCP obrazów, minimalny JS na landingu)

## Faza D — UX „nowoczesny”

- Wspólny layout planszy (`GameBoardShell`)
- Ciemny/jasny motyw gier spójny z design system
- Lobby z filtrami i szybkim matchmakingiem

## Wdrożenie na VPS

```bash
export NETPUNKT_GIT_BRANCH='cursor/modern-games-seo-50a1'
sudo -E bash /opt/netpunkt-src/deploy/update-vps.sh
bash /opt/netpunkt-src/deploy/fix-vps-edge-functions.sh
bash /opt/netpunkt-src/deploy/fix-vps-gateway.sh
```