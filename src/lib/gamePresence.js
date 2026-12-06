/**
 * Liczba graczy aktualnie w pokojach (waiting + active) — do badge (N) w lobby.
 */

export function countPlayersInRoom(room) {
  if (!room) return 0;
  if (room.game_state) {
    try {
      const st = JSON.parse(room.game_state);
      if (Array.isArray(st.players) && st.players.length > 0) return st.players.length;
    } catch {
      /* ignoruj */
    }
  }
  let n = room.player1_id ? 1 : 0;
  if (room.player2_id) n += 1;
  return n;
}

/** @param {Array<{ game_type?: string }>} rooms */
export function aggregateOnlineByGameType(rooms) {
  /** @type {Record<string, number>} */
  const map = {};
  for (const r of rooms) {
    const t = r.game_type;
    if (!t) continue;
    map[t] = (map[t] || 0) + countPlayersInRoom(r);
  }
  return map;
}