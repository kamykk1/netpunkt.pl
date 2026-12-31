import { wrapNetpunktEmailBody, NETPUNKT_SITE_URL } from '@/lib/emailLayout';
import { SHOP_ORDER_STATUSES } from '@/lib/shopOrderStatusTemplates';
import { trackingCarrierLabel } from '@/lib/shopTrackingCarrier';

function esc(text) {
  return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Treść HTML maila o statusie zamówienia sklepu (placeholdery {{…}} jak w innych szablonach).
 */
export function buildShopOrderStatusEmail({
  productName,
  status,
  statusMessage,
  trackingUrl,
  trackingCarrier,
  orderId,
  profileUrl = `${NETPUNKT_SITE_URL}/Profile#shop-orders`,
}) {
  const statusLabel = SHOP_ORDER_STATUSES[status]?.label || status;
  const orderRef = orderId ? orderId.slice(-6).toUpperCase() : '';
  const subject = orderRef
    ? `Zamówienie #${orderRef} — ${statusLabel}`
  : `Zamówienie — ${statusLabel}`;

  const lines = [];
  if (productName) {
    lines.push(`<p style="color:#cbd5e1;line-height:1.6;margin:0 0 12px"><strong>${esc(productName)}</strong></p>`);
  }
  lines.push(`<p style="color:#e2e8f0;line-height:1.6;margin:0 0 8px">Status: <strong>${esc(statusLabel)}</strong></p>`);
  if (statusMessage) {
    lines.push(`<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">${esc(statusMessage)}</p>`);
  }
  if (trackingUrl) {
    const carrier = trackingCarrierLabel(trackingCarrier);
    lines.push(
      `<p style="color:#94a3b8;font-size:13px;margin:0 0 8px">Przewoźnik: ${esc(carrier)}</p>`,
      `<p style="margin:0 0 20px">
        <a href="${esc(trackingUrl)}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Śledź przesyłkę</a>
      </p>`,
    );
  }
  lines.push(
    `<p style="margin:0 0 8px">
      <a href="${esc(profileUrl)}" style="color:#06b6d4;text-decoration:none">Zobacz zamówienie w profilu</a>
    </p>`,
  );

  const body = wrapNetpunktEmailBody({
    heading: 'Aktualizacja zamówienia',
    innerHtml: lines.join('\n'),
    showAccountLine: true,
  });

  return { subject, body };
}