import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { applyEmailPlaceholders, escapeHtmlText, membershipLevelName } from "./emailPlaceholders.ts";
import { sanitizeCampaignEmailHtml } from "./sanitizeEmailHtml.ts";
import { sendCampaignEmail } from "./sendCampaignEmail.ts";
import { wrapNetpunktEmailBody } from "./emailLayout.ts";

const SHOP_ALERT_TYPES = new Set([
  "shop_product_available",
  "shop_product_unavailable",
  "shop_wishlist_price_drop",
]);

function siteUrlFromEnv(): string {
  return Deno.env.get("PUBLIC_ORIGIN")?.replace(/\/$/, "")
    || Deno.env.get("SITE_URL")?.replace(/\/$/, "")
    || "https://netpunkt.pl";
}

type ProfileSlice = {
  display_name?: string | null;
  login?: string | null;
  membership_level?: number | null;
  points_balance?: number | null;
  referral_code?: string | null;
  email_notifications?: boolean | null;
};

async function resolveUserEmail(
  service: SupabaseClient,
  userId: string,
): Promise<{ email: string; profile: ProfileSlice | null } | null> {
  const { data: profile } = await service
    .from("user_profiles")
    .select("display_name, login, membership_level, points_balance, referral_code, email_notifications")
    .eq("id", userId)
    .maybeSingle();

  if (profile?.email_notifications === false) return null;

  const { data: authData, error } = await service.auth.admin.getUserById(userId);
  if (error || !authData?.user?.email) return null;
  return { email: authData.user.email, profile: profile || null };
}

function buildAlertHtml(title: string, message: string, ctaHref: string, ctaLabel: string): string {
  const safeMsg = escapeHtmlText(message);
  const inner = `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">${safeMsg}</p>
<p style="margin:16px 0 0">
  <a href="${ctaHref}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${ctaLabel}</a>
</p>`;
  return wrapNetpunktEmailBody({
    heading: escapeHtmlText(title),
    innerHtml: inner,
    showAccountLine: true,
  });
}

export async function sendShopAlertEmailToUser(
  service: SupabaseClient,
  userId: string,
  opts: { subject: string; title: string; message: string; link: string },
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const resolved = await resolveUserEmail(service, userId);
  if (!resolved) return { ok: true, skipped: true };

  const siteUrl = siteUrlFromEnv();
  const href = opts.link.startsWith("http") ? opts.link : `${siteUrl}${opts.link.startsWith("/") ? "" : "/"}${opts.link}`;
  const bodyTpl = buildAlertHtml(opts.title, opts.message, href, "Otwórz w netpunkt.pl");
  const level = resolved.profile?.membership_level ?? 1;
  const displayName = resolved.profile?.display_name || resolved.email.split("@")[0] || "Użytkowniku";
  const vars = {
    site_url: siteUrl,
    display_name: displayName,
    email: resolved.email,
    login: resolved.profile?.login || "",
    points_balance: resolved.profile?.points_balance ?? 0,
    membership_level: level,
    membership_name: membershipLevelName(level),
    referral_code: resolved.profile?.referral_code || "",
  };
  const html = sanitizeCampaignEmailHtml(applyEmailPlaceholders(bodyTpl, vars));
  const subject = applyEmailPlaceholders(opts.subject, vars);
  const mail = await sendCampaignEmail(resolved.email, subject, html);
  return mail.ok ? { ok: true } : { ok: false, error: mail.error };
}

/** Wysyła maile do powiadomień sklepu bez email_dispatched_at. */
export async function dispatchShopAlertEmails(
  service: SupabaseClient,
  limit = 25,
): Promise<{ sent: number; failed: number; skipped: number }> {
  const { data: rows, error } = await service
    .from("notifications")
    .select("id, user_id, type, title, message, link")
    .is("email_dispatched_at", null)
    .in("type", [...SHOP_ALERT_TYPES])
    .order("created_date", { ascending: true })
    .limit(limit);

  if (error || !rows?.length) {
    return { sent: 0, failed: 0, skipped: 0 };
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  const now = new Date().toISOString();

  for (const row of rows) {
    const link = row.link || "/Shop";
    const result = await sendShopAlertEmailToUser(service, row.user_id, {
      subject: row.title || "Powiadomienie ze sklepu",
      title: row.title || "Sklep netpunkt",
      message: row.message || "",
      link,
    });
    if (result.skipped) {
      skipped += 1;
      await service.from("notifications").update({ email_dispatched_at: now }).eq("id", row.id);
      continue;
    }
    if (result.ok) {
      sent += 1;
      await service.from("notifications").update({ email_dispatched_at: now }).eq("id", row.id);
    } else {
      failed += 1;
      console.warn("shop alert email", row.id, result.error);
    }
  }

  return { sent, failed, skipped };
}

/** Powiadomienie + mail dla obserwujących listę życzeń przy spadku ceny punktów. */
export async function notifyWishlistPriceDrop(
  service: SupabaseClient,
  productId: string,
  productName: string,
  oldPoints: number,
  newPoints: number,
): Promise<number> {
  if (!(newPoints > 0 && oldPoints > 0 && newPoints < oldPoints)) return 0;

  const pctDrop = ((oldPoints - newPoints) / oldPoints) * 100;
  if (pctDrop < 2) return 0;

  const { data: watchers } = await service
    .from("shop_wishlist")
    .select("user_id")
    .eq("product_id", productId);

  if (!watchers?.length) return 0;

  const title = "Cena na liście życzeń spadła";
  const message =
    `„${productName}”: było ${Math.round(oldPoints).toLocaleString("pl-PL")} netPunkt, teraz ${Math.round(newPoints).toLocaleString("pl-PL")} (−${pctDrop.toFixed(0)}%).`;
  let count = 0;

  for (const { user_id: userId } of watchers) {
    const { data: notif, error: insErr } = await service
      .from("notifications")
      .insert({
        user_id: userId,
        type: "shop_wishlist_price_drop",
        title,
        message,
        reference_id: productId,
        reference_type: "shop_product",
        link: "/Shop",
        priority: "medium",
        is_read: false,
      })
      .select("id")
      .single();

    if (insErr || !notif?.id) continue;

    const mail = await sendShopAlertEmailToUser(service, userId, {
      subject: `${title} — netpunkt.pl`,
      title,
      message,
      link: "/Shop",
    });
    const now = new Date().toISOString();
    await service.from("notifications").update({
      email_dispatched_at: mail.ok || mail.skipped ? now : null,
    }).eq("id", notif.id);
    if (mail.ok) count += 1;
  }

  return count;
}