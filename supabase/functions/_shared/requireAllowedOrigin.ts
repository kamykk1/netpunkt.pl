import { buildCorsHeaders } from "./cors.ts";

/** Odrzuca żądania spoza dozwolonych Origin (anti-CSRF / nadużycia z innych stron). */
export function requireAllowedOrigin(req: Request, methods = "GET, POST, OPTIONS"): Response | null {
  const cors = buildCorsHeaders(req, methods);
  if (!cors["Access-Control-Allow-Origin"]) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
  return null;
}