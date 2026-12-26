import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { GameError, otherPlayer, type Ctx, type Outcome, type Room } from "./types.ts";
import { tictactoeMove, connect4Move, initTictactoe, initConnect4 } from "./boards.ts";
import { chessMove, INIT_CHESS_BOARD } from "./chess.ts";
import { checkersMove, initCheckersBoard } from "./checkers.ts";
import { battleshipPlaceFleet, battleshipFire, battleshipMyBoard } from "./battleship.ts";
import { gameStateNeedsRedaction, redactGameStateForViewer } from "./stateRedact.ts";
import { initLiteraki, literakiMove } from "./literaki.ts";
import { ludoRoll, ludoMove, ludoSeat, ludoSkipTurn } from "./ludo.ts";
import { initDomino, dominoMove } from "./domino.ts";
import { initTysiac, tysiacJoin, tysiacBid, tysiacTake, tysiacMove } from "./tysiac.ts";
import { gomokuMove, initGomoku } from "./gomoku.ts";
import { reversiMove, initReversi } from "./reversi.ts";
import {
  PARTY_GAME_TYPES, initParty, partySeat, partyStart, partyAction, partySecret,
} from "./party.ts";
import { durenAction, durenJoin, durenMyHand, initDuren } from "./duren.ts";
import { makaoAction, makaoJoin, makaoMyHand, initMakao } from "./makao.ts";
import { kierkiAction, kierkiJoin, kierkiMyHand, initKierki } from "./kierki.ts";
import { game358Action, game358Join, game358MyHand, initGame358 } from "./game358.ts";
import { pikiAction, pikiJoin, pikiMyHand, initPiki } from "./piki.ts";
import { kanastaAction, kanastaJoin, kanastaMyHand, initKanasta } from "./kanasta.ts";
import { remikGinAction, remikGinMyHand, initRemikGin } from "./remikGin.ts";
import { skatAction, skatJoin, skatMyHand, initSkat } from "./skat.ts";
import { bridgeAction, bridgeJoin, bridgeMyHand, initBridge } from "./bridge.ts";
import {
  kierkiAnulowaneAction, kierkiAnulowaneJoin, kierkiAnulowaneMyHand, initKierkiAnulowane,
} from "./kierkiAnulowane.ts";
import { panAction, panJoin, panMyHand, initPan } from "./pan.ts";
import { baskaAction, baskaJoin, baskaMyHand, initBaska } from "./baska.ts";
import { kosciAction, kosciJoin, kosciMyHand, initKosci } from "./kosci.ts";
import { tryktrakAction, tryktrakMyHand, initTryktrak } from "./tryktrak.ts";
import { planowanieAction, planowanieJoin, planowanieMyHand, initPlanowanie } from "./planowanie.ts";
import {
  kalamburyAction, kalamburyJoin, kalamburyMyHand, kalamburySecret, initKalambury,
} from "./kalambury.ts";
import { kulkiAction, kulkiJoin, kulkiMyHand, initKulki } from "./kulki.ts";
import { mahjongAction, mahjongJoin, mahjongMyHand, initMahjong } from "./mahjong.ts";
import { monopolyAction, monopolyJoin, monopolyMyHand, initMonopoly } from "./monopoly.ts";
import { pilkaAction, pilkaJoin, pilkaMyHand, initPilka } from "./pilka.ts";
import { slownokuAction, slownokuMyHand, initSlownoku } from "./slownoku.ts";
import { mlynekMove, initMlynek } from "./mlynek.ts";
import { goMove, initGo9 } from "./go9.ts";
import { hexMove, initHex } from "./hex.ts";
import { mankalaMove, initMankala } from "./mankala.ts";
import { sznap66Action, sznap66MyHand, initSznap66 } from "./sznap66.ts";
import { binoAction, binoJoin, binoMyHand, initBino } from "./bino.ts";
import { wyscigiAction, wyscigiJoin, wyscigiMyHand, initWyscigi } from "./wyscigi.ts";
import {
  pasjansWyscigowyAction, pasjansWyscigowyJoin, pasjansWyscigowyMyHand, initPasjansWyscigowy,
} from "./pasjansWyscigowy.ts";
import { szogiMove, initSzogi } from "./szogi.ts";
import { xiangqiMove, initXiangqi } from "./xiangqi.ts";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { requireAllowedOrigin } from "../_shared/requireAllowedOrigin.ts";

const GAME_METHODS = "GET, POST, PUT, DELETE, OPTIONS";

const TIMEOUT_GRACE_MS = 5000;

let activeRequest: Request | null = null;

function json(body: unknown, status = 200): Response {
  const req = activeRequest ?? new Request("http://localhost");
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...buildCorsHeaders(req, GAME_METHODS), "Content-Type": "application/json" },
  });
}

function parseState(room: Room): Record<string, unknown> {
  return room.game_state ? JSON.parse(room.game_state) : {};
}

const MULTI_SEAT_TYPES = new Set([
  "ludo", "tysiac", "skat", "bridge", "piki", "kierki_anulowane", "pan",
  "kalambury", "baska", "kosci", "planowanie", "makao", "kierki", "kanasta", "game358", "mahjong",
  "kulki", "monopoly", "pilka", "bino", "wyscigi", "pasjans_wyscigowy",
]);

