/**
 * Wspólna logika API SystemPartnerski (7 kategorii × getdata).
 * Fallback sp_api_token, timeout, cache odpowiedzi surowych (bez subid).
 */

import { sanitizeExternalUrl } from "./safeUrl.ts";

export const SP_API_BASE = "https://api.systempartnerski.pl";
export const DEFAULT_SP_PUBLISHER_DOMAIN = "https://kamykk1.produktyfinansowe.pl";
export const SP_FETCH_TIMEOUT_MS = 22_000;
export const SP_CATEGORY_CACHE_MS = 50_000;

export type SpCategoryDef = {
  key: string;
  label: string;
  action: string;
  icon: string;
  settingKey: string;
};

export const SP_PRODUCT_CATEGORIES: SpCategoryDef[] = [
  { key: "kredyt_gotowkowy", label: "Kredyty gotówkowe", action: "loan", icon: "Landmark", settingKey: "sp_api_key_kredyt_gotowkowy" },
  { key: "kredyt_konsolidacyjny", label: "Kredyty konsolidacyjne", action: "loan", icon: "Landmark", settingKey: "sp_api_key_kredyt_konsolidacyjny" },
  { key: "konto_osobiste", label: "Konta osobiste", action: "account", icon: "PiggyBank", settingKey: "sp_api_key_konto_osobiste" },
  { key: "konto_firmowe", label: "Konta firmowe", action: "account", icon: "PiggyBank", settingKey: "sp_api_key_konto_firmowe" },
  { key: "konto_oszczednosciowe", label: "Konta oszczędnościowe", action: "investment", icon: "TrendingUp", settingKey: "sp_api_key_konto_oszczednosciowe" },
  { key: "lokata", label: "Lokaty", action: "investment", icon: "TrendingUp", settingKey: "sp_api_key_lokata" },
  { key: "kredyt_hipoteczny", label: "Kredyty hipoteczne", action: "mortgage", icon: "Home", settingKey: "sp_api_key_kredyt_hipoteczny" },
];

const categoryCache = new Map<string, { at: number; raw: any[] }>();

function cacheKey(categoryKey: string, apiKey: string): string {
  return `${categoryKey}:${apiKey.length}:${apiKey.slice(0, 6)}:${apiKey.slice(-4)}`;
}

export function cleanSpHtml(text: unknown): string | null {
  if (text == null) return null;
  let s = String(text);
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<ul>\s*<\/ul>/gi, "");
  s = s.replace(/<li>\s*<\/li>/gi, "");
  s = s.replace(/<li>(\s*)<ul>/gi, "<li>").replace(/<\/ul>(\s*)<\/li>/gi, "</li>");
  s = s.replace(/<sup[^>]*>(.*?)<\/sup>/gi, (_, t) => `^(${t})`);
  s = s.replace(/<li[^>]*>/gi, "\n• ");
  s = s.replace(/<[^>]+>/g, "");
  s = s.replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  s = s.split("\n").map((line) => line.replace(/\s{2,}/g, " ").trim()).join("\n");
  s = s.replace(/\n{3,}/g, "\n\n").trim();
  return s || null;
}

export function buildSpLeadUrl(
  p: { lead_url?: unknown },
  publisherDomain: string,
  subid?: string,
): string | null {
  if (!p.lead_url) return null;
  let leadPath = String(p.lead_url);
  let domain = publisherDomain || DEFAULT_SP_PUBLISHER_DOMAIN;
  if (!domain.startsWith("http://") && !domain.startsWith("https://")) {
    domain = `https://${domain}`;
  }
  domain = domain.replace(/\/$/, "");

  let full: string;
  if (leadPath.startsWith("http://") || leadPath.startsWith("https://")) {
    full = leadPath;
  } else {
    if (!leadPath.startsWith("/")) leadPath = "/" + leadPath;
    full = `${domain}${leadPath}`;
  }
  const safe = sanitizeExternalUrl(full);
  if (!safe) return null;
  if (!subid) return safe;
  const sep = safe.includes("?") ? "&" : "?";
  return `${safe}${sep}subid=${encodeURIComponent(subid)}`;
}

export function resolveSpCategoryApiKey(
  getSetting: (key: string, def?: string) => string,
  settingKey: string,
  masterToken: string,
): string {
  const per = getSetting(settingKey, "").trim();
  if (per) return per;
  return masterToken.trim();
}

