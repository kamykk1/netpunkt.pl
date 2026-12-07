import { getSupabaseUrl, getAnonKey, initSupabase } from '@/lib/supabase';
import { supabaseFunctionHeaders } from '@/lib/functionHeaders';
import { fetchFinancialCatalogFromDb } from '@/lib/financialCatalogClient';

function apiBase() {
  return (getSupabaseUrl() || import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
}

async function withDbCatalogFallback(result) {
  if (result.categories?.length) return result;
  const fromDb = await fetchFinancialCatalogFromDb();
  if (!fromDb.categories?.length) return result;
  return {
    ...result,
    categories: fromDb.categories.map((c) => ({
      ...c,
      products: (c.products || []).map((p) => ({
        ...p,
        lead_url: p.lead_url || p.tracking_url,
      })),
    })),
    error: null,
    usedClientCatalog: true,
    diagnostics: { ...(result.diagnostics || {}), usedClientCatalog: true },
  };
}

async function parseOfferResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      categories: [],
      error: data?.error || `Błąd HTTP ${res.status}`,
      diagnostics: data?.diagnostics || null,
    };
  }
  return {
    categories: data?.categories ?? [],
    diagnostics: data?.diagnostics ?? null,
    error: null,
  };
}

/** Publiczny feed (goście i zapas dla zalogowanych). */
export async function fetchPublicFinancialOffers() {
  await initSupabase();
  const base = apiBase();
  if (!base) {
    return withDbCatalogFallback({
      categories: [],
      error: 'Brak adresu API — uzupełnij NETPUNKT_SUPABASE_URL w Publish Settings.',
      diagnostics: null,
    });
  }
  if (!getAnonKey()) {
    return withDbCatalogFallback({
      categories: [],
      error: 'Brak klucza API — uzupełnij NETPUNKT_ANON_KEY w Publish Settings.',
      diagnostics: null,
    });
  }
  try {
    const res = await fetch(`${base}/functions/v1/public-financial-offers`, {
      method: 'GET',
      headers: supabaseFunctionHeaders(),
    });
    const parsed = await parseOfferResponse(res);
    if (parsed.categories?.length) return parsed;
    return withDbCatalogFallback(parsed);
  } catch {
    return withDbCatalogFallback({
      categories: [],
      error: 'Nie udało się połączyć z API ofert.',
      diagnostics: null,
    });
  }
}

export async function fetchProxySpProducts(session) {
  const base = apiBase();
  if (!base || !session?.access_token) {
    return { categories: [], error: null, diagnostics: null };
  }
  const res = await fetch(`${base}/functions/v1/proxy-sp-products?action=products`, {
    headers: supabaseFunctionHeaders(session.access_token),
  });
  return parseOfferResponse(res);
}

export async function fetchProxyTdProducts(session) {
  const base = apiBase();
  if (!base || !session?.access_token) {
    return { categories: [], error: null, diagnostics: null };
  }
  const res = await fetch(`${base}/functions/v1/proxy-td-products?action=products`, {
    headers: supabaseFunctionHeaders(session.access_token),
  });
  const parsed = await parseOfferResponse(res);
  if (parsed.categories?.length) {
    parsed.categories = parsed.categories.map((c) => ({
      ...c,
      products: (c.products || []).map((p) => ({ ...p, lead_url: p.lead_url || p.tracking_url })),
    }));
  }
  return parsed;
}

export async function fetchProxyClProducts(session) {
  const base = apiBase();
  if (!base || !session?.access_token) {
    return { categories: [], error: null, diagnostics: null };
  }
  const res = await fetch(`${base}/functions/v1/proxy-comperialead?action=products`, {
    headers: supabaseFunctionHeaders(session.access_token),
  });
  return parseOfferResponse(res);
}

/** Zalogowany: proxy SP/TD/CL, przy pustym wyniku — publiczny feed (te same oferty co dla gościa). */
export async function fetchFinancialOffersForUser(session, { spEnabled, tdEnabled, clEnabled }) {
  await initSupabase();
  const tasks = [];
  if (spEnabled) tasks.push(fetchProxySpProducts(session));
  else tasks.push(Promise.resolve({ categories: [], error: null }));
  if (tdEnabled) tasks.push(fetchProxyTdProducts(session));
  else tasks.push(Promise.resolve({ categories: [], error: null }));
  if (clEnabled) tasks.push(fetchProxyClProducts(session));
  else tasks.push(Promise.resolve({ categories: [], error: null }));

  const [sp, td, cl] = await Promise.all(tasks);
  const categories = [...(sp.categories || []), ...(td.categories || []), ...(cl.categories || [])];
  const errors = [sp.error, td.error, cl.error].filter(Boolean);

  if (categories.length === 0) {
    const pub = await fetchPublicFinancialOffers();
    if (pub.categories?.length) {
      return {
        categories: pub.categories.map((c) => ({
          ...c,
          products: (c.products || []).map((p) => ({ ...p, lead_url: p.lead_url || p.tracking_url })),
        })),
        error: pub.diagnostics?.usedCatalogFallback ? null : errors[0] || pub.error || null,
        diagnostics: pub.diagnostics,
        usedPublicFallback: true,
      };
    }
    const hint =
      pub.diagnostics?.usedCatalogFallback
        ? null
        : pub.diagnostics?.clFeedConfigured === false && pub.diagnostics?.spCategoriesWithKeys === 0
          ? 'Uzupełnij klucze SystemPartnerski, feed ComperiaLead lub włącz programy partnerskie w panelu.'
          : 'Brak ofert z API — wyświetlono katalog partnerski lub skonfiguruj integracje w ustawieniach.';
    const empty = {
      categories: [],
      error: pub.error || errors[0] || hint || 'Brak ofert do wyświetlenia.',
      diagnostics: pub.diagnostics,
      usedPublicFallback: true,
    };
    const withCatalog = await withDbCatalogFallback(empty);
    if (withCatalog.categories?.length) return withCatalog;
    return empty;
  }

  if (errors[0] && categories.length > 0) {
    return { categories, error: null, diagnostics: sp.diagnostics || td.diagnostics, usedPublicFallback: false };
  }

  return { categories, error: errors[0] || null, diagnostics: sp.diagnostics || td.diagnostics, usedPublicFallback: false };
}