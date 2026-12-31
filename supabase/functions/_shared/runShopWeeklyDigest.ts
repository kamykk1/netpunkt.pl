import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { applyEmailPlaceholders, membershipLevelName } from "./emailPlaceholders.ts";
import { loadShopWeeklyDigestEmail } from "./loadShopWeeklyDigestEmail.ts";
import { sanitizeCampaignEmailHtml } from "./sanitizeEmailHtml.ts";
import { sendCampaignEmail } from "./sendCampaignEmail.ts";

function siteUrlFromEnv(): string {
  return Deno.env.get("PUBLIC_ORIGIN")?.replace(/\/$/, "")
    || Deno.env.get("SITE_URL")?.replace(/\/$/, "")
    || "https://netpunkt.pl";
}

type ProfileRow = {
  id: string;
  display_name?: string | null;
  login?: string | null;
  membership_level?: number | null;
  points_balance?: number | null;
  referral_code?: string | null;
  email_notifications?: boolean | null;
};

async function digestEmailEnabled(service: SupabaseClient): Promise<boolean> {
  const { data } = await service.from("site_settings").select("setting_value")
    .eq("setting_key", "shop_weekly_digest_send_email").maybeSingle();
  const raw = String(data?.setting_value ?? "true").trim().toLowerCase();
  return raw !== "false" && raw !== "0";
}

async function sendDigestEmailToUser(
  service: SupabaseClient,
  userId: string,
  profile: ProfileRow | null,
  digest: { title: string; message: string; productNames: string[]; shopUrl: string },
): Promise<"sent" | "skipped" | "failed"> {
  if (profile?.email_notifications === false) return "skipped";

  const { data: authData, error } = await service.auth.admin.getUserById(userId);
  const email = authData?.user?.email;
  if (error || !email) return "skipped";

  const { subject: subjectTpl, body: bodyTpl } = await loadShopWeeklyDigestEmail(service, {
    title: digest.title,
    message: digest.message,
    productNames: digest.productNames,
    shopUrl: digest.shopUrl,
    ctaLabel: "Przejdź do sklepu",
  });

  const siteUrl = siteUrlFromEnv();
  const level = profile?.membership_level ?? 1;
  const displayName = profile?.display_name || email.split("@")[0] || "Użytkowniku";
  const vars = {
    site_url: siteUrl,
    display_name: displayName,
    email,
    login: profile?.login || "",
    points_balance: profile?.points_balance ?? 0,
    membership_level: level,
    membership_name: membershipLevelName(level),
    referral_code: profile?.referral_code || "",
  };

  const html = sanitizeCampaignEmailHtml(applyEmailPlaceholders(bodyTpl, vars));
  const subject = applyEmailPlaceholders(subjectTpl, vars);
  const mail = await sendCampaignEmail(email, subject, html);
  return mail.ok ? "sent" : "failed";
}

/** Cotygodniowy digest: in-app + opcjonalnie e-mail (Resend/SMTP). */
export async function runShopWeeklyDigest(service: SupabaseClient): Promise<{
  ok: boolean;
  skipped?: boolean;
  notified?: number;
  emails_sent?: number;
  emails_skipped?: number;
  emails_failed?: number;
}> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: newProducts } = await service
    .from("shop_products")
    .select("name")
    .eq("status", "active")
    .gte("updated_date", since)
    .in("product_type", ["aliexpress", "temu", "allegro", "custom"])
    .limit(8);

  if (!newProducts?.length) {
    return { ok: true, skipped: true };
  }

  const productNames = newProducts.map((p) => String(p.name || "").trim()).filter(Boolean);
  const title = "Nowości w sklepie punktowym";
  const previewNames = productNames.slice(0, 3).join(", ");
  const message = `W tym tygodniu pojawiły się m.in.: ${previewNames}. Zajrzyj do sklepu.`;
  const siteUrl = siteUrlFromEnv();
  const shopUrl = `${siteUrl}/Shop`;

  const sendEmail = await digestEmailEnabled(service);

  const { data: users } = await service
    .from("user_profiles")
    .select("id, display_name, login, membership_level, points_balance, referral_code, email_notifications")
    .eq("is_blocked", false)
    .limit(500);

  let emailsSent = 0;
  let emailsSkipped = 0;
  let emailsFailed = 0;

  for (const u of users || []) {
    await service.from("notifications").insert({
      user_id: u.id,
      type: "promo",
      title,
      message,
      link: "/Shop",
      priority: "low",
      is_read: false,
    });

    if (sendEmail) {
      const result = await sendDigestEmailToUser(service, u.id, u, {
        title,
        message,
        productNames,
        shopUrl,
      });
      if (result === "sent") emailsSent += 1;
      else if (result === "skipped") emailsSkipped += 1;
      else emailsFailed += 1;
    }
  }

  return {
    ok: true,
    notified: users?.length || 0,
    emails_sent: sendEmail ? emailsSent : 0,
    emails_skipped: sendEmail ? emailsSkipped : 0,
    emails_failed: sendEmail ? emailsFailed : 0,
  };
}