import { type Outcome, GameError, toInt, otherPlayer, type Ctx } from "./types.ts";

const GRID = 10;
const SHIP_LENGTHS = [5, 4, 3, 3, 2];

export type Cell = [number, number];
type Shot = { r: number; c: number; hit: boolean };

function randomInt(max: number): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] % max;
}

function randomFleet(): Cell[] {
  const occupied = new Set<string>();
  const cells: Cell[] = [];
  for (const len of SHIP_LENGTHS) {
    let placed = false;
    for (let attempt = 0; attempt < 500 && !placed; attempt++) {
      const horiz = randomInt(2) === 0;
      const r = randomInt(GRID - (horiz ? 0 : len - 1));
      const c = randomInt(GRID - (horiz ? len - 1 : 0));
      const shipCells: Cell[] = [];
      for (let i = 0; i < len; i++) shipCells.push(horiz ? [r, c + i] : [r + i, c]);
      const clash = shipCells.some(([sr, sc]) => {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (occupied.has(`${sr + dr},${sc + dc}`)) return true;
        }
        return false;
      });
      if (!clash) {
        shipCells.forEach(([sr, sc]) => occupied.add(`${sr},${sc}`));
        cells.push(...shipCells);
        placed = true;
      }
    }
    if (!placed) throw new GameError("Nie udało się rozstawić statków. Spróbuj ponownie.");
  }
  return cells;
}

async function loadFleets(ctx: Ctx): Promise<Record<string, Cell[]>> {
  const { data, error } = await ctx.admin
    .from("game_room_secrets")
    .select("fleets")
    .eq("room_id", ctx.room.id)
    .maybeSingle();
  if (error) throw error;
  return (data?.fleets ?? {}) as Record<string, Cell[]>;
}

export async function battleshipPlaceFleet(ctx: Ctx): Promise<Outcome> {
  const { room, uid, state, body } = ctx;
  if (uid !== room.player1_id && uid !== room.player2_id) throw new GameError("Nie jesteś uczestnikiem tej gry.");
  if (state.phase !== "setup") throw new GameError("Rozstawianie statków już się zakończyło.");
  if (state.ready?.[uid]) throw new GameError("Twoja flota jest już ustawiona.");

  // A client-supplied fleet is only used when it passes full validation
  // (ship sizes, straight lines, board bounds, no touching even diagonally).
  const validated = body.ships != null ? validateFleet(body.ships) : null;
  if (body.ships != null && !validated) throw new GameError("Nieprawidłowe rozstawienie statków.");

  const fleets = await loadFleets(ctx);
  const fleet = (validated ?? randomFleet()).flat();
  fleets[uid] = fleet;
  const { error } = await ctx.admin
    .from("game_room_secrets")
    .upsert({ room_id: room.id, fleets }, { onConflict: "room_id" });
  if (error) throw error;

  const ready = { ...(state.ready ?? {}), [uid]: true };
  const bothReady = !!room.player1_id && !!room.player2_id && ready[room.player1_id] && ready[room.player2_id];
  const nextState = bothReady
    ? { ...state, ready, phase: "playing", shots: { [room.player1_id as string]: [], [room.player2_id as string]: [] } }
    : { ...state, ready };

  return {
    state: nextState,
    turnUid: bothReady ? room.player1_id : null,
    response: { ships: toShips(fleet) },
  };
}

// Fleets are stored flat, ship by ship in SHIP_LENGTHS order. A legacy entry
// from before client placement keeps that order, so grouping is recoverable.
function toShips(fleet: unknown): Cell[][] {
  // Grouped input (array of ships, each an array of cells): cell is [r, c],
  // so a ship is [ [..], .. ] — depth 2. A flat fleet's first element is a
  // single cell (depth 1) and must be re-grouped by SHIP_LENGTHS.
  if (Array.isArray(fleet) && Array.isArray((fleet[0] as unknown[] | undefined)?.[0])) {
    return fleet as Cell[][];
  }
  const flat = (fleet ?? []) as Cell[];
  const ships: Cell[][] = [];
  let i = 0;
  for (const len of SHIP_LENGTHS) {
    ships.push(flat.slice(i, i + len));
    i += len;
  }
  return ships;
}

