/** Wycena portali (front) — spójna z supabase/functions/_shared/marketplaceShopPricing.ts */

export function parseSourcePricePln(sourcePriceText, { fxUsdPln = 4, fxEurPln = 4.3 } = {}) {
  const raw = String(sourcePriceText ?? '').trim();
  if (!raw) return null;
  const match = raw.match(/([\d][\d\s.,]*)\s*(PLN|zł|USD|\$|EUR|€)?/i);
  if (!match) return null;
  const amount = parseFloat(match[1].replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cur = (match[2] || '').toUpperCase();
  if (cur === 'USD' || cur === '$') return amount * Math.max(0.01, fxUsdPln);
  if (cur === 'EUR' || cur === '€') return amount * Math.max(0.01, fxEurPln);
  return amount;
}

export function computeMarketplacePointsPrice(sourcePriceText, settings = {}) {
  const pointRate = Math.max(0.0001, Number(settings.pointRate) || 0.1);
  const serviceFeePercent = Number(settings.serviceFeePercent ?? 5) || 5;
  const plnBase = parseSourcePricePln(sourcePriceText, settings);
  if (plnBase == null) return null;
  const plnWithFee = plnBase * (1 + Math.max(0, serviceFeePercent) / 100);
  const points = Math.max(1, Math.ceil(plnWithFee / pointRate));
  return { points, plnWithFee };
}

/**
 * Efektywna cena netPunktów produktu (portale z auto_points_price).
 * @param {object} product
 * @param {object} pricingOpts { pointRate, serviceFeePercent, fxUsdPln, fxEurPln }
 */
export function getEffectiveShopPointsPrice(product, pricingOpts = {}) {
  if (!product) return 0;
  const manual = Number(product.points_price) || 0;
  if (product.auto_points_price === false || !product.source_price_text) {
    return manual;
  }
  const computed = computeMarketplacePointsPrice(product.source_price_text, pricingOpts);
  return computed?.points ?? manual;
}

export function getEffectiveShopPlnPrice(product, pricingOpts = {}) {
  const points = getEffectiveShopPointsPrice(product, pricingOpts);
  const rate = Math.max(0.0001, Number(pricingOpts.pointRate) || 0.1);
  const fromSource = computeMarketplacePointsPrice(product?.source_price_text, pricingOpts);
  if (fromSource?.plnWithFee) return fromSource.plnWithFee;
  return points * rate;
}