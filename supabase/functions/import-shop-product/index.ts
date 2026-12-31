import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { requireAdminUser } from "../_shared/requireAdminUser.ts";
import {
  fetchAndParseMarketplaceProduct,
  normalizePortal,
  type MarketplacePortal,
} from "../_shared/marketplaceProductImport.ts";
import {
  enrichMarketplaceProductMedia,
  loadShopMediaSyncOptions,
} from "../_shared/shopProductMediaSync.ts";
import { computeMarketplacePointsPrice, loadMarketplacePricingSettings } from "../_shared/marketplaceShopPricing.ts";

const methods = "POST, OPTIONS";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: buildCorsHeaders(req, methods) });
  }
  const originBlock = requireAllowedOrigin(req);
  if (originBlock) return originBlock;

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user?.id) {
    return new Response(JSON.stringify({ error: "Invalid session" }), {
      status: 401,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  const service = createClient(supabaseUrl, serviceKey);
  const admin = await requireAdminUser(service, userData.user.id);
  if (!admin.ok) {
    return new Response(JSON.stringify({ error: admin.error }), {
      status: admin.status,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  let body: { portal?: string; item_id_or_url?: string; mirror_images?: boolean };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  const portal = normalizePortal(body.portal) as MarketplacePortal | null;
  const itemIdOrUrl = (body.item_id_or_url || "").trim();
  if (!portal) {
    return new Response(JSON.stringify({ error: "Nieznany portal (aliexpress, temu, allegro, custom)" }), {
      status: 400,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  try {
    const draft = await fetchAndParseMarketplaceProduct(portal, itemIdOrUrl);
    const syncOpts = await loadShopMediaSyncOptions(service);
    const enriched = await enrichMarketplaceProductMedia(service, draft, portal, {
      ...syncOpts,
      mirrorImages: body.mirror_images !== false,
    });

    let suggested_points_price: number | null = null;
    if (draft.source_price_text) {
      const pricing = await loadMarketplacePricingSettings(service);
      const computed = computeMarketplacePointsPrice(draft.source_price_text, pricing);
      suggested_points_price = computed?.points ?? null;
    }

    return new Response(
      JSON.stringify({
        ok: true,
        product_type: portal === "custom" ? "custom" : portal,
        name: enriched.name,
        description: enriched.description,
        image_url: enriched.image_url,
        gallery_images: enriched.gallery_images,
        gallery_image_meta: enriched.gallery_image_meta,
        suggested_points_price,
        source_url: draft.source_url,
        source_portal: draft.source_portal,
        external_item_id: draft.external_item_id,
        source_price_text: draft.source_price_text,
        aliexpress_url: portal === "aliexpress" ? draft.source_url : null,
        warnings: enriched.warnings,
        imported_at: new Date().toISOString(),
      }),
      { status: 200, headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" } },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Import failed";
    return new Response(JSON.stringify({ error: msg }), {
      status: 422,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }
});