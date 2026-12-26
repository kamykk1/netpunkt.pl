/** Domyślna kolejność i treści sekcji strony Cashback (admin może nadpisać w site_settings). */

export const CASHBACK_PAGE_CONFIG_KEY = 'cashback_page_config';

/** Sekcje wyłączone na stałe (nie renderujemy na stronie użytkownika). */
export const CASHBACK_HIDDEN_SECTIONS = ['disclosure', 'networks', 'payouts'];

export const DEFAULT_CASHBACK_SECTION_ORDER = [
  'wallet',
  'how_it_works',
  'recommended',
  'featured',
  'categories',
  'stores',
  'faq',
  'transactions',
];

export const CASHBACK_SECTION_LABELS = {
  wallet: 'Portfel (oczekujący cashback)',
  disclosure: 'Informacja o linkach partnerskich (AdSense/afiliacja)',
  recommended: 'Polecane sklepy (wybór admina)',
  featured: 'Najwyższy cashback (top 3)',
  categories: 'Kategorie sklepów (siatka jak Rabatex)',
  how_it_works: 'Jak to działa (3 kroki)',
  networks: 'Pasek sieci partnerskich',
  stores: 'Katalog sklepów',
  faq: 'FAQ',
  transactions: 'Historia transakcji',
  payouts: 'Wnioski o wypłatę',
};

export const DEFAULT_CASHBACK_PAGE_CONTENT = {
  hero_title: 'Cashback i kody rabatowe',
  hero_subtitle:
    'W jednym miejscu setki sklepów, zobacz i aktywuj cashback — zyskując bez zmiany ceny w sklepie.',
  hero_search_placeholder: 'Szukaj sklepu lub kategorii (np. moda, RTV, sport)…',
  disclosure_title: 'Jak zarabiamy na cashbacku',
  disclosure_body:
    'Linki „Przejdź do sklepu” są linkami afiliacyjnymi — sklep może wypłacić nam prowizję od Twojego zakupu, a część przekazujemy Tobie. '
    + 'Nie sprzedajemy Twoich danych zakupowych. Reklamy wyświetlane na stronie (np. Google AdSense) są oznaczone jako reklama i nie zastępują listy sklepów ani porad poniżej.',
  referral_title: 'Poleć i zarabiaj',
  referral_body:
    'Za każdego poleconego znajomego dostajesz 10% wartości jego zatwierdzonego cashbacku — na bieżąco, automatycznie.',
  wallet_approved_label: 'Zatwierdzony cashback',
  wallet_pending_label: 'Oczekujący cashback',
  wallet_pending_hint: 'Przeliczane i dodawane automatycznie z oczekujących transakcji (po zatwierdzeniu przez sklep).',
  wallet_approved_hint: 'netPunkty zatwierdzane są automatycznie.',
  /** @deprecated — zachowane dla starych zapisów admina */
  wallet_pending_points_label: 'Oczekujące netPunktów',
  wallet_pending_points_hint: 'Z transakcji oczekujących na zatwierdzenie',
  wallet_approved_points_label: 'netPunktów zatwierdzone',
  wallet_approved_points_hint: 'netPunkty zatwierdzane są automatycznie.',
  payout_button: 'Wypłać punkty',
  featured_top_enabled: 'true',
  recommended_store_ids: '',
  steps: [
    { step: '1', title: 'Aktywuj', body: 'Wejdź na kartę sklepu i kliknij „Przejdź do sklepu” — otworzy się śledzony link do sklepu.' },
    { step: '2', title: 'Kupuj', body: 'Złóż zamówienie w tej samej karcie przeglądarki. Nie usuwaj ciasteczek sklepu przed płatnością.' },
    { step: '3', title: 'Odbierz', body: 'Transakcja pojawi się jako oczekująca. Po zatwierdzeniu przez sklep punkty trafiają do portfela.' },
  ],
};

