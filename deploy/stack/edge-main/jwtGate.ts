import { verify } from "https://deno.land/x/djwt@v3.0.2/mod.ts";

function bearerToken(req: Request): string {
  const auth = req.headers.get("Authorization") ?? "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  return (m?.[1] ?? "").trim();
}

/** Weryfikacja HS256 (GoTrue / Supabase JWT). */
export async function hasValidSupabaseJwt(req: Request): Promise<boolean> {
  const secret = Deno.env.get("JWT_SECRET") ?? "";
  const token = bearerToken(req);
  if (!secret || !token) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    await verify(token, key);
    return true;
  } catch {
    return false;
  }
}