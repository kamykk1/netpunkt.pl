import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function extractPostbackSecret(
  params: Record<string, string>,
  url: URL,
): string {
  const fromParams =
    params.secret
    ?? params.token
    ?? params.api_secret
    ?? params.password
    ?? params.checksum
    ?? "";
  if (fromParams) return String(fromParams);
  return url.searchParams.get("secret")
    ?? url.searchParams.get("token")
    ?? url.searchParams.get("password")
    ?? "";
}

/** Sekret postbacku afiliacyjnego: env per sieć → env global → site_settings. */
export async function resolveAffiliatePostbackSecret(
  admin: SupabaseClient,
  network: string,
): Promise<string> {
  const net = network.toLowerCase();
  const envPer = Deno.env.get(`AFFILIATE_POSTBACK_SECRET_${net.toUpperCase()}`);
  if (envPer?.trim()) return envPer.trim();

  const envGlobal = Deno.env.get("AFFILIATE_POSTBACK_SECRET");
  if (envGlobal?.trim()) return envGlobal.trim();

  const keys = [`affiliate_postback_secret_${net}`, "affiliate_postback_secret"];
  for (const key of keys) {
    const { data } = await admin
      .from("site_settings")
      .select("setting_value")
      .eq("setting_key", key)
      .maybeSingle();
    const v = data?.setting_value?.trim();
    if (v) return v;
  }
  return "";
}

export async function assertAffiliatePostbackAuthorized(
  req: Request,
  admin: SupabaseClient,
  network: string,
  params: Record<string, string>,
  url: URL,
): Promise<Response | null> {
  const expected = await resolveAffiliatePostbackSecret(admin, network);
  if (!expected) {
    console.error(`affiliate-postback: brak skonfigurowanego sekretu dla '${network}'`);
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  const provided = extractPostbackSecret(params, url);
  if (!timingSafeEqual(expected, String(provided ?? ""))) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return null;
}