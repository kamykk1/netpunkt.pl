import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardGameJoin, deck104, removeCard, shuffle, type Card, type SeatPlayer,
} from "./cards.ts";

const TARGET = 1500;

export type Meld = { rank: string; count: number };

export type KanastaState = {
  engine: "kanasta";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  teams: Record<string, 0 | 1>;
  stock: Card[];
  discardTop: Card | null;
  teamMelds: [Meld[], Meld[]];
  teamScores: [number, number];
  currentSeat: number;
  /** Czy gracz dobrał kartę w tej turze (przed złożeniem). */
  turnDrawn: boolean;
};

const MELD_VALUE: Record<string, number> = {
  "J": 50, "Joker": 50, "2": 20, "A": 20, "K": 10, "Q": 10, "10": 10, "9": 10, "8": 10,
  "7": 5, "6": 5, "5": 5, "4": 5, "3": 5,
};

export function kanastaJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 4);
}

function teamOf(state: KanastaState, uid: string): 0 | 1 {
  return state.teams[uid] ?? 0;
}

function meldPoints(rank: string, count: number): number {
  const v = MELD_VALUE[rank] ?? 5;
  let base = v * count;
  if (count >= 7) base += 500;
  else if (count >= 5) base += 100;
  return base;
}

export function initKanasta(players: SeatPlayer[]): KanastaState {
  if (players.length !== 4) throw new GameError("Kanasta wymaga 4 graczy.");
  const stock = shuffle(deck104());
  const hands: Record<string, Card[]> = {};
  for (const p of players) hands[p.id] = stock.splice(0, 11);
  const discardTop = stock.shift() ?? null;
  const teams: Record<string, 0 | 1> = {};
  for (const p of players) teams[p.id] = (p.seat % 2) as 0 | 1;
  return {
    engine: "kanasta",
    players,
    hands,
    teams,
    stock,
    discardTop,
    teamMelds: [[], []],
    teamScores: [0, 0],
    currentSeat: 0,
    turnDrawn: false,
  };
}

function seatPlayer(state: KanastaState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

export function kanastaMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as KanastaState;
  return { hand: st.hands[ctx.uid] ?? [], team: teamOf(st, ctx.uid) };
}

export function kanastaAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as KanastaState;
  const cur = seatPlayer(state, state.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");
  const action = String(body.kanastaAction ?? "discard");
  const hand = state.hands[uid];
  const team = teamOf(state, uid);

  if (action === "draw_stock") {
    if (state.turnDrawn) throw new GameError("Już dobrałeś kartę w tej turze.");
    if (state.stock.length === 0) throw new GameError("Brak kart w talii.");
    hand.push(state.stock.shift()!);
    state.turnDrawn = true;
    return { state, turnUid: uid, finished: false, response: { hand, drew: true } };
  }

  if (action === "meld") {
    const rank = String(body.rank ?? "");
    const cards = body.cards as { suit: string; rank: string }[] | undefined;
    if (!rank || !cards || cards.length < 3) throw new GameError("Meld minimum 3 karty tej samej rangi.");
    for (const c of cards) {
      const found = hand.find((h) => h.rank === c.rank && h.suit === c.suit);
      if (!found || found.rank !== rank) {
        throw new GameError("Nieprawidłowy meld.");
      }
    }
    for (const c of cards) removeCard(hand, c.suit, c.rank);
    const melds = state.teamMelds[team];
    let meld = melds.find((m) => m.rank === rank);
    if (!meld) { meld = { rank, count: 0 }; melds.push(meld); }
    meld.count += cards.length;
    state.teamScores[team] += meldPoints(rank, meld.count);
    if (hand.length === 0) {
      return { state, turnUid: null, finished: true, winnerId: uid, response: { hand } };
    }
    return { state, turnUid: uid, finished: false, response: { hand } };
  }

  if (action === "discard") {
    if (!state.turnDrawn) throw new GameError("Najpierw dobierz kartę z talii.");
    const suit = String(body.suit ?? "");
    const rank = String(body.rank ?? "");
    const card = removeCard(hand, suit, rank);
    state.discardTop = card;
    if (hand.length === 0) {
      return { state, turnUid: null, finished: true, winnerId: uid, response: { hand } };
    }
    if (state.teamScores[team] >= TARGET) {
      return { state, turnUid: null, finished: true, winnerId: uid, response: { hand } };
    }
    state.currentSeat = (state.currentSeat + 1) % 4;
    state.turnDrawn = false;
    const next = seatPlayer(state, state.currentSeat);
    return { state, turnUid: next.id, finished: false, response: { hand } };
  }

  throw new GameError("Nieznana akcja.");
}