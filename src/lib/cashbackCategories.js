/**
 * Kategorie cashbacku — kanoniczne slugi (spójne z cashback_categories w bazie).
 */

export const FALLBACK_CASHBACK_CATEGORIES = [
  { slug: 'odziez-obuwie', name: 'Odzież i obuwie', sort_order: 10 },
  { slug: 'elektronika', name: 'Sprzęt elektroniczny', sort_order: 20 },
  { slug: 'agd-rtv', name: 'AGD & RTV', sort_order: 30 },
  { slug: 'dom-ogrod', name: 'Dom i ogród', sort_order: 40 },
  { slug: 'zdrowie-uroda', name: 'Zdrowie i uroda', sort_order: 50 },
  { slug: 'sport-hobby', name: 'Sport i hobby', sort_order: 60 },
  { slug: 'rozrywka', name: 'Rozrywka', sort_order: 70 },
  { slug: 'turystyka', name: 'Turystyka', sort_order: 80 },
  { slug: 'jedzenie', name: 'Jedzenie', sort_order: 90 },
  { slug: 'dla-dzieci', name: 'Dla dzieci', sort_order: 100 },
  { slug: 'sklepy-premium', name: 'Sklepy premium', sort_order: 110 },
  { slug: 'marketplace', name: 'Marketplace', sort_order: 120 },
  { slug: 'bizuteria', name: 'Biżuteria i akcesoria', sort_order: 130 },
  { slug: 'motoryzacja', name: 'Motoryzacja', sort_order: 140 },
  { slug: 'uslugi', name: 'Usługi', sort_order: 150 },
  { slug: 'zwierzeta', name: 'Artykuły dla zwierząt', sort_order: 160 },
  { slug: 'prezenty', name: 'Prezenty i gadżety', sort_order: 170 },
  { slug: 'finanse', name: 'Finanse i ubezpieczenia', sort_order: 180 },
  { slug: 'biuro', name: 'Artykuły biurowe', sort_order: 190 },
  { slug: 'alkohole', name: 'Alkohole (18+)', sort_order: 200 },
  { slug: 'erotyka', name: 'Erotyka', sort_order: 210 },
  { slug: 'inne', name: 'Pozostałe', sort_order: 999 },
];

const SLUG_SET = new Set(FALLBACK_CASHBACK_CATEGORIES.map((c) => c.slug));

const ALIASES = {
  moda: 'odziez-obuwie',
  dom: 'dom-ogrod',
  uroda: 'zdrowie-uroda',
  podroze: 'turystyka',
  gastronomia: 'jedzenie',
  inne: 'inne',
  other: 'inne',
};

function slugifyToken(text) {
  const map = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
  return String(text)
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => map[ch] ?? ch)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function guessCashbackCategorySlug(name, hint = '') {
  const blob = `${name} ${hint}`.toLowerCase();
  const rules = [
    [/(allegro|marketplace|empik marketplace|erli)/, 'marketplace'],
    [/(premium|luksus|luxury|answear|cavaccino)/, 'sklepy-premium'],
    [/(moda|fashion|buty|odzie|ubran|streetwear|zara|hm\b|reserved)/, 'odziez-obuwie'],
    [/(biżuter|bizuter|zegar|watch|jewel)/, 'bizuteria'],
    [/(agd|rtv|pralk|lodówk|tv\b|telewiz)/, 'agd-rtv'],
    [/(elektron|tech|gsm|phone|komputer|laptop|x-kom|morele|media expert)/, 'elektronika'],
    [/(dom|ogród|ogrod|meble|home|ikea|leroy)/, 'dom-ogrod'],
    [/(uroda|beauty|kosmet|makija|perfum|sephora|droger)/, 'zdrowie-uroda'],
    [/(zdrow|apteka|pharma|medyc|fitness club)/, 'zdrowie-uroda'],
    [/(sport|fitness|rower|biegan|decathlon|gym)/, 'sport-hobby'],
    [/(hobby|gry plansz|modelar)/, 'sport-hobby'],
    [/(rozrywk|streaming|disney|netflix|spotify|hbo|kinoman)/, 'rozrywka'],
    [/(turyst|travel|hotel|wakac|lot|booking|trip)/, 'turystyka'],
    [/(jedzen|food|pizz|restaur|gastro|dostaw|pyszne|glovo|wolt)/, 'jedzenie'],
    [/(dziec|dzieci|kids|bobas|zabawk)/, 'dla-dzieci'],
    [/(motoryz|auto\b|samoch|olej|opon|części sam)/, 'motoryzacja'],
    [/(zwierz|pet|karma dla|zooplus)/, 'zwierzeta'],
    [/(prezent|gadżet|gift)/, 'prezenty'],
    [/(ubezpiecz|finans|kredyt|bank|pożyczk)/, 'finanse'],
    [/(biuro|papier|toner|drukark)/, 'biuro'],
    [/(alkohol|wino|piwo|whisky|wódka)/, 'alkohole'],
    [/(erot|adult|sex shop)/, 'erotyka'],
    [/(usług|service|hosting|saas|software)/, 'uslugi'],
  ];
  for (const [re, slug] of rules) {
    if (re.test(blob)) return slug;
  }
  return 'inne';
}

export function normalizeCashbackCategorySlug(raw) {
  if (!raw || !String(raw).trim()) return 'inne';
  const t = String(raw).trim();
  const asSlug = slugifyToken(t);
  if (SLUG_SET.has(asSlug)) return asSlug;
  if (ALIASES[asSlug]) return ALIASES[asSlug];
  const fromAlias = ALIASES[t.toLowerCase()];
  if (fromAlias) return fromAlias;
  return guessCashbackCategorySlug(t);
}

export function resolveCashbackCategorySlug(storeName, networkCategory) {
  if (networkCategory && String(networkCategory).trim()) {
    const normalized = normalizeCashbackCategorySlug(networkCategory);
    if (normalized !== 'inne' || SLUG_SET.has(slugifyToken(networkCategory))) {
      return normalized;
    }
  }
  return guessCashbackCategorySlug(storeName, networkCategory);
}

export function getCashbackCategoryLabel(slug, categories = FALLBACK_CASHBACK_CATEGORIES) {
  if (!slug) return 'Pozostałe';
  const hit = categories.find((c) => c.slug === slug);
  if (hit) return hit.name;
  return slug.replace(/-/g, ' ');
}

export function sortCashbackCategories(rows) {
  return [...rows].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'pl'));
}