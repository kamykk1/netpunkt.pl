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

const methods = "POST, OPTIONS";
const BUCKET = "shop-products";

async function mirrorImages(
  service: ReturnType<typeof createClient>,
  urls: string[],
  importKey: string,
): Promise<string[]> {
  const out: string[] = [];
  for (const remote of urls.slice(0, 8)) {
    if (!remote?.startsWith("http")) continue;
    try {
      const res = await fetch(remote, {
        headers: { "User-Agent": "Mozilla/5.0 Chrome/120" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        out.push(remote);
        continue;
      }
      const ct = res.headers.get("content-type") || "image/jpeg";
      if (!ct.includes("image")) {
        out.push(remote);
        continue;
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > 5_000_000) {
        out.push(remote);
        continue;
      }
      const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
      const path = `imports/${importKey}/${crypto.randomUUID()}.${ext}`;
      const { error } = await service.storage.from(BUCKET).upload(path, buf, {
        contentType: ct,
        upsert: true,
      });
      if (error) {
        out.push(remote);
        continue;
      }
      const { data } = service.storage.from(BUCKET).getPublicUrl(path);
      out.push(data.publicUrl);
    } catch {
      out.push(remote);
    }
  }
  return out.length ? out : urls;
}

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
    let gallery_images = draft.gallery_images;
    let image_url = draft.image_url;

    if (body.mirror_images !== false && gallery_images.length > 0) {
      const importKey = crypto.randomUUID().slice(0, 12);
      gallery_images = await mirrorImages(service, gallery_images, importKey);
      image_url = gallery_images[0] ?? image_url;
      if (gallery_images.some((u, i) => u !== draft.gallery_images[i])) {
        draft.warnings.push("Część zdjęć zapisano lokalnie w bucket shop-products.");
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        product_type: portal === "custom" ? "custom" : portal,
        name: draft.name,
        description: draft.description,
        image_url,
        gallery_images,
        source_url: draft.source_url,
        source_portal: draft.source_portal,
        external_item_id: draft.external_item_id,
        source_price_text: draft.source_price_text,
        aliexpress_url: portal === "aliexpress" ? draft.source_url : null,
        warnings: draft.warnings,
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