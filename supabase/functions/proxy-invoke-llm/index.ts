import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { invokeLlm, resolveLlmConfig } from "../_shared/llm.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { requireAdminUser, serviceClientFromEnv } from "../_shared/requireAdminUser.ts";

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

    const service = serviceClientFromEnv();

    const staff = await requireAdminUser(service, user.id);
    const isStaff = staff.ok;

    const llmRlLimit = isStaff ? 120 : 24;
    const llmRl = await distributedRateLimit(`invoke-llm:${user.id}`, llmRlLimit, 60 * 60_000);
    if (!llmRl.allowed) {
      return jsonCors(req, { error: "Rate limit" }, 429, methods);
    }

    const body = await req.json().catch(() => ({}));
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt || prompt.length > 12000) {
      return jsonCors(req, { error: "Invalid prompt" }, 400, methods);
    }

    const response_json_schema = body.response_json_schema ?? null;
    const adminOnly = body.admin_only === true;

    if (adminOnly && !isStaff) {
      return jsonCors(req, { error: "Admin only" }, 403, methods);
    }

    const llm = await resolveLlmConfig(service);
    const data = await invokeLlm(llm, prompt, response_json_schema);

    return jsonCors(req, { data }, 200, methods);
  } catch (err) {
    console.error("proxy-invoke-llm:", err);
    const msg = err instanceof Error ? err.message : "Internal error";
    return jsonCors(req, { error: msg }, 500, methods);
  }
});