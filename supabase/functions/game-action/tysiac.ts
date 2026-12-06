import { GameError, toInt, type Ctx, type Outcome } from "./types.ts";

const TARGET_TOTAL = 1000;
const MIN_BID = 100;
const SUITS = ["h", "d", "c", "s"] as const;
const RANKS = ["9", "10", "J", "Q", "K", "A"] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];
export type Card = { suit: Suit; rank: Rank };

export type TysiacPlayer = { id: string; name: string; seat: number };

export type TysiacState = {
  players: TysiacPlayer[];
  hands: Record<string, Card[]>;
  /** Trzy karty w kicies — ostatnia decyduje o atucie. */
  kitty: Card[];
  trump: Card;
  trumpSuit: Suit;
  phase: "bidding" | "take" | "play";
  dealerSeat: number;
  highBid: number;
  highBidder: string | null;
  biddingOut: string[];
  trick: { leader: string; plays: { player: string; card: Card }[] };
  trickPoints: Record<string, number>;
  totalScores: Record<string, number>;
  contract: number | null;
};

const CARD_VALUE: Record<Rank, number> = {
  "9": 0,
  "J": 2,
  "Q": 3,
  "K": 4,
  "10": 10,
  "A": 11,
};

const RANK_STRENGTH: Record<Rank, number> = {
  "9": 0,
  "J": 1,
  "Q": 2,
  "K": 3,
  "10": 4,
  "A": 5,
};

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fullDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ suit, rank });
  }
  return deck;
}

function playerBySeat(players: TysiacPlayer[], seat: number): TysiacPlayer {
  const p = players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy stan gry.");
  return p;
}

function nextSeat(seat: number): number {
  return (seat + 1) % 3;
}

function firstBidderSeat(dealerSeat: number): number {
  return nextSeat(dealerSeat);
}

/** Kolejność mówiących w licytacji, zaczynając od podanego miejsca. */
function biddingOrder(state: TysiacState, startSeat: number): TysiacPlayer[] {
  const out: TysiacPlayer[] = [];
  for (let i = 0; i < 3; i++) {
    const p = playerBySeat(state.players, (startSeat + i) % 3);
    if (!state.biddingOut.includes(p.id)) out.push(p);
  }
  return out;
}

function nextBidder(state: TysiacState, afterUid: string): string | null {
  const me = state.players.find((p) => p.id === afterUid);
  const start = me ? nextSeat(me.seat) : firstBidderSeat(state.dealerSeat);
  const order = biddingOrder(state, start);
  return order[0]?.id ?? null;
}

export function tysiacJoin(
  state: { players?: TysiacPlayer[]; totalScores?: Record<string, number> },
  player: { id: string; name: string },
): { players: TysiacPlayer[]; totalScores: Record<string, number> } {
  const players: TysiacPlayer[] = [...(state.players ?? [])];
  if (players.length >= 3) throw new GameError("Pokój jest już pełny.");
  const seat = players.length;
  players.push({ id: player.id, name: player.name, seat });
  const totalScores = { ...(state.totalScores ?? {}) };
  if (totalScores[player.id] === undefined) totalScores[player.id] = 0;
  return { players, totalScores };
}

function dealRound(players: TysiacPlayer[], dealerSeat: number, totals: Record<string, number>): TysiacState {
  const deck = shuffle(fullDeck());
  const hands: Record<string, Card[]> = {};
  let idx = 0;
  for (const p of players) {
    hands[p.id] = deck.slice(idx, idx + 7);
    idx += 7;
  }
  const kitty = deck.slice(idx, idx + 3);
  const trump = kitty[kitty.length - 1];
  const trumpSuit = trump.suit;
  const first = playerBySeat(players, firstBidderSeat(dealerSeat));

  const trickPoints: Record<string, number> = {};
  players.forEach((p) => { trickPoints[p.id] = 0; });

  return {
    players,
    hands,
    kitty,
    trump,
    trumpSuit,
    phase: "bidding",
    dealerSeat,
    highBid: 0,
    highBidder: null,
    biddingOut: [],
    trick: { leader: first.id, plays: [] },
    trickPoints,
    totalScores: { ...totals },
    contract: null,
  };
}

export function initTysiac(players: TysiacPlayer[]): TysiacState {
  if (players.length !== 3) throw new GameError("Tysiąc wymaga trzech graczy.");
  const totals: Record<string, number> = {};
  players.forEach((p) => { totals[p.id] = 0; });
  return dealRound(players, 0, totals);
}

