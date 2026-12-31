import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { requireAdminUser } from "../_shared/requireAdminUser.ts";
import { syncShopProductMediaById } from "../_shared/shopProductMediaSync.ts";
import { isHostedShopImageUrl } from "../_shared/shopProductImageMirror.ts";

const methods = "POST, OPTIONS";
const STALE_MS = 7 * 24 * 60 * 60 * 1000;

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

  let body: { product_id?: string; ensure?: boolean };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  const productId = (body.product_id || "").trim();
  if (!productId) {
    return new Response(JSON.stringify({ error: "Brak product_id" }), {
      status: 400,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }

  const ensure = body.ensure === true;

  if (!ensure) {
    const admin = await requireAdminUser(service, userData.user.id);
    if (!admin.ok) {
      return new Response(JSON.stringify({ error: admin.error }), {
        status: admin.status,
        headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }
  } else {
    const { data: row } = await service.from("shop_products").select("id, status, product_type, gallery_images, images_synced_at").eq("id", productId).maybeSingle();
    if (!row || row.status !== "active") {
      return new Response(JSON.stringify({ skipped: true, reason: "inactive" }), {
        status: 200,
        headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }
    const gallery = Array.isArray(row.gallery_images) ? row.gallery_images as string[] : [];
    const needsHost = gallery.some((u) => u?.startsWith("http") && !isHostedShopImageUrl(u));
    const syncedAt = row.images_synced_at ? new Date(row.images_synced_at).getTime() : 0;
    const stale = !syncedAt || Date.now() - syncedAt > STALE_MS;
    if (!needsHost && !stale) {
      return new Response(JSON.stringify({ skipped: true, reason: "fresh" }), {
        status: 200,
        headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
      });
    }
  }

  try {
    const result = await syncShopProductMediaById(service, productId);
    return new Response(JSON.stringify({ ok: true, ...result }), {
      status: 200,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Sync failed";
    return new Response(JSON.stringify({ error: msg }), {
      status: 422,
      headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
    });
  }
});