function isParticipant(room: Room, uid: string): boolean {
  if (MULTI_SEAT_TYPES.has(room.game_type) || PARTY_GAME_TYPES.has(room.game_type)) {
    const players = (parseState(room).players ?? []) as { id: string }[];
    if (players.length === 0) return uid === room.player1_id;
    return players.some((p) => p.id === uid);
  }
  return uid === room.player1_id || uid === room.player2_id;
}

function timeLimitExpired(room: Room): boolean {
  if (room.status !== "active" || !room.current_turn || !room.turn_started_at) return false;
  const limit = Number(room.time_per_move ?? 0);
  if (limit <= 0) return false;
  return Date.now() - Date.parse(room.turn_started_at) > limit * 1000 + TIMEOUT_GRACE_MS;
}

async function persist(
  admin: SupabaseClient,
  room: Room,
  outcome: Outcome,
  viewerId?: string,
): Promise<Response> {
  const now = new Date().toISOString();
  const version = Number(room.state_version ?? 0);
  const patch: Record<string, unknown> = {
    ...(outcome.roomPatch ?? {}),
    game_state: JSON.stringify(outcome.state),
    current_turn: outcome.finished ? null : outcome.turnUid,
    turn_started_at: outcome.finished || !outcome.turnUid ? null : now,
    updated_date: now,
    state_version: version + 1,
  };
  if (outcome.finished) {
    patch.status = "finished";
    patch.winner_id = outcome.winnerId ?? null;
  }
  const { data, error } = await admin
    .from("game_rooms")
    .update(patch)
    .eq("id", room.id)
    .eq("state_version", version)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) return json({ error: "Stan gry zmienił się równocześnie. Odśwież pokój i spróbuj ponownie." }, 409);
  const redact = viewerId && gameStateNeedsRedaction(String(room.game_type));
  const clientState = redact
    ? redactGameStateForViewer(String(room.game_type), outcome.state, viewerId)
    : outcome.state;
  const clientRoom = redact
    ? { ...data, game_state: JSON.stringify(clientState) }
    : data;
  return json({ ok: true, room: clientRoom, state: clientState, ...(outcome.response ?? {}) });
}

async function expireTurn(admin: SupabaseClient, room: Room, viewerId: string): Promise<Response> {
  const state = parseState(room);
  if (room.game_type === "ludo") {
    return persist(admin, room, ludoSkipTurn(state as Parameters<typeof ludoSkipTurn>[0]), viewerId);
  }
  if (room.game_type === "literaki") {
    const lite = state as { consecutivePasses?: number };
    lite.consecutivePasses = (lite.consecutivePasses ?? 0) + 1;
    const winner = otherPlayer(room, room.current_turn as string);
    if ((lite.consecutivePasses ?? 0) >= 2) {
      return persist(admin, room, { state: lite, turnUid: null, finished: true, winnerId: winner }, viewerId);
    }
    return persist(admin, room, { state: lite, turnUid: winner, finished: false }, viewerId);
  }
  const winner = otherPlayer(room, room.current_turn as string);
  return persist(admin, room, { state, turnUid: null, finished: true, winnerId: winner }, viewerId);
}

function initialGameState(room: Room): unknown {
  switch (room.game_type) {
    case "tictactoe": return initTictactoe();
    case "connect4": return initConnect4();
    case "chess": return { board: INIT_CHESS_BOARD, lastMove: null, check: null };
    case "checkers": return { board: initCheckersBoard(), chain: null };
    case "battleship": return { phase: "setup", ready: {}, shots: {} };
    case "literaki": return initLiteraki(room.player1_id as string, room.player2_id as string);
    case "domino": return initDomino(room.player1_id as string, room.player2_id as string);
    case "gomoku": return initGomoku();
    case "reversi": return initReversi();
    case "mlynek": return initMlynek();
    case "go": return initGo9();
    case "hex": return initHex();
    case "mankala": return initMankala();
    case "szogi": return initSzogi();
    case "xiangqi": return initXiangqi();
    default:
      if (PARTY_GAME_TYPES.has(room.game_type)) {
        return initParty(room.game_type, room.player1_id as string, room.player1_name ?? "Gospodarz");
      }
      throw new GameError("Ta gra nie jest obsługiwana.");
  }
}

async function loadProfile(admin: SupabaseClient, uid: string, bet: number) {
  const { data, error } = await admin
    .from("user_profiles")
    .select("game_nick, display_name, login, points_balance, elo_rating")
    .eq("id", uid)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new GameError("Brak profilu gracza.");
  if (bet > Number(data.points_balance ?? 0)) throw new GameError("Niewystarczające punkty");
  return data;
}

