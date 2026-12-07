import { GameError } from "./types.ts";

export const SUITS = ["h", "d", "c", "s"] as const;
export type Suit = (typeof SUITS)[number];
export type Card = { suit: Suit; rank: string };

const RANK_36 = ["6", "7", "8", "9", "10", "J", "Q", "K", "A"] as const;
const RANK_52 = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"] as const;
const RANK_32 = ["7", "8", "9", "10", "J", "Q", "K", "A"] as const;

const STRENGTH_36: Record<string, number> = {
  "6": 0, "7": 1, "8": 2, "9": 3, "10": 4, J: 5, Q: 6, K: 7, A: 8,
};
const STRENGTH_52: Record<string, number> = {
  "2": 0, "3": 1, "4": 2, "5": 3, "6": 4, "7": 5, "8": 6, "9": 7, "10": 8,
  J: 9, Q: 10, K: 11, A: 12,
};

export type SeatPlayer = { id: string; name: string; seat: number };

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deck36(): Card[] {
  const d: Card[] = [];
  for (const suit of SUITS) for (const rank of RANK_36) d.push({ suit, rank });
  return d;
}

export function deck52(): Card[] {
  const d: Card[] = [];
  for (const suit of SUITS) for (const rank of RANK_52) d.push({ suit, rank });
  return d;
}

/** Talia skatowa — 32 karty (7–as). */
export function deck32(): Card[] {
  const d: Card[] = [];
  for (const suit of SUITS) for (const rank of RANK_32) d.push({ suit, rank });
  return d;
}

/** Dwie talie — kanasta. */
export function deck104(): Card[] {
  const one = deck52();
  return [...one, ...one.map((c) => ({ ...c }))];
}

export function winnerOfTrick(
  plays: { player: string; card: Card }[],
  trump: Suit | null,
  strength: (c: Card) => number = strength52,
): string {
  const lead = plays[0].card.suit;
  let best = plays[0];
  for (const p of plays.slice(1)) {
    const card = p.card;
    const bestCard = best.card;
    const cardTrump = trump && card.suit === trump;
    const bestTrump = trump && bestCard.suit === trump;
    if (cardTrump && !bestTrump) { best = p; continue; }
    if (!cardTrump && bestTrump) continue;
    if (cardTrump && bestTrump && strength(card) > strength(bestCard)) { best = p; continue; }
    if (!cardTrump && !bestTrump && card.suit === lead && bestCard.suit !== lead) { best = p; continue; }
    if (card.suit === lead && bestCard.suit === lead && strength(card) > strength(bestCard)) best = p;
  }
  return best.player;
}

export function cardEq(a: Card, b: Card) {
  return a.suit === b.suit && a.rank === b.rank;
}

export function cardKey(c: Card) {
  return `${c.rank}${c.suit}`;
}

export function strength36(c: Card) {
  return STRENGTH_36[c.rank] ?? 0;
}

export function strength52(c: Card) {
  return STRENGTH_52[c.rank] ?? 0;
}

/** Czy bica obrona bije kartę ataku (talia 36, durak). */
export function beatsDurak(def: Card, atk: Card, trump: Suit): boolean {
  if (def.suit === atk.suit) return strength36(def) > strength36(atk);
  if (def.suit === trump && atk.suit !== trump) return true;
  if (def.suit === trump && atk.suit === trump) return strength36(def) > strength36(atk);
  return false;
}

export function cardGameJoin(
  state: { players?: SeatPlayer[] },
  player: { id: string; name: string },
  maxPlayers: number,
): { players: SeatPlayer[] } {
  const players: SeatPlayer[] = [...(state.players ?? [])];
  if (players.length >= maxPlayers) throw new GameError("Pokój jest już pełny.");
  if (players.some((p) => p.id === player.id)) throw new GameError("Już jesteś w pokoju.");
  players.push({ id: player.id, name: player.name, seat: players.length });
  return { players };
}

export function playerBySeat(players: SeatPlayer[], seat: number) {
  const p = players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

export function findCardIndex(hand: Card[], suit: string, rank: string) {
  return hand.findIndex((c) => c.suit === suit && c.rank === rank);
}

export function removeCard(hand: Card[], suit: string, rank: string): Card {
  const i = findCardIndex(hand, suit, rank);
  if (i < 0) throw new GameError("Nie masz tej karty.");
  return hand.splice(i, 1)[0];
}

export function drawToHand(hand: Card[], stock: Card[], n: number) {
  while (hand.length < n && stock.length > 0) hand.push(stock.shift()!);
}