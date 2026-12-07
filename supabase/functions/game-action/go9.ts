import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";

const SIZE = 9;

export function initGo9() {
  return { engine: "go", size: SIZE, board: Array.from({ length: SIZE }, () => Array(SIZE).fill(null) as (string | null)[]) };
}

function neighbors(r: number, c: number) {
  const out: [number, number][] = [];
  if (r > 0) out.push([r - 1, c]);
  if (r < SIZE - 1) out.push([r + 1, c]);
  if (c > 0) out.push([r, c - 1]);
  if (c < SIZE - 1) out.push([r, c + 1]);
  return out;
}

function collectGroup(board: (string | null)[][], r: number, c: number, color: string, seen: Set<string>) {
  const key = `${r},${c}`;
  if (seen.has(key) || board[r][c] !== color) return { stones: [] as [number, number][], liberties: new Set<string>() };
  seen.add(key);
  const stones: [number, number][] = [[r, c]];
  const liberties = new Set<string>();
  for (const [nr, nc] of neighbors(r, c)) {
    if (board[nr][nc] === null) liberties.add(`${nr},${nc}`);
    else if (board[nr][nc] === color) {
      const sub = collectGroup(board, nr, nc, color, seen);
      sub.stones.forEach((s) => stones.push(s));
      sub.liberties.forEach((l) => liberties.add(l));
    }
  }
  return { stones, liberties };
}

function removeGroup(board: (string | null)[][], stones: [number, number][]) {
  for (const [r, c] of stones) board[r][c] = null;
}

export function goMove(ctx: Ctx): Outcome {
  const { room, uid, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const st = structuredClone(ctx.state) as ReturnType<typeof initGo9>;
  const row = Number(body.row);
  const col = Number(body.col);
  if (!Number.isInteger(row) || !Number.isInteger(col)) throw new GameError("Nieprawidłowe pole.");
  if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) throw new GameError("Poza planszą.");
  const board = st.board.map((line) => [...line]);
  if (board[row][col]) throw new GameError("Zajęte.");
  const color = uid === room.player1_id ? "black" : "white";
  const opp = color === "black" ? "white" : "black";
  board[row][col] = color;

  const seen = new Set<string>();
  for (const [nr, nc] of neighbors(row, col)) {
    if (board[nr][nc] === opp) {
      const g = collectGroup(board, nr, nc, opp, seen);
      if (g.liberties.size === 0) removeGroup(board, g.stones);
    }
  }
  const own = collectGroup(board, row, col, color, new Set());
  if (own.liberties.size === 0) throw new GameError("Samobójczy ruch.");

  st.board = board;
  const full = board.every((line) => line.every((x) => x));
  if (full) {
    const scoreB = board.flat().filter((x) => x === "black").length;
    const scoreW = board.flat().filter((x) => x === "white").length;
    const winner = scoreB === scoreW ? null : scoreB > scoreW ? room.player1_id : room.player2_id;
    return { state: st, turnUid: null, finished: true, winnerId: winner };
  }
  return { state: st, turnUid: otherPlayer(room, uid) };
}