function biddingFinished(state: TysiacState): boolean {
  if (!state.highBidder) return false;
  const stillIn = state.players.filter((p) => !state.biddingOut.includes(p.id));
  return stillIn.length === 1;
}

function redeadOrContinue(
  state: TysiacState,
  nextState: TysiacState,
): Outcome {
  if (!nextState.highBidder && nextState.biddingOut.length >= 3) {
    const dealerSeat = nextSeat(state.dealerSeat);
    const fresh = dealRound(state.players, dealerSeat, state.totalScores);
    const first = playerBySeat(fresh.players, firstBidderSeat(fresh.dealerSeat));
    return { state: fresh, turnUid: first.id, response: { redealt: true } };
  }
  if (biddingFinished(nextState)) {
    const done: TysiacState = { ...nextState, phase: "take", contract: nextState.highBid };
    return { state: done, turnUid: done.highBidder, response: { biddingEnded: true } };
  }
  return { state: nextState, turnUid: null };
}

export function tysiacBid(ctx: Ctx): Outcome {
  const { uid, room, state: raw, body } = ctx;
  const state = raw as TysiacState;
  if (state.phase !== "bidding") throw new GameError("Teraz nie trwa licytacja.");
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  if (state.biddingOut.includes(uid)) throw new GameError("Już spasowałeś w tej licytacji.");
  if (!state.players.some((p) => p.id === uid)) throw new GameError("Nie jesteś uczestnikiem tej gry.");

  const pass = body.pass === true;
  if (pass) {
    const next: TysiacState = { ...state, biddingOut: [...state.biddingOut, uid] };
    const out = redeadOrContinue(state, next);
    if (out.turnUid !== null) return out;
    const turnUid = nextBidder(next, uid);
    if (!turnUid) return out;
    return { state: next, turnUid };
  }

  const amount = toInt(body.amount, MIN_BID, 500, "Nieprawidłowa stawka.");
  if (amount <= state.highBid) throw new GameError("Stawka musi być wyższa od bieżącej.");

  const next: TysiacState = {
    ...state,
    highBid: amount,
    highBidder: uid,
  };

  const othersStillBidding = next.players.filter(
    (p) => p.id !== uid && !next.biddingOut.includes(p.id),
  );
  if (othersStillBidding.length === 0) {
    const done: TysiacState = { ...next, phase: "take", contract: next.highBid };
    return { state: done, turnUid: uid, response: { biddingEnded: true } };
  }

  const turnUid = nextBidder(next, uid);
  if (!turnUid) throw new GameError("Nieprawidłowy stan licytacji.");
  return { state: next, turnUid };
}

export function tysiacTake(ctx: Ctx): Outcome {
  const { uid, state: raw, body } = ctx;
  const state = raw as TysiacState;
  if (state.phase !== "take") throw new GameError("Teraz nie pobierasz kart.");
  if (uid !== state.highBidder) throw new GameError("Tylko licytant bierze kittę.");

  const discardRaw = body.discard as unknown;
  if (!Array.isArray(discardRaw) || discardRaw.length !== 3) {
    throw new GameError("Wybierz dokładnie 3 karty do złożenia.");
  }
  const discardIdx = discardRaw.map((v, i) =>
    toInt(v, 0, 20, `Nieprawidłowa karta (${i + 1}).`)
  );

  const hand = [...state.hands[uid], ...state.kitty];
  const seen = new Set<number>();
  for (const i of discardIdx) {
    if (seen.has(i)) throw new GameError("Nie można złożyć tej samej karty dwa razy.");
    seen.add(i);
    if (i >= hand.length) throw new GameError("Nieprawidłowa karta.");
  }

  const newHand = hand.filter((_, i) => !seen.has(i));
  if (newHand.length !== 7) throw new GameError("Po złożeniu musisz mieć 7 kart.");

  const hands = { ...state.hands, [uid]: newHand };
  return {
    state: {
      ...state,
      hands,
      kitty: [],
      phase: "play",
      trick: { leader: uid, plays: [] },
    },
    turnUid: uid,
    response: { playStarted: true },
  };
}

function handHasSuit(hand: Card[], suit: Suit): boolean {
  return hand.some((c) => c.suit === suit);
}

