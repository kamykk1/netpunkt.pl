/**
 * Nazewnictwo salda: netPunkt / netPunktów (+ ikona NetPunktIcon w UI).
 */

export function netpunktWord(count) {
  const n = Math.abs(Number(count) || 0);
  if (n === 1) return 'netPunkt';
  return 'netPunktów';
}

/** Tekst salda bez komponentu (toasty — w UI preferuj NetPunktAmount / NetPunktWord). */
export function formatNp(count) {
  const n = Number(count) || 0;
  return `${n.toLocaleString('pl-PL')} ${netpunktWord(n)}`;
}

export const NP_LABEL = {
  balance: 'Saldo netPunktów',
  history: 'Historia netPunktów',
  earned: 'zdobytych netPunktów',
  shop: 'Sklep netPunktów',
  payout: 'Wypłata netPunktów',
};

/** Zamiana legacy w stringach UI (np. szablony admina). */
export function replaceLegacyPointsText(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/\bpkt\b/gi, 'netPunktów')
    .replace(/\bpunktów\b/gi, 'netPunktów')
    .replace(/\bpunkty\b/gi, 'netPunktów')
    .replace(/\bPunkty\b/g, 'netPunktów')
    .replace(/\bnetpunktów\b/gi, 'netPunktów')
    .replace(/\bnetpunkty\b/gi, 'netPunktów')
    .replace(/\bnetpunkt\b/gi, 'netPunkt')
    .replace(/\bpunkt\b/gi, 'netPunkt');
}