function validateFleet(input: unknown): Cell[][] | null {
  if (!Array.isArray(input) || input.length !== SHIP_LENGTHS.length) return null;
  const lengths = input.map((s) => (Array.isArray(s) ? s.length : -1)).sort((a, b) => b - a);
  const expected = [...SHIP_LENGTHS].sort((a, b) => b - a);
  if (lengths.some((l, i) => l !== expected[i])) return null;

  const occupied = new Set<string>();
  for (const raw of input) {
    if (!Array.isArray(raw)) return null;
    const cells: Cell[] = [];
    for (const cell of raw) {
      if (!Array.isArray(cell) || cell.length !== 2) return null;
      const r = Number(cell[0]);
      const c = Number(cell[1]);
      if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= GRID || c < 0 || c >= GRID) return null;
      cells.push([r, c]);
    }
    const rs = new Set(cells.map(([r]) => r));
    const cs = new Set(cells.map(([, c]) => c));
    if (rs.size !== 1 && cs.size !== 1) return null;
    const lineCoords = cells.map(([r, c]) => (rs.size === 1 ? c : r)).sort((a, b) => a - b);
    for (let i = 1; i < lineCoords.length; i++) {
      if (lineCoords[i] !== lineCoords[i - 1] + 1) return null;
    }
    for (const [sr, sc] of cells) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (occupied.has(`${sr + dr},${sc + dc}`)) return null;
        }
      }
    }
    cells.forEach(([sr, sc]) => occupied.add(`${sr},${sc}`));
  }
  return input.map((ship) => (ship as unknown[]).map((cell) => [Number(cell[0]), Number(cell[1])] as Cell));
}

export async function battleshipFire(ctx: Ctx): Promise<Outcome> {
  const { room, uid, state, body } = ctx;
  if (state.phase !== "playing") throw new GameError("Gra jeszcze się nie rozpoczęła.");
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const r = toInt(body.r, 0, GRID - 1, "Nieprawidłowe pole.");
  const c = toInt(body.c, 0, GRID - 1, "Nieprawidłowe pole.");

  const shots: Record<string, Shot[]> = state.shots ?? {};
  const mine = shots[uid] ?? [];
  if (mine.some((s) => s.r === r && s.c === c)) throw new GameError("Tam już strzelałeś.");

  const opp = otherPlayer(room, uid);
  const fleets = await loadFleets(ctx);
  const oppFleet = fleets[opp] ?? [];
  const hit = oppFleet.some(([sr, sc]) => sr === r && sc === c);
  const nextMine = [...mine, { r, c, hit }];
  const nextShots = { ...shots, [uid]: nextMine };
  const allSunk = oppFleet.every(([sr, sc]) => nextMine.some((s) => s.hit && s.r === sr && s.c === sc));

  const nextState = { ...state, shots: nextShots };
  if (allSunk) {
    return { state: nextState, turnUid: null, finished: true, winnerId: uid, response: { hit } };
  }
  return { state: nextState, turnUid: opp, response: { hit } };
}

export async function battleshipMyBoard(ctx: Ctx): Promise<Record<string, unknown>> {
  const { room, uid, state } = ctx;
  if (uid !== room.player1_id && uid !== room.player2_id) throw new GameError("Nie jesteś uczestnikiem tej gry.");
  const fleets = await loadFleets(ctx);
  const opp = otherPlayer(room, uid);
  const oppShips = toShips(fleets[opp] ?? []);
  const myShots = (state.shots?.[uid] ?? []) as Shot[];
  const oppSunk = oppShips
    .filter((ship) => ship.every(([r, c]) => myShots.some((s) => s.hit && s.r === r && s.c === c)))
    .flat();
  return { ships: fleets[uid] ?? [], shots: state.shots ?? {}, opp_sunk: oppSunk };
}
