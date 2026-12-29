/** Wysyłka kampanii / maili transakcyjnych — Resend lub SMTP serwera (bez auth.admin). */

import { sendSmtpEmail, smtpOutboundConfigured } from "./sendSmtpEmail.ts";

function outboundFromAddress(): string {
  return Deno.env.get("CAMPAIGN_FROM_EMAIL")?.trim()
    || Deno.env.get("GOTRUE_SMTP_ADMIN_EMAIL")?.trim()
    || Deno.env.get("ADMIN_EMAIL")?.trim()
    || "noreply@netpunkt.pl";
}

export async function sendCampaignEmail(
  to: string,
  subject: string,
  html: string,
): Promise<{ ok: boolean; error?: string; channel?: "resend" | "smtp" }> {
  const resendKey = Deno.env.get("RESEND_API_KEY")?.trim();
  const from = outboundFromAddress();

  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      return { ok: false, error: await res.text().catch(() => "resend error") };
    }
    return { ok: true, channel: "resend" };
  }

  if (smtpOutboundConfigured()) {
    const smtp = await sendSmtpEmail(to, subject, html, from);
    return smtp.ok ? { ok: true, channel: "smtp" } : smtp;
  }

  return {
    ok: false,
    error: "Brak RESEND_API_KEY i SMTP_HOST — ustaw Resend lub SMTP na VPS (jak reset hasła)",
  };
}

export { smtpOutboundConfigured };