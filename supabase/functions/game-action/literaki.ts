import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";
import { isValidLiterakiWord } from "./literaki-dict.ts";

const SIZE = 15;
const RACK = 7;
const CENTER = 7;

type Tile = { letter: string; tier: 1 | 2 | 3 | 5; blank?: boolean };
type Cell = { letter: string; tier: number; blankAs?: string; owner: string } | null;

export type LiterakiState = {
  board: Cell[][];
  racks: Record<string, Tile[]>;
  bag: Tile[];
  scores: Record<string, number>;
  exchangesLeft: Record<string, number>;
  consecutivePasses: number;
  phase: "play" | "review";
  firstMovePending: boolean;
  openingPlayer: string;
  pending?: {
    by: string;
    placements: { r: number; c: number; tile: Tile }[];
    words: string[];
    score: number;
    rackBefore: Tile[];
  };
};

const BAG_SPEC: [string, number][] = [
  ["A", 9], ["Ą", 1], ["B", 2], ["C", 3], ["Ć", 1], ["D", 3], ["E", 7], ["Ę", 1], ["F", 1], ["G", 2],
  ["H", 2], ["I", 8], ["J", 2], ["K", 3], ["L", 3], ["Ł", 2], ["M", 3], ["N", 5], ["Ń", 1], ["O", 6],
  ["Ó", 1], ["P", 3], ["R", 4], ["S", 4], ["Ś", 1], ["T", 3], ["U", 2], ["W", 4], ["Y", 4], ["Z", 5],
  ["Ź", 1], ["Ż", 1], ["*", 2],
];

const TIER1 = new Set("AEINORSWZ".split(""));
const TIER2 = new Set("CDKLMPTY".split(""));
const TIER3 = new Set("BGHJŁU".split(""));

function letterTier(ch: string): 1 | 2 | 3 | 5 {
  const u = ch.toUpperCase();
  if (u === "*") return 1;
  if (TIER1.has(u)) return 1;
  if (TIER2.has(u)) return 2;
  if (TIER3.has(u)) return 3;
  return 5;
}

function premiumAt(r: number, c: number): "2W" | "3W" | "2L" | "3L" | "C" | null {
  if (r === CENTER && c === CENTER) return "C";
  const map: Record<string, "2W" | "3W" | "2L" | "3L"> = {
    "0-0": "3W", "0-7": "3W", "0-14": "3W", "7-0": "3W", "7-14": "3W", "14-0": "3W", "14-7": "3W", "14-14": "3W",
    "1-1": "2W", "2-2": "2W", "3-3": "2W", "4-4": "2W", "1-13": "2W", "2-12": "2W", "3-11": "2W", "4-10": "2W",
    "10-4": "2W", "11-3": "2W", "12-2": "2W", "13-1": "2W", "10-10": "2W", "11-11": "2W", "12-12": "2W", "13-13": "2W",
    "1-5": "3L", "1-9": "3L", "5-1": "3L", "5-5": "3L", "5-9": "3L", "5-13": "3L", "9-1": "3L", "9-5": "3L", "9-9": "3L",
    "9-13": "3L", "13-5": "3L", "13-9": "3L",
    "0-3": "2L", "0-11": "2L", "2-6": "2L", "2-8": "2L", "3-0": "2L", "3-7": "2L", "3-14": "2L", "6-2": "2L", "6-6": "2L",
    "6-8": "2L", "6-12": "2L", "7-3": "2L", "7-11": "2L", "8-2": "2L", "8-6": "2L", "8-8": "2L", "8-12": "2L",
    "11-0": "2L", "11-7": "2L", "11-14": "2L", "12-6": "2L", "12-8": "2L", "14-3": "2L", "14-11": "2L",
  };
  return map[`${r}-${c}`] ?? null;
}

