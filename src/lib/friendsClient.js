import { base44 } from '@/api/base44Client';
import { playerLabel } from '@/lib/playerDisplay';

/** Wysyła zaproszenie do znajomych (pending). */
export async function sendFriendRequest(currentUser, targetProfile) {
  if (!currentUser?.id || !targetProfile?.id) {
    throw new Error('Brak danych użytkownika.');
  }
  if (String(targetProfile.id) === String(currentUser.id)) {
    throw new Error('Nie możesz dodać siebie.');
  }

  const targetEmail =
    targetProfile.email
    || (await resolvePeerEmail(targetProfile.id))
    || `${targetProfile.login || 'gracz'}@netpunkt.local`;

  return base44.entities.Friendship.create({
    requester_id: currentUser.id,
    requester_email: currentUser.email,
    requester_name: playerLabel(currentUser, currentUser.email),
    addressee_id: targetProfile.id,
    addressee_email: targetEmail,
    addressee_name: playerLabel(targetProfile, targetEmail),
    status: 'pending',
  });
}

async function resolvePeerEmail(userId) {
  try {
    const rows = await base44.entities.User.filter({ id: userId });
    return rows?.[0]?.email || null;
  } catch {
    return null;
  }
}

/** Ładuje profil uczestnika gry po id. */
export async function fetchUserProfileById(userId) {
  const rows = await base44.entities.User.filter({ id: userId });
  return rows?.[0] || null;
}