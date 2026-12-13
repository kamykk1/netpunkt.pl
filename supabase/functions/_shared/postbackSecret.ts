import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Sekret postbacku — nagłówki i POST body; query tylko gdy ALLOW_POSTBACK_SECRET_IN_QUERY=true (legacy GET). */
export function extractPostbackSecret(
  params: Record<string, string>,
  req: Request,
  url: URL,
): string {
  const fromHeader =
    req.headers.get("X-Postback-Secret")
    ?? req.headers.get("X-Webhook-Secret")
    ?? "";
  if (fromHeader.trim()) return fromHeader.trim();

  const fromParams =
    params.secret
    ?? params.token
    ?? params.api_secret
    ?? params.password
    ?? params.checksum
    ?? "";
  if (fromParams && req.method === "POST") return String(fromParams);

  const allowQuery =
    (Deno.env.get("ALLOW_POSTBACK_SECRET_IN_QUERY") ?? "false").trim().toLowerCase() === "true";
  if (allowQuery && req.method === "GET") {
    return url.searchParams.get("secret")
      ?? url.searchParams.get("token")
      ?? url.searchParams.get("password")
      ?? "";
  }
  return "";
}

const MIN_POSTBACK_SECRET_LEN = 16;

async function readSiteSetting(
  admin: SupabaseClient,
  key: string,
): Promise<string> {
  const { data } = await admin
    .from("site_settings")
    .select("setting_value")
    .eq("setting_key", key)
    .maybeSingle();
  return String(data?.setting_value ?? "").trim();
}

/** Sekret postbacku afiliacji: ENV ma pierwszeństwo, potem site_settings z panelu. */
export async function resolveAffiliatePostbackSecret(
  admin: SupabaseClient,
  network: string,
): Promise<string> {
  const net = network.toLowerCase();
  const envPer = Deno.env.get(`AFFILIATE_POSTBACK_SECRET_${net.toUpperCase()}`);
  if (envPer?.trim()) return envPer.trim();

  const envGlobal = Deno.env.get("AFFILIATE_POSTBACK_SECRET");
  if (envGlobal?.trim()) return envGlobal.trim();

  if (net === "admitad") {
    const admitadDb = await readSiteSetting(admin, "affiliate_postback_secret_admitad");
    if (admitadDb) return admitadDb;
  }
  if (net === "mylead") {
    const myleadDb = await readSiteSetting(admin, "affiliate_postback_secret_mylead");
    if (myleadDb) return myleadDb;
  }

  const sharedDb = await readSiteSetting(admin, "affiliate_postback_secret");
  if (sharedDb) return sharedDb;

  return "";
}

export function isPostbackSecretStrong(secret: string): boolean {
  return typeof secret === "string" && secret.trim().length >= MIN_POSTBACK_SECRET_LEN;
}

export async function assertAffiliatePostbackAuthorized(
  req: Request,
  admin: SupabaseClient,
  network: string,
  params: Record<string, string>,
  url: URL,
): Promise<Response | null> {
  const expected = await resolveAffiliatePostbackSecret(admin, network);
  if (!isPostbackSecretStrong(expected)) {
    console.error(
      `affiliate-postback: brak lub zbyt krótki AFFILIATE_POSTBACK_SECRET dla '${network}' (min ${MIN_POSTBACK_SECRET_LEN} znaków)`,
    );
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  const provided = extractPostbackSecret(params, req, url);
  if (!timingSafeEqual(expected, String(provided ?? ""))) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return null;
}