import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";

/** 24 węzły — standardowy układ młynka. */
const ADJ: number[][] = [
  [1, 9], [0, 2, 10], [1, 3], [2, 4, 11], [3, 5], [4, 6, 12], [5, 7], [6, 8, 13],
  [7], [0, 10, 14], [1, 9, 11, 15], [3, 10, 12, 16], [5, 11, 13, 17], [7, 12, 15], [9, 15, 21],
  [10, 14, 16], [11, 15, 17, 19], [12, 16, 18], [17, 20], [21, 23], [14, 20, 22], [23], [21],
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

const MILL_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23],
  [0, 9, 21], [1, 10, 19], [2, 11, 20], [3, 12, 18], [4, 13, 17], [5, 14, 16], [6, 15, 13], [7, 16, 15],
];

function countColor(board: (string | null)[], color: string) {
  return board.filter((c) => c === color).length;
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
    if (!Number.isInteger(rem) || st.board[rem] !== opp) throw new GameError("Wybierz pion przeciwnika.");
    if (formsMill(st.board, rem, opp)) throw new GameError("Nie można zbijać z młynka.");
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
  if (!Number.isInteger(from) || !Number.isInteger(to)) throw new GameError("Podaj from/to.");
  if (st.board[from] !== color) throw new GameError("Nie twój pion.");
  if (st.board[to]) throw new GameError("Pole zajęte.");
  if (!fly && !ADJ[from]?.includes(to)) throw new GameError("Niedozwolony ruch.");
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