async function joinTysiac(admin: SupabaseClient, room: Room, uid: string, email: string): Promise<Response> {
  if (room.status !== "waiting") throw new GameError("Pokój jest już pełny.");
  const profile = await loadProfile(admin, uid, Number(room.bet_points ?? 0));
  const name =
    (profile.login?.trim()) ||
    profile.game_nick ||
    profile.display_name ||
    email?.split("@")[0] ||
    "Gracz";

  let partial = parseState(room) as { players?: { id: string }[]; totalScores?: Record<string, number> };
  if (!partial.players?.length) {
    partial = tysiacJoin(partial, { id: room.player1_id as string, name: room.player1_name ?? "Gracz 1" });
  }
  if (partial.players!.some((p) => p.id === uid)) throw new GameError("Już jesteś w tym pokoju.");

  partial = tysiacJoin(partial, { id: uid, name });
  const players = partial.players!;
  const full = players.length >= Number(room.max_players ?? 3);

  let state: unknown = partial;
  let turnUid: string | null = null;
  if (full) {
    state = initTysiac(players as Parameters<typeof initTysiac>[0]);
    turnUid = (state as { trick: { leader: string } }).trick.leader;
  }

  const roomPatch: Record<string, unknown> = {};
  if (players.length === 2) {
    roomPatch.player2_id = uid;
    roomPatch.player2_email = email;
    roomPatch.player2_name = name;
    roomPatch.player2_login = profile.login ?? null;
    roomPatch.player2_elo = profile.elo_rating ?? 1000;
  }
  if (full) roomPatch.status = "active";

  return persist(admin, room, { state, turnUid, roomPatch }, uid);
}

async function joinMakao(admin: SupabaseClient, room: Room, uid: string, email: string): Promise<Response> {
  if (room.status !== "waiting") throw new GameError("Pokój jest już pełny.");
  const profile = await loadProfile(admin, uid, Number(room.bet_points ?? 0));
  const name =
    (profile.login?.trim()) ||
    profile.game_nick ||
    profile.display_name ||
    email?.split("@")[0] ||
    "Gracz";
  let partial = parseState(room) as { players?: { id: string; name: string; seat: number }[] };
  if (!partial.players?.length) {
    partial = makaoJoin(partial, { id: room.player1_id as string, name: room.player1_name ?? "Gracz 1" });
  }
  if (partial.players!.some((p) => p.id === uid)) throw new GameError("Już jesteś w tym pokoju.");
  partial = makaoJoin(partial, { id: uid, name });
  const players = partial.players!;
  const full = players.length >= Number(room.max_players ?? 2);
  let state: unknown = partial;
  let turnUid: string | null = null;
  if (full) {
    const st = initMakao(players);
    state = st;
    turnUid = st.players[st.currentSeat].id;
  }
  const roomPatch: Record<string, unknown> = {};
  if (players.length === 2) {
    roomPatch.player2_id = uid;
    roomPatch.player2_email = email;
    roomPatch.player2_name = name;
    roomPatch.player2_login = profile.login ?? null;
    roomPatch.player2_elo = profile.elo_rating ?? 1000;
  }
  if (full) roomPatch.status = "active";
  return persist(admin, room, { state, turnUid, roomPatch }, uid);
}

async function joinCardTable(
  admin: SupabaseClient,
  room: Room,
  uid: string,
  email: string,
  minPlayers: number,
  joinFn: (partial: { players?: { id: string; name: string; seat: number }[] }, p: { id: string; name: string }) => { players: { id: string; name: string; seat: number }[] },
  initFn: (players: { id: string; name: string; seat: number }[]) => unknown,
  firstTurn: (st: Record<string, unknown>, players: { id: string; name: string; seat: number }[]) => string | null,
): Promise<Response> {
  if (room.status !== "waiting") throw new GameError("Pokój jest już pełny.");
  const profile = await loadProfile(admin, uid, Number(room.bet_points ?? 0));
  const name =
    (profile.login?.trim()) ||
    profile.game_nick ||
    profile.display_name ||
    email?.split("@")[0] ||
    "Gracz";
  let partial = parseState(room) as { players?: { id: string; name: string; seat: number }[] };
  if (!partial.players?.length) {
    partial = joinFn(partial, { id: room.player1_id as string, name: room.player1_name ?? "Gracz 1" });
  }
  if (partial.players!.some((p) => p.id === uid)) throw new GameError("Już jesteś w tym pokoju.");
  partial = joinFn(partial, { id: uid, name });
  const players = partial.players!;
  const full = players.length >= minPlayers;
  let state: unknown = partial;
  let turnUid: string | null = null;
  if (full) {
    const st = initFn(players) as Record<string, unknown>;
    state = st;
    turnUid = firstTurn(st, players);
  }
  const roomPatch: Record<string, unknown> = {};
  if (players.length === 2) {
    roomPatch.player2_id = uid;
    roomPatch.player2_email = email;
    roomPatch.player2_name = name;
    roomPatch.player2_login = profile.login ?? null;
    roomPatch.player2_elo = profile.elo_rating ?? 1000;
  }
  if (full) roomPatch.status = "active";
  return persist(admin, room, { state, turnUid, roomPatch }, uid);
}

async function joinGame358(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 3, game358Join, initGame358, (st) => (st as { trick: { leader: string } }).trick.leader);
}

async function joinPiki(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 4, pikiJoin, initPiki, (_st, players) => players[0].id);
}

async function joinKanasta(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 4, kanastaJoin, initKanasta, (st) => {
    const seat = (st as { currentSeat: number }).currentSeat;
    const players = (st as { players: { id: string; seat: number }[] }).players;
    return players.find((p) => p.seat === seat)!.id;
  });
}

async function joinSkat(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 3, skatJoin, initSkat, (_st, players) => players[0].id);
}

async function joinBridge(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 4, bridgeJoin, initBridge, (st, players) => {
    if ((st as { phase: string }).phase === "play" && (st as { trick: { leader: string } }).trick?.leader) {
      return (st as { trick: { leader: string } }).trick.leader;
    }
    return players[0].id;
  });
}

