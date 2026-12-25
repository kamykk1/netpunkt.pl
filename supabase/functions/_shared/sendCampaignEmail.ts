/** Wysyłka kampanii marketingowej — bez auth.admin.inviteUserByEmail. */

export async function sendCampaignEmail(
  to: string,
  subject: string,
  html: string,
): Promise<{ ok: boolean; error?: string }> {
  const resendKey = Deno.env.get("RESEND_API_KEY")?.trim();
  const from = Deno.env.get("CAMPAIGN_FROM_EMAIL")?.trim()
    || Deno.env.get("GOTRUE_SMTP_ADMIN_EMAIL")?.trim()
    || "noreply@netpunkt.pl";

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
    return { ok: true };
  }

  return { ok: false, error: "Brak RESEND_API_KEY — wiadomość zostaje w kolejce outbox" };
}