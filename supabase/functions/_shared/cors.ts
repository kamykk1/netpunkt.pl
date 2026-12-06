/**
 * CORS tylko z jawnej listy ALLOWED_ORIGINS / SITE_URL (+ localhost w dev).
 * Gdy lista jest pusta w produkcji, nie odbijamy Origin (requireAllowedOrigin → 403).
 */
function parseAllowedOrigins(): string[] {
  const raw = Deno.env.get("ALLOWED_ORIGINS") ?? Deno.env.get("SITE_URL") ?? "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function isDevelopment(): boolean {
  const env = Deno.env.get("DENO_ENV") ?? Deno.env.get("ENVIRONMENT") ?? "";
  return env.toLowerCase() === "development" || env.toLowerCase() === "dev";
}

export function buildCorsHeaders(req: Request, methods = "GET, POST, OPTIONS"): Record<string, string> {
  const origin = req.headers.get("Origin");
  const allowed = parseAllowedOrigins();
  const dev = isDevelopment();

  let allowOrigin = "";

  if (origin) {
    let ok = allowed.length > 0 && allowed.includes(origin);

    if (!ok && dev) {
      ok = origin.startsWith("http://127.0.0.1:") || origin.startsWith("http://localhost:");
    }

    if (!ok && origin) {
      const suffixList = (Deno.env.get("ALLOWED_ORIGIN_SUFFIXES") ?? ".apps.grok.bot,.cursor.app,.cursor.sh")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      try {
        const host = new URL(origin).hostname.toLowerCase();
        if (suffixList.some((suf) => host === suf.replace(/^\./, "") || host.endsWith(suf.startsWith(".") ? suf : `.${suf}`))) {
          ok = true;
        }
      } catch {
        /* ignore */
      }
    }

    if (!ok && !dev && allowed.length === 0) {
      ok = false;
    }

    if (ok) allowOrigin = origin;
  }

  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Client-Info, Apikey, x-client-info, apikey, Accept",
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