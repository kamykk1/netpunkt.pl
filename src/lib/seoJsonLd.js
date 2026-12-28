/** Stałe i gotowe grafy JSON-LD (Faza C roadmapy). */

export const SITE_ORIGIN = 'https://netpunkt.pl';

function breadcrumb(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.item,
    })),
  };
}

export function gamesPageJsonLd() {
  return [
    breadcrumb([
      { name: 'netPunkt', item: `${SITE_ORIGIN}/` },
      { name: 'Strefa gier', item: `${SITE_ORIGIN}/Games` },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Strefa gier netPunkt',
      url: `${SITE_ORIGIN}/Games`,
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      inLanguage: 'pl',
      description:
        'Gry online multiplayer i solo: szachy, literaki, gry karciane, mahjong i inne — ranking i netPunkt.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'PLN',
      },
    },
  ];
}

/** @param {{ key: string, rules: { title: string, summary: string } }} game */
export function gamePublicLandingJsonLd(game) {
  const url = `${SITE_ORIGIN}/Gra/${game.key}`;
  const title = game.rules.title;
  return [
    breadcrumb([
      { name: 'netPunkt', item: `${SITE_ORIGIN}/` },
      { name: 'Zasady gier', item: `${SITE_ORIGIN}/GameRulesHub` },
      { name: title, item: url },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: `${title} online — netPunkt`,
      url,
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      inLanguage: 'pl',
      description: game.rules.summary,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'PLN' },
    },
  ];
}

export function gameRulesHubJsonLd() {
  return [
    breadcrumb([
      { name: 'netPunkt', item: `${SITE_ORIGIN}/` },
      { name: 'Zasady gier', item: `${SITE_ORIGIN}/GameRulesHub` },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Zasady gier online — netpunkt.pl',
      url: `${SITE_ORIGIN}/GameRulesHub`,
      inLanguage: 'pl',
      isPartOf: {
        '@type': 'WebSite',
        name: 'netPunkt',
        url: SITE_ORIGIN,
      },
    },
  ];
}