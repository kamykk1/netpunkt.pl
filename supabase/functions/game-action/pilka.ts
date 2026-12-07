import { GameError, type Ctx, type Outcome } from "./types.ts";
import { cardGameJoin, type SeatPlayer } from "./cards.ts";

const DIRS = ["left", "center", "right"] as const;
type Dir = (typeof DIRS)[number];

export type PilkaState = {
  engine: "pilka";
  players: SeatPlayer[];
  teams: Record<string, 0 | 1>;
  score: [number, number];
  round: number;
  phase: "shoot" | "save";
  shooterId: string;
  keeperId: string;
  pendingShot?: Dir;
};

export function pilkaJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 6);
}

export function initPilka(players: SeatPlayer[]): PilkaState {
  if (players.length < 2) throw new GameError("Piłka wymaga co najmniej 2 graczy.");
  const teams: Record<string, 0 | 1> = {};
  for (const p of players) teams[p.id] = (p.seat % 2) as 0 | 1;
  const shooter = players[0].id;
  const keeper = players[1]?.id ?? players[0].id;
  return {
    engine: "pilka",
    players,
    teams,
    score: [0, 0],
    round: 1,
    phase: "shoot",
    shooterId: shooter,
    keeperId: keeper,
  };
}

function teamOf(state: PilkaState, uid: string): 0 | 1 {
  return state.teams[uid] ?? 0;
}

function opponentTeam(t: 0 | 1): 0 | 1 {
  return t === 0 ? 1 : 0;
}

function parseDir(s: string): Dir {
  if (!DIRS.includes(s as Dir)) throw new GameError("Kierunek: left, center, right.");
  return s as Dir;
}

function nextShooterKeeper(state: PilkaState): { shooter: string; keeper: string } {
  const idx = state.players.findIndex((p) => p.id === state.shooterId);
  const nextShooter = state.players[(idx + 1) % state.players.length].id;
  const team = teamOf(state, nextShooter);
  const keeper = state.players.find((p) => teamOf(state, p.id) !== team)?.id ?? state.players[0].id;
  return { shooter: nextShooter, keeper };
}

export function pilkaMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as PilkaState;
  return {
    team: teamOf(st, ctx.uid),
    score: st.score,
    phase: st.phase,
    shooterId: st.shooterId,
    keeperId: st.keeperId,
  };
}

export function pilkaAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as PilkaState;
  const action = String(body.pilkaAction ?? "");
  const shootDir = body.shootDir ? parseDir(String(body.shootDir)) : null;
  const saveDir = body.saveDir ? parseDir(String(body.saveDir)) : null;

  if (state.phase === "shoot") {
    if (uid !== state.shooterId) throw new GameError("Teraz strzelec.");
    if (action !== "shoot" || !shootDir) throw new GameError("Wybierz kierunek strzału.");
    state.phase = "save";
    state.pendingShot = shootDir;
    return { state, turnUid: state.keeperId, finished: false, response: { phase: "save" } };
  }

  if (state.phase === "save") {
    if (uid !== state.keeperId) throw new GameError("Teraz bramkarz.");
    if (action !== "save" || !saveDir) throw new GameError("Wybierz parowanie.");
    const shot = state.pendingShot;
    if (!shot) throw new GameError("Brak strzału.");
    const goal = shot !== saveDir;
    if (goal) {
      const t = teamOf(state, state.shooterId);
      state.score[t] += 1;
    }
    state.pendingShot = undefined;

    const max = Math.max(state.score[0], state.score[1]);
    if (max >= 5) {
      const winTeam = state.score[0] >= 5 ? 0 : 1;
      const winner = state.players.find((p) => teamOf(state, p.id) === winTeam)!.id;
      return { state, turnUid: null, finished: true, winnerId: winner, response: { goal } };
    }

    const { shooter, keeper } = nextShooterKeeper(state);
    state.shooterId = shooter;
    state.keeperId = keeper;
    state.phase = "shoot";
    state.round += 1;
    return { state, turnUid: shooter, finished: false, response: { goal, phase: "shoot" } };
  }

  throw new GameError("shoot / save.");
}