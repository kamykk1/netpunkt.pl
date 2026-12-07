import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";
import { isValidSlownokuGuess, pickSlownokuTarget } from "./slownoku-dict.ts";

const MAX_GUESSES = 6;

export type SlownokuState = {
  engine: "slownoku";
  target: string;
  guesses: Record<string, string[]>;
  wonId: string | null;
};

export function initSlownoku(p1: string, p2: string): SlownokuState {
  return {
    engine: "slownoku",
    target: pickSlownokuTarget(),
    guesses: { [p1]: [], [p2]: [] },
    wonId: null,
  };
}

export function scoreGuess(target: string, guess: string): ("g" | "y" | "x")[] {
  const t = [...target];
  const g = [...guess];
  const out: ("g" | "y" | "x")[] = Array(5).fill("x");
  const usedT = Array(5).fill(false);
  const usedG = Array(5).fill(false);
  for (let i = 0; i < 5; i++) {
    if (g[i] === t[i]) {
      out[i] = "g";
      usedT[i] = usedG[i] = true;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (usedG[i]) continue;
    const idx = t.findIndex((ch, j) => !usedT[j] && ch === g[i]);
    if (idx >= 0) {
      out[i] = "y";
      usedT[idx] = true;
    }
  }
  return out;
}

export function slownokuMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as SlownokuState;
  const mine = st.guesses[ctx.uid] ?? [];
  return {
    guesses: mine,
    feedback: mine.map((w) => scoreGuess(st.target, w)),
    max: MAX_GUESSES,
    wonId: st.wonId,
  };
}

export function slownokuAction(ctx: Ctx): Outcome {
  const { uid, room, body } = ctx;
  const st = structuredClone(ctx.state) as unknown as SlownokuState;
  if (st.wonId) throw new GameError("Gra zakończona.");
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const guess = String(body.guess ?? "").trim().toLocaleUpperCase("pl-PL");
  if (guess.length !== 5) throw new GameError("Podaj dokładnie 5 liter.");
  if (!isValidSlownokuGuess(guess)) throw new GameError("Słowa nie ma w słowniku polskim (5 liter).");

  const list = st.guesses[uid] ?? [];
  if (list.length >= MAX_GUESSES) throw new GameError("Wykorzystałeś próby.");
  list.push(guess);
  st.guesses[uid] = list;

  if (guess === st.target) {
    st.wonId = uid;
    return { state: st, turnUid: null, finished: true, winnerId: uid, response: { feedback: scoreGuess(st.target, guess) } };
  }

  const other = otherPlayer(room, uid);
  const otherList = st.guesses[other] ?? [];
  const bothDone = list.length >= MAX_GUESSES && otherList.length >= MAX_GUESSES;
  if (bothDone) {
    return { state: st, turnUid: null, finished: true, winnerId: null, response: { feedback: scoreGuess(st.target, guess) } };
  }

  return { state: st, turnUid: other, finished: false, response: { feedback: scoreGuess(st.target, guess) } };
}