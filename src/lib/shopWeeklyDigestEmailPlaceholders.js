import {
  buildDigestCtaBlockHtml,
  buildDigestProductListHtml,
  buildShopWeeklyDigestEmail,
} from '@/lib/shopWeeklyDigestEmail';

function esc(text) {
  return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function applyShopWeeklyDigestPlaceholders(template, input) {
  const list = buildDigestProductListHtml(input.productNames);
  const cta = buildDigestCtaBlockHtml(input.shopUrl, input.ctaLabel || 'Przejdź do sklepu');
  const msg = input.message?.trim() ? esc(input.message) : '';

  return String(template)
    .replace(/\{\{digest_title\}\}/g, esc(input.title || ''))
    .replace(/\{\{digest_message\}\}/g, msg)
    .replace(/\{\{product_list\}\}/g, list)
    .replace(/\{\{product_names\}\}/g, esc((input.productNames || []).slice(0, 5).join(', ')))
    .replace(/\{\{shop_url\}\}/g, esc(input.shopUrl))
    .replace(/\{\{cta_block\}\}/g, cta);
}

export function resolveShopWeeklyDigestEmailContent(input, template) {
  const fallbackSubject = input.title
    ? `${input.title} — netpunkt.pl`
    : 'Nowości w sklepie — netpunkt.pl';

  const htmlSource = template?.body_pl || template?.html_content || '';
  if (template?.is_active !== false && htmlSource.trim()) {
    const subjTpl = template.subject_pl || template.subject || fallbackSubject;
    return {
      subject: applyShopWeeklyDigestPlaceholders(subjTpl, input),
      body: applyShopWeeklyDigestPlaceholders(htmlSource, input),
    };
  }

  return buildShopWeeklyDigestEmail(input);
}