export function countSpDedicatedKeys(getSetting: (key: string, def?: string) => string): number {
  return SP_PRODUCT_CATEGORIES.filter((c) => !!getSetting(c.settingKey, "").trim()).length;
}

export function sortSpProducts(products: Record<string, unknown>[]): Record<string, unknown>[] {
  if (products.length <= 1) return products;
  return [...products].sort((a, b) => {
    if (a.is_promoted && !b.is_promoted) return -1;
    if (!a.is_promoted && b.is_promoted) return 1;
    const aAprc = parseFloat(String(a.aprc ?? "999"));
    const bAprc = parseFloat(String(b.aprc ?? "999"));
    if (aAprc !== bAprc) return aAprc - bAprc;
    const aRate = parseFloat(String(a.interest_rate ?? "999"));
    const bRate = parseFloat(String(b.interest_rate ?? "999"));
    return aRate - bRate;
  });
}

export function mapSpProduct(
  p: Record<string, unknown>,
  categoryKey: string,
  publisherDomain: string,
  subid?: string,
  extended = true,
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    product_id: p.product_id,
    product_name: p.product_name,
    bank_name: p.bank_name,
    logo_url: p.logo_url_format || p.logo_url,
    lead_url: buildSpLeadUrl(p, publisherDomain, subid),
    product_type: categoryKey,
    aprc: p.aprc,
    amount_min: p.amount_min,
    amount_max: p.amount_max,
    period_min: p.period_min,
    period_max: p.period_max,
    interest_rate: p.interest_rate,
    bonus: p.bonus,
    bonus_opis: cleanSpHtml(p.bonus_opis),
    management_fee_min: p.management_fee_min,
    management_fee_max: p.management_fee_max,
    representative_example: cleanSpHtml(p.representative_example),
    description: cleanSpHtml(p.description),
    label: p.label,
    is_promoted: p.is_promoted,
  };
  if (!extended) return base;

  return {
    ...base,
    total_amount: p.total_amount,
    first_installment: p.first_installment,
    nominal_interest_rate: p.nominal_interest_rate,
    features: cleanSpHtml(p.features),
    period: p.period,
    amount: p.amount,
    interest: p.interest,
    final_amount: p.final_amount,
    short_label: p.short_label,
    commission: p.commission,
    commission_percent: p.commission_percent,
    opening_fee: p.opening_fee,
    opening_fee_percent: p.opening_fee_percent,
    early_repayment_fee: p.early_repayment_fee,
    insurance_required: p.insurance_required,
    insurance_cost: p.insurance_cost,
    cross_sell_required: p.cross_sell_required,
    cross_sell_description: cleanSpHtml(p.cross_sell_description),
    required_documents: p.required_documents,
    required_income: p.required_income,
    min_age: p.min_age,
    max_age: p.max_age,
    free_period: p.free_period,
    free_period_description: cleanSpHtml(p.free_period_description),
    card_fee: p.card_fee,
    card_fee_description: cleanSpHtml(p.card_fee_description),
    withdrawal_fee: p.withdrawal_fee,
    transfer_fee: p.transfer_fee,
    mobile_banking: p.mobile_banking,
    blip: p.blip,
    additional_features: cleanSpHtml(p.additional_features),
    rating: p.rating,
    rating_count: p.rating_count,
    position: p.position,
    is_best_offer: p.is_best_offer,
  };
}

export type SpCategoryFetchStatus = {
  key: string;
  label: string;
  products: number;
  error?: string;
  http_status?: number;
  from_cache?: boolean;
  skipped_no_key?: boolean;
};

export type SpFetchMeta = {
  sp_master_token_set: boolean;
  sp_keys_dedicated: number;
  sp_categories_requested: number;
  sp_categories_with_products: number;
  sp_category_status: SpCategoryFetchStatus[];
};

