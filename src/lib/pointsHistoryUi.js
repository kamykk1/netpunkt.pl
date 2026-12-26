/**
 * Etykiety i pomocniki wpisów historii netPunktów (dashboard, wykresy, PointsHistory).
 */

export const POINTS_HISTORY_TYPE_CONFIG = {
  ad_view: { label: 'Reklama' },
  referral_bonus: { label: 'Polecenie' },
  withdrawal: { label: 'Wypłata' },
  purchase: { label: 'Zakup' },
  cashback: { label: 'Cashback' },
  cashback_payout_refund: { label: 'Zwrot wypłaty' },
  mission: { label: 'Misja' },
  daily_bonus: { label: 'Bonus dzienny' },
  event_bonus: { label: 'Event' },
  admin_adjustment: { label: 'Korekta' },
  shop_purchase: { label: 'Sklep' },
  email_read: { label: 'E-mail' },
  achievement: { label: 'Osiągnięcie' },
  game_win: { label: 'Wygrana w grze' },
  game_loss: { label: 'Przegrana w grze' },
  scratch: { label: 'Zdrapka' },
  wheel: { label: 'Koło fortuny' },
  quiz: { label: 'Quiz' },
  memory: { label: 'Memory' },
  offerwall: { label: 'Offerwall' },
  financial: { label: 'Centrum finansowe' },
  contest: { label: 'Konkurs' },
};

/** Grupy na wykres „Źródła zarobków”. */
export const POINTS_EARNINGS_SOURCE_LABELS = {
  ad_view: 'Reklamy',
  referral_bonus: 'Polecenia',
  cashback: 'Cashback',
  mission: 'Misje',
  daily_bonus: 'Bonusy dzienne',
  event_bonus: 'Eventy',
  games: 'Gry',
  scratch: 'Zdrapka / koło',
  shop_purchase: 'Sklep (zwrot)',
  offerwall: 'Offerwall',
  financial: 'Centrum finansowe',
  achievement: 'Osiągnięcia',
  other: 'Inne',
};

const GAME_LABELS = {
  Okręty: true,
  'Kółko i Krzyżyk': true,
  'Cztery w rzędzie': true,
  Szachy: true,
  Warcaby: true,
  'Chińczyk': true,
};

export function pointsHistoryAmount(entry) {
  return Number(entry?.amount ?? entry?.points_amount ?? 0);
}

export function pointsHistoryType(entry) {
  return entry?.type || entry?.transaction_type || 'other';
}

export function pointsHistoryTypeLabel(type) {
  return POINTS_HISTORY_TYPE_CONFIG[type]?.label || type || 'Inne';
}

/** Klucz grupy do wykresu kołowego. */
export function pointsEarningsSourceKey(type) {
  const t = type || 'other';
  if (t === 'game_win' || t === 'game_loss') return 'games';
  if (t === 'wheel' || t === 'scratch') return 'scratch';
  if (POINTS_EARNINGS_SOURCE_LABELS[t]) return t;
  if (POINTS_HISTORY_TYPE_CONFIG[t]) return 'other';
  return 'other';
}

export function pointsHistoryEntryTitle(entry) {
  const type = pointsHistoryType(entry);
  const fallback = pointsHistoryTypeLabel(type);
  const d = entry.description || '';
  if (GAME_LABELS[d.split(': ')[1]] && (type === 'game_win' || type === 'game_loss')) {
    return `${type === 'game_win' ? 'Wygrana' : 'Przegrana'} w grze: ${d.split(': ').slice(1).join(': ')}`;
  }
  return d || fallback;
}