import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardGameJoin, deck52, removeCard, shuffle, strength52, type Card, type SeatPlayer, type Suit,
} from "./cards.ts";

const HEARTS = "h";
const TARGET_SCORE = 100;

export type KierkiState = {
  engine: "kierki";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  scores: Record<string, number>;
  phase: "pass" | "play";
  passDir: "left" | "right" | "across" | "hold";
  round: number;
  passed: Record<string, boolean>;
  pendingPass: Record<string, Card[]>;
  trick: { leader: string; plays: { player: string; card: Card }[] };
  heartsBroken: boolean;
};

export function kierkiJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 4);
}

function passDirection(round: number): KierkiState["passDir"] {
  const m = round % 4;
  if (m === 1) return "left";
  if (m === 2) return "right";
  if (m === 3) return "across";
  return "hold";
}

function targetSeat(seat: number, dir: KierkiState["passDir"], n: number): number {
  if (dir === "hold") return seat;
  if (dir === "left") return (seat + 1) % n;
  if (dir === "right") return (seat + n - 1) % n;
  return (seat + 2) % n;
}

export function initKierki(players: SeatPlayer[]): KierkiState {
  if (players.length !== 4) throw new GameError("Kierki wymagają 4 graczy.");
  const deck = shuffle(deck52());
  const hands: Record<string, Card[]> = {};
  let i = 0;
  for (const p of players) {
    hands[p.id] = deck.slice(i, i + 13);
    i += 13;
  }
  const scores: Record<string, number> = {};
  for (const p of players) scores[p.id] = 0;
  return {
    engine: "kierki",
    players,
    hands,
    scores,
    phase: passDirection(1) === "hold" ? "play" : "pass",
    passDir: passDirection(1),
    round: 1,
    passed: {},
    pendingPass: {},
    trick: { leader: players[0].id, plays: [] },
    heartsBroken: false,
  };
}

function trickWinner(trick: KierkiState["trick"], trump?: Suit): string {
  const lead = trick.plays[0].card.suit;
  let best = trick.plays[0];
  for (const p of trick.plays.slice(1)) {
    if (p.card.suit === lead && strength52(p.card) > strength52(best.card)) best = p;
  }
  return best.player;
}

function trickPoints(trick: KierkiState["trick"]): number {
  let pts = 0;
  for (const p of trick.plays) {
    if (p.card.suit === HEARTS) pts += 1;
    if (p.card.suit === "s" && p.card.rank === "Q") pts += 13;
  }
  return pts;
}

function nextPlayer(state: KierkiState, afterId: string): string {
  const order = state.players.map((p) => p.id);
  const idx = order.indexOf(afterId);
  return order[(idx + 1) % 4];
}

function expectedPlayer(state: KierkiState): string {
  if (state.trick.plays.length === 0) return state.trick.leader;
  return nextPlayer(state, state.trick.plays[state.trick.plays.length - 1].player);
}

export function kierkiMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as KierkiState;
  return { hand: st.hands[ctx.uid] ?? [] };
}

export function kierkiAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as KierkiState;
  const action = String(body.kierkiAction ?? "play");

  if (state.phase === "pass") {
    const cards = body.cards as { suit: string; rank: string }[] | undefined;
    if (!Array.isArray(cards) || cards.length !== 3) throw new GameError("Wybierz dokładnie 3 karty do przekazania.");
    if (state.passed[uid]) throw new GameError("Już przekazałeś karty.");
    const hand = state.hands[uid];
    const passCards: Card[] = [];
    for (const c of cards) passCards.push(removeCard(hand, c.suit, c.rank));
    state.pendingPass[uid] = passCards;
    state.passed[uid] = true;
    const allPassed = state.players.every((p) => state.passed[p.id]);
    if (!allPassed) {
      return { state, turnUid: uid, finished: false, response: { hand, waiting: true } };
    }
    for (const p of state.players) {
      const toSeat = targetSeat(p.seat, state.passDir, 4);
      const recipient = state.players.find((x) => x.seat === toSeat)!;
      const incoming = state.pendingPass[p.id];
      state.hands[recipient.id].push(...incoming);
    }
    state.phase = "play";
    state.passed = {};
    state.pendingPass = {};
    state.trick = { leader: state.players[0].id, plays: [] };
    return { state, turnUid: state.trick.leader, finished: false, response: { hand: state.hands[uid] } };
  }

  if (action !== "play") throw new GameError("Nieznana akcja.");
  if (expectedPlayer(state) !== uid) throw new GameError("Nie twoja kolej.");

  const suit = String(body.suit ?? "");
  const rank = String(body.rank ?? "");
  const hand = state.hands[uid];
  const card = removeCard(hand, suit, rank);
  const leadSuit = state.trick.plays[0]?.card.suit;

  if (state.trick.plays.length === 0) {
    if (card.suit === HEARTS && !state.heartsBroken) {
      const onlyHearts = hand.every((c) => c.suit === HEARTS) || hand.length === 0;
      if (!onlyHearts) {
        hand.push(card);
        throw new GameError("Nie możesz wyjść kierem, dopóki nie „pękły”.");
      }
    }
    if (state.round === 1 && card.suit === "s" && card.rank === "Q") {
      const hasOther = hand.some((c) => !(c.suit === "s" && c.rank === "Q"));
      if (hasOther) {
        hand.push(card);
        throw new GameError("W pierwszej lewie nie można wyjść pikową damą, jeśli masz inne karty.");
      }
    }
  } else {
    const hasLead = hand.some((c) => c.suit === leadSuit);
    if (hasLead && card.suit !== leadSuit) {
      hand.push(card);
      throw new GameError("Musisz dołożyć do koloru.");
    }
  }

  if (card.suit === HEARTS) state.heartsBroken = true;
  state.trick.plays.push({ player: uid, card });

  if (state.trick.plays.length < 4) {
    return { state, turnUid: nextPlayer(state, uid), finished: false, response: { hand } };
  }

  const winner = trickWinner(state.trick);
  const pts = trickPoints(state.trick);
  state.scores[winner] = (state.scores[winner] ?? 0) + pts;
  const allEmpty = state.players.every((p) => state.hands[p.id].length === 0);
  if (allEmpty) {
    const maxScore = Math.max(...Object.values(state.scores));
    if (maxScore >= TARGET_SCORE) {
      let winnerId: string | null = null;
      let best = Infinity;
      for (const [id, sc] of Object.entries(state.scores)) {
        if (sc < best) { best = sc; winnerId = id; }
      }
      return { state, turnUid: null, finished: true, winnerId, response: { hand } };
    }
    state.round += 1;
    state.passDir = passDirection(state.round);
    const deck = shuffle(deck52());
    let idx = 0;
    for (const p of state.players) {
      state.hands[p.id] = deck.slice(idx, idx + 13);
      idx += 13;
    }
    state.phase = state.passDir === "hold" ? "play" : "pass";
    state.trick = { leader: state.players[0].id, plays: [] };
    state.heartsBroken = false;
    state.passed = {};
    return { state, turnUid: state.players[0].id, finished: false, response: { hand: state.hands[uid] } };
  }

  state.trick = { leader: winner, plays: [] };
  return { state, turnUid: winner, finished: false, response: { hand } };
}