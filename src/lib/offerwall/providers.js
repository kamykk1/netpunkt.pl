/** Katalog programów offerwall — etykiety i domyślne szablony URL (bez sekretów). */

export const OFFERWALL_PROVIDERS = [
  {
    id: 'cpx_research',
    label: 'CPX Research',
    description: 'Ankiety i szybkie ankiety CPA.',
    defaultWidgetUrl:
      'https://offers.cpx-research.com/index.php?app_id={publisher_id}&ext_user_id={user_id}',
    defaultDisplayMode: 'iframe',
    postbackHint: 'subid / user_id = UUID użytkownika NetPunkt',
  },
  {
    id: 'offertoro',
    label: 'OfferToro',
    description: 'Aplikacje, gry i rejestracje.',
    defaultWidgetUrl: 'https://www.offertoro.com/ifr/show/{publisher_id}/{user_id}',
    defaultDisplayMode: 'iframe',
    postbackHint: 'subid, uid',
  },
  {
    id: 'ayet_studios',
    label: 'Ayet Studios',
    description: 'Offerwall mobilny i desktop.',
    defaultWidgetUrl:
      'https://offerwall.ayet.io/offers?adSlot={publisher_id}&externalIdentifier={user_id}',
    defaultDisplayMode: 'iframe',
    postbackHint: 'externalIdentifier / subid',
  },
  {
    id: 'lootably',
    label: 'Lootably',
    description: 'Gry i instalacje z nagrodami.',
    defaultWidgetUrl: 'https://wall.lootably.com/?placementID={publisher_id}&sid={user_id}',
    defaultDisplayMode: 'new_tab',
    postbackHint: 'sid = user_id',
  },
  {
    id: 'bitlabs',
    label: 'BitLabs',
    description: 'Ankiety BitLabs (token = publisher_id w panelu).',
    defaultWidgetUrl: 'https://web.bitlabs.ai/?token={publisher_id}&uid={user_id}',
    defaultDisplayMode: 'iframe',
    postbackHint: 'uid',
  },
  {
    id: 'theoremreach',
    label: 'TheoremReach',
    description: 'Ankiety — api_key w polu Publisher ID.',
    defaultWidgetUrl:
      'https://theoremreach.com/respondents_entry/direct?api_key={publisher_id}&user_id={user_id}',
    defaultDisplayMode: 'iframe',
    postbackHint: 'user_id',
  },
  {
    id: 'custom',
    label: 'Własny program',
    description: 'Dowolny URL z placeholderami {publisher_id}, {user_id}, {referral_code}.',
    defaultWidgetUrl: '',
    defaultDisplayMode: 'new_tab',
    postbackHint: 'zgodnie z umową z partnerem',
  },
  {
    id: 'catalog_only',
    label: 'Tylko katalog ofert',
    description: 'Bez zewnętrznego walla — ręczne oferty w NetPunkt.',
    defaultWidgetUrl: '',
    defaultDisplayMode: 'catalog_only',
    postbackHint: 'postback + oferty w panelu',
  },
];

export function getProviderMeta(providerId) {
  return OFFERWALL_PROVIDERS.find((p) => p.id === providerId) || OFFERWALL_PROVIDERS.find((p) => p.id === 'custom');
}

export const DISPLAY_MODES = [
  { id: 'new_tab', label: 'Nowa karta' },
  { id: 'iframe', label: 'Wbudowany wall (iframe)' },
  { id: 'catalog_only', label: 'Tylko katalog ofert' },
];