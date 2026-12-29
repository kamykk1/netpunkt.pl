/**
 * Katalog sieci afiliacyjnych — jedna lista dla panelu synchronizacji i strony publicznej.
 */

export const AFFILIATE_NETWORKS = [
  {
    id: 'admitad',
    label: 'Admitad',
    description: 'Programy CPA/CPL, kupony i linki śledzone.',
    cashbackToggleKey: 'cashback_sync_admitad',
    shopUses: true,
    credentialKeys: ['admitad_client_id', 'admitad_client_secret'],
    programIdsKey: 'cashback_sync_program_ids_admitad',
    implemented: true,
  },
  {
    id: 'mylead',
    label: 'MyLead',
    description: 'Kampanie mylead.global — oferty i linki partnerskie.',
    cashbackToggleKey: 'cashback_sync_mylead',
    shopUses: true,
    credentialKeys: ['mylead_api_key'],
    programIdsKey: 'cashback_sync_program_ids_mylead',
    implemented: true,
  },
  {
    id: 'tradedoubler',
    label: 'TradeDoubler',
    description: 'Feeds programów i vouchery rabatowe.',
    cashbackToggleKey: 'cashback_sync_tradedoubler',
    shopToggleKey: 'affiliate_sync_tradedoubler',
    shopUses: true,
    credentialKeys: ['tradedoubler_api_token', 'tradedoubler_vouchers_token', 'tradedoubler_site_id'],
    programIdsKey: 'cashback_sync_program_ids_tradedoubler',
    implemented: true,
  },
  {
    id: 'awin',
    label: 'Awin',
    description: 'Programy publisherskie (dawniej Affiliate Window).',
    cashbackToggleKey: 'cashback_sync_awin',
    shopUses: false,
    credentialKeys: ['awin_api_token', 'awin_publisher_id'],
    programIdsKey: 'cashback_sync_program_ids_awin',
    implemented: true,
  },
  {
    id: 'webepartners',
    label: 'webepartners.pl',
    description: 'Sieć webepartners.pl — API v3 (api2.webepartners.pl), programy, kody i linki (Basic: e-mail konta + klucz API).',
    cashbackToggleKey: 'cashback_sync_webepartners',
    shopUses: false,
    credentialKeys: ['webepartners_api_email', 'webepartners_api_key'],
    programIdsKey: 'cashback_sync_program_ids_webepartners',
    implemented: true,
  },
];

export function networkLabel(id) {
  return AFFILIATE_NETWORKS.find((n) => n.id === id)?.label ?? id;
}

/** Publiczny skrót na stronie oferty: „ID - ” + 2 pierwsze litery nazwy sieci (np. ID - AD). */
export function formatCashbackNetworkLine(networkId) {
  if (!networkId) return '';
  const id = String(networkId).trim();
  const label = networkLabel(id);
  const letters = label.replace(/[^a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, '');
  const two = (letters.slice(0, 2) || id.slice(0, 2)).toUpperCase();
  return `ID - ${two}`;
}