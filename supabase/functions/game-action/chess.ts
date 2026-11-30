import { type Outcome, GameError, toInt, otherPlayer, type Ctx } from "./types.ts";

type Side = "w" | "b";

const BACK = ["r", "n", "b", "q", "k", "b", "n", "r"];
export const INIT_CHESS_BOARD: (string | null)[] = [
  ...BACK,
  ...Array(8).fill("p"),
  ...Array(32).fill(null),
  ...Array(8).fill("P"),
  ...BACK.map((p) => p.toUpperCase()),
];

const isW = (p: string) => p === p.toUpperCase();
const sideOf = (p: string): Side => (isW(p) ? "w" : "b");
const sameSide = (a: string, b: string | null) => !!b && isW(a) === isW(b);

function pseudoMoves(board: (string | null)[], from: number): number[] {
  const p = board[from];
  if (!p) return [];
  const r = Math.floor(from / 8), c = from % 8;
  const moves: number[] = [];
  const add = (to: number) => { if (to >= 0 && to < 64 && !sameSide(p, board[to])) moves.push(to); };
  const slide = (dr: number, dc: number) => {
    let nr = r + dr, nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const to = nr * 8 + nc;
      if (sameSide(p, board[to])) break;
      moves.push(to);
      if (board[to]) break;
      nr += dr; nc += dc;
    }
  };
  const t = p.toLowerCase();
  if (t === "r") { slide(0, 1); slide(0, -1); slide(1, 0); slide(-1, 0); }
  else if (t === "b") { slide(1, 1); slide(1, -1); slide(-1, 1); slide(-1, -1); }
  else if (t === "q") { slide(0, 1); slide(0, -1); slide(1, 0); slide(-1, 0); slide(1, 1); slide(1, -1); slide(-1, 1); slide(-1, -1); }
  else if (t === "n") {
    [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) add(nr * 8 + nc);
    });
  } else if (t === "k") {
    [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) add(nr * 8 + nc);
    });
  } else if (t === "p") {
    const dir = isW(p) ? -1 : 1, startRow = isW(p) ? 6 : 1;
    const fwd = from + dir * 8;
    if (fwd >= 0 && fwd < 64 && !board[fwd]) {
      moves.push(fwd);
      if (r === startRow && !board[from + dir * 16]) moves.push(from + dir * 16);
    }
    [-1, 1].forEach((dc) => {
      const nc = c + dc;
      if (nc >= 0 && nc < 8) {
        const to = (r + dir) * 8 + nc;
        if (board[to] && !sameSide(p, board[to])) moves.push(to);
      }
    });
  }
  return moves;
}

function attacks(board: (string | null)[], from: number): number[] {
  const p = board[from];
  if (!p) return [];
  if (p.toLowerCase() === "p") {
    const r = Math.floor(from / 8), c = from % 8, dir = isW(p) ? -1 : 1;
    return [-1, 1]
      .map((dc) => c + dc)
      .filter((nc) => nc >= 0 && nc < 8)
      .map((nc) => (r + dir) * 8 + nc)
      .filter((to) => to >= 0 && to < 64);
  }
  return pseudoMoves(board, from);
}

function isAttacked(board: (string | null)[], sq: number, by: Side): boolean {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p || sideOf(p) !== by) continue;
    if (attacks(board, i).includes(sq)) return true;
  }
  return false;
}

function inCheck(board: (string | null)[], side: Side): boolean {
  const kp = board.indexOf(side === "w" ? "K" : "k");
  return kp >= 0 && isAttacked(board, kp, side === "w" ? "b" : "w");
}

function applyMove(board: (string | null)[], from: number, to: number): (string | null)[] {
  const nb = [...board];
  nb[to] = nb[from];
  nb[from] = null;
  if (nb[to] === "P" && to < 8) nb[to] = "Q";
  if (nb[to] === "p" && to >= 56) nb[to] = "q";
  return nb;
}

function legalMoves(board: (string | null)[], from: number): number[] {
  const p = board[from];
  if (!p) return [];
  const side = sideOf(p);
  return pseudoMoves(board, from).filter((to) => !inCheck(applyMove(board, from, to), side));
}

function hasLegalMoves(board: (string | null)[], side: Side): boolean {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && sideOf(p) === side && legalMoves(board, i).length > 0) return true;
  }
  return false;
}

export function chessMove(ctx: Ctx): Outcome {
  const { room, uid, state, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const side: Side = uid === room.player1_id ? "w" : "b";
  const from = toInt(body.from, 0, 63, "Nieprawidłowe pole.");
  const to = toInt(body.to, 0, 63, "Nieprawidłowe pole.");

  const board: (string | null)[] = state.board;
  const piece = board[from];
  if (!piece || sideOf(piece) !== side) throw new GameError("To nie jest Twoja figura.");
  if (!legalMoves(board, from).includes(to)) throw new GameError("Ten ruch jest niedozwolony.");

  const nb = applyMove(board, from, to);
  const opp: Side = side === "w" ? "b" : "w";
  const lastMove = { from, to };
  const oppInCheck = inCheck(nb, opp);

  if (!hasLegalMoves(nb, opp)) {
    if (oppInCheck) {
      return { state: { board: nb, lastMove, check: null, gameOver: "checkmate" }, turnUid: null, finished: true, winnerId: uid };
    }
    return { state: { board: nb, lastMove, check: null, gameOver: "stalemate" }, turnUid: null, finished: true, winnerId: null };
  }

  return {
    state: { board: nb, lastMove, check: oppInCheck ? opp : null },
    turnUid: otherPlayer(room, uid),
  };
}
