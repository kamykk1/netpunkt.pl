import { useEffect } from 'react';
import { gameAction } from '@/api/gameActions';

const SECRET_TYPES = new Set([
  'literaki', 'domino', 'tysiac',
  'makao', 'game358', 'pan', 'duren', 'kanasta', 'kierki', 'kierki_anulowane',
  'piki', 'remik_gin', 'skat', 'bridge', 'sznap66', 'mahjong',
]);

/**
 * Odświeża stan gry przez edge (game_view), bo kolumna game_state nie jest w PostgREST dla uczestników.
 */
export function useSecretGameSync(room, live, setLive) {
  useEffect(() => {
    if (!room?.id || !SECRET_TYPES.has(room.game_type)) return undefined;
    let cancelled = false;
    const pull = () => {
      gameAction(room.id, 'game_view')
        .then((res) => {
          if (!cancelled && res?.room) setLive(res.room);
        })
        .catch(() => {});
    };
    pull();
    const timer = setInterval(pull, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [room?.id, room?.game_type, live?.state_version, live?.updated_date, setLive]);
}

export function bagRemaining(st) {
  if (st?.bag && typeof st.bag === 'object' && !Array.isArray(st.bag) && st.bag.remaining != null) {
    return st.bag.remaining;
  }
  if (Array.isArray(st?.bag)) return st.bag.length;
  return '?';
}

export function opponentHiddenCount(st, opponentId) {
  if (!opponentId) return null;
  return (
    st?.opponentRackCounts?.[opponentId]
    ?? st?.opponentHandCounts?.[opponentId]
    ?? null
  );
}