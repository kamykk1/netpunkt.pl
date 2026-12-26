import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { useSecretGameSync } from './useSecretGameSync.js';
import { rankLabel } from '@/lib/klondikeSolitaire';
import { SUIT_SYM, suitClass } from '@/components/games/cardUi';

function parse(room) {
  try { return JSON.parse(room.game_state || '{}'); } catch { return {}; }
}

const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308'];

export default function ClassicPackGames({ room, currentUser, opponent, onGameEnd }) {
  const type = room.game_type;
  if (type === 'slownoku') return <Slownoku room={room} currentUser={currentUser} onGameEnd={onGameEnd} />;
  if (type === 'sznap66') return <Sznap66 room={room} currentUser={currentUser} onGameEnd={onGameEnd} />;
  if (type === 'bino') return <Bino room={room} currentUser={currentUser} onGameEnd={onGameEnd} />;
  if (type === 'wyscigi') return <Wyscigi room={room} currentUser={currentUser} onGameEnd={onGameEnd} />;
  if (type === 'pasjans_wyscigowy') return <PasjansWyscigowy room={room} currentUser={currentUser} onGameEnd={onGameEnd} />;
  if (type === 'mlynek') return <Mlynek room={room} currentUser={currentUser} onGameEnd={onGameEnd} />;
  if (type === 'go') return <GridGo room={room} currentUser={currentUser} opponent={opponent} onGameEnd={onGameEnd} />;
  if (type === 'hex') return <GridHex room={room} currentUser={currentUser} opponent={opponent} onGameEnd={onGameEnd} />;
  if (type === 'mankala') return <Mankala room={room} currentUser={currentUser} onGameEnd={onGameEnd} />;
  if (type === 'szogi') return <MiniBoard room={room} currentUser={currentUser} onGameEnd={onGameEnd} label="Szogi" />;
  if (type === 'xiangqi') return <MiniBoard room={room} currentUser={currentUser} onGameEnd={onGameEnd} label="Xiangqi" />;
  return null;
}

function useEndGame(live, currentUser, onGameEnd) {
  const settledRef = useRef(live.status === 'finished');
  useEffect(() => {
    if (live.status !== 'finished' || settledRef.current) return;
    settledRef.current = true;
    onGameEnd?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [live.status, live.winner_id, currentUser?.id, onGameEnd]);
}

function Slownoku({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [guess, setGuess] = useState('');
  const [hand, setHand] = useState({ guesses: [], feedback: [] });
  const [busy, setBusy] = useState(false);
  useEndGame(live, currentUser, onGameEnd);
  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => r && setHand(r)).catch(() => {});
  }, [room.id, live.game_state]);
  const myTurn = live.current_turn === currentUser?.id;
  const submit = async () => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'slownoku', { guess });
      if (res?.room) setLive(res.room);
      setGuess('');
      const h = await gameAction(room.id, 'my_hand');
      if (h) setHand(h);
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-4 max-w-sm mx-auto">
      <p className="text-center text-xs text-slate-500">Słówoku — słownik Literaki (PL), 6 prób, 5 liter z polskimi znakami. Na zmianę.</p>
      {live.status === 'active' && <TurnClock room={live} />}
      <div className="space-y-1">
        {hand.guesses?.map((g, i) => (
          <div key={i} className="flex gap-1 justify-center">
            {g.split('').map((ch, j) => {
              const f = hand.feedback?.[i]?.[j];
              const bg = f === 'g' ? 'bg-emerald-600' : f === 'y' ? 'bg-amber-500' : 'bg-slate-600';
              return <span key={j} className={`${bg} text-white w-8 h-8 flex items-center justify-center rounded font-bold text-sm`}>{ch}</span>;
            })}
          </div>
        ))}
      </div>
      {myTurn && (
        <div className="flex gap-2">
          <Input maxLength={5} value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="5 liter" className="uppercase" lang="pl" />
          <Button disabled={busy || guess.length !== 5} onClick={submit}>OK</Button>
        </div>
      )}
    </div>
  );
}

