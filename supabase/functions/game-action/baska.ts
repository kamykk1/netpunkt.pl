import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

const WORDS = [
  "komputer", "deszcz", "fotografia", "rower", "szkoła", "muzyka", "podróż", "książka",
  "kino", "morze", "góry", "kawa", "pizza", "sport", "teatr", "muzeum", "ogród", "śnieg",
  "samolot", "telefon", "piłka", "nauka", "historia", "język", "przyjaciel", "rodzina",
];

const TARGET = 10;

export type BaskaState = {
  engine: "baska";
  players: SeatPlayer[];
  scores: Record<string, number>;
  phase: "lobby" | "playing" | "finished";
  hostId: string;
  performerId: string;
  secretWord: string | null;
  lastClue: string | null;
  round: number;
  log: string[];
};

export function baskaJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 8);
}

export function initBaska(players: SeatPlayer[]): BaskaState {
  if (players.length < 3) throw new GameError("Baśka wymaga co najmniej 3 graczy.");
  const scores: Record<string, number> = {};
  for (const p of players) scores[p.id] = 0;
  const hostId = players[0].id;
  return {
    engine: "baska",
    players,
    scores,
    phase: "playing",
    hostId,
    performerId: hostId,
    secretWord: pickWord(),
    lastClue: null,
    round: 1,
    log: ["Baśka: prowadzący podaje jedno słowo podpowiedzi — reszta zgaduje na czacie lub przyciskiem."],
  };
}

function pickWord(): string {
  return WORDS[crypto.getRandomValues(new Uint32Array(1))[0] % WORDS.length];
}

function normalizeGuess(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function nameOf(state: BaskaState, id: string) {
  return state.players.find((p) => p.id === id)?.name ?? "Gracz";
}

function nextPerformer(state: BaskaState): string {
  const idx = state.players.findIndex((p) => p.id === state.performerId);
  return state.players[(idx + 1) % state.players.length].id;
}

function checkWinner(state: BaskaState): string | null {
  for (const p of state.players) {
    if ((state.scores[p.id] ?? 0) >= TARGET) return p.id;
  }
  return null;
}

export function baskaMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as BaskaState;
  const payload: Record<string, unknown> = {
    scores: st.scores,
    performerId: st.performerId,
    lastClue: st.lastClue,
    round: st.round,
    phase: st.phase,
  };
  if (ctx.uid === st.performerId && st.secretWord) {
    payload.secretWord = st.secretWord;
  }
  return payload;
}

export function baskaAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as BaskaState;
  const sub = String(body.baskaAction ?? "");

  if (sub === "clue") {
    if (uid !== state.performerId) throw new GameError("Tylko prowadzący podaje podpowiedź.");
    const clue = String(body.clue ?? "").trim();
    if (!clue || clue.includes(" ")) throw new GameError("Podpowiedź musi być jednym słowem.");
    state.lastClue = clue;
    state.log = [...state.log, `${nameOf(state, uid)}: podpowiedź „${clue}”`];
    return { state, turnUid: uid, finished: false };
  }

  if (sub === "guess") {
    if (uid === state.performerId) throw new GameError("Prowadzący nie zgaduje.");
    if (!state.secretWord) throw new GameError("Brak aktywnego hasła.");
    const guess = normalizeGuess(String(body.guess ?? ""));
    if (!guess) throw new GameError("Wpisz hasło.");
    if (guess !== normalizeGuess(state.secretWord)) {
      state.log = [...state.log, `${nameOf(state, uid)}: nietrafione „${guess}”`];
      return { state, turnUid: state.performerId, finished: false, response: { correct: false } };
    }
    state.scores[uid] = (state.scores[uid] ?? 0) + 1;
    state.log = [...state.log, `✓ ${nameOf(state, uid)} zgadł hasło!`];
    const won = checkWinner(state);
    if (won) {
      return { state: { ...state, phase: "finished" }, turnUid: null, finished: true, winnerId: won };
    }
    state.round += 1;
    state.performerId = nextPerformer(state);
    state.secretWord = pickWord();
    state.lastClue = null;
    return {
      state,
      turnUid: state.performerId,
      finished: false,
      response: { correct: true, secretWord: uid === state.performerId ? state.secretWord : undefined },
    };
  }

  if (sub === "pass_round") {
    if (uid !== state.performerId && uid !== state.hostId) {
      throw new GameError("Tylko prowadzący lub gospodarz może pominąć rundę.");
    }
    state.round += 1;
    state.performerId = nextPerformer(state);
    state.secretWord = pickWord();
    state.lastClue = null;
    state.log = [...state.log, "Pominięto rundę — nowe hasło."];
    return { state, turnUid: state.performerId, finished: false };
  }

  throw new GameError("Nieznana akcja (clue, guess, pass_round).");
}