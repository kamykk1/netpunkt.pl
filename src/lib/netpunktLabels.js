/**
 * Nazewnictwo salda lojalnościowego: ikona błyskawicy (obrys) + netpunkt / netpunkty / netpunktów.
 */

export function netpunktWord(count) {
  const n = Math.abs(Number(count) || 0);
  if (n === 1) return 'netpunkt';
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'netpunkty';
  return 'netpunktów';
}

/** Tekst salda bez komponentu (toasty — ikona tylko w UI przez NetPunktIcon). */
export function formatNp(count) {
  const n = Number(count) || 0;
  return `${n.toLocaleString('pl-PL')} ${netpunktWord(n)}`;
}

export const NP_LABEL = {
  balance: 'Saldo netpunktów',
  history: 'Historia netpunktów',
  earned: 'zdobytych netpunktów',
  shop: 'Sklep netpunktów',
  payout: 'Wypłata netpunktów',
};

/** Zamiana legacy w stringach UI (np. szablony admina). */
export function replaceLegacyPointsText(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/\bpkt\b/gi, 'netpunktów')
    .replace(/\bpunktów\b/gi, 'netpunktów')
    .replace(/\bpunkty\b/gi, 'netpunkty')
    .replace(/\bPunkty\b/g, 'Netpunkty')
    .replace(/\bpunkt\b/gi, 'netpunkt');
}