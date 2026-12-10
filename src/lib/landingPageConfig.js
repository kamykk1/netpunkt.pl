/**
 * Konfiguracja banera (karuzeli) na stronie głównej — zapis w site_settings jako JSON.
 */

export const LANDING_PAGE_CONFIG_KEY = 'landing_page_config';

/** Slajdy w głównej karuzeli banera (bez sekcji pod spodem). */
export const LANDING_BANNER_SLIDE_IDS = ['hero', 'how_it_works'];

export const LANDING_SLIDE_LABELS = {
  hero: 'Baner — powitanie i CTA',
  how_it_works: 'Baner — Jak to działa?',
};

export const LANDING_EARN_ICON_OPTIONS = [
  { value: 'eye', label: 'Oko (reklamy)' },
  { value: 'gamepad2', label: 'Gamepad' },
  { value: 'target', label: 'Cel (misje)' },
  { value: 'trophy', label: 'Puchar' },
  { value: 'zap', label: 'Błyskawica' },
  { value: 'gift', label: 'Prezent' },
  { value: 'shoppingBag', label: 'Torba' },
  { value: 'users', label: 'Użytkownicy' },
  { value: 'calendarCheck', label: 'Kalendarz' },
  { value: 'clipboardList', label: 'Ankieta' },
  { value: 'moreHorizontal', label: 'Więcej' },
  { value: 'sparkles', label: 'Iskry' },
  { value: 'coins', label: 'Monety' },
  { value: 'star', label: 'Gwiazda' },
];

export const DEFAULT_EARN_ITEMS = [
  {
    iconKey: 'eye',
    title: 'Oglądaj Reklamy',
    desc: 'Zarabiaj punkty za każde obejrzane ogłoszenie. Prosty i szybki sposób na dodatkowy dochód.',
  },
  {
    iconKey: 'gamepad2',
    title: 'Gry Multiplayer',
    desc: 'Zagraj z innymi użytkownikami w Snake, Minera, Memory i więcej. Wygrywaj punkty za zwycięstwo.',
  },
  {
    iconKey: 'target',
    title: 'Misje Dzienne',
    desc: 'Wykonuj codzienne wyzwania i odbieraj nagrody. Im więcej misji, tym więcej punktów.',
  },
  {
    iconKey: 'trophy',
    title: 'Turnieje',
    desc: 'Rywalizuj z najlepszymi w turniejach tygodniowych. Nagrody dla top 3 graczy.',
  },
  {
    iconKey: 'zap',
    title: 'Battle Pass',
    desc: 'Sezonowy system nagród z wyjątkowymi przedmiotami i dużymi bonusami punktowymi.',
  },
  {
    iconKey: 'gift',
    title: 'Cashback',
    desc: 'Otrzymuj zwrot punktów za zakupy u partnerów. Każda złotówka wraca do Twojego portfela.',
  },
  {
    iconKey: 'shoppingBag',
    title: 'Sklep Nagród',
    desc: 'Wymieniaj punkty na karty podarunkowe, vouchery i produkty cyfrowe.',
  },
  {
    iconKey: 'users',
    title: 'Program Poleceń',
    desc: 'Zapraszaj znajomych i zarabiaj prowizję od ich aktywności przez wiele poziomów.',
  },
  {
    iconKey: 'calendarCheck',
    title: 'Codzienne logowanie',
    desc: 'Odwiedzaj nas codziennie i otrzymuj za to netpunkty. Im dłuższa passa, tym większy bonus!',
  },
  {
    iconKey: 'clipboardList',
    title: 'Wypełniaj ankiety',
    desc: 'Wypełniając ankiety otrzymasz jeszcze więcej netpunktów. Krótkie zadania, szybkie punkty.',
  },
  {
    iconKey: 'moreHorizontal',
    title: 'I wiele więcej...',
    desc: 'Konkursy, zapisy, programy partnerskie i więcej. Nowe sposoby na zarobek pojawiają się regularnie.',
  },
];

const splitStep = (raw, fallbackTitle, fallbackDesc) => {
  const [a, ...rest] = String(raw || '').split('|');
  const b = rest.join('|').trim();
  return {
    title: (a || '').trim() || fallbackTitle,
    desc: b || fallbackDesc,
  };
};

