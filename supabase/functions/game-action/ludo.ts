import { GameError, toInt, type Ctx, type Outcome } from "./types.ts";

const MAIN_PATH: [number, number][] = [
  [13,6],[12,6],[11,6],[10,6],[9,6],[8,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0],[6,0],
  [6,1],[6,2],[6,3],[6,4],[6,5],[6,6],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],
  [0,8],[1,8],[2,8],[3,8],[4,8],[5,8],
  [6,8],[6,9],[6,10],[6,11],[6,12],[6,13],
  [6,14],[7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],[8,8],
  [9,8],[10,8],[11,8],[12,8],[13,8],
  [14,8],[14,7],
];

const COLOR_ENTRY: Record<string, number> = { r: 0, g: 13, b: 26, y: 39 };
const COLOR_ORDER = ["r", "g", "b", "y"];
const SAFE = new Set([0, 8, 13, 18, 26, 34, 39, 44]);
const FINISH_STEPS = 58;
const HOME_COL: Record<string, [number, number][]> = {
  r: [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]],
  g: [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  b: [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  y: [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
};

type Player = { id: string; name: string; color: string };
type Pieces = Record<string, number[]>;

function positionFor(color: string, steps: number): [number, number] | null {
  if (steps < 0) return null;
  if (steps >= FINISH_STEPS) return [7, 7];
  if (steps >= 52) return HOME_COL[color][steps - 52];
  return MAIN_PATH[(COLOR_ENTRY[color] + steps) % 52];
}

function movablePieces(pieces: Pieces, color: string, dice: number): number[] {
  const out: number[] = [];
  (pieces[color] ?? []).forEach((steps, idx) => {
    if (steps >= FINISH_STEPS) return;
    if (steps < 0) { if (dice === 6) out.push(idx); return; }
    if (steps + dice <= FINISH_STEPS) out.push(idx);
  });
  return out;
}

function nextColor(players: Player[], color: string): string {
  const idx = players.findIndex((p) => p.color === color);
  return players[(idx + 1) % players.length].color;
}

function playerForColor(players: Player[], color: string): Player {
  const p = players.find((x) => x.color === color);
  if (!p) throw new GameError("Nieprawidłowy stan gry.");
  return p;
}

export function ludoSeat(state: { players?: Player[]; pieces?: Pieces; currentTurnColor?: string | null }, player: { id: string; name: string }) {
  const players: Player[] = [...(state.players ?? [])];
  const color = COLOR_ORDER[players.length];
  if (!color) throw new GameError("Pokój jest już pełny.");
  players.push({ id: player.id, name: player.name, color });
  return {
    players,
    pieces: { ...(state.pieces ?? {}), [color]: [-1, -1, -1, -1] },
    dice: null,
    currentTurnColor: state.currentTurnColor ?? null,
  };
}

export function ludoSkipTurn(state: { players: Player[]; pieces: Pieces; currentTurnColor: string; dice: number | null }): Outcome {
  const next = nextColor(state.players, state.currentTurnColor);
  return {
    state: { ...state, dice: null, currentTurnColor: next },
    turnUid: playerForColor(state.players, next).id,
  };
}

function rollDie(): number {
  return (crypto.getRandomValues(new Uint32Array(1))[0] % 6) + 1;
}

export async function ludoRoll(ctx: Ctx): Promise<Outcome> {
  const { uid, state } = ctx;
  const players: Player[] = state.players;
  const me = players.find((p) => p.id === uid);
  if (!me) throw new GameError("Nie jesteś uczestnikiem tej gry.");
  if (state.currentTurnColor !== me.color) throw new GameError("Nie twoja kolej.");
  if (state.dice !== null) throw new GameError("Najpierw wykonaj ruch.");

  const dice = rollDie();
  if (movablePieces(state.pieces, me.color, dice).length === 0) {
    const passed = ludoSkipTurn({ ...state, dice: null });
    return { ...passed, response: { dice, passed: true } };
  }
  return { state: { ...state, dice }, turnUid: uid, response: { dice, passed: false } };
}

export async function ludoMove(ctx: Ctx): Promise<Outcome> {
  const { uid, state, body } = ctx;
  const players: Player[] = state.players;
  const me = players.find((p) => p.id === uid);
  if (!me) throw new GameError("Nie jesteś uczestnikiem tej gry.");
  if (state.currentTurnColor !== me.color) throw new GameError("Nie twoja kolej.");
  if (state.dice === null) throw new GameError("Najpierw rzuć kostką.");
  const piece = toInt(body.piece, 0, 3, "Nieprawidłowy pionek.");
  const dice: number = state.dice;
  if (!movablePieces(state.pieces, me.color, dice).includes(piece)) {
    throw new GameError("Tym pionkiem nie można teraz ruszyć.");
  }

  const pieces: Pieces = {};
  players.forEach((p) => { pieces[p.color] = [...state.pieces[p.color]]; });
  const old = pieces[me.color][piece];
  const newSteps = old < 0 ? 0 : old + dice;
  pieces[me.color][piece] = newSteps;

  if (newSteps < 52 && !SAFE.has((COLOR_ENTRY[me.color] + newSteps) % 52)) {
    const landing = positionFor(me.color, newSteps);
    players.forEach(({ color }) => {
      if (color === me.color) return;
      pieces[color] = pieces[color].map((s) => {
        if (s < 0 || s >= 52) return s;
        const pos = positionFor(color, s);
        return pos && landing && pos[0] === landing[0] && pos[1] === landing[1] ? -1 : s;
      });
    });
  }

  const allDone = pieces[me.color].every((s) => s >= FINISH_STEPS);
  if (allDone) {
    return {
      state: { ...state, pieces, dice: null },
      turnUid: null,
      finished: true,
      winnerId: uid,
    };
  }

  const keepTurn = dice === 6 && newSteps < FINISH_STEPS;
  const next = keepTurn ? me.color : nextColor(players, me.color);
  return {
    state: { ...state, pieces, dice: null, currentTurnColor: next },
    turnUid: playerForColor(players, next).id,
  };
}
