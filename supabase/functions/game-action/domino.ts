import { GameError, otherPlayer, toInt, type Ctx, type Outcome } from "./types.ts";

/** Kafelek domina [mniejsza, większa] w zestawie double-six. */
export type DominoTile = [number, number];

const WINNING_SCORE = 100;
const HAND_SIZE = 7;

export type DominoState = {
  hands: Record<string, DominoTile[]>;
  boneyard: DominoTile[];
  /** Liczba oczek na otwartym lewym końcu łańcucha (null = pusta plansza). */
  left: number | null;
  right: number | null;
  scores: Record<string, number>;
  /** Kolejne passy przy zablokowanej grze. */
  consecutivePasses: number;
  /** Kto zaczyna bieżącą turę rozdaną. */
  roundStarter: string;
};

function fullSet(): DominoTile[] {
  const tiles: DominoTile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) tiles.push([a, b]);
  }
  return tiles;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pipSum(tile: DominoTile): number {
  return tile[0] + tile[1];
}

function handPipTotal(hand: DominoTile[]): number {
  return hand.reduce((s, t) => s + pipSum(t), 0);
}

function tileMatches(tile: DominoTile, end: number): boolean {
  return tile[0] === end || tile[1] === end;
}

/** Najwyższy dublet w ręce, inaczej kafelek z największą sumą oczek. */
function pickRoundStarter(p1: string, p2: string, hands: Record<string, DominoTile[]>): string {
  const rank = (uid: string): [number, number] => {
    const h = hands[uid];
    let bestDouble = -1;
    let bestSum = -1;
    for (const t of h) {
      if (t[0] === t[1] && t[0] > bestDouble) bestDouble = t[0];
      const s = pipSum(t);
      if (s > bestSum) bestSum = s;
    }
    return [bestDouble, bestSum];
  };
  const r1 = rank(p1);
  const r2 = rank(p2);
  if (r1[0] !== r2[0]) return r1[0] > r2[0] ? p1 : p2;
  return r1[1] >= r2[1] ? p1 : p2;
}

function legalPlays(
  hand: DominoTile[],
  left: number | null,
  right: number | null,
): { index: number; end: "left" | "right" }[] {
  const out: { index: number; end: "left" | "right" }[] = [];
  hand.forEach((tile, index) => {
    if (left === null) {
      out.push({ index, end: "left" });
      return;
    }
    if (tileMatches(tile, left)) out.push({ index, end: "left" });
    if (right !== null && tileMatches(tile, right)) out.push({ index, end: "right" });
  });
  return out;
}

function applyPlay(
  state: DominoState,
  uid: string,
  index: number,
  end: "left" | "right",
): DominoState {
  const hands = { ...state.hands, [uid]: [...state.hands[uid]] };
  const tile = hands[uid][index];
  if (!tile) throw new GameError("Nieprawidłowy kafelek.");
  hands[uid].splice(index, 1);

  let { left, right } = state;
  if (left === null) {
    left = tile[0];
    right = tile[1];
  } else if (end === "left") {
    const match = left;
    if (tile[0] === match) left = tile[1];
    else if (tile[1] === match) left = tile[0];
    else throw new GameError("Kafelek nie pasuje do końca łańcucha.");
  } else {
    const match = right as number;
    if (tile[0] === match) right = tile[1];
    else if (tile[1] === match) right = tile[0];
    else throw new GameError("Kafelek nie pasuje do końca łańcucha.");
  }

  return {
    ...state,
    hands,
    left,
    right,
    consecutivePasses: 0,
  };
}

function dealRound(p1: string, p2: string, scores: Record<string, number>): DominoState {
  const deck = shuffle(fullSet());
  const hands: Record<string, DominoTile[]> = {
    [p1]: deck.slice(0, HAND_SIZE),
    [p2]: deck.slice(HAND_SIZE, HAND_SIZE * 2),
  };
  const boneyard = deck.slice(HAND_SIZE * 2);
  const roundStarter = pickRoundStarter(p1, p2, hands);
  return {
    hands,
    boneyard,
    left: null,
    right: null,
    scores: { ...scores },
    consecutivePasses: 0,
    roundStarter,
  };
}

export function initDomino(player1Id: string, player2Id: string): DominoState {
  const scores = { [player1Id]: 0, [player2Id]: 0 };
  const round = dealRound(player1Id, player2Id, scores);
  return round;
}

function scoreRound(
  state: DominoState,
  winnerId: string,
  p1: string,
  p2: string,
): { scores: Record<string, number>; winnerId: string | null; finished: boolean } {
  const loserId = winnerId === p1 ? p2 : p1;
  const points = handPipTotal(state.hands[loserId]);
  const scores = {
    ...state.scores,
    [winnerId]: state.scores[winnerId] + points,
  };
  const finished = scores[winnerId] >= WINNING_SCORE;
  return { scores, winnerId: finished ? winnerId : null, finished };
}

