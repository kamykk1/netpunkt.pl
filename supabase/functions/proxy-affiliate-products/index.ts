import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { authorizePrivilegedSync } from "../_shared/syncAuth.ts";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { requireAdminUser } from "../_shared/requireAdminUser.ts";
import { looksPolish, translateToPolishIfNeeded } from "../_shared/translateToPolish.ts";
import {
  deepHttpUrl,
  enrichAffiliateProductsTracking,
  firstHttpUrl,
  normalizeTrackingUrl,
} from "../_shared/affiliateTracking.ts";

const AFFILIATE_ID_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BULK_UPDATE_CHUNK = 40;

async function denyUnlessAdmin(
  serviceClient: ReturnType<typeof createClient>,
  userId: string,
  req: Request,
  methods: string,
): Promise<Response | null> {
  const admin = await requireAdminUser(serviceClient, userId);
  if (!admin.ok) {
    return new Response(JSON.stringify({ error: admin.error }), {
      status: admin.status,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }
  return null;
}

const methods = "GET, POST, PUT, DELETE, OPTIONS";

const ADMITAD_API_BASE = "https://api.admitad.com";
const ADMITAD_TOKEN_URL = "https://api.admitad.com/token/";
const MYLEAD_API_BASE = "https://api.mylead.global/v1";

type Marketplace = "aliexpress" | "allegro";

function detectMarketplace(...parts: (string | null | undefined)[]): Marketplace | null {
  const blob = parts.filter(Boolean).join(" ").toLowerCase();
  if (!blob) return null;
  if (blob.includes("allegro")) return "allegro";
  if (blob.includes("aliexpress") || blob.includes("ali express")) return "aliexpress";
  return null;
}

// ── Helpers ──────────────────────────────────────────────────

async function getAdmitadAccessToken(clientId: string, clientSecret: string, scope: string): Promise<string | null> {
  // Admitad uses client_credentials OAuth2 flow
  // Authorization header = Base64(client_id:client_secret)
  const credentials = btoa(`${clientId}:${clientSecret}`);
  const effectiveScope = (scope || "coupons advcampaigns websites").trim();
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
    scope: effectiveScope,
  });

  const res = await fetch(ADMITAD_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Authorization": `Basic ${credentials}`,
    },
    body: body.toString(),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    console.error("Admitad token error:", res.status, await res.text());
    return null;
  }

  const data = await res.json();
  return data.access_token || null;
}

