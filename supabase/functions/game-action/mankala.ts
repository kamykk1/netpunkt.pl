import { GameError, otherPlayer, type Ctx, type Outcome } from "./types.ts";

/** 6 dołków + magazyn na gracza: indeksy 0-5 gracz 1, 6 magazyn P1, 7-12 gracz 2, 13 magazyn P2 */
export function initMankala() {
  return { engine: "mankala", pits: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0] };
}

function sow(pits: number[], start: number): number {
  let idx = start;
  let stones = pits[idx];
  pits[idx] = 0;
  while (stones > 0) {
    idx = (idx + 1) % 14;
    if (idx === 6 || idx === 13) continue;
    pits[idx]++;
    stones--;
  }
  return idx;
}

export function mankalaMove(ctx: Ctx): Outcome {
  const { room, uid, body } = ctx;
  if (room.current_turn !== uid) throw new GameError("Nie twoja kolej.");
  const st = structuredClone(ctx.state) as ReturnType<typeof initMankala>;
  const pit = Number(body.pit);
  const isP1 = uid === room.player1_id;
  if (!Number.isInteger(pit) || pit < 0 || pit > 5) throw new GameError("Wybierz dołek 0-5.");
  const local = isP1 ? pit : pit + 7;
  if (st.pits[local] === 0) throw new GameError("Pusty dołek.");
  const end = sow(st.pits, local);
  const myStore = isP1 ? 6 : 13;
  const oppStore = isP1 ? 13 : 6;
  const oppStart = isP1 ? 7 : 0;

  if (end === myStore) {
    return { state: st, turnUid: uid };
  }
  if (end >= oppStart && end < oppStart + 6 && st.pits[end] === 1) {
    const mirror = oppStart + (oppStart + 5 - end);
    st.pits[myStore] += st.pits[end] + st.pits[mirror];
    st.pits[end] = 0;
    st.pits[mirror] = 0;
  }

  const p1Empty = st.pits.slice(0, 6).every((n) => n === 0);
  const p2Empty = st.pits.slice(7, 13).every((n) => n === 0);
  if (p1Empty || p2Empty) {
    for (let i = 0; i < 6; i++) {
      st.pits[6] += st.pits[i];
      st.pits[13] += st.pits[i + 7];
      st.pits[i] = 0;
      st.pits[i + 7] = 0;
    }
    const winner = st.pits[6] === st.pits[13] ? null : st.pits[6] > st.pits[13] ? room.player1_id : room.player2_id;
    return { state: st, turnUid: null, finished: true, winnerId: winner };
  }
  return { state: st, turnUid: otherPlayer(room, uid) };
}