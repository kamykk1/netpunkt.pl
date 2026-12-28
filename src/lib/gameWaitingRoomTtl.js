/** Domyślny limit oczekiwania na gracza (minuty), gdy brak ustawienia admina. */
export const DEFAULT_WAITING_ROOM_TTL_MIN = 5;

const MAX_WAITING_ROOM_TTL_MIN = 60;

/**
 * @param {Record<string, string | undefined>} settings site_settings keyed by setting_key
 * @returns {number} TTL w milisekundach (1–60 min)
 */
export function waitingRoomTtlMs(settings = {}) {
  const raw = settings.games_waiting_room_ttl_minutes;
  const m = parseInt(String(raw ?? ''), 10);
  const minutes =
    Number.isFinite(m) && m >= 1 ? Math.min(MAX_WAITING_ROOM_TTL_MIN, m) : DEFAULT_WAITING_ROOM_TTL_MIN;
  return minutes * 60 * 1000;
}

/**
 * @param {number} maxMs
 */
export function isWaitingRoomFresh(room, maxMs) {
  if (!room?.created_date) return false;
  return Date.now() - new Date(room.created_date).getTime() < maxMs;
}