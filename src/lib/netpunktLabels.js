/**
 * Nazewnictwo salda: netPunkt / netPunkty / netPunktów (+ ikona NetPunktIcon w UI, po liczbie).
 */

/**
 * Odmiana po liczbie (PL): 0/5+ netPunktów, 1 netPunkt, 2–4 netPunkty (z wyjątkiem 12–14).
 */
export function netpunktWord(count) {
  const n = Math.abs(Number(count) || 0);
  if (n === 1) return 'netPunkt';
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return 'netPunkty';
  }
  return 'netPunktów';
}

/** Liczba + słowo (toasty, etykiety dynamiczne — w UI list preferuj NetPunktAmount). */
export function formatNp(count) {
  const n = Number(count) || 0;
  return `${n.toLocaleString('pl-PL')} ${netpunktWord(n)}`;
}

/** Jak formatNp, z opcjonalnym prefiksem „+” dla dodatnich wartości. */
export function formatNpSigned(count, { signed = false } = {}) {
  const n = Number(count) || 0;
  const prefix = signed && n > 0 ? '+' : '';
  return `${prefix}${n.toLocaleString('pl-PL')} ${netpunktWord(n)}`;
}

export const NP_LABEL = {
  balance: 'Saldo netPunkty',
  history: 'Historia netPunktów',
  earned: 'zdobytych netPunktów',
  shop: 'Sklep netPunktów',
  payout: 'Wypłata netPunktów',
};

/** Zamiana legacy w stringach UI (np. szablony admina). Nie nadpisuje poprawnej odmiany po liczbie. */
export function replaceLegacyPointsText(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/\bpkt\b/gi, 'netPunkty')
    .replace(/\bpunktów\b/gi, 'netPunktów')
    .replace(/\bpunkty\b/gi, 'netPunkty')
    .replace(/\bPunkty\b/g, 'netPunkty')
    .replace(/\bnetpunktów\b/gi, 'netPunktów')
    .replace(/\bnetpunkty\b/gi, 'netPunkty')
    .replace(/\bnetpunkt\b/gi, 'netPunkt')
    .replace(/\bpunkt\b/gi, 'netPunkt');
}