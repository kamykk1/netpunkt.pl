import { type Outcome, GameError, toInt, otherPlayer, type Ctx } from "./types.ts";

const TTT_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

export function tictactoeMove(ctx: Ctx): Outcome {
  const { room, uid, state, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const idx = toInt(body.move, 0, 8, "Nieprawidłowe pole.");
  const board: (string | null)[] = [...state.board];
  if (board[idx]) throw new GameError("Pole jest zajęte.");

  const isP1 = uid === room.player1_id;
  board[idx] = isP1 ? "X" : "O";

  for (const [a, b, c] of TTT_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { state: { board }, turnUid: null, finished: true, winnerId: uid };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { state: { board }, turnUid: null, finished: true, winnerId: null };
  }
  return { state: { board }, turnUid: otherPlayer(room, uid) };
}

const C4_ROWS = 6;
const C4_COLS = 7;
const C4_DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

function connectsFour(board: (string | null)[][], row: number, col: number, sym: string): boolean {
  for (const [dr, dc] of C4_DIRS) {
    let count = 1;
    for (const sign of [1, -1]) {
      for (let step = 1; step <= 3; step++) {
        const r = row + dr * step * sign;
        const c = col + dc * step * sign;
        if (r < 0 || r >= C4_ROWS || c < 0 || c >= C4_COLS || board[r][c] !== sym) break;
        count++;
      }
    }
    if (count >= 4) return true;
  }
  return false;
}

export function connect4Move(ctx: Ctx): Outcome {
  const { room, uid, state, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const col = toInt(body.move, 0, C4_COLS - 1, "Nieprawidłowa kolumna.");
  const board: (string | null)[][] = state.board.map((row: (string | null)[]) => [...row]);

  let row = -1;
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (!board[r][col]) { row = r; break; }
  }
  if (row < 0) throw new GameError("Kolumna jest pełna.");

  const isP1 = uid === room.player1_id;
  const sym = isP1 ? "red" : "yellow";
  board[row][col] = sym;

  if (connectsFour(board, row, col, sym)) {
    return { state: { board }, turnUid: null, finished: true, winnerId: uid };
  }
  if (board[0].every((cell) => cell !== null)) {
    return { state: { board }, turnUid: null, finished: true, winnerId: null };
  }
  return { state: { board }, turnUid: otherPlayer(room, uid) };
}

export function initTictactoe() {
  return { board: Array(9).fill(null) };
}

export function initConnect4() {
  return { board: Array.from({ length: C4_ROWS }, () => Array(C4_COLS).fill(null)) };
}
