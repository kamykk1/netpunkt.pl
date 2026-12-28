/**
 * Katalog gier wieloosobowych netPunkt — jedna definicja dla lobby, SEO i tworzenia pokoi.
 */
import { GAME_RULES } from '@/lib/gameRulesContent.js';
import {
  Crown, CircleDot, Type, Dices, Square, Target, FlipHorizontal, Ship, Grid3X3, Circle,
  Spade, Mic2, Dice5, Castle, Puzzle, Footprints, Layers, Heart, Club, Gem, Users,
  Gamepad2, CircleDashed, Hexagon, Flag, Languages, Grid2X2,
} from 'lucide-react';

export const ENGINE = { FULL: 'full', PARTY: 'party' };

export const PARTY_GAME_KEYS = [];

export const MULTIPLAYER_GAME_CATALOG = {
  chess: { key: 'chess', name: 'Szachy', icon: Crown, color: 'from-stone-500 to-stone-700', desc: 'Szach-mat królowi — roszada, promocja piona, obowiązkowa obrona szacha.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL, popularity: 1516 },
  literaki: { key: 'literaki', name: 'Literaki', icon: Type, color: 'from-amber-500 to-orange-700', desc: 'Plansza 15×15, słownik PL z odmianami, premie ×2/×3 i kolorów płytek.', subcategory: 'umyslowe', maxPlayers: 2, engine: ENGINE.FULL, popularity: 1839 },
  checkers: { key: 'checkers', name: 'Warcaby', icon: CircleDot, color: 'from-red-700 to-rose-900', desc: '8×8: obowiązkowe bicia, damki po przekątnej.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL, popularity: 373 },
  kulki: { key: 'kulki', name: 'Kulki', icon: CircleDashed, color: 'from-fuchsia-600 to-purple-800', desc: 'Strzał po torze z suwakami mocy i celu — pierwszy z 50 netPunktów wygrywa.', subcategory: 'zrecznosciowe', maxPlayers: 4, engine: ENGINE.FULL, popularity: 957 },
  ludo: { key: 'ludo', name: 'Chińczyk', icon: Dices, color: 'from-green-600 to-emerald-800', desc: 'Do 4 graczy — wprowadź pionki na metę.', subcategory: 'planszowe', maxPlayers: 4, engine: ENGINE.FULL, popularity: 271 },
  mahjong: { key: 'mahjong', name: 'Mahjong', icon: Layers, color: 'from-teal-600 to-cyan-800', desc: 'Uproszczony mahjong 2-os.: dobieraj, odrzucaj, złóż zwycięską rękę.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL, popularity: 717 },
  domino: { key: 'domino', name: 'Domino', icon: Square, color: 'from-lime-600 to-green-800', desc: 'Double-six do 100 punktów w meczu.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL, popularity: 443 },
  monopoly: { key: 'monopoly', name: 'Monopol', icon: Castle, color: 'from-yellow-600 to-amber-800', desc: 'Minimonopol netPunkt: rzut kośćmi, kupowanie pól, pierwszy bez gotówki przegrywa.', subcategory: 'planszowe', maxPlayers: 6, engine: ENGINE.FULL, popularity: 54 },
  gomoku: { key: 'gomoku', name: 'Gomoku', icon: Target, color: 'from-slate-600 to-zinc-800', desc: 'Pięć kamieni w rzędzie na 15×15.', subcategory: 'strategiczne', maxPlayers: 2, engine: ENGINE.FULL, popularity: 43 },
  pilka: { key: 'pilka', name: 'Piłka', icon: Footprints, color: 'from-sky-600 to-blue-800', desc: 'Rzuty karne 1v1 lub drużynowo — strzelec vs bramkarz do 5 goli.', subcategory: 'zrecznosciowe', maxPlayers: 6, engine: ENGINE.FULL, popularity: 21 },
  kalambury: { key: 'kalambury', name: 'Kalambury', icon: Mic2, color: 'from-pink-600 to-rose-800', desc: 'Prezenter opisuje hasło, reszta zgaduje — pierwszy do 12 netPunktów.', subcategory: 'towarzyskie', maxPlayers: 8, engine: ENGINE.FULL, popularity: 50 },
  reversi: { key: 'reversi', name: 'Reversi', icon: FlipHorizontal, color: 'from-emerald-700 to-teal-900', desc: 'Othello 8×8 — odwracaj dyski przeciwnika.', subcategory: 'strategiczne', maxPlayers: 2, engine: ENGINE.FULL, popularity: 64 },
  kosci: { key: 'kosci', name: 'Kości', icon: Dice5, color: 'from-orange-600 to-red-800', desc: '5 kości, 3 rzuty w turze — trójki, jedynki i piątki; zbankuj lub ryzykuj farkla. Gra do 10 000.', subcategory: 'towarzyskie', maxPlayers: 6, engine: ENGINE.FULL },
  tryktrak: { key: 'tryktrak', name: 'Tryktrak', icon: Gem, color: 'from-amber-700 to-yellow-900', desc: 'Wyścig 2-os. do 100 pól — rzut 2 kośćmi, para daje podwójny ruch.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL },
  game358: { key: 'game358', name: '3-5-8', icon: Spade, color: 'from-indigo-700 to-violet-900', desc: 'Trzech graczy, kontrakty 3/5/8 lew, atut z talonu — gra do 11 netPunktów.', subcategory: 'karciane', maxPlayers: 3, engine: ENGINE.FULL },
  makao: { key: 'makao', name: 'Makao', icon: Club, color: 'from-green-700 to-lime-900', desc: 'Układaj karty na stos (kolor/ranga), specjalne 2 i walet/dama, rzuć „Makao” przy jednej karcie.', subcategory: 'karciane', maxPlayers: 4, engine: ENGINE.FULL, popularity: 174 },
  baska: { key: 'baska', name: 'Baśka', icon: Users, color: 'from-violet-600 to-purple-800', desc: 'Jedno słowo podpowiedzi, zgaduj hasło — pierwszy do 10 netPunktów.', subcategory: 'towarzyskie', maxPlayers: 8, engine: ENGINE.FULL },
  pan: { key: 'pan', name: 'Pan', icon: Crown, color: 'from-stone-600 to-zinc-800', desc: '4 graczy, atut, lewy — unikaj punktów (1 za lewę), wygraj mając najmniej do 50.', subcategory: 'karciane', maxPlayers: 4, engine: ENGINE.FULL },
  bridge: { key: 'bridge', name: 'Brydż', icon: Layers, color: 'from-blue-800 to-indigo-950', desc: 'Licytacja 1♣–7NT, kontrakt 6+lew, gra w parach — uproszczony brydż netPunkt.', subcategory: 'karciane', maxPlayers: 4, engine: ENGINE.FULL },
  piki: { key: 'piki', name: 'Piki', icon: Spade, color: 'from-slate-700 to-gray-900', desc: 'Spades w parach: licytacja 0–13 lew, piki jako atut — do 300 netPunktów drużynowo.', subcategory: 'karciane', maxPlayers: 4, engine: ENGINE.FULL },
  duren: { key: 'duren', name: 'Dureń', icon: Heart, color: 'from-rose-600 to-pink-900', desc: 'Durak 2-os.: atak, obrona, podkładanie — talia 36, atut z talii.', subcategory: 'karciane', maxPlayers: 2, engine: ENGINE.FULL, popularity: 121 },
  planowanie: { key: 'planowanie', name: 'Planowanie', icon: Puzzle, color: 'from-cyan-700 to-blue-900', desc: '2–6 graczy: surowce, 2 akcje na turę, budowa za 3 netPunktów — pierwszy z 20 wygrywa.', subcategory: 'towarzyskie', maxPlayers: 6, engine: ENGINE.FULL },
  kanasta: { key: 'kanasta', name: 'Kanasta', icon: Gem, color: 'from-emerald-700 to-green-900', desc: 'Kanasta 4-os. w parach: meld 3+, talia 104 kart — uproszczone reguły do 1500 netPunktów.', subcategory: 'karciane', maxPlayers: 4, engine: ENGINE.FULL },
  remik_gin: { key: 'remik_gin', name: 'Remik gin', icon: Circle, color: 'from-teal-700 to-emerald-900', desc: 'Gin rummy 2-os.: dobieranie, knock do 10 deadwood, gin +25 — gra do 100 netPunktów.', subcategory: 'karciane', maxPlayers: 2, engine: ENGINE.FULL },
  kierki: { key: 'kierki', name: 'Kierki', icon: Heart, color: 'from-red-600 to-rose-900', desc: 'Hearts: lewy, unikaj kierów i pikowej damy, gra do 100 netPunktów.', subcategory: 'karciane', maxPlayers: 4, engine: ENGINE.FULL, popularity: 441 },
  skat: { key: 'skat', name: 'Skat', icon: Spade, color: 'from-zinc-700 to-stone-900', desc: 'Skat 3-os.: licytacja, skat, atut, deklarujący ≥61 netPunktów kart w lewach.', subcategory: 'karciane', maxPlayers: 3, engine: ENGINE.FULL },
  kierki_anulowane: { key: 'kierki_anulowane', name: 'Kierki anulowane', icon: Heart, color: 'from-rose-700 to-red-950', desc: 'Kierki: lewy bez kar = anulowane; runda bez punktów, gdy każdy wziął lewę.', subcategory: 'karciane', maxPlayers: 4, engine: ENGINE.FULL },
  tysiac: { key: 'tysiac', name: 'Tysiąc', icon: Spade, color: 'from-indigo-600 to-purple-900', desc: '3 graczy, licytacja, 1000 netPunktów.', subcategory: 'karciane', maxPlayers: 3, engine: ENGINE.FULL, popularity: 2804 },
  battleship: { key: 'battleship', name: 'Okręty', icon: Ship, color: 'from-blue-600 to-cyan-600', desc: 'Zatop flotę przeciwnika 10×10.', subcategory: 'strategiczne', maxPlayers: 2, engine: ENGINE.FULL },
  tictactoe: { key: 'tictactoe', name: 'Kółko i Krzyżyk', icon: Grid3X3, color: 'from-purple-600 to-pink-600', desc: 'Trzy w linii 3×3.', subcategory: 'strategiczne', maxPlayers: 2, engine: ENGINE.FULL },
  connect4: { key: 'connect4', name: 'Cztery w rzędzie', icon: Circle, color: 'from-red-600 to-yellow-500', desc: 'Cztery żetony w linii.', subcategory: 'strategiczne', maxPlayers: 2, engine: ENGINE.FULL },
  slownoku: { key: 'slownoku', name: 'Słówoku', icon: Languages, color: 'from-violet-600 to-purple-900', desc: 'Polski Wordle na zmianę — 6 prób, 5 liter, pierwsze trafione słowo wygrywa.', subcategory: 'umyslowe', maxPlayers: 2, engine: ENGINE.FULL, popularity: 420 },
  mlynek: { key: 'mlynek', name: 'Młynek', icon: Grid2X2, color: 'from-amber-700 to-orange-900', desc: 'Nine men\'s morris — ustaw piony, twórz młynki i zbieraj przeciwnika.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL },
  go: { key: 'go', name: 'Go', icon: Circle, color: 'from-slate-700 to-zinc-950', desc: 'Go 9×9 — zajmuj terytorium, chwyć grupy bez libertii.', subcategory: 'strategiczne', maxPlayers: 2, engine: ENGINE.FULL },
  sznap66: { key: 'sznap66', name: '66 / Sznap', icon: Spade, color: 'from-rose-700 to-red-950', desc: 'Austriacki sznap: talia 24, atut, małżeństwo +20 — pierwszy z 66 netPunktów.', subcategory: 'karciane', maxPlayers: 2, engine: ENGINE.FULL },
  bino: { key: 'bino', name: 'Bino', icon: Grid3X3, color: 'from-pink-600 to-rose-800', desc: 'Bingo 2–8 osób — losowane numery, pierwsza linia na karcie wygrywa.', subcategory: 'towarzyskie', maxPlayers: 8, engine: ENGINE.FULL },
  hex: { key: 'hex', name: 'Hex', icon: Hexagon, color: 'from-indigo-600 to-blue-900', desc: 'Połącz swoje boki planszy hex — czerwony góra–dół, niebieski lewo–prawo.', subcategory: 'strategiczne', maxPlayers: 2, engine: ENGINE.FULL },
  mankala: { key: 'mankala', name: 'Mankala', icon: CircleDot, color: 'from-lime-700 to-green-900', desc: 'Kalah — rozsiewaj kamienie, zbieraj w magazynie, więcej kamieni wygrywa.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL },
  szogi: { key: 'szogi', name: 'Szogi (mini)', icon: Crown, color: 'from-red-800 to-rose-950', desc: 'Uproszczone szogi 5×5 — król i piony w palisadzie.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL },
  xiangqi: { key: 'xiangqi', name: 'Xiangqi (mini)', icon: Castle, color: 'from-red-600 to-amber-900', desc: 'Chińskie szachy w wersji mini — złap generała przeciwnika.', subcategory: 'planszowe', maxPlayers: 2, engine: ENGINE.FULL },
  wyscigi: { key: 'wyscigi', name: 'Wyścigi', icon: Flag, color: 'from-cyan-600 to-blue-800', desc: 'Arcade na planszy: kość 1–6, opcjonalny turbo +2, wyścig do mety na 40 polach — 2–4 graczy na przemian.', subcategory: 'zrecznosciowe', maxPlayers: 4, engine: ENGINE.FULL },
  pasjans_wyscigowy: {
    key: 'pasjans_wyscigowy',
    name: 'Pasjans wyścigowy',
    icon: Spade,
    color: 'from-indigo-600 to-violet-900',
    desc: 'Równoległy Klondike 2–4 os.: własna talia u każdego — kto pierwszy położy 52 karty na stosach, wygrywa pojedynek.',
    subcategory: 'karciane',
    maxPlayers: 4,
    engine: ENGINE.FULL,
    popularity: 120,
  },
};

for (const key of Object.keys(MULTIPLAYER_GAME_CATALOG)) {
  const summary = GAME_RULES[key]?.summary;
  if (summary) MULTIPLAYER_GAME_CATALOG[key].desc = summary;
}

export const MULTIPLAYER_TYPES = MULTIPLAYER_GAME_CATALOG;

export const MULTI_SUBCATEGORIES = [
  { key: 'all', label: 'Wszystkie', icon: Gamepad2 },
  { key: 'planszowe', label: 'Planszowe', icon: Layers },
  { key: 'strategiczne', label: 'Strategiczne', icon: Target },
  { key: 'umyslowe', label: 'Słowne', icon: Type },
  { key: 'karciane', label: 'Karciane', icon: Spade },
  { key: 'towarzyskie', label: 'Towarzyskie', icon: Mic2 },
  { key: 'zrecznosciowe', label: 'Zręcznościowe', icon: Footprints },
];

export function catalogEntries(filterSub = 'all') {
  const entries = Object.entries(MULTIPLAYER_GAME_CATALOG);
  if (filterSub === 'all') return entries;
  return entries.filter(([, g]) => g.subcategory === filterSub);
}

/** Popularność Kurnik-style (0 gdy brak pola w katalogu). */
export function catalogPopularity(game) {
  const n = Number(game?.popularity);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Sortowanie kafelków: najpierw online, potem otwarte pokoje, potem popularity, nazwa PL.
 */
export function compareCatalogGames(aKey, aGame, bKey, bGame, { onlineByGame = {}, openRoomsByGame = {} } = {}) {
  const oa = onlineByGame[aKey] ?? 0;
  const ob = onlineByGame[bKey] ?? 0;
  if (ob !== oa) return ob - oa;
  const ra = openRoomsByGame[aKey] ?? 0;
  const rb = openRoomsByGame[bKey] ?? 0;
  if (rb !== ra) return rb - ra;
  const pa = catalogPopularity(aGame);
  const pb = catalogPopularity(bGame);
  if (pb !== pa) return pb - pa;
  return String(aGame?.name ?? aKey).localeCompare(String(bGame?.name ?? bKey), 'pl');
}

export function sortCatalogEntries(entries, { onlineByGame = {}, openRoomsByGame = {} } = {}) {
  return [...entries].sort((a, b) => compareCatalogGames(a[0], a[1], b[0], b[1], { onlineByGame, openRoomsByGame }));
}

export function isPartyGame(key) {
  return PARTY_GAME_KEYS.includes(key);
}

export function defaultMaxPlayers(key) {
  return MULTIPLAYER_GAME_CATALOG[key]?.maxPlayers ?? 2;
}
