/**
 * ComperiaLead — oferty z API finansowego (jak System Partnerski) lub opcjonalnie legacy XML.
 */

const DEFAULT_CL_API_BASE = "https://finapi.comperialead.pl";
const CL_API_PATH = "/publishers/financial-products-api/getdata";
const DEFAULT_PUBLISHER_DOMAIN = "https://kamykk1.produktyfinansowe.pl";

const ALLOWED_FEED_HOSTS = new Set([
  "comperialead.pl",
  "www.comperialead.pl",
  "api.comperialead.pl",
  "finapi.comperialead.pl",
  "www.comperia.pl",
]);

const ALLOWED_API_HOSTS = new Set([
  ...ALLOWED_FEED_HOSTS,
]);

export const CL_PRODUCT_CATEGORIES = [
  { key: "kredyt_gotowkowy", label: "Kredyty gotówkowe", icon: "Landmark", settingKey: "cl_api_key_kredyt_gotowkowy" },
  { key: "kredyt_konsolidacyjny", label: "Kredyty konsolidacyjne", icon: "Landmark", settingKey: "cl_api_key_kredyt_konsolidacyjny" },
  { key: "konto_osobiste", label: "Konta osobiste", icon: "PiggyBank", settingKey: "cl_api_key_konto_osobiste" },
  { key: "konto_firmowe", label: "Konta firmowe", icon: "PiggyBank", settingKey: "cl_api_key_konto_firmowe" },
  { key: "konto_oszczednosciowe", label: "Konta oszczędnościowe", icon: "TrendingUp", settingKey: "cl_api_key_konto_oszczednosciowe" },
  { key: "lokata", label: "Lokaty", icon: "TrendingUp", settingKey: "cl_api_key_lokata" },
  { key: "kredyt_hipoteczny", label: "Kredyty hipoteczne", icon: "Home", settingKey: "cl_api_key_kredyt_hipoteczny" },
];

function isBlockedRedirectHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost")) return true;
  if (host === "127.0.0.1" || host.startsWith("127.")) return true;
  if (host.startsWith("10.") || host.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    return true;
  }
  if (host === "[::1]" || host.includes(":")) return true;
  return false;
}

