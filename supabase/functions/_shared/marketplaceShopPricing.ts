/** Wycena produktów portali: cena źródłowa → PLN → netPunkty + opłata serwisowa. */

export type MarketplacePricingSettings = {
  pointRate: number;
  serviceFeePercent: number;
  fxUsdPln: number;
  fxEurPln: number;
};

const DEFAULTS: MarketplacePricingSettings = {
  pointRate: 0.1,
  serviceFeePercent: 5,
  fxUsdPln: 4,
  fxEurPln: 4.3,
};

/** Parsuje pierwszą liczbę z tekstu ceny (np. „12.99 USD”, „45,67 zł”). */
export function parseSourcePricePln(
  sourcePriceText: string | null | undefined,
  fx: Pick<MarketplacePricingSettings, "fxUsdPln" | "fxEurPln">,
): number | null {
  const raw = String(sourcePriceText ?? "").trim();
  if (!raw) return null;

  const match = raw.match(/([\d][\d\s.,]*)\s*(PLN|zł|USD|\$|EUR|€)?/i);
  if (!match) return null;

  const numStr = match[1].replace(/\s/g, "").replace(",", ".");
  const amount = parseFloat(numStr);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const cur = (match[2] || "").toUpperCase();
  if (cur === "USD" || cur === "$") return amount * Math.max(0.01, fx.fxUsdPln);
  if (cur === "EUR" || cur === "€") return amount * Math.max(0.01, fx.fxEurPln);
  return amount;
}

export function computeMarketplacePointsPrice(
  sourcePriceText: string | null | undefined,
  settings: Partial<MarketplacePricingSettings> = {},
): { points: number; plnWithFee: number } | null {
  const cfg = { ...DEFAULTS, ...settings };
  const rate = Math.max(0.0001, cfg.pointRate);
  const feeMult = 1 + Math.max(0, cfg.serviceFeePercent) / 100;

  const plnBase = parseSourcePricePln(sourcePriceText, cfg);
  if (plnBase == null) return null;

  const plnWithFee = plnBase * feeMult;
  const points = Math.max(1, Math.ceil(plnWithFee / rate));
  return { points, plnWithFee };
}

export async function loadMarketplacePricingSettings(
  service: { from: (t: string) => { select: (s: string) => { in: (k: string, v: string[]) => Promise<{ data?: { setting_key: string; setting_value: string }[] }> } } } },
): Promise<MarketplacePricingSettings> {
  const { data } = await service
    .from("site_settings")
    .select("setting_key, setting_value")
    .in("setting_key", [
      "point_rate",
      "shop_marketplace_service_fee_percent",
      "shop_fx_usd_pln",
      "shop_fx_eur_pln",
      "shop_use_nbp_fx",
    ]);

  const map = Object.fromEntries((data || []).map((r) => [r.setting_key, r.setting_value]));
  return {
    pointRate: Math.max(0.0001, parseFloat(map.point_rate ?? "0.1") || 0.1),
    serviceFeePercent: parseFloat(map.shop_marketplace_service_fee_percent ?? "5") || 5,
    fxUsdPln: parseFloat(map.shop_fx_usd_pln ?? "4") || 4,
    fxEurPln: parseFloat(map.shop_fx_eur_pln ?? "4.3") || 4.3,
  };
}