/**
 * Limiter w pamięci procesu edge — ogranicza pojedynczy worker; dodatkowo cap mapy
 * i okresowe czyszczenie, żeby uniknąć wyczerpania pamięci przy ataku wieloma kluczami.
 */
const MAX_BUCKETS = 8_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function pruneBuckets(now: number) {
  if (buckets.size <= MAX_BUCKETS) return;
  for (const [key, row] of buckets) {
    if (now >= row.resetAt) buckets.delete(key);
    if (buckets.size <= MAX_BUCKETS * 0.75) break;
  }
  if (buckets.size > MAX_BUCKETS) {
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      if (++removed >= buckets.size - MAX_BUCKETS + 500) break;
    }
  }
}

export function rateLimit(
  key: string,
  max: number,
  windowMs: number,
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const safeMax = Math.max(1, Math.min(max, 500));
  const safeWindow = Math.max(1_000, Math.min(windowMs, 3_600_000));
  const now = Date.now();
  pruneBuckets(now);

  const row = buckets.get(key);
  if (!row || now >= row.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + safeWindow });
    return { allowed: true };
  }
  if (row.count >= safeMax) {
    return { allowed: false, retryAfterSec: Math.ceil((row.resetAt - now) / 1000) };
  }
  row.count += 1;
  return { allowed: true };
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || req.headers.get("cf-connecting-ip")
    || "unknown";
}

export function apiKeyFingerprint(req: Request): string {
  const k = req.headers.get("apikey")?.trim() ?? "";
  if (k.length < 8) return "none";
  return k.slice(0, 12);
}