async function joinKierkiAnulowane(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 4, kierkiAnulowaneJoin, initKierkiAnulowane, (st) => {
    const s = st as { phase: string; trick: { leader: string }; players: { id: string }[] };
    return s.phase === "pass" ? s.players[0].id : s.trick.leader;
  });
}

async function joinPan(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 4, panJoin, initPan, (st) => (st as { trick: { leader: string } }).trick.leader);
}

async function joinBaska(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 3, baskaJoin, initBaska, (st) => (st as { performerId: string }).performerId);
}

async function joinKosci(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 2, kosciJoin, initKosci, (st) => {
    const seat = (st as { currentSeat: number }).currentSeat;
    const players = (st as { players: { id: string; seat: number }[] }).players;
    return players.find((p) => p.seat === seat)!.id;
  });
}

async function joinPlanowanie(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 2, planowanieJoin, initPlanowanie, (st) => {
    const seat = (st as { currentSeat: number }).currentSeat;
    const players = (st as { players: { id: string; seat: number }[] }).players;
    return players.find((p) => p.seat === seat)!.id;
  });
}

async function joinKalambury(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 3, kalamburyJoin, initKalambury, (st) => (st as { performerId: string }).performerId);
}

async function joinKulki(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 2, kulkiJoin, initKulki, (st) => {
    const seat = (st as { currentSeat: number }).currentSeat;
    const players = (st as { players: { id: string; seat: number }[] }).players;
    return players.find((p) => p.seat === seat)!.id;
  });
}

async function joinMahjong(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 2, mahjongJoin, initMahjong, (st) => {
    const seat = (st as { currentSeat: number }).currentSeat;
    const players = (st as { players: { id: string; seat: number }[] }).players;
    return players.find((p) => p.seat === seat)!.id;
  });
}

async function joinMonopoly(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 2, monopolyJoin, initMonopoly, (st) => {
    const seat = (st as { currentSeat: number }).currentSeat;
    const players = (st as { players: { id: string; seat: number }[] }).players;
    return players.find((p) => p.seat === seat)!.id;
  });
}

async function joinPilka(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinCardTable(admin, room, uid, email, 2, pilkaJoin, initPilka, (st) => (st as { shooterId: string }).shooterId);
}

async function joinBino(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinSeatWaitForMax(admin, room, uid, email, binoJoin, initBino, (st) => {
    const seat = (st as { players: { id: string; seat: number }[] }).players[0];
    return seat?.id ?? null;
  });
}

async function joinWyscigi(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinSeatWaitForMax(admin, room, uid, email, wyscigiJoin, initWyscigi, (st) => {
    const seat = (st as { currentSeat: number }).currentSeat;
    const players = (st as { players: { id: string; seat: number }[] }).players;
    return players.find((p) => p.seat === seat)!.id;
  });
}

async function joinPasjansWyscigowy(admin: SupabaseClient, room: Room, uid: string, email: string) {
  return joinSeatWaitForMax(admin, room, uid, email, pasjansWyscigowyJoin, initPasjansWyscigowy, () => null);
}

async function joinSeatWaitForMax(
  admin: SupabaseClient,
  room: Room,
  uid: string,
  email: string,
  joinFn: (partial: { players?: { id: string; name: string; seat: number }[] }, p: { id: string; name: string }) => { players: { id: string; name: string; seat: number }[] },
  initFn: (players: { id: string; name: string; seat: number }[]) => unknown,
  firstTurn: (st: Record<string, unknown>) => string | null,
): Promise<Response> {
  if (room.status !== "waiting") throw new GameError("Pokój jest już pełny.");
  const profile = await loadProfile(admin, uid, Number(room.bet_points ?? 0));
  const name =
    (profile.login?.trim()) ||
    profile.game_nick ||
    profile.display_name ||
    email?.split("@")[0] ||
    "Gracz";
  let partial = parseState(room) as { players?: { id: string; name: string; seat: number }[] };
  if (!partial.players?.length) {
    partial = joinFn(partial, { id: room.player1_id as string, name: room.player1_name ?? "Gracz 1" });
  }
  if (partial.players!.some((p) => p.id === uid)) throw new GameError("Już jesteś w tym pokoju.");
  partial = joinFn(partial, { id: uid, name });
  const players = partial.players!;
  const full = players.length >= Number(room.max_players ?? 2);
  let state: unknown = partial;
  let turnUid: string | null = null;
  if (full) {
    const st = initFn(players) as Record<string, unknown>;
    state = st;
    turnUid = firstTurn(st);
  }
  const roomPatch: Record<string, unknown> = {};
  if (players.length === 2) {
    roomPatch.player2_id = uid;
    roomPatch.player2_email = email;
    roomPatch.player2_name = name;
    roomPatch.player2_login = profile.login ?? null;
    roomPatch.player2_elo = profile.elo_rating ?? 1000;
  }
  if (full) roomPatch.status = "active";
  return persist(admin, room, { state, turnUid, roomPatch }, uid);
}

