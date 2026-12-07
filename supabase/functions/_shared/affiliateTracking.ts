/** Wyciąganie URL śledzącego z surowych odpowiedzi sieci afiliacyjnych. */

export function firstHttpUrl(...candidates: unknown[]): string {
  for (const c of candidates) {
    const s = String(c ?? "").trim();
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith("//")) return `https:${s}`;
  }
  return "";
}

export function normalizeTrackingUrl(raw: unknown): string {
  return firstHttpUrl(raw);
}

export function deepHttpUrl(obj: unknown, depth = 0): string {
  if (depth > 6 || obj == null) return "";
  if (typeof obj === "string") return firstHttpUrl(obj);
  if (typeof obj !== "object") return "";
  const o = obj as Record<string, unknown>;
  const prefer = [
    "goto_link", "gotolink", "promocode_link", "tracking_url", "affiliate_url",
    "defaultTrackUri", "defaultTrackingUrl", "trackingUrl", "link", "url",
    "site_url", "landing_url", "deeplink", "tracking_link", "preview_url",
  ];
  for (const k of prefer) {
    const hit = firstHttpUrl(o[k]);
    if (hit) return hit;
  }
  for (const v of Object.values(o)) {
    const hit = deepHttpUrl(v, depth + 1);
    if (hit) return hit;
  }
  return "";
}

export async function fetchAdmitadWebsiteId(token: string, configured: string): Promise<string> {
  if (configured?.trim()) return configured.trim();
  const res = await fetch("https://api.admitad.com/websites/?limit=1", {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return "";
  const d = await res.json();
  return String(d.results?.[0]?.id ?? "");
}

export async function admitadDeeplink(
  token: string,
  websiteId: string,
  campaignId: string,
  destUrl: string,
): Promise<string> {
  if (!websiteId || !campaignId || !destUrl) return "";
  const res = await fetch(
    `https://api.admitad.com/deeplink/${websiteId}/advcampaign/${campaignId}/?ulp=${encodeURIComponent(destUrl)}`,
    { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) },
  );
  if (!res.ok) return firstHttpUrl(destUrl);
  const arr = await res.json();
  const link = Array.isArray(arr) && arr[0]?.link ? arr[0].link : destUrl;
  return firstHttpUrl(link, destUrl);
}

export async function buildAdmitadCampaignDestMap(token: string, maxOffset = 800): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const cap = Math.max(100, Math.min(maxOffset, 2000));
  for (let offset = 0; offset < cap; offset += 100) {
    const res = await fetch(`https://api.admitad.com/advcampaigns/?limit=100&offset=${offset}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) break;
    const data = await res.json();
    const results: Record<string, unknown>[] = data.results ?? [];
    for (const c of results) {
      const id = String(c.id ?? "");
      const dest = firstHttpUrl(c.site_url, c.goto_link, deepHttpUrl(c));
      if (id && dest) map.set(id, dest);
    }
    if (results.length < 100) break;
  }
  return map;
}

export async function enrichAffiliateProductsTracking(
  products: Record<string, unknown>[],
  opts: {
    admitadToken?: string | null;
    admitadWebsiteId?: string;
    /** Limit kosztownych wywołań deeplink API (import sklepu). */
    maxDeeplinks?: number;
  },
): Promise<void> {
  const token = opts.admitadToken;
  let websiteId = opts.admitadWebsiteId?.trim() ?? "";
  let deeplinkBudget = Math.max(0, opts.maxDeeplinks ?? 40);
  if (token) {
    if (!websiteId) websiteId = await fetchAdmitadWebsiteId(token, "");
    if (websiteId) {
      const campDest = await buildAdmitadCampaignDestMap(token, 600);
      for (const p of products) {
        const net = String(p.source_network ?? "");
        let track = normalizeTrackingUrl(p.tracking_url) || normalizeTrackingUrl(p.product_url);
        if (track) {
          p.tracking_url = track;
          continue;
        }
        if (net !== "admitad") continue;
        const meta = (p.metadata ?? {}) as Record<string, unknown>;
        const campaignId = String(meta.campaign_id ?? "").replace(/^campaign-/, "");
        const dest = firstHttpUrl(p.product_url, campDest.get(campaignId), campDest.get(String(meta.campaign_id ?? "")));
        if (campaignId && dest && websiteId && deeplinkBudget > 0) {
          track = await admitadDeeplink(token, websiteId, campaignId, dest);
          if (track) deeplinkBudget--;
        }
        if (!track && dest) track = dest;
        if (!track) {
          track = deepHttpUrl(p) || deepHttpUrl(meta);
        }
        if (track) p.tracking_url = track;
      }
      return;
    }
  }

  for (const p of products) {
    let track = normalizeTrackingUrl(p.tracking_url) || normalizeTrackingUrl(p.product_url) || deepHttpUrl(p);
    if (track) p.tracking_url = track;
  }
}