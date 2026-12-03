/**
 * CORS z dozwolonym Origin (SITE_URL / ALLOWED_ORIGINS), zamiast gwiazdki.
 */
export function buildCorsHeaders(req: Request, methods = "GET, POST, OPTIONS"): Record<string, string> {
  const origin = req.headers.get("Origin");
  const allowed = (Deno.env.get("ALLOWED_ORIGINS") ?? Deno.env.get("SITE_URL") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const extraSuffixes = [".apps.grok.bot", ".cursor.app", ".cursor.sh"];
  let allowOrigin = "";

  if (origin) {
    const ok =
      allowed.some((a) => origin === a || origin.startsWith(a))
      || extraSuffixes.some((suf) => origin.endsWith(suf))
      || origin.startsWith("http://127.0.0.1:")
      || origin.startsWith("http://localhost:")
      || origin.startsWith("https://netpunkt-podglad.");
    if (ok) allowOrigin = origin;
  }

  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Client-Info, Apikey, x-client-info, apikey",
    "Vary": "Origin",
  };
  if (allowOrigin) headers["Access-Control-Allow-Origin"] = allowOrigin;
  return headers;
}

export function jsonCors(
  req: Request,
  body: unknown,
  status = 200,
  methods = "GET, POST, OPTIONS",
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...buildCorsHeaders(req, methods), "Content-Type": "application/json" },
  });
}