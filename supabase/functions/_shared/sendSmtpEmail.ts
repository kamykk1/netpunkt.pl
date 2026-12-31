/**
 * Wysyłka przez SMTP serwera (np. Postfix na VPS) — alternatywa dla Resend.
 * Te same zmienne co GoTrue: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS.
 */

import nodemailer from "npm:nodemailer@6.9.16";

export function smtpOutboundConfigured(): boolean {
  const host = Deno.env.get("SMTP_HOST")?.trim();
  return Boolean(host);
}

export async function sendSmtpEmail(
  to: string,
  subject: string,
  html: string,
  from: string,
): Promise<{ ok: boolean; error?: string }> {
  const host = Deno.env.get("SMTP_HOST")?.trim();
  if (!host) {
    return { ok: false, error: "Brak SMTP_HOST" };
  }

  const port = Number(Deno.env.get("SMTP_PORT") || "25");
  const user = Deno.env.get("SMTP_USER")?.trim() || "";
  const pass = Deno.env.get("SMTP_PASS")?.trim() || "";
  const secure = port === 465;
  const localRelay = host === "localhost" || host === "127.0.0.1";

  try {
    const transport = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user && pass ? { user, pass } : undefined,
      // Lokalny Postfix (127.0.0.1:25) — bez STARTTLS; domyślne 587 zamyka połączenie.
      requireTLS: !localRelay,
      ignoreTLS: localRelay && port === 25,
      tls: localRelay ? { rejectUnauthorized: false } : undefined,
      connectionTimeout: 15_000,
    });
    await transport.sendMail({
      from,
      to,
      subject,
      html,
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}