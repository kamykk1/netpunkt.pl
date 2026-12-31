import { escapeHtmlText } from "./emailPlaceholders.ts";
import { buildShopOrderStatusEmail } from "./shopOrderStatusEmail.ts";

export type ShopOrderEmailInput = {
  productName: string;
  status: string;
  statusMessage?: string | null;
  trackingUrl?: string | null;
  trackingCarrier?: string | null;
  orderId?: string;
  profileUrl: string;
  statusLabel: string;
};

const CARRIER_LABELS: Record<string, string> = {
  inpost: "InPost",
  dhl: "DHL",
  dpd: "DPD",
  ups: "UPS",
  fedex: "FedEx",
  poczta: "Poczta Polska",
  aliexpress: "AliExpress",
  other: "Kurier",
};

function carrierLabel(id: string | null | undefined): string {
  return CARRIER_LABELS[id || ""] || CARRIER_LABELS.other;
}

/** Bezpieczny fragment HTML z przyciskiem śledzenia (kontrolowany przez backend). */
export function buildTrackingBlockHtml(
  trackingUrl: string | null | undefined,
  trackingCarrier: string | null | undefined,
): string {
  if (!trackingUrl?.trim()) return "";
  const tr = escapeHtmlText(trackingUrl.trim());
  return `<p style="color:#94a3b8;font-size:13px;margin:0 0 8px">Przewoźnik: ${escapeHtmlText(carrierLabel(trackingCarrier))}</p>
<p style="margin:0 0 20px">
  <a href="${tr}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Śledź przesyłkę</a>
</p>`;
}

export function shopOrderRef(orderId?: string): string {
  return orderId ? orderId.slice(-6).toUpperCase() : "";
}

/** Podstawia pola zamówienia sklepu w szablonie z panelu (body/subject). */
export function applyShopOrderEmailPlaceholders(
  template: string,
  input: ShopOrderEmailInput,
): string {
  const orderRef = shopOrderRef(input.orderId);
  const trackingBlock = buildTrackingBlockHtml(input.trackingUrl, input.trackingCarrier);
  const msg = input.statusMessage?.trim()
    ? escapeHtmlText(input.statusMessage)
    : "";

  return String(template)
    .replace(/\{\{product_name\}\}/g, escapeHtmlText(input.productName || ""))
    .replace(/\{\{status_label\}\}/g, escapeHtmlText(input.statusLabel))
    .replace(/\{\{status_message\}\}/g, msg)
    .replace(/\{\{order_ref\}\}/g, escapeHtmlText(orderRef))
    .replace(/\{\{profile_url\}\}/g, input.profileUrl)
    .replace(/\{\{tracking_block\}\}/g, trackingBlock);
}

/** Szablon DB lub domyślny HTML z kodu. */
export function resolveShopOrderStatusEmailContent(
  input: ShopOrderEmailInput,
  template: { subject_pl?: string | null; body_pl?: string | null; html_content?: string | null } | null,
): { subject: string; body: string } {
  const orderRef = shopOrderRef(input.orderId);
  const fallbackSubject = orderRef
    ? `Zamówienie #${orderRef} — ${input.statusLabel}`
    : `Zamówienie — ${input.statusLabel}`;

  const htmlSource = template?.body_pl || template?.html_content || "";
  if (htmlSource.trim()) {
    const subjTpl = template?.subject_pl || fallbackSubject;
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
    profileUrl: input.profileUrl,
  });
}