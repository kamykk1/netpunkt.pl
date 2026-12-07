/** Udział użytkownika w prowizji sieci partnerskiej (np. 45% z oferty 10% → 4,5% na NetPunkt). */
export const CASHBACK_USER_SHARE = 0.45;

export function parseCommissionPercent(raw) {
  if (raw == null || raw === '') return null;
  const m = String(raw).replace(',', '.').match(/(\d+(\.\d+)?)/);
  if (!m) return null;
  const v = parseFloat(m[1]);
  return Number.isFinite(v) ? v : null;
}

/** Stawka widoczna dla użytkownika (procent zwrotu z zakupu). */
export function userDisplayedCashbackPercent(store) {
  if (!store) return 0;
  if (store.rate_type !== 'percent') return Number(store.rate_value) || 0;
  const offer = parseCommissionPercent(store.network_commission);
  if (offer != null) return Math.round(offer * CASHBACK_USER_SHARE * 100) / 100;
  const base = Number(store.rate_value);
  return Number.isFinite(base) ? base : 0;
}

/** Efektywna stawka do sortowania i wyróżnień (procent lub kwota stała). */
export function effectiveCashbackRate(store) {
  if (!store) return 0;
  if (store.rate_type === 'percent') return userDisplayedCashbackPercent(store);
  return Number(store.rate_value) || 0;
}

export const CASHBACK_FAQ = [
  {
    q: 'Czy cashback kosztuje dodatkowe pieniądze?',
    a: 'Nie. Sklep honoruje zamówienie w tej samej cenie — część prowizji partnerskiej trafia do Ciebie jako zwrot na konto NetPunkt.',
  },
  {
    q: 'Skąd biorą się procenty cashbacku?',
    a: 'Sieć partnerska podaje stawkę (np. 10% prowizji). Na NetPunkt widzisz 45% tej wartości jako zwrot z zakupu (w przykładzie ok. 4,5%). Stawki aktualizują się automatycznie przy synchronizacji programów.',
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
