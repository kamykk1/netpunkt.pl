/**
 * Widok stanu gry per gracz — ukrywa cudze karty/płytki przed wysłaniem do klienta.
 */

const SECRET_GAME_TYPES = new Set(["literaki", "domino", "tysiac"]);

/** Karciane silniki z `hands` w stanie (jak Makao, 3-5-8, Pan). */
const CARD_HAND_GAME_TYPES = new Set([
  "makao",
  "game358",
  "pan",
  "duren",
  "kanasta",
  "kierki",
  "kierki_anulowane",
  "piki",
  "remik_gin",
  "skat",
  "bridge",
  "sznap66",
  "mahjong",
]);

export function gameStateNeedsRedaction(gameType: string): boolean {
  return SECRET_GAME_TYPES.has(gameType) || CARD_HAND_GAME_TYPES.has(gameType);
}

function rackCounts(racks: Record<string, unknown[]> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!racks) return out;
  for (const [id, tiles] of Object.entries(racks)) {
    out[id] = Array.isArray(tiles) ? tiles.length : 0;
  }
  return out;
}

function handCounts(hands: Record<string, unknown[]> | undefined): Record<string, number> {
  return rackCounts(hands);
}

export function redactGameStateForViewer(
  gameType: string,
  state: unknown,
  viewerId: string,
): unknown {
  if (!state || typeof state !== "object") return state;
  const s = state as Record<string, unknown>;

  if (gameType === "literaki") {
    const racks = s.racks as Record<string, unknown[]> | undefined;
    const myRack = racks?.[viewerId];
    const pending = s.pending as { by?: string; placements?: unknown; words?: string[]; score?: number } | undefined;
    return {
      ...s,
      racks: myRack != null ? { [viewerId]: myRack } : {},
      opponentRackCounts: rackCounts(racks),
      bag: Array.isArray(s.bag) ? { remaining: s.bag.length } : s.bag,
      pending: pending
        ? pending.by === viewerId
          ? pending
          : { by: pending.by, words: pending.words, score: pending.score, phase: "review" }
        : undefined,
    };
  }

  if (gameType === "domino") {
    const hands = s.hands as Record<string, unknown[]> | undefined;
    const myHand = hands?.[viewerId];
    return {
      ...s,
      hands: myHand != null ? { [viewerId]: myHand } : {},
      opponentHandCounts: handCounts(hands),
    };
  }

  if (gameType === "tysiac") {
    const hands = s.hands as Record<string, unknown[]> | undefined;
    const myHand = hands?.[viewerId];
    const highBidder = s.highBidder as string | null;
    const phase = s.phase as string;
    const showKitty = phase === "play" || (phase === "take" && highBidder === viewerId);
    return {
      ...s,
      hands: myHand != null ? { [viewerId]: myHand } : {},
      opponentHandCounts: handCounts(hands),
      kitty: showKitty ? s.kitty : Array.isArray(s.kitty) ? { hidden: s.kitty.length } : s.kitty,
    };
  }

  if (CARD_HAND_GAME_TYPES.has(gameType)) {
    return redactCardHandsState(s, viewerId);
  }

  return state;
}

function redactCardHandsState(s: Record<string, unknown>, viewerId: string) {
  const hands = s.hands as Record<string, unknown[]> | undefined;
  const myHand = hands?.[viewerId];
  const out: Record<string, unknown> = {
    ...s,
    hands: myHand != null ? { [viewerId]: myHand } : {},
    opponentHandCounts: handCounts(hands),
  };
  if (Array.isArray(s.stock)) out.stock = { remaining: s.stock.length };
  if (Array.isArray(s.talon)) out.talon = { hidden: s.talon.length };
  if (Array.isArray(s.deck)) out.deck = { remaining: s.deck.length };
  return out;
}