export function parseCashbackPageConfig(raw) {
  if (!raw || typeof raw !== 'string') {
    return {
      sectionOrder: [...DEFAULT_CASHBACK_SECTION_ORDER],
      content: { ...DEFAULT_CASHBACK_PAGE_CONTENT, steps: [...DEFAULT_CASHBACK_PAGE_CONTENT.steps] },
    };
  }
  try {
    const parsed = JSON.parse(raw);
    let order = Array.isArray(parsed.sectionOrder)
      ? parsed.sectionOrder.filter(
        (id) => DEFAULT_CASHBACK_SECTION_ORDER.includes(id) && !CASHBACK_HIDDEN_SECTIONS.includes(id),
      )
      : [...DEFAULT_CASHBACK_SECTION_ORDER];
    for (const id of DEFAULT_CASHBACK_SECTION_ORDER) {
      if (!order.includes(id)) order.push(id);
    }
    order = order.filter((id) => !CASHBACK_HIDDEN_SECTIONS.includes(id));
    const hi = order.indexOf('how_it_works');
    const rec = order.indexOf('recommended');
    const fe = order.indexOf('featured');
    if (hi >= 0 && fe >= 0 && hi > fe) {
      order.splice(hi, 1);
      order.splice(fe, 0, 'how_it_works');
    }
    if (rec >= 0 && fe >= 0 && rec > fe) {
      order.splice(rec, 1);
      order.splice(fe, 0, 'recommended');
    }
    if (!order.includes('recommended')) {
      const feIdx = order.indexOf('featured');
      if (feIdx >= 0) order.splice(feIdx, 0, 'recommended');
      else order.push('recommended');
    }
    if (!order.includes('categories')) {
      const storesIdx = order.indexOf('stores');
      if (storesIdx >= 0) order.splice(storesIdx, 0, 'categories');
      else order.push('categories');
    }
    const content = { ...DEFAULT_CASHBACK_PAGE_CONTENT, ...(parsed.content || {}) };
    if (!content.wallet_approved_hint) {
      const legacy = content.wallet_approved_points_hint || '';
      content.wallet_approved_hint = legacy.includes('na Twoim koncie')
        ? DEFAULT_CASHBACK_PAGE_CONTENT.wallet_approved_hint
        : (legacy || DEFAULT_CASHBACK_PAGE_CONTENT.wallet_approved_hint);
    }
    if (!content.wallet_pending_hint) {
      content.wallet_pending_hint = content.wallet_pending_points_hint || DEFAULT_CASHBACK_PAGE_CONTENT.wallet_pending_hint;
    }
    if (content.wallet_pending_hint?.startsWith('Przeliczone automatycznie')) {
      content.wallet_pending_hint = DEFAULT_CASHBACK_PAGE_CONTENT.wallet_pending_hint;
    }
    if (content.hero_subtitle?.includes('Przeszukuj setki sklepów')) {
      content.hero_subtitle = DEFAULT_CASHBACK_PAGE_CONTENT.hero_subtitle;
    }
    if (content.wallet_approved_points_hint === 'Operacje zatwierdzone automatycznie są na Twoim koncie'
      || content.wallet_approved_points_hint === 'netPunkt zatwierdzane są automatycznie na Twoim koncie') {
      content.wallet_approved_points_hint = DEFAULT_CASHBACK_PAGE_CONTENT.wallet_approved_points_hint;
      content.wallet_approved_hint = DEFAULT_CASHBACK_PAGE_CONTENT.wallet_approved_hint;
    }
    if (content.wallet_approved_hint === 'netPynkty zatwierdzane są automatycznie.'
      || content.wallet_approved_points_hint === 'netPynkty zatwierdzane są automatycznie.'
      || content.wallet_approved_hint === 'netPunktów zatwierdzane są automatycznie.'
      || content.wallet_approved_points_hint === 'netPunktów zatwierdzane są automatycznie.') {
      content.wallet_approved_hint = DEFAULT_CASHBACK_PAGE_CONTENT.wallet_approved_hint;
      content.wallet_approved_points_hint = DEFAULT_CASHBACK_PAGE_CONTENT.wallet_approved_points_hint;
    }
    if (Array.isArray(parsed.content?.steps) && parsed.content.steps.length === 3) {
      content.steps = parsed.content.steps;
    }
    return { sectionOrder: order, content };
  } catch {
    return {
      sectionOrder: [...DEFAULT_CASHBACK_SECTION_ORDER],
      content: { ...DEFAULT_CASHBACK_PAGE_CONTENT, steps: [...DEFAULT_CASHBACK_PAGE_CONTENT.steps] },
    };
  }
}

export function serializeCashbackPageConfig(config) {
  return JSON.stringify({
    sectionOrder: config.sectionOrder,
    content: config.content,
  });
}