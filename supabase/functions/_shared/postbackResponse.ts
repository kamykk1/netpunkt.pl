/** Odpowiedzi postbacków partnerskich — bez nagłówków CORS (wołają je serwery, nie przeglądarki). */
export function postbackJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}