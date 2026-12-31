/** Rozwiązywanie URL i ekstrakcja metadanych produktu ze strony docelowej (OG + JSON-LD). */

export type MarketplacePortal = "aliexpress" | "temu" | "allegro" | "custom";

const FETCH_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export function normalizePortal(raw: string | null | undefined): MarketplacePortal | null {
  const p = (raw || "").trim().toLowerCase();
  if (p === "aliexpress" || p === "temu" || p === "allegro" || p === "custom") return p;
  return null;
}

export function resolveMarketplaceUrl(portal: MarketplacePortal, itemIdOrUrl: string): string {
  const input = (itemIdOrUrl || "").trim();
  if (!input) throw new Error("Podaj ID przedmiotu lub pełny link");
  if (/^https?:\/\//i.test(input)) return input;

  if (portal === "custom") {
    throw new Error("Dla produktu indywidualnego wklej pełny URL (https://…)");
  }

  const digits = input.match(/\d{5,}/)?.[0] ?? input;

  switch (portal) {
    case "aliexpress":
      return `https://www.aliexpress.com/item/${digits}.html`;
    case "temu":
      return `https://www.temu.com/pl-en/goods.html?goods_id=${digits}`;
    case "allegro":
      if (/^[a-z0-9-]+$/i.test(input) && !/^\d+$/.test(input)) {
        return `https://allegro.pl/oferta/${input}`;
      }
      return `https://allegro.pl/oferta/oferta-${digits}`;
    default:
      return input;
  }
}

export function extractExternalItemId(portal: MarketplacePortal, url: string): string {
  try {
    const u = new URL(url);
    if (portal === "aliexpress") {
      const m = u.pathname.match(/\/item\/(\d+)\.html/i);
      if (m) return m[1];
    }
    if (portal === "temu") {
      const id = u.searchParams.get("goods_id");
      if (id) return id;
    }
    if (portal === "allegro") {
      const parts = u.pathname.split("/").filter(Boolean);
      const last = parts[parts.length - 1] || "";
      return last.replace(/^oferta-?/i, "") || url;
    }
  } catch {
    /* ignore */
  }
  return url.slice(0, 120);
}

function metaContent(html: string, prop: string): string | null {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`,
    "i",
  );
  const m = html.match(re);
  if (m?.[1]) return decodeHtmlEntities(m[1].trim());
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`,
    "i",
  );
  const m2 = html.match(re2);
  return m2?.[1] ? decodeHtmlEntities(m2[1].trim()) : null;
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function parseJsonLdProduct(html: string): Record<string, unknown> | null {
  const scripts = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const block of scripts) {
    const raw = block[1]?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of nodes) {
        if (node && typeof node === "object") {
          const t = String((node as { "@type"?: string })["@type"] || "");
          if (t.toLowerCase().includes("product")) return node as Record<string, unknown>;
          const graph = (node as { "@graph"?: unknown[] })["@graph"];
          if (Array.isArray(graph)) {
            for (const g of graph) {
              if (g && typeof g === "object" && String((g as { "@type"?: string })["@type"] || "").toLowerCase().includes("product")) {
                return g as Record<string, unknown>;
              }
            }
          }
        }
      }
    } catch {
      /* kolejny blok */
    }
  }
  return null;
}

function collectImageUrls(html: string, jsonLd: Record<string, unknown> | null): string[] {
  const urls = new Set<string>();

  const og = metaContent(html, "og:image");
  if (og?.startsWith("http")) urls.add(og);

  if (jsonLd?.image) {
    const img = jsonLd.image;
    if (typeof img === "string" && img.startsWith("http")) urls.add(img);
    if (Array.isArray(img)) {
      for (const x of img) {
        if (typeof x === "string" && x.startsWith("http")) urls.add(x);
        if (x && typeof x === "object" && typeof (x as { url?: string }).url === "string") {
          const u = (x as { url: string }).url;
          if (u.startsWith("http")) urls.add(u);
        }
      }
    }
  }

  for (const m of html.matchAll(/(?:https?:)?\/\/[^"'\s<>]*alicdn\.com[^"'\s<>]+\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s<>]*)?/gi)) {
    let u = m[0];
    if (u.startsWith("//")) u = `https:${u}`;
    if (u.length < 500) urls.add(u);
    if (urls.size >= 12) break;
  }

  for (const m of html.matchAll(/https:\/\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s<>]*)?/gi)) {
    const u = m[0];
    if (u.length < 500 && !u.includes("sprite") && !u.includes("icon")) urls.add(u);
    if (urls.size >= 12) break;
  }

  return [...urls].slice(0, 12);
}

export type ImportedProductDraft = {
  name: string;
  description: string;
  image_url: string | null;
  gallery_images: string[];
  source_url: string;
  external_item_id: string;
  source_portal: MarketplacePortal;
  source_price_text: string | null;
  warnings: string[];
};

export async function fetchAndParseMarketplaceProduct(
  portal: MarketplacePortal,
  itemIdOrUrl: string,
): Promise<ImportedProductDraft> {
  const source_url = resolveMarketplaceUrl(portal, itemIdOrUrl);
  const warnings: string[] = [];

  const res = await fetch(source_url, {
    headers: {
      "User-Agent": FETCH_UA,
      "Accept": "text/html,application/xhtml+xml",
      "Accept-Language": "pl,en;q=0.9",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(25_000),
  });

  if (!res.ok) {
    throw new Error(`Nie udało się pobrać strony (${res.status}). Wklej dane ręcznie lub pełny link.`);
  }

  const html = await res.text();
  if (html.length < 200) warnings.push("Bardzo krótka odpowiedź — portal mógł zablokować bota.");

  const jsonLd = parseJsonLdProduct(html);
  let name =
    metaContent(html, "og:title") ||
    (typeof jsonLd?.name === "string" ? jsonLd.name : null) ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ||
    "Produkt ze sklepu zewnętrznego";

  name = name.replace(/\s*[-|].*?(AliExpress|Temu|Allegro).*$/i, "").trim().slice(0, 300);

  let description =
    metaContent(html, "og:description") ||
    metaContent(html, "description") ||
    (typeof jsonLd?.description === "string" ? jsonLd.description : "") ||
    "";

  description = description.trim().slice(0, 4000);

  let source_price_text: string | null = null;
  const offers = jsonLd?.offers;
  if (offers && typeof offers === "object") {
    const price = (offers as { price?: string; lowPrice?: string }).price ||
      (offers as { lowPrice?: string }).lowPrice;
    const cur = (offers as { priceCurrency?: string }).priceCurrency;
    if (price) source_price_text = cur ? `${price} ${cur}` : String(price);
  }

  const gallery_images = collectImageUrls(html, jsonLd);
  const image_url = gallery_images[0] ?? null;

  if (!image_url) warnings.push("Brak zdjęć w meta — dodaj URL obrazka ręcznie.");
  if (!description) warnings.push("Brak opisu — uzupełnij w edytorze.");

  return {
    name,
    description,
    image_url,
    gallery_images,
    source_url: res.url || source_url,
    external_item_id: extractExternalItemId(portal, res.url || source_url),
    source_portal: portal,
    source_price_text,
    warnings,
  };
}