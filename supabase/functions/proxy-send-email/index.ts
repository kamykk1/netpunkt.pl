import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { sendCampaignEmail } from "../_shared/sendCampaignEmail.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { requireAdminUser, serviceClientFromEnv } from "../_shared/requireAdminUser.ts";
import { maySendToRecipient, NETPUNKT_SITE_INBOXES } from "../_shared/outboundEmailRecipients.ts";
import { sanitizeCampaignEmailHtml } from "../_shared/sanitizeEmailHtml.ts";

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

  const service = serviceClientFromEnv();
  const staff = await requireAdminUser(service, user.id);
  const isStaff = staff.ok;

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

    if (!maySendToRecipient({ isStaff, callerEmail: user.email, to })) {
      return jsonCors(req, { error: "Forbidden recipient" }, 403, methods);
    }

    const rlKey = isStaff ? `send-email:staff:${user.id}` : `send-email:user:${user.id}`;
    const rlLimit = isStaff ? 20 : 10;
    const rl = await distributedRateLimit(rlKey, rlLimit, 60 * 60_000);
    if (!rl.allowed) {
      return jsonCors(req, { error: "Rate limit" }, 429, methods);
    }

    if (!isStaff && NETPUNKT_SITE_INBOXES.has(to)) {
      const contactRl = await distributedRateLimit(`send-email:contact:${user.id}`, 5, 60 * 60_000);
      if (!contactRl.allowed) {
        return jsonCors(req, { error: "Rate limit" }, 429, methods);
      }
    }

    const outboundHtml = isStaff ? html : sanitizeCampaignEmailHtml(html);

    const mail = await sendCampaignEmail(to, subject, outboundHtml);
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