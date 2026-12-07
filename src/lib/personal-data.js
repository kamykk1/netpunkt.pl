export const PERSONAL_DATA_FIELDS = [
  'first_name',
  'last_name',
  'phone_number',
  'street_address',
  'postal_code',
  'city',
  'country',
  'date_of_birth',
];

export const PHONE_HINT = 'Numer telefonu jest potrzebny wyłącznie do zamawiania nagród.';

const PHONE_REGEX = /^\+?[0-9][0-9\s-]{6,16}[0-9]$/;
const POSTAL_CODE_REGEX = /^\d{2}-\d{3}$/;

/** Minimalna rejestracja — bez adresu i daty urodzenia (profil / nagrody później). */
export function validateRegistrationMinimal(values) {
  const first = String(values.first_name ?? '').trim();
  const last = String(values.last_name ?? '').trim();
  if (!first) return 'Uzupełnij pole: Imię.';
  if (!last) return 'Uzupełnij pole: Nazwisko.';
  return null;
}

export function validatePersonalData(values) {
  const required = {
    first_name: 'Imię',
    last_name: 'Nazwisko',
    phone_number: 'Numer telefonu',
    street_address: 'Ulica i numer',
    postal_code: 'Kod pocztowy',
    city: 'Miasto',
    date_of_birth: 'Data urodzenia',
  };

  for (const [key, label] of Object.entries(required)) {
    if (!String(values[key] ?? '').trim()) return `Uzupełnij pole: ${label}.`;
  }
  if (!PHONE_REGEX.test(String(values.phone_number).trim())) {
    return 'Podaj poprawny numer telefonu (np. +48 123 456 789).';
  }
  if (!POSTAL_CODE_REGEX.test(String(values.postal_code).trim())) {
    return 'Kod pocztowy powinien mieć format 00-000.';
  }
  return null;
}

export function pickPersonalData(values) {
  return Object.fromEntries(
    PERSONAL_DATA_FIELDS.map((key) => [key, String(values[key] ?? '').trim() || null])
  );
}
