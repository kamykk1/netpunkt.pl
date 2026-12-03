import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

Deno.serve(async (req: Request) => {
  const methods = "POST, OPTIONS";
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (req.method !== "POST") {
    return jsonCors(req, { error: "Method not allowed" }, 405, methods);
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  try {
    const anon = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
    );
    const { data: { user } } = await anon.auth.getUser();
    if (!user) {
      return jsonCors(req, { error: "Unauthorized" }, 401, methods);
    }

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: profile } = await service
      .from("user_profiles")
      .select("is_moderator")
      .eq("id", user.id)
      .maybeSingle();
    if (!profile?.is_moderator) {
      return jsonCors(req, { error: "Admin only" }, 403, methods);
    }

    const { count } = await req.json().catch(() => ({}));
    const pCount = Math.min(500, Math.max(1, typeof count === "number" ? count : 10));

    const { data, error } = await service.rpc("generate_random_login", { p_count: pCount });
    if (error) throw error;

    return jsonCors(req, { data }, 200, methods);
  } catch (err) {
    console.error("proxy-generate-random-login error:", err);
    return jsonCors(req, { error: "Internal error" }, 500, methods);
  }
});