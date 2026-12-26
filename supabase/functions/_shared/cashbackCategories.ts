/**
 * Kanoniczne kategorie cashbacku (inspirowane katalogiem Rabatex).
 * slug zapisywany w cashback_stores.category
 */

export type CashbackCategoryDef = {
  slug: string;
  name: string;
  sortOrder: number;
};

/** Domyślna lista — migracja SQL seeduje to samo. */
export const CASHBACK_CATEGORY_DEFS: CashbackCategoryDef[] = [
  { slug: "odziez-obuwie", name: "Odzież i obuwie", sortOrder: 10 },
  { slug: "elektronika", name: "Sprzęt elektroniczny", sortOrder: 20 },
  { slug: "agd-rtv", name: "AGD & RTV", sortOrder: 30 },
  { slug: "dom-ogrod", name: "Dom i ogród", sortOrder: 40 },
  { slug: "zdrowie-uroda", name: "Zdrowie i uroda", sortOrder: 50 },
  { slug: "sport-hobby", name: "Sport i hobby", sortOrder: 60 },
  { slug: "rozrywka", name: "Rozrywka", sortOrder: 70 },
  { slug: "turystyka", name: "Turystyka", sortOrder: 80 },
  { slug: "jedzenie", name: "Jedzenie", sortOrder: 90 },
  { slug: "dla-dzieci", name: "Dla dzieci", sortOrder: 100 },
  { slug: "sklepy-premium", name: "Sklepy premium", sortOrder: 110 },
  { slug: "marketplace", name: "Marketplace", sortOrder: 120 },
  { slug: "bizuteria", name: "Biżuteria i akcesoria", sortOrder: 130 },
  { slug: "motoryzacja", name: "Motoryzacja", sortOrder: 140 },
  { slug: "uslugi", name: "Usługi", sortOrder: 150 },
  { slug: "zwierzeta", name: "Artykuły dla zwierząt", sortOrder: 160 },
  { slug: "prezenty", name: "Prezenty i gadżety", sortOrder: 170 },
  { slug: "finanse", name: "Finanse i ubezpieczenia", sortOrder: 180 },
  { slug: "biuro", name: "Artykuły biurowe", sortOrder: 190 },
  { slug: "alkohole", name: "Alkohole (18+)", sortOrder: 200 },
  { slug: "erotyka", name: "Erotyka", sortOrder: 210 },
  { slug: "inne", name: "Pozostałe", sortOrder: 999 },
];

const SLUG_SET = new Set(CASHBACK_CATEGORY_DEFS.map((c) => c.slug));

const ALIASES: Record<string, string> = {
  moda: "odziez-obuwie",
  dom: "dom-ogrod",
  uroda: "zdrowie-uroda",
  podroze: "turystyka",
  gastronomia: "jedzenie",
  inne: "inne",
  other: "inne",
};

function slugifyToken(text: string): string {
  const map: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };
  return text
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => map[ch] ?? ch)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Normalizuje istniejący slug / nazwę kategorii z sieci afiliacyjnej. */
export function normalizeCashbackCategorySlug(raw: string | null | undefined): string {
  if (!raw || !String(raw).trim()) return "inne";
  const t = String(raw).trim();
  const asSlug = slugifyToken(t);
  if (SLUG_SET.has(asSlug)) return asSlug;
  if (ALIASES[asSlug]) return ALIASES[asSlug];
  const fromAlias = ALIASES[t.toLowerCase()];
  if (fromAlias) return fromAlias;
  return guessCashbackCategorySlug(t);
}

/** Heurystyka z nazwy sklepu lub opisu kategorii sieci. */
export function guessCashbackCategorySlug(name: string, hint?: string | null): string {
  const blob = `${name} ${hint ?? ""}`.toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/(allegro|marketplace|empik marketplace|erli)/, "marketplace"],
    [/(premium|luksus|luxury|answear|cavaccino)/, "sklepy-premium"],
    [/(moda|fashion|buty|odzie|ubran|streetwear|zara|hm\b|reserved)/, "odziez-obuwie"],
    [/(biżuter|bizuter|zegar|watch|jewel)/, "bizuteria"],
    [/(agd|rtv|pralk|lodówk|tv\b|telewiz)/, "agd-rtv"],
    [/(elektron|tech|gsm|phone|komputer|laptop|x-kom|morele|media expert)/, "elektronika"],
    [/(dom|ogród|ogrod|meble|home|ikea|leroy)/, "dom-ogrod"],
    [/(uroda|beauty|kosmet|makija|perfum|sephora|droger)/, "zdrowie-uroda"],
    [/(zdrow|apteka|pharma|medyc|fitness club)/, "zdrowie-uroda"],
    [/(sport|fitness|rower|biegan|decathlon|gym)/, "sport-hobby"],
    [/(hobby|gry plansz|modelar)/, "sport-hobby"],
    [/(rozrywk|streaming|disney|netflix|spotify|hbo|kinoman)/, "rozrywka"],
    [/(turyst|travel|hotel|wakac|lot|booking|trip)/, "turystyka"],
    [/(jedzen|food|pizz|restaur|gastro|dostaw|pyszne|glovo|wolt)/, "jedzenie"],
    [/(dziec|dzieci|kids|bobas|zabawk)/, "dla-dzieci"],
    [/(motoryz|auto\b|samoch|olej|opon|części sam)/, "motoryzacja"],
    [/(zwierz|pet|karma dla|zooplus)/, "zwierzeta"],
    [/(prezent|gadżet|gift)/, "prezenty"],
    [/(ubezpiecz|finans|kredyt|bank|pożyczk)/, "finanse"],
    [/(biuro|papier|toner|drukark)/, "biuro"],
    [/(alkohol|wino|piwo|whisky|wódka)/, "alkohole"],
    [/(erot|adult|sex shop)/, "erotyka"],
    [/(usług|service|hosting|saas|software)/, "uslugi"],
  ];
  for (const [re, slug] of rules) {
    if (re.test(blob)) return slug;
  }
  return "inne";
}

export function resolveCashbackCategorySlug(
  storeName: string,
  networkCategory?: string | null,
): string {
  if (networkCategory && String(networkCategory).trim()) {
    const normalized = normalizeCashbackCategorySlug(networkCategory);
    if (normalized !== "inne" || SLUG_SET.has(slugifyToken(networkCategory))) {
      return normalized;
    }
  }
  return guessCashbackCategorySlug(storeName, networkCategory);
}