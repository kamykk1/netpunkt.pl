import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { gameAction } from '@/api/gameActions';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ship, Crosshair, Target, RotateCw, Trash2, Check } from 'lucide-react';
import UserAvatar from '@/components/profile/UserAvatar.jsx';
import TurnClock from '@/components/games/TurnClock.jsx';
import { playerLabel } from '@/lib/playerDisplay';

const GRID = 10;
const COLS = Array.from({ length: GRID }, (_, i) => String.fromCharCode(65 + i));
const SHIP_LENGTHS = [5, 4, 3, 3, 2];
const SHIP_NAMES = { 5: 'Lotniskowiec (5)', 4: 'Krążownik (4)', 3: 'Niszczyciel (3)', 2: 'Kuter (2)' };

const createEmptyGrid = () => Array(GRID).fill(null).map(() => Array(GRID).fill(null));

const playerName = (u) => playerLabel(u, 'Przeciwnik');

function shipCells(ship) {
  const cells = [];
  for (let i = 0; i < ship.len; i++) cells.push(ship.horiz ? [ship.r, ship.c + i] : [ship.r + i, ship.c]);
  return cells;
}

function inBounds(ship) {
  return ship.horiz ? ship.c + ship.len <= GRID && ship.r < GRID : ship.r + ship.len <= GRID && ship.c < GRID;
}

function touches(existing, ship) {
  const occupied = new Set(existing.flatMap((s) => shipCells(s).map(([r, c]) => `${r},${c}`)));
  return shipCells(ship).some(([r, c]) => {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (occupied.has(`${r + dr},${c + dc}`)) return true;
    }
    return false;
  });
}

function canPlace(existing, ship) {
  return inBounds(ship) && !touches(existing, ship);
}

function randomPlacement() {
  const placed = [];
  for (const len of SHIP_LENGTHS) {
    for (let attempt = 0; attempt < 300; attempt++) {
      const ship = { r: Math.floor(Math.random() * GRID), c: Math.floor(Math.random() * GRID), len, horiz: Math.random() < 0.5 };
      if (canPlace(placed, ship)) { placed.push(ship); break; }
    }
  }
  return placed;
}

function normalizeShips(ships) {
  if (!Array.isArray(ships) || ships.length === 0) return [];
  // Already grouped: array of ships, each an array of [r, c] cells.
  if (ships.every((s) => Array.isArray(s) && Array.isArray(s[0]))) return ships;
  // Legacy flat list of cells: group back into ships by SHIP_LENGTHS order.
  const grouped = [];
  let i = 0;
  for (const len of SHIP_LENGTHS) {
    grouped.push(ships.slice(i, i + len));
    i += len;
  }
  return grouped;
}

function BoardShell({ children }) {
  return (
    <div className="w-full max-w-[26rem] mx-auto">
      <div
        className="grid gap-[3px] rounded-xl bg-sky-100/70 border border-sky-200 shadow-inner p-2 w-full"
        style={{ gridTemplateColumns: `1.1em repeat(${GRID}, minmax(0, 1fr))` }}
      >
        {children}
      </div>
    </div>
  );
}

function LabelCell({ children }) {
  return (
    <span className="aspect-square min-w-0 flex items-center justify-center text-[10px] sm:text-xs font-semibold text-sky-700/70 select-none">
      {children}
    </span>
  );
}

function PlacementBoard({ ships, hovered, hoverValid, onCellEnter, onCellClick, onCellLeave }) {
  const shipCellSet = new Set(ships.flatMap((s) => shipCells(s).map(([r, c]) => `${r},${c}`)));
  const hoverCells = hovered ? shipCells(hovered).map(([r, c]) => `${r},${c}`) : [];
  return (
    <BoardShell>
      <LabelCell />
      {COLS.map((t) => (
        <LabelCell key={t}>{t}</LabelCell>
      ))}
      {Array.from({ length: GRID }, (_, r) => (
        <React.Fragment key={r}>
          <LabelCell>{r + 1}</LabelCell>
          {Array.from({ length: GRID }, (_, c) => {
            const isHover = hoverCells.includes(`${r},${c}`);
            const cls = isHover
              ? (hoverValid ? 'bg-emerald-400' : 'bg-red-400')
              : shipCellSet.has(`${r},${c}`) ? 'bg-slate-600 shadow-sm' : 'bg-sky-200/50';
            return (
              <button
                key={c}
                type="button"
                onMouseEnter={() => onCellEnter(r, c)}
                onClick={() => onCellClick(r, c)}
                className={`aspect-square min-w-0 rounded-[4px] transition-colors ${cls} ${isHover ? '' : 'hover:bg-sky-300/60'}`}
              />
            );
          })}
        </React.Fragment>
      ))}
    </BoardShell>
  );
}

