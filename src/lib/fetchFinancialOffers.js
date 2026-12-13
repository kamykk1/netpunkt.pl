import { getAnonKey, initSupabase } from '@/lib/supabase';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';
import { fetchFinancialCatalogFromDb } from '@/lib/financialCatalogClient';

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
  const { data, parseError } = await readFunctionsJson(res);
  if (parseError || !res.ok) {
    return {
      categories: [],
      error: data?.error || parseError || `Błąd HTTP ${res.status}`,
      diagnostics: data?.diagnostics || null,
    };
  }
  return {
    categories: data?.categories ?? [],
    diagnostics: data?.diagnostics ?? data?.meta ?? null,
    error: null,
  };
}

/** Publiczny feed (goście i zapas dla zalogowanych). */
export async function fetchPublicFinancialOffers() {
  await initSupabase();
  if (!getAnonKey()) {
    return withDbCatalogFallback({
      categories: [],
      error: 'Brak klucza API — uzupełnij NETPUNKT_ANON_KEY w Publish Settings.',
      diagnostics: null,
    });
  }
  try {
    const url = await buildFunctionsUrl('/functions/v1/public-financial-offers');
    const res = await fetch(url, {
      method: 'GET',
      headers: supabaseAuthHeaders(),
    });
    const parsed = await parseOfferResponse(res);
    if (parsed.categories?.length) {
      return { ...parsed, diagnostics: parsed.diagnostics ?? parsed.meta ?? null };
    }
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
  if (!session?.access_token) {
    return { categories: [], error: null, diagnostics: null };
  }
  const url = await buildFunctionsUrl('/functions/v1/proxy-sp-products?action=products');
  const res = await fetch(url, {
    headers: supabaseAuthHeaders(session.access_token),
  });
  return parseOfferResponse(res);
}

export async function fetchProxyTdProducts(session) {
  if (!session?.access_token) {
    return { categories: [], error: null, diagnostics: null };
  }
  const url = await buildFunctionsUrl('/functions/v1/proxy-td-products?action=products');
  const res = await fetch(url, {
    headers: supabaseAuthHeaders(session.access_token),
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
  if (!session?.access_token) {
    return { categories: [], error: null, diagnostics: null };
  }
  const url = await buildFunctionsUrl('/functions/v1/proxy-comperialead?action=products');
  const res = await fetch(url, {
    headers: supabaseAuthHeaders(session.access_token),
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
        error: errors[0] || pub.error || null,
        diagnostics: null,
        usedPublicFallback: true,
      };
    }
    const hint =
      'Uzupełnij klucze SystemPartnerski, feed ComperiaLead lub włącz programy partnerskie w panelu administracyjnym.';
    const empty = {
      categories: [],
      error: pub.error || errors[0] || hint,
      diagnostics: null,
      usedPublicFallback: true,
    };
    const withCatalog = await withDbCatalogFallback(empty);
    if (withCatalog.categories?.length) return withCatalog;
    return empty;
  }

  const diagnostics = sp.diagnostics || td.diagnostics || cl.diagnostics || null;
  const spPartial = sp.diagnostics?.sp_category_status?.some(
    (s) => s.error || s.skipped_no_key,
  );

  if (errors[0] && categories.length > 0) {
    return {
      categories,
      error: null,
      diagnostics,
      spPartialFailures: !!spPartial,
      usedPublicFallback: false,
    };
  }

  return {
    categories,
    error: errors[0] || null,
    diagnostics,
    spPartialFailures: !!spPartial,
    usedPublicFallback: false,
  };
}