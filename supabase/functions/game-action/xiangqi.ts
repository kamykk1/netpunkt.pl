import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";

/** Uproszczone xiangqi 7×8: g=general, s=soldier */
export function initXiangqi() {
  return {
    engine: "xiangqi",
    board: [
      [null, null, "g", null, null],
      ["s", "s", "s", "s", "s"],
      [null, null, null, null, null],
      [null, null, null, null, null],
      ["S", "S", "S", "S", "S"],
      [null, null, "G", null, null],
    ] as (string | null)[][],
    turn: "red" as "red" | "black",
  };
}

function inPalace(r: number, c: number, red: boolean) {
  if (red) return r >= 4 && r <= 6 && c >= 1 && c <= 3;
  return r >= 0 && r <= 2 && c >= 1 && c <= 3;
}

function valid(board: (string | null)[][], fr: number, fc: number, tr: number, tc: number, red: boolean) {
  const p = board[fr][fc];
  if (!p) return false;
  const isRed = p === p.toUpperCase();
  if (isRed !== red) return false;
  const target = board[tr][tc];
  if (target && (target.toUpperCase() === target) === isRed) return false;
  const dr = tr - fr;
  const dc = Math.abs(tc - fc);
  if (p.toLowerCase() === "g") return Math.abs(dr) + dc === 1 && inPalace(tr, tc, isRed);
  if (p.toLowerCase() === "s") {
    const forward = isRed ? -1 : 1;
    if (tr - fr !== forward) return false;
    return dc <= 1;
  }
  return false;
}

export function xiangqiMove(ctx: Ctx): Outcome {
  const { room, uid, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const st = structuredClone(ctx.state) as ReturnType<typeof initXiangqi>;
  const red = uid === room.player1_id;
  if ((st.turn === "red") !== red) throw new GameError("Nie twoja kolej.");
  const fr = Number(body.fromR);
  const fc = Number(body.fromC);
  const tr = Number(body.toR);
  const tc = Number(body.toC);
  const board = st.board.map((line) => [...line]);
  if (!valid(board, fr, fc, tr, tc, red)) throw new GameError("Niedozwolony ruch.");
  const cap = board[tr][tc];
  board[tr][tc] = board[fr][fc];
  board[fr][fc] = null;
  if (cap?.toLowerCase() === "g") {
    st.board = board;
    return { state: st, turnUid: null, finished: true, winnerId: uid };
  }
  st.board = board;
  st.turn = red ? "black" : "red";
  return { state: st, turnUid: otherPlayer(room, uid) };
}