export function buildDefaultLandingPageConfig(legacy = {}) {
  return {
    slideOrder: [...LANDING_BANNER_SLIDE_IDS],
    slides: {
      hero: {
        badge: legacy.landing_hero_badge || 'Ciągle się rozwijamy. Jesteśmy nr 1. Lepszych nie znajdziesz :)',
        top: legacy.landing_hero_top || 'Poznawaj nowych ludzi :)',
        main:
          legacy.landing_hero_main ||
          'Graj w gry, oglądaj reklamy, wykonuj misje, rywalizuj w turniejach, bierz udział w konkursach, kupuj u naszych partnerów',
        bottom:
          legacy.landing_hero_bottom ||
          'i zbieraj netpunkty które wymienisz na zakupy, nagrody lub też przelew bankowy.',
        ctaPrimary: 'Zacznij za darmo',
        ctaSecondary: 'Zobacz ranking',
        trustItems: ['Darmowa rejestracja', 'Wypłata min. 1 000 pkt', 'Bezpieczna platforma'],
      },
      how_it_works: {
        title: 'Jak to działa?',
        steps: [
          splitStep(legacy.landing_step_1, 'Zarejestruj się', 'Załóż bezpłatne konto w 30 sekund.'),
          splitStep(legacy.landing_step_2, 'Zbieraj netpunkty', 'Graj w gry, oglądaj reklamy, wykonuj misje, kupuj u naszych partnerów, polecaj nas znajomym i wiele więcej.'),
          splitStep(legacy.landing_step_3, 'Wymieniaj je na gifty', 'Zrób za nie zakupy, zagraj w gry, wymień na nagrodę lub przelew bankowy.'),
        ],
      },
      earn_methods: {
        introTitle: 'Wiele sposobów na zarobek',
        introDesc:
          'Nie musisz ograniczać się do jednego źródła. Łącz wszystkie metody i maksymalizuj zyski.',
        items: DEFAULT_EARN_ITEMS.map((item) => ({ ...item })),
      },
    },
  };
}

function normalizeSlideOrder(order) {
  const base = Array.isArray(order)
    ? order.filter((id) => LANDING_BANNER_SLIDE_IDS.includes(id))
    : [];
  for (const id of LANDING_BANNER_SLIDE_IDS) {
    if (!base.includes(id)) base.push(id);
  }
  return base;
}

function normalizeEarnItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return DEFAULT_EARN_ITEMS.map((item) => ({ ...item }));
  }
  return items.map((row, i) => ({
    iconKey: LANDING_EARN_ICON_OPTIONS.some((o) => o.value === row?.iconKey)
      ? row.iconKey
      : DEFAULT_EARN_ITEMS[i % DEFAULT_EARN_ITEMS.length].iconKey,
    title: String(row?.title ?? '').trim() || `Metoda ${i + 1}`,
    desc: String(row?.desc ?? '').trim(),
  }));
}

export function parseLandingPageConfig(raw, legacy = {}) {
  const defaults = buildDefaultLandingPageConfig(legacy);
  if (!raw || typeof raw !== 'string' || !raw.trim()) {
    return defaults;
  }
  try {
    const parsed = JSON.parse(raw);
    const slideOrder = normalizeSlideOrder(parsed.slideOrder);
    const slides = { ...defaults.slides, ...(parsed.slides || {}) };

    const hero = { ...defaults.slides.hero, ...(slides.hero || {}) };
    if (Array.isArray(hero.trustItems) && hero.trustItems.length > 0) {
      hero.trustItems = hero.trustItems.map((t) => String(t).trim()).filter(Boolean);
    } else {
      hero.trustItems = [...defaults.slides.hero.trustItems];
    }

    const how = { ...defaults.slides.how_it_works, ...(slides.how_it_works || {}) };
    if (Array.isArray(how.steps) && how.steps.length === 3) {
      how.steps = how.steps.map((s, i) => ({
        title: String(s?.title ?? '').trim() || defaults.slides.how_it_works.steps[i].title,
        desc: String(s?.desc ?? '').trim() || defaults.slides.how_it_works.steps[i].desc,
      }));
    } else {
      how.steps = defaults.slides.how_it_works.steps.map((s) => ({ ...s }));
    }

    const earn = { ...defaults.slides.earn_methods, ...(slides.earn_methods || {}) };
    earn.items = normalizeEarnItems(earn.items);

    return {
      slideOrder,
      slides: { hero, how_it_works: how, earn_methods: earn },
    };
  } catch {
    return defaults;
  }
}

export function serializeLandingPageConfig(config) {
  return JSON.stringify({
    slideOrder: normalizeSlideOrder(config.slideOrder),
    slides: config.slides,
  });
}