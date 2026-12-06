import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

const GO_BONUS = 200;
const START_MONEY = 1500;

type Cell =
  | { kind: "go" }
  | { kind: "prop"; name: string; price: number; rent: number }
  | { kind: "tax"; amount: number; name: string };

const BOARD: Cell[] = [
  { kind: "go" },
  { kind: "prop", name: "Startowa", price: 60, rent: 8 },
  { kind: "prop", name: "Parkowa", price: 80, rent: 10 },
  { kind: "tax", name: "Podatek", amount: 100 },
  { kind: "prop", name: "Główna", price: 100, rent: 14 },
  { kind: "prop", name: "Lotnisko", price: 120, rent: 16 },
  { kind: "prop", name: "Plac", price: 140, rent: 20 },
  { kind: "tax", name: "Opłata", amount: 75 },
  { kind: "prop", name: "Aleja", price: 160, rent: 22 },
];

export type MonopolyState = {
  engine: "monopoly";
  players: SeatPlayer[];
  cash: Record<string, number>;
  pos: Record<string, number>;
  owners: Record<number, string>;
  currentSeat: number;
};

export function monopolyJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 6);
}

export function initMonopoly(players: SeatPlayer[]): MonopolyState {
  if (players.length < 2) throw new GameError("Monopol wymaga co najmniej 2 graczy.");
  const cash: Record<string, number> = {};
  const pos: Record<string, number> = {};
  for (const p of players) {
    cash[p.id] = START_MONEY;
    pos[p.id] = 0;
  }
  return {
    engine: "monopoly",
    players,
    cash,
    pos,
    owners: {},
    currentSeat: 0,
  };
}

function seatPlayer(state: MonopolyState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

function rollDice(): number {
  const a = (crypto.getRandomValues(new Uint32Array(1))[0] % 6) + 1;
  const b = (crypto.getRandomValues(new Uint32Array(1))[0] % 6) + 1;
  return a + b;
}

function landed(state: MonopolyState, uid: string, cellIdx: number): string[] {
  const log: string[] = [];
  const cell = BOARD[cellIdx];
  if (cell.kind === "tax") {
    state.cash[uid] -= cell.amount;
    log.push(`Zapłaciłeś ${cell.amount} (${cell.name}).`);
    return log;
  }
  if (cell.kind !== "prop") return log;
  const owner = state.owners[cellIdx];
  if (!owner) return log;
  if (owner === uid) return log;
  state.cash[uid] -= cell.rent;
  state.cash[owner] += cell.rent;
  log.push(`Czynsz ${cell.rent} dla ${owner}.`);
  return log;
}

function eliminateLosers(state: MonopolyState): string | null {
  const broke = state.players.filter((p) => (state.cash[p.id] ?? 0) <= 0);
  if (broke.length >= state.players.length - 1 && state.players.length > 1) {
    const rich = state.players.filter((p) => (state.cash[p.id] ?? 0) > 0);
    return rich.sort((a, b) => (state.cash[b.id] ?? 0) - (state.cash[a.id] ?? 0))[0]?.id ?? null;
  }
  return null;
}

export function monopolyMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as MonopolyState;
  return {
    cash: st.cash[ctx.uid],
    pos: st.pos[ctx.uid],
    board: BOARD.map((c, i) => ({ i, ...c, owner: st.owners[i] ?? null })),
  };
}

export function monopolyAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as MonopolyState;
  const cur = seatPlayer(state, state.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");
  const action = String(body.monopolyAction ?? "roll");

  if (action === "buy") {
    const idx = state.pos[uid];
    const cell = BOARD[idx];
    if (cell.kind !== "prop") throw new GameError("Tu nie można kupić.");
    if (state.owners[idx]) throw new GameError("Pole ma właściciela.");
    if ((state.cash[uid] ?? 0) < cell.price) throw new GameError("Za mało gotówki.");
    state.cash[uid] -= cell.price;
    state.owners[idx] = uid;
    return { state, turnUid: uid, finished: false };
  }

  if (action === "end_turn") {
    state.currentSeat = (state.currentSeat + 1) % state.players.length;
    const next = seatPlayer(state, state.currentSeat);
    const w = eliminateLosers(state);
    if (w) return { state, turnUid: null, finished: true, winnerId: w };
    return { state, turnUid: next.id, finished: false };
  }

  if (action === "roll") {
    const steps = rollDice();
    const old = state.pos[uid];
    const moved = (old + steps) % BOARD.length;
    if (old + steps >= BOARD.length) state.cash[uid] += GO_BONUS;
    state.pos[uid] = moved;
    const logs = landed(state, uid, moved);
    const cell = BOARD[moved];
    const w = eliminateLosers(state);
    if (w) return { state, turnUid: null, finished: true, winnerId: w, response: { steps, logs } };
    return {
      state,
      turnUid: uid,
      finished: false,
      response: { steps, cell, logs, canBuy: cell.kind === "prop" && !state.owners[moved] },
    };
  }

  throw new GameError("roll, buy, end_turn.");
}