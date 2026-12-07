import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

const TARGET = 10_000;

export type KosciState = {
  engine: "kosci";
  players: SeatPlayer[];
  scores: Record<string, number>;
  turnScore: number;
  dice: number[];
  rollsLeft: number;
  currentSeat: number;
};

function rollDie(): number {
  return (crypto.getRandomValues(new Uint32Array(1))[0] % 6) + 1;
}

export function kosciJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 6);
}

export function initKosci(players: SeatPlayer[]): KosciState {
  if (players.length < 2) throw new GameError("Kości wymagają co najmniej 2 graczy.");
  const scores: Record<string, number> = {};
  for (const p of players) scores[p.id] = 0;
  return {
    engine: "kosci",
    players,
    scores,
    turnScore: 0,
    dice: [],
    rollsLeft: 3,
    currentSeat: 0,
  };
}

function seatPlayer(state: KosciState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

/** Punktacja pojedynczego rzutu (5 kości) — 0 = farkle. */
export function scoreDice(dice: number[]): number {
  if (!dice.length) return 0;
  const counts: Record<number, number> = {};
  for (const d of dice) counts[d] = (counts[d] ?? 0) + 1;
  let total = 0;
  for (const [face, n] of Object.entries(counts)) {
    const f = Number(face);
    if (n >= 3) {
      const base = f === 1 ? 1000 : f * 100;
      total += base * (n === 3 ? 1 : n === 4 ? 2 : n === 5 ? 4 : 8);
      counts[f] = 0;
    }
  }
  for (const [face, n] of Object.entries(counts)) {
    const f = Number(face);
    if (f === 1) total += n * 100;
    else if (f === 5) total += n * 50;
  }
  return total;
}

function rollAll(): number[] {
  return Array.from({ length: 5 }, rollDie);
}

function nextSeat(state: KosciState): number {
  return (state.currentSeat + 1) % state.players.length;
}

function checkWinner(state: KosciState): string | null {
  for (const p of state.players) {
    if ((state.scores[p.id] ?? 0) >= TARGET) return p.id;
  }
  return null;
}

export function kosciMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as KosciState;
  return {
    scores: st.scores,
    dice: st.dice,
    turnScore: st.turnScore,
    rollsLeft: st.rollsLeft,
    target: TARGET,
  };
}

export function kosciAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as KosciState;
  const cur = seatPlayer(state, state.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");
  const action = String(body.kosciAction ?? "roll");

  if (action === "roll") {
    if (state.rollsLeft <= 0) throw new GameError("Zbankuj punkty lub zakończ turę.");
    state.dice = rollAll();
    state.rollsLeft -= 1;
    const pts = scoreDice(state.dice);
    if (pts === 0) {
      const rolled = [...state.dice];
      state.turnScore = 0;
      state.dice = [];
      state.rollsLeft = 3;
      state.currentSeat = nextSeat(state);
      const next = seatPlayer(state, state.currentSeat);
      return {
        state,
        turnUid: next.id,
        finished: false,
        response: { farkle: true, dice: rolled },
      };
    }
    state.turnScore += pts;
    if (state.rollsLeft === 0) {
      return bankTurn(state, uid);
    }
    return { state, turnUid: uid, finished: false, response: { dice: state.dice, added: pts } };
  }

  if (action === "bank") {
    if (state.turnScore <= 0) throw new GameError("Brak punktów do zbankowania — rzuć kośćmi.");
    return bankTurn(state, uid);
  }

  throw new GameError("Użyj roll lub bank.");
}

function bankTurn(state: KosciState, uid: string): Outcome {
  state.scores[uid] = (state.scores[uid] ?? 0) + state.turnScore;
  const won = checkWinner(state);
  if (won) {
    return { state, turnUid: null, finished: true, winnerId: won };
  }
  state.turnScore = 0;
  state.dice = [];
  state.rollsLeft = 3;
  state.currentSeat = nextSeat(state);
  const next = seatPlayer(state, state.currentSeat);
  return { state, turnUid: next.id, finished: false, response: { banked: true } };
}