import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";
import { hexHasConnection } from "./hexWin.ts";

const SIZE = 9;

export function initHex() {
  return { engine: "hex", size: SIZE, board: Array.from({ length: SIZE }, () => Array(SIZE).fill(null) as (string | null)[]) };
}

export function hexMove(ctx: Ctx): Outcome {
  const { room, uid, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const st = structuredClone(ctx.state) as ReturnType<typeof initHex>;
  const row = Number(body.row);
  const col = Number(body.col);
  if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) throw new GameError("Poza planszą.");
  const board = st.board.map((line) => [...line]);
  if (board[row][col]) throw new GameError("Zajęte.");
  const color = uid === room.player1_id ? "red" : "blue";
  board[row][col] = color;
  st.board = board;
  if (hexHasConnection(board, color)) {
    return { state: st, turnUid: null, finished: true, winnerId: uid };
  }
  return { state: st, turnUid: otherPlayer(room, uid) };
}