import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const THEME_KEY = 'netpunkt-game-board-theme';

/** @returns {'light' | 'dark'} */
export function readGameBoardTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function writeGameBoardTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme === 'dark' ? 'dark' : 'light');
  } catch {
    /* ignore */
  }
}

/**
 * Wspólna ramka planszy (Faza D) — spójne tło, obramowanie, opcjonalny motyw ciemny.
 */
export default function GameBoardShell({
  children,
  className,
  theme = 'light',
  onThemeToggle,
  showThemeToggle = true,
  'data-testid': dataTestId,
}) {
  const dark = theme === 'dark';

  return (
    <section
      data-testid={dataTestId}
      data-game-theme={dark ? 'dark' : 'light'}
      className={cn(
        'game-board-shell rounded-xl border p-4 sm:p-5 shadow-sm transition-colors',
        dark
          ? 'bg-slate-900/95 border-slate-600 text-slate-100'
          : 'bg-gradient-to-b from-slate-100/90 to-white border-purple-200 text-slate-900',
        className,
      )}
    >
      {showThemeToggle && onThemeToggle && (
        <div className="flex justify-end mb-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={dark ? 'text-slate-300 hover:text-white' : 'text-slate-600'}
            onClick={onThemeToggle}
            aria-label={dark ? 'Motyw jasny' : 'Motyw ciemny'}
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
        </div>
      )}
      <div className="game-board-shell__body min-h-[12rem]">{children}</div>
    </section>
  );
}