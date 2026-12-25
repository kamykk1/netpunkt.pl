import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { sendCampaignEmail } from "../_shared/sendCampaignEmail.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";

const methods = "POST, OPTIONS";
const MAX_BODY = 120_000;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (req.method !== "POST") {
    return jsonCors(req, { error: "Method not allowed" }, 405, methods);
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonCors(req, { error: "Unauthorized" }, 401, methods);
  }

  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data: { user } } = await userClient.auth.getUser();
  if (!user) {
    return jsonCors(req, { error: "Unauthorized" }, 401, methods);
  }

  const rl = await distributedRateLimit(`send-email:${user.id}`, 20, 60 * 60_000);
  if (!rl.allowed) {
    return jsonCors(req, { error: "Rate limit" }, 429, methods);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const to = typeof body.to === "string" ? body.to.trim().toLowerCase() : "";
    const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 500) : "";
    const html = typeof body.body === "string" ? body.body.slice(0, MAX_BODY) : "";

    if (!to || !subject || !html) {
      return jsonCors(req, { error: "to, subject, body required" }, 400, methods);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return jsonCors(req, { error: "Invalid email" }, 400, methods);
    }

    const mail = await sendCampaignEmail(to, subject, html);
    if (!mail.ok) {
      return jsonCors(req, {
        success: false,
        configured: false,
        error: mail.error || "Send failed",
      }, 503, methods);
    }

    return jsonCors(req, { success: true, messageId: `resend_${Date.now()}` }, 200, methods);
  } catch (err) {
    console.error("proxy-send-email", err);
    return jsonCors(req, { error: "Send failed" }, 500, methods);
  }
});