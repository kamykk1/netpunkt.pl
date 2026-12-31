import { trackingCarrierLabel } from '@/lib/shopTrackingCarrier';
import { buildShopOrderStatusEmail } from '@/lib/shopOrderStatusEmail';
import { SHOP_ORDER_STATUSES } from '@/lib/shopOrderStatusTemplates';
import { NETPUNKT_SITE_URL } from '@/lib/emailLayout';

function esc(text) {
  return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function shopOrderRef(orderId) {
  return orderId ? orderId.slice(-6).toUpperCase() : '';
}

export function buildTrackingBlockHtml(trackingUrl, trackingCarrier) {
  if (!trackingUrl?.trim()) return '';
  const tr = esc(trackingUrl.trim());
  const carrier = esc(trackingCarrierLabel(trackingCarrier));
  return `<p style="color:#94a3b8;font-size:13px;margin:0 0 8px">Przewoźnik: ${carrier}</p>
<p style="margin:0 0 20px">
  <a href="${tr}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Śledź przesyłkę</a>
</p>`;
}

/** @param {object} shopOrderEmail — jak w sendNotification */
export function toShopOrderEmailInput(shopOrderEmail) {
  const status = shopOrderEmail.status;
  const profileUrl = shopOrderEmail.profileUrl || `${NETPUNKT_SITE_URL}/Profile#shop-orders`;
  return {
    productName: shopOrderEmail.productName || '',
    status,
    statusMessage: shopOrderEmail.statusMessage,
    trackingUrl: shopOrderEmail.trackingUrl,
    trackingCarrier: shopOrderEmail.trackingCarrier,
    orderId: shopOrderEmail.orderId,
    profileUrl,
    statusLabel: SHOP_ORDER_STATUSES[status]?.label || status,
  };
}

export function applyShopOrderEmailPlaceholders(template, input) {
  const orderRef = shopOrderRef(input.orderId);
  const trackingBlock = buildTrackingBlockHtml(input.trackingUrl, input.trackingCarrier);
  const msg = input.statusMessage?.trim() ? esc(input.statusMessage) : '';

  return String(template)
    .replace(/\{\{product_name\}\}/g, esc(input.productName || ''))
    .replace(/\{\{status_label\}\}/g, esc(input.statusLabel))
    .replace(/\{\{status_message\}\}/g, msg)
    .replace(/\{\{order_ref\}\}/g, esc(orderRef))
    .replace(/\{\{profile_url\}\}/g, esc(profileUrl(input)))
    .replace(/\{\{tracking_block\}\}/g, trackingBlock);
}

function profileUrl(input) {
  return input.profileUrl || `${NETPUNKT_SITE_URL}/Profile#shop-orders`;
}

export function resolveShopOrderStatusEmailContent(input, template) {
  const orderRef = shopOrderRef(input.orderId);
  const fallbackSubject = orderRef
    ? `Zamówienie #${orderRef} — ${input.statusLabel}`
    : `Zamówienie — ${input.statusLabel}`;

  const htmlSource = template?.body_pl || template?.html_content || '';
  if (template?.is_active !== false && htmlSource.trim()) {
    const subjTpl = template.subject_pl || template.subject || fallbackSubject;
    return {
      subject: applyShopOrderEmailPlaceholders(subjTpl, input),
      body: applyShopOrderEmailPlaceholders(htmlSource, input),
    };
  }

  return buildShopOrderStatusEmail({
    productName: input.productName,
    status: input.status,
    statusMessage: input.statusMessage,
    trackingUrl: input.trackingUrl,
    trackingCarrier: input.trackingCarrier,
    orderId: input.orderId,
    profileUrl: profileUrl(input),
  });
}