async function joinKierki(admin: SupabaseClient, room: Room, uid: string, email: string): Promise<Response> {
  if (room.status !== "waiting") throw new GameError("Pokój jest już pełny.");
  const profile = await loadProfile(admin, uid, Number(room.bet_points ?? 0));
  const name =
    (profile.login?.trim()) ||
    profile.game_nick ||
    profile.display_name ||
    email?.split("@")[0] ||
    "Gracz";
  let partial = parseState(room) as { players?: { id: string; name: string; seat: number }[] };
  if (!partial.players?.length) {
    partial = kierkiJoin(partial, { id: room.player1_id as string, name: room.player1_name ?? "Gracz 1" });
  }
  if (partial.players!.some((p) => p.id === uid)) throw new GameError("Już jesteś w tym pokoju.");
  partial = kierkiJoin(partial, { id: uid, name });
  const players = partial.players!;
  const full = players.length >= 4;
  let state: unknown = partial;
  let turnUid: string | null = null;
  if (full) {
    const st = initKierki(players);
    state = st;
    turnUid = st.phase === "pass" ? players[0].id : st.trick.leader;
  }
  const roomPatch: Record<string, unknown> = {};
  if (players.length === 2) {
    roomPatch.player2_id = uid;
    roomPatch.player2_email = email;
    roomPatch.player2_name = name;
    roomPatch.player2_login = profile.login ?? null;
    roomPatch.player2_elo = profile.elo_rating ?? 1000;
  }
  if (full) roomPatch.status = "active";
  return persist(admin, room, { state, turnUid, roomPatch }, uid);
}

async function joinMultiSeat(
  admin: SupabaseClient,
  room: Room,
  uid: string,
  email: string,
  onFull: (partial: Record<string, unknown>, players: { id: string; name: string }[]) => {
    state: unknown;
    turnUid: string | null;
  },
): Promise<Response> {
  if (room.status !== "waiting") throw new GameError("Pokój jest już pełny.");
  const profile = await loadProfile(admin, uid, Number(room.bet_points ?? 0));
  const name =
    (profile.login?.trim()) ||
    profile.game_nick ||
    profile.display_name ||
    email?.split("@")[0] ||
    "Gracz";

  let partial = parseState(room) as Record<string, unknown>;
  if (!(partial.players as unknown[] | undefined)?.length) {
    if (PARTY_GAME_TYPES.has(room.game_type)) {
      partial = initParty(
        room.game_type,
        room.player1_id as string,
        room.player1_name ?? "Gracz 1",
      ) as unknown as Record<string, unknown>;
    }
  }
  const seated = (partial.players as { id: string }[]) ?? [];
  if (seated.some((p) => p.id === uid)) throw new GameError("Już jesteś w tym pokoju.");

  let nextPartial = partial;
  if (PARTY_GAME_TYPES.has(room.game_type)) {
    nextPartial = partySeat(partial as ReturnType<typeof initParty>, { id: uid, name }) as unknown as Record<string, unknown>;
  } else if (room.game_type === "ludo") {
    nextPartial = ludoSeat(partial, { id: uid, name });
  } else {
    nextPartial = { ...partial, players: [...seated, { id: uid, name }] };
  }

  const players = nextPartial.players as { id: string; name: string }[];
  const full = players.length >= Number(room.max_players ?? 2);
  const { state, turnUid } = full ? onFull(nextPartial, players) : { state: nextPartial, turnUid: null };

  const roomPatch: Record<string, unknown> = {};
  if (players.length === 2) {
    roomPatch.player2_id = uid;
    roomPatch.player2_email = email;
    roomPatch.player2_name = name;
    roomPatch.player2_login = profile.login ?? null;
    roomPatch.player2_elo = profile.elo_rating ?? 1000;
  }
  if (full) roomPatch.status = "active";

  return persist(admin, room, { state, turnUid, roomPatch }, uid);
}

async function joinLudo(admin: SupabaseClient, room: Room, uid: string, email: string): Promise<Response> {
  if (room.status !== "waiting") throw new GameError("Pokój jest już pełny.");
  const profile = await loadProfile(admin, uid, Number(room.bet_points ?? 0));
  const name =
    (profile.login?.trim()) ||
    profile.game_nick ||
    profile.display_name ||
    email?.split("@")[0] ||
    "Gracz";

  let state = parseState(room) as Record<string, unknown>;
  if (!(state.players as unknown[] | undefined)?.length) {
    state = ludoSeat(state, { id: room.player1_id as string, name: room.player1_name ?? "Gracz 1" });
  }
  const seated = (state.players as { id: string }[]);
  if (seated.some((p) => p.id === uid)) throw new GameError("Już jesteś w tym pokoju.");

  state = ludoSeat(state, { id: uid, name });
  const players = state.players as { id: string }[];
  const full = players.length >= Number(room.max_players ?? 2);
  if (full) state.currentTurnColor = (state.players as { color: string }[])[0].color;

  const roomPatch: Record<string, unknown> = {};
  if (players.length === 2) {
    roomPatch.player2_id = uid;
    roomPatch.player2_email = email;
    roomPatch.player2_name = name;
    roomPatch.player2_login = profile.login ?? null;
    roomPatch.player2_elo = profile.elo_rating ?? 1000;
  }
  if (full) roomPatch.status = "active";

  return persist(admin, room, {
    state,
    turnUid: full ? players[0].id : null,
    roomPatch,
  }, uid);
}

