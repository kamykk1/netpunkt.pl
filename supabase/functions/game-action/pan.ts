import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardGameJoin, deck52, removeCard, shuffle, strength52, type Card, type SeatPlayer, type Suit, winnerOfTrick,
} from "./cards.ts";

const TARGET = 50;

export type PanState = {
  engine: "pan";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  scores: Record<string, number>;
  trump: Suit;
  trickCounts: Record<string, number>;
  trick: { leader: string; plays: { player: string; card: Card }[] };
  round: number;
};

export function panJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 4);
}

export function initPan(players: SeatPlayer[]): PanState {
  if (players.length !== 4) throw new GameError("Pan wymaga 4 graczy.");
  const deck = shuffle(deck52());
  const trump = deck[0].suit;
  const hands: Record<string, Card[]> = {};
  let i = 1;
  for (const p of players) {
    hands[p.id] = deck.slice(i, i + 13);
    i += 13;
  }
  const scores: Record<string, number> = {};
  const trickCounts: Record<string, number> = {};
  for (const p of players) {
    scores[p.id] = 0;
    trickCounts[p.id] = 0;
  }
  return {
    engine: "pan",
    players,
    hands,
    scores,
    trump,
    trickCounts,
    trick: { leader: players[0].id, plays: [] },
    round: 1,
  };
}

function nextPlayer(state: PanState, afterId: string): string {
  const order = state.players.map((p) => p.id);
  return order[(order.indexOf(afterId) + 1) % 4];
}

function expectedPlayer(state: PanState): string {
  if (state.trick.plays.length === 0) return state.trick.leader;
  return nextPlayer(state, state.trick.plays[state.trick.plays.length - 1].player);
}

function endDeal(state: PanState, uid: string): Outcome {
  for (const p of state.players) {
    state.scores[p.id] += state.trickCounts[p.id] ?? 0;
  }

  const max = Math.max(...Object.values(state.scores));
  if (max >= TARGET) {
    let winnerId: string | null = null;
    let best = Infinity;
    for (const [id, sc] of Object.entries(state.scores)) {
      if (sc < best) { best = sc; winnerId = id; }
    }
    return { state, turnUid: null, finished: true, winnerId };
  }

  state.round += 1;
  const deck = shuffle(deck52());
  state.trump = deck[0].suit;
  let idx = 0;
  for (const p of state.players) {
    state.hands[p.id] = deck.slice(idx, idx + 13);
    idx += 13;
  }
  for (const p of state.players) state.trickCounts[p.id] = 0;
  state.trick = { leader: state.players[(state.round - 1) % 4].id, plays: [] };

  return {
    state,
    turnUid: state.trick.leader,
    finished: false,
    response: { hand: state.hands[uid], newDeal: true },
  };
}

export function panMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as PanState;
  return { hand: st.hands[ctx.uid] ?? [], trump: st.trump, scores: st.scores };
}

export function panAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as PanState;
  if (expectedPlayer(state) !== uid) throw new GameError("Nie twoja kolej.");

  const suit = String(body.suit ?? "");
  const rank = String(body.rank ?? "");
  const hand = state.hands[uid];
  const card = removeCard(hand, suit, rank);
  const lead = state.trick.plays[0]?.card.suit;

  if (state.trick.plays.length > 0 && lead) {
    const hasLead = hand.some((c) => c.suit === lead);
    if (hasLead && card.suit !== lead) {
      hand.push(card);
      throw new GameError("Musisz dołożyć do koloru.");
    }
  }

  state.trick.plays.push({ player: uid, card });

  if (state.trick.plays.length < 4) {
    return { state, turnUid: nextPlayer(state, uid), finished: false, response: { hand } };
  }

  const winner = winnerOfTrick(state.trick.plays, state.trump, strength52);
  state.trickCounts[winner] = (state.trickCounts[winner] ?? 0) + 1;

  const allEmpty = state.players.every((p) => state.hands[p.id].length === 0);
  if (allEmpty) return endDeal(state, uid);

  state.trick = { leader: winner, plays: [] };
  return { state, turnUid: winner, finished: false, response: { hand } };
}