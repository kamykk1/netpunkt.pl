import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardEq, cardGameJoin, deck52, removeCard, shuffle, type Card, type SeatPlayer,
} from "./cards.ts";

const TARGET = 100;
const RANK_ORDER = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export type RemikGinState = {
  engine: "remik_gin";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  stock: Card[];
  discard: Card[];
  scores: Record<string, number>;
  turnDrawn: boolean;
  currentSeat: number;
};

export function remikGinJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 2);
}

export function initRemikGin(p1: string, p2: string, names?: { p1?: string; p2?: string }): RemikGinState {
  const players: SeatPlayer[] = [
    { id: p1, name: names?.p1 ?? "Gracz 1", seat: 0 },
    { id: p2, name: names?.p2 ?? "Gracz 2", seat: 1 },
  ];
  const deck = shuffle(deck52());
  const hands: Record<string, Card[]> = { [p1]: deck.slice(0, 10), [p2]: deck.slice(10, 20) };
  const stock = deck.slice(20, 52);
  const discard: Card[] = [stock.shift()!];
  const scores: Record<string, number> = { [p1]: 0, [p2]: 0 };
  return {
    engine: "remik_gin",
    players,
    hands,
    stock,
    discard,
    scores,
    turnDrawn: false,
    currentSeat: 0,
  };
}

function seatPlayer(state: RemikGinState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

function deadwoodValue(c: Card): number {
  if (c.rank === "A") return 1;
  if (c.rank === "J" || c.rank === "Q" || c.rank === "K") return 10;
  return Number(c.rank) || 10;
}

function isSet(cards: Card[]): boolean {
  if (cards.length < 3) return false;
  return cards.every((c) => c.rank === cards[0].rank);
}

function isRun(cards: Card[]): boolean {
  if (cards.length < 3) return false;
  const suit = cards[0].suit;
  if (!cards.every((c) => c.suit === suit)) return false;
  const idx = cards.map((c) => RANK_ORDER.indexOf(c.rank)).sort((a, b) => a - b);
  for (let i = 1; i < idx.length; i++) {
    if (idx[i] !== idx[i - 1] + 1) return false;
  }
  return true;
}

function validateMelds(melds: Card[][], hand: Card[]): number {
  const used: Card[] = [];
  for (const m of melds) {
    if (!isSet(m) && !isRun(m)) throw new GameError("Nieprawidłowy meld.");
    for (const c of m) {
      const inHand = hand.find((h) => cardEq(h, c));
      if (!inHand) throw new GameError("Karta nie jest w ręce.");
      if (used.some((u) => cardEq(u, c))) throw new GameError("Karta użyta w dwóch meldach.");
      used.push(c);
    }
  }
  let dead = 0;
  for (const c of hand) {
    if (!used.some((u) => cardEq(u, c))) dead += deadwoodValue(c);
  }
  return dead;
}

function bestDeadwood(hand: Card[]): number {
  let best = hand.reduce((s, c) => s + deadwoodValue(c), 0);
  function search(remaining: Card[], melds: Card[][]) {
    if (remaining.length === 0) {
      best = 0;
      return;
    }
    const dw = remaining.reduce((s, c) => s + deadwoodValue(c), 0);
    if (dw < best) best = dw;
    const byRank: Record<string, Card[]> = {};
    for (const c of remaining) {
      byRank[c.rank] = byRank[c.rank] ?? [];
      byRank[c.rank].push(c);
    }
    for (const rank of Object.keys(byRank)) {
      const group = byRank[rank];
      if (group.length >= 3) {
        for (let size = 3; size <= group.length; size++) {
          const take = group.slice(0, size);
          const rest = remaining.filter((c) => !take.some((t) => cardEq(t, c)));
          search(rest, [...melds, take]);
        }
      }
    }
    for (const suit of ["h", "d", "c", "s"]) {
      const suited = remaining.filter((c) => c.suit === suit)
        .sort((a, b) => RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank));
      if (suited.length < 3) continue;
      for (let i = 0; i < suited.length; i++) {
        const run: Card[] = [suited[i]];
        for (let j = i + 1; j < suited.length; j++) {
          const prev = RANK_ORDER.indexOf(run[run.length - 1].rank);
          const cur = RANK_ORDER.indexOf(suited[j].rank);
          if (cur === prev + 1) run.push(suited[j]);
          else break;
          if (run.length >= 3) {
            const rest = remaining.filter((c) => !run.some((t) => cardEq(t, c)));
            search(rest, [...melds, [...run]]);
          }
        }
      }
    }
  }
  if (hand.length <= 12) search([...hand], []);
  return best;
}

