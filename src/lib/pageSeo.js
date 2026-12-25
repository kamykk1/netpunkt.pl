/**
 * Tytuły i opisy pod trasy SPA (SEO + udostępnianie linków).
 */

const SITE = 'netpunkt.pl';

export const PAGE_META = {
  LandingPage: {
    title: `${SITE} — zarabiaj punkty, graj i korzystaj z nagród`,
    description:
      'Oglądaj reklamy, graj w gry, polecaj znajomych i wymieniaj punkty na nagrody. Program lojalnościowy netpunkt.pl.',
  },
  Dashboard: {
    title: `Panel — ${SITE}`,
    description: 'Twój panel użytkownika: saldo netPunkt, misje i szybki dostęp do gier oraz sklepu.',
  },
  Games: {
    title: `Gry online — ${SITE}`,
    description: 'Gry wieloosobowe i solo: szachy, warcaby, karty i inne. Stawiaj punkty i rywalizuj z graczami.',
  },
  FinancialCenter: {
    title: `Centrum finansowe — porównywarka ofert | ${SITE}`,
    description:
      'Porównaj kredyty, konta, lokaty i ubezpieczenia. Oferty partnerskie z punktami za wniosek.',
  },
  Cashback: {
    title: `Cashback — zwrot netPunkt za zakupy | ${SITE}`,
    description: 'Zbieraj punkty za zakupy u partnerów z programem cashback.',
  },
  CashbackStore: {
    title: `Sklep cashback — ${SITE}`,
    description: 'Sklepy partnerskie z cashbackiem — kliknij i odbierz punkty po zakupie.',
  },
  Shop: {
    title: `Sklep netPunktów — ${SITE}`,
    description: 'Wymieniaj punkty na boosty, vouchery i przedmioty w sklepie netPunkt.',
  },
  RewardsCatalog: {
    title: `Katalog nagród i ofert partnerskich | ${SITE}`,
    description: 'Nagrody, vouchery i oferty AliExpress oraz Allegro za punkty.',
  },
  PartnerShop: {
    title: `Sklep partnerski — AliExpress, Allegro | ${SITE}`,
    description: 'Oferty partnerskie za punkty z konta netPunkt — AliExpress i Allegro.',
  },
  Tournaments: {
    title: `Turnieje — ${SITE}`,
    description: 'Turnieje gier z pulą nagród. Dołącz do rywalizacji i wygrywaj punkty.',
  },
  Contests: {
    title: `Konkursy — ${SITE}`,
    description: 'Konkursy z losowaniem nagród. Zbieraj losy i śledź wyniki.',
  },
  Ranking: {
    title: `Ranking graczy — ${SITE}`,
    description: 'Ranking netPunkt i osiągnięć społeczności netPunkt.',
  },
  Referrals: {
    title: `Polecenia — ${SITE}`,
    description: 'Zaproś znajomych i odbieraj bonus punktowy za aktywność poleconych.',
  },
  Contact: {
    title: `Kontakt — ${SITE}`,
    description: 'Skontaktuj się z zespołem netpunkt.pl — pytania o konto, punkty i współpracę.',
  },
  Offerwall: {
    title: `Oferty CPA — ${SITE}`,
    description: 'Dodatkowe oferty za punkty — wykonuj zadania i odbieraj nagrody.',
  },
  Login: {
    title: `Logowanie — ${SITE}`,
    description: 'Zaloguj się do konta netpunkt.pl.',
  },
  About: {
    title: `O nas — ${SITE}`,
    description: 'Kim jesteśmy, jak działa program punktowy, gry i przejrzysty model reklam oraz afiliacji.',
  },
  PrivacyPolicy: {
    title: `Polityka prywatności — ${SITE}`,
    description: 'RODO, cookies, reklamy Google i partnerzy — jak przetwarzamy dane na netpunkt.pl.',
  },
  TermsOfService: {
    title: `Regulamin — ${SITE}`,
    description: 'Warunki korzystania z konta, netPunkt, gier i ofert partnerskich.',
  },
  GameRulesHub: {
    title: `Zasady gier — ${SITE}`,
    description: 'Instrukcje gier solo i multiplayer dostępnych po rejestracji.',
  },
};

function setMeta(nameOrProp, content, isProperty = false) {
  if (!content) return;
  const attr = isProperty ? 'property' : 'name';
  const selector = `meta[${attr}="${nameOrProp}"]`;
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, nameOrProp);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/** Ustawia title i meta description / Open Graph dla nazwy strony z pages.config. */
export function applyPageSeo(pageName) {
  const meta = pageName ? PAGE_META[pageName] : null;
  const title = meta?.title ?? SITE;
  const description = meta?.description ?? PAGE_META.LandingPage.description;
  document.title = title;
  setMeta('description', description);
  setMeta('og:title', title, true);
  setMeta('og:description', description, true);
  setMeta('og:site_name', SITE, true);
}