import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

export type Card = { id: number; suit: "h" | "d" | "c" | "s"; rank: number; faceUp: boolean };
export type Board = {
  stock: Card[];
  waste: Card[];
  foundations: Record<string, number>;
  tableau: Card[][];
  moves: number;
};

export type PasjansWyscigowyState = {
  engine: "pasjans_wyscigowy";
  players: SeatPlayer[];
  boards: Record<string, Board>;
};

const SUITS = ["h", "d", "c", "s"];

function isRed(s: string) {
  return s === "h" || s === "d";
}

function createDeck(): Card[] {
  const deck: Card[] = [];
  let id = 0;
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: id++, suit: suit as Card["suit"], rank, faceUp: false });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function dealBoard(): Board {
  const stock = createDeck();
  const tableau: Card[][] = Array.from({ length: 7 }, () => []);
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = stock.shift();
      if (!card) break;
      card.faceUp = row === col;
      tableau[col].push(card);
    }
  }
  return { stock, waste: [], foundations: { h: 0, d: 0, c: 0, s: 0 }, tableau, moves: 0 };
}

function cloneBoard(b: Board): Board {
  return {
    stock: b.stock.map((c) => ({ ...c })),
    waste: b.waste.map((c) => ({ ...c })),
    foundations: { ...b.foundations },
    tableau: b.tableau.map((col) => col.map((c) => ({ ...c }))),
    moves: b.moves,
  };
}

function wasteTop(b: Board) {
  return b.waste.length ? b.waste[b.waste.length - 1] : null;
}

function tableauTop(b: Board, col: number) {
  const pile = b.tableau[col];
  return pile?.length ? pile[pile.length - 1] : null;
}

function flipTop(b: Board, col: number) {
  const pile = b.tableau[col];
  if (pile.length && !pile[pile.length - 1].faceUp) {
    pile[pile.length - 1] = { ...pile[pile.length - 1], faceUp: true };
  }
}

function canFoundation(card: Card, f: Record<string, number>) {
  return card.faceUp && card.rank === (f[card.suit] || 0) + 1;
}

function canOnTableau(src: Card, dest: Card | null) {
  if (!src.faceUp) return false;
  if (!dest) return src.rank === 13;
  if (isRed(src.suit) === isRed(dest.suit)) return false;
  return dest.rank === src.rank + 1;
}

function boardWon(b: Board) {
  return SUITS.every((s) => b.foundations[s] === 13);
}

function foundationCount(b: Board) {
  return SUITS.reduce((n, s) => n + (b.foundations[s] || 0), 0);
}

export function pasjansWyscigowyJoin(
  state: { players?: SeatPlayer[] },
  player: { id: string; name: string },
) {
  return cardGameJoin(state, player, 4);
}

export function initPasjansWyscigowy(players: SeatPlayer[]): PasjansWyscigowyState {
  if (players.length < 2) throw new GameError("Pasjans wyścigowy: min. 2 graczy.");
  const boards: Record<string, Board> = {};
  for (const p of players) boards[p.id] = dealBoard();
  return { engine: "pasjans_wyscigowy", players, boards };
}

function applyMove(board: Board, move: string, fromCol: number, toCol: number): Board {
  const b = cloneBoard(board);
  if (move === "stock") {
    if (b.stock.length === 0) {
      if (b.waste.length === 0) throw new GameError("Brak kart w talii.");
      b.stock = b.waste.reverse().map((c) => ({ ...c, faceUp: false }));
      b.waste = [];
    } else {
      const c = b.stock.pop()!;
      c.faceUp = true;
      b.waste.push(c);
    }
    b.moves += 1;
    return b;
  }
  if (move === "waste_foundation") {
    const card = wasteTop(b);
    if (!card || !canFoundation(card, b.foundations)) throw new GameError("Nie można położyć karty na stos.");
    b.waste.pop();
    b.foundations[card.suit] = card.rank;
    b.moves += 1;
    return b;
  }
  if (move === "tableau_foundation") {
    const card = tableauTop(b, fromCol);
    if (!card || !canFoundation(card, b.foundations)) throw new GameError("Nie można przenieść na stos.");
    b.tableau[fromCol].pop();
    flipTop(b, fromCol);
    b.foundations[card.suit] = card.rank;
    b.moves += 1;
    return b;
  }
  if (move === "waste_tableau") {
    const card = wasteTop(b);
    const dest = tableauTop(b, toCol);
    if (!canOnTableau({ ...card!, faceUp: true }, dest)) throw new GameError("Nieprawidłowy ruch z odpadu.");
    b.waste.pop();
    b.tableau[toCol].push(card!);
    b.moves += 1;
    return b;
  }
  if (move === "tableau_tableau") {
    const src = tableauTop(b, fromCol);
    const dest = tableauTop(b, toCol);
    if (!canOnTableau(src!, dest)) throw new GameError("Nieprawidłowy ruch na kolumnę.");
    const moved = b.tableau[fromCol].pop()!;
    b.tableau[toCol].push(moved);
    flipTop(b, fromCol);
    b.moves += 1;
    return b;
  }
  throw new GameError("Nieznany ruch pasjansa.");
}

export function pasjansWyscigowyMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as PasjansWyscigowyState;
  const board = st.boards[ctx.uid];
  if (!board) throw new GameError("Brak planszy.");
  const progress = st.players.map((p) => {
    const pb = st.boards[p.id];
    return {
      id: p.id,
      name: p.name,
      cards: pb ? foundationCount(pb) : 0,
      moves: pb?.moves ?? 0,
      done: pb ? boardWon(pb) : false,
    };
  });
  return { board, progress, target: 52 };
}

export function pasjansWyscigowyAction(ctx: Ctx): Outcome {
  const st = structuredClone(ctx.state) as unknown as PasjansWyscigowyState;
  const move = String(ctx.body.pasjansAction ?? "");
  const fromCol = Number(ctx.body.fromCol ?? -1);
  const toCol = Number(ctx.body.toCol ?? -1);
  if (!st.boards[ctx.uid]) throw new GameError("Brak planszy gracza.");
  st.boards[ctx.uid] = applyMove(st.boards[ctx.uid], move, fromCol, toCol);
  if (boardWon(st.boards[ctx.uid])) {
    return { state: st, turnUid: null, finished: true, winnerId: ctx.uid, response: { won: true } };
  }
  return { state: st, turnUid: null, finished: false, response: { ok: true } };
}