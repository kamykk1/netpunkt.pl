/** Prosty limiter w pamięci procesu (wystarcza na edge + ochronę przed prostym floodem). */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(
  key: string,
  max: number,
  windowMs: number,
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  const row = buckets.get(key);
  if (!row || now >= row.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }
  if (row.count >= max) {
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