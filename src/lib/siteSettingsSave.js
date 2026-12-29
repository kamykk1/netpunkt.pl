import { supabase } from '@/lib/supabase';

const SP_SETTING_KEYS = [
  'sp_enabled',
  'sp_publisher_domain',
  'sp_auto_sync_enabled',
  'sp_api_key_kredyt_gotowkowy',
  'sp_api_key_kredyt_konsolidacyjny',
  'sp_api_key_konto_osobiste',
  'sp_api_key_konto_firmowe',
  'sp_api_key_konto_oszczednosciowe',
  'sp_api_key_lokata',
  'sp_api_key_kredyt_hipoteczny',
  'sp_api_key_stats',
  'sp_api_token',
  'sp_points_kredyt_gotowkowy',
  'sp_points_kredyt_konsolidacyjny',
  'sp_points_konto_osobiste',
  'sp_points_konto_firmowe',
  'sp_points_konto_oszczednosciowe',
  'sp_points_lokata',
  'sp_points_kredyt_hipoteczny',
];

export { SP_SETTING_KEYS };

const CL_SETTING_KEYS = [
  'cl_enabled',
  'cl_data_source',
  'cl_api_base_url',
  'cl_publisher_domain',
  'cl_api_token',
  'cl_api_key_kredyt_gotowkowy',
  'cl_api_key_kredyt_konsolidacyjny',
  'cl_api_key_konto_osobiste',
  'cl_api_key_konto_firmowe',
  'cl_api_key_konto_oszczednosciowe',
  'cl_api_key_lokata',
  'cl_api_key_kredyt_hipoteczny',
  'cl_display_name',
  'cl_referral_param',
  'cl_xml_feed_url',
];

export { CL_SETTING_KEYS };

/** Klucze sekcji AliExpress / Admitad / MyLead w panelu administracyjnym. */
export const AFFILIATE_SETTING_KEYS = [
  'affiliate_active_network',
  'affiliate_sync_enabled',
  'affiliate_auto_import_enabled',
  'affiliate_default_points_price',
  'affiliate_default_commission_percent',
  'admitad_client_id',
  'admitad_client_secret',
  'admitad_scope',
  'admitad_aliexpress_campaign_id',
  'admitad_allegro_campaign_id',
  'affiliate_sync_tradedoubler',
  'mylead_api_key',
  'mylead_campaign_id',
  'mylead_allegro_campaign_id',
  'affiliate_postback_secret',
  'affiliate_postback_secret_admitad',
  'affiliate_postback_secret_mylead',
  'affiliate_translate_to_pl',
  'partner_shop_title',
  'partner_shop_aliexpress_enabled',
  'partner_shop_allegro_enabled',
];

/** Pola ładowane wyłącznie przez admin_get_site_settings (pomijane w liście dla członków). */
export const AFFILIATE_SECRET_KEYS = [
  'admitad_client_id',
  'admitad_client_secret',
  'admitad_aliexpress_campaign_id',
  'admitad_allegro_campaign_id',
  'admitad_scope',
  'mylead_api_key',
  'mylead_campaign_id',
  'mylead_allegro_campaign_id',
  'affiliate_postback_secret',
  'affiliate_postback_secret_admitad',
  'affiliate_postback_secret_mylead',
  'webepartners_api_email',
  'webepartners_api_key',
  'afin_api_key',
];

/** Klucze SP ładowane tylko przez admin_get_site_settings (nie z publicznej listy). */
export const SP_SECRET_KEYS = SP_SETTING_KEYS.filter((k) =>
  /api_key|stats|sp_api_token/i.test(k),
);

export const CL_SECRET_KEYS = CL_SETTING_KEYS.filter((k) =>
  /api_key|api_token|xml_feed/i.test(k),
);

/** Sekrety TradeDoubler w panelu Ustawienia (finanse). */
export const TD_SECRET_KEYS = ['td_api_token', 'td_postback_secret'];