function Sznap66({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [meta, setMeta] = useState({ hand: [], trump: '', scores: {} });
  const [busy, setBusy] = useState(false);
  useEndGame(live, currentUser, onGameEnd);
  const refresh = () => gameAction(room.id, 'my_hand').then((r) => r && setMeta(r)).catch(() => {});
  useEffect(() => { refresh(); }, [room.id, live.game_state]);
  const play = async (cardIndex) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'sznap66', { sznapAction: 'play', cardIndex });
      if (res?.room) setLive(res.room);
      await refresh();
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  const marriage = async () => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'sznap66', { sznapAction: 'marriage' });
      if (res?.room) setLive(res.room);
      await refresh();
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 text-center">
      <Badge>Atut: {meta.trump} · Ty {meta.scores?.[currentUser?.id] ?? 0} : {meta.scores?.[opponentId(live, currentUser)] ?? 0} · cel 66</Badge>
      {live.status === 'active' && <TurnClock room={live} />}
      <MotionRow className="flex flex-wrap gap-2 justify-center">
        {meta.hand?.map((c, i) => (
          <Button key={i} size="sm" variant="outline" disabled={busy || live.current_turn !== currentUser?.id} onClick={() => play(i)}>{c.r}{suitSym(c.s)}</Button>
        ))}
      </MotionRow>
      <Button size="sm" variant="secondary" disabled={busy} onClick={marriage}>Małżeństwo atutowe (+20)</Button>
    </div>
  );
}

function opponentId(live, user) {
  return live.player1_id === user?.id ? live.player2_id : live.player1_id;
}

function suitSym(s) {
  return { c: '♣', d: '♦', h: '♥', s: '♠' }[s] || s;
}

function Bino({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [meta, setMeta] = useState({ board: [], marks: [], lastCall: null });
  const st = useMemo(() => parse(live), [live.game_state]);
  const callerId = st.players?.[st.caller]?.id;
  useEndGame(live, currentUser, onGameEnd);
  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => r && setMeta(r)).catch(() => {});
  }, [room.id, live.game_state]);
  const call = async () => {
    try {
      const res = await gameAction(room.id, 'bino', { binoAction: 'call' });
      if (res?.room) setLive(res.room);
      if (res?.call) toast.message(`Wylosowano: ${res.call}`);
    } catch (e) { toast.error(e.message); }
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-center text-slate-500">Bino — pierwsza linia na karcie wygrywa. Losuje prowadzący.</p>
      {meta.lastCall != null && <Badge className="mx-auto block w-fit">Ostatni numer: {meta.lastCall}</Badge>}
      <div className="grid grid-cols-5 gap-1 max-w-xs mx-auto">
        {meta.board?.map((n, i) => (
          <div key={i} className={`text-center text-xs py-2 rounded ${meta.marks?.[i] ? 'bg-emerald-200 line-through' : 'bg-slate-100'}`}>{n}</div>
        ))}
      </div>
      {callerId === currentUser?.id && live.status === 'active' && (
        <Button className="mx-auto block" onClick={call}>Losuj numer</Button>
      )}
    </div>
  );
}

function Wyscigi({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [meta, setMeta] = useState({ pos: {}, colors: {}, lastRoll: null });
  const st = useMemo(() => parse(live), [live.game_state]);
  useEndGame(live, currentUser, onGameEnd);
  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => r && setMeta(r)).catch(() => {});
  }, [room.id, live.game_state]);
  const roll = async (boost = 0) => {
    try {
      const res = await gameAction(room.id, 'wyscigi', { wyscigiAction: 'roll', boost });
      if (res?.room) setLive(res.room);
      if (res?.dice) toast.message(`Rzut: ${res.dice}${res.boost ? ' + turbo' : ''}`);
    } catch (e) { toast.error(e.message); }
  };
  const track = meta.track || 40;
  return (
    <div className="space-y-4">
      <p className="text-center text-xs text-slate-500">Wyścigi — 2–4 graczy, meta przy {track} polach.</p>
      {live.status === 'active' && <TurnClock room={live} />}
      <h4 className="text-center text-sm font-semibold">Tor</h4>
      <NavigationTrack st={st} meta={meta} track={track} />
      {live.current_turn === currentUser?.id && (
        <MotionRow className="flex justify-center gap-2">
          <Button onClick={() => roll(0)}>Rzuć kością</Button>
          <Button variant="secondary" onClick={() => roll(1)}>Turbo (+2)</Button>
        </MotionRow>
      )}
      {meta.lastRoll != null && <p className="text-center text-xs">Ostatni rzut: {meta.lastRoll}</p>}
    </div>
  );
}