/** HTTPS i brak adresów wewnętrznych / niebezpiecznych protokołów. */
export function isSafeHttpsOutboundUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    if (isBlockedRedirectHost(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function hostAllowed(host: string, allowed: Set<string>): boolean {
  const h = host.toLowerCase();
  if (allowed.has(h)) return true;
  return h.endsWith(".comperialead.pl") || h.endsWith(".comperia.pl");
}

export function comperiaFeedUrlAllowed(raw: string): boolean {
  if (!isSafeHttpsOutboundUrl(raw)) return false;
  try {
    return hostAllowed(new URL(raw.trim()).hostname, ALLOWED_FEED_HOSTS);
  } catch {
    return false;
  }
}

function comperiaApiBaseAllowed(raw: string): boolean {
  if (!isSafeHttpsOutboundUrl(raw)) return false;
  try {
    return hostAllowed(new URL(raw.trim()).hostname, ALLOWED_API_HOSTS);
  } catch {
    return false;
  }
}

function resolveApiBase(getSetting: (key: string, def?: string) => string): string {
  const configured = getSetting("cl_api_base_url", "").trim();
  const base = configured || DEFAULT_CL_API_BASE;
  if (!comperiaApiBaseAllowed(base)) {
    console.error("ComperiaLead: niedozwolony cl_api_base_url");
    return DEFAULT_CL_API_BASE;
  }
  return base.replace(/\/$/, "");
}

function cleanHtml(text: unknown): string | null {
  if (text == null) return null;
  let s = String(text);
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<[^>]+>/g, "");
  s = s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  s = s.split("\n").map((line) => line.replace(/\s{2,}/g, " ").trim()).join("\n");
  return s.trim() || null;
}

function buildLeadUrl(p: Record<string, unknown>, publisherDomain: string): string | null {
  if (!p.lead_url) return null;
  let leadPath = String(p.lead_url);
  let domain = publisherDomain || getSettingPublisherFallback();
  if (!domain.startsWith("http://") && !domain.startsWith("https://")) {
    domain = `https://${domain}`;
  }
  domain = domain.replace(/\/$/, "");
  if (leadPath.startsWith("http://") || leadPath.startsWith("https://")) {
    return isSafeHttpsOutboundUrl(leadPath) ? leadPath : null;
  }
  if (!leadPath.startsWith("/")) leadPath = "/" + leadPath;
  const full = `${domain}${leadPath}`;
  return isSafeHttpsOutboundUrl(full) ? full : null;
}

function getSettingPublisherFallback(): string {
  return DEFAULT_PUBLISHER_DOMAIN;
}

function normalizeUrlForCompare(raw: string): string {
  const u = new URL(raw.trim());
  u.hash = "";
  return u.toString().replace(/\/$/, "");
}

/** Sprawdza, czy URL kliknięcia pochodzi z oferty dla danego product_id. */
export async function verifyComperiaLeadClickUrl(
  getSetting: (key: string, def?: string) => string,
  productId: string,
  candidateUrl: string,
): Promise<{ ok: boolean; leadUrl?: string; error?: string }> {
  const id = productId.trim();
  const candidate = candidateUrl.trim();
  if (!id || !isSafeHttpsOutboundUrl(candidate)) {
    return { ok: false, error: "Nieprawidłowy link oferty" };
  }

  const { categories, error } = await fetchComperiaLeadCategories(getSetting);
  if (error) return { ok: false, error };

  const normCandidate = normalizeUrlForCompare(candidate);
  for (const cat of categories) {
    for (const p of cat.products) {
      if (p.product_id !== id) continue;
      const fromFeed = (p.lead_url || "").trim();
      if (!fromFeed || !isSafeHttpsOutboundUrl(fromFeed)) {
        return { ok: false, error: "Brak prawidłowego linku w ofercie" };
      }
      if (normalizeUrlForCompare(fromFeed) !== normCandidate) {
        return { ok: false, error: "Link nie zgadza się z ofertą w API" };
      }
      return { ok: true, leadUrl: fromFeed };
    }
  }
  return { ok: false, error: "Nie znaleziono produktu w ofertach" };
}

function decodeXmlText(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractTag(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
    const m = block.match(re);
    if (m?.[1]) return decodeXmlText(m[1]);
  }
  return "";
}

function guessCategoryKey(name: string, group: string): string {
  const t = `${name} ${group}`.toLowerCase();
  if (/hipotec/.test(t)) return "kredyt_hipoteczny";
  if (/gotów|gotow|konsumen|pożyczk|pozyczk/.test(t)) return "kredyt_gotowkowy";
  if (/konsolid/.test(t)) return "kredyt_konsolidacyjny";
  if (/lokat/.test(t)) return "lokata";
  if (/oszczęd|oszczed/.test(t)) return "konto_oszczednosciowe";
  if (/firmow/.test(t)) return "konto_firmowe";
  if (/konto/.test(t)) return "konto_osobiste";
  if (/ubezpiec/.test(t)) return "ubezpieczenie";
  return "inne";
}

const CATEGORY_LABELS: Record<string, string> = {
  kredyt_hipoteczny: "Kredyty hipoteczne",
  kredyt_gotowkowy: "Kredyty gotówkowe",
  kredyt_konsolidacyjny: "Kredyty konsolidacyjne",
  lokata: "Lokaty",
  konto_oszczednosciowe: "Konta oszczędnościowe",
  konto_firmowe: "Konta firmowe",
  konto_osobiste: "Konta osobiste",
  ubezpieczenie: "Ubezpieczenia",
  inne: "Inne oferty",
};

export type ComperiaProduct = {
  product_id: string;
  product_name: string;
  bank_name: string;
  logo_url: string | null;
  lead_url: string;
  partner: "comperialead";
  description: string | null;
  product_type: string;
};

export function parseComperiaLeadXml(xml: string): ComperiaProduct[] {
  const products: ComperiaProduct[] = [];
  const blocks =
    xml.match(/<(?:offer|oferta|product|produkt|item)\b[\s\S]*?<\/(?:offer|oferta|product|produkt|item)>/gi) ?? [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const name = extractTag(block, ["nazwa", "name", "product_name", "title", "tytul"]);
    const bank = extractTag(block, ["bank", "bank_name", "institution", "nazwa_banku"]);
    const link = extractTag(block, ["link", "url", "lead_url", "adres", "tracking_url", "redirect"]);
    const logo = extractTag(block, ["logo", "logo_url", "logotyp", "image"]);
    const desc = extractTag(block, ["opis", "description", "benefits", "korzysci"]);
    const group = extractTag(block, ["kategoria", "category", "type", "typ"]);

    if (!name || !link) continue;
    const leadUrl = link;
    if (!/^https?:\/\//i.test(leadUrl)) continue;

    const catKey = guessCategoryKey(name, group);
    products.push({
      product_id: `cl_xml_${i}_${catKey}`,
      product_name: name,
      bank_name: bank || "Partner",
      logo_url: logo && /^https?:\/\//i.test(logo) ? logo : null,
      lead_url: leadUrl,
      partner: "comperialead",
      description: desc || null,
      product_type: catKey,
    });
  }

  return products;
}

function mapApiProduct(p: Record<string, unknown>, categoryKey: string, publisherDomain: string): ComperiaProduct | null {
  const leadUrl = buildLeadUrl(p, publisherDomain);
  if (!leadUrl) return null;
  const productId = String(p.product_id ?? p.id ?? "").trim();
  const productName = String(p.product_name ?? p.name ?? "").trim();
  if (!productId || !productName) return null;
  const logo = p.logo_url_format ?? p.logo_url;
  const logoStr = logo != null && String(logo).trim() ? String(logo).trim() : null;
  return {
    product_id: `cl_${productId}`,
    product_name: productName,
    bank_name: String(p.bank_name ?? "Partner"),
    logo_url: logoStr && /^https?:\/\//i.test(logoStr) ? logoStr : null,
    lead_url: leadUrl,
    partner: "comperialead",
    description: cleanHtml(p.description) ?? cleanHtml(p.features),
    product_type: categoryKey,
  };
}

async function fetchCategoryFromApi(
  apiBase: string,
  apiKey: string,
  publisherDomain: string,
  categoryKey: string,
): Promise<ComperiaProduct[]> {
  const url = `${apiBase}${CL_API_PATH}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "X-Auth-Token": apiKey,
      "Plugin-Domain": publisherDomain,
    },
    signal: AbortSignal.timeout(25_000),
    redirect: "manual",
  });

  if (res.status >= 300 && res.status < 400) {
    console.error(`ComperiaLead API ${categoryKey}: przekierowanie (sprawdź token/domenę)`);
    return [];
  }
  if (!res.ok) {
    console.error(`ComperiaLead API ${categoryKey}: HTTP ${res.status}`);
    return [];
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    console.error(`ComperiaLead API ${categoryKey}: odpowiedź nie-JSON`);
    return [];
  }

  const data = await res.json();
  const rows: Record<string, unknown>[] = Array.isArray(data)
    ? data
    : (Array.isArray(data?.products) ? data.products : []);

  const out: ComperiaProduct[] = [];
  for (const row of rows) {
    const mapped = mapApiProduct(row, categoryKey, publisherDomain);
    if (mapped) out.push(mapped);
  }
  return out;
}

function clUsesApi(getSetting: (key: string, def?: string) => string): boolean {
  const mode = (getSetting("cl_data_source", "api") || "api").toLowerCase();
  if (mode === "xml") return false;
  const master = getSetting("cl_api_token", "").trim();
  if (master) return true;
  return CL_PRODUCT_CATEGORIES.some((c) => getSetting(c.settingKey, "").trim().length > 0);
}

async function fetchComperiaLeadFromApi(
  getSetting: (key: string, def?: string) => string,
  subid?: string,
): Promise<{ products: ComperiaProduct[]; error: string | null }> {
  const apiBase = resolveApiBase(getSetting);
  const publisherDomain = getSetting("cl_publisher_domain", DEFAULT_PUBLISHER_DOMAIN).trim() || DEFAULT_PUBLISHER_DOMAIN;
  const masterToken = getSetting("cl_api_token", "").trim();

  const results = await Promise.allSettled(
    CL_PRODUCT_CATEGORIES.map(async (cat) => {
      const apiKey = getSetting(cat.settingKey, "").trim() || masterToken;
      if (!apiKey) return [] as ComperiaProduct[];
      return fetchCategoryFromApi(apiBase, apiKey, publisherDomain, cat.key);
    }),
  );

  const products: ComperiaProduct[] = [];
  let errors = 0;
  for (const r of results) {
    if (r.status === "fulfilled") {
      products.push(...r.value);
    } else {
      errors++;
    }
  }

  if (products.length === 0 && errors > 0) {
    return { products: [], error: "Nie udało się pobrać ofert z API ComperiaLead" };
  }
  if (products.length === 0 && !masterToken && !CL_PRODUCT_CATEGORIES.some((c) => getSetting(c.settingKey, "").trim())) {
    return { products: [], error: null };
  }
  if (products.length === 0) {
    return { products: [], error: "API ComperiaLead zwróciło 0 ofert (sprawdź klucze i domenę w panelu)" };
  }

  return { products: applySubidToProducts(products, getSetting, subid), error: null };
}

function applySubidToProducts(
  products: ComperiaProduct[],
  getSetting: (key: string, def?: string) => string,
  subid?: string,
): ComperiaProduct[] {
  if (!subid) return products;
  const param = getSetting("cl_referral_param", "subid") || "subid";
  return products.map((p) => {
    try {
      const u = new URL(p.lead_url);
      if (!u.searchParams.has(param)) u.searchParams.set(param, subid);
      return { ...p, lead_url: u.toString() };
    } catch {
      return p;
    }
  });
}

async function fetchComperiaLeadFromXml(
  getSetting: (key: string, def?: string) => string,
  subid?: string,
): Promise<{ products: ComperiaProduct[]; error: string | null }> {
  const feedUrl = getSetting("cl_xml_feed_url", "").trim();
  if (!feedUrl) return { products: [], error: null };
  if (!comperiaFeedUrlAllowed(feedUrl)) {
    console.error("ComperiaLead: niedozwolony URL feedu XML");
    return { products: [], error: "Nieprawidłowy URL feedu ComperiaLead" };
  }

  try {
    const res = await fetch(feedUrl, {
      headers: { Accept: "application/xml, text/xml, */*" },
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      return { products: [], error: `ComperiaLead feed HTTP ${res.status}` };
    }
    const xml = await res.text();
    let products = parseComperiaLeadXml(xml);
    products = applySubidToProducts(products, getSetting, subid);
    return { products, error: null };
  } catch (e) {
    console.error("ComperiaLead XML fetch:", e);
    return { products: [], error: "Nie udało się pobrać feedu XML ComperiaLead" };
  }
}

export function groupComperiaProducts(products: ComperiaProduct[]) {
  const byKey = new Map<string, ComperiaProduct[]>();
  for (const p of products) {
    const key = p.product_type || "inne";
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key)!.push(p);
  }
  return [...byKey.entries()].map(([key, prods]) => ({
    key: `cl_${key}`,
    label: CATEGORY_LABELS[key] || CATEGORY_LABELS.inne,
    icon: "Landmark",
    partner: "comperialead",
    products: prods,
  }));
}

export async function fetchComperiaLeadCategories(
  getSetting: (key: string, def?: string) => string,
  subid?: string,
): Promise<{ categories: ReturnType<typeof groupComperiaProducts>; error: string | null }> {
  if (getSetting("cl_enabled", "false") !== "true") {
    return { categories: [], error: null };
  }

  if (clUsesApi(getSetting)) {
    const { products, error } = await fetchComperiaLeadFromApi(getSetting, subid);
    if (products.length > 0) {
      return { categories: groupComperiaProducts(products), error };
    }
    if (error) {
      const xmlFallback = getSetting("cl_xml_feed_url", "").trim();
      if (xmlFallback) {
        const xmlResult = await fetchComperiaLeadFromXml(getSetting, subid);
        if (xmlResult.products.length > 0) {
          return { categories: groupComperiaProducts(xmlResult.products), error: null };
        }
      }
      return { categories: [], error };
    }
    return { categories: [], error: null };
  }

  const xmlResult = await fetchComperiaLeadFromXml(getSetting, subid);
  return {
    categories: groupComperiaProducts(xmlResult.products),
    error: xmlResult.error,
  };
}

export function appendSubidToLeadUrl(
  leadUrl: string,
  param: string,
  subid: string,
): string {
  const u = new URL(leadUrl);
  u.searchParams.set(param || "subid", subid);
  return u.toString();
}