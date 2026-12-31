import { buildAlertCtaBlockHtml, buildShopProductAlertEmail } from '@/lib/shopProductAlertEmail';

function esc(text) {
  return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function applyShopProductAlertPlaceholders(template, input) {
  const cta = buildAlertCtaBlockHtml(input.alertUrl, input.ctaLabel || 'Otwórz w netpunkt.pl');
  const msg = input.message?.trim() ? esc(input.message) : '';

  return String(template)
    .replace(/\{\{alert_title\}\}/g, esc(input.title || ''))
    .replace(/\{\{alert_message\}\}/g, msg)
    .replace(/\{\{alert_url\}\}/g, esc(input.alertUrl))
    .replace(/\{\{cta_block\}\}/g, cta);
}

export function resolveShopProductAlertEmailContent(input, template) {
  const fallbackSubject = input.title
    ? `${input.title} — netpunkt.pl`
    : 'Powiadomienie ze sklepu';

  const htmlSource = template?.body_pl || template?.html_content || '';
  if (template?.is_active !== false && htmlSource.trim()) {
    const subjTpl = template.subject_pl || template.subject || fallbackSubject;
    return {
      subject: applyShopProductAlertPlaceholders(subjTpl, input),
      body: applyShopProductAlertPlaceholders(htmlSource, input),
    };
  }

  return buildShopProductAlertEmail(input);
}