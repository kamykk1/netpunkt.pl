import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const methods = "POST, OPTIONS";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (req.method !== "POST") {
    return jsonCors(req, { error: "Method not allowed" }, 405, methods);
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const userAuth = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
  );
  const { data: { user } } = await userAuth.auth.getUser();
  if (!user) {
    return jsonCors(req, { error: "Unauthorized" }, 401, methods);
  }
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("is_moderator")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.is_moderator) {
    return jsonCors(req, { error: "Admin only" }, 403, methods);
  }

  const { contest_id } = await req.json().catch(() => ({}));
  if (!contest_id) {
    return jsonCors(req, { error: "contest_id required" }, 400, methods);
  }

  const { data, error } = await supabase.rpc("draw_contest_winner", { p_contest_id: contest_id });
  if (error) {
    console.error("draw_contest_winner RPC error:", error.message);
    return jsonCors(req, { error: "Failed to draw winner" }, 400, methods);
  }

  return jsonCors(req, { ok: true, winner: data?.[0] ?? null }, 200, methods);
});