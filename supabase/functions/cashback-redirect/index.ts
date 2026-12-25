import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { clientIp } from "../_shared/rateLimit.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { sanitizeExternalUrl } from "../_shared/safeUrl.ts";

const methods = "GET, POST, OPTIONS";
const jsonResponse = (req: Request, body: unknown, status = 200) => jsonCors(req, body, status, methods);

function buildAffiliateUrl(store: Record<string, unknown>, clickId: string): string {
  const raw = String(store.affiliate_url ?? "");
  const template = String(store.subid_template ?? "{CLICK_ID}");
  const param = String(store.subid_param ?? "subid");
  const position = String(store.subid_position ?? "query");

  const baseSafe = sanitizeExternalUrl(raw);
  if (!baseSafe) {
    throw new Error("Invalid affiliate URL");
  }

  if (template && template !== "{CLICK_ID}" && baseSafe.includes(template)) {
    const built = baseSafe.replaceAll(template, encodeURIComponent(clickId));
    return sanitizeExternalUrl(built) ?? "";
  }

  if (position === "path") {
    const base = baseSafe.endsWith("/") ? baseSafe : `${baseSafe}/`;
    const built = `${base}${encodeURIComponent(clickId)}`;
    return sanitizeExternalUrl(built) ?? "";
  }

  const parsed = new URL(baseSafe);
  parsed.searchParams.set(param, clickId);
  return parsed.toString();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  const rl = await distributedRateLimit(`cashback-redirect:${clientIp(req)}`, 30, 60_000);
  if (!rl.allowed) {
    return jsonResponse(req, { error: "Too many requests", retry_after: rl.retryAfterSec }, 429);
  }

  try {
    const url = new URL(req.url);
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "");

    if (!token) {
      return jsonResponse(req, { error: "Brak autoryzacji. Zaloguj się, aby aktywować cashback." }, 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: `Bearer ${token}` } } },
    );
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) {
      return jsonResponse(req, { error: "Nieprawidłowa sesja." }, 401);
    }
    const user = userData.user;

    const storeId = url.searchParams.get("store_id") ?? "";
    if (!storeId || !/^[0-9a-fA-F-]{36}$/.test(storeId)) {
      return jsonResponse(req, { error: "Nieprawidłowy identyfikator sklepu." }, 400);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: store, error: storeError } = await admin
      .from("cashback_stores")
      .select("id, affiliate_url, subid_param, subid_position, subid_template, is_active")
      .eq("id", storeId)
      .maybeSingle();

    if (storeError || !store) {
      return jsonResponse(req, { error: "Nie znaleziono sklepu." }, 404);
    }
    if (!store.is_active) {
      return jsonResponse(req, { error: "Ten sklep jest tymczasowo wyłączony." }, 403);
    }

    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
    const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 500) || null;
    const { data: click, error: clickError } = await admin
      .from("cashback_clicks")
      .insert({ user_id: user.id, store_id: store.id, ip_address: ip, user_agent: userAgent })
      .select("click_id")
      .single();

    if (clickError || !click) {
      return jsonResponse(req, { error: "Nie udało się zarejestrować kliknięcia." }, 500);
    }

    let target: string;
    try {
      target = buildAffiliateUrl(store, click.click_id);
    } catch {
      return jsonResponse(req, { error: "Nieprawidłowy adres partnerski sklepu." }, 400);
    }
    const safeTarget = sanitizeExternalUrl(target);
    if (!safeTarget) {
      return jsonResponse(req, { error: "Nieprawidłowy adres przekierowania." }, 400);
    }

    if (req.method === "GET") {
      return new Response(null, {
        status: 302,
        headers: { ...buildCorsHeaders(req, methods), Location: safeTarget },
      });
    }
    return jsonResponse(req, { click_id: click.click_id, redirect_url: safeTarget });
  } catch (err) {
    console.error("cashback-redirect error:", err);
    return jsonResponse(req, { error: "Błąd serwera." }, 500);
  }
});