function endRound(
  state: RemikGinState,
  knockerId: string,
  deadwoodKnocker: number,
  opponentId: string,
): Outcome {
  const oppHand = state.hands[opponentId];
  const deadOpp = bestDeadwood(oppHand);
  if (deadwoodKnocker === 0) {
    state.scores[knockerId] += deadOpp + 25;
  } else if (deadOpp <= deadwoodKnocker) {
    state.scores[opponentId] += (deadwoodKnocker - deadOpp) + 25;
  } else {
    state.scores[knockerId] += deadOpp - deadwoodKnocker;
  }

  let winnerId: string | null = null;
  for (const p of state.players) {
    if (state.scores[p.id] >= TARGET) winnerId = p.id;
  }

  if (winnerId) {
    return { state, turnUid: null, finished: true, winnerId };
  }

  const [p1, p2] = state.players;
  const fresh = initRemikGin(p1.id, p2.id, { p1: p1.name, p2: p2.name });
  fresh.scores = { ...state.scores };
  fresh.currentSeat = (state.currentSeat + 1) % 2;
  return {
    state: fresh,
    turnUid: seatPlayer(fresh, fresh.currentSeat).id,
    finished: false,
    response: { scores: fresh.scores, newDeal: true },
  };
}

export function remikGinMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as RemikGinState;
  return {
    hand: st.hands[ctx.uid] ?? [],
    discardTop: st.discard[st.discard.length - 1] ?? null,
    stockCount: st.stock.length,
    scores: st.scores,
  };
}

export function remikGinAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as RemikGinState;
  const cur = seatPlayer(state, state.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");
  const action = String(body.remikAction ?? "");
  const hand = state.hands[uid];
  const opp = state.players.find((p) => p.id !== uid)!;

  if (action === "draw_stock") {
    if (state.turnDrawn) throw new GameError("Już dobrałeś kartę.");
    if (state.stock.length === 0) throw new GameError("Brak kart w talii.");
    hand.push(state.stock.shift()!);
    state.turnDrawn = true;
    return { state, turnUid: uid, finished: false, response: { hand } };
  }

  if (action === "draw_discard") {
    if (state.turnDrawn) throw new GameError("Już dobrałeś kartę.");
    if (state.discard.length === 0) throw new GameError("Brak kart na stosie odrzuceń.");
    hand.push(state.discard.pop()!);
    state.turnDrawn = true;
    return { state, turnUid: uid, finished: false, response: { hand } };
  }

  if (action === "knock" || action === "gin") {
    if (!state.turnDrawn) throw new GameError("Najpierw dobierz kartę.");
    const meldsRaw = body.melds as { suit: string; rank: string }[][] | undefined;
    let dead: number;
    if (meldsRaw?.length) {
      const melds = meldsRaw.map((m) => m.map((c) => ({ suit: c.suit, rank: c.rank } as Card)));
      dead = validateMelds(melds, hand);
    } else {
      dead = bestDeadwood(hand);
    }
    if (action === "gin" && dead !== 0) throw new GameError("Gin wymaga 0 deadwood.");
    if (action === "knock" && dead > 10) throw new GameError("Knock do 10 deadwood lub mniej.");
    return endRound(state, uid, dead, opp.id);
  }

  if (action === "discard") {
    if (!state.turnDrawn) throw new GameError("Najpierw dobierz kartę.");
    const suit = String(body.suit ?? "");
    const rank = String(body.rank ?? "");
    const card = removeCard(hand, suit, rank);
    state.discard.push(card);
    state.turnDrawn = false;
    state.currentSeat = (state.currentSeat + 1) % 2;
    const next = seatPlayer(state, state.currentSeat);
    return { state, turnUid: next.id, finished: false, response: { hand } };
  }

  throw new GameError("Nieznana akcja.");
}