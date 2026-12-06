import { supabase } from '@/lib/supabase';

/** Nie nadpisuj sekretów pustym stringiem przy zapisie całego formularza. */
export function shouldSkipEmptySecretSave(key, value) {
  if (value !== '' && value != null) return false;
  return /api_key|api_token|client_secret|client_id|_password|postback_secret|private_key/i.test(key);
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

export async function loadAdminSiteSettings(keys) {
  const { data, error } = await supabase.rpc('admin_get_site_settings', { p_keys: keys });
  if (error) throw error;
  const map = {};
  for (const row of data ?? []) {
    map[row.setting_key] = row.setting_value ?? '';
  }
  return map;
}