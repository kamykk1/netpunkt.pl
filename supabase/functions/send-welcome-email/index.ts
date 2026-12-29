import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { sendCampaignEmail } from "../_shared/sendCampaignEmail.ts";
import { sanitizeCampaignEmailHtml } from "../_shared/sanitizeEmailHtml.ts";
import { applyEmailPlaceholders, membershipLevelName } from "../_shared/emailPlaceholders.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";

const methods = "POST, OPTIONS";

type WelcomeKind = "user" | "advertiser";

const KIND_CONFIG: Record<
  WelcomeKind,
  {
    templateKey: string;
    sentColumn: "welcome_email_sent_at" | "welcome_advertiser_email_sent_at";
    defaultSubject: string;
    requireAdvertiser?: boolean;
  }
> = {
  user: {
    templateKey: "welcome",
    sentColumn: "welcome_email_sent_at",
    defaultSubject: "Witaj na netpunkt.pl",
  },
  advertiser: {
    templateKey: "welcome_advertiser",
    sentColumn: "welcome_advertiser_email_sent_at",
    defaultSubject: "Konto reklamodawcy — netpunkt.pl",
    requireAdvertiser: true,
  },
};

async function readRegistrationBonus(service: ReturnType<typeof createClient>): Promise<number> {
  const { data } = await service
    .from("site_settings")
    .select("setting_value")
    .eq("setting_key", "registration_bonus")
    .maybeSingle();
  const n = Number(data?.setting_value);
  return Number.isFinite(n) && n >= 0 ? n : 50;
}

function parseKind(body: unknown): WelcomeKind {
  const kind = (body && typeof body === "object" && "kind" in body)
    ? String((body as { kind?: string }).kind || "user")
    : "user";
  return kind === "advertiser" ? "advertiser" : "user";
}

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

  const body = await req.json().catch(() => ({}));
  const kind = parseKind(body);
  const cfg = KIND_CONFIG[kind];

  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  if (!user?.email) {
    return jsonCors(req, { error: "Unauthorized" }, 401, methods);
  }

  const rl = await distributedRateLimit(`welcome-email:${user.id}:${kind}`, 5, 60 * 60_000);
  if (!rl.allowed) {
    return jsonCors(req, { error: "Rate limit" }, 429, methods);
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: profile } = await service
    .from("user_profiles")
    .select(
      "id, display_name, login, points_balance, membership_level, referral_code, company_name, is_advertiser, welcome_email_sent_at, welcome_advertiser_email_sent_at",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    return jsonCors(req, { error: "Profile not found" }, 404, methods);
  }

  if (cfg.requireAdvertiser && !profile.is_advertiser) {
    return jsonCors(req, { error: "Not an advertiser" }, 403, methods);
  }

  const alreadySent = profile[cfg.sentColumn];
  if (alreadySent) {
    return jsonCors(req, { ok: true, skipped: true, reason: "already_sent" }, 200, methods);
  }

  const claim = await service
    .from("user_profiles")
    .update({ [cfg.sentColumn]: new Date().toISOString() })
    .eq("id", user.id)
    .is(cfg.sentColumn, null)
    .select("id");

  if (!claim.data?.length) {
    return jsonCors(req, { ok: true, skipped: true, reason: "already_sent" }, 200, methods);
  }

  const { data: template } = await service
    .from("email_templates")
    .select("body_pl, html_content, subject_pl, subject, is_active")
    .eq("template_key", cfg.templateKey)
    .maybeSingle();

  if (!template?.is_active) {
    await service.from("user_profiles").update({ [cfg.sentColumn]: null }).eq("id", user.id);
    return jsonCors(req, { ok: true, skipped: true, reason: "template_inactive" }, 200, methods);
  }

  const siteUrl =
    Deno.env.get("PUBLIC_ORIGIN")?.replace(/\/$/, "")
    || Deno.env.get("SITE_URL")?.replace(/\/$/, "")
    || "https://netpunkt.pl";

  const bonusPoints = await readRegistrationBonus(service);
  const htmlSource = template.body_pl || template.html_content || "";
  const subjectTemplate = template.subject_pl || template.subject || cfg.defaultSubject;
  const level = profile.membership_level ?? 1;
  const displayName = profile.display_name || user.email?.split("@")[0] || "Użytkowniku";
  const companyName = (profile.company_name || "").trim() || displayName;

  const vars = {
    site_url: siteUrl,
    display_name: displayName,
    email: user.email,
    login: profile.login || "",
    points_balance: profile.points_balance ?? 0,
    membership_level: level,
    membership_name: membershipLevelName(level),
    referral_code: profile.referral_code || "",
    bonus_points: bonusPoints,
    company_name: companyName,
  };

  const html = sanitizeCampaignEmailHtml(applyEmailPlaceholders(htmlSource, vars));
  const subject = applyEmailPlaceholders(subjectTemplate, vars);

  const mail = await sendCampaignEmail(user.email, subject, html);
  if (!mail.ok) {
    await service.from("user_profiles").update({ [cfg.sentColumn]: null }).eq("id", user.id);
    return jsonCors(req, {
      ok: false,
      configured: Boolean(Deno.env.get("RESEND_API_KEY")?.trim()),
      error: mail.error || "Send failed",
    }, 503, methods);
  }

  return jsonCors(req, { ok: true, sent: true, kind }, 200, methods);
});