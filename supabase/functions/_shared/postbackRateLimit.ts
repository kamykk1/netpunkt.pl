import { rateLimit, clientIp } from "./rateLimit.ts";
import { postbackJson } from "./postbackResponse.ts";

/** Limit żądań postbacku z jednego IP (ochrona przed floodem). */
export function enforcePostbackRateLimit(
  req: Request,
  routeKey: string,
  maxPerMinute = 120,
): Response | null {
  const ip = clientIp(req);
  const rl = rateLimit(`postback:${routeKey}:${ip}`, maxPerMinute, 60_000);
  if (!rl.allowed) {
    return postbackJson({ error: "Too many requests" }, 429);
  }
  return null;
}