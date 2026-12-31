import { wrapNetpunktEmailBody, NETPUNKT_SITE_URL } from '@/lib/emailLayout';

function esc(text) {
  return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function buildAlertCtaBlockHtml(href, label = 'Otwórz w netpunkt.pl') {
  const tr = esc(href);
  return `<p style="margin:16px 0 0">
  <a href="${tr}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${esc(label)}</a>
</p>`;
}

/** Domyślna treść maila alertu sklepu (spójna z edge). */
export function buildShopProductAlertEmail({
  title,
  message,
  alertUrl,
  ctaLabel = 'Otwórz w netpunkt.pl',
}) {
  const heading = title || 'Sklep netpunkt';
  const subject = heading ? `${heading} — netpunkt.pl` : 'Powiadomienie ze sklepu';
  const innerHtml = `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">${esc(message || '')}</p>
${buildAlertCtaBlockHtml(alertUrl, ctaLabel)}`;
  const body = wrapNetpunktEmailBody({
    heading: esc(heading),
    innerHtml,
    showAccountLine: true,
  });
  return { subject, body, innerHtml, heading };
}

export function demoShopProductAlertUrl() {
  return `${NETPUNKT_SITE_URL}/Shop`;
}