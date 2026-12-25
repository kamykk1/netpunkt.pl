import { supabase, getAnonKey, getSupabaseUrl } from '@/lib/supabase';
import { callEdgeFunction } from '@/lib/functionsHttp';

function apiBase() {
  const base = (getSupabaseUrl() || import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  if (!base) throw new Error('Brak adresu API — odśwież stronę lub sprawdź konfigurację VPS.');
  return base;
}

/** Synchronizacja sklepów cashback + kuponów (edge cashback-sync). */
export async function runCashbackNetworkSync() {
  const session = (await supabase.auth.getSession()).data?.session;
  return callEdgeFunction('/functions/v1/cashback-sync', {
    method: 'GET',
    token: session?.access_token,
  });
}

/** Import ofert do sklepu partnerskiego (edge proxy-affiliate-products). */
export async function runAffiliateShopSync() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Brak sesji — zaloguj się ponownie.');
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
    apikey: getAnonKey(),
  };
  const res = await fetch(`${apiBase()}/functions/v1/proxy-affiliate-products?action=sync`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'sync' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 403) throw new Error('Brak uprawnień moderatora — import wymaga roli moderatora.');
    if (res.status === 401) throw new Error('Sesja wygasła — zaloguj się ponownie.');
    throw new Error(data.error || data.hint || `Synchronizacja sklepu HTTP ${res.status}`);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

/** Cashback, potem sklep partnerski — jeden przycisk w panelu. */
export async function runUnifiedAffiliateSync({ includeCashback = true, includeShop = true } = {}) {
  const report = { cashback: null, shop: null, startedAt: new Date().toISOString() };
  if (includeCashback) {
    report.cashback = await runCashbackNetworkSync();
  }
  if (includeShop) {
    report.shop = await runAffiliateShopSync();
  }
  report.finishedAt = new Date().toISOString();
  return report;
}