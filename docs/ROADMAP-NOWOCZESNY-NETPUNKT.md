# Roadmap: nowoczesny, prosty i bezpieczny netpunkt.pl

Pełna przebudowa „jak Kurnik” to wieloetapowy program, nie jeden deploy. Poniżej priorytety i stan.

## Zrobione w tej iteracji

- **Katalog gier** (`src/lib/gameCatalog.js`) — jedna definicja typów MP (lobby + tworzenie pokoju).
- **Gomoku** i **Reversi** — silnik w `game-action`, UI, zasady, migracja triggera `game_rooms_prepare_insert` (literaki/domino/tysiąc/gomoku/reversi).
- **SEO podstawy** — `robots.txt`, `sitemap.xml`, `usePageSeo`, bogatsze meta w `index.html`.
- **Deploy edge** — `netpunkt-edge` + synchronizacja `ALLOWED_ORIGINS` (patrz `deploy/fix-vps-edge-functions.sh`).

## Faza A — stabilność i bezpieczeństwo (następna)

| Temat | Działanie |
|--------|-----------|
| Ukryty stan kart/słów | **Literaki, Domino, Tysiąc** — redakcja w `game-action` + akcja `game_view` (jak `my_board` w okrętach) |
| 3–4 graczy | RLS + sync (`…26210000`), **settle + lobby `seated_players`** (`…26220000`) |
| Testy | Rozszerzyć `game_settle_points_test.sql`, smoke edge + gateway na VPS |

## Faza B — gry Kurnik (kolejność biznesowa)

1. **Kulki solo** — zakładka „Gry solo” + RPC `kulki_solo_shot` (**…26230000**); MP bez zmian
2. **358 / Makao / Pan** (karty, 2–4 graczy)
3. **Mahjong** (solo/pary)
4. **Brydż / Kierki** (duże silniki — osobne moduły)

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