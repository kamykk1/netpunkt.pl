/**
 * Nazewnictwo salda: netPunkt / netPunkty (+ ikona NetPunktIcon w UI, po liczbie).
 */

export function netpunktWord(count) {
  const n = Math.abs(Number(count) || 0);
  if (n === 1) return 'netPunkt';
  return 'netPunkty';
}

/** Tekst salda bez komponentu (toasty — w UI preferuj NetPunktAmount / NetPunktWord). */
export function formatNp(count) {
  const n = Number(count) || 0;
  return `${n.toLocaleString('pl-PL')} ${netpunktWord(n)}`;
}

export const NP_LABEL = {
  balance: 'Saldo netPunkty',
  history: 'Historia netPunkty',
  earned: 'zdobytych netPunkty',
  shop: 'Sklep netPunkty',
  payout: 'Wypłata netPunkty',
};

/** Zamiana legacy w stringach UI (np. szablony admina). */
export function replaceLegacyPointsText(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/\bpkt\b/gi, 'netPunkty')
    .replace(/\bpunktów\b/gi, 'netPunkty')
    .replace(/\bpunkty\b/gi, 'netPunkty')
    .replace(/\bPunkty\b/g, 'netPunkty')
    .replace(/\bnetpunktów\b/gi, 'netPunkty')
    .replace(/\bnetpunkty\b/gi, 'netPunkty')
    .replace(/\bnetPunktów\b/g, 'netPunkty')
    .replace(/\bnetpunkt\b/gi, 'netPunkt')
    .replace(/\bpunkt\b/gi, 'netPunkt');
}