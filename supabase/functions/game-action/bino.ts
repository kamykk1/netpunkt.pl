import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

function randCard() {
  return crypto.getRandomValues(new Uint32Array(1))[0] % 75 + 1;
}

function makeCard() {
  const nums = new Set<number>();
  while (nums.size < 24) nums.add(randCard());
  return Array.from(nums);
}

export type BinoState = {
  engine: "bino";
  players: SeatPlayer[];
  boards: Record<string, number[]>;
  marks: Record<string, boolean[]>;
  caller: number;
  lastCall: number | null;
  lineWin: string | null;
};

export function binoJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 8);
}

export function initBino(players: SeatPlayer[]): BinoState {
  if (players.length < 2) throw new GameError("Bingo wymaga min. 2 graczy.");
  const boards: Record<string, number[]> = {};
  const marks: Record<string, boolean[]> = {};
  for (const p of players) {
    boards[p.id] = makeCard();
    marks[p.id] = Array(25).fill(false);
  }
  return {
    engine: "bino",
    players,
    boards,
    marks,
    caller: 0,
    lastCall: null,
    lineWin: null,
  };
}

function seatPlayer(state: BinoState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

function hasLine(marks: boolean[]) {
  const lines = [
    [0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24],
    [0, 5, 10, 15, 20], [1, 6, 11, 16, 21], [2, 7, 12, 17, 22], [3, 8, 13, 18, 23], [4, 9, 14, 19, 24],
    [0, 6, 12, 18, 24], [4, 8, 12, 16, 20],
  ];
  return lines.some((ln) => ln.every((i) => marks[i]));
}

export function binoMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as BinoState;
  return {
    board: st.boards[ctx.uid],
    marks: st.marks[ctx.uid],
    lastCall: st.lastCall,
    lineWin: st.lineWin,
  };
}

export function binoAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const st = structuredClone(ctx.state) as unknown as BinoState;
  const action = String(body.binoAction ?? "");

  if (action === "call") {
    const cur = seatPlayer(st, st.caller);
    if (cur.id !== uid) throw new GameError("Tylko prowadzący losuje.");
    st.lastCall = randCard();
    for (const p of st.players) {
      const board = st.boards[p.id];
      const marks = st.marks[p.id];
      board.forEach((n, i) => {
        if (n === st.lastCall) marks[i] = true;
      });
      if (hasLine(marks) && !st.lineWin) st.lineWin = p.id;
    }
    if (st.lineWin) {
      return { state: st, turnUid: null, finished: true, winnerId: st.lineWin };
    }
    st.caller = (st.caller + 1) % st.players.length;
    const next = seatPlayer(st, st.caller);
    return { state: st, turnUid: next.id, finished: false, response: { call: st.lastCall } };
  }

  throw new GameError("call — losuj numer.");
}