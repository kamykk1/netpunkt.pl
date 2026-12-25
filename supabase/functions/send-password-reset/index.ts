import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { clientIp } from "../_shared/rateLimit.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { requireAnonApiKey } from "../_shared/requireAnonApiKey.ts";
import { buildPasswordResetRedirect } from "../_shared/redirectOrigin.ts";
import { isPostbackSecretStrong, timingSafeEqual } from "../_shared/postbackSecret.ts";

async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, "POST, OPTIONS") });
  }
  if (req.method !== "POST") {
    return jsonCors(req, { error: "Method not allowed" }, 405, "POST, OPTIONS");
  }

  const edgeSecret = (Deno.env.get("PASSWORD_RESET_EDGE_SECRET") ?? "").trim();
  const callerSecret = req.headers.get("X-Password-Reset-Edge-Secret") ?? "";
  const edgeAuth =
    isPostbackSecretStrong(edgeSecret) && timingSafeEqual(edgeSecret, callerSecret);

  if (!edgeAuth) {
    const originFail = requireAllowedOrigin(req, "POST, OPTIONS");
    if (originFail) {
      return new Response(originFail.body, {
        status: originFail.status,
        headers: { ...buildCorsHeaders(req, "POST, OPTIONS"), "Content-Type": "application/json" },
      });
    }

    const authFail = requireAnonApiKey(req);
    if (authFail) {
      return new Response(authFail.body, {
        status: authFail.status,
        headers: { ...buildCorsHeaders(req, "POST, OPTIONS"), "Content-Type": "application/json" },
      });
    }
  }

  const ip = clientIp(req);
  const ipRl = await distributedRateLimit(`pwd-reset-ip:${ip}`, 3, 15 * 60_000);
  if (!ipRl.allowed) {
    return jsonCors(req, {
      ok: true,
      message: "Sprawdź swoją skrzynkę email — wysłaliśmy instrukcję resetu hasła.",
    }, 200, "POST, OPTIONS");
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { email } = body;
    if (!email || typeof email !== "string") {
      return jsonCors(req, { error: "email required" }, 400, "POST, OPTIONS");
    }

    const normalized = email.trim().toLowerCase();
    if (normalized.length > 320) {
      return jsonCors(req, { error: "email required" }, 400, "POST, OPTIONS");
    }

    const emailRl = await distributedRateLimit(`pwd-reset-email:${normalized}`, 2, 60 * 60_000);
    if (!emailRl.allowed) {
      return jsonCors(req, {
        ok: true,
        message: "Sprawdź swoją skrzynkę email — wysłaliśmy instrukcję resetu hasła.",
      }, 200, "POST, OPTIONS");
    }

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const emailHash = await sha256(normalized);
    const ipHash = await sha256(ip);
    await service.from("password_reset_attempts").insert({ email_hash: emailHash, ip_hash: ipHash });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    const redirectTo = buildPasswordResetRedirect();
    if (!redirectTo) {
      console.error("send-password-reset: brak SITE_URL / PUBLIC_ORIGIN (https)");
      return jsonCors(req, {
        ok: true,
        message: "Sprawdź swoją skrzynkę email — wysłaliśmy instrukcję resetu hasła.",
      }, 200, "POST, OPTIONS");
    }

    const { error } = await supabase.auth.resetPasswordForEmail(normalized, { redirectTo });
    if (error) console.error("password reset error", error.message);

    return jsonCors(req, {
      ok: true,
      message: "Sprawdź swoją skrzynkę email — wysłaliśmy instrukcję resetu hasła.",
    }, 200, "POST, OPTIONS");
  } catch (err) {
    console.error("send-password-reset failed", err);
    return jsonCors(req, {
      ok: true,
      message: "Sprawdź swoją skrzynkę email — wysłaliśmy instrukcję resetu hasła.",
    }, 200, "POST, OPTIONS");
  }
});