/** Inne pola wrażliwe w formularzu ustawień (feed CL, M2M). */
export const OTHER_FORM_SECRET_KEYS = [
  ...TD_SECRET_KEYS,
  'cl_xml_feed_url',
  'm2m_api_key',
  'm2m_api_login',
  'm2m_api_password',
];

/** Przy scalaniu DEFAULT_SETTINGS — nigdy nie nadpisuj tymi wartościami pól z RPC. */
export const SETTINGS_FORM_PROTECTED_KEYS = [
  ...AFFILIATE_SECRET_KEYS,
  ...SP_SECRET_KEYS,
  ...CL_SECRET_KEYS,
  ...OTHER_FORM_SECRET_KEYS,
];

const PROTECTED_KEY_SET = new Set(SETTINGS_FORM_PROTECTED_KEYS);

/** Kategoria site_settings dla huba synchronizacji / cashback engine. */
export function categoryForAffiliateHubSetting(key) {
  if (
    key.startsWith('webepartners_')
    || key.startsWith('afin_')
    || key.startsWith('affiliate_')
    || key.startsWith('admitad_')
  ) {
    return 'affiliate';
  }
  return 'cashback';
}

/** Po zapisie pojedynczego pola — odśwież wiersz w cache react-query (bez migania pustego pola). */
export function patchSiteSettingsQueryRow(rows, key, value) {
  const filtered = (rows ?? []).filter((s) => s.setting_key !== key);
  return [...filtered, { setting_key: key, setting_value: value ?? '' }];
}

/** Nie nadpisuj sekretów pustym stringiem przy zapisie całego formularza. */
export function shouldSkipEmptySecretSave(key, value) {
  if (value !== '' && value != null) return false;
  if (/_api_email$/i.test(key)) return false;
  if (PROTECTED_KEY_SET.has(key)) return true;
  return /api_key|api_token|client_secret|client_id|_password|postback_secret|private_key|campaign_id/i.test(
    key,
  );
}

export async function upsertSiteSetting(key, value, category = 'admin') {
  const { error } = await supabase.rpc('admin_upsert_site_setting', {
    p_key: key,
    p_value: value == null ? '' : String(value),
    p_category: category,
  });
  if (error) throw error;
}

export async function saveSiteSettingsMap(entries, getCategoryForKey) {
  for (const [key, value] of Object.entries(entries)) {
    if (shouldSkipEmptySecretSave(key, String(value ?? ''))) continue;
    await upsertSiteSetting(key, value, getCategoryForKey(key));
  }
}

export function pickSiteSettingsSlice(formData, keys) {
  const slice = {};
  for (const key of keys) {
    if (formData[key] !== undefined) slice[key] = formData[key];
  }
  return slice;
}

/** Po zapisie: jeden sp_api_token wypełnia puste klucze per kategoria. */
export function applySpTokenFallbackToSlice(slice, formData) {
  const master = String(formData?.sp_api_token ?? slice.sp_api_token ?? '').trim();
  if (!master) return slice;
  const out = { ...slice };
  for (const key of SP_SETTING_KEYS) {
    if (!key.startsWith('sp_api_key_')) continue;
    const v = String(out[key] ?? formData?.[key] ?? '').trim();
    if (!v) out[key] = master;
  }
  return out;
}

/** Po zapisie: jeden cl_api_token wypełnia puste klucze per kategoria. */
export function applyClTokenFallbackToSlice(slice, formData) {
  const master = String(formData?.cl_api_token ?? slice.cl_api_token ?? '').trim();
  if (!master) return slice;
  const out = { ...slice };
  for (const key of CL_SETTING_KEYS) {
    if (!key.startsWith('cl_api_key_')) continue;
    const v = String(out[key] ?? formData?.[key] ?? '').trim();
    if (!v) out[key] = master;
  }
  return out;
}

export async function loadAdminSiteSettings(keys) {
  const { data, error } = await supabase.rpc('admin_get_site_settings', { p_keys: keys });
  if (error) throw error;
  const map = {};
  for (const row of data ?? []) {
    map[row.setting_key] = row.setting_value ?? '';
  }
  return map;
}