function BoardGrid({ grid, onFire, myTurn, busy, myBoard }) {
  return (
    <BoardShell>
      <LabelCell />
      {COLS.map((t) => (
        <LabelCell key={t}>{t}</LabelCell>
      ))}
      {grid.map((row, r) => (
        <React.Fragment key={r}>
          <LabelCell>{r + 1}</LabelCell>
          {row.map((cell, c) => {
            const clickable = !myBoard && cell === 'unknown' && myTurn && !busy;
            return (
              <button
                key={c}
                type="button"
                onClick={() => clickable && onFire(r, c)}
                disabled={!clickable}
                className={`aspect-square min-w-0 rounded-[4px] flex items-center justify-center transition-all ${
                  clickable ? 'hover:scale-105 hover:ring-2 hover:ring-cyan-500 cursor-crosshair' : 'cursor-default'
                } ${
                  cell === 'ship'    ? 'bg-slate-600 shadow-sm' :
                  cell === 'hit'     ? 'bg-orange-500 shadow-sm' :
                  cell === 'miss'    ? 'bg-white/90' :
                  cell === 'sunk'    ? 'bg-slate-800 shadow-sm' :
                  cell === 'unknown' ? 'bg-sky-200/50' :
                                       'bg-sky-50'
                }`}
              >
                {cell === 'hit' && <Crosshair className="w-3 h-3 text-white" strokeWidth={2.5} />}
                {cell === 'sunk' && <Ship className="w-3 h-3 text-white" strokeWidth={2.5} />}
                {cell === 'miss' && <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />}
              </button>
            );
          })}
        </React.Fragment>
      ))}
    </BoardShell>
  );
}

