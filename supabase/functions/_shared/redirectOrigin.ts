function isDevelopment(): boolean {
  const env = Deno.env.get("DENO_ENV") ?? Deno.env.get("ENVIRONMENT") ?? "";
  return env.toLowerCase() === "development" || env.toLowerCase() === "dev";
}

/** Dozwolony adres resetu hasła — wyłącznie SITE_URL / PUBLIC_ORIGIN (https w produkcji). */
export function resolveSiteRedirectBase(): string | null {
  const candidates = [
    Deno.env.get("SITE_URL") ?? "",
    Deno.env.get("PUBLIC_ORIGIN") ?? "",
  ];
  for (const raw of candidates) {
    const base = raw.trim().replace(/\/$/, "");
    if (!base) continue;
    try {
      const u = new URL(base);
      if (u.protocol !== "http:" && u.protocol !== "https:") continue;
      if (!isDevelopment() && u.protocol !== "https:") continue;
      return `${u.origin}`;
    } catch {
      /* następny */
    }
  }
  return null;
}

export function buildPasswordResetRedirect(): string | null {
  const origin = resolveSiteRedirectBase();
  if (!origin) return null;
  return `${origin}/reset-password`;
}