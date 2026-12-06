import { type Ctx, type Outcome, GameError } from "./types.ts";

/** Typy gier prowadzonych przez hosta + czat (karty, kalambury, kości itd.). */
export const PARTY_GAME_TYPES = new Set([
  "kulki", "mahjong", "monopoly", "pilka", "kalambury", "kosci", "tryktrak", "game358",
  "makao", "baska", "pan", "bridge", "piki", "duren", "planowanie", "kanasta", "remik_gin",
  "kierki", "skat", "kierki_anulowane",
]);

const KALAMBURY_WORDS = [
  "astronauta", "parasol", "gitara", "wulkan", "krokodyl", "mikroskop", "teleportacja",
  "szklarnia", "kompas", "kamel", "tornister", "projektor", "windsurfing", "meteor",
  "lampion", "pianino", "satelita", "kaktus", "latarnia", "helikopter", "śnieżka",
  "kolejka", "fabryka", "karuzela", "arbuz", "dynia", "perkusja", "teleskop", "sekretarka",
];

export type PartyPlayer = { id: string; name: string };

export type PartyState = {
  engine: "party";
  gameType: string;
  phase: "lobby" | "playing" | "finished";
  hostId: string;
  players: PartyPlayer[];
  scores: Record<string, number>;
  round: number;
  performerId: string | null;
  secretWord: string | null;
  lastDice: number | null;
  log: string[];
};

function randomWord() {
  return KALAMBURY_WORDS[crypto.getRandomValues(new Uint32Array(1))[0] % KALAMBURY_WORDS.length];
}

function randomDice() {
  return (crypto.getRandomValues(new Uint32Array(1))[0] % 6) + 1;
}

export function initParty(gameType: string, hostId: string, hostName: string): PartyState {
  return {
    engine: "party",
    gameType,
    phase: "lobby",
    hostId,
    players: [{ id: hostId, name: hostName }],
    scores: { [hostId]: 0 },
    round: 0,
    performerId: null,
    secretWord: null,
    lastDice: null,
    log: ["Pokój towarzyski otwarty — ustal zasady na czacie i kliknij „Rozpocznij grę”."],
  };
}

export function partySeat(state: PartyState, player: PartyPlayer): PartyState {
  if (state.players.some((p) => p.id === player.id)) return state;
  const players = [...state.players, player];
  const scores = { ...state.scores, [player.id]: 0 };
  return { ...state, players, scores };
}

export function partyStart(state: PartyState, uid: string): PartyState {
  if (uid !== state.hostId) throw new GameError("Tylko gospodarz może rozpocząć grę.");
  if (state.players.length < 2) throw new GameError("Potrzebujesz co najmniej dwóch graczy.");
  const performerId = state.players[0]?.id ?? uid;
  let secretWord: string | null = null;
  const log = [...state.log, `Runda ${state.round + 1} — gra trwa.`];
  if (state.gameType === "kalambury") {
    secretWord = randomWord();
    log.push("Kalambury: pierwszy gracz losuje hasło (tylko on je widzi).");
  }
  return {
    ...state,
    phase: "playing",
    round: state.round + 1,
    performerId,
    secretWord,
    log,
  };
}

export function partyAction(ctx: Ctx): Outcome {
  const state = ctx.state as unknown as PartyState;
  if (!state?.engine || state.engine !== "party") throw new GameError("Nieprawidłowy silnik gry.");
  const sub = String(ctx.body.partyAction ?? "");
  const uid = ctx.uid;

  if (sub === "roll_dice") {
    const roll = randomDice();
    const log = [...state.log, `${nameOf(state, uid)} rzucił kośćmi: ${roll}`];
    return { state: { ...state, lastDice: roll, log }, turnUid: ctx.room.current_turn, finished: false };
  }

  if (sub === "draw_kalambury_word") {
    if (state.gameType !== "kalambury") throw new GameError("To nie jest pokój kalambur.");
    if (uid !== state.performerId) throw new GameError("Tylko aktualny prezenter losuje hasło.");
    const word = randomWord();
    const log = [...state.log, "Wylosowano nowe hasło do opowiedzenia."];
    return {
      state: { ...state, secretWord: word, log },
      turnUid: uid,
      finished: false,
      response: { secretWord: word },
    };
  }

  if (sub === "pass_turn") {
    const idx = state.players.findIndex((p) => p.id === state.performerId);
    const next = state.players[(idx + 1) % state.players.length];
    let secretWord: string | null = null;
    const log = [...state.log, `Kolej na: ${next.name}`];
    if (state.gameType === "kalambury") secretWord = randomWord();
    return {
      state: { ...state, performerId: next.id, secretWord, log },
      turnUid: next.id,
      finished: false,
      response: uid === next.id && secretWord ? { secretWord } : {},
    };
  }

  if (sub === "award_point") {
    if (uid !== state.hostId) throw new GameError("Tylko gospodarz przyznaje punkty.");
    const target = String(ctx.body.targetUserId ?? "");
    if (!target || !(target in state.scores)) throw new GameError("Wybierz gracza z pokoju.");
    const scores = { ...state.scores, [target]: (state.scores[target] ?? 0) + 1 };
    const log = [...state.log, `+1 pkt dla ${nameOf(state, target)}`];
    return { state: { ...state, scores, log }, turnUid: ctx.room.current_turn, finished: false };
  }

  if (sub === "finish") {
    if (uid !== state.hostId) throw new GameError("Tylko gospodarz kończy grę.");
    let winnerId: string | null = null;
    let best = -1;
    for (const [id, sc] of Object.entries(state.scores)) {
      if (sc > best) { best = sc; winnerId = id; }
    }
    const log = [...state.log, "Gospodarz zakończył rozgrywkę."];
    return {
      state: { ...state, phase: "finished", log },
      turnUid: null,
      finished: true,
      winnerId: best > 0 ? winnerId : null,
    };
  }

  throw new GameError("Nieznana akcja towarzyska.");
}

export function partySecret(ctx: Ctx): Record<string, unknown> {
  const state = ctx.state as unknown as PartyState;
  if (state.gameType !== "kalambury" || ctx.uid !== state.performerId) {
    return { secretWord: null };
  }
  return { secretWord: state.secretWord };
}

function nameOf(state: PartyState, id: string) {
  return state.players.find((p) => p.id === id)?.name ?? "Gracz";
}