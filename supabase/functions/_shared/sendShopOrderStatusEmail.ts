import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { applyEmailPlaceholders, membershipLevelName } from "./emailPlaceholders.ts";
import { sanitizeCampaignEmailHtml } from "./sanitizeEmailHtml.ts";
import { sendCampaignEmail } from "./sendCampaignEmail.ts";
import { loadShopOrderStatusEmail } from "./loadShopOrderStatusEmail.ts";

type ProfileSlice = {
  display_name?: string | null;
  login?: string | null;
  membership_level?: number | null;
  points_balance?: number | null;
  referral_code?: string | null;
  email_notifications?: boolean | null;
};

function siteUrlFromEnv(): string {
  return Deno.env.get("PUBLIC_ORIGIN")?.replace(/\/$/, "")
    || Deno.env.get("SITE_URL")?.replace(/\/$/, "")
    || "https://netpunkt.pl";
}

/** Wysyła mail transakcyjny o zamówieniu (Resend/SMTP jak kampanie). */
export async function sendShopOrderStatusEmail(
  service: SupabaseClient,
  userEmail: string,
  profile: ProfileSlice | null,
  opts: {
    productName: string;
    status: string;
    statusMessage?: string | null;
    trackingUrl?: string | null;
    trackingCarrier?: string | null;
    orderId?: string;
  },
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  if (!userEmail?.trim()) return { ok: false, skipped: true, error: "no_email" };
  if (profile && profile.email_notifications === false) {
    return { ok: true, skipped: true };
  }

  const siteUrl = siteUrlFromEnv();
  const level = profile?.membership_level ?? 1;
  const displayName = profile?.display_name || userEmail.split("@")[0] || "Użytkowniku";
  const { subject, body } = await loadShopOrderStatusEmail(service, {
    productName: opts.productName,
    status: opts.status,
    statusMessage: opts.statusMessage,
    trackingUrl: opts.trackingUrl,
    trackingCarrier: opts.trackingCarrier,
    orderId: opts.orderId,
    profileUrl: `${siteUrl}/Profile#shop-orders`,
  });

  const vars = {
    site_url: siteUrl,
    display_name: displayName,
    email: userEmail,
    login: profile?.login || "",
    points_balance: profile?.points_balance ?? 0,
    membership_level: level,
    membership_name: membershipLevelName(level),
    referral_code: profile?.referral_code || "",
  };

  const html = sanitizeCampaignEmailHtml(applyEmailPlaceholders(body, vars));
  const finalSubject = applyEmailPlaceholders(subject, vars);
  const mail = await sendCampaignEmail(userEmail, finalSubject, html);
  return mail.ok ? { ok: true } : { ok: false, error: mail.error };
}