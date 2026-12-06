import { type Ctx, type Outcome, GameError, otherPlayer } from "./types.ts";

const SIZE = 8;
const DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
] as const;

function inBounds(r: number, c: number) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

export function initReversi() {
  const board: (string | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  board[3][3] = "white";
  board[3][4] = "black";
  board[4][3] = "black";
  board[4][4] = "white";
  return { board };
}

function collectFlips(
  board: (string | null)[][],
  r: number,
  c: number,
  sym: string,
  opp: string,
): [number, number][] {
  const flips: [number, number][] = [];
  for (const [dr, dc] of DIRS) {
    const line: [number, number][] = [];
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc) && board[nr][nc] === opp) {
      line.push([nr, nc]);
      nr += dr;
      nc += dc;
    }
    if (line.length > 0 && inBounds(nr, nc) && board[nr][nc] === sym) {
      flips.push(...line);
    }
  }
  return flips;
}

function hasMove(board: (string | null)[][], sym: string, opp: string): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c]) continue;
      if (collectFlips(board, r, c, sym, opp).length > 0) return true;
    }
  }
  return false;
}

function countDiscs(board: (string | null)[][]): { black: number; white: number } {
  let black = 0;
  let white = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell === "black") black++;
      if (cell === "white") white++;
    }
  }
  return { black, white };
}

function finishByCount(board: (string | null)[][], room: { player1_id: string; player2_id: string | null }): Outcome {
  const { black, white } = countDiscs(board);
  let winnerId: string | null = null;
  if (black > white) winnerId = room.player1_id;
  else if (white > black) winnerId = room.player2_id;
  return { state: { board }, turnUid: null, finished: true, winnerId };
}

export function reversiMove(ctx: Ctx): Outcome {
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
  const opp = isP1 ? "white" : "black";
  const flips = collectFlips(board, row, col, sym, opp);
  if (flips.length === 0) throw new GameError("Niedozwolony ruch.");

  board[row][col] = sym;
  for (const [fr, fc] of flips) board[fr][fc] = sym;

  const nextUid = otherPlayer(room, uid);
  const nextIsP1 = nextUid === room.player1_id;
  const nextSym = nextIsP1 ? "black" : "white";
  const nextOpp = nextIsP1 ? "white" : "black";

  if (hasMove(board, nextSym, nextOpp)) {
    return { state: { board }, turnUid: nextUid, finished: false };
  }
  if (hasMove(board, sym, opp)) {
    return { state: { board }, turnUid: uid, finished: false };
  }
  return finishByCount(board, room);
}