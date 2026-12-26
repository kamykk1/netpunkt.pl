import { playerLabel, roomPlayerLabel } from '@/lib/playerDisplay';

/**
 * Lista graczy w pokoju (oprócz bieżącego) — 2–8 osób z game_state lub kolumn player1/2.
 */
export function getRoomPeerPlayers(room, currentUser, opponent = null) {
  if (!room || !currentUser?.id) return [];

  const peers = [];
  const seen = new Set();

  const push = (id, name) => {
    const sid = id != null ? String(id) : '';
    if (!sid || sid === String(currentUser.id) || seen.has(sid)) return;
    seen.add(sid);
    peers.push({ id: sid, name: name || 'Gracz' });
  };

  try {
    const st = typeof room.game_state === 'string' ? JSON.parse(room.game_state) : room.game_state;
    if (st && Array.isArray(st.players)) {
      st.players.forEach((p, idx) => {
        push(p.id, p.name || p.login || `Gracz ${idx + 1}`);
      });
    }
  } catch {
    /* ignore */
  }

  if (room.player1_id) push(room.player1_id, roomPlayerLabel(room, 1));
  if (room.player2_id) push(room.player2_id, roomPlayerLabel(room, 2));

  if (opponent?.id) {
    push(opponent.id, playerLabel(opponent, roomPlayerLabel(room, room.player1_id === opponent.id ? 1 : 2)));
  }

  return peers;
}