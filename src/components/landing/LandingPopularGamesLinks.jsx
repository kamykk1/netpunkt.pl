import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { MULTIPLAYER_GAME_CATALOG, sortCatalogEntries } from '@/lib/gameCatalog';
import { publicGamePath } from '@/lib/publicGameLanding';

/** SEO: linki do publicznych landingów /Gra/* — lazy na stronie głównej (CWV). */
export default function LandingPopularGamesLinks() {
  const topGames = useMemo(
    () => sortCatalogEntries(Object.entries(MULTIPLAYER_GAME_CATALOG)).slice(0, 10),
    [],
  );

  return (
    <section className="py-8 px-4 bg-slate-50 border-b border-slate-200" aria-labelledby="landing-popular-games">
      <div className="max-w-4xl mx-auto text-center">
        <h2 id="landing-popular-games" className="text-lg font-bold text-slate-900">
          Popularne gry online
        </h2>
        <p className="text-sm text-slate-600 mt-1 mb-4">
          Zasady i opisy bez logowania — pełna rozgrywka multiplayer po bezpłatnej rejestracji.
        </p>
        <ul className="flex flex-wrap justify-center gap-2 list-none p-0 m-0">
          {topGames.map(([key, game]) => (
            <li key={key}>
              <Link
                to={publicGamePath(key)}
                className="text-sm px-3 py-1 rounded-full bg-white border border-purple-200 text-purple-800 hover:bg-purple-50 transition-colors"
              >
                {game.name}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-slate-600">
          <Link to={createPageUrl('Games')} className="text-cyan-700 hover:underline font-medium">
            Strefa gier
          </Link>
          <span className="mx-2 text-slate-300" aria-hidden>·</span>
          <Link to={createPageUrl('GameRulesHub')} className="text-cyan-700 hover:underline font-medium">
            Wszystkie zasady
          </Link>
        </p>
      </div>
    </section>
  );
}