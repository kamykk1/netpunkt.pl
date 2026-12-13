import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const SYNC_METHODS = "POST, OPTIONS";

// ── Category → action_type inference ──────────────────────────────────────
const ACTION_MAP: Record<string, string> = {
  "kredyt": "loan", "loan": "loan", "gotówkowy": "loan", "cash loan": "loan",
  "karta": "credit_card", "card": "credit_card", "credit_card": "credit_card",
  "konto": "account", "account": "account", "bank": "account",
  "ubezpieczenie": "insurance", "insurance": "insurance",
  "hipoteka": "mortgage", "mortgage": "mortgage",
  "lokata": "investment", "inwestycja": "investment", "investment": "investment",
  "zakup": "sale", "sale": "sale", "purchase": "sale", "cpa": "sale",
  "shopping": "sale", "ecommerce": "sale", "retail": "sale",
  "lead": "lead", "cpl": "lead",
  "rejestracja": "signup", "signup": "signup", "register": "signup",
  "download": "signup", "app install": "signup",
};

function inferActionType(offer: any): string {
  const cat = String(
    offer?.category ?? offer?.type ?? offer?.categoryName ??
    offer?.vertical ?? offer?.productCategory ?? ""
  ).toLowerCase();
  for (const [key, val] of Object.entries(ACTION_MAP)) {
    if (cat.includes(key)) return val;
  }
  // TradeDoubler uses CPA/CPL in the offer's pricing model
  const pricing = String(offer?.pricingModel ?? offer?.pricing_model ?? "").toLowerCase();
  if (pricing.includes("cpa")) return "sale";
  if (pricing.includes("cpl")) return "lead";
  return "other";
}

function inferPoints(offer: any, defaultPoints: number): number {
  // Try various payout field names across partner APIs
  const payout = parseFloat(String(
    offer?.payout ?? offer?.commission ?? offer?.reward ??
    offer?.cpa_payout ?? offer?.defaultPayout ?? offer?.default_payout ??
    offer?.payoutValue ?? offer?.payout_value ?? "0"
  )) || 0;
  if (payout > 0) return Math.round(payout * 50);
  return defaultPoints;
}

function inferLabel(offer: any): string {
  return String(
    offer?.name ?? offer?.title ?? offer?.offer_name ??
    offer?.productName ?? offer?.product_name ?? "Produkt"
  );
}

function inferDescription(offer: any): string | null {
  const desc = String(
    offer?.description ?? offer?.offer_description ??
    offer?.shortDescription ?? offer?.short_description ??
    offer?.longDescription ?? offer?.long_description ?? ""
  );
  return desc || null;
}

function inferImageUrl(offer: any): string | null {
  const url = String(
    offer?.image_url ?? offer?.imageUrl ?? offer?.logo ??
    offer?.logoUrl ?? offer?.logo_url ?? offer?.thumbnail ??
    offer?.thumbnailUrl ?? offer?.thumbnail_url ?? ""
  );
  return url || null;
}

function inferOfferUrl(offer: any): string | null {
  const url = String(
    offer?.url ?? offer?.offer_url ?? offer?.offerUrl ??
    offer?.tracking_url ?? offer?.trackingUrl ?? offer?.clickUrl ??
    offer?.click_url ?? offer?.affiliate_url ?? ""
  );
  return url || null;
}

function inferMinValue(offer: any): number {
  return parseInt(String(
    offer?.min_amount ?? offer?.min_value ?? offer?.minValue ??
    offer?.minimum_order_value ?? offer?.min_order ?? "0"
  )) || 0;
}

function inferOriginalId(offer: any): string | null {
  const id = String(
    offer?.id ?? offer?.offer_id ?? offer?.offerId ??
    offer?.program_id ?? offer?.programId ?? ""
  );
  return id || null;
}

// ── Partner-specific fetchers ─────────────────────────────────────────────

interface Offer {
  action_type: string;
  action_label: string;
  points_awarded: number;
  min_value_pln: number;
  description: string | null;
  image_url: string | null;
  offer_url: string | null;
  original_offer_id: string | null;
}

function normalizeOffer(offer: any, defaultPoints: number): Offer {
  return {
    action_type: inferActionType(offer),
    action_label: inferLabel(offer),
    points_awarded: inferPoints(offer, defaultPoints),
    min_value_pln: inferMinValue(offer),
    description: inferDescription(offer),
    image_url: inferImageUrl(offer),
    offer_url: inferOfferUrl(offer),
    original_offer_id: inferOriginalId(offer),
  };
}

