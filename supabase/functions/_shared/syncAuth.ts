import { createClient } from "jsr:@supabase/supabase-js@2";
import { isPostbackSecretStrong, timingSafeEqual } from "./postbackSecret.ts";

export type SyncAuthResult =
  | { authorized: true }
  | { authorized: false; status: number; error: string };

/** Sync serwisowy: cron (X-Sync-Cron-Secret) lub moderator z JWT. */
export async function authorizePrivilegedSync(req: Request): Promise<SyncAuthResult> {
  const cronSecret = (Deno.env.get("SYNC_CRON_SECRET") ?? "").trim();
  const headerSecret =
    req.headers.get("X-Sync-Cron-Secret")
    ?? req.headers.get("x-sync-cron-secret")
    ?? req.headers.get("x-sync-secret")
    ?? "";
  if (isPostbackSecretStrong(cronSecret) && timingSafeEqual(cronSecret, headerSecret)) {
    return { authorized: true };
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { authorized: false, status: 401, error: "Unauthorized" };
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return { authorized: false, status: 500, error: "Server misconfigured" };
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) {
    return { authorized: false, status: 401, error: "Unauthorized" };
  }

  const serviceClient = createClient(supabaseUrl, serviceKey);
  const { data: profile } = await serviceClient
    .from("user_profiles")
    .select("is_moderator")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_moderator) {
    return { authorized: false, status: 403, error: "Forbidden" };
  }

  return { authorized: true };
}