function PasjansWyscigowy({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [meta, setMeta] = useState({ board: null, progress: [] });
  const [busy, setBusy] = useState(false);
  const [selCol, setSelCol] = useState(null);
  useEndGame(live, currentUser, onGameEnd);

  const refresh = () => gameAction(room.id, 'my_hand').then((r) => r && setMeta(r)).catch(() => {});
  useEffect(() => { refresh(); }, [room.id, live.game_state]);

  const act = async (pasjansAction, extra = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'pasjans_wyscigowy', { pasjansAction, ...extra });
      if (res?.room) setLive(res.room);
      await refresh();
      if (res?.won) toast.success('Wygrana w wyścigu pasjansa!');
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); setSelCol(null); }
  };

  const board = meta.board;
  const waste = board?.waste?.length ? board.waste[board.waste.length - 1] : null;

  return (
    <div className="space-y-4 max-w-xl mx-auto">
      <p className="text-center text-xs text-slate-500">
        Pasjans wyścigowy — każdy ma własną talię. Pierwszy z 52 kartami na stosach wygrywa. Grasz równolegle (bez kolejek).
      </p>
      <div className="space-y-2">
        {meta.progress?.map((p) => (
          <div key={p.id} className="flex items-center gap-2 text-xs">
            <span className={`w-24 truncate ${p.id === currentUser?.id ? 'font-bold text-purple-700' : 'text-slate-600'}`}>
              {p.name}{p.done ? ' 🏆' : ''}
            </span>
            <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500" style={{ width: `${Math.min(100, (p.cards / 52) * 100)}%` }} />
            </div>
            <span className="text-slate-500 w-12 text-right">{p.cards}/52</span>
          </div>
        ))}
      </div>
      {board && (
        <>
          <div className="flex flex-wrap gap-2 justify-center items-center">
            <Button size="sm" disabled={busy} onClick={() => act('stock')}>Dobierz</Button>
            <Button size="sm" variant="outline" disabled={busy || !waste} onClick={() => act('waste_foundation')}>
              Odpad → stos
            </Button>
            {waste && (
              <span className={`px-2 py-1 rounded border bg-white font-bold ${suitClass(waste.suit)}`}>
                {rankLabel(waste.rank)}{SUIT_SYM[waste.suit]}
              </span>
            )}
          </div>
          <div className="flex gap-1 justify-center overflow-x-auto">
            {board.tableau?.map((col, ci) => {
              const top = col[col.length - 1];
              return (
                <button
                  key={ci}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (selCol === null) {
                      if (top?.faceUp) setSelCol(ci);
                    } else if (selCol === ci) {
                      setSelCol(null);
                    } else {
                      act('tableau_tableau', { fromCol: selCol, toCol: ci });
                    }
                  }}
                  className="min-w-[40px] min-h-[56px] rounded border border-slate-300 bg-slate-50 flex items-end justify-center p-1"
                >
                  {top?.faceUp ? (
                    <span className={`text-sm font-bold ${suitClass(top.suit)}`}>{rankLabel(top.rank)}{SUIT_SYM[top.suit]}</span>
                  ) : top ? (
                    <span className="w-full h-12 rounded bg-indigo-800" />
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="flex justify-center gap-2">
            <Button size="sm" variant="secondary" disabled={busy || selCol === null} onClick={() => act('tableau_foundation', { fromCol: selCol })}>
              Kolumna → stos
            </Button>
            <Button size="sm" variant="secondary" disabled={busy || !waste} onClick={() => act('waste_tableau', { toCol: selCol ?? 0 })}>
              Odpad → kolumna
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function NavigationTrack({ st, meta, track }) {
  return (
    <RuntimeTrack players={st.players || []} pos={meta.pos || {}} colors={meta.colors || {}} track={track} />
  );
}

function RuntimeTrack({ players, pos, colors, track }) {
  return (
    <MotionDiv className="relative h-24 bg-slate-200 rounded-lg overflow-hidden mx-auto max-w-lg border border-slate-300">
      <MotionDiv className="absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-200 to-cyan-200" style={{ width: '100%' }} />
      <MotionDiv className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold">META</MotionDiv>
      {players.map((p, i) => {
        const progress = Math.min(1, (pos[p.id] ?? 0) / track);
        return (
          <MotionDiv
            key={p.id}
            title={p.name}
            className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow"
            style={{ left: `calc(${progress * 85 + 2}% )`, background: colors[p.id] || COLORS[i % COLORS.length], top: `${20 + i * 18}%` }}
          />
        );
      })}
    </MotionDiv>
  );
}

const MLYNEK_LAYOUT = [
  { x: 4, y: 4 }, { x: 50, y: 4 }, { x: 96, y: 4 },
  { x: 96, y: 50 },
  { x: 96, y: 96 }, { x: 50, y: 96 }, { x: 4, y: 96 },
  { x: 4, y: 50 },
  { x: 20, y: 20 }, { x: 50, y: 20 }, { x: 80, y: 20 },
  { x: 80, y: 50 },
  { x: 80, y: 80 }, { x: 50, y: 80 }, { x: 20, y: 80 },
  { x: 20, y: 50 },
  { x: 34, y: 34 }, { x: 50, y: 34 }, { x: 66, y: 34 },
  { x: 66, y: 50 },
  { x: 66, y: 66 }, { x: 50, y: 66 }, { x: 34, y: 66 },
  { x: 34, y: 50 },
];

const MLYNEK_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [9, 10, 11], [12, 13, 14], [15, 16, 17],
  [18, 19, 20], [21, 22, 23],
  [0, 9, 18], [1, 10, 19], [2, 11, 20],
  [3, 12, 21], [4, 13, 22], [5, 14, 23],
  [6, 15, 20], [7, 16, 21], [8, 17, 22],
];

function Mlynek({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(null);
  const st = useMemo(() => parse(live), [live.game_state]);
  useEndGame(live, currentUser, onGameEnd);
  const myColor = live.player1_id === currentUser?.id ? 'black' : 'white';
  const myTurn = live.current_turn === currentUser?.id;
  const act = async (body) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'move', body);
      if (res?.room) setLive(res.room);
      setFrom(null);
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  const board = st.board || Array(24).fill(null);
  const onNode = (i) => {
    if (!myTurn || busy) return;
    if (st.mustRemove) {
      if (board[i] && board[i] !== myColor) act({ remove: i });
      return;
    }
    if (st.phase === 'place') {
      if (!board[i]) act({ pos: i });
      return;
    }
    if (from == null) {
      if (board[i] === myColor) setFrom(i);
      return;
    }
    if (i === from) { setFrom(null); return; }
    if (!board[i]) act({ from, to: i });
  };
  const lineSeg = (a, b) => {
    const p = MLYNEK_LAYOUT[a];
    const q = MLYNEK_LAYOUT[b];
    return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
  };
  const segments = [];
  const seen = new Set();
  for (const trio of MLYNEK_LINES) {
    for (let k = 0; k < 3; k++) {
      const a = trio[k];
      const b = trio[(k + 1) % 3];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      segments.push(lineSeg(a, b));
    }
  }
  return (
    <MotionDiv className="space-y-2">
      <p className="text-xs text-center">Młynek — stawianie, potem ruch wzdłuż linii (przy 3 pionach: dowolne pole). Młynek = zbij.</p>
      {live.status === 'active' && <TurnClock room={live} />}
      {st.mustRemove && <Badge className="mx-auto block w-fit">Zdejmij pion przeciwnika (nie z młynka, jeśli są inne)</Badge>}
      {st.phase === 'move' && from != null && <p className="text-xs text-center text-amber-700">Wybierz docelowe pole</p>}
      <div className="relative w-full max-w-md mx-auto aspect-square bg-amber-50/80 border border-amber-200 rounded-lg">
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {segments.map((s, idx) => (
            <line key={idx} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#b45309" strokeWidth="0.6" />
          ))}
        </svg>
        {MLYNEK_LAYOUT.map((pos, i) => {
          const cell = board[i];
          const selected = from === i;
          return (
            <button
              key={i}
              type="button"
              disabled={!myTurn || busy}
              className={`absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full border-2 shadow transition-transform ${selected ? 'ring-2 ring-orange-500 scale-110' : ''} ${cell === 'black' ? 'bg-gray-900 border-gray-700' : cell === 'white' ? 'bg-white border-slate-300' : 'bg-amber-100 border-amber-400 hover:scale-105'}`}
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              onClick={() => onNode(i)}
            />
          );
        })}
      </div>
    </MotionDiv>
  );
}

function GridGo({ room, currentUser, opponent, onGameEnd }) {
  return <GridBoard room={room} currentUser={currentUser} opponent={opponent} onGameEnd={onGameEnd} size={9} title="Go 9×9" />;
}

function GridHex({ room, currentUser, opponent, onGameEnd }) {
  return <GridBoard room={room} currentUser={currentUser} opponent={opponent} onGameEnd={onGameEnd} size={9} title="Hex — czerwony góra↔dół, niebieski lewo↔prawo" hex />;
}

function GridBoard({ room, currentUser, opponent, onGameEnd, size, title, hex }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const st = useMemo(() => parse(live), [live.game_state]);
  const board = st.board || Array.from({ length: size }, () => Array(size).fill(null));
  useEndGame(live, currentUser, onGameEnd);
  const myTurn = live.current_turn === currentUser?.id;
  const place = async (row, col) => {
    if (!myTurn || busy || board[row][col]) return;
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'move', { row, col });
      if (res?.room) setLive(res.room);
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <MotionDiv className="space-y-2">
      <p className="text-xs text-center">{title}</p>
      {live.status === 'active' && <TurnClock room={live} />}
      <MotionDiv className={`grid gap-0.5 mx-auto ${hex ? 'max-w-md' : 'max-w-sm'}`} style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {board.map((row, r) => row.map((cell, c) => (
          <button
            key={`${r}-${c}`}
            type="button"
            disabled={!myTurn || !!cell}
            className={`aspect-square text-[10px] border ${hex ? 'rounded-sm' : ''} ${cell === 'black' || cell === 'red' ? 'bg-gray-900' : cell === 'white' || cell === 'blue' ? 'bg-sky-100' : 'bg-amber-100/50 hover:bg-amber-200'}`}
            onClick={() => place(r, c)}
          />
        )))}
      </MotionDiv>
    </MotionDiv>
  );
}

function Mankala({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const st = useMemo(() => parse(live), [live.game_state]);
  useEndGame(live, currentUser, onGameEnd);
  const isP1 = live.player1_id === currentUser?.id;
  const pits = st.pits || [];
  const sow = async (pit) => {
    try {
      const res = await gameAction(room.id, 'move', { pit });
      if (res?.room) setLive(res.room);
    } catch (e) { toast.error(e.message); }
  };
  const myPits = isP1 ? pits.slice(0, 6) : pits.slice(7, 13);
  return (
    <MotionDiv className="space-y-3">
      <p className="text-xs text-center">Mankala / Kalah — kliknij swój dołek (0–5 od lewej).</p>
      <Badge className="mx-auto block w-fit">Magazyn przeciwnika {isP1 ? pits[13] : pits[6]} · Twój {isP1 ? pits[6] : pits[13]}</Badge>
      <MotionRow className="flex gap-2 justify-center">
        {myPits.map((n, i) => (
          <Button key={i} variant="outline" disabled={live.current_turn !== currentUser?.id || n === 0} onClick={() => sow(i)}>{n}</Button>
        ))}
      </MotionRow>
    </MotionDiv>
  );
}

function MiniBoard({ room, currentUser, onGameEnd, label }) {
  const [live, setLive] = useLiveRoom(room);
  const [from, setFrom] = useState(null);
  const st = useMemo(() => parse(live), [live.game_state]);
  useEndGame(live, currentUser, onGameEnd);
  const board = st.board || [];
  const move = async (toR, toC) => {
    if (from == null) return;
    const [fr, fc] = from;
    try {
      const res = await gameAction(room.id, 'move', { fromR: fr, fromC: fc, toR, toC });
      if (res?.room) setLive(res.room);
    } catch (e) { toast.error(e.message); }
    setFrom(null);
  };
  return (
    <MotionDiv>
      <p className="text-xs text-center mb-2">{label} — kliknij figurę, potem pole docelowe.</p>
      <MotionDiv className="inline-grid gap-1 mx-auto block w-fit">
        {board.map((row, r) => row.map((cell, c) => (
          <button
            key={`${r}-${c}`}
            type="button"
            className={`w-10 h-10 border text-sm ${from && from[0] === r && from[1] === c ? 'ring-2 ring-orange-500' : 'bg-amber-50'}`}
            onClick={() => {
              if (from) move(r, c);
              else if (cell) setFrom([r, c]);
            }}
          >{cell || ''}</button>
        )))}
      </MotionDiv>
    </MotionDiv>
  );
}

function MotionRow({ className, children }) { return <div className={className}>{children}</div>; }
function MotionDiv({ className, children, style }) { return <div className={className} style={style}>{children}</div>; }