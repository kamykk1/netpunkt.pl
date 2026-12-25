/** Udział użytkownika w prowizji sieci (0–1) z ustawienia cashback_user_share_percent. */
export function cashbackShareRatio(percentRaw: string | null | undefined): number {
  const n = parseFloat(String(percentRaw ?? "40").replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return 0.4;
  return Math.min(1, Math.max(0.01, n / 100));
}

/** Kwota cashbacku zapisywana w tx (PLN) — ułamek prowizji dla użytkownika. */
export function userCashbackFromCommission(commissionPln: number, percentRaw: string | null | undefined): number {
  if (!Number.isFinite(commissionPln) || commissionPln <= 0) return 0;
  const share = cashbackShareRatio(percentRaw);
  return Math.round(commissionPln * share * 100) / 100;
}