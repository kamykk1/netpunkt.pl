import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { clientIp } from "../_shared/rateLimit.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

/**
 * Fallback dla frontu hostowanego na tej samej domenie co API (VPS).
 * Publish: /netpunkt-client-config.json ma tylko supabaseUrl; klucz anon — z tego endpointu (Origin).
 */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, "GET, OPTIONS") });
  }
  if (req.method !== "GET") {
    return jsonCors(req, { error: "Method not allowed" }, 405, "GET, OPTIONS");
  }

  const originFail = requireAllowedOrigin(req, "GET, OPTIONS");
  if (originFail) return originFail;

  const ip = clientIp(req);
  const rl = await distributedRateLimit(`public-client-config:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return jsonCors(req, { error: "Too many requests" }, 429, "GET, OPTIONS");
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!supabaseUrl || !anonKey) {
    return jsonCors(req, { error: "Not configured" }, 503, "GET, OPTIONS");
  }

  return new Response(JSON.stringify({ supabaseUrl, anonKey }), {
    status: 200,
    headers: {
      ...buildCorsHeaders(req, "GET, OPTIONS"),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
});