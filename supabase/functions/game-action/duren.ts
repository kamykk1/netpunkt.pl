import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";
import {
  beatsDurak, cardEq, cardGameJoin, deck36, drawToHand, removeCard, shuffle, type Card, type Suit,
} from "./cards.ts";

export type DurenState = {
  engine: "duren";
  hands: Record<string, Card[]>;
  stock: Card[];
  trump: Suit;
  trumpCard: Card;
  attackerId: string;
  defenderId: string;
  /** Pary [atak, obrona|null] na stole. */
  table: { attack: Card; defense: Card | null }[];
  phase: "attack" | "defend" | "throw";
};

export function durenJoin(state: { players?: { id: string; name: string; seat: number }[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 2);
}

function deal(p1: string, p2: string): DurenState {
  const deck = shuffle(deck36());
  const trumpCard = deck[deck.length - 1];
  const trump = trumpCard.suit;
  const stock = deck.slice(0, -1);
  const hands: Record<string, Card[]> = { [p1]: [], [p2]: [] };
  for (let i = 0; i < 12; i++) {
    const pid = i % 2 === 0 ? p1 : p2;
    hands[pid].push(stock.shift()!);
  }
  return {
    engine: "duren",
    hands,
    stock,
    trump,
    trumpCard,
    attackerId: p1,
    defenderId: p2,
    table: [],
    phase: "attack",
  };
}

export function initDuren(p1: string, p2: string): DurenState {
  return deal(p1, p2);
}

function handSizePublic(state: DurenState): Record<string, number> {
  const o: Record<string, number> = {};
  for (const [id, h] of Object.entries(state.hands)) o[id] = h.length;
  return o;
}

function withCounts(state: DurenState): DurenState & { handCounts: Record<string, number> } {
  return { ...state, handCounts: handSizePublic(state) };
}

function refill(state: DurenState) {
  drawToHand(state.hands[state.attackerId], state.stock, 6);
  drawToHand(state.hands[state.defenderId], state.stock, 6);
}

function clearTableSwapRoles(state: DurenState) {
  state.table = [];
  const a = state.attackerId;
  state.attackerId = state.defenderId;
  state.defenderId = a;
  state.phase = "attack";
  refill(state);
}

function checkWin(state: DurenState, room: { player1_id: string; player2_id: string | null }): Outcome | null {
  const empty = (id: string) => state.hands[id].length === 0;
  const deckEmpty = state.stock.length === 0;
  if (!deckEmpty) return null;
  if (empty(state.attackerId) && empty(state.defenderId)) {
    return { state: withCounts(state), turnUid: null, finished: true, winnerId: null };
  }
  if (empty(state.defenderId) && state.hands[state.attackerId].length > 0) {
    return { state: withCounts(state), turnUid: null, finished: true, winnerId: state.attackerId };
  }
  if (empty(state.attackerId) && state.hands[state.defenderId].length > 0) {
    return { state: withCounts(state), turnUid: null, finished: true, winnerId: state.defenderId };
  }
  return null;
}

export function durenMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as DurenState;
  return { hand: st.hands[ctx.uid] ?? [] };
}

export function durenAction(ctx: Ctx): Outcome {
  const { room, uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as DurenState;
  const action = String(body.durenAction ?? body.sub ?? "");

  if (uid !== room.current_turn) throw new GameError("Nie twoja kolej.");

  if (action === "take") {
    if (uid !== state.defenderId) throw new GameError("Tylko obrońca może zabrać karty.");
    const all = state.table.flatMap((p) => (p.defense ? [p.attack, p.defense] : [p.attack]));
    state.hands[state.defenderId].push(...all);
    state.table = [];
    state.phase = "attack";
    refill(state);
    const win = checkWin(state, room);
    if (win) return { ...win, state: withCounts(state), response: { hand: state.hands[uid] } };
    return { state: withCounts(state), turnUid: state.attackerId, finished: false, response: { hand: state.hands[uid] } };
  }

  if (action === "done_throw") {
    if (uid !== state.attackerId) throw new GameError("Tylko atakujący kończy podkładanie.");
    if (!state.table.every((p) => p.defense)) throw new GameError("Nie wszystkie karty obronione.");
    clearTableSwapRoles(state);
    const win = checkWin(state, room);
    if (win) return { ...win, state: withCounts(state), response: { hand: state.hands[uid] } };
    return { state: withCounts(state), turnUid: state.attackerId, finished: false, response: { hand: state.hands[uid] } };
  }

  const suit = String(body.suit ?? "");
  const rank = String(body.rank ?? "");
  const hand = state.hands[uid];
  if (!hand) throw new GameError("Brak ręki.");

  if (action === "attack") {
    if (uid !== state.attackerId) throw new GameError("Tylko atakujący wychodzi kartą.");
    if (state.phase === "defend") throw new GameError("Obrońca musi odpowiedzieć lub zabrać.");
    const card = removeCard(hand, suit, rank);
    if (state.table.length === 0) {
      state.table.push({ attack: card, defense: null });
      state.phase = "defend";
      return {
        state: withCounts(state),
        turnUid: state.defenderId,
        finished: false,
        response: { hand },
      };
    }
    if (state.phase !== "throw") throw new GameError("Najpierw obrona bieżącej lewy.");
    const ranksOnTable = new Set(state.table.flatMap((p) => [p.attack.rank, ...(p.defense ? [p.defense.rank] : [])]));
    if (!ranksOnTable.has(card.rank)) throw new GameError("Można dokładać tylko rangę już leżącą na stole.");
    if (state.table.length >= 6 || hand.length === 0) throw new GameError("Nie można dokładać.");
    if (state.hands[state.defenderId].length < state.table.length + 1) {
      throw new GameError("Obrońca ma za mało kart — zakończ atak.");
    }
    state.table.push({ attack: card, defense: null });
    state.phase = "defend";
    return { state: withCounts(state), turnUid: state.defenderId, finished: false, response: { hand } };
  }

  if (action === "defend") {
    if (uid !== state.defenderId) throw new GameError("Tylko obrońca się broni.");
    const pairIdx = Number(body.tableIndex ?? state.table.findIndex((p) => !p.defense));
    if (pairIdx < 0 || !state.table[pairIdx] || state.table[pairIdx].defense) {
      throw new GameError("Wybierz kartę do obrony.");
    }
    const defCard = removeCard(hand, suit, rank);
    const atk = state.table[pairIdx].attack;
    if (!beatsDurak(defCard, atk, state.trump)) {
      hand.push(defCard);
      throw new GameError("Ta karta nie bije ataku.");
    }
    state.table[pairIdx].defense = defCard;
    const allDefended = state.table.every((p) => p.defense);
    if (allDefended) {
      state.phase = "throw";
      return { state: withCounts(state), turnUid: state.attackerId, finished: false, response: { hand } };
    }
    return { state: withCounts(state), turnUid: state.defenderId, finished: false, response: { hand } };
  }

  throw new GameError("Nieznana akcja w duren.");
}