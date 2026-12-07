import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

const WORDS = [
  "astronauta", "parasol", "gitara", "wulkan", "krokodyl", "mikroskop", "teleportacja",
  "szklarnia", "kompas", "kamel", "tornister", "projektor", "windsurfing", "meteor",
  "lampion", "pianino", "satelita", "kaktus", "latarnia", "helikopter", "śnieżka",
  "kolejka", "fabryka", "karuzela", "arbuz", "dynia", "perkusja", "teleskop", "sekretarka",
];

const TARGET = 12;

export type KalamburyState = {
  engine: "kalambury";
  players: SeatPlayer[];
  hostId: string;
  scores: Record<string, number>;
  performerId: string;
  secretWord: string | null;
  phase: "lobby" | "playing" | "finished";
  round: number;
  log: string[];
};

export function kalamburyJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 8);
}

export function initKalambury(players: SeatPlayer[]): KalamburyState {
  if (players.length < 3) throw new GameError("Kalambury wymagają co najmniej 3 graczy.");
  const scores: Record<string, number> = {};
  for (const p of players) scores[p.id] = 0;
  const hostId = players[0].id;
  return {
    engine: "kalambury",
    players,
    hostId,
    scores,
    performerId: hostId,
    secretWord: pickWord(),
    phase: "playing",
    round: 1,
    log: ["Opisuj hasło bez używania tego słowa — zgadywacze wpisują odpowiedź."],
  };
}

function pickWord() {
  return WORDS[crypto.getRandomValues(new Uint32Array(1))[0] % WORDS.length];
}

function normalize(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function nameOf(state: KalamburyState, id: string) {
  return state.players.find((p) => p.id === id)?.name ?? "Gracz";
}

function nextPerformer(state: KalamburyState) {
  const idx = state.players.findIndex((p) => p.id === state.performerId);
  return state.players[(idx + 1) % state.players.length].id;
}

export function kalamburyMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as KalamburyState;
  const out: Record<string, unknown> = {
    scores: st.scores,
    performerId: st.performerId,
    phase: st.phase,
    round: st.round,
  };
  if (ctx.uid === st.performerId && st.secretWord) out.secretWord = st.secretWord;
  return out;
}

export function kalamburySecret(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as KalamburyState;
  if (ctx.uid !== st.performerId) return { secretWord: null };
  return { secretWord: st.secretWord };
}

export function kalamburyAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as KalamburyState;
  const sub = String(body.kalamburyAction ?? "");

  if (sub === "guess") {
    if (uid === state.performerId) throw new GameError("Prezenter nie zgaduje.");
    if (!state.secretWord) throw new GameError("Brak hasła.");
    const guess = normalize(String(body.guess ?? ""));
    if (!guess) throw new GameError("Wpisz hasło.");
    if (guess !== normalize(state.secretWord)) {
      state.log = [...state.log, `${nameOf(state, uid)}: nietrafione`];
      return { state, turnUid: state.performerId, finished: false, response: { correct: false } };
    }
    state.scores[uid] = (state.scores[uid] ?? 0) + 1;
    state.log = [...state.log, `✓ ${nameOf(state, uid)} zgadł!`];
    if ((state.scores[uid] ?? 0) >= TARGET) {
      return { state: { ...state, phase: "finished" }, turnUid: null, finished: true, winnerId: uid };
    }
    state.round += 1;
    state.performerId = nextPerformer(state);
    state.secretWord = pickWord();
    return { state, turnUid: state.performerId, finished: false, response: { correct: true } };
  }

  if (sub === "pass_turn") {
    if (uid !== state.performerId && uid !== state.hostId) {
      throw new GameError("Tylko prezenter lub gospodarz zmienia kolejkę.");
    }
    state.round += 1;
    state.performerId = nextPerformer(state);
    state.secretWord = pickWord();
    state.log = [...state.log, `Kolej na: ${nameOf(state, state.performerId)}`];
    return { state, turnUid: state.performerId, finished: false };
  }

  if (sub === "redraw") {
    if (uid !== state.performerId) throw new GameError("Tylko prezenter losuje hasło.");
    state.secretWord = pickWord();
    return { state, turnUid: uid, finished: false, response: { secretWord: state.secretWord } };
  }

  throw new GameError("Akcje: guess, pass_turn, redraw.");
}