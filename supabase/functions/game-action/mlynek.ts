import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";

/** Sąsiedztwo 24 węzłów (układ triple-square). */
const ADJ: number[][] = [
  [1, 9], [0, 2, 10], [1, 11], [2, 4, 12], [3, 5, 13], [4, 6, 14], [5, 7, 15], [6, 8, 16],
  [7, 17], [0, 10, 18], [1, 9, 11, 19], [2, 10, 12, 20], [3, 11, 13, 21], [4, 12, 14, 22],
  [5, 13, 15, 23], [6, 14, 16], [7, 15, 17], [8, 16, 22], [9, 19], [10, 18, 20], [11, 19, 21],
  [12, 20, 22], [13, 21, 23], [14, 22, 23], [15, 23],
];

const MILL_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [9, 10, 11], [12, 13, 14], [15, 16, 17],
  [18, 19, 20], [21, 22, 23],
  [0, 9, 18], [1, 10, 19], [2, 11, 20],
  [3, 12, 21], [4, 13, 22], [5, 14, 23],
  [6, 15, 20], [7, 16, 21], [8, 17, 22],
];

export function initMlynek() {
  return {
    engine: "mlynek",
    board: Array(24).fill(null) as (string | null)[],
    phase: "place" as "place" | "move" | "fly",
    placed: { black: 0, white: 0 },
    toPlace: 9,
    mustRemove: null as string | null,
  };
}

function formsMill(board: (string | null)[], pos: number, color: string): boolean {
  for (const line of MILL_LINES) {
    if (!line.includes(pos)) continue;
    if (line.every((p) => board[p] === color)) return true;
  }
  return false;
}

function countColor(board: (string | null)[], color: string) {
  return board.filter((c) => c === color).length;
}

function allInMill(board: (string | null)[], color: string): boolean {
  const positions = board.map((c, i) => (c === color ? i : -1)).filter((i) => i >= 0);
  if (!positions.length) return false;
  return positions.every((p) => formsMill(board, p, color));
}

function canRemoveFrom(board: (string | null)[], rem: number, opp: string): boolean {
  if (board[rem] !== opp) return false;
  if (!formsMill(board, rem, opp)) return true;
  return allInMill(board, opp);
}

export function mlynekMove(ctx: Ctx): Outcome {
  const { room, uid, body, state: raw } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const st = structuredClone(raw) as ReturnType<typeof initMlynek>;
  const isP1 = uid === room.player1_id;
  const color = isP1 ? "black" : "white";
  const opp = isP1 ? "white" : "black";

  if (st.mustRemove) {
    if (color !== st.mustRemove) throw new GameError("Teraz zdejmij pion przeciwnika.");
    const rem = Number(body.remove);
    if (!Number.isInteger(rem) || rem < 0 || rem > 23 || st.board[rem] !== opp) {
      throw new GameError("Wybierz pion przeciwnika.");
    }
    if (!canRemoveFrom(st.board, rem, opp)) throw new GameError("Nie można zbijać z młynka (są inne piony).");
    st.board[rem] = null;
    st.mustRemove = null;
    if (countColor(st.board, opp) < 3) {
      return { state: st, turnUid: null, finished: true, winnerId: uid };
    }
    return { state: st, turnUid: otherPlayer(room, uid) };
  }

  if (st.phase === "place") {
    const pos = Number(body.pos);
    if (!Number.isInteger(pos) || pos < 0 || pos > 23 || st.board[pos]) throw new GameError("Wolne pole.");
    st.board[pos] = color;
    st.placed[color as "black" | "white"]++;
    if (formsMill(st.board, pos, color)) {
      st.mustRemove = color;
      return { state: st, turnUid: uid };
    }
    const total = st.placed.black + st.placed.white;
    if (total >= st.toPlace * 2) st.phase = "move";
    return { state: st, turnUid: otherPlayer(room, uid) };
  }

  const from = Number(body.from);
  const to = Number(body.to);
  const fly = countColor(st.board, color) === 3;
  if (st.phase !== "move" && !fly) st.phase = "move";
  if (!Number.isInteger(from) || !Number.isInteger(to)) throw new GameError("Wybierz pion i pole docelowe.");
  if (st.board[from] !== color) throw new GameError("Nie twój pion.");
  if (st.board[to]) throw new GameError("Pole zajęte.");
  if (!fly && !ADJ[from]?.includes(to)) throw new GameError("Niedozwolony ruch (tylko sąsiednie pole).");
  st.board[from] = null;
  st.board[to] = color;
  if (formsMill(st.board, to, color)) {
    st.mustRemove = color;
    return { state: st, turnUid: uid };
  }
  if (countColor(st.board, opp) < 3) {
    return { state: st, turnUid: null, finished: true, winnerId: uid };
  }
  return { state: st, turnUid: otherPlayer(room, uid) };
}

/** Współrzędne UI (%), indeks = węzeł. */
export const MLYNEK_LAYOUT: { x: number; y: number }[] = [
  { x: 4, y: 4 }, { x: 50, y: 4 }, { x: 96, y: 4 },
  { x: 96, y: 50 },
  { x: 96, y: 96 }, { x: 50, y: 96 }, { x: 4, y: 96 },
  { x: 4, y: 50 },
  { x: 20, y: 20 }, { x: 50, y: 20 }, { x: 80, y: 20 },
  { x: 80, y: 50 },
  { x: 80, y: 80 }, { x: 50, y: 80 }, { x: 20, y: 80 },
  { x: 20, y: 50 },
  { x: 34, y: 34 }, { x: 50, y: 34 }, { x: 66, y: 34 },
  { x: 66, y: 50 },
  { x: 66, y: 66 }, { x: 50, y: 66 }, { x: 34, y: 66 },
  { x: 34, y: 50 },
];