function premiumColor(r: number, c: number): 1 | 2 | 3 | 5 | null {
  const p = premiumAt(r, c);
  if (p === "3L") return 3;
  if (p === "2L") return 2;
  return null;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeBag(): Tile[] {
  const tiles: Tile[] = [];
  for (const [ch, count] of BAG_SPEC) {
    for (let i = 0; i < count; i++) {
      if (ch === "*") tiles.push({ letter: "*", tier: 1, blank: true });
      else tiles.push({ letter: ch, tier: letterTier(ch) });
    }
  }
  return shuffle(tiles);
}

function emptyBoard(): Cell[][] {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

function drawFromBag(state: LiterakiState, n: number): void {
  for (const uid of Object.keys(state.racks)) {
    while (state.racks[uid].length < RACK && state.bag.length > 0) {
      state.racks[uid].push(state.bag.pop()!);
    }
  }
}

function dealInitial(bag: Tile[], p1: string, p2: string): Record<string, Tile[]> {
  const racks: Record<string, Tile[]> = { [p1]: [], [p2]: [] };
  for (const uid of [p1, p2]) {
    while (racks[uid].length < RACK && bag.length > 0) racks[uid].push(bag.pop()!);
  }
  return racks;
}

export function initLiteraki(p1: string, p2: string): LiterakiState {
  const bag = makeBag();
  const openingPlayer = Math.random() < 0.5 ? p1 : p2;
  return {
    board: emptyBoard(),
    racks: dealInitial(bag, p1, p2),
    bag,
    scores: { [p1]: 0, [p2]: 0 },
    exchangesLeft: { [p1]: 3, [p2]: 3 },
    consecutivePasses: 0,
    phase: "play",
    firstMovePending: true,
    openingPlayer,
    pending: undefined,
  };
}

function cellLetter(cell: Cell): string {
  if (!cell) return "";
  return (cell.blankAs || cell.letter).toLowerCase();
}

function wordAt(board: Cell[][], r: number, c: number, dr: number, dc: number): string {
  let rr = r;
  let cc = c;
  while (rr - dr >= 0 && cc - dc >= 0 && rr - dr < SIZE && cc - dc < SIZE && board[rr - dr][cc - dc]) {
    rr -= dr;
    cc -= dc;
  }
  let w = "";
  while (rr >= 0 && cc >= 0 && rr < SIZE && cc < SIZE && board[rr][cc]) {
    w += cellLetter(board[rr][cc]);
    rr += dr;
    cc += dc;
  }
  return w;
}

function collectNewWords(board: Cell[][], placements: { r: number; c: number }[]): string[] {
  const set = new Set<string>();
  for (const { r, c } of placements) {
    const h = wordAt(board, r, c, 0, 1);
    if (h.length >= 2) set.add(h);
    const v = wordAt(board, r, c, 1, 0);
    if (v.length >= 2) set.add(v);
  }
  return [...set];
}

function scoreAlong(
  board: Cell[][],
  r: number,
  c: number,
  dr: number,
  dc: number,
  placedSet: Set<string>,
): number {
  let rr = r;
  let cc = c;
  while (rr - dr >= 0 && cc - dc >= 0 && rr - dr < SIZE && cc - dc < SIZE && board[rr - dr][cc - dc]) {
    rr -= dr;
    cc -= dc;
  }
  let letterSum = 0;
  let wordMul = 1;
  let len = 0;
  while (rr >= 0 && cc >= 0 && rr < SIZE && cc < SIZE && board[rr][cc]) {
    len++;
    const key = `${rr},${cc}`;
    const cell = board[rr][cc]!;
    const isNew = placedSet.has(key);
    let val = cell.blankAs ? 0 : cell.tier;
    if (isNew) {
      const prem = premiumAt(rr, cc);
      if (prem === "2W") wordMul *= 2;
      if (prem === "3W") wordMul *= 3;
      const colMatch = premiumColor(rr, cc);
      if (colMatch && cell.tier === colMatch) val *= 3;
      else if (prem === "2L") val *= 2;
      else if (prem === "3L") val *= 3;
    }
    letterSum += val;
    rr += dr;
    cc += dc;
  }
  if (len < 2) return 0;
  return letterSum * wordMul;
}

function scoreMove(board: Cell[][], placements: { r: number; c: number }[]): number {
  const placedSet = new Set(placements.map((p) => `${p.r},${p.c}`));
  const scored = new Set<string>();
  let total = 0;
  for (const { r, c } of placements) {
    for (const [dr, dc] of [[0, 1], [1, 0]] as const) {
      const w = wordAt(board, r, c, dr, dc);
      if (w.length < 2 || scored.has(`${dr},${dc},${w}`)) continue;
      scored.add(`${dr},${dc},${w}`);
      total += scoreAlong(board, r, c, dr, dc, placedSet);
    }
  }
  if (placements.length === RACK) total += 50;
  return total;
}

function validatePlacement(
  state: LiterakiState,
  placements: { r: number; c: number; tile: Tile }[],
): string[] {
  if (placements.length === 0) throw new GameError("Wybierz co najmniej jedną płytkę.");
  const sameRow = placements.every((p) => p.r === placements[0].r);
  const sameCol = placements.every((p) => p.c === placements[0].c);
  if (!sameRow && !sameCol) throw new GameError("Płytki muszą leżeć w jednym wierszu lub kolumnie.");
  if (sameRow) placements.sort((a, b) => a.c - b.c);
  else placements.sort((a, b) => a.r - b.r);

  for (const p of placements) {
    if (p.r < 0 || p.c < 0 || p.r >= SIZE || p.c >= SIZE) throw new GameError("Poza planszą.");
    if (state.board[p.r][p.c]) throw new GameError("Pole jest już zajęte.");
  }
  for (let i = 1; i < placements.length; i++) {
    const prev = placements[i - 1];
    const cur = placements[i];
    if (sameRow) {
      if (cur.c !== prev.c + 1) {
        for (let cc = prev.c + 1; cc < cur.c; cc++) {
          if (!state.board[prev.r][cc]) throw new GameError("Luki między płytkami są niedozwolone.");
        }
      }
    } else if (cur.r !== prev.r + 1) {
      for (let rr = prev.r + 1; rr < cur.r; rr++) {
        if (!state.board[rr][prev.c]) throw new GameError("Luki między płytkami są niedozwolone.");
      }
    }
  }

  if (state.firstMovePending) {
    const crosses = placements.some((p) => p.r === CENTER && p.c === CENTER);
    if (!crosses) throw new GameError("Pierwsze słowo musi przechodzić przez pole centralne.");
    if (placements.length < 2) throw new GameError("Pierwsze słowo: co najmniej 2 litery.");
  } else {
  const touches = placements.some((p) => {
      const neighbors = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      return neighbors.some(([dr, dc]) => {
        const nr = p.r + dr;
        const nc = p.c + dc;
        return nr >= 0 && nc >= 0 && nr < SIZE && nc < SIZE && state.board[nr][nc];
      });
    });
    if (!touches) throw new GameError("Nowe słowo musi łączyć się z istniejącymi płytkami.");
  }
  return [];
}

function applyPlacements(
  board: Cell[][],
  placements: { r: number; c: number; tile: Tile; blankAs?: string }[],
  owner: string,
): void {
  for (const p of placements) {
    const letter = p.tile.blank ? (p.blankAs || "A") : p.tile.letter;
    board[p.r][p.c] = {
      letter: p.tile.blank ? "*" : p.tile.letter,
      tier: p.tile.blank ? 0 : p.tile.tier,
      blankAs: p.tile.blank ? letter.toUpperCase() : undefined,
      owner,
    };
  }
}

function revertPlacements(board: Cell[][], placements: { r: number; c: number }[]): void {
  for (const { r, c } of placements) board[r][c] = null;
}

function rackScoreLeft(rack: Tile[]): number {
  return rack.reduce((s, t) => s + (t.blank ? 0 : t.tier), 0);
}

function endGame(state: LiterakiState, p1: string, p2: string): { finished: true; winnerId: string | null } {
  const s1 = state.scores[p1] ?? 0;
  const s2 = state.scores[p2] ?? 0;
  const left1 = rackScoreLeft(state.racks[p1] ?? []);
  const left2 = rackScoreLeft(state.racks[p2] ?? []);
  state.scores[p1] = s1 - left1;
  state.scores[p2] = s2 - left2;
  let winnerId: string | null = null;
  if (state.scores[p1] > state.scores[p2]) winnerId = p1;
  else if (state.scores[p2] > state.scores[p1]) winnerId = p2;
  return { finished: true, winnerId };
}

function maybeFinishAfterMove(state: LiterakiState, uid: string, room: Ctx["room"]): Outcome | null {
  const opp = otherPlayer(room, uid);
  const myEmpty = (state.racks[uid] ?? []).length === 0;
  const bagEmpty = state.bag.length === 0;
  if (myEmpty && bagEmpty) {
    const bonus = rackScoreLeft(state.racks[opp] ?? []);
    state.scores[uid] = (state.scores[uid] ?? 0) + bonus;
    const end = endGame(state, room.player1_id!, room.player2_id!);
    return { state, turnUid: null, finished: true, winnerId: end.winnerId };
  }
  if (state.consecutivePasses >= 2) {
    const end = endGame(state, room.player1_id!, room.player2_id!);
    return { state, turnUid: null, finished: true, winnerId: end.winnerId };
  }
  return null;
}

export function literakiMove(ctx: Ctx): Outcome {
  const state = ctx.state as LiterakiState;
  const action = String(ctx.body.literakiAction ?? "place");
  const uid = ctx.uid;
  const opp = otherPlayer(ctx.room, uid);

  if (ctx.room.current_turn !== uid) throw new GameError("To nie Twoja kolej.");

  if (action === "accept" && state.phase === "review" && state.pending) {
    if (uid === state.pending.by) throw new GameError("Czekamy na decyzję przeciwnika.");
    const { by, score, placements } = state.pending;
    state.scores[by] = (state.scores[by] ?? 0) + score;
    state.firstMovePending = false;
    state.phase = "play";
    state.pending = undefined;
    state.consecutivePasses = 0;
    drawFromBag(state, 0);
    const fin = maybeFinishAfterMove(state, by, ctx.room);
    if (fin) return fin;
    return { state, turnUid: opp };
  }

  if (action === "challenge" && state.phase === "review" && state.pending) {
    if (uid === state.pending.by) throw new GameError("Czekamy na decyzję przeciwnika.");
    const { words, placements, rackBefore, by } = state.pending;
    const invalid = words.filter((w) => !isValidLiterakiWord(w));
    revertPlacements(state.board, placements);
    state.racks[by] = [...rackBefore];
    state.phase = "play";
    state.pending = undefined;
    if (invalid.length > 0) {
      return { state, turnUid: opp, response: { challenged: true, invalid } };
    }
    return { state, turnUid: uid, response: { challenged: true, valid: true } };
  }

  if (state.phase === "review") throw new GameError("Poczekaj na akceptację lub sprawdzenie słowa.");

  if (action === "pass") {
    state.consecutivePasses += 1;
    const fin = maybeFinishAfterMove(state, uid, ctx.room);
    if (fin) return fin;
    return { state, turnUid: opp };
  }

  if (action === "exchange") {
    const indexes = ctx.body.exchangeIndexes as number[] | undefined;
    if (!Array.isArray(indexes) || indexes.length === 0) throw new GameError("Wybierz płytki do wymiany.");
    if ((state.exchangesLeft[uid] ?? 0) <= 0) throw new GameError("Wykorzystałeś już 3 wymiany w tej partii.");
    if (state.bag.length < 7) throw new GameError("Wymiana możliwa tylko gdy w puli zostaje co najmniej 7 płytek.");
    const rack = [...(state.racks[uid] ?? [])];
    const picked: Tile[] = [];
    for (const i of indexes) {
      if (i < 0 || i >= rack.length) throw new GameError("Nieprawidłowy indeks płytki.");
      picked.push(rack[i]);
    }
    const remaining = rack.filter((_, idx) => !indexes.includes(idx));
    for (let n = 0; n < picked.length && state.bag.length > 0; n++) {
      remaining.push(state.bag.pop()!);
    }
    state.bag.push(...shuffle(picked));
    state.racks[uid] = remaining;
    state.exchangesLeft[uid] = (state.exchangesLeft[uid] ?? 3) - 1;
    state.consecutivePasses = 0;
    return { state, turnUid: opp };
  }

  if (action !== "place") throw new GameError("Nieznana akcja Literaki.");

  const rawPlacements = ctx.body.placements as { r: number; c: number; rackIndex: number; blankLetter?: string }[];
  if (!Array.isArray(rawPlacements)) throw new GameError("Brak układu płytek.");

  const rack = [...(state.racks[uid] ?? [])];
  const placements: { r: number; c: number; tile: Tile; blankAs?: string }[] = [];
  for (const p of rawPlacements) {
    const tile = rack[p.rackIndex];
    if (!tile) throw new GameError("Nieprawidłowa płytka.");
    let blankAs: string | undefined;
    if (tile.blank) {
      blankAs = String(p.blankLetter ?? "A").toUpperCase();
      if (!/^[A-ZĄĆĘŁŃÓŚŹŻ]$/.test(blankAs)) throw new GameError("Wybierz literę dla blanka.");
    }
    placements.push({ r: p.r, c: p.c, tile: { ...tile }, blankAs });
  }

  validatePlacement(state, placements);

  const boardTrial = state.board.map((row) => [...row]);
  applyPlacements(boardTrial, placements, uid);
  const words = collectNewWords(boardTrial, placements);
  for (const w of words) {
    if (w.length < 2) throw new GameError("Słowa muszą mieć co najmniej 2 litery.");
    if (!isValidLiterakiWord(w)) {
      throw new GameError(`„${w}” nie występuje w słowniku języka polskiego.`);
    }
  }

  state.racks[uid] = rack.filter((_, idx) => !rawPlacements.some((p) => p.rackIndex === idx));
  state.board = boardTrial;
  const score = scoreMove(state.board, placements);
  state.scores[uid] = (state.scores[uid] ?? 0) + score;
  state.firstMovePending = false;
  state.consecutivePasses = 0;
  state.phase = "play";
  state.pending = undefined;
  drawFromBag(state, 0);

  const fin = maybeFinishAfterMove(state, uid, ctx.room);
  if (fin) return fin;
  return { state, turnUid: opp, response: { words, score } };
}