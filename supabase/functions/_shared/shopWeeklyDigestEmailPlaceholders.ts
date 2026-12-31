import { escapeHtmlText } from "./emailPlaceholders.ts";
import {
  buildDigestCtaBlockHtml,
  buildDigestProductListHtml,
  buildShopWeeklyDigestEmail,
  type ShopWeeklyDigestEmailInput,
} from "./shopWeeklyDigestEmail.ts";

export type { ShopWeeklyDigestEmailInput };

export function applyShopWeeklyDigestPlaceholders(
  template: string,
  input: ShopWeeklyDigestEmailInput,
): string {
  const list = buildDigestProductListHtml(input.productNames);
  const cta = buildDigestCtaBlockHtml(input.shopUrl, input.ctaLabel || "Przejdź do sklepu");
  const msg = input.message?.trim() ? escapeHtmlText(input.message) : "";

  return String(template)
    .replace(/\{\{digest_title\}\}/g, escapeHtmlText(input.title || ""))
    .replace(/\{\{digest_message\}\}/g, msg)
    .replace(/\{\{product_list\}\}/g, list)
    .replace(/\{\{product_names\}\}/g, escapeHtmlText(input.productNames.slice(0, 5).join(", ")))
    .replace(/\{\{shop_url\}\}/g, escapeHtmlText(input.shopUrl))
    .replace(/\{\{cta_block\}\}/g, cta);
}

export function resolveShopWeeklyDigestEmailContent(
  input: ShopWeeklyDigestEmailInput,
  template: {
    subject_pl?: string | null;
    body_pl?: string | null;
    html_content?: string | null;
    is_active?: boolean | null;
  } | null,
): { subject: string; body: string } {
  const fallbackSubject = input.title
    ? `${input.title} — netpunkt.pl`
    : "Nowości w sklepie — netpunkt.pl";

  const htmlSource = template?.body_pl || template?.html_content || "";
  const useTemplate = template?.is_active !== false && Boolean(htmlSource.trim());

  if (useTemplate) {
    const subjTpl = template?.subject_pl || fallbackSubject;
    return {
      subject: applyShopWeeklyDigestPlaceholders(subjTpl, input),
      body: applyShopWeeklyDigestPlaceholders(htmlSource, input),
    };
  }

  return buildShopWeeklyDigestEmail(input);
}