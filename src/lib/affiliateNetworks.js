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
    label: 'WebPartners',
    description: 'Integracja API w przygotowaniu — ręczny import sklepów w panelu cashback.',
    cashbackToggleKey: 'cashback_sync_webepartners',
    shopToggleKey: 'affiliate_sync_webepartners',
    shopUses: false,
    credentialKeys: ['webepartners_api_key'],
    programIdsKey: 'cashback_sync_program_ids_webepartners',
    implemented: false,
  },
  {
    id: 'afin',
    label: 'Afin',
    description: 'Sieć partnerska — integracja w przygotowaniu.',
    cashbackToggleKey: 'cashback_sync_afin',
    shopToggleKey: 'affiliate_sync_afin',
    shopUses: false,
    credentialKeys: ['afin_api_key'],
    programIdsKey: 'cashback_sync_program_ids_afin',
    implemented: false,
  },
];

export function networkLabel(id) {
  return AFFILIATE_NETWORKS.find((n) => n.id === id)?.label ?? id;
}