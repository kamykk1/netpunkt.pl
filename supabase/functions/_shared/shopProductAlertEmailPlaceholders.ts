import { escapeHtmlText } from "./emailPlaceholders.ts";
import {
  buildAlertCtaBlockHtml,
  buildShopProductAlertEmail,
} from "./shopProductAlertEmail.ts";

export type ShopProductAlertEmailInput = {
  title: string;
  message: string;
  alertUrl: string;
  ctaLabel?: string;
};

export function applyShopProductAlertPlaceholders(
  template: string,
  input: ShopProductAlertEmailInput,
): string {
  const cta = buildAlertCtaBlockHtml(input.alertUrl, input.ctaLabel || "Otwórz w netpunkt.pl");
  const msg = input.message?.trim() ? escapeHtmlText(input.message) : "";

  return String(template)
    .replace(/\{\{alert_title\}\}/g, escapeHtmlText(input.title || ""))
    .replace(/\{\{alert_message\}\}/g, msg)
    .replace(/\{\{alert_url\}\}/g, escapeHtmlText(input.alertUrl))
    .replace(/\{\{cta_block\}\}/g, cta);
}

export function resolveShopProductAlertEmailContent(
  input: ShopProductAlertEmailInput,
  template: {
    subject_pl?: string | null;
    body_pl?: string | null;
    html_content?: string | null;
    is_active?: boolean | null;
  } | null,
): { subject: string; body: string } {
  const fallbackSubject = input.title
    ? `${input.title} — netpunkt.pl`
    : "Powiadomienie ze sklepu";

  const htmlSource = template?.body_pl || template?.html_content || "";
  const useTemplate = template?.is_active !== false && Boolean(htmlSource.trim());

  if (useTemplate) {
    const subjTpl = template?.subject_pl || fallbackSubject;
    return {
      subject: applyShopProductAlertPlaceholders(subjTpl, input),
      body: applyShopProductAlertPlaceholders(htmlSource, input),
    };
  }

  const built = buildShopProductAlertEmail(input);
  return { subject: built.subject, body: built.body };
}