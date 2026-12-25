/** Minimalna integracja Stripe Checkout (REST, bez SDK). */

function encodeForm(data: Record<string, string>): string {
  return Object.entries(data)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

export function resolveShopReturnBase(req: Request): string {
  const origin = req.headers.get("Origin")?.trim();
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/$/, "");
  }
  const site = (Deno.env.get("SITE_URL") ?? Deno.env.get("PUBLIC_ORIGIN") ?? "").replace(/\/$/, "");
  if (site) return site;
  return "https://netpunkt.pl";
}

export async function createStripeCheckoutSession(params: {
  secretKey: string;
  productName: string;
  amountGrosze: number;
  currency?: string;
  orderId: string;
  userId: string;
  successBaseUrl: string;
  cancelBaseUrl: string;
}): Promise<{ url: string; sessionId: string }> {
  const amount = Math.max(50, Math.round(params.amountGrosze));
  const currency = (params.currency || "pln").toLowerCase();
  const successUrl = `${params.successBaseUrl}/Shop?shop_payment=success&order_id=${params.orderId}`;
  const cancelUrl = `${params.cancelBaseUrl}/Shop?shop_payment=cancel&order_id=${params.orderId}`;

  const form: Record<string, string> = {
    mode: "payment",
    success_url: successUrl,
    cancel_url: cancelUrl,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": currency,
    "line_items[0][price_data][unit_amount]": String(amount),
    "line_items[0][price_data][product_data][name]": params.productName.slice(0, 120),
    "metadata[order_id]": params.orderId,
    "metadata[user_id]": params.userId,
    client_reference_id: params.orderId,
  };

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: encodeForm(form),
    signal: AbortSignal.timeout(25_000),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Stripe checkout error:", res.status, json);
    throw new Error(json?.error?.message || "Nie udało się utworzyć sesji Stripe.");
  }
  if (!json.url || !json.id) throw new Error("Stripe zwrócił niepełną odpowiedź.");
  return { url: json.url as string, sessionId: json.id as string };
}

/** Weryfikacja podpisu webhook Stripe (whsec_). */
export async function verifyStripeWebhookSignature(
  payload: string,
  signatureHeader: string | null,
  webhookSecret: string,
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret.startsWith("whsec_")) return false;

  const parts = signatureHeader.split(",").map((p) => p.trim());
  const tPart = parts.find((p) => p.startsWith("t="));
  const v1Part = parts.find((p) => p.startsWith("v1="));
  if (!tPart || !v1Part) return false;

  const timestamp = tPart.slice(2);
  const expectedSig = v1Part.slice(3);
  const signedPayload = `${timestamp}.${payload}`;

  const keyBytes = Uint8Array.from(
    atob(webhookSecret.slice(6)),
    (c) => c.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedPayload));
  const computed = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");

  if (computed.length !== expectedSig.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) diff |= computed.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  return diff === 0;
}