export default function BattleshipGame({ room, currentUser, opponent, onGameEnd }) {
  const isPlayer1 = room?.player1_id === currentUser?.id;
  const oppUid = isPlayer1 ? room?.player2_id : room?.player1_id;
  const [myShips, setMyShips] = useState([]); // grouped: [[r,c],...] per ship
  const [myFleet, setMyFleet] = useState([]); // manual placement editor
  const [shots, setShots] = useState({});
  const [oppSunk, setOppSunk] = useState([]);
  const [phase, setPhase] = useState('setup');
  const [ready, setReady] = useState(false);
  const [myTurn, setMyTurn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [placingShip, setPlacingShip] = useState(null); // {len, horiz}
  const [hovered, setHovered] = useState(null);
  const hoverValidRef = useRef(false);
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;
  const settledRef = useRef(false);

  const applyRoom = (row) => {
    let s = null;
    try { s = row.game_state ? JSON.parse(row.game_state) : null; } catch {}
    setPhase(s?.phase ?? 'setup');
    setShots(s?.shots ?? {});
    setReady(!!s?.ready?.[currentUser?.id]);
    setMyTurn(row.status === 'active' && row.current_turn === currentUser?.id);
    if (row.status === 'finished' && !settledRef.current) {
      settledRef.current = true;
      onGameEndRef.current?.(row.winner_id === currentUser?.id);
    }
  };

  useEffect(() => {
    if (room?.id) applyRoom(room);
  }, [room]);

  useEffect(() => {
    if (!room?.id) return undefined;
    let cancelled = false;
    gameAction(room.id, 'my_board')
      .then((res) => {
        if (cancelled) return;
        setMyShips(normalizeShips(res.ships));
        setOppSunk(res.opp_sunk ?? []);
      })
      .catch((e) => { if (!cancelled) toast.error(e.message); });
    return () => { cancelled = true; };
  }, [room?.id]);

  const confirmFleet = async () => {
    setBusy(true);
    try {
      const ships = myFleet.map((s) => shipCells(s));
      const res = await gameAction(room.id, 'place_fleet', { ships });
      setMyShips(normalizeShips(res.ships ?? []));
      applyRoom(res.room);
      setPlacingShip(null);
      setHovered(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const autoPlace = () => {
    setMyFleet(randomPlacement());
    setPlacingShip(null);
    setHovered(null);
  };

  const clearFleet = () => {
    setMyFleet([]);
    setPlacingShip(null);
    setHovered(null);
  };

  const hoverPlacement = (r, c) => {
    const len = placingShip ? placingShip.len : 0;
    if (!len) return null;
    const ship = { r, c, len, horiz: placingShip.horiz ?? false };
    return { ship, valid: canPlace(myFleet, ship) };
  };

  const onCellEnter = (r, c) => {
    const h = hoverPlacement(r, c);
    setHovered(h ? h.ship : null);
    hoverValidRef.current = h ? h.valid : false;
  };

  const onCellClick = (r, c) => {
    const h = hoverPlacement(r, c);
    if (!h) return;
    if (!h.valid) { toast.error('Statek nie może być poza planszą ani dotykać innego (nawet rogiem).'); return; }
    setMyFleet((f) => [...f, h.ship]);
    setPlacingShip(null);
    setHovered(null);
  };

  const removeShipAt = (r, c) => {
    setMyFleet((f) => f.filter((s) => !shipCells(s).some(([sr, sc]) => sr === r && sc === c)));
  };

  const fire = async (r, c) => {
    if (!myTurn || busy || phase !== 'playing') return;
    if (shots[currentUser?.id]?.some((s) => s.r === r && s.c === c)) return;
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'fire', { r, c });
      applyRoom(res.room);
      if (res.room.status !== 'finished') toast(res.hit ? 'Trafiony!' : 'Pudło!');
      if (res.hit) {
        gameAction(room.id, 'my_board')
          .then((b) => setOppSunk(b.opp_sunk ?? []))
          .catch(() => {});
      }
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  // My board: own ships + opponent's shots on me (sunk cells marked separately).
  const myGrid = createEmptyGrid();
  myShips.forEach((ship) => ship.forEach(([r, c]) => { myGrid[r][c] = 'ship'; }));
  (shots[oppUid] ?? []).forEach(({ r, c, hit }) => { myGrid[r][c] = hit ? 'hit' : 'miss'; });
  const sunkSet = new Set(oppSunk.map(([r, c]) => `${r},${c}`));

  // Opponent board: only my shots (unknown elsewhere), sunk ships in own color.
  const oppGrid = createEmptyGrid();
  oppGrid.forEach((row) => row.fill('unknown'));
  (shots[currentUser?.id] ?? []).forEach(({ r, c, hit }) => {
    oppGrid[r][c] = hit ? (sunkSet.has(`${r},${c}`) ? 'sunk' : 'hit') : 'miss';
  });

  const finished = room?.status === 'finished';
  const won = room?.winner_id === currentUser?.id;
  const fleetComplete = myFleet.length === SHIP_LENGTHS.length;

  if (phase === 'setup') {
    return (
      <div className="space-y-5">
        <TurnClock room={room} />
        <div className="text-center space-y-4">
          <p className="text-slate-600 text-sm">
            {ready ? 'Oczekiwanie na przeciwnika…' : fleetComplete ? 'Flota gotowa — zatwierdź, aby zagrać.' : 'Ustaw statki: wybierz statek, najedź na planszę i kliknij, aby postawić. Kliknij postawiony statek, aby go usunąć.'}
          </p>
          {!ready && (
            <div className="flex flex-col items-center gap-4">
              <div className="flex flex-wrap justify-center gap-2">
                {SHIP_LENGTHS.map((len, i) => {
                  const used = myFleet.filter((s) => s.len === len).length;
                  const total = SHIP_LENGTHS.filter((l) => l === len).length;
                  const disabled = used >= total;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={disabled}
                      onClick={() => setPlacingShip({ len, horiz: true })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        placingShip?.len === len ? 'bg-cyan-600 text-white border-cyan-600'
                          : disabled ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-cyan-400 hover:text-cyan-700'
                      }`}
                    >
                      <Ship className="w-3.5 h-3.5 inline mr-1" /> {SHIP_NAMES[len]} {used}/{total}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    if (placingShip) { setPlacingShip((s) => ({ ...s, horiz: !(s.horiz ?? false) })); return; }
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:border-cyan-400 hover:text-cyan-700"
                >
                  <RotateCw className="w-3.5 h-3.5 inline mr-1" /> Obróć {placingShip ? (placingShip.horiz ? '→ pion' : '↓ poziom') : ''}
                </button>
                <button type="button" onClick={autoPlace} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:border-cyan-400">
                  Losowo
                </button>
                <button type="button" onClick={clearFleet} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-red-500 border border-red-200 hover:bg-red-50">
                  <Trash2 className="w-3.5 h-3.5 inline mr-1" /> Wyczyść
                </button>
              </div>
              <div>
                <PlacementBoard
                  ships={myFleet}
                  hovered={hovered}
                  hoverValid={hoverValidRef.current}
                  onCellEnter={onCellEnter}
                  onCellClick={onCellClick}
                  onCellLeave={() => setHovered(null)}
                />
              </div>
              <Button onClick={confirmFleet} disabled={busy || !fleetComplete} className="bg-cyan-600 hover:bg-cyan-700 text-white">
                <Check className="w-4 h-4 mr-2" /> Rozstaw statki i graj
              </Button>
            </div>
          )}
          {ready && myShips.length > 0 && (
            <div className="flex justify-center rounded-2xl bg-white border border-slate-200 shadow-sm p-4">
              <BoardGrid grid={myGrid} myBoard />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <TurnClock room={room} />

      {/* Player bar */}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <UserAvatar user={currentUser} size="sm" />
          <div className="min-w-0">
            <p className="text-slate-900 text-sm font-semibold truncate">{playerName(currentUser)}</p>
            <p className="text-slate-500 text-xs">Ty</p>
          </div>
        </div>

        <div className="flex flex-col items-center px-2">
          {finished ? (
            <Badge className={`text-xs ${won ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{won ? 'Wygrana' : 'Przegrana'}</Badge>
          ) : myTurn ? (
            <Badge className="bg-cyan-600 text-white text-xs animate-pulse">Twój ruch</Badge>
          ) : (
            <Badge className="bg-slate-100 text-slate-500 text-xs">Czekaj…</Badge>
          )}
        </div>

        <div className="flex items-center gap-2.5 min-w-0 flex-row-reverse">
          <UserAvatar user={opponent} size="sm" />
          <div className="min-w-0 text-right">
            <p className="text-slate-900 text-sm font-semibold truncate">{playerName(opponent)}</p>
            <p className="text-slate-500 text-xs">Przeciwnik</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 flex flex-col">
          <p className="text-slate-900 text-sm font-semibold mb-3 h-5 flex items-center gap-2">
            <Ship className="w-4 h-4 text-slate-500" /> Twoja flota
          </p>
          <div className="flex justify-center">
            <BoardGrid grid={myGrid} myBoard myTurn={false} busy />
          </div>
        </div>
        <div className={`rounded-2xl bg-white border shadow-sm p-4 flex flex-col transition-colors ${
          myTurn && !finished ? 'border-cyan-300 ring-2 ring-cyan-200/60' : 'border-slate-200'
        }`}>
          <p className={`text-sm font-semibold mb-3 h-5 flex items-center gap-2 ${myTurn && !finished ? 'text-cyan-700' : 'text-slate-500'}`}>
            <Target className="w-4 h-4" /> Plansza przeciwnika
            <span className={`text-xs font-normal ${myTurn && !finished ? '' : 'invisible'}`}>— wybierz pole</span>
          </p>
          <div className="flex justify-center">
            <BoardGrid grid={oppGrid} onFire={fire} myTurn={myTurn} busy={busy} myBoard={finished} />
          </div>
          <div className="flex justify-center gap-4 mt-3 text-xs text-slate-500">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-[3px] bg-orange-500 inline-block" /> trafiony</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-[3px] bg-slate-800 inline-block" /> zatopiony</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> pudło</span>
          </div>
        </div>
      </div>

      {finished && (
        <div className="text-center py-4">
          <p className="text-2xl font-bold text-slate-900 mb-2">
            {won ? 'Wygrałeś!' : 'Przegrałeś'}
          </p>
          <p className="text-slate-500 text-sm">Gra zakończona</p>
        </div>
      )}
    </div>
  );
}
