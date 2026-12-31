import { wrapNetpunktEmailBody } from "./emailLayout.ts";
import { escapeHtmlText } from "./emailPlaceholders.ts";
import type { ShopProductAlertEmailInput } from "./shopProductAlertEmailPlaceholders.ts";

export function buildAlertCtaBlockHtml(href: string, label: string): string {
  const tr = escapeHtmlText(href);
  const lbl = escapeHtmlText(label || "Otwórz w netpunkt.pl");
  return `<p style="margin:16px 0 0">
  <a href="${tr}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${lbl}</a>
</p>`;
}

/** Domyślna treść maila alertu sklepu (watch, lista życzeń). */
export function buildShopProductAlertEmail(input: ShopProductAlertEmailInput): {
  subject: string;
  heading: string;
  innerHtml: string;
  body: string;
} {
  const title = input.title || "Sklep netpunkt";
  const subject = title ? `${title} — netpunkt.pl` : "Powiadomienie ze sklepu";
  const safeMsg = escapeHtmlText(input.message || "");
  const cta = buildAlertCtaBlockHtml(input.alertUrl, input.ctaLabel || "Otwórz w netpunkt.pl");
  const innerHtml = `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">${safeMsg}</p>\n${cta}`;
  const body = wrapNetpunktEmailBody({
    heading: escapeHtmlText(title),
    innerHtml,
    showAccountLine: true,
  });
  return { subject, heading: title, innerHtml, body };
}