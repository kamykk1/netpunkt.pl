import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";

/** Mini szogi 5×5: K=król, P=pion (promowany = złoty) */
export function initSzogi() {
  const empty = Array(5).fill(null);
  return {
    engine: "szogi",
    board: [
      ["P", "P", "K", "P", "P"],
      [null, null, null, null, null],
      [null, null, null, null, null],
      [null, null, null, null, null],
      ["p", "p", "k", "p", "p"],
    ] as (string | null)[][],
    turn: "black" as "black" | "white",
  };
}

function inPalace(r: number, c: number, black: boolean) {
  if (black) return r <= 1 && c >= 0 && c <= 2;
  return r >= 3 && c >= 2 && c <= 4;
}

function validMove(board: (string | null)[][], fromR: number, fromC: number, toR: number, toC: number, color: "black" | "white") {
  const p = board[fromR][fromC];
  if (!p) return false;
  const isBlack = p === p.toUpperCase();
  if ((color === "black") !== isBlack) return false;
  if (board[toR][toC] && ((board[toR][toC]!.toUpperCase() === board[toR][toC]) === isBlack)) return false;
  const dr = toR - fromR;
  const dc = toC - fromC;
  const king = p.toLowerCase() === "k";
  const pawn = p.toLowerCase() === "p";
  if (king) return Math.abs(dr) <= 1 && Math.abs(dc) <= 1 && inPalace(toR, toC, color === "black");
  if (pawn) {
    const dir = color === "black" ? 1 : -1;
    return dr === dir && Math.abs(dc) <= 1;
  }
  return false;
}

export function szogiMove(ctx: Ctx): Outcome {
  const { room, uid, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const st = structuredClone(ctx.state) as ReturnType<typeof initSzogi>;
  const color = uid === room.player1_id ? "black" : "white";
  if (st.turn !== color) throw new GameError("Nie twoja kolej.");
  const fromR = Number(body.fromR);
  const fromC = Number(body.fromC);
  const toR = Number(body.toR);
  const toC = Number(body.toC);
  const board = st.board.map((line) => [...line]);
  if (!validMove(board, fromR, fromC, toR, toC, color)) throw new GameError("Niedozwolony ruch.");
  const captured = board[toR][toC];
  board[toR][toC] = board[fromR][fromC];
  board[fromR][fromC] = null;
  if (captured?.toLowerCase() === "k") {
    st.board = board;
    return { state: st, turnUid: null, finished: true, winnerId: uid };
  }
  if (board[toR][toC]?.toLowerCase() === "p" && ((color === "black" && toR >= 3) || (color === "white" && toR <= 1))) {
    board[toR][toC] = color === "black" ? "G" : "g";
  }
  st.board = board;
  st.turn = color === "black" ? "white" : "black";
  return { state: st, turnUid: otherPlayer(room, uid) };
}