import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { sendCampaignEmail } from "../_shared/sendCampaignEmail.ts";
import { sanitizeCampaignEmailHtml } from "../_shared/sanitizeEmailHtml.ts";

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

  const { campaign_id } = await req.json().catch(() => ({}));
  if (!campaign_id) {
    return jsonCors(req, { error: "campaign_id required" }, 400, methods);
  }

  const { data: campaign } = await supabase
    .from("email_campaigns")
    .select("*")
    .eq("id", campaign_id)
    .maybeSingle();
  if (!campaign) {
    return jsonCors(req, { error: "Campaign not found" }, 404, methods);
  }

  let template: { html_content?: string; subject?: string } | null = null;
  if (campaign.template_id) {
    const { data } = await supabase
      .from("email_templates")
      .select("html_content, subject")
      .eq("id", campaign.template_id)
      .maybeSingle();
    template = data;
  }

  const htmlBase = sanitizeCampaignEmailHtml(
    template?.html_content || campaign.subject || "Wiadomość z netpunkt.pl",
  );
  const subject = campaign.subject || template?.subject || "Kampania netpunkt";

  await supabase
    .from("email_campaigns")
    .update({ status: "sending" })
    .eq("id", campaign_id);

  const { data: recipients, error: rpcError } = await supabase.rpc("get_campaign_recipients", {
    p_campaign_id: campaign_id,
  });
  if (rpcError) {
    await supabase.from("email_campaigns").update({ status: "failed" }).eq("id", campaign_id);
    return jsonCors(req, { error: rpcError.message }, 500, methods);
  }

  const list: { user_id?: string; email?: string; display_name?: string }[] = recipients ?? [];
  if (list.length === 0) {
    await supabase.from("email_campaigns").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", campaign_id);
    return jsonCors(req, { ok: true, sent: 0, message: "No recipients" }, 200, methods);
  }

  let sent = 0;
  let queued = 0;

  for (const r of list) {
    const escName = (r.display_name || "Użytkowniku").replace(/[&<>"']/g, (c: string) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c] || c);
    const escFirstName = escName.split(" ")[0];
    const escEmail = (r.email || "").replace(/[&<>"']/g, (c: string) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c] || c);

    if (!r.email) continue;

    const personalized = String(htmlBase)
      .replace(/\{\{first_name\}\}/g, escFirstName)
      .replace(/\{\{name\}\}/g, escName)
      .replace(/\{\{email\}\}/g, escEmail);

    const { data: outboxRow, error: outboxErr } = await supabase
      .from("email_campaign_outbox")
      .insert({
        campaign_id,
        user_id: r.user_id ?? null,
        recipient: r.email,
        subject,
        html_body: personalized,
        status: "pending",
      })
      .select("id")
      .single();

    if (outboxErr || !outboxRow?.id) continue;

    const mail = await sendCampaignEmail(r.email, subject, personalized);
    if (mail.ok) {
      sent++;
      await supabase.from("email_campaign_outbox").update({
        status: "sent",
        sent_at: new Date().toISOString(),
      }).eq("id", outboxRow.id);
    } else {
      queued++;
      await supabase.from("email_campaign_outbox").update({
        status: "pending",
        error_message: (mail.error || "queued").slice(0, 500),
      }).eq("id", outboxRow.id);
    }

    await supabase.from("email_reads").insert({
      campaign_id,
      user_id: r.user_id,
      email: r.email,
    }).then(() => {}).catch(() => {});
  }

  const finalStatus = sent > 0 ? "sent" : (queued > 0 ? "queued" : "failed");
  await supabase
    .from("email_campaigns")
    .update({
      status: finalStatus,
      sent_count: sent,
      sent_at: sent > 0 ? new Date().toISOString() : null,
    })
    .eq("id", campaign_id);

  return jsonCors(req, {
    ok: true,
    sent,
    queued,
    total: list.length,
    hint: queued > 0 ? "Część wiadomości w kolejce — ustaw RESEND_API_KEY na VPS lub wyślij z outbox." : undefined,
  }, 200, methods);
});