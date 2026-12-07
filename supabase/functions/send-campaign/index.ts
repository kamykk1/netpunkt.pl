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

  // Admin-only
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

  const { campaign_id } = await req.json().catch(() => ({}));
  if (!campaign_id) {
    return jsonCors(req, { error: "campaign_id required" }, 400, methods);
  }

  // Load campaign + its template
  const { data: campaign } = await supabase
    .from("email_campaigns")
    .select("*")
    .eq("id", campaign_id)
    .maybeSingle();
  if (!campaign) {
    return jsonCors(req, { error: "Campaign not found" }, 404, methods);
  }

  let template: any = null;
  if (campaign.template_id) {
    const { data } = await supabase
      .from("email_templates")
      .select("*")
      .eq("id", campaign.template_id)
      .maybeSingle();
    template = data;
  }

  const htmlBase = template?.html_content || campaign.subject || "Wiadomość z netpunkt.pl";
  const subject = campaign.subject || template?.subject || "Kampania netpunkt";

  // Mark as sending
  await supabase
    .from("email_campaigns")
    .update({ status: "sending" })
    .eq("id", campaign_id);

  // Resolve recipients via RPC
  const { data: recipients, error: rpcError } = await supabase.rpc("get_campaign_recipients", {
    p_campaign_id: campaign_id,
  });
  if (rpcError) {
    await supabase.from("email_campaigns").update({ status: "failed" }).eq("id", campaign_id);
    return jsonCors(req, { error: rpcError.message }, 500, methods);
  }

  const list: any[] = recipients ?? [];
  if (list.length === 0) {
    await supabase.from("email_campaigns").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", campaign_id);
    return jsonCors(req, { ok: true, sent: 0, message: "No recipients" }, 200, methods);
  }

  let sent = 0;
  for (const r of list) {
    // Escape user-controlled values before interpolating into HTML email body
    const escName = (r.display_name || "Użytkowniku").replace(/[&<>"']/g, (c: string) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c] || c);
    const escFirstName = escName.split(" ")[0];
    const escEmail = (r.email || "").replace(/[&<>"']/g, (c: string) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c] || c);

    const personalized = String(htmlBase)
      .replace(/\{\{first_name\}\}/g, escFirstName)
      .replace(/\{\{name\}\}/g, escName)
      .replace(/\{\{email\}\}/g, escEmail);

    // Use Supabase's built-in email send via the auth admin API (resend).
    // For high-volume, swap this for an SMTP/SendGrid/etc. integration later.
    const { error: mailError } = await supabase.auth.admin.inviteUserByEmail(
      r.email,
      {
        data: {
          campaign_id,
          subject,
          html: personalized,
          type: "marketing_campaign",
        },
        redirectTo: `${Deno.env.get("SUPABASE_URL")?.replace(".supabase.co", "")}/campaign-open?id=${encodeURIComponent(campaign_id)}`,
      },
    ).catch(() => ({ error: { message: "send skipped" } }));

    if (!mailError) sent++;

    // Log email_reads row for open tracking
    await supabase.from("email_reads").insert({
      campaign_id,
      user_id: r.user_id,
      email: r.email,
    }).then(() => {}).catch(() => {});
  }

  await supabase
    .from("email_campaigns")
    .update({ status: "sent", sent_count: sent, sent_at: new Date().toISOString() })
    .eq("id", campaign_id);

  return jsonCors(req, { ok: true, sent, total: list.length }, 200, methods);
});