async function fetchAdmitadCoupons(accessToken: string, campaignId: string, pageSize = 50): Promise<any[]> {
  const all: any[] = [];
  let offset = 0;
  for (let page = 0; page < 4; page++) {
    const params = new URLSearchParams({
      limit: String(pageSize),
      offset: String(offset),
    });
    if (campaignId) {
      params.set("campaign", campaignId);
      params.set("advcampaign", campaignId);
    }

    const res = await fetch(`${ADMITAD_API_BASE}/coupons/?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      console.error("Admitad coupons error:", res.status);
      break;
    }

    const data = await res.json();
    const batch = data.results || [];
    all.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

async function fetchAdmitadCampaigns(accessToken: string): Promise<any[]> {
  // Fetch affiliate programs/campaigns
  const res = await fetch(`${ADMITAD_API_BASE}/advcampaigns/?limit=50&offset=0`, {
    headers: { "Authorization": `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    console.error("Admitad campaigns error:", res.status);
    return [];
  }

  const data = await res.json();
  return data.results || [];
}

function mapAdmitadCampaignRow(
  c: Record<string, unknown>,
  campaignId: string,
  marketplace: Marketplace,
) {
  const id = String(c.id ?? campaignId);
  const name = (c.name as string) || (marketplace === "allegro" ? "Allegro" : "AliExpress");
  const siteUrl = (c.site_url as string) || (c.goto_link as string) || "";
  const tracking = String(c.goto_link ?? c.site_url ?? "").trim() || siteUrl;
  return {
    external_id: `campaign-${id}`,
    marketplace,
    name,
    description: (c.description as string) || (c.advcampaign_description as string) || "",
    image_url: (c.image as string) || (c.logo as string) || null,
    product_url: siteUrl,
    tracking_url: tracking,
    category: marketplace === "allegro" ? "Allegro" : "AliExpress",
    price_pln: null,
    commission_percent: (c as { actions?: { payment?: string }[] }).actions?.[0]?.payment
      ? parseFloat(String((c as { actions: { payment: string }[] }).actions[0].payment))
      : null,
    commission_pln: null,
    currency: "PLN",
    source_network: "admitad",
    metadata: { campaign_id: id, kind: "advcampaign" },
  };
}

async function fetchAdmitadProducts(
  accessToken: string,
  campaignId: string,
  marketplace: Marketplace,
): Promise<any[]> {
  const coupons = await fetchAdmitadCoupons(accessToken, campaignId, 100);

  if (!coupons.length) {
    const campaigns = await fetchAdmitadCampaigns(accessToken);
    const filtered = campaignId
      ? campaigns.filter((c: Record<string, unknown>) => String(c.id) === String(campaignId))
      : campaigns.filter((c: Record<string, unknown>) => {
          return detectMarketplace(String(c.name ?? ""), String(c.site_url ?? "")) === marketplace;
        });
    if (filtered.length) {
      return filtered.map((c: Record<string, unknown>) =>
        mapAdmitadCampaignRow(c, campaignId || String(c.id), marketplace)
      );
    }
  }

  return coupons
    .map((c: Record<string, unknown>) => {
      const m = detectMarketplace(
        String(c.name ?? ""),
        String((c.campaign as { name?: string })?.name ?? ""),
        String(c.goto_link ?? ""),
      ) ?? marketplace;
      if (m !== marketplace) return null;
      const tracking = firstHttpUrl(
        deepHttpUrl(c),
        c.goto_link,
        c.gotolink,
        c.promocode_link,
        (c.campaign as { goto_link?: string })?.goto_link,
      );
      return {
        external_id: String(c.id),
        marketplace: m,
        name: (c.name as string) || (c.short_name as string) || (m === "allegro" ? "Oferta Allegro" : "Oferta AliExpress"),
        description: (c.description as string) || "",
        image_url: (c.campaign as { logo?: string })?.logo || null,
        product_url: c.goto_link || c.promocode_link || null,
        tracking_url: tracking || null,
        category: m === "allegro" ? "Allegro" : "AliExpress",
        price_pln: null,
        commission_percent: (c.campaign as { max_profit?: { amount?: string } })?.max_profit?.amount
          ? parseFloat(String((c.campaign as { max_profit: { amount: string } }).max_profit.amount))
          : null,
        commission_pln: null,
        currency: "PLN",
        source_network: "admitad",
        metadata: {
          campaign_id: (c.campaign as { id?: string })?.id,
          campaign_name: (c.campaign as { name?: string })?.name,
          promocode: c.promocode,
          discount: c.discount,
          date_start: c.date_start,
          date_end: c.date_end,
          species: c.species,
        },
      };
    })
    .filter(Boolean);
}

async function fetchAdmitadMarketplaces(
  accessToken: string,
  aliCampaignId: string,
  allegroCampaignId: string,
): Promise<any[]> {
  const out: any[] = [];
  if (aliCampaignId) out.push(...await fetchAdmitadProducts(accessToken, aliCampaignId, "aliexpress"));
  else out.push(...await fetchAdmitadProducts(accessToken, "", "aliexpress"));
  if (allegroCampaignId) out.push(...await fetchAdmitadProducts(accessToken, allegroCampaignId, "allegro"));
  else out.push(...await fetchAdmitadProducts(accessToken, "", "allegro"));
  return out;
}

async function fetchMyLeadProducts(
  apiKey: string,
  campaignId: string,
  defaultMarketplace: Marketplace | null = null,
): Promise<any[]> {
  const offers: Record<string, unknown>[] = [];
  const page = async (pageParam: string | null): Promise<void> => {
    const params = new URLSearchParams({ api_key: apiKey });
    if (campaignId) params.set("campaign_id", campaignId);
    if (pageParam) params.set("page", pageParam);
    const res = await fetch(`${MYLEAD_API_BASE}/offers?${params}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      console.error("MyLead products error:", res.status, await res.text());
      return;
    }
    const data = await res.json();
    const items = Array.isArray(data) ? data : (data.offers ?? data.data ?? []);
    offers.push(...items);
    const next = data?.meta?.next_page ?? data?.next_page ?? null;
    if (next && typeof next === "string" && next !== pageParam) await page(next);
  };
  await page(null);

  const mapped = offers.map((o: Record<string, unknown>) => {
    const m =
      detectMarketplace(
        String(o.name ?? ""),
        String(o.title ?? ""),
        String(o.url ?? ""),
        String(o.category ?? ""),
        String(o.tracking_url ?? ""),
      ) ?? defaultMarketplace;
    if (!m) return null;
    return {
    external_id: String(o.id || o.offer_id),
    marketplace: m,
    name: o.name || o.title || (m === "allegro" ? "Oferta Allegro" : "Oferta AliExpress"),
    description: o.description || o.short_description || "",
    image_url: o.image || o.logo || o.thumbnail || null,
    product_url: o.url || o.tracking_url || null,
    tracking_url: firstHttpUrl(deepHttpUrl(o), o.tracking_url, o.affiliate_url, o.url, o.link) || null,
    category: m === "allegro" ? "Allegro" : "AliExpress",
    price_pln: o.price ? parseFloat(String(o.price)) : null,
    commission_percent: o.commission ? parseFloat(String(o.commission)) : null,
    commission_pln: o.payout ? parseFloat(String(o.payout)) : null,
    currency: o.currency || "PLN",
    source_network: "mylead",
    metadata: {
      campaign_id: o.campaign_id || campaignId,
      offer_type: o.type,
      epays: o.epays,
    },
  };
  });
  return mapped.filter(Boolean);
}

async function fetchMyLeadMarketplaces(
  apiKey: string,
  aliCampaignId: string,
  allegroCampaignId: string,
): Promise<any[]> {
  const batch = await fetchMyLeadProducts(apiKey, "");
  if (aliCampaignId) {
    batch.push(...await fetchMyLeadProducts(apiKey, aliCampaignId, "aliexpress"));
  }
  if (allegroCampaignId) {
    batch.push(...await fetchMyLeadProducts(apiKey, allegroCampaignId, "allegro"));
  }
  const seen = new Set<string>();
  return batch.filter((o) => {
    const k = `${o.source_network}:${o.external_id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

async function fetchTradeDoublerAffiliateOffers(
  token: string,
  siteId: string,
  manualProgramIds: string[],
): Promise<any[]> {
  const res = await fetch(
    `https://api.tradedoubler.com/1.0/vouchers.json?token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(25_000) },
  );
  if (!res.ok) {
    console.error("tradedoubler vouchers:", res.status, await res.text());
    return [];
  }
  const data = await res.json();
  const items: Record<string, unknown>[] = Array.isArray(data) ? data : (data.vouchers ?? data.items ?? []);
  const out: any[] = [];
  for (const v of items) {
    const pid = String(v.programId ?? (v.program as { id?: string })?.id ?? "");
    if (manualProgramIds.length && !manualProgramIds.includes(pid)) continue;
    const programName = String(v.programName ?? (v.program as { name?: string })?.name ?? "");
    const m = detectMarketplace(programName, String(v.title ?? ""), String(v.description ?? ""));
    if (!m) continue;
    const track = String(
      v.defaultTrackUri ?? v.defaultTrackingUrl ?? v.trackingUrl ?? v.url ?? "",
    ).trim();
    const fallback = pid && siteId
      ? `https://clk.tradedoubler.com/click?p=${pid}&a=${encodeURIComponent(siteId)}`
      : "";
    out.push({
      external_id: `td-${pid}-${v.id ?? v.code ?? v.title}`,
      marketplace: m,
      name: String(v.title ?? v.description ?? programName) || (m === "allegro" ? "Promocja Allegro" : "Promocja AliExpress"),
      description: String(v.description ?? "") || null,
      image_url: (typeof v.logoPath === "string" && v.logoPath) ? v.logoPath : null,
      product_url: track || fallback,
      tracking_url: track || fallback,
      category: m === "allegro" ? "Allegro" : "AliExpress",
      price_pln: null,
      commission_percent: null,
      commission_pln: null,
      currency: "PLN",
      source_network: "tradedoubler",
      metadata: { program_id: pid, program_name: programName, code: v.code },
    });
  }
  return out;
}

function suggestPointsPrice(
  product: { price_pln?: number | null; commission_percent?: number | null },
  defaultPoints: number,
  defaultCommissionPct: number,
): number {
  const price = product.price_pln != null ? Number(product.price_pln) : NaN;
  const comm = product.commission_percent != null
    ? Number(product.commission_percent)
    : defaultCommissionPct;
  if (Number.isFinite(price) && price > 0 && Number.isFinite(comm) && comm > 0) {
    return Math.max(50, Math.round(price * comm * 8));
  }
  return defaultPoints;
}

function appendTrackingParams(baseUrl: string, network: string, subid: string): string {
  if (!baseUrl) return "";
  try {
    const u = new URL(baseUrl);
    if (network === "admitad") {
      u.searchParams.set("subid", subid);
    } else if (network === "mylead") {
      u.searchParams.set("ml_sub1", subid);
      u.searchParams.set("subid", subid);
    } else {
      u.searchParams.set("subid", subid);
    }
    return u.toString();
  } catch {
    const sep = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${sep}subid=${encodeURIComponent(subid)}`;
  }
}

// Sync products into the database (upsert by external_id + source_network)
const AFFILIATE_SYNC_MAX_TRANSLATE_NAMES = 48;
const AFFILIATE_SYNC_DB_CHUNK = 25;

async function syncOffersToDb(
  supabase: any,
  products: any[],
  defaultPointsPrice: number,
  defaultCommissionPct: number,
  autoActivate: boolean,
  translatePl: boolean,
) {
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let skippedNoTracking = 0;
  const insertErrors: string[] = [];
  let translationSkipped = 0;

  const prepared: any[] = [];
  for (const p of products) {
    const tracking = normalizeTrackingUrl(p.tracking_url) || normalizeTrackingUrl(p.product_url);
    if (!tracking) {
      skipped++;
      skippedNoTracking++;
      continue;
    }
    p.tracking_url = tracking;
    prepared.push(p);
  }

  const networks = [...new Set(prepared.map((p) => p.source_network).filter(Boolean))];
  const existingByKey = new Map<string, { id: string; points_price?: number; status?: string }>();
  if (networks.length > 0) {
    const { data: existingRows } = await supabase
      .from("affiliate_offers")
      .select("id, external_id, source_network, points_price, status")
      .in("source_network", networks);
    for (const row of existingRows ?? []) {
      if (row?.external_id) {
        existingByKey.set(`${row.source_network}:${row.external_id}`, row);
      }
    }
  }

  let translateBudget = translatePl
    ? Math.min(AFFILIATE_SYNC_MAX_TRANSLATE_NAMES, prepared.length)
    : 0;

  for (const p of prepared) {
    if (translatePl) {
      if (translateBudget > 0 && !looksPolish(p.name)) {
        p.name = (await translateToPolishIfNeeded(p.name, true)) ?? p.name;
        translateBudget--;
      } else if (translatePl && !looksPolish(p.name)) {
        translationSkipped++;
      }
    }
  }

  const now = new Date().toISOString();
  const inserts: Record<string, unknown>[] = [];
  const updates: { id: string; row: Record<string, unknown> }[] = [];

  for (const p of prepared) {
    const key = `${p.source_network}:${p.external_id}`;
    const existing = existingByKey.get(key);
    const baseRow = {
      name: p.name,
      description: p.description,
      image_url: p.image_url,
      tracking_url: p.tracking_url,
      product_url: p.product_url,
      price_pln: p.price_pln,
      commission_percent: p.commission_percent,
      commission_pln: p.commission_pln,
      marketplace: p.marketplace ?? "aliexpress",
      category: p.category,
      last_synced_at: now,
      updated_date: now,
      metadata: p.metadata,
    };

    if (existing?.id) {
      updates.push({ id: existing.id, row: baseRow });
    } else {
      const status = autoActivate ? "active" : "pending";
      const pointsPrice = suggestPointsPrice(p, defaultPointsPrice, defaultCommissionPct);
      inserts.push({
        ...baseRow,
        tracking_url: p.tracking_url || p.product_url,
        external_id: p.external_id,
        source_network: p.source_network,
        points_price: pointsPrice,
        currency: p.currency,
        status,
        imported_at: now,
      });
    }
  }

  for (let i = 0; i < updates.length; i += AFFILIATE_SYNC_DB_CHUNK) {
    const chunk = updates.slice(i, i + AFFILIATE_SYNC_DB_CHUNK);
    await Promise.all(chunk.map(async ({ id, row }) => {
      const { error } = await supabase.from("affiliate_offers").update(row).eq("id", id);
      if (!error) updated++;
      else if (insertErrors.length < 5) insertErrors.push(`${id}: ${error.message}`);
    }));
  }

  for (let i = 0; i < inserts.length; i += AFFILIATE_SYNC_DB_CHUNK) {
    const chunk = inserts.slice(i, i + AFFILIATE_SYNC_DB_CHUNK);
    const { error } = await supabase.from("affiliate_offers").insert(chunk);
    if (!error) {
      inserted += chunk.length;
    } else {
      for (const row of chunk) {
        const { error: oneErr } = await supabase.from("affiliate_offers").insert(row);
        if (!oneErr) inserted++;
        else {
          skipped++;
          const msg = `${row.external_id}: ${oneErr.message}`;
          console.error("affiliate_offers insert:", msg);
          if (insertErrors.length < 5) insertErrors.push(msg);
        }
      }
    }
  }

  return {
    inserted,
    updated,
    skipped,
    skippedNoTracking,
    insertErrors,
    translation_skipped: translationSkipped,
  };
}

// ── Main handler ─────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (!["GET", "POST", "PUT", "DELETE"].includes(req.method)) {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  const url = new URL(req.url);
  let action = url.searchParams.get("action") || "";
  let bodyJson: Record<string, unknown> | null = null;
  if (!action && (req.method === "POST" || req.method === "PUT")) {
    bodyJson = await req.json().catch(() => ({}));
    action = String(bodyJson?.action ?? "products");
  }
  if (!action) action = "products";
  if (action !== "sync") {
    const originFail = requireAllowedOrigin(req, methods);
    if (originFail) return originFail;
  }

  try {
    const authHeader = req.headers.get("Authorization");

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // ── Sync: tylko moderator (JWT) lub cron (X-Sync-Cron-Secret) ──
    if (action === "sync") {
      const authz = await authorizePrivilegedSync(req);
      if (!authz.authorized) {
        return new Response(JSON.stringify({ error: authz.error }), {
          status: authz.status, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      // Fetch all affiliate_* settings
      const { data: settings } = await serviceClient
        .from("site_settings")
        .select("setting_key, setting_value")
        .like("setting_key", "affiliate_%");

      const getSetting = (key: string, def = "") =>
        settings?.find(s => s.setting_key === key)?.setting_value || def;

      const syncEnabled = getSetting("affiliate_sync_enabled", "true") !== "false";
      if (!syncEnabled) {
        return new Response(JSON.stringify({
          ok: true,
          message: "Import wyłączony w ustawieniach (affiliate_sync_enabled). Włącz synchronizację, aby pobierać oferty.",
          total_fetched: 0,
          inserted: 0,
          updated: 0,
          skipped: 0,
          skipped_no_tracking_url: 0,
          networks: [],
          pending_review: false,
        }), {
          status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const defaultPoints = parseInt(getSetting("affiliate_default_points_price", "500"), 10) || 500;
      const defaultCommissionPct = parseFloat(getSetting("affiliate_default_commission_percent", "5")) || 5;
      const autoActivate = getSetting("affiliate_auto_import_enabled", "false") === "true";
      // Klucze sieci (wspólne z sekcją Cashback)
      const { data: netSettings } = await serviceClient
        .from("site_settings")
        .select("setting_key, setting_value")
        .in("setting_key", [
          "admitad_client_id", "admitad_client_secret", "admitad_scope",
          "admitad_aliexpress_campaign_id", "admitad_allegro_campaign_id",
          "mylead_api_key", "mylead_campaign_id", "mylead_allegro_campaign_id",
          "tradedoubler_vouchers_token", "tradedoubler_api_token", "tradedoubler_site_id",
          "cashback_sync_program_ids_tradedoubler", "affiliate_sync_tradedoubler",
          "cashback_translate_to_pl",
          "affiliate_translate_to_pl",
          "admitad_website_id",
        ]);

      const getNetSetting = (key: string, def = "") =>
        netSettings?.find(s => s.setting_key === key)?.setting_value || def;

      const affTranslate = getNetSetting("affiliate_translate_to_pl", "");
      const translatePl = affTranslate === "false"
        ? false
        : affTranslate === "true" || getNetSetting("cashback_translate_to_pl", "true") === "true";

      const allProducts: any[] = [];
      const syncSummary: any[] = [];

      // ── Admitad (gdy są klucze — niezależnie od affiliate_active_network) ──
      const clientId = getNetSetting("admitad_client_id");
      const clientSecret = getNetSetting("admitad_client_secret");
      const scope = getNetSetting(
        "admitad_scope",
        "coupons advcampaigns websites deeplink_generator",
      );
      const admitadWebsiteId = getNetSetting("admitad_website_id", "");
      let admitadTokenForEnrich: string | null = null;
      const admitadAliCampaignId = getNetSetting("admitad_aliexpress_campaign_id");
      const admitadAllegroCampaignId = getNetSetting("admitad_allegro_campaign_id");

      if (clientId && clientSecret) {
        try {
          const token = await getAdmitadAccessToken(clientId, clientSecret, scope);
          if (token) {
            admitadTokenForEnrich = token;
            const products = await fetchAdmitadMarketplaces(token, admitadAliCampaignId, admitadAllegroCampaignId);
            allProducts.push(...products);
            syncSummary.push({
              network: "admitad",
              fetched: products.length,
              status: products.length ? "ok" : "empty",
              hint: products.length ? undefined : "Brak kuponów — ustaw ID kampanii AliExpress lub dodaj aktywne kupony w Admitad.",
            });
          } else {
            syncSummary.push({
              network: "admitad",
              fetched: 0,
              status: "auth_error",
              hint: "Nieprawidłowy Client ID/Secret lub scope (np. coupons advcampaigns websites).",
            });
          }
        } catch (err) {
          console.error("Admitad sync error:", err);
          syncSummary.push({ network: "admitad", fetched: 0, status: "error", message: String(err) });
        }
      } else {
        syncSummary.push({
          network: "admitad",
          fetched: 0,
          status: "not_configured",
          hint: "Zapisz admitad_client_id i admitad_client_secret (Ustawienia → AliExpress lub Cashback).",
        });
      }

      // ── MyLead ──
      const apiKey = getNetSetting("mylead_api_key");
      const myleadAliCampaignId = getNetSetting("mylead_campaign_id");
      const myleadAllegroCampaignId = getNetSetting("mylead_allegro_campaign_id");

      if (apiKey) {
        try {
          const products = await fetchMyLeadMarketplaces(apiKey, myleadAliCampaignId, myleadAllegroCampaignId);
          allProducts.push(...products);
          syncSummary.push({
            network: "mylead",
            fetched: products.length,
            status: products.length ? "ok" : "empty",
            hint: products.length ? undefined : "Brak ofert — sprawdź mylead_campaign_id lub panel MyLead.",
          });
        } catch (err) {
          console.error("MyLead sync error:", err);
          syncSummary.push({ network: "mylead", fetched: 0, status: "error", message: String(err) });
        }
      } else {
        syncSummary.push({
          network: "mylead",
          fetched: 0,
          status: "not_configured",
          hint: "Zapisz mylead_api_key w ustawieniach AliExpress.",
        });
      }

      const syncTd = getSetting("affiliate_sync_tradedoubler", "true") === "true";
      const tdToken = getNetSetting("tradedoubler_vouchers_token") || getNetSetting("tradedoubler_api_token");
      const tdSiteId = getNetSetting("tradedoubler_site_id");
      const tdProgramIds = getNetSetting("cashback_sync_program_ids_tradedoubler")
        .split(",").map((s) => s.trim()).filter(Boolean);

      if (syncTd && tdToken && tdSiteId) {
        try {
          const tdProducts = await fetchTradeDoublerAffiliateOffers(tdToken, tdSiteId, tdProgramIds);
          allProducts.push(...tdProducts);
          syncSummary.push({
            network: "tradedoubler",
            fetched: tdProducts.length,
            status: tdProducts.length ? "ok" : "empty",
            hint: tdProducts.length ? undefined : "Brak kuponów TD dla Allegro/AliExpress — sprawdź programy w TradeDoubler.",
          });
        } catch (err) {
          console.error("TradeDoubler affiliate sync:", err);
          syncSummary.push({ network: "tradedoubler", fetched: 0, status: "error", message: String(err) });
        }
      } else if (syncTd) {
        syncSummary.push({
          network: "tradedoubler",
          fetched: 0,
          status: "not_configured",
          hint: "Ustaw tradedoubler_site_id i token VOUCHERS (Ustawienia → TradeDoubler / Cashback).",
        });
      }

      await enrichAffiliateProductsTracking(allProducts, {
        admitadToken: admitadTokenForEnrich,
        admitadWebsiteId,
        maxDeeplinks: Math.min(50, Math.max(15, 120 - allProducts.length)),
      });

      // Sync to database
      const { inserted, updated, skipped, skippedNoTracking, insertErrors, translation_skipped } = await syncOffersToDb(
        serviceClient,
        allProducts,
        defaultPoints,
        defaultCommissionPct,
        autoActivate,
        translatePl,
      );

      // Update last sync timestamp
      await serviceClient.from("site_settings").upsert({
        setting_key: "affiliate_last_sync_at",
        setting_value: new Date().toISOString(),
        setting_type: "string",
        category: "affiliate",
        updated_date: new Date().toISOString(),
      }, { onConflict: "setting_key" });

      return new Response(JSON.stringify({
        ok: true,
        synced_at: new Date().toISOString(),
        total_fetched: allProducts.length,
        inserted,
        updated,
        skipped,
        skipped_no_tracking_url: skippedNoTracking,
        insert_errors: insertErrors,
        pending_review: !autoActivate,
        translation_enabled: translatePl,
        translation_skipped,
        networks: syncSummary,
        hint: skippedNoTracking > 0
          ? "Część ofert nie ma linku śledzącego — w Admitad dołącz kampanie do konta, ustaw admitad_website_id i scope z deeplink_generator, potem importuj ponownie."
          : insertErrors.length
            ? "Błędy zapisu do bazy — upewnij się, że migracje affiliate_offers są wdrożone na VPS."
            : undefined,
      }), { status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" } });
    }

    // ── Auth required for all other actions ──
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── PRODUCTS: list active affiliate offers ──
    if (action === "products") {
      const marketplace = url.searchParams.get("marketplace");
      const searchRaw = (url.searchParams.get("q") || url.searchParams.get("search") || "").trim();
      let q = serviceClient
        .from("affiliate_offers")
        .select("*")
        .eq("status", "active");
      if (marketplace === "aliexpress" || marketplace === "allegro") {
        q = q.eq("marketplace", marketplace);
      }
      if (searchRaw.length >= 2) {
        const safe = searchRaw.replace(/[%_,()]/g, " ").slice(0, 80);
        q = q.or(`name.ilike.%${safe}%,description.ilike.%${safe}%`);
      }
      const { data: offers, error } = await q
        .order("is_featured", { ascending: false })
        .order("created_date", { ascending: false })
        .limit(120);

      if (error) throw error;

      return new Response(JSON.stringify({ offers: offers || [] }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── ADMIN: list all offers (including pending) ──
    if (action === "admin-list") {
      const { data: profile } = await serviceClient
        .from("user_profiles")
        .select("is_moderator")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.is_moderator) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const { data: offers, error } = await serviceClient
        .from("affiliate_offers")
        .select("*")
        .order("created_date", { ascending: false })
        .limit(500);

      if (error) throw error;

      return new Response(JSON.stringify({ offers: offers || [] }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── ADMIN: update offer ──
    if (action === "admin-update" && req.method === "POST") {
      const { data: profile } = await serviceClient
        .from("user_profiles")
        .select("is_moderator")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.is_moderator) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const body = await req.json();
      const { id, ...updates } = body;
      if (!id) {
        return new Response(JSON.stringify({ error: "Missing id" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      updates.updated_date = new Date().toISOString();

      const { error } = await serviceClient
        .from("affiliate_offers")
        .update(updates)
        .eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ ok: true }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

  // ── ADMIN: publikuj całą kolejkę pending (bez wielkiego payloadu ids) ──
    if (action === "admin-activate-pending" && req.method === "POST") {
      const denied = await denyUnlessAdmin(serviceClient, user.id, req, methods);
      if (denied) return denied;

      const body = await req.json().catch(() => ({}));
      const marketplace = body.marketplace != null ? String(body.marketplace) : null;
      const limit = Math.min(2000, Math.max(1, Number(body.limit) || 500));

      const { data, error } = await serviceClient.rpc("admin_activate_pending_affiliate_offers", {
        p_admin_id: user.id,
        p_marketplace: marketplace,
        p_limit: limit,
      });
      if (error) throw error;

      return new Response(JSON.stringify(data ?? { ok: true }), {
        status: 200,
        headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── ADMIN: bulk update offers (status / featured) ──
    if (action === "admin-bulk-update" && req.method === "POST") {
      const denied = await denyUnlessAdmin(serviceClient, user.id, req, methods);
      if (denied) return denied;

      const body = await req.json();
      const ids = Array.isArray(body.ids)
        ? body.ids.map((id: unknown) => String(id)).filter((id: string) => AFFILIATE_ID_UUID_RE.test(id))
        : [];
      if (!ids.length) {
        return new Response(JSON.stringify({ error: "Brak poprawnych ids (uuid)" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const patch: Record<string, unknown> = { updated_date: new Date().toISOString() };
      if (body.status) patch.status = String(body.status);
      if (typeof body.is_featured === "boolean") patch.is_featured = body.is_featured;

      let updatedCount = 0;
      for (let i = 0; i < ids.length; i += BULK_UPDATE_CHUNK) {
        const chunk = ids.slice(i, i + BULK_UPDATE_CHUNK);
        const { error } = await serviceClient.from("affiliate_offers").update(patch).in("id", chunk);
        if (error) throw error;
        updatedCount += chunk.length;
      }

      return new Response(JSON.stringify({
        ok: true,
        count: updatedCount,
        requested: ids.length,
      }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── ADMIN: delete offer ──
    if (action === "admin-delete" && req.method === "POST") {
      const { data: profile } = await serviceClient
        .from("user_profiles")
        .select("is_moderator")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.is_moderator) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const { id } = await req.json();
      if (!id) {
        return new Response(JSON.stringify({ error: "Missing id" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const { error } = await serviceClient
        .from("affiliate_offers")
        .delete()
        .eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ ok: true }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── ADMIN: approve/reject order ──
    if (action === "admin-approve-order" && req.method === "POST") {
      const { data: profile } = await serviceClient
        .from("user_profiles")
        .select("is_moderator")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.is_moderator) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const { order_id, status, admin_notes, order_number } = await req.json();
      if (!order_id || !status) {
        return new Response(JSON.stringify({ error: "Missing params" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const updates: any = {
        status,
        updated_date: new Date().toISOString(),
      };
      if (admin_notes) updates.admin_notes = admin_notes;
      if (order_number) updates.order_number = order_number;

      const { error } = await serviceClient
        .from("affiliate_orders")
        .update(updates)
        .eq("id", order_id);

      if (error) throw error;

      // If order is rejected, refund points
      if (status === "rejected") {
        const { data: order } = await serviceClient
          .from("affiliate_orders")
          .select("user_id, points_paid, product_name")
          .eq("id", order_id)
          .maybeSingle();

        if (order && order.points_paid > 0) {
          await serviceClient.rpc("award_points_for_user", {
            p_user_id: order.user_id,
            p_amount: order.points_paid,
            p_type: "refund",
            p_description: `Zwrot: odrzucone zamówienie — ${order.product_name}`,
            p_reference_id: order_id,
          });
        }
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── ADMIN: list all orders ──
    if (action === "admin-orders") {
      const { data: profile } = await serviceClient
        .from("user_profiles")
        .select("is_moderator")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.is_moderator) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const { data: orders, error } = await serviceClient
        .from("affiliate_orders")
        .select("*")
        .order("created_date", { ascending: false })
        .limit(200);

      if (error) throw error;

      return new Response(JSON.stringify({ orders: orders || [] }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── USER: list own orders ──
    if (action === "my-orders") {
      const { data: orders, error } = await serviceClient
        .from("affiliate_orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_date", { ascending: false })
        .limit(50);

      if (error) throw error;

      return new Response(JSON.stringify({ orders: orders || [] }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── USER: link śledzący (zakup na AliExpress / Allegro, prowizja afiliacyjna) ──
    if (action === "affiliate-redirect" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const offer_id = body.offer_id as string | undefined;
      if (!offer_id) {
        return new Response(JSON.stringify({ error: "Missing offer_id" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const { data: offer, error: offerError } = await serviceClient
        .from("affiliate_offers")
        .select("*")
        .eq("id", offer_id)
        .maybeSingle();

      if (offerError || !offer) {
        return new Response(JSON.stringify({ error: "Offer not found" }), {
          status: 404, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }
      if (offer.status !== "active") {
        return new Response(JSON.stringify({ error: "Offer is not available" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const { data: profile } = await serviceClient
        .from("user_profiles")
        .select("is_blocked")
        .eq("id", user.id)
        .maybeSingle();
      if (profile?.is_blocked) {
        return new Response(JSON.stringify({ error: "Account is blocked" }), {
          status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const clickId = crypto.randomUUID();
      const subid = clickId.replace(/-/g, "").slice(0, 24);
      const trackingUrl = appendTrackingParams(offer.tracking_url || offer.product_url || "", offer.source_network || "", subid);
      if (!trackingUrl || !/^https?:\/\//i.test(trackingUrl)) {
        return new Response(JSON.stringify({ error: "Brak aktywnego linku partnerskiego dla tej oferty." }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      await serviceClient.from("affiliate_orders").insert({
        id: clickId,
        user_id: user.id,
        offer_id: offer.id,
        product_name: offer.name,
        product_image: offer.image_url,
        tracking_url: trackingUrl,
        points_paid: 0,
        cash_price_pln: offer.price_pln,
        commission_pln: offer.commission_pln,
        status: "redirect",
        source_network: offer.source_network,
        created_by: user.id,
      });

      return new Response(JSON.stringify({
        tracking_url: trackingUrl,
        marketplace: offer.marketplace || "aliexpress",
        offer_name: offer.name,
      }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    // ── USER: place order for affiliate offer (punkty — legacy) ──
    if (action === "place-order" && req.method === "POST") {
      const body = await req.json();
      const { offer_id, shipping_address, user_notes } = body;

      if (!offer_id) {
        return new Response(JSON.stringify({ error: "Missing offer_id" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      // Fetch offer
      const { data: offer, error: offerError } = await serviceClient
        .from("affiliate_offers")
        .select("*")
        .eq("id", offer_id)
        .maybeSingle();

      if (offerError || !offer) {
        return new Response(JSON.stringify({ error: "Offer not found" }), {
          status: 404, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      if (offer.status !== "active") {
        return new Response(JSON.stringify({ error: "Offer is not available" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      // Fetch user profile
      const { data: profile, error: profileError } = await serviceClient
        .from("user_profiles")
        .select("points_balance, is_blocked, referral_code")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError || !profile) {
        return new Response(JSON.stringify({ error: "Profile not found" }), {
          status: 404, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      if (profile.is_blocked) {
        return new Response(JSON.stringify({ error: "Account is blocked" }), {
          status: 403, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      const price = Number(offer.points_price);
      const balance = Number(profile.points_balance);

      if (balance < price) {
        return new Response(JSON.stringify({ error: "Insufficient points" }), {
          status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
        });
      }

      // Deduct points atomically
      const { data: newBalance, error: spendError } = await userClient.rpc("spend_points", {
        p_amount: price,
        p_type: "affiliate_order",
        p_description: `Zamówienie: ${offer.name}`,
        p_reference_id: offer.id,
      });

      if (spendError) throw spendError;

      // Create affiliate order (tracking URL z subid dopiero po znanym id zamówienia)
      const { data: order, error: orderError } = await serviceClient
        .from("affiliate_orders")
        .insert({
          user_id: user.id,
          offer_id: offer.id,
          product_name: offer.name,
          product_image: offer.image_url,
          tracking_url: offer.tracking_url || "",
          points_paid: price,
          cash_price_pln: offer.price_pln,
          commission_pln: offer.commission_pln,
          status: "pending",
          shipping_address: shipping_address || null,
          user_notes: user_notes || null,
          source_network: offer.source_network,
          created_by: user.id,
        })
        .select()
        .single();

      if (orderError) {
        // Refund points
        await serviceClient.rpc("award_points_for_user", {
          p_user_id: user.id,
          p_amount: price,
          p_type: "refund",
          p_description: `Zwrot: błąd zamówienia — ${offer.name}`,
          p_reference_id: offer.id,
        });
        throw orderError;
      }

      const subid = String(order.id).replace(/-/g, "").slice(0, 24);
      const trackingUrl = appendTrackingParams(offer.tracking_url || "", offer.source_network || "", subid);
      if (trackingUrl) {
        await serviceClient
          .from("affiliate_orders")
          .update({ tracking_url: trackingUrl, updated_date: new Date().toISOString() })
          .eq("id", order.id);
      }

      return new Response(JSON.stringify({
        success: true,
        order_id: order.id,
        new_balance: newBalance,
        tracking_url: trackingUrl,
        product_name: offer.name,
      }), {
        status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("proxy-affiliate-products error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }
});