// TradeDoubler uses a specific API format:
// https://api.tradedoubler.com/1.0/offers?token={token}
// Also: https://api.tradedoubler.com/1.0/advertiser/offers?token={token}
async function fetchTradeDoublerOffers(apiUrl: string, apiKey: string): Promise<any[]> {
  const candidates = [
    `${apiUrl}/1.0/offers?token=${encodeURIComponent(apiKey)}`,
    `${apiUrl}/1.0/advertiser/offers?token=${encodeURIComponent(apiKey)}`,
    `${apiUrl}/1.0/products.ff?token=${encodeURIComponent(apiKey)}&format=json`,
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const raw = await res.json();
        const offers = Array.isArray(raw) ? raw : (raw?.offers ?? raw?.data ?? raw?.products ?? []);
        if (offers.length > 0) return offers;
      }
    } catch { /* try next */ }
  }
  return [];
}

// AWIN API format:
// https://api.awin.com/offers?accessToken={token}
// https://api.awin.com/publishers/{publisherId}/offers?accessToken={token}
// Also: https://api.awin.com/publishers/{publisherId}/programmes?accessToken={token}
async function fetchAwinOffers(apiUrl: string, apiKey: string): Promise<any[]> {
  const token = encodeURIComponent(apiKey);
  const candidates = [
    `${apiUrl}/offers?accessToken=${token}`,
    `${apiUrl}/publishers/0/offers?accessToken=${token}`,
    `${apiUrl}/publishers/0/programmes?accessToken=${token}`,
    `${apiUrl}/publishers/0/promotions?accessToken=${token}`,
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const raw = await res.json();
        const offers = Array.isArray(raw) ? raw
          : (raw?.offers ?? raw?.programmes ?? raw?.data ?? raw?.products ?? raw?.promotions ?? []);
        if (offers.length > 0) return offers;
      }
    } catch { /* try next */ }
  }
  return [];
}

// Generic fetcher for other partner networks
async function fetchGenericOffers(apiUrl: string, apiKey: string): Promise<any[]> {
  const candidates = [
    `${apiUrl}/api/offers?api_key=${encodeURIComponent(apiKey)}&format=json`,
    `${apiUrl}/api/v1/offers?key=${encodeURIComponent(apiKey)}`,
    `${apiUrl}/feeds/offers.json?token=${encodeURIComponent(apiKey)}`,
    `${apiUrl}/publisher/offers?apiKey=${encodeURIComponent(apiKey)}`,
    `${apiUrl}/api/v1/products?api_key=${encodeURIComponent(apiKey)}`,
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const raw = await res.json();
        const offers = Array.isArray(raw) ? raw : (raw?.offers ?? raw?.data ?? raw?.products ?? []);
        if (offers.length > 0) return offers;
      }
    } catch { /* try next */ }
  }
  return [];
}

// ── SSRF protection: validate outbound URLs ────────────────────────────────
const ALLOWED_PARTNER_HOSTS = new Set([
  "api.tradedoubler.com",
  "api.awin.com",
  "api.admitad.com",
  "api.systempartnerski.pl",
  "systempartnerski.pl",
  "money2money.com.pl",
  "api.money2money.com.pl",
  "comperialead.pl",
  "www.comperialead.pl",
  "api.mylead.global",
  "api.vivnetwork.com.pl",
  "api.superpartners.pl",
]);

function isAllowedOutboundUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "https:") return false;
    // Block internal/private IPs and metadata endpoints
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host.startsWith("127.") || host.startsWith("10.") ||
        host.startsWith("192.168.") || host.startsWith("169.254.") ||
        host.startsWith("172.16.") || host.startsWith("172.17.") ||
        host.startsWith("172.18.") || host.startsWith("172.19.") ||
        host.startsWith("172.20.") || host.startsWith("172.21.") ||
        host.startsWith("172.22.") || host.startsWith("172.23.") ||
        host.startsWith("172.24.") || host.startsWith("172.25.") ||
        host.startsWith("172.26.") || host.startsWith("172.27.") ||
        host.startsWith("172.28.") || host.startsWith("172.29.") ||
        host.startsWith("172.30.") || host.startsWith("172.31.") ||
        host.endsWith(".internal") || host.endsWith(".local")) {
      return false;
    }
    // Allow known partner hosts or any subdomain of a known partner
    for (const allowed of ALLOWED_PARTNER_HOSTS) {
      if (host === allowed || host.endsWith("." + allowed)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function fetchOffers(slug: string, apiUrl: string, apiKey: string): Promise<any[]> {
  if (slug === "tradedoubler") {
    return fetchTradeDoublerOffers(apiUrl, apiKey);
  }
  if (slug === "awin") {
    return fetchAwinOffers(apiUrl, apiKey);
  }
  return fetchGenericOffers(apiUrl, apiKey);
}

// ── Main handler ───────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, SYNC_METHODS) });
  }
  if (req.method !== "POST") {
    return jsonCors(req, { error: "Method not allowed" }, 405, SYNC_METHODS);
  }

  const originFail = requireAllowedOrigin(req, SYNC_METHODS);
  if (originFail) return originFail;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Caller must be an authenticated admin
  const userAuth = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
  );
  const { data: { user } } = await userAuth.auth.getUser();
  if (!user) {
    return jsonCors(req, { error: "Unauthorized" }, 401, SYNC_METHODS);
  }
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("is_moderator")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.is_moderator) {
    return jsonCors(req, { error: "Admin only" }, 403, SYNC_METHODS);
  }

  const body = await req.json().catch(() => ({}));
  const targetSlug = (body?.slug ?? "").toLowerCase();

  // Sync a single partner, or all enabled partners when no slug given
  let programs: any[] = [];
  if (targetSlug) {
    const { data } = await supabase
      .from("partner_programs")
      .select("slug, api_url, api_key, default_points_per_action")
      .eq("slug", targetSlug)
      .maybeSingle();
    if (data) programs = [data];
  } else {
    const { data } = await supabase
      .from("partner_programs")
      .select("slug, api_url, api_key, default_points_per_action")
      .eq("is_enabled", true);
    programs = data ?? [];
  }

  const SKIP_GENERIC_SYNC_SLUGS = new Set(["systempartnerski", "comperialead", "money2money"]);
  programs = programs.filter((p) => !SKIP_GENERIC_SYNC_SLUGS.has(String(p.slug ?? "").toLowerCase()));

  if (programs.length === 0) {
    return jsonCors(req, {
      error: "No partner programs to sync (finanse SP/CL — ustawienia site_settings, nie ten sync)",
    }, 404, SYNC_METHODS);
  }

  const results: any[] = [];

  for (const program of programs) {
    const slug = program.slug;
    const apiUrl = program.api_url || "";
    const apiKey = program.api_key || "";
    const defaultPts = program.default_points_per_action || 100;

    // SSRF guard: skip partners with disallowed API URLs
    if (!isAllowedOutboundUrl(apiUrl)) {
      console.error(`sync-partner-products: blocked outbound fetch to '${apiUrl}' for partner '${slug}'`);
      results.push({ slug, synced: 0, total_offers: 0, deactivated: 0, error: "URL not allowed" });
      continue;
    }

    const rawOffers = await fetchOffers(slug, apiUrl, apiKey);

    let synced = 0;
    let deactivated = 0;

    if (rawOffers.length > 0) {
      // Collect all offer IDs from this batch to deactivate stale rules later
      const seenOfferIds = new Set<string>();
      const seenKeys = new Set<string>();

      for (const raw of rawOffers) {
        const offer = normalizeOffer(raw, defaultPts);
        const key = `${slug}:${offer.action_type}:${offer.action_label}`;

        if (offer.original_offer_id) seenOfferIds.add(offer.original_offer_id);
        seenKeys.add(key);

        const { data: existing } = await supabase
          .from("partner_product_rules")
          .select("id")
          .eq("partner_slug", slug)
          .eq("action_type", offer.action_type)
          .eq("action_label", offer.action_label)
          .maybeSingle();

        const payload = {
          points_awarded: offer.points_awarded,
          min_value_pln: offer.min_value_pln,
          description: offer.description,
          image_url: offer.image_url,
          offer_url: offer.offer_url,
          original_offer_id: offer.original_offer_id,
          updated_at: new Date().toISOString(),
          is_active: true,
        };

        if (existing) {
          await supabase
            .from("partner_product_rules")
            .update(payload)
            .eq("id", existing.id);
        } else {
          await supabase.from("partner_product_rules").insert({
            partner_slug: slug,
            action_type: offer.action_type,
            action_label: offer.action_label,
            ...payload,
          });
        }
        synced++;
      }

      // Deactivate rules that no longer appear in the feed (stale offers)
      const { data: existingRules } = await supabase
        .from("partner_product_rules")
        .select("id, action_type, action_label, original_offer_id")
        .eq("partner_slug", slug)
        .eq("is_active", true);

      if (existingRules) {
        for (const rule of existingRules) {
          const key = `${slug}:${rule.action_type}:${rule.action_label}`;
          const stillExists = seenKeys.has(key) ||
            (rule.original_offer_id && seenOfferIds.has(rule.original_offer_id));
          if (!stillExists) {
            await supabase
              .from("partner_product_rules")
              .update({ is_active: false, updated_at: new Date().toISOString() })
              .eq("id", rule.id);
            deactivated++;
          }
        }
      }
    }

    results.push({ slug, synced, total_offers: rawOffers.length, deactivated });
  }

  return new Response(JSON.stringify({ ok: true, partners: results }), {
    status: 200, headers: { ...buildCorsHeaders(req, SYNC_METHODS), "Content-Type": "application/json" },
  });
});
