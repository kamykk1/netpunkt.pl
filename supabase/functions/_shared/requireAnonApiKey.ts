/** Wymaga nagłówka apikey zgodnego z anon key projektu (standard Supabase). */
export function requireAnonApiKey(req: Request): Response | null {
  const expected = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const got = req.headers.get("apikey") ?? req.headers.get("Apikey") ?? "";
  if (!expected || got !== expected) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return null;
}