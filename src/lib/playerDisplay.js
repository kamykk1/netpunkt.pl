/**
 * Etykiety graczy w grach i rankingach — zawsze preferuj login konta.
 */

function emailLocal(email) {
  if (!email) return '';
  return String(email).split('@')[0] || '';
}

/** Nazwa z obiektu użytkownika (profil / auth). */
export function playerLabel(user, fallback = 'Gracz') {
  if (!user) return fallback;
  const login = user.login?.trim();
  if (login) return login;
  const nick = user.game_nick?.trim();
  if (nick) return nick;
  const local = emailLocal(user.email);
  if (local) return local;
  const display = user.display_name?.trim();
  if (display && !display.includes('@')) return display;
  const full = user.full_name?.trim();
  if (full && !full.includes('@')) return full;
  return fallback;
}

/** Nazwa z wiersza pokoju gry (slot 1 lub 2). */
export function roomPlayerLabel(room, slot, fallback = 'Gracz') {
  if (!room) return fallback;
  const n = slot === 1 ? 1 : 2;
  const login = room[`player${n}_login`]?.trim();
  if (login) return login;
  const name = room[`player${n}_name`]?.trim();
  if (name && !name.includes('@')) return name;
  const email = room[`player${n}_email`];
  const local = emailLocal(email);
  return local || fallback;
}

/** Przeciwnik w pokoju względem bieżącego userId. */
export function roomOpponentLabel(room, currentUserId, fallback = 'Przeciwnik') {
  if (!room || !currentUserId) return fallback;
  const isP1 = room.player1_id === currentUserId;
  return roomPlayerLabel(room, isP1 ? 2 : 1, fallback);
}