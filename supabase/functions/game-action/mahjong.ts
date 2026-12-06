import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, shuffle, type SeatPlayer } from "./cards.ts";

const SUITS = ["b", "c", "d"] as const;
const RANKS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

type Tile = { suit: string; rank: string };

export type MahjongState = {
  engine: "mahjong";
  players: SeatPlayer[];
  hands: Record<string, Tile[]>;
  wall: Tile[];
  discard: Tile[];
  currentSeat: number;
};

function deck(): Tile[] {
  const d: Tile[] = [];
  for (let copy = 0; copy < 4; copy++) {
    for (const suit of SUITS) for (const rank of RANKS) d.push({ suit, rank });
  }
  return shuffle(d);
}

export function mahjongJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 4);
}

export function initMahjong(players: SeatPlayer[]): MahjongState {
  if (players.length < 2) throw new GameError("Mahjong wymaga co najmniej 2 graczy.");
  const wall = deck();
  const hands: Record<string, Tile[]> = {};
  for (const p of players) {
    hands[p.id] = wall.splice(0, 13);
  }
  return {
    engine: "mahjong",
    players,
    hands,
    wall,
    discard: [],
    currentSeat: 0,
  };
}

function seatPlayer(state: MahjongState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

function tileKey(t: Tile) {
  return `${t.rank}${t.suit}`;
}

function canWin(hand: Tile[]): boolean {
  const counts: Record<string, number> = {};
  for (const t of hand) {
    const k = tileKey(t);
    counts[k] = (counts[k] ?? 0) + 1;
  }
  let triples = 0;
  let pair = false;
  for (const n of Object.values(counts)) {
    if (n >= 3) triples += Math.floor(n / 3);
    if (n % 3 === 2) pair = true;
    if (n === 2) pair = true;
  }
  return hand.length >= 14 && triples >= 4 && pair;
}

export function mahjongMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as MahjongState;
  return {
    hand: st.hands[ctx.uid] ?? [],
    wallCount: st.wall.length,
    discardTop: st.discard[st.discard.length - 1] ?? null,
  };
}

export function mahjongAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as MahjongState;
  const cur = seatPlayer(state, state.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");
  const action = String(body.mahjongAction ?? "draw");

  if (action === "draw") {
    if (state.wall.length === 0) throw new GameError("Koniec ściany.");
    state.hands[uid].push(state.wall.shift()!);
    return { state, turnUid: uid, finished: false, response: { hand: state.hands[uid] } };
  }

  if (action === "discard") {
    const suit = String(body.suit ?? "");
    const rank = String(body.rank ?? "");
    const hand = state.hands[uid];
    const idx = hand.findIndex((t) => t.suit === suit && t.rank === rank);
    if (idx < 0) throw new GameError("Nie masz tej płytki.");
    const [card] = hand.splice(idx, 1);
    state.discard.push(card);
    if (canWin(hand)) {
      return { state, turnUid: null, finished: true, winnerId: uid, response: { hand } };
    }
    state.currentSeat = (state.currentSeat + 1) % state.players.length;
    const next = seatPlayer(state, state.currentSeat);
    return { state, turnUid: next.id, finished: false, response: { hand } };
  }

  if (action === "win") {
    if (!canWin(state.hands[uid])) throw new GameError("Ręka nie jest wygrywająca.");
    return { state, turnUid: null, finished: true, winnerId: uid };
  }

  throw new GameError("draw, discard, win.");
}