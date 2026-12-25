import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";

export type AdminCheckResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

/** Weryfikacja admina po user_id (RPC security definer — tylko service_role). */
export async function requireAdminUser(
  service: SupabaseClient,
  userId: string,
): Promise<AdminCheckResult> {
  if (!userId) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  const { data, error } = await service.rpc("user_is_admin_by_id", { p_user_id: userId });
  if (error) {
    console.error("user_is_admin_by_id:", error.message);
    return { ok: false, status: 500, error: "Internal error" };
  }
  if (data !== true) {
    return { ok: false, status: 403, error: "Forbidden" };
  }
  return { ok: true };
}

export function serviceClientFromEnv(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}