async function fetchSpGetdataRaw(
  apiKey: string,
  publisherDomain: string,
  categoryKey: string,
  useCache: boolean,
): Promise<{ raw: any[]; httpStatus: number; error?: string; fromCache?: boolean; timedOut?: boolean }> {
  if (!apiKey) {
    return { raw: [], httpStatus: 0, error: "Brak klucza API" };
  }

  const ck = cacheKey(categoryKey, apiKey);
  const now = Date.now();
  if (useCache) {
    const hit = categoryCache.get(ck);
    if (hit && now - hit.at < SP_CATEGORY_CACHE_MS) {
      return { raw: hit.raw, httpStatus: 200, fromCache: true };
    }
  }

  const url = `${SP_API_BASE}/publishers/financial-products-api/getdata`;
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-Auth-Token": apiKey,
        "Plugin-Domain": publisherDomain,
      },
      signal: AbortSignal.timeout(SP_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error(`SP API ${categoryKey}: HTTP ${res.status}`);
      return { raw: [], httpStatus: res.status, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const raw = Array.isArray(data) ? data : (data.products ? data.products : []);
    if (useCache) {
      categoryCache.set(ck, { at: now, raw });
    }
    return { raw, httpStatus: res.status };
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === "TimeoutError";
    const msg = timedOut ? "Timeout API SystemPartnerski" : String(e);
    console.error(`SP API ${categoryKey}:`, msg);
    return { raw: [], httpStatus: 0, error: msg, timedOut };
  }
}

export async function fetchAllSpProductCategories(opts: {
  getSetting: (key: string, def?: string) => string;
  publisherDomain: string;
  masterToken: string;
  subid?: string;
  categoryKeyFilter?: string;
  useCache?: boolean;
  extendedMap?: boolean;
}): Promise<{
  categoryResults: Array<{ cat: SpCategoryDef; products: Record<string, unknown>[] }>;
  meta: SpFetchMeta;
}> {
  const {
    getSetting,
    publisherDomain,
    masterToken,
    subid,
    categoryKeyFilter,
    useCache = true,
    extendedMap = true,
  } = opts;

  const master = masterToken.trim();
  const categoriesToFetch = categoryKeyFilter
    ? SP_PRODUCT_CATEGORIES.filter((c) => c.key === categoryKeyFilter)
    : SP_PRODUCT_CATEGORIES;

  const settled = await Promise.allSettled(
    categoriesToFetch.map(async (cat) => {
      const apiKey = resolveSpCategoryApiKey(getSetting, cat.settingKey, master);
      if (!apiKey) {
        return {
          cat,
          products: [] as Record<string, unknown>[],
          status: {
            key: cat.key,
            label: cat.label,
            products: 0,
            skipped_no_key: true,
            error: "Brak klucza API (ustaw sp_api_key_* lub sp_api_token)",
          } satisfies SpCategoryFetchStatus,
        };
      }
      const { raw, httpStatus, error, fromCache, timedOut } = await fetchSpGetdataRaw(
        apiKey,
        publisherDomain,
        cat.key,
        useCache,
      );
      const products = sortSpProducts(
        raw.map((p) => mapSpProduct(p, cat.key, publisherDomain, subid, extendedMap)),
      );
      return {
        cat,
        products,
        status: {
          key: cat.key,
          label: cat.label,
          products: products.length,
          error: products.length === 0
            ? (error || timedOut ? (timedOut ? "Timeout" : error) : "Pusta odpowiedź API")
            : undefined,
          http_status: httpStatus || undefined,
          from_cache: fromCache,
        } satisfies SpCategoryFetchStatus,
      };
    }),
  );

  const categoryResults: Array<{ cat: SpCategoryDef; products: Record<string, unknown>[] }> = [];
  const sp_category_status: SpCategoryFetchStatus[] = [];

  for (let i = 0; i < settled.length; i++) {
    const r = settled[i];
    const cat = categoriesToFetch[i];
    if (r.status === "fulfilled") {
      sp_category_status.push(r.value.status);
      if (r.value.products.length > 0) {
        categoryResults.push({ cat: r.value.cat, products: r.value.products });
      }
    } else {
      console.error(`SP fetch ${cat.key} failed:`, r.reason);
      sp_category_status.push({
        key: cat.key,
        label: cat.label,
        products: 0,
        error: String(r.reason),
      });
    }
  }

  const meta: SpFetchMeta = {
    sp_master_token_set: master.length > 0,
    sp_keys_dedicated: countSpDedicatedKeys(getSetting),
    sp_categories_requested: categoriesToFetch.length,
    sp_categories_with_products: categoryResults.length,
    sp_category_status,
  };

  return { categoryResults, meta };
}