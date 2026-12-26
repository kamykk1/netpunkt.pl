/**
 * Wołacz imion (PL) — powitania „Witaj, …”.
 * Mapa częstych imion + proste heurystyki; przy braku reguły zwracamy formę podstawową.
 */

const VOCATIVE_EXACT = {
  Piotr: 'Piotrze',
  Przemysław: 'Przemysławie',
  Mirosław: 'Mirosławie',
  Sławomir: 'Sławomirze',
  Maria: 'Mario',
  Anna: 'Anno',
  Kasia: 'Kasiu',
  Basia: 'Basio',
  Zosia: 'Zosiu',
  Klaudia: 'Klaudio',
  Jan: 'Janie',
  Paweł: 'Pawle',
  Michał: 'Michale',
  Tomasz: 'Tomaszu',
  Andrzej: 'Andrzeju',
  Marek: 'Marku',
  Tomek: 'Tomku',
  Krzysztof: 'Krzysztofie',
  Wojciech: 'Wojtku',
  Łukasz: 'Łukaszu',
  Bartosz: 'Bartku',
  Kacper: 'Kacprze',
  Natalia: 'Natalio',
  Agnieszka: 'Agnieszko',
  Magdalena: 'Magdaleno',
  Katarzyna: 'Katarzyno',
  Joanna: 'Joanno',
  Monika: 'Moniko',
  Ewa: 'Ewo',
  Marta: 'Marto',
  Ola: 'Olu',
  Aleksandra: 'Aleksandro',
  Karolina: 'Karolino',
  Weronika: 'Weroniko',
};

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