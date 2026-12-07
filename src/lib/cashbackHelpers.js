/** Efektywna stawka do sortowania i wyróżnień (procent lub kwota stała). */
export function effectiveCashbackRate(store) {
  if (!store) return 0;
  if (store.rate_type === 'percent') {
    const max = Number(store.max_rate);
    const base = Number(store.rate_value);
    return Number.isFinite(max) && max > 0 ? max : base;
  }
  return Number(store.rate_value) || 0;
}

export const CASHBACK_FAQ = [
  {
    q: 'Czy cashback kosztuje dodatkowe pieniądze?',
    a: 'Nie. Sklep honoruje zamówienie w tej samej cenie — część prowizji partnerskiej trafia do Ciebie jako zwrot na konto NetPunkt.',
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
