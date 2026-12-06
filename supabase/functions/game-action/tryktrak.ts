import { GameError, type Ctx, type Outcome } from "./types.ts";

const TARGET = 100;

export type TryktrakState = {
  engine: "tryktrak";
  players: [{ id: string; name: string }, { id: string; name: string }];
  distance: [number, number];
  /** Ostatni rzut [kostka1, kostka2]. */
  lastRoll: [number, number] | null;
  /** 0 lub 1 — kto ma turę. */
  currentSeat: 0 | 1;
  round: number;
};

export function initTryktrak(p1: string, p2: string, names?: { p1?: string; p2?: string }): TryktrakState {
  return {
    engine: "tryktrak",
    players: [
      { id: p1, name: names?.p1 ?? "Gracz 1" },
      { id: p2, name: names?.p2 ?? "Gracz 2" },
    ],
    distance: [0, 0],
    lastRoll: null,
    currentSeat: 0,
    round: 1,
  };
}

function rollDice(): [number, number] {
  const a = (crypto.getRandomValues(new Uint32Array(1))[0] % 6) + 1;
  const b = (crypto.getRandomValues(new Uint32Array(1))[0] % 6) + 1;
  return [a, b];
}

function moveAmount(roll: [number, number]): number {
  if (roll[0] === roll[1]) return roll[0] + roll[1] + roll[0] + roll[1];
  return roll[0] + roll[1];
}

export function tryktrakMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as TryktrakState;
  return {
    distance: st.distance,
    lastRoll: st.lastRoll,
    target: TARGET,
    players: st.players,
  };
}

export function tryktrakAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as TryktrakState;
  const action = String(body.tryktrakAction ?? "roll");
  const seat = state.currentSeat;
  const cur = state.players[seat];
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");

  if (action === "roll") {
    const roll = rollDice();
    const steps = moveAmount(roll);
    state.distance[seat] += steps;
    state.lastRoll = roll;

    if (state.distance[seat] >= TARGET) {
      return { state, turnUid: null, finished: true, winnerId: uid, response: { roll, steps } };
    }

    if (state.distance[1 - seat] >= TARGET) {
      const opp = state.players[1 - seat];
      return { state, turnUid: null, finished: true, winnerId: opp.id };
    }

    state.currentSeat = (1 - seat) as 0 | 1;
    state.round += 1;
    const next = state.players[state.currentSeat];
    return { state, turnUid: next.id, finished: false, response: { roll, steps } };
  }

  throw new GameError("Dozwolony ruch: roll.");
}