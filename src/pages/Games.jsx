import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { Plus, Users, Coins,
  Loader2, Play, Clock, X, Copy, ChevronRight, Gamepad2, Brain, Zap, BookOpen, Spade,
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import CreateRoomDialog from '@/components/games/CreateRoomDialog.jsx';
import { sendNotification } from '@/components/notifications/notificationHelpers.jsx';
import { trackGameEvent, recordGameSession } from '@/components/games/gameAnalytics.jsx';
import GameChat from '@/components/games/GameChat.jsx';
import GameRoomAddFriends from '@/components/games/GameRoomAddFriends.jsx';
import ReportModal from '@/components/games/ReportModal.jsx';
import GameRulesDialog from '@/components/games/GameRulesDialog.jsx';
import * as LazyGames from '@/components/games/lazyGameComponents.js';
import { usePageSeo } from '@/hooks/usePageSeo';
import { useJsonLd } from '@/hooks/useJsonLd';
import { gamesPageJsonLd } from '@/lib/seoJsonLd';
import { formatNp, formatNpSigned } from '@/lib/netpunktLabels';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { gameAction } from '@/api/gameActions';
import GameRankings from '@/components/games/GameRankings.jsx';
import PostGameSummary from '@/components/games/PostGameSummary.jsx';
import MultiplayerLeaderboard from '@/components/games/MultiplayerLeaderboard.jsx';
import GameAchievements from '@/components/games/GameAchievements.jsx';
import ScratchCard from '@/components/games/ScratchCard.jsx';
import FortuneWheel from '@/components/games/FortuneWheel.jsx';
import PreGameBanner from '@/components/games/PreGameBanner.jsx';
import {
  MULTIPLAYER_TYPES, MULTI_SUBCATEGORIES, catalogEntries, ENGINE, sortCatalogEntries,
} from '@/lib/gameCatalog';
import { roomOpponentLabel, roomPlayerLabel, playerLabel } from '@/lib/playerDisplay';
import EloSystemInfo from '@/components/games/EloSystemInfo.jsx';
import GameBoardShell, { readGameBoardTheme, writeGameBoardTheme } from '@/components/games/GameBoardShell.jsx';
import {
  waitingRoomTtlMs,
  isWaitingRoomFresh,
} from '@/lib/gameWaitingRoomTtl.js';

const {
  BattleshipGame, TicTacToeGame, Connect4Game, ChessGame, CheckersGame, LudoGame,
  LiterakiGame, DominoGame, TysiacGame, GomokuGame, ReversiGame, DurenGame, MakaoGame,
  KierkiGame, Game358Game, PikiGame, KanastaGame, RemikGinGame, SkatGame, BridgeGame,
  KierkiAnulowaneGame, PanGame, BaskaGame, KosciGame, TryktrakGame, PlanowanieGame,
  KalamburyGame, KulkiGame, MahjongGame, MonopolyGame, PilkaGame, ClassicPackGames,
  QuizGame, MemoryGame, MinesweeperGame, SnakeGame, PasjansGame, KulkiSoloGame,
} = LazyGames;

/** Preferuj pokoje bliższe pełnego składu (szybszy start meczu). */
function sortJoinableLobbyRooms(rooms, userId) {
  const list = rooms.filter((r) => r.player1_id !== userId);
  return list.sort((a, b) => {
    const sa = Number(a.seated_players) || 1;
    const sb = Number(b.seated_players) || 1;
    if (sb !== sa) return sb - sa;
    return new Date(a.created_date).getTime() - new Date(b.created_date).getTime();
  });
}

function GameLoadFallback() {
  return (
    <div className="flex justify-center items-center py-16" aria-busy="true">
      <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
    </div>
  );
}

/** Gracze w pokoju (waiting: `game_state.players`; inaczej tylko player2_id dawało max 2 w UI). */
function seatedPlayersFromRoom(room) {
  if (!room) return 1;
  if (room.seated_players != null && Number(room.seated_players) > 0) {
    return Number(room.seated_players);
  }
  try {
    const st = JSON.parse(room.game_state || '{}');
    const n = st.players?.length;
    if (typeof n === 'number' && n > 0) return n;
  } catch {
    /* ignore */
  }
  return room.player2_id && String(room.player2_id).trim() ? 2 : 1;
}

const MULTI_SECTION_META = {
  planszowe: { icon: '♟️', label: 'Gry planszowe' },
  strategiczne: { icon: '⚔️', label: 'Gry strategiczne' },
  umyslowe: { icon: '📝', label: 'Gry słowne' },
  karciane: { icon: '🃏', label: 'Gry karciane' },
  towarzyskie: { icon: '🎭', label: 'Gry towarzyskie' },
  zrecznosciowe: { icon: '🎯', label: 'Zręcznościowe' },
};

// ── Solo game definitions with subcategory ────────────────────────────────
const SOLO_GAMES = [
  { key: 'quiz',        name: 'Quiz',        icon: '🧠', color: 'from-violet-600 to-purple-700', desc: `5 pytań • ${formatNp(10)}/odpowiedź`,      setting: 'quiz_enabled',        subcategory: 'umyslowe' },
  { key: 'memory',      name: 'Memory',      icon: '🃏', color: 'from-cyan-600 to-blue-700',     desc: `8 par kart • ${formatNp(25)} za ukończenie`, setting: 'memory_enabled',     subcategory: 'umyslowe' },
  { key: 'minesweeper', name: 'Saper',       icon: '💣', color: 'from-red-600 to-orange-700',    desc: `9×9 • 10 min • ${formatNp(40)} za win`,   setting: 'minesweeper_enabled',  subcategory: 'umyslowe' },
  { key: 'snake',       name: 'Snake',       icon: '🐍', color: 'from-emerald-600 to-green-700', desc: 'Klasyczny snake • nagroda = wynik÷5 (w netPunktach)',   setting: 'snake_enabled',        subcategory: 'zrecznosciowe' },
  { key: 'pasjans',     name: 'Pasjans',     icon: '🂡', color: 'from-indigo-600 to-blue-800',     desc: 'Klondike solo — 52 karty na stosy, nagroda za wygraną', setting: 'pasjans_enabled', subcategory: 'umyslowe' },
  { key: 'kulki_solo',  name: 'Kulki',       icon: '🎯', color: 'from-fuchsia-600 to-purple-800', desc: 'Solo na torze — do 50 pkt, nagroda netPunktów po wygranej', setting: 'kulki_solo_enabled', subcategory: 'zrecznosciowe' },
];

const SOLO_SUBCATEGORIES = [
  { key: 'all',            label: 'Wszystkie',     icon: Gamepad2 },
  { key: 'umyslowe',       label: 'Umysłowe',      icon: Brain },
  { key: 'karciane',       label: 'Karciane',      icon: Spade },
  { key: 'zrecznosciowe',  label: 'Zręcznościowe', icon: Zap },
];

// ── Top-level navigation tabs ─────────────────────────────────────────────
const MAIN_TABS = [
  { key: 'multi',  label: 'Zagraj z innymi', icon: '👥', accent: 'cyan'   },
  { key: 'losowe', label: 'Losowe',          icon: '🎰', accent: 'amber'  },
  { key: 'ranking',label: 'Ranking',         icon: '🏆', accent: 'emerald'},
  { key: 'solo',   label: 'Gry solo',        icon: '🕹️', accent: 'purple' },
];

const ACCENT = {
  purple:  { active: 'bg-purple-600 text-slate-900 border-purple-500', dot: 'bg-purple-400'  },
  cyan:    { active: 'bg-cyan-600 text-slate-900 border-cyan-500',     dot: 'bg-cyan-400'    },
  amber:   { active: 'bg-amber-500 text-black border-amber-400',   dot: 'bg-amber-400'   },
  emerald: { active: 'bg-emerald-600 text-slate-900 border-emerald-500',dot: 'bg-emerald-500'},
};

// ── Small sub-tab bar ──────────────────────────────────────────────────────
function SubTabs({ items, active, onChange }) {
  return (
    <div className="flex gap-2 flex-wrap mb-5">
      {items.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          onClick={() => onChange(key)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border transition-all ${
            active === key
              ? 'bg-slate-200/60 border-slate-300 text-slate-900'
              : 'border-slate-200 text-slate-500 hover:text-slate-200 hover:bg-slate-200/50'
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}

// ── Solo game card ─────────────────────────────────────────────────────────
function SoloGameCard({ game, enabled, onPlay, onRules, delay = 0 }) {
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}>
      <Card
        data-e2e-solo-game={game.key}
        className={`bg-white/60 border-purple-200 overflow-hidden transition-all group ${
          enabled ? 'cursor-pointer hover:border-purple-400/50 hover:bg-white/90' : 'opacity-50 cursor-not-allowed'
        }`}
        onClick={() => enabled && onPlay(game.key)}
      >
        <CardContent className="p-5">
          <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${game.color} flex items-center justify-center mb-3 ${enabled ? 'group-hover:scale-110' : ''} transition-transform text-2xl shadow-lg`}>
            {game.icon}
          </div>
          <h3 className="text-slate-900 font-bold mb-0.5">{game.name}</h3>
          <p className="text-slate-500 text-sm leading-snug">{game.desc}</p>
          {!enabled && <Badge className="bg-slate-200 text-slate-500 text-xs mt-2">Wyłączone</Badge>}
          {enabled && (
            <div className="flex items-center justify-between gap-2 mt-3">
              <div className="flex items-center gap-1 text-purple-600 text-xs font-semibold group-hover:gap-2 transition-all">
                <span>Zagraj</span><ChevronRight className="w-3.5 h-3.5" />
              </div>
              <Button type="button" variant="ghost" size="sm" className="text-purple-600 h-7 px-2 text-xs"
                onClick={(e) => { e.stopPropagation(); onRules?.(); }}>
                <BookOpen className="w-3.5 h-3.5 mr-1" /> Zasady
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ── Multiplayer game card ──────────────────────────────────────────────────
function MultiGameCard({
  gameKey, game, playersOnline = 0, openRooms = 0, onClick, onRules, onShowLobby, onQuickJoin, delay = 0,
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}>
      <Card
        data-e2e-multi-game={gameKey}
        className="bg-white/60 border-purple-200 cursor-pointer hover:border-cyan-300 hover:bg-white/90 transition-all group overflow-hidden"
        onClick={onClick}
      >
        <CardContent className="p-5">
          <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${game.color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-lg`}>
            <game.icon className="w-7 h-7 text-slate-900" />
          </div>
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3 className="text-slate-900 font-bold text-base">{game.name}</h3>
            <Badge
              variant="outline"
              className="text-[10px] border-cyan-200 text-cyan-700 shrink-0"
              title="Gracze aktualnie w pokojach tej gry"
            >
              ({playersOnline})
            </Badge>
          </div>
          <p className="text-slate-500 text-sm mb-2 leading-snug line-clamp-3">{game.desc}</p>
          {openRooms > 0 && (
            <Badge className="bg-emerald-100 text-emerald-700 text-[10px] mb-2">
              {openRooms} {openRooms === 1 ? 'pokój czeka' : 'pokoje czekają'}
            </Badge>
          )}
          {game.engine === ENGINE.PARTY && (
            <Badge className="bg-purple-100 text-purple-700 text-[10px] mb-2">Czat + host</Badge>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-cyan-600 text-xs font-semibold group-hover:gap-2 transition-all">
              <span>Utwórz pokój</span><ChevronRight className="w-3.5 h-3.5" />
            </span>
            <div className="flex flex-wrap gap-1">
              {openRooms > 0 && onQuickJoin && (
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs border-emerald-400 text-emerald-700"
                  onClick={(e) => { e.stopPropagation(); onQuickJoin(); }}>
                  <Play className="w-3 h-3 mr-1" /> Dołącz
                </Button>
              )}
              {onShowLobby && (
                <Button type="button" variant="ghost" size="sm" className="text-slate-600 h-8 px-2 text-xs"
                  onClick={(e) => { e.stopPropagation(); onShowLobby(); }}>
                  <Users className="w-3.5 h-3.5 mr-1" /> Lobby
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" className="text-purple-600 h-8 px-2 text-xs"
                onClick={(e) => { e.stopPropagation(); onRules(); }}>
                <BookOpen className="w-3.5 h-3.5 mr-1" /> Zasady
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ── Category section header ────────────────────────────────────────────────
function SectionHeader({ icon, label, count }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <span className="text-base">{icon}</span>
      <h3 className="text-slate-900 font-semibold text-sm uppercase tracking-wide">{label}</h3>
      {count !== undefined && (
        <Badge className="bg-slate-200/50 text-slate-500 text-xs ml-1">{count}</Badge>
      )}
      <div className="flex-1 h-px bg-slate-200/50 ml-2" />
    </div>
  );
}

export default function Games() {
  const gamesJsonLd = useMemo(() => gamesPageJsonLd(), []);
  useJsonLd(gamesJsonLd);
  usePageSeo({
    title: 'Gry online — szachy, literaki, domino | netpunkt.pl',
    description:
      'Graj z innymi w szachy, warcaby, literaki, tysiąc, gomoku, reversi i więcej. Ranking, stawki punktowe i gry solo.',
    path: '/Games',
  });
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const joinFromLinkRef = useRef(null);
  const joinLinkInFlightRef = useRef(null);
  const joinMutationRef = useRef(null);
  const [mainTab, setMainTab] = useState('multi');
  const [boardTheme, setBoardTheme] = useState(() => readGameBoardTheme());
  const [soloSub, setSoloSub]     = useState('all');
  const [multiSub, setMultiSub]   = useState('all');
  const [lososSub, setLososSub]   = useState('wheel');  // 'wheel' | 'scratch'
  const [showCreate, setShowCreate] = useState(false);
  const [selectedGameType, setSelectedGameType] = useState(null);
  const [activeRoom, setActiveRoom] = useState(null);
  const [opponent, setOpponent] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [soloGame, setSoloGame] = useState(null);
  const [pendingGame, setPendingGame] = useState(null);
  const [pendingMultiGame, setPendingMultiGame] = useState(null);
  const [settings, setSettings] = useState({});
  const [postGame, setPostGame] = useState(null);
  const [rulesGameKey, setRulesGameKey] = useState(null);
  const [waitingLeftSec, setWaitingLeftSec] = useState(null);
  const [lobbyGameFilter, setLobbyGameFilter] = useState('all');
  const [lobbyTick, setLobbyTick] = useState(0);
  const lobbyRef = useRef(null);

  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });

  const { data: rooms = [], isLoading } = useQuery({
    queryKey: ['gameRooms'],
    queryFn: async () => {
      const rows = await base44.rpc('list_public_waiting_game_rooms', { p_limit: 60 });
      return rows ?? [];
    },
    refetchInterval: 5000,
  });

  const { data: siteSettings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
  });

  const waitingRoomMaxMs = useMemo(() => {
    const obj = {};
    siteSettings.forEach((s) => {
      obj[s.setting_key] = s.setting_value;
    });
    return waitingRoomTtlMs(obj);
  }, [siteSettings]);

  const waitingRoomTtlMin = useMemo(
    () => Math.round(waitingRoomMaxMs / 60_000),
    [waitingRoomMaxMs],
  );

  const lobbyRooms = useMemo(
    () => rooms.filter((r) => !r.is_private && isWaitingRoomFresh(r, waitingRoomMaxMs)),
    [rooms, waitingRoomMaxMs],
  );

  const lobbyRoomsFiltered = useMemo(() => {
    if (lobbyGameFilter === 'all') return lobbyRooms;
    return lobbyRooms.filter((r) => r.game_type === lobbyGameFilter);
  }, [lobbyRooms, lobbyGameFilter]);

  const openRoomsByGame = useMemo(() => {
    const map = {};
    for (const r of lobbyRooms) {
      map[r.game_type] = (map[r.game_type] || 0) + 1;
    }
    return map;
  }, [lobbyRooms]);

  useEffect(() => {
    if (mainTab !== 'multi') return undefined;
    const t = setInterval(() => setLobbyTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [mainTab]);

  const scrollToLobby = (gameKey = 'all') => {
    setLobbyGameFilter(gameKey);
    setTimeout(() => lobbyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  };

  const pickJoinableRoom = (rooms) => {
    const list = rooms.filter((r) => r.player1_id !== user?.id);
    list.sort((a, b) => {
      const sa = Number(a.seated_players) || 1;
      const sb = Number(b.seated_players) || 1;
      if (sb !== sa) return sb - sa;
      return new Date(a.created_date).getTime() - new Date(b.created_date).getTime();
    });
    return list[0];
  };

  const quickJoinFirst = (gameKey) => {
    const room = pickJoinableRoom(lobbyRooms.filter((r) => r.game_type === gameKey));
    if (room) joinMutationRef.current?.mutate(room);
    else toast.info('Brak wolnego pokoju — utwórz własny.');
  };

  const joinableLobbyRooms = useMemo(
    () => {
      const list = lobbyRoomsFiltered.filter((r) => r.player1_id !== user?.id);
      list.sort((a, b) => {
        const sa = Number(a.seated_players) || 1;
        const sb = Number(b.seated_players) || 1;
        if (sb !== sa) return sb - sa;
        return new Date(a.created_date).getTime() - new Date(b.created_date).getTime();
      });
      return list;
    },
    [lobbyRoomsFiltered, user?.id],
  );

  /** Pierwszy pokój z aktualnego filtra lobby (matchmaking jednym kliknięciem). */
  const quickJoinLobby = () => {
    const room = joinableLobbyRooms[0];
    if (room) joinMutationRef.current?.mutate(room);
    else toast.info('Brak wolnego pokoju — utwórz własny.');
  };

  const lobbyWaitLabel = (room) => {
    void lobbyTick;
    if (!room?.created_date) return '';
    const left = waitingRoomMaxMs - (Date.now() - new Date(room.created_date).getTime());
    const sec = Math.max(0, Math.ceil(left / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  };

  const { data: presenceByType = [] } = useQuery({
    queryKey: ['gamePresenceByType'],
    queryFn: async () => {
      const rows = await base44.rpc('game_presence_by_type');
      return rows ?? [];
    },
    refetchInterval: 12000,
  });

  const onlineByGame = useMemo(() => {
    const map = {};
    for (const row of presenceByType) {
      if (row?.game_type) map[row.game_type] = Number(row.players_online) || 0;
    }
    return map;
  }, [presenceByType]);

  const lobbyFilterGameChips = useMemo(() => {
    const ctx = { onlineByGame, openRoomsByGame };
    return sortCatalogEntries(
      catalogEntries('all').filter(([k]) => openRoomsByGame[k] || lobbyGameFilter === k),
      ctx,
    ).slice(0, 14);
  }, [onlineByGame, openRoomsByGame, lobbyGameFilter]);

  // Active games the user is part of — lets them re-enter a room after a page
  // refresh, which was previously impossible ("cannot get into the room").
  const { data: myActiveRooms = [] } = useQuery({
    queryKey: ['myActiveRooms', user?.id],
    queryFn: async () => {
      const p1 = await base44.entities.GameRoom.filter({ status: 'active', player1_id: user.id }, '-created_date', 5);
      const p2 = await base44.entities.GameRoom.filter({ status: 'active', player2_id: user.id }, '-created_date', 5);
      const seen = new Set();
      return [...p1, ...p2].filter(r => !seen.has(r.id) && seen.add(r.id));
    },
    enabled: !!user?.id,
    refetchInterval: 10000,
  });

  // Porzuć stare pokoje waiting (TTL z ustawień admina).
  useEffect(() => {
    if (!user) return;
    const run = () => {
      base44.rpc('abandon_stale_game_rooms').then(() => {
        queryClient.invalidateQueries({ queryKey: ['gameRooms'] });
      }).catch(() => {});
    };
    run();
    const timer = setInterval(run, 45_000);
    return () => clearInterval(timer);
  }, [user, queryClient]);

  useEffect(() => {
    const obj = {};
    siteSettings.forEach(s => { obj[s.setting_key] = s.setting_value; });
    setSettings(obj);
  }, [siteSettings]);

  const getSetting = (key, fallback = 'true') => (settings[key] ?? fallback) !== 'false';

  // Subscribe to room updates
  useEffect(() => {
    if (!activeRoom?.id) return;
    const unsub = base44.entities.GameRoom.subscribe(async (ev) => {
      if (ev.id !== activeRoom.id) return;
      if (ev.type === 'update') {
        setActiveRoom(ev.data);
        if (ev.data.player2_id) {
          const users = await base44.entities.User.filter({ id: ev.data.player2_id });
          setOpponent(users[0] || null);
        }
      }
    });
    return unsub;
  }, [activeRoom?.id]);

  // Self-hosted VPS często bez działającego Realtime — host odświeża pokój w oczekiwaniu.
  useEffect(() => {
    if (!activeRoom?.id || !['waiting', 'active'].includes(activeRoom.status)) return undefined;
    let cancelled = false;
    const syncParticipantRoom = async () => {
      try {
        const pickRow = (data) => (Array.isArray(data) ? data[0] : data) ?? null;
        let fresh = null;
        try {
          fresh = pickRow(await base44.rpc('get_game_room_if_participant', { p_room_id: activeRoom.id }));
        } catch {
          fresh = null;
        }
        if (!fresh) {
          const res = await base44.entities.GameRoom.filter({ id: activeRoom.id });
          fresh = res[0];
        }
        if (cancelled || !fresh) return;
        setActiveRoom((prev) => {
          if (!prev || prev.id !== fresh.id) return fresh;
          const vNew = fresh.state_version ?? 0;
          const vOld = prev.state_version ?? 0;
          if (vNew < vOld && fresh.updated_date === prev.updated_date) return prev;
          return { ...prev, ...fresh };
        });
        if (fresh.player2_id) {
          const users = await base44.entities.User.filter({ id: fresh.player2_id });
          setOpponent(users[0] || null);
        }
      } catch {
        /* ignore */
      }
    };
    syncParticipantRoom();
    const timer = setInterval(syncParticipantRoom, 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeRoom?.id, activeRoom?.status]);

  useEffect(() => {
    if (!activeRoom || activeRoom.status !== 'waiting' || !activeRoom.created_date) {
      setWaitingLeftSec(null);
      return;
    }
    let closed = false;
    const tick = async () => {
      const left = waitingRoomMaxMs - (Date.now() - new Date(activeRoom.created_date).getTime());
      if (left <= 0) {
        if (!closed) {
          closed = true;
          toast.info(
            `Minął limit ${waitingRoomTtlMin} min oczekiwania na gracza. Pokój został zamknięty.`,
          );
          if (activeRoom?.status === 'waiting') {
            try { await base44.rpc('abandon_game_room', { p_room_id: activeRoom.id }); } catch { /* ignore */ }
          }
          setActiveRoom(null);
          setOpponent(null);
          queryClient.invalidateQueries({ queryKey: ['gameRooms'] });
        }
        return;
      }
      setWaitingLeftSec(Math.ceil(left / 1000));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeRoom, queryClient, waitingRoomMaxMs, waitingRoomTtlMin]);

  const createRoom = async (form, invitedFriendId) => {
    if (form.bet_points > 0 && (user.points_balance || 0) < form.bet_points) throw new Error('Niewystarczające punkty');
    const room = await base44.entities.GameRoom.create({
      ...form,
      player1_id: user.id,
      player1_email: user.email,
      player1_name: playerLabel(user, user.email?.split('@')[0] || 'Gracz'),
      player1_login: user.login || playerLabel(user, user.email?.split('@')[0] || 'Gracz'),
      player1_elo: user.elo_rating || 1000,
      status: 'waiting',
      chat_enabled: true,
    });
    if (invitedFriendId) {
      await sendNotification({
        userId: invitedFriendId,
        type: 'game_invite',
        title: '🎮 Zaproszenie do gry!',
        message: `${user.login || user.full_name || user.email} zaprasza Cię do gry w ${MULTIPLAYER_TYPES[form.game_type]?.name || form.game_type} (stawka: ${formatNp(form.bet_points)}).`,
        referenceId: room.id,
        referenceType: 'game_room',
      });
    }
    return room;
  };

  const createMutation = useMutation({
    mutationFn: async (form) => createRoom(form, form.is_private ? form.invited_friend_id : null),
    onSuccess: (room) => {
      setActiveRoom(room); setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ['gameRooms'] });
      toast.success('Pokój utworzony!');
      trackGameEvent('game_room_created', { game_type: room.game_type, game_mode: room.game_mode, is_private: room.is_private, bet_points: room.bet_points });
    },
    onError: (e) => toast.error(e?.message || e?.details || e?.hint || 'Nie udało się utworzyć pokoju')
  });

  const joinMutation = useMutation({
    mutationFn: async (room) => {
      if (room.bet_points > 0 && (user.points_balance || 0) < room.bet_points) throw new Error('Niewystarczające punkty');
      const { room: updated } = await gameAction(room.id, 'join');
      try {
        const p1users = await base44.entities.User.filter({ id: room.player1_id });
        const p1 = p1users[0] || null;
        setOpponent(p1);
        if (p1) {
          await sendNotification({
            userId: p1.id,
            userEmail: p1.email,
            type: 'status_update',
            title: 'Gracz dołączył!',
            message: `${playerLabel(user, user.email)} dołączył do Twojej gry.`,
            referenceId: room.id,
            referenceType: 'other',
          });
        }
      } catch {
        // Powiadomienie nie może cofnąć udanego join (np. RLS na notifications).
      }
      return updated;
    },
    onSuccess: (room) => {
      setActiveRoom(room);
      queryClient.invalidateQueries({ queryKey: ['gameRooms'] });
      trackGameEvent('game_room_joined', { game_type: room.game_type, game_mode: room.game_mode });
    },
    onError: (e) => {
      const msg = e?.message || '';
      if (!/pełny/i.test(msg)) toast.error(msg);
    },
  });
  joinMutationRef.current = joinMutation;

  // Auto-join z linku zaproszenia (?join_room=)
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(location.search);
    const joinId = params.get('join_room');
    if (!joinId) {
      joinFromLinkRef.current = null;
      joinLinkInFlightRef.current = null;
      return;
    }
    if (joinFromLinkRef.current === joinId) return;
    if (joinLinkInFlightRef.current === joinId) return;
    joinLinkInFlightRef.current = joinId;

    let cancelled = false;
    (async () => {
      const pickRoomRow = (data) => (Array.isArray(data) ? data[0] : data) ?? null;

      let room;
      try {
        const joined = await base44.rpc('get_game_room_for_join', { p_room_id: joinId });
        room = pickRoomRow(joined);
      } catch {
        room = null;
      }
      if (!room) {
        try {
          const res = await base44.entities.GameRoom.filter({ id: joinId });
          const mine = res[0];
          if (
            mine
            && (mine.player1_id === user.id || mine.player2_id === user.id)
            && mine.status === 'active'
          ) {
            room = mine;
          }
        } catch {
          /* ignore */
        }
      }
      if (!room) {
        if (!cancelled) {
          joinFromLinkRef.current = null;
          joinLinkInFlightRef.current = null;
          toast.error('Nie znaleziono pokoju lub zaproszenie wygasło.');
          navigate({ pathname: location.pathname, search: '' }, { replace: true });
        }
        return;
      }
      if (cancelled) return;
      const isParticipant = room.player1_id === user.id || room.player2_id === user.id;
      if (room.status === 'active' && isParticipant) {
        setActiveRoom(room);
        const oppId = room.player1_id === user.id ? room.player2_id : room.player1_id;
        if (oppId) {
          const users = await base44.entities.User.filter({ id: oppId });
          setOpponent(users[0] || null);
        }
        joinFromLinkRef.current = joinId;
        joinLinkInFlightRef.current = null;
        navigate({ pathname: location.pathname, search: '' }, { replace: true });
        return;
      }
      if (room.status !== 'waiting' || room.player1_id === user.id) {
        joinFromLinkRef.current = null;
        joinLinkInFlightRef.current = null;
        return;
      }
      joinMutationRef.current?.mutate(room, {
        onSuccess: () => {
          joinFromLinkRef.current = joinId;
          joinLinkInFlightRef.current = null;
          navigate({ pathname: location.pathname, search: '' }, { replace: true });
        },
        onError: async (err) => {
          try {
            const res = await base44.entities.GameRoom.filter({ id: joinId });
            const mine = res[0];
            if (
              mine
              && (mine.player1_id === user.id || mine.player2_id === user.id)
              && mine.status === 'active'
            ) {
              setActiveRoom(mine);
              const oppId = mine.player1_id === user.id ? mine.player2_id : mine.player1_id;
              if (oppId) {
                const users = await base44.entities.User.filter({ id: oppId });
                setOpponent(users[0] || null);
              }
              joinFromLinkRef.current = joinId;
              joinLinkInFlightRef.current = null;
              navigate({ pathname: location.pathname, search: '' }, { replace: true });
              return;
            }
          } catch {
            /* ignore */
          }
          joinLinkInFlightRef.current = null;
          if (!String(err?.message || '').includes('pełny')) {
            joinFromLinkRef.current = null;
          }
        },
      });
    })();
    return () => {
      cancelled = true;
      if (joinLinkInFlightRef.current === joinId) {
        joinLinkInFlightRef.current = null;
      }
    };
  }, [user?.id, location.search, location.pathname, navigate]);

  const handleGameEnd = async (won, isDraw = false) => {
    if (!activeRoom) return;
    const bet = activeRoom.bet_points || 0;
    const mode = activeRoom.game_mode || 'classic';
    const gameName = MULTIPLAYER_TYPES[activeRoom.game_type]?.name || activeRoom.game_type;
    // The result is settled server-side: the stake transfer, the rating change
    // and the game counters are all computed there, once per room.
    let eloChange = 0;
    let pointsDelta;
    try {
      const settled = await base44.rpc('settle_game_room', { p_room_id: activeRoom.id });
      eloChange = Number(settled?.elo_change || 0);
      pointsDelta = Number(settled?.points_delta ?? (isDraw ? 0 : (won ? bet : -bet)));
      // Game achievements (first win, wins count...) unlock and pay out here.
      const achievementPts = Number(await base44.rpc('sync_game_achievements') || 0);
      if (achievementPts > 0) toast.success(`🏅 Nowe osiągnięcie! ${formatNpSigned(achievementPts, { signed: true })}`);
      if (isDraw && bet > 0) toast.info('Remis! Stawki zostają zwrócone.');
      else if (!isDraw && bet > 0 && won) toast.success(`🏆 Wygrałeś ${formatNp(bet)}!`);
    } catch (settleErr) {
      // A settled room is fine — someone (e.g. the opponent) got there first.
      if (settleErr?.message?.includes('already settled') || settleErr?.message?.includes('already_settled')) {
        pointsDelta = 0;
      } else {
        pointsDelta = isDraw ? 0 : (won ? bet : -bet);
        toast.error('Nie udało się zapisać wyniku gry.');
      }
    }
    const title = isDraw ? 'Remis!' : (won ? `🏆 Wygrałeś w ${gameName}!` : 'Mecz zakończony');
    const msg   = isDraw ? 'Wyrównany pojedynek!' : (won ? 'Gratulacje!' : 'Lepsza próba następnym razem!');
    setPostGame({ result: isDraw ? 'draw' : (won ? 'win' : 'loss'), eloChange, pointsDelta });
    queryClient.invalidateQueries({ queryKey: ['currentUser'] });
    try {
      await sendNotification({ userId: user.id, userEmail: user.email, type: 'status_update', title, message: msg, referenceId: activeRoom.id, referenceType: 'other' });
      if (opponent?.id) {
        const oppTitle = isDraw ? 'Remis!' : (won ? 'Mecz zakończony' : `🏆 Wygrałeś w ${gameName}!`);
        const oppMsg   = isDraw ? 'Wyrównany pojedynek!' : (won ? 'Twój przeciwnik wygrał.' : 'Gratulacje!');
        await sendNotification({ userId: opponent.id, userEmail: opponent.email, type: 'status_update', title: oppTitle, message: oppMsg, referenceId: activeRoom.id, referenceType: 'other' });
      }
    } catch (e) {
      console.error('Failed to send game-end notifications', e);
    }
    const durationSeconds = Math.round((Date.now() - new Date(activeRoom.created_date).getTime()) / 1000);
    trackGameEvent('game_ended', { game_type: activeRoom.game_type, game_mode: mode, result: isDraw ? 'draw' : (won ? 'win' : 'loss'), duration_seconds: durationSeconds, is_private: activeRoom.is_private });
    recordGameSession({ gameType: activeRoom.game_type, gameMode: mode, roomId: activeRoom.id, durationSeconds, isPrivate: activeRoom.is_private, result: isDraw ? 'draw' : (won ? 'win' : 'loss'), userId: user.id, userEmail: user.email, userName: user.full_name });
  };

  const rematchMutation = useMutation({
    mutationFn: async ({ form }) => createRoom(form, opponent?.id),
    onSuccess: (room) => {
      setActiveRoom(room);
      setPostGame(null);
      queryClient.invalidateQueries({ queryKey: ['gameRooms'] });
      toast.success('Zaproszenie do rewanżu wysłane — czekaj, aż przeciwnik zaakceptuje.');
    },
    onError: (e) => toast.error(e.message),
  });

  const leaveRoom = async () => {
    if (activeRoom?.status === 'waiting') { try { await base44.rpc('abandon_game_room', { p_room_id: activeRoom.id }); } catch {} }
    setActiveRoom(null); setOpponent(null); setPostGame(null);
    queryClient.invalidateQueries({ queryKey: ['gameRooms'] });
  };

  if (!getSetting('games_enabled')) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <span className="text-6xl mb-4 block">🎮</span>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Gry tymczasowo wyłączone</h2>
          <p className="text-slate-500">Administrator wyłączył sekcję gier.</p>
        </div>
      </div>
    );
  }

  // Pre-game banner
  if (pendingGame) {
    const gameMeta = SOLO_GAMES.find(g => g.key === pendingGame);
    return (
      <>
        <div className="min-h-screen bg-slate-50" />
        <PreGameBanner
          mode="solo"
          gameName={gameMeta?.name || ''}
          gameIcon={gameMeta?.icon || '🎮'}
          gameContext={`solo:${pendingGame}`}
          onStart={() => { const g = pendingGame; setPendingGame(null); setSoloGame(g); }}
        />
      </>
    );
  }

  // Pre-game banner for multiplayer
  if (pendingMultiGame) {
    const gameMeta = MULTIPLAYER_TYPES[pendingMultiGame];
    return (
      <>
        <div className="min-h-screen bg-slate-50" />
        <PreGameBanner
          mode="multi"
          gameName={gameMeta?.name || ''}
          gameIcon="👥"
          gameContext={`multi:${pendingMultiGame}`}
          onStart={() => { setPendingMultiGame(null); setShowCreate(true); }}
        />
      </>
    );
  }

  // Solo game fullscreen view
  if (soloGame) {
    const gameMeta = SOLO_GAMES.find(g => g.key === soloGame);
    const gameEl = {
      quiz:        <QuizGame        user={user} onClose={() => setSoloGame(null)} />,
      memory:      <MemoryGame      user={user} onClose={() => setSoloGame(null)} />,
      minesweeper: <MinesweeperGame user={user} onClose={() => setSoloGame(null)} />,
      snake:       <SnakeGame       user={user} onClose={() => setSoloGame(null)} />,
      pasjans:     <PasjansGame     user={user} onClose={() => setSoloGame(null)} />,
      kulki_solo:  <KulkiSoloGame   user={user} onClose={() => setSoloGame(null)} />,
      scratch:     <ScratchCard     user={user} onClose={() => setSoloGame(null)} />,
      wheel:       null,
    }[soloGame];
    return (
      <div className="min-h-screen bg-slate-50 py-6">
        <div className="max-w-lg mx-auto px-4">
          <button onClick={() => setSoloGame(null)} className="flex items-center gap-2 text-slate-500 hover:text-slate-900 transition-colors mb-6 text-sm">
            <ChevronRight className="w-4 h-4 rotate-180" /> Wróć do listy gier
          </button>
          <div className="flex items-center gap-3 mb-5">
            <span className="text-3xl">{gameMeta?.icon}</span>
            <h1 className="text-xl font-bold text-slate-900">{gameMeta?.name}</h1>
          </div>
          <Card className="bg-slate-200/500 border-purple-200">
            <CardContent className="p-6">
              <Suspense fallback={<GameLoadFallback />}>{gameEl}</Suspense>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Active multiplayer room
  if (activeRoom) {
    const gt = MULTIPLAYER_TYPES[activeRoom.game_type] || {
      name: activeRoom.game_type,
      icon: Gamepad2,
      color: 'from-slate-500 to-slate-700',
    };
    const isWaiting = activeRoom.status === 'waiting';
    const toggleBoardTheme = () => {
      setBoardTheme((prev) => {
        const next = prev === 'dark' ? 'light' : 'dark';
        writeGameBoardTheme(next);
        return next;
      });
    };
    return (
      <div className="min-h-screen bg-slate-50 py-6">
        <div className="max-w-4xl mx-auto px-4">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${gt.color} flex items-center justify-center`}>
                <gt.icon className="w-5 h-5 text-slate-900" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">{gt.name}</h1>
                <div className="flex flex-wrap gap-1 mt-1">
                  {activeRoom.game_mode === 'ranked'     && <Badge className="bg-cyan-100 text-cyan-600 text-xs">🏆 Rankingowa</Badge>}
                  {activeRoom.game_mode === 'point_duel' && <Badge className="bg-yellow-100 text-yellow-600 text-xs">⚔️ Pojedynek{activeRoom.point_limit ? ` • cel: ${formatNp(activeRoom.point_limit)}` : ''}</Badge>}
                  {activeRoom.bet_points > 0             && <Badge className="bg-yellow-100 text-yellow-600 text-xs"><Coins className="w-3 h-3 mr-1" /> Stawka: {formatNp(activeRoom.bet_points)}</Badge>}
                  {activeRoom.time_per_move > 0          && <Badge className="bg-white text-slate-900 border border-slate-200 text-xs"><Clock className="w-3 h-3 mr-1" />{Math.round(activeRoom.time_per_move / 60)} min/ruch</Badge>}
                </div>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={leaveRoom} className="border-red-500/30 text-red-500 bg-transparent"><X className="w-4 h-4 mr-1" /> Opuść</Button>
          </div>
          {isWaiting ? (
            <Card
              className="bg-slate-200/500 border-purple-200 text-center py-12"
              data-testid="game-waiting-room"
              data-e2e-game-type={activeRoom.game_type}
              data-e2e-seated={`${seatedPlayersFromRoom(activeRoom)}/${activeRoom.max_players || 2}`}
            >
              <CardContent>
                <Loader2 className="w-12 h-12 animate-spin text-purple-500 mx-auto mb-4" />
                <h2 className="text-slate-900 text-xl font-semibold mb-2">Oczekiwanie na gracza...</h2>
                <p className="text-slate-500 mb-2">
                  Zaproś znajomego lub poczekaj na kogoś z lobby (max {waitingRoomTtlMin} min)
                </p>
                {waitingLeftSec != null && (
                  <p className="text-purple-600 font-mono text-lg mb-4 tabular-nums">
                    Pozostało: {Math.floor(waitingLeftSec / 60)}:{String(waitingLeftSec % 60).padStart(2, '0')}
                  </p>
                )}
                <div className="flex items-center gap-2 justify-center flex-wrap">
                  <Badge className="bg-slate-200 text-slate-600">ID: {activeRoom.id?.slice(0,8)}</Badge>
                  <Button size="sm" variant="outline" className="border-purple-300 text-purple-600 bg-transparent"
                    onClick={() => { const url = `${window.location.origin}${window.location.pathname}?join_room=${activeRoom.id}`; navigator.clipboard.writeText(url); toast.success('Link skopiowany!'); }}>
                    <Copy className="w-3.5 h-3.5 mr-1" /> Kopiuj link
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <GameBoardShell
                  theme={boardTheme}
                  onThemeToggle={toggleBoardTheme}
                  data-testid="game-board-shell"
                >
                    <Suspense fallback={<GameLoadFallback />}>
                    {activeRoom.game_type === 'battleship' && <BattleshipGame room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'tictactoe'  && <TicTacToeGame  room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'connect4'   && <Connect4Game   room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'chess'      && <ChessGame      room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'checkers'   && <CheckersGame   room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'ludo'       && <LudoGame       room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'literaki'   && <LiterakiGame   room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'domino'    && <DominoGame     room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'tysiac'    && <TysiacGame     room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'gomoku'   && <GomokuGame     room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'reversi'  && <ReversiGame    room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'duren'   && <DurenGame     room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'makao'   && <MakaoGame     room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'kierki'  && <KierkiGame    room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'game358' && <Game358Game  room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'piki'    && <PikiGame     room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'kanasta' && <KanastaGame  room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'remik_gin' && <RemikGinGame room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'skat' && <SkatGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'bridge' && <BridgeGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'kierki_anulowane' && <KierkiAnulowaneGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'pan' && <PanGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'baska' && <BaskaGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'kosci' && <KosciGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'tryktrak' && <TryktrakGame room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'planowanie' && <PlanowanieGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'kalambury' && <KalamburyGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'kulki' && <KulkiGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'mahjong' && <MahjongGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'monopoly' && <MonopolyGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {activeRoom.game_type === 'pilka' && <PilkaGame room={activeRoom} currentUser={user} onGameEnd={handleGameEnd} />}
                    {['slownoku', 'mlynek', 'go', 'sznap66', 'bino', 'hex', 'mankala', 'szogi', 'xiangqi', 'wyscigi', 'pasjans_wyscigowy'].includes(activeRoom.game_type) && (
                      <ClassicPackGames room={activeRoom} currentUser={user} opponent={opponent} onGameEnd={handleGameEnd} />
                    )}
                    </Suspense>
                </GameBoardShell>
              </div>
              <div>
                <GameRoomAddFriends room={activeRoom} currentUser={user} opponent={opponent} />
                <GameChat
                  roomId={activeRoom.id}
                  currentUser={user}
                  opponent={opponent}
                  chatEnabled={getSetting('games_chat_enabled') && !user?.chat_blocked}
                  aiModerationEnabled={settings.games_chat_ai_moderation !== 'false'}
                  gameStatus={activeRoom.status}
                  chatPromoEnabled={settings.games_chat_promo_enabled === 'true'}
                  chatPromoIntervalMin={parseInt(settings.games_chat_promo_interval_min, 10) || 15}
                  onReport={(u) => setReportTarget(u)}
                />
              </div>
            </div>
          )}
        </div>
        <ReportModal open={!!reportTarget} onClose={() => setReportTarget(null)} currentUser={user} reportedUser={reportTarget} roomId={activeRoom?.id} gameType={activeRoom?.game_type} />
        {postGame && (
          <PostGameSummary
            room={activeRoom}
            currentUser={user}
            opponent={opponent || {
              id: activeRoom.player1_id === user.id ? activeRoom.player2_id : activeRoom.player1_id,
              login: activeRoom.player1_id === user.id ? (activeRoom.player2_login || activeRoom.player2_name) : (activeRoom.player1_login || activeRoom.player1_name),
              email: undefined,
            }}
            result={postGame.result}
            eloChange={postGame.eloChange}
            pointsDelta={postGame.pointsDelta}
            onLeave={leaveRoom}
            onRematch={(conditions) => rematchMutation.mutate({
              form: {
                game_type: activeRoom.game_type,
                game_mode: conditions.game_mode,
                bet_points: conditions.bet_points,
                point_limit: conditions.point_limit,
                is_private: true,
                time_per_move: activeRoom.time_per_move || 60,
                max_players: activeRoom.max_players || 2,
              },
            })}
          />
        )}
      </div>
    );
  }

  // ── Filtered game lists ────────────────────────────────────────────────
  const visibleSoloGames  = soloSub  === 'all' ? SOLO_GAMES  : SOLO_GAMES.filter(g => g.subcategory === soloSub);
  const visibleMultiGames = sortCatalogEntries(catalogEntries(multiSub), { onlineByGame, openRoomsByGame });

  // ── Main lobby render ──────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
              <span>🎮</span> Strefa gier
            </h1>
            <p className="text-slate-500 mt-1">Multiplayer, losówki i na końcu gry solo — zbieraj netPunktów!</p>
          </div>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-yellow-100 border border-yellow-500/30 rounded-full">
            <Coins className="w-4 h-4 text-yellow-600" />
            <NetPunktAmount value={user?.points_balance || 0} numberClassName="text-slate-900 font-bold" />
          </div>
        </motion.div>

        {/* Main tab navigation */}
        <div className="flex gap-2 flex-wrap mb-7">
          {MAIN_TABS.map(tab => {
            const ac = ACCENT[tab.accent];
            const isActive = mainTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setMainTab(tab.key)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm border transition-all ${
                  isActive
                    ? `${ac.active} shadow-lg`
                    : 'border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
              >
                <span>{tab.icon}</span>
                {tab.label}
                {tab.key === 'multi' && lobbyRooms.length > 0 && (
                  <span className={`w-5 h-5 rounded-full text-xs flex items-center justify-center font-bold ${isActive ? 'bg-slate-300/60 text-slate-900' : 'bg-cyan-100 text-cyan-600'}`}>
                    {lobbyRooms.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">

          {/* ── MULTIPLAYER ──────────────────────────────────────────────── */}
          {mainTab === 'multi' && (
            <motion.div key="multi" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-6">
              <SubTabs items={MULTI_SUBCATEGORIES} active={multiSub} onChange={setMultiSub} />

              {/* Game selection grid */}
              {multiSub === 'all' ? (
                <>
                  {Object.entries(MULTI_SECTION_META).map(([subKey, meta]) => {
                    const items = sortCatalogEntries(catalogEntries(subKey), { onlineByGame, openRoomsByGame });
                    if (!items.length) return null;
                    return (
                      <div key={subKey} className="mb-6">
                        <SectionHeader icon={meta.icon} label={meta.label} count={items.length} />
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {items.map(([key, game], i) => (
                            <MultiGameCard key={key} gameKey={key} game={game} playersOnline={onlineByGame[key] ?? 0}
                              openRooms={openRoomsByGame[key] ?? 0}
                              onShowLobby={() => scrollToLobby(key)}
                              onQuickJoin={() => quickJoinFirst(key)}
                              onRules={() => setRulesGameKey(key)}
                              onClick={() => { setSelectedGameType(key); getSetting('games_pre_ad_show_multiplayer') ? setPendingMultiGame(key) : setShowCreate(true); }} delay={i * 0.04} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {visibleMultiGames.map(([key, game], i) => (
                    <MultiGameCard key={key} gameKey={key} game={game} playersOnline={onlineByGame[key] ?? 0}
                      openRooms={openRoomsByGame[key] ?? 0}
                      onShowLobby={() => scrollToLobby(key)}
                      onQuickJoin={() => quickJoinFirst(key)}
                      onRules={() => setRulesGameKey(key)}
                      onClick={() => { setSelectedGameType(key); getSetting('games_pre_ad_show_multiplayer') ? setPendingMultiGame(key) : setShowCreate(true); }} delay={i * 0.07} />
                  ))}
                </div>
              )}

              {/* My active games — re-enter after refresh */}
              {myActiveRooms.length > 0 && (
                <Card className="bg-emerald-500/5 border-emerald-500/30">
                  <CardHeader>
                    <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
                      <Play className="w-4 h-4 text-emerald-600" /> Twoje aktywne gry
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {myActiveRooms.map(room => {
                      const gt = MULTIPLAYER_TYPES[room.game_type];
                      const oppId = room.player1_id === user?.id ? room.player2_id : room.player1_id;
                      const oppName = roomOpponentLabel(room, user?.id, '…');
                      return (
                        <div key={room.id} className="flex items-center justify-between p-3 rounded-xl bg-white border border-emerald-500/20">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${gt?.color} flex items-center justify-center`}>
                              {gt && <gt.icon className="w-4 h-4 text-slate-900" />}
                            </div>
                            <div>
                              <p className="text-slate-900 font-medium">{gt?.name}</p>
                              <p className="text-slate-500 text-xs">vs {oppName || '…'}</p>
                            </div>
                          </div>
                          <Button size="sm" onClick={() => { setActiveRoom(room); if (oppId) { base44.entities.User.filter({ id: oppId }).then(u => setOpponent(u[0] || null)); } }} className="bg-emerald-600 hover:bg-emerald-700">
                            <Play className="w-3 h-3 mr-1" /> Wróć do gry
                          </Button>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              )}

              {/* Lobby — lista pokoi jak na portalach gier (filtr + szybkie dołączenie) */}
              <motion.div ref={lobbyRef} className="scroll-mt-24" data-testid="games-lobby">
              <Card className="bg-slate-200/500 border-purple-200">
                <CardHeader className="space-y-3">
                  <CardTitle className="text-slate-900 flex flex-wrap items-center gap-2 text-base justify-between">
                    <span className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-cyan-600" /> Lobby — pokoje czekające na gracza
                      {!isLoading && lobbyRooms.length > 0 && (
                        <Badge className="bg-cyan-100 text-cyan-600 text-xs">{lobbyRooms.length}</Badge>
                      )}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 text-xs bg-cyan-600 text-white hover:bg-cyan-700"
                      data-e2e-lobby-quick-join
                      disabled={isLoading || joinableLobbyRooms.length === 0}
                      onClick={quickJoinLobby}
                    >
                      <Play className="w-3 h-3 mr-1" /> Szybkie dołączenie
                    </Button>
                  </CardTitle>
                  <div className="flex gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setLobbyGameFilter('all')}
                      className={`px-3 py-1 rounded-full text-xs font-medium border ${lobbyGameFilter === 'all' ? 'bg-cyan-600 text-white border-cyan-500' : 'border-slate-300 text-slate-600'}`}
                    >
                      Wszystkie gry
                    </button>
                    {lobbyFilterGameChips.map(([k, g]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setLobbyGameFilter(k)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border ${lobbyGameFilter === k ? 'bg-purple-600 text-white border-purple-500' : 'border-slate-300 text-slate-600'}`}
                      >
                        {g.name}{openRoomsByGame[k] ? ` (${openRoomsByGame[k]})` : ''}
                      </button>
                    ))}
                  </div>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <div className="flex justify-center py-8"><Loader2 className="w-8 h-8 animate-spin text-purple-500" /></div>
                  ) : lobbyRoomsFiltered.length === 0 ? (
                    <div className="text-center py-8 text-slate-500">
                      <span className="text-4xl block mb-3">🎯</span>
                      <p className="mb-3">Brak otwartych pokoi{lobbyGameFilter !== 'all' ? ' w tej grze' : ''}</p>
                      <Button className="bg-gradient-to-r from-purple-600 to-cyan-600" onClick={() => { setSelectedGameType(lobbyGameFilter !== 'all' ? lobbyGameFilter : null); setShowCreate(true); }}>
                        <Plus className="w-4 h-4 mr-2" /> Utwórz pokój
                      </Button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm min-w-[520px]">
                        <thead>
                          <tr className="text-left text-slate-500 text-xs border-b border-slate-200">
                            <th className="py-2 pr-2 font-medium">Gra</th>
                            <th className="py-2 pr-2 font-medium">Gospodarz</th>
                            <th className="py-2 pr-2 font-medium">Tryb</th>
                            <th className="py-2 pr-2 font-medium">Stawka</th>
                            <th className="py-2 pr-2 font-medium">Czas</th>
                            <th className="py-2 pr-2 font-medium">Limit</th>
                            <th className="py-2 font-medium text-right">Akcja</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80">
                          {lobbyRoomsFiltered.map((room) => {
                            const meta = MULTIPLAYER_TYPES[room.game_type];
                            const isOwn = room.player1_id === user?.id;
                            const modeBadge = { classic: 'Klasyczna', point_duel: '⚔️ netPunkt', ranked: '🏆 ELO' }[room.game_mode || 'classic'];
                            return (
                              <tr
                                key={room.id}
                                data-e2e-room-id={room.id}
                                data-e2e-game-type={room.game_type}
                                data-e2e-seated={`${seatedPlayersFromRoom(room)}/${room.max_players || 2}`}
                                className="hover:bg-white/60"
                              >
                                <td className="py-2.5 pr-2 text-slate-900 font-medium">{meta?.name || room.game_type}</td>
                                <td className="py-2.5 pr-2 text-slate-800">{roomPlayerLabel(room, 1, '—')}</td>
                                <td className="py-2.5 pr-2 text-slate-600">{modeBadge}</td>
                                <td className="py-2.5 pr-2">{room.bet_points > 0 ? formatNp(room.bet_points) : '—'}</td>
                                <td className="py-2.5 pr-2 text-slate-600">{room.time_per_move > 0 ? `${Math.round(room.time_per_move / 60)} min/ruch` : '—'}</td>
                                <td className="py-2.5 pr-2 font-mono text-xs text-amber-700">
                                  <span className="text-slate-600">
                                    {seatedPlayersFromRoom(room)}/{room.max_players || 2}
                                  </span>
                                  {' · '}
                                  {lobbyWaitLabel(room)}
                                </td>
                                <td className="py-2.5 text-right">
                                  {!isOwn ? (
                                    <Button size="sm" onClick={() => joinMutation.mutate(room)} disabled={joinMutation.isPending} className="bg-emerald-600 hover:bg-emerald-700 h-8">
                                      <Play className="w-3 h-3 mr-1" /> Dołącz
                                    </Button>
                                  ) : (
                                    <Button size="sm" variant="outline" onClick={() => setActiveRoom(room)} className="border-purple-300 text-purple-600 h-8">
                                      Wróć
                                    </Button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
              </motion.div>

              <Button onClick={() => setShowCreate(true)} className="w-full bg-gradient-to-r from-purple-600 to-cyan-600">
                <Plus className="w-4 h-4 mr-2" /> Nowa gra multiplayer
              </Button>
            </motion.div>
          )}

          {/* ── LOSOWE (Wheel + Scratch) ──────────────────────────────────── */}
          {mainTab === 'losowe' && (
            <motion.div key="losowe" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              {/* Sub-selector */}
              <div className="flex gap-3 mb-6">
                {[
                  { key: 'wheel',   label: 'Koło fortuny', icon: '🎡', color: 'amber'  },
                  { key: 'scratch', label: 'Zdrapka',      icon: '🎰', color: 'yellow' },
                ].map(t => (
                  <button
                    key={t.key}
                    onClick={() => setLososSub(t.key)}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-semibold text-sm border transition-all ${
                      lososSub === t.key
                        ? t.color === 'amber'
                          ? 'bg-amber-100 border-amber-500/50 text-amber-300'
                          : 'bg-yellow-100 border-yellow-500/50 text-yellow-300'
                        : 'border-slate-200 text-slate-500 hover:bg-slate-200/50'
                    }`}
                  >
                    <span className="text-xl">{t.icon}</span> {t.label}
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait">
                {lososSub === 'wheel' && (
                  <motion.div key="wheel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {getSetting('wheel_enabled') ? (
                      <Card className="bg-slate-200/500 border-amber-500/20 max-w-sm mx-auto">
                        <CardHeader>
                          <CardTitle className="text-slate-900 text-center">🎡 Koło Fortuny</CardTitle>
                          <p className="text-slate-500 text-sm text-center">Kręć raz dziennie i wygraj punkty!</p>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="rounded-xl bg-amber-500/5 border border-amber-500/15 p-3 space-y-1.5">
                            <p className="text-amber-300 text-xs font-semibold uppercase tracking-wide">Jak grać</p>
                            {[
                              { icon: '🖱️', text: 'Kliknij przycisk ZAKRĘĆ' },
                              { icon: '🎯', text: 'Wskazówka zatrzymuje się losowo' },
                              { icon: '🏆', text: 'netPunktów dodawane automatycznie' },
                              { icon: '⏰', text: 'Jedno kręcenie co 24 godziny' },
                            ].map((step, i) => (
                              <div key={i} className="flex items-start gap-2">
                                <span className="text-sm leading-5">{step.icon}</span>
                                <p className="text-slate-500 text-xs leading-5">{step.text}</p>
                              </div>
                            ))}
                          </div>
                          <FortuneWheel user={user} />
                        </CardContent>
                      </Card>
                    ) : (
                      <div className="text-center py-16 text-slate-500">
                        <span className="text-5xl block mb-4">🎡</span>
                        <p>Koło fortuny jest tymczasowo wyłączone.</p>
                      </div>
                    )}
                  </motion.div>
                )}

                {lososSub === 'scratch' && (
                  <motion.div key="scratch" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {getSetting('scratch_enabled') ? (
                      <Card className="bg-slate-200/500 border-yellow-500/20 max-w-sm mx-auto">
                        <CardContent className="p-6 space-y-4">
                          <div className="rounded-xl bg-yellow-500/5 border border-yellow-500/15 p-3 space-y-1.5">
                            <p className="text-yellow-300 text-xs font-semibold uppercase tracking-wide">Jak grać</p>
                            {[
                              { icon: '📺', text: 'Obejrzyj reklamę aby odblokować zdrapkę' },
                              { icon: '🖱️', text: 'Klikaj lub przeciągaj po polach' },
                              { icon: '🎰', text: '3 takie same symbole = WYGRANA' },
                              { icon: '✨', text: 'Wygrywające pola podświetlą się złotem' },
                            ].map((step, i) => (
                              <div key={i} className="flex items-start gap-2">
                                <span className="text-sm leading-5">{step.icon}</span>
                                <p className="text-slate-500 text-xs leading-5">{step.text}</p>
                              </div>
                            ))}
                          </div>
                          <ScratchCard user={user} />
                        </CardContent>
                      </Card>
                    ) : (
                      <div className="text-center py-16 text-slate-500">
                        <span className="text-5xl block mb-4">🎰</span>
                        <p>Zdrapka jest tymczasowo wyłączona.</p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* ── RANKING ───────────────────────────────────────────────────── */}
          {mainTab === 'ranking' && (
            <motion.div key="ranking" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-6">
              <EloSystemInfo compact className="mb-2" />
              <GameRankings />
              <MultiplayerLeaderboard currentUserId={user?.id} />
            </motion.div>
          )}

          {/* ── GRY SOLO (na końcu listy zakładek) ───────────────────────── */}
          {mainTab === 'solo' && (
            <motion.div key="solo" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <SubTabs items={SOLO_SUBCATEGORIES} active={soloSub} onChange={setSoloSub} />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleSoloGames.map((game, i) => (
                  <SoloGameCard
                    key={game.key}
                    game={game}
                    enabled={getSetting(game.setting)}
                    onPlay={(k) => (getSetting('games_pre_ad_enabled') ? setPendingGame(k) : setSoloGame(k))}
                    onRules={() => setRulesGameKey(game.key)}
                    delay={i * 0.07}
                  />
                ))}
              </div>

              {visibleSoloGames.length === 0 && (
                <div className="text-center py-16 text-slate-500">
                  <span className="text-5xl block mb-3">🎮</span>
                  Brak gier w tej kategorii
                </div>
              )}

              <div className="grid grid-cols-3 gap-4 mt-8">
                {[
                  { label: 'Rozegrane', value: user?.games_played || 0, icon: '🎮' },
                  { label: 'Wygrane',   value: user?.games_won    || 0, icon: '🏆' },
                  { label: 'Win Rate',  value: user?.games_played ? `${Math.round((user.games_won||0)/user.games_played*100)}%` : '—', icon: '📊' },
                ].map((s, i) => (
                  <Card key={i} className="bg-slate-200/500 border-purple-200 text-center">
                    <CardContent className="p-3">
                      <p className="text-2xl mb-1">{s.icon}</p>
                      <p className="text-slate-900 font-bold text-lg">{s.value}</p>
                      <p className="text-slate-500 text-xs">{s.label}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className="mt-6"><GameAchievements user={user} /></div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      <GameRulesDialog
        open={!!rulesGameKey}
        gameKey={rulesGameKey}
        catalogDesc={SOLO_GAMES.find((g) => g.key === rulesGameKey)?.desc}
        onClose={() => setRulesGameKey(null)}
        onPlay={rulesGameKey && MULTIPLAYER_TYPES[rulesGameKey] ? () => {
          setSelectedGameType(rulesGameKey);
          getSetting('games_pre_ad_show_multiplayer') ? setPendingMultiGame(rulesGameKey) : setShowCreate(true);
        } : undefined}
      />

      <CreateRoomDialog
        open={showCreate}
        onClose={() => { setShowCreate(false); setSelectedGameType(null); }}
        user={user}
        onCreate={(form) => createMutation.mutate(form)}
        isPending={createMutation.isPending}
        initialGameType={selectedGameType}
      />
    </div>
  );
}
