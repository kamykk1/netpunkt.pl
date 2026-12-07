import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardGameJoin, deck52, playerBySeat, removeCard, shuffle, type Card, type SeatPlayer, type Suit, winnerOfTrick,
} from "./cards.ts";

const WIN_SCORE = 11;

export type Game358State = {
  engine: "game358";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  scores: Record<string, number>;
  trump: Suit;
  talon: Card[];
  contracts: Record<string, number>;
  tricksWon: Record<string, number>;
  dealerSeat: number;
  trick: { leader: string; plays: { player: string; card: Card }[] };
};

export function game358Join(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 3);
}

function contractForSeat(seat: number, dealerSeat: number): number {
  const rel = (seat - dealerSeat + 3) % 3;
  if (rel === 1) return 3;
  if (rel === 2) return 5;
  return 8;
}

export function initGame358(players: SeatPlayer[]): Game358State {
  if (players.length !== 3) throw new GameError("3-5-8 wymaga 3 graczy.");
  const deck = shuffle(deck52());
  const hands: Record<string, Card[]> = {};
  let idx = 0;
  for (const p of players) {
    hands[p.id] = deck.slice(idx, idx + 16);
    idx += 16;
  }
  const talon = deck.slice(idx, idx + 4);
  const trump = talon[0].suit;
  const dealerSeat = 0;
  const contracts: Record<string, number> = {};
  const tricksWon: Record<string, number> = {};
  const scores: Record<string, number> = {};
  for (const p of players) {
    contracts[p.id] = contractForSeat(p.seat, dealerSeat);
    tricksWon[p.id] = 0;
    scores[p.id] = 0;
  }
  const leader = playerBySeat(players, (dealerSeat + 1) % 3);
  return {
    engine: "game358",
    players,
    hands,
    scores,
    trump,
    talon,
    contracts,
    tricksWon,
    dealerSeat,
    trick: { leader: leader.id, plays: [] },
  };
}

function nextPlayer(state: Game358State, afterId: string): string {
  const order = state.players.map((p) => p.id);
  return order[(order.indexOf(afterId) + 1) % 3];
}

function expectedPlayer(state: Game358State): string {
  if (state.trick.plays.length === 0) return state.trick.leader;
  return nextPlayer(state, state.trick.plays[state.trick.plays.length - 1].player);
}

function roundScores(state: Game358State): Record<string, number> {
  const delta: Record<string, number> = {};
  for (const p of state.players) {
    const need = state.contracts[p.id];
    const got = state.tricksWon[p.id] ?? 0;
    if (got === need) delta[p.id] = 2;
    else if (got < need) delta[p.id] = -(need - got);
    else delta[p.id] = got - need;
  }
  return delta;
}

function dealNextRound(state: Game358State): void {
  const players = state.players;
  const deck = shuffle(deck52());
  let idx = 0;
  for (const p of players) state.hands[p.id] = deck.slice(idx, (idx += 16));
  state.talon = deck.slice(idx, idx + 4);
  state.trump = state.talon[0].suit;
  state.dealerSeat = (state.dealerSeat + 1) % 3;
  for (const p of players) {
    state.contracts[p.id] = contractForSeat(p.seat, state.dealerSeat);
    state.tricksWon[p.id] = 0;
  }
  const leader = playerBySeat(players, (state.dealerSeat + 1) % 3);
  state.trick = { leader: leader.id, plays: [] };
}

export function game358MyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as Game358State;
  return { hand: st.hands[ctx.uid] ?? [], contract: st.contracts[ctx.uid], tricks: st.tricksWon[ctx.uid] };
}

export function game358Action(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as Game358State;
  if (expectedPlayer(state) !== uid) throw new GameError("Nie twoja kolej.");

  const suit = String(body.suit ?? "");
  const rank = String(body.rank ?? "");
  const hand = state.hands[uid];
  const card = removeCard(hand, suit, rank);
  const lead = state.trick.plays[0]?.card.suit;
  if (state.trick.plays.length > 0 && lead) {
    const hasLeadInHand = hand.some((c) => c.suit === lead);
    if (hasLeadInHand && card.suit !== lead) {
      hand.push(card);
      throw new GameError("Musisz dołożyć do koloru.");
    }
  }

  state.trick.plays.push({ player: uid, card });

  if (state.trick.plays.length < 3) {
    return { state, turnUid: nextPlayer(state, uid), finished: false, response: { hand } };
  }

  const winner = winnerOfTrick(state.trick.plays, state.trump);
  state.tricksWon[winner] = (state.tricksWon[winner] ?? 0) + 1;
  const allEmpty = state.players.every((p) => state.hands[p.id].length === 0);
  if (!allEmpty) {
    state.trick = { leader: winner, plays: [] };
    return { state, turnUid: winner, finished: false, response: { hand } };
  }

  const delta = roundScores(state);
  for (const p of state.players) state.scores[p.id] += delta[p.id];

  let winnerId: string | null = null;
  for (const p of state.players) {
    if (state.scores[p.id] >= WIN_SCORE) {
      winnerId = p.id;
      break;
    }
  }
  if (winnerId) {
    return { state, turnUid: null, finished: true, winnerId, response: { hand, roundDelta: delta } };
  }

  dealNextRound(state);
  return {
    state,
    turnUid: state.trick.leader,
    finished: false,
    response: { hand: state.hands[uid], roundDelta: delta, newDeal: true },
  };
}