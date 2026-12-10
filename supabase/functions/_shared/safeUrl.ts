const BLOCKED_SCHEME = /^(javascript|data|vbscript|file|blob):/i;

/** Tylko http(s) — dla redirectów i linków partnerskich na edge. */
export function sanitizeExternalUrl(raw: string | null | undefined, base?: string): string | null {
  if (raw == null || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || BLOCKED_SCHEME.test(trimmed)) return null;

  try {
    const baseUrl = base ?? "https://netpunkt.pl";
    const url = new URL(trimmed, baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.href;
  } catch {
    return null;
  }
}