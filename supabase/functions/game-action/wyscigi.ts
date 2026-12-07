import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

const TRACK = 40;
const COLORS = ["red", "blue", "green", "yellow"];

export type WyscigiState = {
  engine: "wyscigi";
  players: SeatPlayer[];
  pos: Record<string, number>;
  colors: Record<string, string>;
  lastRoll: number | null;
  currentSeat: number;
};

export function wyscigiJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 4);
}

export function initWyscigi(players: SeatPlayer[]): WyscigiState {
  if (players.length < 2) throw new GameError("Wyścigi: min. 2 graczy.");
  const pos: Record<string, number> = {};
  const colors: Record<string, string> = {};
  players.forEach((p, i) => {
    pos[p.id] = 0;
    colors[p.id] = COLORS[i % COLORS.length];
  });
  return { engine: "wyscigi", players, pos, colors, lastRoll: null, currentSeat: 0 };
}

function seatPlayer(state: WyscigiState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

function rollDice() {
  return (crypto.getRandomValues(new Uint32Array(1))[0] % 6) + 1;
}

export function wyscigiMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as WyscigiState;
  return { pos: st.pos, colors: st.colors, lastRoll: st.lastRoll, track: TRACK };
}

export function wyscigiAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const st = structuredClone(ctx.state) as unknown as WyscigiState;
  const cur = seatPlayer(st, st.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");
  const action = String(body.wyscigiAction ?? "roll");

  if (action === "roll") {
    const dice = rollDice();
    const boost = Number(body.boost ?? 0) === 1 ? 2 : 0;
    st.lastRoll = dice;
    st.pos[uid] = Math.min(TRACK, (st.pos[uid] ?? 0) + dice + boost);
    if (st.pos[uid] >= TRACK) {
      return { state: st, turnUid: null, finished: true, winnerId: uid, response: { dice, boost } };
    }
    st.currentSeat = (st.currentSeat + 1) % st.players.length;
    const next = seatPlayer(st, st.currentSeat);
    return { state: st, turnUid: next.id, finished: false, response: { dice, boost } };
  }
  throw new GameError("roll");
}