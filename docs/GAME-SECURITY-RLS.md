# Gry multiplayer — RLS i model bezpieczeństwa

Krótki audyt (stan po migracjach grudzień 2026). Nowe zmiany w grach **muszą** zachować te zasady.

## Zasady

| Obszar | Zasada |
|--------|--------|
| `game_rooms.game_state` | **Nie** w SELECT dla `authenticated` — tylko RPC / edge z redakcją (`stateRedact`, `get_game_room_if_participant`). |
| Lobby `waiting` | Publiczna lista **tylko** przez `list_public_waiting_game_rooms` (bez `game_state`, TTL z `game_waiting_room_ttl_minutes`). |
| Aktualizacja pokoju | **Brak** polityki `UPDATE` dla użytkowników — ruchy przez edge `game-action` (`service_role`). |
| Uczestnik 3–4 os. | `user_is_game_room_participant` + `game_room_state_player_ids` (migracja `20261226210000`). |
| Czat | `game_chats`: SELECT/INSERT tylko dla uczestników pokoju (`20261207280000`). |
| Porzucanie pokoi | `abandon_stale_game_rooms()` — lobby **waiting** (tylko host, TTL) oraz **active** bez aktualizacji (`games_stale_active_ttl_minutes`); cron VPS + front co ~45 s. |

## Kluczowe funkcje (Postgres)

- `user_is_game_room_participant(uuid)` / `_text`
- `get_game_room_if_participant(uuid)` — pełny pokój bez wycieku stanu do nie-uczestników
- `list_public_waiting_game_rooms(int)`
- `game_presence_by_type()` — katalog lobby (wszystkie miejsca z `game_state.players`, migracja `20261229120000`)
- `settle_game_room`, `join_game_room` (legacy / wybrane typy) — patrz migracje join RPC

## Edge

- **`game-action`** — jedyne źródło mutacji stanu gier; po zmianach w silnikach: `update-vps.sh` (rebuild edge).
- **`ALLOWED_ORIGINS`** — CORS na VPS (`deploy/fix-vps-edge-functions.sh`).

## Weryfikacja na VPS (read-only)

```bash
sudo bash /opt/netpunkt-src/deploy/verify-game-rls-vps.sh
```

Oczekiwane: brak polityki `UPDATE` na `game_rooms` dla `authenticated`, funkcje lobby obecne, `REVOKE` na surowym `game_state` (jeśli zdefiniowane w migracji).

## Po zmianie RLS / RPC

1. `sudo bash /opt/netpunkt-src/deploy/update-vps.sh`
2. `sudo bash /opt/netpunkt-src/deploy/run-e2e-games-vps.sh` (lub `run-e2e-prod-vps.sh`)
3. Ręcznie: wejście w pokój 2-os. i 4-os., czat, podgląd lobby jako trzeci użytkownik (brak cudzej ręki w sieci)

## Powiązane migracje

- `20261207280000_game_chats_and_rooms_rls_hardening.sql`
- `20261226210000_game_multi_seat_participant.sql`
- `20261228160000_game_waiting_room_ttl_setting.sql`
- `20261018075442_20261018120000_game_security_hardening.sql`