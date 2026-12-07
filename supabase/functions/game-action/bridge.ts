import { GameError, type Ctx, type Outcome } from "./types.ts";
import {
  cardGameJoin, deck52, removeCard, shuffle, strength52, type Card, type SeatPlayer, type Suit, winnerOfTrick,
} from "./cards.ts";

type Strain = "c" | "d" | "h" | "s" | "nt";
const STRAIN_ORDER: Strain[] = ["c", "d", "h", "s", "nt"];

export type BridgeState = {
  engine: "bridge";
  players: SeatPlayer[];
  hands: Record<string, Card[]>;
  teams: Record<string, 0 | 1>;
  phase: "auction" | "play";
  contract: { level: number; strain: Strain; declarerId: string } | null;
  highBid: { level: number; strain: Strain; playerId: string } | null;
  auctionSeat: number;
  passesSinceBid: number;
  teamTricks: [number, number];
  trick: { leader: string; plays: { player: string; card: Card }[] };
};

export function bridgeJoin(state: { players?: SeatPlayer[] }, player: { id: string; name: string }) {
  return cardGameJoin(state, player, 4);
}

export function initBridge(players: SeatPlayer[]): BridgeState {
  if (players.length !== 4) throw new GameError("Brydż wymaga 4 graczy.");
  const deck = shuffle(deck52());
  const hands: Record<string, Card[]> = {};
  let i = 0;
  for (const p of players) {
    hands[p.id] = deck.slice(i, i + 13);
    i += 13;
  }
  const teams: Record<string, 0 | 1> = {};
  for (const p of players) teams[p.id] = (p.seat % 2) as 0 | 1;
  return {
    engine: "bridge",
    players,
    hands,
    teams,
    phase: "auction",
    contract: null,
    highBid: null,
    auctionSeat: 0,
    passesSinceBid: 0,
    teamTricks: [0, 0],
    trick: { leader: players[0].id, plays: [] },
  };
}

function teamOf(state: BridgeState, uid: string): 0 | 1 {
  return state.teams[uid] ?? 0;
}

function beatsBid(a: { level: number; strain: Strain }, b: { level: number; strain: Strain } | null): boolean {
  if (!b) return a.level >= 1 && a.level <= 7;
  if (a.level > b.level) return true;
  if (a.level < b.level) return false;
  return STRAIN_ORDER.indexOf(a.strain) > STRAIN_ORDER.indexOf(b.strain);
}

function nextPlayer(state: BridgeState, afterId: string): string {
  const order = state.players.map((p) => p.id);
  return order[(order.indexOf(afterId) + 1) % 4];
}

function expectedPlayer(state: BridgeState): string {
  if (state.trick.plays.length === 0) return state.trick.leader;
  return nextPlayer(state, state.trick.plays[state.trick.plays.length - 1].player);
}

function trumpOf(state: BridgeState): Suit | null {
  if (!state.contract || state.contract.strain === "nt") return null;
  return state.contract.strain as Suit;
}

export function bridgeMyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as unknown as BridgeState;
  return {
    hand: st.hands[ctx.uid] ?? [],
    team: teamOf(st, ctx.uid),
    phase: st.phase,
    contract: st.contract,
    highBid: st.highBid,
  };
}

export function bridgeAction(ctx: Ctx): Outcome {
  const { uid, body } = ctx;
  const state = structuredClone(ctx.state) as unknown as BridgeState;

  if (state.phase === "auction") {
    const me = state.players.find((p) => p.id === uid);
    if (!me || me.seat !== state.auctionSeat) throw new GameError("Nie twoja kolej licytacji.");
    const pass = body.pass === true || body.bridgeAction === "pass";

    if (pass) {
      state.passesSinceBid += 1;
      if (!state.highBid && state.passesSinceBid >= 4) {
        const fresh = initBridge(state.players);
        return { state: fresh, turnUid: fresh.players[0].id, finished: false, response: { redeal: true } };
      }
      if (state.highBid && state.passesSinceBid >= 3) {
        state.contract = {
          level: state.highBid.level,
          strain: state.highBid.strain,
          declarerId: state.highBid.playerId,
        };
        state.phase = "play";
        const declarer = state.contract.declarerId;
        const declSeat = state.players.find((p) => p.id === declarer)!.seat;
        const leader = state.players.find((p) => p.seat === (declSeat + 1) % 4)!;
        state.trick = { leader: leader.id, plays: [] };
        return { state, turnUid: leader.id, finished: false, response: { contract: state.contract } };
      }
    } else {
      const level = Number(body.level ?? 0);
      const strain = String(body.strain ?? "") as Strain;
      if (!STRAIN_ORDER.includes(strain) || level < 1 || level > 7) {
        throw new GameError("Kontrakt: poziom 1–7 i kolor (c,d,h,s,nt).");
      }
      const candidate = { level, strain, playerId: uid };
      if (!beatsBid(candidate, state.highBid)) throw new GameError("Kontrakt musi być wyższy od poprzedniego.");
      state.highBid = candidate;
      state.passesSinceBid = 0;
    }

    state.auctionSeat = (state.auctionSeat + 1) % 4;
    const next = state.players.find((p) => p.seat === state.auctionSeat)!;
    return { state, turnUid: next.id, finished: false };
  }

  if (expectedPlayer(state) !== uid) throw new GameError("Nie twoja kolej.");
  const suit = String(body.suit ?? "");
  const rank = String(body.rank ?? "");
  const hand = state.hands[uid];
  const card = removeCard(hand, suit, rank);
  const lead = state.trick.plays[0]?.card.suit;
  const trump = trumpOf(state);

  if (state.trick.plays.length > 0 && lead) {
    const hasLead = hand.some((c) => c.suit === lead);
    if (hasLead && card.suit !== lead) {
      hand.push(card);
      throw new GameError("Musisz dołożyć do koloru.");
    }
  }

  state.trick.plays.push({ player: uid, card });

  if (state.trick.plays.length < 4) {
    return { state, turnUid: nextPlayer(state, uid), finished: false, response: { hand } };
  }

  const winner = winnerOfTrick(state.trick.plays, trump, strength52);
  const t = teamOf(state, winner);
  state.teamTricks[t] += 1;

  const allEmpty = state.players.every((p) => state.hands[p.id].length === 0);
  if (!allEmpty) {
    state.trick = { leader: winner, plays: [] };
    return { state, turnUid: winner, finished: false, response: { hand } };
  }

  const contract = state.contract!;
  const declTeam = teamOf(state, contract.declarerId);
  const defTeam = (declTeam === 0 ? 1 : 0) as 0 | 1;
  const need = 6 + contract.level;
  const made = state.teamTricks[declTeam] >= need;
  const winnerId = made
    ? state.players.find((p) => teamOf(state, p.id) === declTeam)!.id
    : state.players.find((p) => teamOf(state, p.id) === defTeam)!.id;

  return {
    state,
    turnUid: null,
    finished: true,
    winnerId,
    response: { teamTricks: state.teamTricks, contractMade: made },
  };
}