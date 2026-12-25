/**
 * Pomocnicze obliczenia ekonomii netPunktów (spójne z point_rate = 0,01 i ~40% budżetu z prowizji).
 */

/** Szacowany koszt wypłaty w PLN. */
export function netpunktyToPln(points, pointRate = 0.01) {
  const p = Number(points) || 0;
  const r = Number(pointRate) || 0.01;
  return Math.round(p * r * 100) / 100;
}

/**
 * Maks. netPunktów przy danej prowizji PLN (budżet użytkownika × rezerwa marży platformy).
 * @param {number} commissionPln — oczekiwana prowizja od partnera
 * @param {object} opts
 */
export function maxNetpunktyForCommission(
  commissionPln,
  { userShare = 0.4, platformReserve = 0.25, pointRate = 0.01 } = {},
) {
  const c = Number(commissionPln) || 0;
  if (c <= 0) return 0;
  const budgetPln = c * userShare * (1 - platformReserve);
  return Math.max(0, Math.floor(budgetPln / pointRate));
}

/** Domyślne netPunktów SP — ~30% prowizji referencyjnej przy kursie 0,01 (z zapasem marży). */
export const SP_POINTS_DEFAULTS = {
  sp_points_kredyt_gotowkowy: '2400',
  sp_points_kredyt_konsolidacyjny: '2900',
  sp_points_konto_osobiste: '1000',
  sp_points_konto_firmowe: '1500',
  sp_points_konto_oszczednosciowe: '750',
  sp_points_lokata: '1200',
  sp_points_kredyt_hipoteczny: '7200',
};