async function joinTictactoeRpc(admin: SupabaseClient, room: Room, uid: string): Promise<Response> {
  const { data, error } = await admin.rpc("join_game_room_tictactoe", {
    p_room_id: room.id,
    p_guest_id: uid,
  });
  if (error) {
    throw new GameError(error.message || "Nie udało się dołączyć do gry.");
  }
  return json({ ok: true, room: data });
}

async function join(admin: SupabaseClient, room: Room, uid: string, email: string): Promise<Response> {
  if (room.game_type === "tictactoe") return joinTictactoeRpc(admin, room, uid);
  if (room.game_type === "ludo") return joinLudo(admin, room, uid, email);
  if (room.game_type === "tysiac") return joinTysiac(admin, room, uid, email);
  if (room.game_type === "makao") return joinMakao(admin, room, uid, email);
  if (room.game_type === "kierki") return joinKierki(admin, room, uid, email);
  if (room.game_type === "game358") return joinGame358(admin, room, uid, email);
  if (room.game_type === "piki") return joinPiki(admin, room, uid, email);
  if (room.game_type === "kanasta") return joinKanasta(admin, room, uid, email);
  if (room.game_type === "skat") return joinSkat(admin, room, uid, email);
  if (room.game_type === "bridge") return joinBridge(admin, room, uid, email);
  if (room.game_type === "kierki_anulowane") return joinKierkiAnulowane(admin, room, uid, email);
  if (room.game_type === "pan") return joinPan(admin, room, uid, email);
  if (room.game_type === "baska") return joinBaska(admin, room, uid, email);
  if (room.game_type === "kosci") return joinKosci(admin, room, uid, email);
  if (room.game_type === "planowanie") return joinPlanowanie(admin, room, uid, email);
  if (room.game_type === "kalambury") return joinKalambury(admin, room, uid, email);
  if (room.game_type === "kulki") return joinKulki(admin, room, uid, email);
  if (room.game_type === "mahjong") return joinMahjong(admin, room, uid, email);
  if (room.game_type === "monopoly") return joinMonopoly(admin, room, uid, email);
  if (room.game_type === "pilka") return joinPilka(admin, room, uid, email);
  if (room.game_type === "bino") return joinBino(admin, room, uid, email);
  if (room.game_type === "wyscigi") return joinWyscigi(admin, room, uid, email);
  if (room.game_type === "pasjans_wyscigowy") return joinPasjansWyscigowy(admin, room, uid, email);
  const maxP = Number(room.max_players ?? 2);
  if (PARTY_GAME_TYPES.has(room.game_type) && maxP > 2) {
    return joinMultiSeat(admin, room, uid, email, (_partial, players) => {
      let st = initParty(room.game_type, players[0].id, players[0].name);
      for (const p of players.slice(1)) st = partySeat(st, p);
      return { state: { ...st, phase: "lobby" as const }, turnUid: players[0].id };
    });
  }
  if (MULTI_SEAT_TYPES.has(room.game_type) && maxP > 2 && !PARTY_GAME_TYPES.has(room.game_type)) {
    return joinMultiSeat(admin, room, uid, email, (_partial, players) => ({
      state: { players, phase: "lobby" },
      turnUid: players[0].id,
    }));
  }
  if (room.status !== "waiting" || room.player2_id) throw new GameError("Pokój jest już pełny.");
  if (room.player1_id === uid) throw new GameError("Nie możesz dołączyć do własnego pokoju.");

  const profile = await loadProfile(admin, uid, Number(room.bet_points ?? 0));
  const name =
    (profile.login?.trim()) ||
    profile.game_nick ||
    profile.display_name ||
    email?.split("@")[0] ||
    "Gracz";
  let state = initialGameState(room);
  let turnUid = room.game_type === "battleship" ? null : room.player1_id;
  if (room.game_type === "literaki") {
    state = initLiteraki(room.player1_id as string, uid);
    turnUid = (state as { openingPlayer: string }).openingPlayer;
  }
  if (room.game_type === "domino") {
    state = initDomino(room.player1_id as string, uid);
    turnUid = (state as { roundStarter: string }).roundStarter;
  }
  if (room.game_type === "gomoku" || room.game_type === "reversi") {
    turnUid = room.player1_id;
  }
  if (room.game_type === "duren") {
    const st = initDuren(room.player1_id as string, uid);
    state = st;
    turnUid = st.attackerId;
  }
  if (room.game_type === "remik_gin") {
    const st = initRemikGin(room.player1_id as string, uid, {
      p1: room.player1_name ?? "Gracz 1",
      p2: name,
    });
    state = st;
    turnUid = st.players[0].id;
  }
  if (room.game_type === "tryktrak") {
    const st = initTryktrak(room.player1_id as string, uid, {
      p1: room.player1_name ?? "Gracz 1",
      p2: name,
    });
    state = st;
    turnUid = st.players[0].id;
  }
  if (room.game_type === "slownoku") {
    state = initSlownoku(room.player1_id as string, uid);
    turnUid = room.player1_id;
  }
  if (room.game_type === "sznap66") {
    const st = initSznap66(room.player1_id as string, uid);
    state = st;
    turnUid = st.leader;
  }
  if (["mlynek", "go", "hex", "mankala", "szogi", "xiangqi"].includes(room.game_type)) {
    turnUid = room.player1_id;
  }
  if (PARTY_GAME_TYPES.has(room.game_type)) {
    const p1 = room.player1_id as string;
    state = initParty(room.game_type, p1, room.player1_name ?? "Gospodarz");
    state = partySeat(state as ReturnType<typeof initParty>, {
      id: uid,
      name: profile.game_nick || profile.display_name || email,
    });
    turnUid = p1;
  }

  return persist(admin, room, {
    state,
    turnUid,
    roomPatch: {
      player2_id: uid,
      player2_email: email,
      player2_name: name,
      player2_login: profile.login ?? null,
      player2_elo: profile.elo_rating ?? 1000,
      status: "active",
    },
  }, uid);
}

