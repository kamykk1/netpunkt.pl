/**
 * CORS tylko z jawnej listy ALLOWED_ORIGINS / SITE_URL (+ localhost w dev).
 * Gdy lista jest pusta w produkcji, nie odbijamy Origin (requireAllowedOrigin → 403).
 */
function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/$/, "");
}

/** Lista originów z ALLOWED_ORIGINS + SITE_URL, PUBLIC_ORIGIN, SUPABASE_URL (API zewnętrzne). */
function parseAllowedOrigins(): string[] {
  const chunks = [
    Deno.env.get("ALLOWED_ORIGINS") ?? "",
    Deno.env.get("SITE_URL") ?? "",
    Deno.env.get("PUBLIC_ORIGIN") ?? "",
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("PUBLISH_APP_ORIGINS") ?? "https://netpunkt-podglad.apps.grok.bot",
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const chunk of chunks) {
    for (const part of chunk.split(",")) {
      const o = normalizeOrigin(part);
      if (o && !seen.has(o)) {
        seen.add(o);
        out.push(o);
      }
    }
  }
  return out;
}

function isDevelopment(): boolean {
  const env = Deno.env.get("DENO_ENV") ?? Deno.env.get("ENVIRONMENT") ?? "";
  return env.toLowerCase() === "development" || env.toLowerCase() === "dev";
}

/** Czy origin (np. https://netpunkt.pl) jest dozwolony. */
function originMatches(origin: string, allowed: string[], dev: boolean): boolean {
  const needle = normalizeOrigin(origin);
  let ok = allowed.length > 0 && allowed.some((a) => normalizeOrigin(a) === needle);

  if (!ok && dev) {
    ok = origin.startsWith("http://127.0.0.1:") || origin.startsWith("http://localhost:");
  }

  if (!ok) {
    const suffixRaw = Deno.env.get("ALLOWED_ORIGIN_SUFFIXES") ?? "";
    const suffixList = suffixRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (suffixList.length === 0) {
      return false;
    }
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

  return ok;
}

export function buildCorsHeaders(req: Request, methods = "GET, POST, OPTIONS"): Record<string, string> {
  const origin = req.headers.get("Origin");
  const allowed = parseAllowedOrigins();
  const dev = isDevelopment();

  let allowOrigin = "";

  if (origin && originMatches(origin, allowed, dev)) {
    allowOrigin = origin;
  } else if (!origin) {
    // curl z serwera i część żądań same-origin nie wysyła Origin — wtedy Referer / Sec-Fetch-Site.
    const referer = req.headers.get("Referer");
    if (referer) {
      try {
        const refOrigin = new URL(referer).origin;
        if (originMatches(refOrigin, allowed, dev)) allowOrigin = refOrigin;
      } catch {
        /* ignore */
      }
    }
    if (!allowOrigin) {
      const secFetchSite = req.headers.get("Sec-Fetch-Site");
      if (secFetchSite === "same-origin" || secFetchSite === "same-site") {
        const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
        if (site && originMatches(site, allowed, dev)) allowOrigin = site;
      }
    }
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