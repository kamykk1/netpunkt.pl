import { createClient } from "jsr:@supabase/supabase-js@2";
import { rateLimit as memoryRateLimit } from "./rateLimit.ts";

/** Limit żądań współdzielony w Postgres (service_role); fallback na pamięć procesu. */
export async function distributedRateLimit(
  key: string,
  max: number,
  windowMs: number,
): Promise<{ allowed: true } | { allowed: false; retryAfterSec: number }> {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (url && serviceKey) {
    try {
      const admin = createClient(url, serviceKey);
      const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
      const { data, error } = await admin.rpc("edge_rate_limit_check", {
        p_key: key.slice(0, 200),
        p_max: max,
        p_window_sec: windowSec,
      });
      if (!error && data && typeof data === "object") {
        const row = data as { allowed?: boolean; retry_after_sec?: number };
        if (row.allowed === false) {
          return {
            allowed: false,
            retryAfterSec: Math.max(1, Number(row.retry_after_sec) || 60),
          };
        }
        if (row.allowed === true) return { allowed: true };
      }
    } catch (e) {
      console.warn("distributedRateLimit fallback:", e);
    }
  }
  return memoryRateLimit(key, max, windowMs);
}