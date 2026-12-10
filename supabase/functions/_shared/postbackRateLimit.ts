import { clientIp } from "./rateLimit.ts";
import { distributedRateLimit } from "./distributedRateLimit.ts";
import { postbackJson } from "./postbackResponse.ts";

/** Limit żądań postbacku z jednego IP (ochrona przed floodem). */
export async function enforcePostbackRateLimit(
  req: Request,
  routeKey: string,
  maxPerMinute = 120,
): Promise<Response | null> {
  const ip = clientIp(req);
  const rl = await distributedRateLimit(`postback:${routeKey}:${ip}`, maxPerMinute, 60_000);
  if (!rl.allowed) {
    return postbackJson({ error: "Too many requests" }, 429);
  }
  return null;
}