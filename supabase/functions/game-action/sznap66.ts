import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";

const SUITS = ["c", "d", "h", "s"] as const;
const RANKS = ["9", "10", "J", "Q", "K", "A"] as const;
const VAL: Record<string, number> = { "9": 0, "10": 10, J: 2, Q: 3, K: 4, A: 11 };

type Card = { s: string; r: string };

function deck24(): Card[] {
  const d: Card[] = [];
  for (const s of SUITS) for (const r of RANKS) d.push({ s, r });
  return d.sort(() => (crypto.getRandomValues(new Uint32Array(1))[0] % 2) - 0.5);
}

export function initSznap66(p1: string, p2: string) {
  const talia = deck24();
  const trump = talia[talia.length - 1].s;
  return {
    engine: "sznap66",
    trump,
    hands: { [p1]: talia.slice(0, 6), [p2]: talia.slice(6, 12) },
    trick: null as null | { leader: string; card: Card; leadSuit: string },
    scores: { [p1]: 0, [p2]: 0 },
    leader: p1,
    marriageUsed: { [p1]: false, [p2]: false },
  };
}

function cardVal(c: Card, trump: string) {
  if (c.r === "A" && c.s === trump) return 11;
  if (c.r === "10" && c.s === trump) return 10;
  return VAL[c.r] ?? 0;
}

function beats(a: Card, b: Card, trump: string, lead: string) {
  if (a.s === b.s) {
    return RANKS.indexOf(a.r as typeof RANKS[number]) > RANKS.indexOf(b.r as typeof RANKS[number]);
  }
  if (a.s === trump) return true;
  if (b.s === trump) return false;
  return a.s === lead;
}

export function sznap66MyHand(ctx: Ctx): Record<string, unknown> {
  const st = ctx.state as Record<string, unknown>;
  const hands = st.hands as Record<string, Card[]>;
  return {
    hand: hands[ctx.uid] ?? [],
    trump: st.trump,
    scores: st.scores,
    trick: st.trick,
    leader: st.leader,
  };
}

export function sznap66Action(ctx: Ctx): Outcome {
  const { uid, room, body } = ctx;
  const st = structuredClone(ctx.state) as ReturnType<typeof initSznap66>;
  const sub = String(body.sznapAction ?? "play");
  const hands = st.hands as Record<string, Card[]>;

  if (sub === "marriage") {
    const h = hands[uid];
    const trump = st.trump;
    const hasKQ = h?.some((c) => c.s === trump && c.r === "K") && h?.some((c) => c.s === trump && c.r === "Q");
    if (!hasKQ || st.marriageUsed[uid]) throw new GameError("Brak małżeństwa atutowego.");
    st.scores[uid] += 20;
    st.marriageUsed[uid] = true;
    if (st.scores[uid] >= 66) return { state: st, turnUid: null, finished: true, winnerId: uid };
    return { state: st, turnUid: uid };
  }

  const idx = Number(body.cardIndex);
  if (!Number.isInteger(idx) || !hands[uid]?.[idx]) throw new GameError("Wybierz kartę.");
  const card = hands[uid].splice(idx, 1)[0];

  if (!st.trick) {
    st.trick = { leader: uid, card, leadSuit: card.s };
    return { state: st, turnUid: otherPlayer(room, uid) };
  }

  const lead = st.trick;
  const won = beats(card, lead.card, st.trump, lead.leadSuit) ? uid : lead.leader;
  const points = cardVal(lead.card, st.trump) + cardVal(card, st.trump);
  st.scores[won] = (st.scores[won] ?? 0) + points;
  st.trick = null;
  st.leader = won;

  if (st.scores[won] >= 66) {
    return { state: st, turnUid: null, finished: true, winnerId: won };
  }
  const p1 = room.player1_id!;
  const p2 = room.player2_id!;
  if (!hands[p1]?.length && !hands[p2]?.length) {
    const w = st.scores[p1] >= st.scores[p2] ? p1 : p2;
    return { state: st, turnUid: null, finished: true, winnerId: w };
  }
  return { state: st, turnUid: won };
}