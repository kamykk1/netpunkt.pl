/**
 * Uproszczony pasjans Klondike (7 kolumn, talia 52 kart).
 * Karty: { id, suit: h|d|c|s, rank: 1..13 }
 */

const SUITS = ['h', 'd', 'c', 's'];

export function rankLabel(rank) {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export function isRed(suit) {
  return suit === 'h' || suit === 'd';
}

export function createDeck() {
  const deck = [];
  let id = 0;
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: id++, suit, rank, faceUp: false });
    }
  }
  return deck;
}

export function shuffleDeck(deck, rng = Math.random) {
  const a = deck.map((c) => ({ ...c }));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Rozdanie standardowe — tylko wierzchnie karty odkryte. */
export function dealKlondike(deck) {
  const stock = [...deck];
  const tableau = Array.from({ length: 7 }, () => []);
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = stock.shift();
      if (!card) break;
      card.faceUp = row === col;
      tableau[col].push(card);
    }
  }
  return {
    stock,
    waste: [],
    foundations: { h: 0, d: 0, c: 0, s: 0 },
    tableau,
    moves: 0,
  };
}

export function foundationTop(foundations, suit) {
  return foundations[suit] || 0;
}

export function canToFoundation(card, foundations) {
  if (!card?.faceUp) return false;
  const top = foundationTop(foundations, card.suit);
  return card.rank === top + 1;
}

export function canTableauOnTableau(src, destTop) {
  if (!src?.faceUp) return false;
  if (!destTop) return src.rank === 13;
  if (isRed(src.suit) === isRed(destTop.suit)) return false;
  return destTop.rank === src.rank + 1;
}

export function canWasteOnTableau(wasteCard, destTop) {
  if (!wasteCard) return false;
  return canTableauOnTableau({ ...wasteCard, faceUp: true }, destTop);
}

export function isWon(foundations) {
  return SUITS.every((s) => foundations[s] === 13);
}

export function countFoundationCards(foundations) {
  return SUITS.reduce((n, s) => n + (foundations[s] || 0), 0);
}

/** Losuj nową grę. */
export function newKlondikeGame() {
  return dealKlondike(shuffleDeck(createDeck()));
}

/** Dobierz kartę ze stosu na odpad. */
export function drawStock(state) {
  const next = cloneState(state);
  if (next.stock.length === 0) {
    if (next.waste.length === 0) return { ok: false, state };
    next.stock = next.waste.reverse().map((c) => ({ ...c, faceUp: false }));
    next.waste = [];
    return { ok: true, state: next };
  }
  const card = next.stock.pop();
  card.faceUp = true;
  next.waste.push(card);
  next.moves += 1;
  return { ok: true, state: next };
}

export function wasteTop(state) {
  return state.waste.length ? state.waste[state.waste.length - 1] : null;
}

export function tableauTop(state, col) {
  const pile = state.tableau[col];
  return pile?.length ? pile[pile.length - 1] : null;
}

export function moveWasteToFoundation(state) {
  const card = wasteTop(state);
  if (!card || !canToFoundation(card, state.foundations)) return { ok: false, state };
  const next = cloneState(state);
  next.waste.pop();
  next.foundations[card.suit] = card.rank;
  next.moves += 1;
  return { ok: true, state: next };
}

export function moveTableauToFoundation(state, col) {
  const card = tableauTop(state, col);
  if (!card || !canToFoundation(card, state.foundations)) return { ok: false, state };
  const next = cloneState(state);
  next.tableau[col].pop();
  flipNewTop(next, col);
  next.foundations[card.suit] = card.rank;
  next.moves += 1;
  return { ok: true, state: next };
}

export function moveWasteToTableau(state, toCol) {
  const card = wasteTop(state);
  const dest = tableauTop(state, toCol);
  if (!canWasteOnTableau(card, dest)) return { ok: false, state };
  const next = cloneState(state);
  const moved = next.waste.pop();
  next.tableau[toCol].push(moved);
  next.moves += 1;
  return { ok: true, state: next };
}

export function moveTableauToTableau(state, fromCol, toCol) {
  if (fromCol === toCol) return { ok: false, state };
  const src = tableauTop(state, fromCol);
  const dest = tableauTop(state, toCol);
  if (!canTableauOnTableau(src, dest)) return { ok: false, state };
  const next = cloneState(state);
  const moved = next.tableau[fromCol].pop();
  next.tableau[toCol].push(moved);
  flipNewTop(next, fromCol);
  next.moves += 1;
  return { ok: true, state: next };
}

function flipNewTop(state, col) {
  const pile = state.tableau[col];
  if (pile.length && !pile[pile.length - 1].faceUp) {
    pile[pile.length - 1] = { ...pile[pile.length - 1], faceUp: true };
  }
}

function cloneState(state) {
  return {
    stock: state.stock.map((c) => ({ ...c })),
    waste: state.waste.map((c) => ({ ...c })),
    foundations: { ...state.foundations },
    tableau: state.tableau.map((col) => col.map((c) => ({ ...c }))),
    moves: state.moves,
  };
}