/** Domyślny udział użytkownika w prowizji sieci (%), gdy brak ustawienia w bazie. */
export const CASHBACK_USER_SHARE_DEFAULT_PERCENT = 45;

export function parseUserSharePercent(settingValue) {
  const n = Number(settingValue);
  if (!Number.isFinite(n) || n <= 0) return CASHBACK_USER_SHARE_DEFAULT_PERCENT;
  return Math.min(100, Math.max(1, n));
}

export function userShareRatio(sharePercent) {
  return parseUserSharePercent(sharePercent) / 100;
}

export function parseCommissionPercent(raw) {
  if (raw == null || raw === '') return null;
  const m = String(raw).replace(',', '.').match(/(\d+(\.\d+)?)/);
  if (!m) return null;
  const v = parseFloat(m[1]);
  return Number.isFinite(v) ? v : null;
}

/**
 * Stawka widoczna dla użytkownika (procent zwrotu z zakupu).
 * `rate_value` po sync jest już przeliczoną kwotą dla użytkownika — nie mnożymy ponownie przez network_commission.
 */
/** Procent na karcie sklepu — uwzględnia opcjonalne `max_rate` („do X%”). */
export function catalogCashbackPercent(store, sharePercent = CASHBACK_USER_SHARE_DEFAULT_PERCENT) {
  if (!store) return 0;
  if (store.rate_type !== 'percent') return Number(store.rate_value) || 0;
  const cap = Number(store.max_rate);
  if (Number.isFinite(cap) && cap > 0) return cap;
  return userDisplayedCashbackPercent(store, sharePercent);
}

export function userDisplayedCashbackPercent(store, sharePercent = CASHBACK_USER_SHARE_DEFAULT_PERCENT) {
  if (!store) return 0;
  if (store.rate_type !== 'percent') return Number(store.rate_value) || 0;
  const saved = Number(store.rate_value);
  if (Number.isFinite(saved) && saved > 0) return saved;
  const offer = parseCommissionPercent(store.network_commission);
  if (offer != null) {
    return Math.round(offer * userShareRatio(sharePercent) * 100) / 100;
  }
  return 0;
}

/**
 * Oczekujące netPunktów (baner / portfel): suma PLN z profilu × kurs, fallback na listę transakcji.
 */
export function pendingCashbackPoints(profile, transactions, pointRate, { loggedIn = false } = {}) {
  const rate = Number(pointRate) || 100;
  const pendingPlnFromTx = (transactions ?? [])
    .filter((t) => t.status === 'pending')
    .reduce((sum, t) => sum + Number(t.cashback_amount || 0), 0);
  const pendingPln = loggedIn && profile ? Number(profile.cashback_pending) || 0 : pendingPlnFromTx;
  return Math.floor(pendingPln * rate);
}

/** Efektywna stawka do sortowania i wyróżnień (procent lub kwota stała). */
export function effectiveCashbackRate(store, sharePercent = CASHBACK_USER_SHARE_DEFAULT_PERCENT) {
  if (!store) return 0;
  if (store.rate_type === 'percent') return catalogCashbackPercent(store, sharePercent);
  return Number(store.rate_value) || 0;
}

export const CASHBACK_FAQ = [
  {
    q: 'Czy cashback kosztuje dodatkowe pieniądze?',
    a: 'Nie. Sklep honoruje zamówienie w tej samej cenie — część prowizji partnerskiej trafia do Ciebie jako zwrot na konto netPunkt.',
  },
  {
    q: 'Skąd biorą się procenty cashbacku?',
    a: 'Stawka na karcie sklepu to Twój rzeczywisty procent zwrotu z zakupu. Wartości są aktualizowane automatycznie przy synchronizacji programów partnerskich.',
  },
  {
    q: 'Dlaczego transakcja jest „oczekująca”?',
    a: 'Sieć afiliacyjna i sklep potwierdzają zakup po zwrocie towaru lub okresie reklamacji (zwykle od kilku dni do kilku tygodni).',
  },
  {
    q: 'Czy mogę użyć kodu rabatowego i cashbacku naraz?',
    a: 'Tak, o ile sklep i sieć partnerska na to pozwalają. Zawsze aktywuj cashback przez przycisk „Przejdź do sklepu” na NetPunkcie przed zakupem.',
  },
  {
    q: 'Co jeśli kliknę link, ale nie kupię od razu?',
    a: 'Cashback wiąże się z ciasteczkiem śledzącym sesję. Nie czyść ciasteczek sklepu ani nie otwieraj oferty w innej przeglądarce przed płatnością.',
  },
  {
    q: 'Jak wypłacić zebrane środki?',
    a: 'Zatwierdzony cashback zamienia się na punkty. Możesz złożyć wniosek o wypłatę w portfelu — administrator sprawdza wniosek i realizuje przelew lub przypisuje punkty.',
  },
];
