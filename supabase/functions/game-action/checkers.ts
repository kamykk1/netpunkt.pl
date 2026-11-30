import { type Outcome, GameError, toInt, otherPlayer, type Ctx } from "./types.ts";

type Color = "r" | "w";
type Piece = { color: Color; king: boolean } | null;
type Move = { from: number; to: number; cap: number | null };

export function initCheckersBoard(): Piece[] {
  const b: Piece[] = Array(64).fill(null);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) b[r * 8 + c] = { color: "r", king: false };
  for (let r = 5; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) b[r * 8 + c] = { color: "w", king: false };
  return b;
}

function directions(piece: NonNullable<Piece>): [number, number][] {
  const dirs: [number, number][] = [];
  if (piece.color === "r" || piece.king) dirs.push([1, -1], [1, 1]);
  if (piece.color === "w" || piece.king) dirs.push([-1, -1], [-1, 1]);
  return dirs;
}

function getJumps(board: Piece[], pos: number): Move[] {
  const piece = board[pos];
  if (!piece) return [];
  const r = Math.floor(pos / 8), c = pos % 8;
  const jumps: Move[] = [];
  for (const [dr, dc] of directions(piece)) {
    const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
    if (lr < 0 || lr >= 8 || lc < 0 || lc >= 8) continue;
    const mid = mr * 8 + mc, land = lr * 8 + lc;
    const midPiece = board[mid];
    if (midPiece && midPiece.color !== piece.color && !board[land]) {
      jumps.push({ from: pos, to: land, cap: mid });
    }
  }
  return jumps;
}

function getSimpleMoves(board: Piece[], pos: number): Move[] {
  const piece = board[pos];
  if (!piece) return [];
  const r = Math.floor(pos / 8), c = pos % 8;
  const moves: Move[] = [];
  for (const [dr, dc] of directions(piece)) {
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && !board[nr * 8 + nc]) {
      moves.push({ from: pos, to: nr * 8 + nc, cap: null });
    }
  }
  return moves;
}

export function getAllMoves(board: Piece[], color: Color): Move[] {
  const jumps: Move[] = [];
  for (let i = 0; i < 64; i++) if (board[i]?.color === color) jumps.push(...getJumps(board, i));
  if (jumps.length) return jumps;
  const moves: Move[] = [];
  for (let i = 0; i < 64; i++) if (board[i]?.color === color) moves.push(...getSimpleMoves(board, i));
  return moves;
}

function applyMove(board: Piece[], move: Move): Piece[] {
  const nb = [...board];
  nb[move.to] = nb[move.from];
  nb[move.from] = null;
  if (move.cap !== null) nb[move.cap] = null;
  const toRow = Math.floor(move.to / 8);
  const moved = nb[move.to];
  if (moved?.color === "r" && toRow === 7) nb[move.to] = { color: "r", king: true };
  if (moved?.color === "w" && toRow === 0) nb[move.to] = { color: "w", king: true };
  return nb;
}

export function checkersMove(ctx: Ctx): Outcome {
  const { room, uid, state, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const color: Color = uid === room.player1_id ? "r" : "w";
  const from = toInt(body.from, 0, 63, "Nieprawidłowe pole.");
  const to = toInt(body.to, 0, 63, "Nieprawidłowe pole.");

  const chain: number | null = state.chain ?? null;
  if (chain !== null && from !== chain) throw new GameError("Kontynuuj bicie tym samym pionkiem.");

  const board: Piece[] = state.board;
  const move = getAllMoves(board, color).find((m) => m.from === from && m.to === to);
  if (!move) throw new GameError("Ten ruch jest niedozwolony.");

  const nb = applyMove(board, move);
  const oppColor: Color = color === "r" ? "w" : "r";
  const redLeft = nb.filter((p) => p?.color === "r").length;
  const whiteLeft = nb.filter((p) => p?.color === "w").length;
  const oppLeft = oppColor === "r" ? redLeft : whiteLeft;

  if (oppLeft === 0 || getAllMoves(nb, oppColor).length === 0) {
    return { state: { board: nb, chain: null }, turnUid: null, finished: true, winnerId: uid };
  }

  const moreJumps = move.cap !== null ? getJumps(nb, to) : [];
  if (moreJumps.length > 0) {
    return { state: { board: nb, chain: to }, turnUid: uid };
  }
  return { state: { board: nb, chain: null }, turnUid: otherPlayer(room, uid) };
}