function blockedWinner(state: DominoState, p1: string, p2: string): string {
  const s1 = handPipTotal(state.hands[p1]);
  const s2 = handPipTotal(state.hands[p2]);
  if (s1 < s2) return p1;
  if (s2 < s1) return p2;
  return p1;
}

function nextRoundState(state: DominoState, p1: string, p2: string): DominoState {
  const next = dealRound(p1, p2, state.scores);
  return next;
}

export function dominoMove(ctx: Ctx): Outcome {
  const { room, uid, state: raw, body } = ctx;
  const state = raw as DominoState;
  const p1 = room.player1_id as string;
  const p2 = room.player2_id as string;

  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");

  const sub = String(body.dominoAction ?? "play");
  const hand = state.hands[uid];
  if (!hand) throw new GameError("Nie jesteś uczestnikiem tej gry.");

  if (sub === "draw") {
    if (state.boneyard.length === 0) throw new GameError("Stos pomocniczy jest pusty.");
    const playsBefore = legalPlays(hand, state.left, state.right);
    if (playsBefore.length > 0) throw new GameError("Masz legalny ruch — zagraj kafelkiem.");

    const boneyard = [...state.boneyard];
    const drawn = boneyard.pop() as DominoTile;
    const hands = { ...state.hands, [uid]: [...hand, drawn] };
    const nextState: DominoState = { ...state, hands, boneyard };
    const playsAfter = legalPlays(hands[uid], state.left, state.right);

    if (playsAfter.length > 0 || boneyard.length > 0) {
      return {
        state: nextState,
        turnUid: uid,
        response: { drew: drawn, canPlay: playsAfter.length > 0 },
      };
    }
    return {
      state: { ...nextState, consecutivePasses: state.consecutivePasses + 1 },
      turnUid: otherPlayer(room, uid),
      response: { drew: drawn, passed: true },
    };
  }

  if (sub === "pass") {
    const plays = legalPlays(hand, state.left, state.right);
    if (plays.length > 0) throw new GameError("Nie możesz spasować — masz legalny ruch.");
    if (state.boneyard.length > 0) throw new GameError("Najpierw dobierz z talii.");

    const passes = state.consecutivePasses + 1;
    if (passes >= 2) {
      const winnerId = blockedWinner(state, p1, p2);
      const scored = scoreRound(state, winnerId, p1, p2);
      if (scored.finished) {
        return {
          state: { ...state, scores: scored.scores },
          turnUid: null,
          finished: true,
          winnerId: scored.winnerId,
          response: { roundEnded: true, blocked: true, points: scored.scores[winnerId] },
        };
      }
      const fresh = nextRoundState({ ...state, scores: scored.scores }, p1, p2);
      return {
        state: fresh,
        turnUid: fresh.roundStarter,
        response: { roundEnded: true, blocked: true },
      };
    }
    return {
      state: { ...state, consecutivePasses: passes },
      turnUid: otherPlayer(room, uid),
      response: { passed: true },
    };
  }

  const tileIndex = toInt(body.tileIndex, 0, 27, "Nieprawidłowy kafelek.");
  if (tileIndex >= hand.length) throw new GameError("Nieprawidłowy kafelek.");
  const endRaw = String(body.end ?? "left");
  if (endRaw !== "left" && endRaw !== "right") throw new GameError("Nieprawidłowy koniec łańcucha.");
  const end = endRaw as "left" | "right";

  const plays = legalPlays(hand, state.left, state.right);
  const ok = plays.some((p) => p.index === tileIndex && p.end === end)
    || (state.left === null && tileIndex >= 0 && tileIndex < hand.length);
  if (!ok) throw new GameError("Ten ruch jest niedozwolony.");

  let nextState = applyPlay(state, uid, tileIndex, end);

  if (nextState.hands[uid].length === 0) {
    const scored = scoreRound(nextState, uid, p1, p2);
    if (scored.finished) {
      return {
        state: { ...nextState, scores: scored.scores },
        turnUid: null,
        finished: true,
        winnerId: scored.winnerId,
        response: { roundEnded: true, domino: true },
      };
    }
    const fresh = nextRoundState({ ...nextState, scores: scored.scores }, p1, p2);
    return {
      state: fresh,
      turnUid: fresh.roundStarter,
      response: { roundEnded: true, domino: true },
    };
  }

  return {
    state: nextState,
    turnUid: otherPlayer(room, uid),
  };
}