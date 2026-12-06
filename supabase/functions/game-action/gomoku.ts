import { type Ctx, type Outcome, GameError, otherPlayer } from "./types.ts";

const SIZE = 15;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

export function initGomoku() {
  return { board: Array.from({ length: SIZE }, () => Array(SIZE).fill(null) as (string | null)[]) };
}

function inBounds(r: number, c: number) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function countLine(board: (string | null)[][], r: number, c: number, dr: number, dc: number, sym: string): number {
  let n = 0;
  for (let step = 0; step < 5; step++) {
    const nr = r + dr * step;
    const nc = c + dc * step;
    if (!inBounds(nr, nc) || board[nr][nc] !== sym) break;
    n++;
  }
  return n;
}

function winsFive(board: (string | null)[][], r: number, c: number, sym: string): boolean {
  for (const [dr, dc] of DIRS) {
    const fwd = countLine(board, r, c, dr, dc, sym);
    const back = countLine(board, r - dr, c - dc, dr, dc, sym);
    if (fwd + back >= 5) return true;
  }
  return false;
}

export function gomokuMove(ctx: Ctx): Outcome {
  const { room, uid, state, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const row = Number(body.row);
  const col = Number(body.col);
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= SIZE || col < 0 || col >= SIZE) {
    throw new GameError("Nieprawidłowe pole.");
  }
  const board: (string | null)[][] = (state.board as (string | null)[][]).map((line) => [...line]);
  if (board[row][col]) throw new GameError("Pole jest zajęte.");

  const isP1 = uid === room.player1_id;
  const sym = isP1 ? "black" : "white";
  board[row][col] = sym;

  if (winsFive(board, row, col, sym)) {
    return { state: { board }, turnUid: null, finished: true, winnerId: uid };
  }
  const full = board.every((line) => line.every((cell) => cell !== null));
  if (full) {
    return { state: { board }, turnUid: null, finished: true, winnerId: null };
  }
  return { state: { board }, turnUid: otherPlayer(room, uid) };
}