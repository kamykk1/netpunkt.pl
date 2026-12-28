/**
 * Lazy load komponentów gier — mniejszy bundle wejściowy Strefy gier (Faza C).
 */
import { lazy } from 'react';

export const BattleshipGame = lazy(() => import('./BattleshipGame.jsx'));
export const TicTacToeGame = lazy(() => import('./TicTacToeGame.jsx'));
export const Connect4Game = lazy(() => import('./Connect4Game.jsx'));
export const ChessGame = lazy(() => import('./ChessGame.jsx'));
export const CheckersGame = lazy(() => import('./CheckersGame.jsx'));
export const LudoGame = lazy(() => import('./LudoGame.jsx'));
export const LiterakiGame = lazy(() => import('./LiterakiGame.jsx'));
export const DominoGame = lazy(() => import('./DominoGame.jsx'));
export const TysiacGame = lazy(() => import('./TysiacGame.jsx'));
export const GomokuGame = lazy(() => import('./GomokuGame.jsx'));
export const ReversiGame = lazy(() => import('./ReversiGame.jsx'));
export const DurenGame = lazy(() => import('./DurenGame.jsx'));
export const MakaoGame = lazy(() => import('./MakaoGame.jsx'));
export const KierkiGame = lazy(() => import('./KierkiGame.jsx'));
export const Game358Game = lazy(() => import('./Game358Game.jsx'));
export const PikiGame = lazy(() => import('./PikiGame.jsx'));
export const KanastaGame = lazy(() => import('./KanastaGame.jsx'));
export const RemikGinGame = lazy(() => import('./RemikGinGame.jsx'));
export const SkatGame = lazy(() => import('./SkatGame.jsx'));
export const BridgeGame = lazy(() => import('./BridgeGame.jsx'));
export const KierkiAnulowaneGame = lazy(() => import('./KierkiAnulowaneGame.jsx'));
export const PanGame = lazy(() => import('./PanGame.jsx'));
export const BaskaGame = lazy(() => import('./BaskaGame.jsx'));
export const KosciGame = lazy(() => import('./KosciGame.jsx'));
export const TryktrakGame = lazy(() => import('./TryktrakGame.jsx'));
export const PlanowanieGame = lazy(() => import('./PlanowanieGame.jsx'));
export const KalamburyGame = lazy(() => import('./KalamburyGame.jsx'));
export const KulkiGame = lazy(() => import('./KulkiGame.jsx'));
export const MahjongGame = lazy(() => import('./MahjongGame.jsx'));
export const MonopolyGame = lazy(() => import('./MonopolyGame.jsx'));
export const PilkaGame = lazy(() => import('./PilkaGame.jsx'));
export const ClassicPackGames = lazy(() => import('./ClassicPackGames.jsx'));
export const QuizGame = lazy(() => import('./QuizGame.jsx'));
export const MemoryGame = lazy(() => import('./MemoryGame.jsx'));
export const MinesweeperGame = lazy(() => import('./MinesweeperGame.jsx'));
export const SnakeGame = lazy(() => import('./SnakeGame.jsx'));
export const PasjansGame = lazy(() => import('./PasjansGame.jsx'));
export const KulkiSoloGame = lazy(() => import('./KulkiSoloGame.jsx'));