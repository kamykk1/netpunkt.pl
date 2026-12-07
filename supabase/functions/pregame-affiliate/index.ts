import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const METHODS = "GET, POST, OPTIONS";

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...buildCorsHeaders(req, METHODS), "Content-Type": "application/json" },
  });
}

function appendTrackingParams(baseUrl: string, network: string, subid: string): string {
  if (!baseUrl) return "";
  try {
    const u = new URL(baseUrl);
    if (network === "admitad") u.searchParams.set("subid", subid);
    else if (network === "mylead") {
      u.searchParams.set("ml_sub1", subid);
      u.searchParams.set("subid", subid);
    } else u.searchParams.set("subid", subid);
    return u.toString();
  } catch {
    const sep = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${sep}subid=${encodeURIComponent(subid)}`;
  }
}

async function loadSettings(admin: ReturnType<typeof createClient>) {
  const { data } = await admin.from("site_settings").select("setting_key, setting_value");
  const map = new Map<string, string>();
  for (const row of data ?? []) map.set(row.setting_key, row.setting_value ?? "");
  const get = (k: string, d = "") => map.get(k) || d;
  const source = get("games_pre_ad_source", "admitad");
  let preferredNetwork = get("games_pre_ad_affiliate_network", "admitad");
  if (source === "mylead") preferredNetwork = "mylead";
  else if (source === "admitad") preferredNetwork = "admitad";
  else if (source === "affiliate") preferredNetwork = "both";
  return {
    duration: Math.min(60, Math.max(3, parseInt(get("games_pre_ad_duration", "8"), 10) || 8)),
    preferredNetwork,
    fallbackTitle: get("games_pre_ad_title", "Oferta partnera Admitad"),
    fallbackImage: get("games_pre_ad_image", ""),
    fallbackUrl: get("games_pre_ad_url", ""),
    maxDaily: Math.min(50, Math.max(1, parseInt(get("games_pre_ad_max_daily", "40"), 10) || 40)),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: buildCorsHeaders(req, METHODS) });
  }
  const originBlock = requireAllowedOrigin(req);
  if (originBlock) return originBlock;

  const url = new URL(req.url);
  const action = url.searchParams.get("action") || (req.method === "POST" ? null : "offer");

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return json(req, { error: "Unauthorized" }, 401);
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json(req, { error: "Unauthorized" }, 401);

  const settings = await loadSettings(service);

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const act = body.action || action;
    if (act === "complete") {
      const sessionId = String(body.session_id || "");
      if (!sessionId) return json(req, { error: "Brak session_id" }, 400);
      const { error } = await service
        .from("pregame_ad_sessions")
        .update({
          completed_at: new Date().toISOString(),
          clicked: Boolean(body.clicked),
        })
        .eq("id", sessionId)
        .eq("user_id", user.id);
      if (error) return json(req, { error: error.message }, 400);
      return json(req, { ok: true });
    }
    if (act === "click") {
      const sessionId = String(body.session_id || "");
      if (sessionId) {
        await service
          .from("pregame_ad_sessions")
          .update({ clicked: true })
          .eq("id", sessionId)
          .eq("user_id", user.id);
      }
      return json(req, { ok: true });
    }
  }

  // offer — start session
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await service
    .from("pregame_ad_sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_date", since);
  if ((count ?? 0) >= settings.maxDaily) {
    return json(req, { error: "Dzienny limit reklam przed grą został wykorzystany." }, 429);
  }

  const gameContext = url.searchParams.get("context") || "";
  const net = settings.preferredNetwork;
  let q = service
    .from("affiliate_offers")
    .select("id, name, description, image_url, tracking_url, source_network, commission_percent")
    .eq("status", "active")
    .limit(40);
  if (net && net !== "both") q = q.eq("source_network", net);
  const { data: offers } = await q.order("is_featured", { ascending: false });

  const pool = (offers ?? []).filter((o) => o.tracking_url);
  const pick = pool.length
    ? pool[Math.floor(Math.random() * pool.length)]
    : null;

  const subid = `pg_${user.id.replace(/-/g, "").slice(0, 12)}_${Date.now().toString(36)}`;
  const network = pick?.source_network || net || "admitad";
  const trackingUrl = pick
    ? appendTrackingParams(pick.tracking_url, network, subid)
    : appendTrackingParams(settings.fallbackUrl, network, subid);

  const { data: session, error: insErr } = await service
    .from("pregame_ad_sessions")
    .insert({
      user_id: user.id,
      game_context: gameContext,
      offer_id: pick?.id ?? null,
      source_network: network,
      tracking_subid: subid,
      duration_required_sec: settings.duration,
    })
    .select("id")
    .single();

  if (insErr || !session) return json(req, { error: insErr?.message || "Nie udało się rozpocząć sesji" }, 500);

  return json(req, {
    session_id: session.id,
    duration_sec: settings.duration,
    network,
    network_label: network === "mylead" ? "MyLead" : network === "admitad" ? "Admitad" : "Partner afiliacyjny",
    creative: {
      title: pick?.name || settings.fallbackTitle,
      description: pick?.description || "Krótka reklama partnera. Po obejrzeniu odblokujesz grę — kliknięcie w ofertę wspiera NetPunkt.",
      image_url: pick?.image_url || settings.fallbackImage || null,
      tracking_url: trackingUrl || null,
      commission_hint: pick?.commission_percent ? `Prowizja do ${pick.commission_percent}%` : null,
    },
  });
});