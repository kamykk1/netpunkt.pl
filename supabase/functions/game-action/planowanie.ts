import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

const TARGET = 20;

type Res = { wood: number; gold: number; stone: number };

export type PlanowanieState = {
  engine: "planowanie";
  players: SeatPlayer[];
  resources: Record<string, Res>;
  points: Record<string, number>;
  currentSeat: number;
  actionsLeft: number;
  round: number;
};

const BUILD_COST: Res = { wood: 2, gold: 1, stone: 1 };
const BUILD_POINTS = 3;
export function planowanieJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 6);
}

function emptyRes(): Res {
  return { wood: 1, gold: 1, stone: 1 };
}

export function initPlanowanie(players: SeatPlayer[]): PlanowanieState {
  if (players.length < 2) throw new GameError("Planowanie wymaga co najmniej 2 graczy.");
  const resources: Record<string, Res> = {};
  const points: Record<string, number> = {};
  for (const p of players) {
    resources[p.id] = emptyRes();
    points[p.id] = 0;
  }
  return {
    engine: "planowanie",
    players,
    resources,
    points,
    currentSeat: 0,
    actionsLeft: 2,
    round: 1,
  };
}

function seatPlayer(state: PlanowanieState, seat: number) {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new GameError("Nieprawidłowy gracz.");
  return p;
}

function canPay(res: Res, cost: Res): boolean {
  return res.wood >= cost.wood && res.gold >= cost.gold && res.stone >= cost.stone;
}

function pay(res: Res, cost: Res) {
  res.wood -= cost.wood;
  res.gold -= cost.gold;
  res.stone -= cost.stone;
}

function addRes(res: Res, delta: Res) {
  res.wood += delta.wood;
  res.gold += delta.gold;
  res.stone += delta.stone;
}

function startTurn(state: PlanowanieState, uid: string) {
  const res = state.resources[uid];
  addRes(res, { wood: 1, gold: 1, stone: 1 });
  state.actionsLeft = 2;
}

function endTurnIfNeeded(state: PlanowanieState, uid: string): Outcome | null {
  if (state.actionsLeft > 0) {
    return { state, turnUid: uid, finished: false };
  }
  state.currentSeat = (state.currentSeat + 1) % state.players.length;
  state.round += 1;
  const next = seatPlayer(state, state.currentSeat);
  startTurn(state, next.id);
  for (const p of state.players) {
    if ((state.points[p.id] ?? 0) >= TARGET) {
      return { state, turnUid: null, finished: true, winnerId: p.id };
    }
  }
  return { state, turnUid: next.id, finished: false, response: { newTurn: true } };
}

export function planowanieMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as PlanowanieState;
  return {
    resources: st.resources[ctx.uid],
    points: st.points,
    actionsLeft: st.actionsLeft,
    target: TARGET,
  };
}

export function planowanieAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as PlanowanieState;
  const cur = seatPlayer(state, state.currentSeat);
  if (cur.id !== uid) throw new GameError("Nie twoja kolej.");
  const action = String(body.planowanieAction ?? "");

  if (action === "gather") {
    if (state.actionsLeft <= 0) throw new GameError("Brak akcji w tej turze.");
    const kind = String(body.resource ?? "wood") as keyof Res;
    if (!["wood", "gold", "stone"].includes(kind)) throw new GameError("Surowiec: wood, gold, stone.");
    const delta: Res = { wood: 0, gold: 0, stone: 0 };
    delta[kind] = 2;
    addRes(state.resources[uid], delta);
    state.actionsLeft -= 1;
    const cont = endTurnIfNeeded(state, uid);
    if (cont) return cont;
    return { state, turnUid: uid, finished: false };
  }

  if (action === "build") {
    if (state.actionsLeft <= 0) throw new GameError("Brak akcji w tej turze.");
    const res = state.resources[uid];
    if (!canPay(res, BUILD_COST)) throw new GameError("Koszt budowy: 2 drewno, 1 złoto, 1 kamień.");
    pay(res, BUILD_COST);
    state.points[uid] = (state.points[uid] ?? 0) + BUILD_POINTS;
    state.actionsLeft -= 1;
    if ((state.points[uid] ?? 0) >= TARGET) {
      return { state, turnUid: null, finished: true, winnerId: uid };
    }
    const cont = endTurnIfNeeded(state, uid);
    if (cont) return cont;
    return { state, turnUid: uid, finished: false };
  }

  if (action === "end_turn") {
    state.actionsLeft = 0;
    const cont = endTurnIfNeeded(state, uid);
    if (cont) return cont;
    return { state, turnUid: uid, finished: false };
  }

  throw new GameError("Akcje: gather, build, end_turn.");
}