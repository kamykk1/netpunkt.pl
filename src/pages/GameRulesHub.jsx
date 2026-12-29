import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { usePageSeo } from '@/hooks/usePageSeo';
import { useJsonLd } from '@/hooks/useJsonLd';
import { gameRulesHubJsonLd } from '@/lib/seoJsonLd';
import { GAME_RULES, resolveAllGameRules } from '@/lib/gameRulesContent';
import { usePublicLegalSettings, parseGameRulesOverrides } from '@/hooks/usePublicLegalSettings';
import { publicGamePath } from '@/lib/publicGameLanding';
import { MULTIPLAYER_GAME_CATALOG, sortCatalogEntries } from '@/lib/gameCatalog';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';

/** Publiczny katalog zasad gier — treść edukacyjna widoczna bez logowania (AdSense / SEO). */
export default function GameRulesHub() {
  const { data: legal } = usePublicLegalSettings();
  const rulesMap = useMemo(
    () => resolveAllGameRules(parseGameRulesOverrides(legal?.legal_game_rules_json)),
    [legal?.legal_game_rules_json],
  );
  const rulesJsonLd = useMemo(() => gameRulesHubJsonLd(), []);
  useJsonLd(rulesJsonLd);
  usePageSeo({
    title: 'Zasady gier online — netpunkt.pl',
    description:
      'Instrukcje gier solo i multiplayer na netpunkt.pl: szachy, literaki, pasjanse, warcaby i inne. Dowiedz się zasady przed rejestracją.',
    canonicalPath: '/GameRulesHub',
  });

  const entries = Object.entries(rulesMap);
  const popularMulti = useMemo(
    () => sortCatalogEntries(Object.entries(MULTIPLAYER_GAME_CATALOG))
      .filter(([key]) => GAME_RULES[key])
      .slice(0, 14),
    [],
  );
  const [open, setOpen] = useState(entries[0]?.[0] ?? '');

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        <header className="mb-8 text-center sm:text-left">
          <p className="text-xs uppercase tracking-wide text-purple-600 font-semibold">netpunkt.pl</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Zasady gier</h1>
          <p className="text-slate-600 mt-3 leading-relaxed">
            Poniżej znajdziesz opisy i instrukcje gier dostępnych po zalogowaniu. Serwis oferuje tryb solo oraz pokoje multiplayer z rankingiem.
            Żeby grać, załóż bezpłatne konto — reklamy (np. Google AdSense) mogą pojawić się krótko przed startem partii.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild className="bg-purple-600 hover:bg-purple-700">
              <Link to={createPageUrl('Login')}>Zaloguj się / załóż konto</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={createPageUrl('About')}>O nas</Link>
            </Button>
          </div>
        </header>

        {popularMulti.length > 0 && (
          <div className="mb-8 rounded-2xl border border-purple-100 bg-purple-50/50 p-4 sm:p-5">
            <p className="text-sm font-semibold text-slate-900 mb-2">Multiplayer — strony SEO</p>
            <div className="flex flex-wrap gap-2">
              {popularMulti.map(([key, cat]) => (
                <Link
                  key={key}
                  to={publicGamePath(key)}
                  className="text-xs sm:text-sm px-2.5 py-1 rounded-full bg-white border border-purple-200 text-purple-800 hover:bg-purple-100"
                >
                  {cat?.name ?? GAME_RULES[key]?.title ?? key}
                </Link>
              ))}
            </div>
          </div>
        )}

        <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-6">
          {entries.map(([key, game]) => (
            <AccordionItem key={key} value={key}>
              <AccordionTrigger className="text-left text-slate-900">{game.title}</AccordionTrigger>
              <AccordionContent className="text-slate-600 space-y-4 pb-4">
                <p className="font-medium text-slate-800">{game.summary}</p>
                <Link to={publicGamePath(key)} className="text-sm text-purple-700 hover:underline inline-block">
                  Strona gry (SEO) →
                </Link>
                {(game.sections || []).map((sec) => (
                  <div key={sec.heading}>
                    <h3 className="text-sm font-semibold text-slate-900">{sec.heading}</h3>
                    <p className="text-sm mt-1 leading-relaxed">{sec.body}</p>
                  </div>
                ))}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <p className="text-xs text-slate-500 mt-8 text-center">
          Pełna rozgrywka wymaga konta. Masz pytania?{' '}
          <Link to={createPageUrl('Contact')} className="text-purple-700 underline">Kontakt</Link>.
        </p>
      </div>
    </div>
  );
}