import { wrapNetpunktEmailBody, NETPUNKT_SITE_URL } from '@/lib/emailLayout';

function esc(text) {
  return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function buildDigestProductListHtml(names) {
  const items = (names || []).slice(0, 8).map((n) => `<li style="margin:4px 0">${esc(n)}</li>`).join('');
  if (!items) return '';
  return `<ul style="color:#cbd5e1;line-height:1.5;margin:12px 0 16px;padding-left:20px">${items}</ul>`;
}

export function buildDigestCtaBlockHtml(href, label = 'Przejdź do sklepu') {
  const tr = esc(href);
  return `<p style="margin:16px 0 0">
  <a href="${tr}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${esc(label)}</a>
</p>`;
}

export function buildShopWeeklyDigestEmail({
  title,
  message,
  productNames,
  shopUrl,
  ctaLabel = 'Przejdź do sklepu',
}) {
  const heading = title || 'Nowości w sklepie punktowym';
  const subject = `${heading} — netpunkt.pl`;
  const innerHtml = `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 12px">${esc(message || '')}</p>
${buildDigestProductListHtml(productNames)}
${buildDigestCtaBlockHtml(shopUrl, ctaLabel)}`;
  const body = wrapNetpunktEmailBody({
    heading: esc(heading),
    innerHtml,
    showAccountLine: true,
  });
  return { subject, body };
}

export function demoShopWeeklyDigestUrl() {
  return `${NETPUNKT_SITE_URL}/Shop`;
}