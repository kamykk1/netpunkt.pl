/**
 * Skróty partnerów i etykiety ID transakcji (dashboard: Transakcje partnerskie).
 */

const PARTNER_ABBREV = {
  systempartnerski: 'SP',
  comperialead: 'CL',
  money2money: 'M2',
  mylead: 'ML',
  vivnetwork: 'VN',
  superpartners: 'SU',
  temu: 'TE',
  aliexpress: 'AE',
  tradedoubler: 'TD',
  cashback: 'CB',
};

/** Skrót partnera (np. systempartnerski → SP, pozostali: 2 pierwsze litery slug). */
export function partnerAbbrev(slug) {
  const key = String(slug || '').toLowerCase().trim();
  if (!key) return '??';
  if (PARTNER_ABBREV[key]) return PARTNER_ABBREV[key];
  const letters = key.replace(/[^a-z0-9ąćęłńóśźż]/gi, '');
  if (letters.length >= 2) return letters.slice(0, 2).toUpperCase();
  return (letters || key).slice(0, 2).toUpperCase() || '??';
}

/** Publiczny identyfikator transakcji: krótkie ID + skrót partnera. */
export function formatPartnerTransactionLabel(tx) {
  const abbrev = partnerAbbrev(tx.partner_slug);
  const raw = String(tx.external_order_id || tx.reference_id || tx.id || '').replace(/-/g, '');
  const short = raw.length > 10 ? raw.slice(0, 10) : raw;
  return `${short.toUpperCase()}-${abbrev}`;
}

export function partnerTransactionPoints(tx) {
  return Number(tx.points_earned ?? tx.points_awarded ?? 0);
}