import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildCorsHeaders, jsonCors } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";
import { distributedRateLimit } from "../_shared/distributedRateLimit.ts";
import { moderateChatMessage } from "../_shared/chatModeration.ts";

const methods = "POST, OPTIONS";
const corsJson = (req: Request, body: unknown, status = 200) => jsonCors(req, body, status, methods);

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

    const rate = await distributedRateLimit(`send-game-chat:${user.id}`, 40, 60_000);
    if (!rate.allowed) {
      return corsJson(req, { error: "Zbyt wiele wiadomości — poczekaj chwilę.", retry_after_sec: rate.retryAfterSec }, 429);
    }

    const body = await req.json().catch(() => ({}));
    const roomId = String(body.room_id ?? body.game_room_id ?? "").trim();
    const rawMessage = String(body.message ?? "");
    const userName = String(body.user_name ?? "").trim().slice(0, 120);
    const moderate = body.moderate !== false;

    if (!roomId) {
      return corsJson(req, { error: "Missing room_id" }, 400);
    }
    if (!rawMessage.trim()) {
      return corsJson(req, { error: "Empty message" }, 400);
    }

    const { data: isParticipant, error: partErr } = await userClient.rpc(
      "user_is_game_room_participant_text",
      { p_room_id: roomId },
    );
    if (partErr || !isParticipant) {
      return corsJson(req, { error: "Nie jesteś uczestnikiem tego pokoju." }, 403);
    }

    const { data: profile } = await serviceClient
      .from("user_profiles")
      .select("chat_blocked, is_blocked, display_name, full_name, login")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.is_blocked || profile.chat_blocked) {
      return corsJson(req, { error: "Czat jest dla Ciebie zablokowany." }, 403);
    }

    const moderation = moderateChatMessage(rawMessage, moderate);
    if (moderation.blocked) {
      return corsJson(req, {
        error: "Wiadomość została zablokowana — narusza zasady kulturalnej rozmowy.",
        blocked: true,
        was_moderated: moderation.was_moderated,
      }, 400);
    }

    const displayName = userName ||
      (profile.login?.trim()) ||
      profile.display_name ||
      profile.full_name ||
      user.email?.split("@")[0] ||
      "Gracz";

    const { data: row, error: insertErr } = await serviceClient
      .from("game_chats")
      .insert({
        game_room_id: roomId,
        user_id: user.id,
        user_name: displayName,
        message: moderation.message,
        created_by: user.id,
      })
      .select("id, game_room_id, user_id, user_name, message, created_date")
      .single();

    if (insertErr || !row) {
      console.error("send-game-chat insert:", insertErr);
      return corsJson(req, { error: "Nie udało się wysłać wiadomości." }, 500);
    }

    return corsJson(req, {
      chat: row,
      was_moderated: moderation.was_moderated,
      blocked: false,
    });
  } catch (e) {
    console.error("send-game-chat:", e);
    return corsJson(req, { error: "Moderacja niedostępna. Spróbuj ponownie." }, 500);
  }
});