function winsTrick(trick: { plays: { player: string; card: Card }[] }, trumpSuit: Suit): string {
  const leadSuit = trick.plays[0].card.suit;
  let best = trick.plays[0];
  for (const play of trick.plays.slice(1)) {
    const c = play.card;
    const b = best.card;
    const cTrump = c.suit === trumpSuit;
    const bTrump = b.suit === trumpSuit;
    if (cTrump && !bTrump) { best = play; continue; }
    if (!cTrump && bTrump) continue;
    if (cTrump && bTrump) {
      if (RANK_STRENGTH[c.rank] > RANK_STRENGTH[b.rank]) best = play;
      continue;
    }
    if (c.suit !== leadSuit) continue;
    if (b.suit !== leadSuit) { best = play; continue; }
    if (RANK_STRENGTH[c.rank] > RANK_STRENGTH[b.rank]) best = play;
  }
  return best.player;
}

function trickValue(plays: { card: Card }[]): number {
  return plays.reduce((s, p) => s + CARD_VALUE[p.card.rank], 0);
}

function playOrder(players: TysiacPlayer[], leaderId: string): string[] {
  const leader = players.find((p) => p.id === leaderId);
  if (!leader) throw new GameError("Nieprawidłowy stan gry.");
  return [0, 1, 2].map((i) => playerBySeat(players, (leader.seat + i) % 3).id);
}

function applyRoundScores(state: TysiacState): { totals: Record<string, number>; winnerId: string | null } {
  const totals = { ...state.totalScores };
  const bidder = state.highBidder as string;
  const bid = state.contract ?? MIN_BID;

  for (const p of state.players) {
    if (p.id === bidder) continue;
    totals[p.id] = (totals[p.id] ?? 0) + state.trickPoints[p.id];
  }

  const bidderPoints = state.trickPoints[bidder];
  if (bidderPoints >= bid) {
    totals[bidder] = (totals[bidder] ?? 0) + bidderPoints;
  } else {
    totals[bidder] = (totals[bidder] ?? 0) - bid;
  }

  const winner = state.players.find((p) => (totals[p.id] ?? 0) >= TARGET_TOTAL);
  return { totals, winnerId: winner?.id ?? null };
}

export function tysiacMove(ctx: Ctx): Outcome {
  const { uid, room, state: raw, body } = ctx;
  const state = raw as TysiacState;
  if (state.phase !== "play") throw new GameError("Teraz nie składasz karty do lewy.");
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");

  const rank = String(body.rank ?? "") as Rank;
  const suit = String(body.suit ?? "") as Suit;
  if (!RANKS.includes(rank) || !SUITS.includes(suit)) throw new GameError("Nieprawidłowa karta.");

  const trick = state.trick;
  const order = playOrder(state.players, trick.leader);
  const expected = order[trick.plays.length];
  if (expected !== uid) throw new GameError("Nie twoja kolej.");

  const hand = [...state.hands[uid]];
  const idx = hand.findIndex((c) => c.rank === rank && c.suit === suit);
  if (idx < 0) throw new GameError("Nie masz tej karty.");

  if (trick.plays.length > 0) {
    const leadSuit = trick.plays[0].card.suit;
    const card = hand[idx];
    if (handHasSuit(hand, leadSuit) && card.suit !== leadSuit) {
      throw new GameError("Musisz dołożyć w kolor.");
    }
  }

  hand.splice(idx, 1);
  const plays = [...trick.plays, { player: uid, card: { suit, rank } }];
  const hands = { ...state.hands, [uid]: hand };

  if (plays.length < 3) {
    return {
      state: { ...state, hands, trick: { ...trick, plays } },
      turnUid: order[plays.length],
    };
  }

  const trickWinner = winsTrick({ plays }, state.trumpSuit);
  const points = trickValue(plays);
  const trickPoints = { ...state.trickPoints, [trickWinner]: state.trickPoints[trickWinner] + points };

  const allEmpty = state.players.every((p) => hands[p.id].length === 0);
  if (!allEmpty) {
    return {
      state: {
        ...state,
        hands,
        trickPoints,
        trick: { leader: trickWinner, plays: [] },
      },
      turnUid: trickWinner,
      response: { trickWinner, trickPoints: points },
    };
  }

  const roundState: TysiacState = { ...state, hands, trickPoints };
  const { totals, winnerId } = applyRoundScores(roundState);

  if (winnerId) {
    return {
      state: { ...roundState, totalScores: totals },
      turnUid: null,
      finished: true,
      winnerId,
      response: { roundEnded: true, totals },
    };
  }

  const dealerSeat = nextSeat(state.dealerSeat);
  const fresh = dealRound(state.players, dealerSeat, totals);
  const first = playerBySeat(fresh.players, firstBidderSeat(fresh.dealerSeat));
  return {
    state: fresh,
    turnUid: first.id,
    response: { roundEnded: true, totals },
  };
}