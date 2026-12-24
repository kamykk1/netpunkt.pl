import { supabase } from '@/lib/supabase';

const VISITOR_KEY = 'np_site_visitor_id';

function getVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return 'anonymous';
  }
}

/** Rejestruje wizytę strony (anon + zalogowani). */
export function recordSiteVisit(pathname) {
  const path = pathname || '/';
  const visitorHash = getVisitorId();
  supabase
    .rpc('record_site_visit', { p_path: path, p_visitor_hash: visitorHash })
    .then(() => {})
    .catch(() => {});
}