async function handleGameAction(ctx: Ctx, action: string): Promise<Outcome | Record<string, unknown>> {
  const { game_type } = ctx.room;
  switch (action) {
    case "move":
      if (game_type === "tictactoe") return tictactoeMove(ctx);
      if (game_type === "connect4") return connect4Move(ctx);
      if (game_type === "chess") return chessMove(ctx);
      if (game_type === "checkers") return checkersMove(ctx);
      if (game_type === "ludo") return ludoMove(ctx);
      if (game_type === "literaki") return literakiMove(ctx);
      if (game_type === "domino") return dominoMove(ctx);
      if (game_type === "tysiac") return tysiacMove(ctx);
      if (game_type === "gomoku") return gomokuMove(ctx);
      if (game_type === "reversi") return reversiMove(ctx);
      if (game_type === "mlynek") return mlynekMove(ctx);
      if (game_type === "go") return goMove(ctx);
      if (game_type === "hex") return hexMove(ctx);
      if (game_type === "mankala") return mankalaMove(ctx);
      if (game_type === "szogi") return szogiMove(ctx);
      if (game_type === "xiangqi") return xiangqiMove(ctx);
      break;
    case "play":
      if (game_type === "tysiac") return tysiacMove(ctx);
      if (game_type === "kierki") return kierkiAction(ctx);
      if (game_type === "game358") return game358Action(ctx);
      if (game_type === "kierki_anulowane") return kierkiAnulowaneAction(ctx);
      if (game_type === "pan") return panAction(ctx);
      break;
    case "duren":
      if (game_type === "duren") return durenAction(ctx);
      break;
    case "makao":
      if (game_type === "makao") return makaoAction(ctx);
      break;
    case "kierki":
      if (game_type === "kierki") return kierkiAction(ctx);
      break;
    case "game358":
      if (game_type === "game358") return game358Action(ctx);
      break;
    case "piki":
      if (game_type === "piki") return pikiAction(ctx);
      break;
    case "kanasta":
      if (game_type === "kanasta") return kanastaAction(ctx);
      break;
    case "remik_gin":
      if (game_type === "remik_gin") return remikGinAction(ctx);
      break;
    case "skat":
      if (game_type === "skat") return skatAction(ctx);
      break;
    case "bridge":
      if (game_type === "bridge") return bridgeAction(ctx);
      break;
    case "kierki_anulowane":
      if (game_type === "kierki_anulowane") return kierkiAnulowaneAction(ctx);
      break;
    case "pan":
      if (game_type === "pan") return panAction(ctx);
      break;
    case "baska":
      if (game_type === "baska") return baskaAction(ctx);
      break;
    case "kosci":
      if (game_type === "kosci") return kosciAction(ctx);
      break;
    case "tryktrak":
      if (game_type === "tryktrak") return tryktrakAction(ctx);
      break;
    case "planowanie":
      if (game_type === "planowanie") return planowanieAction(ctx);
      break;
    case "kalambury":
      if (game_type === "kalambury") return kalamburyAction(ctx);
      break;
    case "kulki":
      if (game_type === "kulki") return kulkiAction(ctx);
      break;
    case "mahjong":
      if (game_type === "mahjong") return mahjongAction(ctx);
      break;
    case "monopoly":
      if (game_type === "monopoly") return monopolyAction(ctx);
      break;
    case "pilka":
      if (game_type === "pilka") return pilkaAction(ctx);
      break;
    case "slownoku":
      if (game_type === "slownoku") return slownokuAction(ctx);
      break;
    case "sznap66":
      if (game_type === "sznap66") return sznap66Action(ctx);
      break;
    case "bino":
      if (game_type === "bino") return binoAction(ctx);
      break;
    case "wyscigi":
      if (game_type === "wyscigi") return wyscigiAction(ctx);
      break;
    case "pasjans_wyscigowy":
      if (game_type === "pasjans_wyscigowy") return pasjansWyscigowyAction(ctx);
      break;
    case "bid":
      if (game_type === "tysiac") return tysiacBid(ctx);
      break;
    case "take":
      if (game_type === "tysiac") return tysiacTake(ctx);
      break;
    case "roll":
      if (game_type === "ludo") return ludoRoll(ctx);
      break;
    case "place_fleet":
      if (game_type === "battleship") return battleshipPlaceFleet(ctx);
      break;
    case "fire":
      if (game_type === "battleship") return battleshipFire(ctx);
      break;
    case "my_board":
      if (game_type === "battleship") return battleshipMyBoard(ctx);
      break;
    case "my_hand":
      if (game_type === "duren") return durenMyHand(ctx);
      if (game_type === "makao") return makaoMyHand(ctx);
      if (game_type === "kierki") return kierkiMyHand(ctx);
      if (game_type === "game358") return game358MyHand(ctx);
      if (game_type === "piki") return pikiMyHand(ctx);
      if (game_type === "kanasta") return kanastaMyHand(ctx);
      if (game_type === "remik_gin") return remikGinMyHand(ctx);
      if (game_type === "skat") return skatMyHand(ctx);
      if (game_type === "bridge") return bridgeMyHand(ctx);
      if (game_type === "kierki_anulowane") return kierkiAnulowaneMyHand(ctx);
      if (game_type === "pan") return panMyHand(ctx);
      if (game_type === "baska") return baskaMyHand(ctx);
      if (game_type === "kosci") return kosciMyHand(ctx);
      if (game_type === "tryktrak") return tryktrakMyHand(ctx);
      if (game_type === "planowanie") return planowanieMyHand(ctx);
      if (game_type === "kalambury") return kalamburyMyHand(ctx);
      if (game_type === "kulki") return kulkiMyHand(ctx);
      if (game_type === "mahjong") return mahjongMyHand(ctx);
      if (game_type === "monopoly") return monopolyMyHand(ctx);
      if (game_type === "pilka") return pilkaMyHand(ctx);
      if (game_type === "slownoku") return slownokuMyHand(ctx);
      if (game_type === "sznap66") return sznap66MyHand(ctx);
      if (game_type === "bino") return binoMyHand(ctx);
      if (game_type === "wyscigi") return wyscigiMyHand(ctx);
      if (game_type === "pasjans_wyscigowy") return pasjansWyscigowyMyHand(ctx);
      break;
    case "party":
      if (PARTY_GAME_TYPES.has(game_type)) return partyAction(ctx);
      break;
    case "party_start":
      if (PARTY_GAME_TYPES.has(game_type)) {
        const st = partyStart(ctx.state as unknown as Parameters<typeof partyStart>[0], ctx.uid);
        const response: Record<string, unknown> = {};
        if (st.gameType === "kalambury" && ctx.uid === st.performerId && st.secretWord) {
          response.secretWord = st.secretWord;
        }
        return { state: st, turnUid: st.performerId, finished: false, response };
      }
      break;
    case "party_secret":
      if (game_type === "kalambury") return kalamburySecret(ctx);
      if (PARTY_GAME_TYPES.has(game_type)) return partySecret(ctx);
      break;
    case "kalambury_secret":
      if (game_type === "kalambury") return kalamburySecret(ctx);
      break;
    case "game_view": {
      if (!gameStateNeedsRedaction(game_type)) {
        return { room: ctx.room, state: ctx.state };
      }
      const state = redactGameStateForViewer(game_type, ctx.state, ctx.uid);
      return {
        room: { ...ctx.room, game_state: JSON.stringify(state) },
        state,
      };
    }
  }
  throw new GameError("Ta akcja nie jest dostępna w tej grze.");
}

