/**
 * Wycena katalogu nagród: punkty, gotówka (grosze) lub hybryda.
 * @param pointRate PLN za 1 punkt (np. 0.10)
 */
export function getShopPaymentOptions(product, pointRate, options = {}) {
  const pointsPrice = options.pointsPrice != null
    ? Math.max(0, Number(options.pointsPrice) || 0)
    : Math.max(0, Number(product?.points_price) || 0);
  const cashGrosze = Math.max(0, Number(product?.cash_price) || 0);
  const rate = Number(pointRate) > 0 ? Number(pointRate) : 0.1;
  const pointGrosze = Math.round(rate * 100);
  const totalGrosze = cashGrosze > 0 ? cashGrosze : Math.round(pointsPrice * rate * 100);
  const allowPointsPayment = options.allowPointsPayment !== false;

  return {
    pointsPrice,
    cashGrosze,
    totalGrosze,
    pointGrosze,
    allowsPoints: pointsPrice > 0 && allowPointsPayment,
    allowsCash: totalGrosze > 0,
    allowsHybrid: pointsPrice > 0 && totalGrosze > 0 && allowPointsPayment,
  };
}

export function computeHybridSplit(product, pointRate, userBalance, pointsToUse) {
  const { pointsPrice, totalGrosze, pointGrosze } = getShopPaymentOptions(product, pointRate);
  const maxPoints = Math.min(Math.max(0, Number(userBalance) || 0), pointsPrice);
  const points = Math.min(maxPoints, Math.max(0, Math.floor(Number(pointsToUse) || 0)));
  const coveredGrosze = Math.min(totalGrosze, points * pointGrosze);
  const cashGroszeDue = Math.max(0, totalGrosze - coveredGrosze);
  return { points, cashGroszeDue, totalGrosze, pointsPrice };
}