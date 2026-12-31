import { wrapNetpunktEmailBody } from "./emailLayout.ts";
import { escapeHtmlText } from "./emailPlaceholders.ts";

export type ShopWeeklyDigestEmailInput = {
  title: string;
  message: string;
  productNames: string[];
  shopUrl: string;
  ctaLabel?: string;
};

export function buildDigestProductListHtml(names: string[]): string {
  const items = names.slice(0, 8).map((n) => `<li style="margin:4px 0">${escapeHtmlText(n)}</li>`).join("");
  if (!items) return "";
  return `<ul style="color:#cbd5e1;line-height:1.5;margin:12px 0 16px;padding-left:20px">${items}</ul>`;
}

export function buildDigestCtaBlockHtml(href: string, label: string): string {
  const tr = escapeHtmlText(href);
  const lbl = escapeHtmlText(label || "Przejdź do sklepu");
  return `<p style="margin:16px 0 0">
  <a href="${tr}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${lbl}</a>
</p>`;
}

/** Domyślna treść maila cotygodniowego digestu sklepu. */
export function buildShopWeeklyDigestEmail(input: ShopWeeklyDigestEmailInput): {
  subject: string;
  body: string;
} {
  const title = input.title || "Nowości w sklepie punktowym";
  const subject = `${title} — netpunkt.pl`;
  const safeMsg = escapeHtmlText(input.message || "");
  const list = buildDigestProductListHtml(input.productNames);
  const cta = buildDigestCtaBlockHtml(input.shopUrl, input.ctaLabel || "Przejdź do sklepu");
  const innerHtml = `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 12px">${safeMsg}</p>
${list}${cta}`;
  const body = wrapNetpunktEmailBody({
    heading: escapeHtmlText(title),
    innerHtml,
    showAccountLine: true,
  });
  return { subject, body };
}