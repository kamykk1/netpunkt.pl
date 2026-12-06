import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardEq, cardGameJoin, deck52, removeCard, shuffle, type Card, type SeatPlayer,
} from "./cards.ts";

export type MakaoState = {
  engine: "makao";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  stock: Card[];
  discardTop: Card;
  currentSeat: number;
  direction: 1 | -1;
  /** Kto nie powiedział Makao przy 1 karcie — kara przy następnej turze. */
  makaoPenalty: Record<string, number>;
  round: number;
};

const SPECIAL_SKIP = ["J", "Q"];
const SPECIAL_DRAW2 = ["2"];

export function makaoJoin(
  state: { players?: SeatPlayer[]; totalScores?: Record<string, number> },
  player: { id: string; name: string },
) {
  const partial = cardGameJoin(state, player, 4);
  return {
    ...partial,
    totalScores: { ...(state.totalScores ?? {}) },
  };
}

function nextSeat(seat: number, n: number, dir: 1 | -1) {
  return (seat + dir + n) % n;
}

export function initMakao(players: SeatPlayer[]): MakaoState {
  if (players.length < 2) throw new GameError("Za mało graczy.");
  const stock = shuffle(deck52());
  const hands: Record<string, Card[]> = {};
  for (const p of players) {
    hands[p.id] = stock.splice(0, 5);
  }
  let discardTop = stock.shift()!;
  while (discardTop.rank === "8" && stock.length) {
    stock.push(discardTop);
    discardTop = stock.shift()!;
  }
  return {
    engine: "makao",
    players,
    hands,
    stock,
    discardTop,
    currentSeat: 0,
    direction: 1,
    makaoPenalty: {},
    round: 1,
  };
}

function seatPlayer(state: MakaoState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

function canPlay(card: Card, top: Card): boolean {
  return card.rank === top.rank || card.suit === top.suit || card.rank === "8";
}

function applyPenaltyDraw(state: MakaoState, uid: string) {
  const n = state.makaoPenalty[uid] ?? 0;
  if (n > 0) {
    for (let i = 0; i < n; i++) {
      if (state.stock.length) state.hands[uid].push(state.stock.shift()!);
    }
    state.makaoPenalty[uid] = 0;
  }
}

export function makaoMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as MakaoState;
  return { hand: st.hands[ctx.uid] ?? [] };
}

export function makaoAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as MakaoState;
  const action = String(body.makaoAction ?? "play");
  const cur = seatPlayer(state, state.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");

  applyPenaltyDraw(state, uid);
  const hand = state.hands[uid];

  if (action === "declare_makao") {
    if (hand.length !== 1) throw new GameError('„Makao” tylko przy jednej karcie.');
    return { state, turnUid: cur.id, finished: false, response: { hand, makaoDeclared: true } };
  }

  if (action === "draw") {
    if (state.stock.length) hand.push(state.stock.shift()!);
    const next = seatPlayer(state, nextSeat(state.currentSeat, state.players.length, state.direction));
    state.currentSeat = next.seat;
    if (hand.length === 1 && !body.declaredMakao) {
      state.makaoPenalty[uid] = 2;
    }
    return { state, turnUid: next.id, finished: false, response: { hand } };
  }

  const suit = String(body.suit ?? "");
  const rank = String(body.rank ?? "");
  const card = removeCard(hand, suit, rank);
  if (!canPlay(card, state.discardTop)) {
    hand.push(card);
    throw new GameError("Nie możesz zagrać tej karty — dobierz.");
  }

  state.discardTop = card;
  if (SPECIAL_DRAW2.includes(card.rank)) {
    const next = seatPlayer(state, nextSeat(state.currentSeat, state.players.length, state.direction));
    state.makaoPenalty[next.id] = (state.makaoPenalty[next.id] ?? 0) + 2;
  }
  let skip = SPECIAL_SKIP.includes(card.rank) ? 1 : 0;
  let nextSeatIdx = state.currentSeat;
  for (let s = 0; s <= skip; s++) {
    nextSeatIdx = nextSeat(nextSeatIdx, state.players.length, state.direction);
  }
  state.currentSeat = nextSeatIdx;
  const nextP = seatPlayer(state, state.currentSeat);

  if (hand.length === 0) {
    return { state, turnUid: null, finished: true, winnerId: uid, response: { hand } };
  }
  if (hand.length === 1 && !body.declaredMakao) {
    state.makaoPenalty[uid] = 2;
  }

  return { state, turnUid: nextP.id, finished: false, response: { hand } };
}