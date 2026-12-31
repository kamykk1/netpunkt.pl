/** HTML maila o statusie zamówienia sklepu — logika zgodna z src/lib/shopOrderStatusEmail.js */

import { wrapNetpunktEmailBody } from "./emailLayout.ts";
import { escapeHtmlText } from "./emailPlaceholders.ts";

export const SHOP_ORDER_STATUS_LABELS: Record<string, string> = {
  pending: "Oczekuje realizacji",
  processing: "W realizacji",
  ordered_at_supplier: "Zamówione u dostawcy",
  shipped: "Wysłane",
  delivered: "Dostarczone",
  completed: "Zamknięte",
  cancelled: "Anulowane",
  awaiting_payment: "Oczekuje płatności",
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
  if (!id) return CARRIER_LABELS.other;
  return CARRIER_LABELS[id || ""] || CARRIER_LABELS.other;
}

export function buildShopOrderStatusEmail(opts: {
  productName: string;
  status: string;
  statusMessage?: string | null;
  trackingUrl?: string | null;
  trackingCarrier?: string | null;
  orderId?: string;
  profileUrl?: string;
}): { subject: string; body: string } {
  const site = "https://netpunkt.pl";
  const profileUrl = opts.profileUrl || `${site}/Profile#shop-orders`;
  const statusLabel = SHOP_ORDER_STATUS_LABELS[opts.status] || opts.status;
  const orderRef = opts.orderId ? opts.orderId.slice(-6).toUpperCase() : "";
  const subject = orderRef
    ? `Zamówienie #${orderRef} — ${statusLabel}`
    : `Zamówienie — ${statusLabel}`;

  const lines: string[] = [];
  if (opts.productName) {
    lines.push(
      `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 12px"><strong>${escapeHtmlText(opts.productName)}</strong></p>`,
    );
  }
  lines.push(
    `<p style="color:#e2e8f0;line-height:1.6;margin:0 0 8px">Status: <strong>${escapeHtmlText(statusLabel)}</strong></p>`,
  );
  if (opts.statusMessage) {
    lines.push(
      `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">${escapeHtmlText(opts.statusMessage)}</p>`,
    );
  }
  if (opts.trackingUrl) {
    const tr = escapeHtmlText(opts.trackingUrl);
    lines.push(
      `<p style="color:#94a3b8;font-size:13px;margin:0 0 8px">Przewoźnik: ${escapeHtmlText(carrierLabel(opts.trackingCarrier))}</p>`,
      `<p style="margin:0 0 20px">
        <a href="${tr}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Śledź przesyłkę</a>
      </p>`,
    );
  }
  lines.push(
    `<p style="margin:0 0 8px">
      <a href="${escapeHtmlText(profileUrl)}" style="color:#06b6d4;text-decoration:none">Zobacz zamówienie w profilu</a>
    </p>`,
  );

  const body = wrapNetpunktEmailBody({
    heading: escapeHtmlText("Aktualizacja zamówienia"),
    innerHtml: lines.join("\n"),
    showAccountLine: true,
  });

  return { subject, body };
}