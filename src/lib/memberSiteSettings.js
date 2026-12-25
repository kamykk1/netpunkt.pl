import { supabase } from '@/lib/supabase';

/** Kolumny widoczne w UI — bez gwiazdki select('*'); wiersze ogranicza RLS (biała lista kluczy). */
const MEMBER_SITE_SETTINGS_COLUMNS =
  'id, setting_key, setting_value, setting_type, category, description';

/** Ustawienia dla zalogowanych (Layout, gry, sekcje) — tylko dozwolone klucze po stronie bazy. */
export async function listMemberSiteSettings() {
  const { data, error } = await supabase
    .from('site_settings')
    .select(MEMBER_SITE_SETTINGS_COLUMNS)
    .order('setting_key', { ascending: true });
  if (error) throw error;
  return data ?? [];
}