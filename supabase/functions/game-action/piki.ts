import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardGameJoin, deck52, removeCard, shuffle, strength52, type Card, type SeatPlayer, type Suit, winnerOfTrick,
} from "./cards.ts";

const SPADES: Suit = "s";
const TARGET = 300;

export type PikiState = {
  engine: "piki";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  teams: Record<string, 0 | 1>;
  teamScores: [number, number];
  phase: "bid" | "play";
  bids: Record<string, number>;
  bidSeat: number;
  teamTricks: [number, number];
  trick: { leader: string; plays: { player: string; card: Card }[] };
  spadesBroken: boolean;
};

export function pikiJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 4);
}

function teamOf(state: PikiState, uid: string): 0 | 1 {
  return state.teams[uid] ?? 0;
}

export function initPiki(players: SeatPlayer[]): PikiState {
  if (players.length !== 4) throw new GameError("Piki wymagają 4 graczy.");
  const deck = shuffle(deck52());
  const hands: Record<string, Card[]> = {};
  let i = 0;
  for (const p of players) {
    hands[p.id] = deck.slice(i, i + 13);
    i += 13;
  }
  const teams: Record<string, 0 | 1> = {};
  for (const p of players) teams[p.id] = (p.seat % 2) as 0 | 1;
  return {
    engine: "piki",
    players,
    hands,
    teams,
    teamScores: [0, 0],
    phase: "bid",
    bids: {},
    bidSeat: 0,
    teamTricks: [0, 0],
    trick: { leader: players[0].id, plays: [] },
    spadesBroken: false,
  };
}

function nextPlayer(state: PikiState, afterId: string): string {
  const order = state.players.map((p) => p.id);
  return order[(order.indexOf(afterId) + 1) % 4];
}

function expectedPlayer(state: PikiState): string {
  if (state.trick.plays.length === 0) return state.trick.leader;
  return nextPlayer(state, state.trick.plays[state.trick.plays.length - 1].player);
}

export function pikiMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as PikiState;
  return { hand: st.hands[ctx.uid] ?? [], team: teamOf(st, ctx.uid) };
}

export function pikiAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as PikiState;

  if (state.phase === "bid") {
    const me = state.players.find((p) => p.id === uid);
    if (!me || me.seat !== state.bidSeat) throw new GameError("Nie twoja kolej licytacji.");
    const amount = Number(body.amount ?? body.bid ?? 0);
    if (!Number.isInteger(amount) || amount < 0 || amount > 13) {
      throw new GameError("Stawka 0–13 lew.");
    }
    state.bids[uid] = amount;
    state.bidSeat = (state.bidSeat + 1) % 4;
    if (Object.keys(state.bids).length < 4) {
      const next = state.players.find((p) => p.seat === state.bidSeat)!;
      return { state, turnUid: next.id, finished: false };
    }
    state.phase = "play";
    state.teamTricks = [0, 0];
    return { state, turnUid: state.trick.leader, finished: false };
  }

  if (expectedPlayer(state) !== uid) throw new GameError("Nie twoja kolej.");
  const suit = String(body.suit ?? "");
  const rank = String(body.rank ?? "");
  const hand = state.hands[uid];
  const card = removeCard(hand, suit, rank);
  const lead = state.trick.plays[0]?.card.suit;

  if (state.trick.plays.length === 0) {
    if (card.suit === SPADES && !state.spadesBroken) {
      const onlySpades = hand.every((c) => c.suit === SPADES);
      if (!onlySpades) {
        hand.push(card);
        throw new GameError("Nie możesz wyjść pikem, dopóki piki nie są „otwarte”.");
      }
    }
  } else {
    const hasLead = hand.concat(card).some((c) => c.suit === lead);
    if (hasLead && card.suit !== lead) {
      hand.push(card);
      throw new GameError("Musisz dołożyć do koloru.");
    }
  }
  if (card.suit === SPADES) state.spadesBroken = true;
  state.trick.plays.push({ player: uid, card });

  if (state.trick.plays.length < 4) {
    return { state, turnUid: nextPlayer(state, uid), finished: false, response: { hand } };
  }

  const winner = winnerOfTrick(state.trick.plays, SPADES);
  const t = teamOf(state, winner);
  state.teamTricks[t] += 1;
  const allEmpty = state.players.every((p) => state.hands[p.id].length === 0);
  if (!allEmpty) {
    state.trick = { leader: winner, plays: [] };
    return { state, turnUid: winner, finished: false, response: { hand } };
  }

  for (const team of [0, 1] as const) {
    const bid = state.players
      .filter((p) => state.teams[p.id] === team)
      .reduce((s, p) => s + (state.bids[p.id] ?? 0), 0);
    const tricks = state.teamTricks[team];
    if (tricks >= bid) state.teamScores[team] += bid * 10 + (tricks - bid);
    else state.teamScores[team] -= bid * 10;
  }

  let winnerId: string | null = null;
  if (state.teamScores[0] >= TARGET) winnerId = state.players.find((p) => p.seat % 2 === 0)!.id;
  if (state.teamScores[1] >= TARGET) winnerId = state.players.find((p) => p.seat % 2 === 1)!.id;

  if (winnerId) {
    return { state, turnUid: null, finished: true, winnerId, response: { hand } };
  }

  const deck = shuffle(deck52());
  let idx = 0;
  for (const p of state.players) state.hands[p.id] = deck.slice(idx, (idx += 13));
  state.phase = "bid";
  state.bids = {};
  state.bidSeat = 0;
  state.teamTricks = [0, 0];
  state.spadesBroken = false;
  state.trick = { leader: state.players[0].id, plays: [] };
  return { state, turnUid: state.players[0].id, finished: false, response: { hand, newDeal: true } };
}