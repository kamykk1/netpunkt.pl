/**
 * ComperiaLead — oferty z feedu XML (URL z panelu partnera → Narzędzia).
 * Struktura XML bywa różna; wyciągamy typowe tagi.
 */

const ALLOWED_FEED_HOSTS = new Set([
  "comperialead.pl",
  "www.comperialead.pl",
  "api.comperialead.pl",
]);

export function comperiaFeedUrlAllowed(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (ALLOWED_FEED_HOSTS.has(host)) return true;
    return host.endsWith(".comperialead.pl");
  } catch {
    return false;
  }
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
    let leadUrl = link;
    if (!/^https?:\/\//i.test(leadUrl)) continue;

    const catKey = guessCategoryKey(name, group);
    products.push({
      product_id: `cl_${i}_${catKey}`,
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
  const feedUrl = getSetting("cl_xml_feed_url", "").trim();
  if (!feedUrl) {
    return { categories: [], error: null };
  }
  if (!comperiaFeedUrlAllowed(feedUrl)) {
    console.error("ComperiaLead: niedozwolony URL feedu");
    return { categories: [], error: "Nieprawidłowy URL feedu ComperiaLead" };
  }

  try {
    const res = await fetch(feedUrl, {
      headers: { Accept: "application/xml, text/xml, */*" },
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      return { categories: [], error: `ComperiaLead feed HTTP ${res.status}` };
    }
    const xml = await res.text();
    let products = parseComperiaLeadXml(xml);
    const param = getSetting("cl_referral_param", "subid") || "subid";
    if (subid) {
      products = products.map((p) => {
        try {
          const u = new URL(p.lead_url);
          if (!u.searchParams.has(param)) u.searchParams.set(param, subid);
          return { ...p, lead_url: u.toString() };
        } catch {
          return p;
        }
      });
    }
    return { categories: groupComperiaProducts(products), error: null };
  } catch (e) {
    console.error("ComperiaLead fetch:", e);
    return { categories: [], error: "Nie udało się pobrać feedu ComperiaLead" };
  }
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