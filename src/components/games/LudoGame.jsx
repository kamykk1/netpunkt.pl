import React, { useState, useEffect, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { motion } from 'framer-motion';
import { Dices, UserPlus, Copy } from 'lucide-react';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';

// ─── Board definition (15×15 grid) ───────────────────────────────────────────
const MAIN_PATH = [
  {r:13,c:6},{r:12,c:6},{r:11,c:6},{r:10,c:6},{r:9,c:6},{r:8,c:6},
  {r:8,c:5},{r:8,c:4},{r:8,c:3},{r:8,c:2},{r:8,c:1},{r:8,c:0},
  {r:7,c:0},{r:6,c:0},
  {r:6,c:1},{r:6,c:2},{r:6,c:3},{r:6,c:4},{r:6,c:5},{r:6,c:6},
  {r:5,c:6},{r:4,c:6},{r:3,c:6},{r:2,c:6},{r:1,c:6},{r:0,c:6},
  {r:0,c:7},
  {r:0,c:8},{r:1,c:8},{r:2,c:8},{r:3,c:8},{r:4,c:8},{r:5,c:8},
  {r:6,c:8},{r:6,c:9},{r:6,c:10},{r:6,c:11},{r:6,c:12},{r:6,c:13},
  {r:6,c:14},{r:7,c:14},{r:8,c:14},
  {r:8,c:13},{r:8,c:12},{r:8,c:11},{r:8,c:10},{r:8,c:9},{r:8,c:8},
  {r:9,c:8},{r:10,c:8},{r:11,c:8},{r:12,c:8},{r:13,c:8},
  {r:14,c:8},{r:14,c:7},
];

const COLOR_ENTRY = { r: 0, g: 13, b: 26, y: 39 };

const HOME_COL = {
  r: [{r:13,c:7},{r:12,c:7},{r:11,c:7},{r:10,c:7},{r:9,c:7},{r:8,c:7}],
  g: [{r:7,c:1},{r:7,c:2},{r:7,c:3},{r:7,c:4},{r:7,c:5},{r:7,c:6}],
  b: [{r:1,c:7},{r:2,c:7},{r:3,c:7},{r:4,c:7},{r:5,c:7},{r:6,c:7}],
  y: [{r:7,c:13},{r:7,c:12},{r:7,c:11},{r:7,c:10},{r:7,c:9},{r:7,c:8}],
};
const FINISH = {r:7,c:7};

const SAFE_INDICES = new Set([0,8,13,18,26,34,39,44]);

const HOME_BASE = {
  r: [{r:11,c:1},{r:11,c:3},{r:13,c:1},{r:13,c:3}],
  g: [{r:1,c:1},{r:1,c:3},{r:3,c:1},{r:3,c:3}],
  b: [{r:1,c:11},{r:1,c:13},{r:3,c:11},{r:3,c:13}],
  y: [{r:11,c:11},{r:11,c:13},{r:13,c:11},{r:13,c:13}],
};

const PLAYER_COLORS = {
  r: { bg:'bg-red-500',   border:'border-red-500',   text:'text-red-500',    glow:'rgba(239,68,68,0.6)',  label:'Czerwony' },
  g: { bg:'bg-green-500', border:'border-green-500', text:'text-green-400',  glow:'rgba(34,197,94,0.6)',  label:'Zielony' },
  b: { bg:'bg-blue-500',  border:'border-blue-500',  text:'text-blue-600',   glow:'rgba(59,130,246,0.6)', label:'Niebieski' },
  y: { bg:'bg-yellow-400',border:'border-yellow-400',text:'text-yellow-600', glow:'rgba(234,179,8,0.6)',  label:'Żółty' },
};

const COLOR_ORDER = ['r', 'g', 'b', 'y'];

function getPosForColor(color, steps) {
  if (steps < 0) return null;
  if (steps >= 58) return FINISH;
  if (steps >= 52) return HOME_COL[color][steps - 52];
  return MAIN_PATH[(COLOR_ENTRY[color] + steps) % 52];
}

function buildCellTypes() {
  const types = {};
  const key = (r, c) => `${r},${c}`;
  for (let r = 9; r <= 14; r++) for (let c = 0; c <= 5; c++)  types[key(r,c)] = 'home_r';
  for (let r = 0; r <= 5;  r++) for (let c = 0; c <= 5; c++)  types[key(r,c)] = 'home_g';
  for (let r = 0; r <= 5;  r++) for (let c = 9; c <= 14; c++) types[key(r,c)] = 'home_b';
  for (let r = 9; r <= 14; r++) for (let c = 9; c <= 14; c++) types[key(r,c)] = 'home_y';
  MAIN_PATH.forEach(({r,c}) => { types[key(r,c)] = 'path'; });
  Object.entries(HOME_COL).forEach(([color, cells]) => {
    cells.forEach(({r,c}) => { types[key(r,c)] = `homecol_${color}`; });
  });
  types[key(FINISH.r, FINISH.c)] = 'finish';
  return types;
}
const CELL_TYPES = buildCellTypes();

const PATH_INDEX = new Map(MAIN_PATH.map((p, i) => [`${p.r},${p.c}`, i]));

function getMovable(pcs, color, d) {
  if (!pcs?.[color] || d == null) return [];
  return pcs[color].reduce((acc, steps, idx) => {
    if (steps >= 58) return acc;
    if (steps < 0) { if (d === 6) acc.push(idx); return acc; }
    if (steps + d <= 58) acc.push(idx);
    return acc;
  }, []);
}

function parseState(room) {
  try {
    return room.game_state ? JSON.parse(room.game_state) : null;
  } catch {
    return null;
  }
}

function buildPlayerList(room) {
  const list = [];
  if (room.player1_id) list.push({ id: room.player1_id, name: room.player1_name || room.player1_email || 'Gracz 1', color: COLOR_ORDER[0] });
  if (room.player2_id) list.push({ id: room.player2_id, name: room.player2_name || room.player2_email || 'Gracz 2', color: COLOR_ORDER[1] });
  return list;
}

export default function LudoGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const state = parseState(live);
  const maxPlayers = live.max_players || 2;
  const players = state?.players?.length ? state.players : buildPlayerList(live);
  const pieces = state?.pieces ?? {};
  const dice = state?.dice ?? null;
  const currentTurnColor = state?.currentTurnColor ?? null;
  const myColor = players.find(p => p.id === currentUser?.id)?.color ?? null;
  const amInGame = myColor !== null;
  const canJoin = !amInGame && players.length < maxPlayers && live.status === 'waiting';
  const waitingForPlayers = live.status === 'waiting';
  const finished = live.status === 'finished';
  const won = finished && live.winner_id === currentUser?.id;
  const isMyTurn = live.status === 'active' && myColor !== null && currentTurnColor === myColor;
  const movable = useMemo(
    () => (isMyTurn ? getMovable(pieces, myColor, dice) : []),
    [isMyTurn, pieces, myColor, dice],
  );
  const winnerName = finished ? players.find(p => p.id === live.winner_id)?.name : null;

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(won, false);
  }, [finished, won]);

  const run = async (action, payload) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, action, payload);
      setLive(res.room);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = () => run('join');
  const handleRoll = () => run('roll');
  const handleMovePiece = (pieceIdx) => {
    if (!movable.includes(pieceIdx) || busy) return;
    run('move', { piece: pieceIdx });
  };

  const pieceMap = useMemo(() => {
    const map = {};
    players.forEach(({ color }) => {
      (pieces[color] || []).forEach((steps, idx) => {
        const pos = steps < 0 ? HOME_BASE[color][idx] : getPosForColor(color, steps);
        if (!pos) return;
        const k = `${pos.r},${pos.c}`;
        (map[k] ||= []).push({ color, idx });
      });
    });
    return map;
  }, [players, pieces]);

  const currentTurnPlayer = players.find(p => p.color === currentTurnColor);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 px-1">
        {players.map(p => {
          const isMe = p.id === currentUser?.id;
          const isTurn = live.status === 'active' && p.color === currentTurnColor;
          return (
            <div key={p.color} className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs ${isTurn ? PLAYER_COLORS[p.color].border + '/60 bg-slate-200/60' : 'border-slate-200 bg-slate-100/50'}`}>
              <div className={`w-2.5 h-2.5 rounded-full ${PLAYER_COLORS[p.color].bg}`} />
              <span className={isMe ? 'text-slate-900 font-semibold' : 'text-slate-500'}>{isMe ? 'Ty' : p.name}</span>
            </div>
          );
        })}
        {Array.from({ length: Math.max(0, maxPlayers - players.length) }).map((_, i) => (
          <div key={`empty-${i}`} className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-dashed border-slate-300/40 text-xs text-slate-600">
            <div className={`w-2.5 h-2.5 rounded-full ${PLAYER_COLORS[COLOR_ORDER[players.length + i]].bg} opacity-30`} />
            <span>Oczekuje...</span>
          </div>
        ))}
      </div>

      {waitingForPlayers && (
        <div className="rounded-xl bg-slate-100/80 border border-slate-300 p-3 text-center space-y-2">
          <p className="text-slate-600 text-sm">Oczekiwanie na graczy ({players.length}/{maxPlayers})</p>
          {canJoin && (
            <Button size="sm" onClick={handleJoin} disabled={busy} className="bg-emerald-600 hover:bg-emerald-700">
              <UserPlus className="w-4 h-4 mr-1" /> Dołącz do gry
            </Button>
          )}
          <Button size="sm" variant="outline" className="border-slate-300 text-slate-500 bg-transparent ml-2"
            onClick={() => { const url = `${window.location.origin}${window.location.pathname}?join_room=${room.id}`; navigator.clipboard.writeText(url); toast.success('Link skopiowany!'); }}>
            <Copy className="w-3.5 h-3.5 mr-1" /> Kopiuj link zaproszenia
          </Button>
        </div>
      )}

      {live.status === 'active' && <TurnClock room={live} />}

      <div className="relative mx-auto select-none" style={{ width: 'min(360px,100%)', aspectRatio: '1' }}>
        <div className="grid w-full h-full rounded-lg overflow-hidden border-2 border-slate-300 shadow-2xl"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(15,1fr)' }}>
          {Array.from({ length: 225 }, (_, raw) => {
            const r = Math.floor(raw / 15), c = raw % 15;
            const k = `${r},${c}`;
            const ct = CELL_TYPES[k] || '';
            const pcs = pieceMap[k] || [];
            const isSafe = SAFE_INDICES.has(PATH_INDEX.get(k));

            const bgClass =
              ct === 'home_r' ? 'bg-red-900/60' :
              ct === 'home_g' ? 'bg-green-900/60' :
              ct === 'home_b' ? 'bg-blue-900/60' :
              ct === 'home_y' ? 'bg-yellow-900/50' :
              ct === 'path'   ? 'bg-stone-200' :
              ct === 'homecol_r' ? 'bg-red-300/80' :
              ct === 'homecol_g' ? 'bg-green-300/80' :
              ct === 'homecol_b' ? 'bg-blue-300/80' :
              ct === 'homecol_y' ? 'bg-yellow-200/80' :
              ct === 'finish'    ? 'bg-gradient-to-br from-yellow-300 to-amber-400' :
              'bg-slate-100';

            return (
              <div key={raw} className={`relative flex items-center justify-center ${bgClass}`} style={{ aspectRatio: '1' }}>
                {isSafe && ct === 'path' && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="text-[6px] text-slate-500 opacity-50">★</span>
                  </div>
                )}
                {pcs.length === 0 && ['r','g','b','y'].map(color => (
                  ct === `home_${color}` && HOME_BASE[color].some(p => p.r === r && p.c === c) ? (
                    <div key={color} className={`w-[65%] h-[65%] rounded-full border-2 ${PLAYER_COLORS[color].border}/30 ${PLAYER_COLORS[color].bg}/20`} />
                  ) : null
                ))}
                {pcs.map((piece, pi) => {
                  const canMove = piece.color === myColor && movable.includes(piece.idx);
                  return (
                    <motion.div
                      key={`${piece.color}-${piece.idx}`}
                      className={`absolute flex items-center justify-center rounded-full
                        ${PLAYER_COLORS[piece.color].bg}
                        ${canMove ? 'ring-2 ring-yellow-400 ring-offset-1 ring-offset-transparent cursor-pointer' : ''}
                      `}
                      style={{
                        width: `${pcs.length > 1 ? 52 : 70}%`,
                        height: `${pcs.length > 1 ? 52 : 70}%`,
                        zIndex: 10 + pi,
                        transform: pcs.length > 1 ? `translate(${(pi % 2) * 44 - 22}%,${Math.floor(pi / 2) * 44 - 22}%)` : 'none',
                        boxShadow: canMove ? `0 0 8px ${PLAYER_COLORS[piece.color].glow}` : 'none',
                      }}
                      animate={canMove ? { scale: [1, 1.15, 1] } : { scale: 1 }}
                      transition={canMove ? { duration: 0.8, repeat: Infinity } : {}}
                      onClick={canMove ? () => handleMovePiece(piece.idx) : undefined}
                    >
                      <span className="text-slate-900 text-[7px] font-bold leading-none">{piece.idx + 1}</span>
                    </motion.div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-center gap-4">
        <div className={`w-14 h-14 rounded-xl flex items-center justify-center text-lg font-bold
          ${dice !== null ? 'bg-white shadow-lg text-slate-900' : 'bg-slate-100 border-2 border-slate-300 text-slate-500'}`}>
          {busy && isMyTurn && dice === null ? <Dices className="w-6 h-6 animate-spin" /> : dice ?? <Dices className="w-6 h-6" />}
        </div>

        {live.status === 'active' && !finished && isMyTurn && (
          dice === null ? (
            <Button onClick={handleRoll} disabled={busy} className="bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold px-6">
              {busy ? 'Rzucam...' : 'Rzuć kostką'}
            </Button>
          ) : movable.length > 0 ? (
            <p className="text-slate-600 text-sm">Kliknij pionek ({movable.length} ruchów)</p>
          ) : (
            <p className="text-slate-500 text-sm animate-pulse">Brak ruchów...</p>
          )
        )}
        {live.status === 'active' && !finished && !isMyTurn && (
          <p className="text-slate-500 text-sm">
            Tura: <span className={`font-semibold ${currentTurnPlayer ? PLAYER_COLORS[currentTurnColor]?.text : 'text-slate-900'}`}>
              {currentTurnPlayer ? (currentTurnPlayer.id === currentUser?.id ? 'Ty' : currentTurnPlayer.name) : '—'}
            </span>
          </p>
        )}
      </div>

      <div className={`grid gap-2 ${players.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
        {players.map(({ color, id, name }) => {
          const done = (pieces[color] || []).filter(s => s >= 58).length;
          const isMe = id === currentUser?.id;
          return (
            <div key={color} className={`rounded-xl p-2 border ${PLAYER_COLORS[color].border}/30 bg-slate-100/60 text-center`}>
              <p className={`text-xs font-semibold ${PLAYER_COLORS[color].text}`}>{isMe ? 'Ty' : name}</p>
              <div className="flex items-center justify-center gap-0.5 mt-1">
                {(pieces[color] || [-1,-1,-1,-1]).map((s, i) => (
                  <div key={i} className={`w-2.5 h-2.5 rounded-full border
                    ${s >= 58 ? `${PLAYER_COLORS[color].bg} border-transparent` : s >= 0 ? `${PLAYER_COLORS[color].bg}/50 border-slate-400` : 'bg-slate-200 border-slate-300'}`}
                  />
                ))}
              </div>
              <p className="text-[9px] text-slate-500 mt-0.5">{done}/4</p>
            </div>
          );
        })}
      </div>

      {finished && (
        <div className="text-center py-2">
          <p className="text-xl font-bold text-slate-900">
            {won ? 'Wygrałeś!' : `Wygrał ${winnerName || 'przeciwnik'}!`}
          </p>
        </div>
      )}
    </div>
  );
}
