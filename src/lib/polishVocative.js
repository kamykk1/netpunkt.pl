/**
 * Wołacz imion (PL) — powitania „Witaj, …”.
 * Pełna mapa imion w src/data/polishNamesVocative.json + heurystyki zapasowe.
 */
import namesMap from '@/data/polishNamesVocative.json';

const VOCATIVE_EXACT = { ...namesMap };

/**
 * @param {string|null|undefined} name — imię w mianowniku
 * @returns {string|null}
 */
export function polishVocative(name) {
  if (name == null || typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (!trimmed) return null;

  const norm = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  if (VOCATIVE_EXACT[norm]) return VOCATIVE_EXACT[norm];

  if (norm.endsWith('ia')) return `${norm.slice(0, -2)}io`;
  if (norm.endsWith('yna')) return `${norm.slice(0, -3)}yno`;
  if (norm.endsWith('ej')) return `${norm.slice(0, -2)}eju`;
  if (norm.endsWith('ław')) return `${norm}ie`;
  if (norm.endsWith('ek')) return `${norm.slice(0, -2)}ku`;
  if (norm.endsWith('ł')) return `${norm.slice(0, -1)}le`;
  if (norm.endsWith('sz')) return `${norm.slice(0, -2)}szu`;
  if (norm.endsWith('rz')) return `${norm.slice(0, -2)}rzu`;
  if (norm.endsWith('ch')) return `${norm}u`;
  if (norm.endsWith('r')) return `${norm}ze`;
  if (norm.endsWith('a')) return `${norm.slice(0, -1)}o`;

  return norm;
}

/** Imię do powitania z obiektu użytkownika (profil → wyświetlana nazwa). */
export function greetingNameFromUser(user) {
  const raw = user?.first_name?.trim()
    || user?.display_name?.split(/\s+/)[0]
    || user?.full_name?.split(/\s+/)[0]
    || user?.login?.trim()
    || null;
  return polishVocative(raw) || 'Użytkowniku';
}