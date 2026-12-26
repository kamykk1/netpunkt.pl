import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const methods = "POST, OPTIONS";
const corsJson = (req: Request, body: unknown, status = 200) => jsonCors(req, body, status, methods);

async function readSetting(
  client: ReturnType<typeof createClient>,
  key: string,
): Promise<string> {
  const { data } = await client
    .from("site_settings")
    .select("setting_value")
    .eq("setting_key", key)
    .maybeSingle();
  return String(data?.setting_value ?? "").trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, methods) });
  }
  if (req.method !== "POST") {
    return corsJson(req, { error: "Method not allowed" }, 405);
  }

  const originFail = requireAllowedOrigin(req, methods);
  if (originFail) return originFail;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return corsJson(req, { error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const serviceClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return corsJson(req, { error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const roomId = String(body.room_id ?? "").trim();
    const trigger = String(body.trigger ?? "start") === "interval" ? "interval" : "start";

    if (!roomId) {
      return corsJson(req, { error: "Missing room_id" }, 400);
    }

    const { data: isParticipant, error: partErr } = await userClient.rpc(
      "user_is_game_room_participant_text",
      { p_room_id: roomId },
    );
    if (partErr || !isParticipant) {
      return corsJson(req, { error: "Brak dostępu do pokoju." }, 403);
    }

    const enabled = (await readSetting(serviceClient, "games_chat_promo_enabled")) === "true";
    if (!enabled) {
      return corsJson(req, { posted: false, reason: "disabled" });
    }

    const promoText = await readSetting(serviceClient, "games_chat_promo_text");
    const promoUrl = await readSetting(serviceClient, "games_chat_promo_url");
    if (!promoText && !promoUrl) {
      return corsJson(req, { posted: false, reason: "empty" });
    }

    const onStart = (await readSetting(serviceClient, "games_chat_promo_on_start")) !== "false";
    const intervalMin = Math.max(
      1,
      parseInt(await readSetting(serviceClient, "games_chat_promo_interval_min") || "15", 10) || 15,
    );

    const { data: room, error: roomErr } = await serviceClient
      .from("game_rooms")
      .select("id, status, chat_promo_start_at, chat_promo_last_interval_at")
      .eq("id", roomId)
      .maybeSingle();

    if (roomErr || !room) {
      return corsJson(req, { error: "Nie znaleziono pokoju." }, 404);
    }
    if (room.status !== "active") {
      return corsJson(req, { posted: false, reason: "not_active" });
    }

    const now = new Date();
    if (trigger === "start") {
      if (!onStart || room.chat_promo_start_at) {
        return corsJson(req, { posted: false, reason: "already_or_off" });
      }
    } else {
      const last = room.chat_promo_last_interval_at
        ? new Date(room.chat_promo_last_interval_at).getTime()
        : (room.chat_promo_start_at ? new Date(room.chat_promo_start_at).getTime() : 0);
      if (last && now.getTime() - last < intervalMin * 60_000) {
        return corsJson(req, { posted: false, reason: "too_soon" });
      }
    }

    const message = [promoText, promoUrl].filter(Boolean).join(" ").trim().slice(0, 200);

    const { data: row, error: insertErr } = await serviceClient
      .from("game_chats")
      .insert({
        game_room_id: roomId,
        user_id: null,
        user_name: "netPunkt",
        message,
        is_system: true,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (insertErr || !row) {
      console.error("game-chat-promo insert:", insertErr);
      return corsJson(req, { error: "Nie udało się wstawić wiadomości." }, 500);
    }

    const patch =
      trigger === "start"
        ? { chat_promo_start_at: now.toISOString(), chat_promo_last_interval_at: now.toISOString() }
        : { chat_promo_last_interval_at: now.toISOString() };

    await serviceClient.from("game_rooms").update(patch).eq("id", roomId);

    return corsJson(req, { posted: true, chat_id: row.id });
  } catch (e) {
    console.error("game-chat-promo:", e);
    return corsJson(req, { error: "Błąd promocji czatu." }, 500);
  }
});