Deno.serve(async (req: Request) => {
  activeRequest = req;
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, GAME_METHODS) });
  }

  const originFail = requireAllowedOrigin(req, GAME_METHODS);
  if (originFail) return originFail;

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: userData, error: authError } = await admin.auth.getUser(token);
    if (authError || !userData.user) {
      return json({ error: "Zaloguj się, aby grać." }, 401);
    }
    const uid = userData.user.id;
    const email = userData.user.email ?? "";

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    const roomId = String(body.roomId ?? "");
    if (!action || !roomId) return json({ error: "Nieprawidłowe żądanie." }, 400);

    const { data: roomRow, error: roomError } = await admin
      .from("game_rooms")
      .select("*")
      .eq("id", roomId)
      .maybeSingle();
    if (roomError) throw roomError;
    if (!roomRow) return json({ error: "Nie znaleziono pokoju." }, 404);
    const room = roomRow as Room;

    if (action === "join") return await join(admin, room, uid, email);

    if (!isParticipant(room, uid)) throw new GameError("Nie jesteś uczestnikiem tej gry.");

    if (action === "claim_timeout") {
      if (!timeLimitExpired(room)) throw new GameError("Czas na ruch jeszcze nie minął.");
      return await expireTurn(admin, room, uid);
    }

    if (action !== "my_board" && action !== "my_hand" && action !== "game_view") {
      if (room.status !== "active") throw new GameError("Gra nie jest aktywna.");
      if (timeLimitExpired(room)) return await expireTurn(admin, room, uid);
    }

    const ctx: Ctx = { admin, room, uid, email, body, state: parseState(room) };
    const result = await handleGameAction(ctx, action);
    if (action === "my_board" || action === "party_secret" || action === "kalambury_secret" || action === "my_hand") return json(result);
    if (action === "game_view") return json(result);
    if (action === "party_start" || action === "party") return await persist(admin, room, result as Outcome, uid);
    return await persist(admin, room, result as Outcome, uid);
  } catch (err) {
    if (err instanceof GameError) return json({ error: err.message }, 400);
    const msg = err instanceof Error ? err.message : String(err);
    console.error("game-action failed:", err);
    if (
      /Pokój|profilu|punkty|Nie znaleziono|Nie możesz|zmienił się równocześnie|Aktualizacja pokoju/i.test(msg)
    ) {
      return json({ error: msg }, 400);
    }
    return json({ error: "Wystąpił błąd serwera. Spróbuj ponownie." }, 500);
  }
});
