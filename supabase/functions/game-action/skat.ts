import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardGameJoin, deck32, removeCard, shuffle, strength52, type Card, type SeatPlayer, type Suit, winnerOfTrick,
} from "./cards.ts";

const BID_VALUES = [18, 20, 22, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50];

const SKAT_POINTS: Record<string, number> = {
  "7": 0, "8": 0, "9": 0, J: 2, Q: 3, K: 4, "10": 10, A: 11,
};

export type SkatState = {
  engine: "skat";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  skat: Card[];
  phase: "bid" | "take" | "play";
  highBid: number;
  declarerId: string | null;
  bidSeat: number;
  passes: number;
  trump: Suit | null;
  declarerPoints: number;
  defendersPoints: number;
  trick: { leader: string; plays: { player: string; card: Card }[] };
};

export function skatJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 3);
}

export function initSkat(players: SeatPlayer[]): SkatState {
  if (players.length !== 3) throw new GameError("Skat wymaga 3 graczy.");
  const deck = shuffle(deck32());
  const hands: Record<string, Card[]> = {};
  let i = 0;
  for (const p of players) {
    hands[p.id] = deck.slice(i, i + 10);
    i += 10;
  }
  const skat = deck.slice(i, i + 2);
  return {
    engine: "skat",
    players,
    hands,
    skat,
    phase: "bid",
    highBid: 0,
    declarerId: null,
    bidSeat: 0,
    passes: 0,
    trump: null,
    declarerPoints: 0,
    defendersPoints: 0,
    trick: { leader: players[0].id, plays: [] },
  };
}

function redeal(players: SeatPlayer[]): SkatState {
  return initSkat(players);
}

function nextPlayer(state: SkatState, afterId: string): string {
  const order = state.players.map((p) => p.id);
  return order[(order.indexOf(afterId) + 1) % 3];
}

function expectedPlayer(state: SkatState): string {
  if (state.trick.plays.length === 0) return state.trick.leader;
  return nextPlayer(state, state.trick.plays[state.trick.plays.length - 1].player);
}

function trickCardPoints(plays: { player: string; card: Card }[]): number {
  return plays.reduce((s, p) => s + (SKAT_POINTS[p.card.rank] ?? 0), 0);
}

export function skatMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as SkatState;
  const payload: Record<string, unknown> = {
    hand: st.hands[ctx.uid] ?? [],
    phase: st.phase,
    highBid: st.highBid,
    declarerId: st.declarerId,
  };
  if (st.phase === "take" && ctx.uid === st.declarerId) {
    payload.skat = st.skat;
  }
  return payload;
}

export function skatAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as SkatState;

  if (state.phase === "bid") {
    const me = state.players.find((p) => p.id === uid);
    if (!me || me.seat !== state.bidSeat) throw new GameError("Nie twoja kolej licytacji.");
    const pass = body.pass === true || body.bid === "pass";
    if (pass) {
      state.passes += 1;
      if (state.highBid === 0 && state.passes >= 3) {
        const fresh = redeal(state.players);
        return { state: fresh, turnUid: fresh.players[0].id, finished: false, response: { redeal: true } };
      }
    } else {
      const bid = Number(body.bid ?? body.amount ?? 0);
      if (!BID_VALUES.includes(bid) || bid <= state.highBid) {
        throw new GameError("Podaj wyższą legalną stawkę lub pas.");
      }
      state.highBid = bid;
      state.declarerId = uid;
      state.passes = 0;
    }

    if (state.highBid > 0 && state.passes >= 2) {
      state.phase = "take";
      const declarer = state.declarerId!;
      for (const c of state.skat) state.hands[declarer].push(c);
      state.skat = [];
      return { state, turnUid: declarer, finished: false, response: { phase: "take" } };
    }

    state.bidSeat = (state.bidSeat + 1) % 3;
    const next = state.players.find((p) => p.seat === state.bidSeat)!;
    return { state, turnUid: next.id, finished: false };
  }

  if (state.phase === "take") {
    if (uid !== state.declarerId) throw new GameError("Tylko rozgrywający dobiera skat.");
    const trump = String(body.trump ?? "") as Suit;
    if (!["h", "d", "c", "s"].includes(trump)) throw new GameError("Wybierz kolor atutu.");
    const bury = body.bury as { suit: string; rank: string }[] | undefined;
    if (!bury || bury.length !== 2) throw new GameError("Schowaj 2 karty w skat.");
    const hand = state.hands[uid];
    const buried: Card[] = [];
    for (const c of bury) buried.push(removeCard(hand, c.suit, c.rank));
    state.skat = buried;
    state.trump = trump;
    state.phase = "play";
    state.trick = { leader: uid, plays: [] };
    return { state, turnUid: uid, finished: false, response: { hand, phase: "play" } };
  }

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

  if (state.trick.plays.length < 3) {
    return { state, turnUid: nextPlayer(state, uid), finished: false, response: { hand } };
  }

  const winner = winnerOfTrick(state.trick.plays, state.trump, strength52);
  const pts = trickCardPoints(state.trick.plays);
  if (winner === state.declarerId) state.declarerPoints += pts;
  else state.defendersPoints += pts;

  const allEmpty = state.players.every((p) => state.hands[p.id].length === 0);
  if (!allEmpty) {
    state.trick = { leader: winner, plays: [] };
    return { state, turnUid: winner, finished: false, response: { hand } };
  }

  const declarerWon = state.declarerPoints >= 61;
  const winnerId = declarerWon ? state.declarerId! : state.players.find((p) => p.id !== state.declarerId)!.id;
  return { state, turnUid: null, finished: true, winnerId, response: { declarerWon, declarerPoints: state.declarerPoints } };
}