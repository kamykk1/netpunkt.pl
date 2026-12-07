import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

const TARGET = 50;

export type KulkiState = {
  engine: "kulki";
  players: SeatPlayer[];
  scores: Record<string, number>;
  currentSeat: number;
};

export function kulkiJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 4);
}

export function initKulki(players: SeatPlayer[]): KulkiState {
  if (players.length < 2) throw new GameError("Kulki wymagają co najmniej 2 graczy.");
  const scores: Record<string, number> = {};
  for (const p of players) scores[p.id] = 0;
  return { engine: "kulki", players, scores, currentSeat: 0 };
}

function seatPlayer(state: KulkiState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

export function kulkiMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as KulkiState;
  return { scores: st.scores, target: TARGET };
}

export function kulkiAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as KulkiState;
  const cur = seatPlayer(state, state.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");

  const power = Math.min(10, Math.max(1, Number(body.power ?? 5)));
  const lane = Math.min(8, Math.max(1, Number(body.lane ?? 4)));
  const roll = (crypto.getRandomValues(new Uint32Array(1))[0] % 100) / 100;
  const hitChance = 0.15 + power * 0.07 - Math.abs(lane - 4) * 0.02;
  const hit = roll < hitChance;
  let points = 0;
  if (hit) points = power + (lane === 4 ? 3 : 0);

  state.scores[uid] = (state.scores[uid] ?? 0) + points;
  if ((state.scores[uid] ?? 0) >= TARGET) {
    return { state, turnUid: null, finished: true, winnerId: uid, response: { hit, points } };
  }
  state.currentSeat = (state.currentSeat + 1) % state.players.length;
  const next = seatPlayer(state, state.currentSeat);
  return { state, turnUid: next.id, finished: false, response: { hit, points, lane, power } };
}