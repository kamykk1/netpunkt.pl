import React, { useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { usePageSeo } from '@/hooks/usePageSeo';
import { useJsonLd } from '@/hooks/useJsonLd';
import { gamePublicLandingJsonLd } from '@/lib/seoJsonLd';
import { resolvePublicGame, publicGamePath } from '@/lib/publicGameLanding';
import { resolveGameRules } from '@/lib/gameRulesContent';
import { usePublicLegalSettings, parseGameRulesOverrides } from '@/hooks/usePublicLegalSettings';
import { Button } from '@/components/ui/button';

/** Publiczna strona gry (SEO) — bez logowania, CTA do rejestracji. */
export default function GamePublicLanding() {
  const { gameKey: rawSlug } = useParams();
  const { data: legal } = usePublicLegalSettings();
  const resolved = useMemo(() => {
    const base = resolvePublicGame(rawSlug);
    if (!base) return null;
    const overrides = parseGameRulesOverrides(legal?.legal_game_rules_json);
    return {
      ...base,
      rules: resolveGameRules(base.key, base.catalog?.desc ?? '', overrides),
    };
  }, [rawSlug, legal?.legal_game_rules_json]);
  const jsonLd = useMemo(
    () => (resolved ? gamePublicLandingJsonLd(resolved) : []),
    [resolved],
  );
  useJsonLd(jsonLd);
  usePageSeo({
    title: resolved
      ? `${resolved.rules.title} online — graj na netpunkt.pl`
      : 'Zasady gier — netpunkt.pl',
    description: resolved?.rules.summary ?? 'Instrukcje gier na netpunkt.pl.',
    canonicalPath: resolved ? publicGamePath(resolved.key) : createPageUrl('GameRulesHub'),
  });

  if (!resolved) {
    return <Navigate to={createPageUrl('GameRulesHub')} replace />;
  }

  const { key, rules, catalog } = resolved;
  const title = rules.title;
  const description = rules.summary;

  const playersLabel = catalog?.maxPlayers
    ? `Do ${catalog.maxPlayers} graczy`
    : 'Tryb solo lub multiplayer';

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        <nav className="text-xs text-slate-500 mb-4">
          <Link to="/" className="hover:text-purple-700">netPunkt</Link>
          {' · '}
          <Link to={createPageUrl('GameRulesHub')} className="hover:text-purple-700">Zasady gier</Link>
          {' · '}
          <span className="text-slate-700">{title}</span>
        </nav>

        <header className="mb-8">
          <p className="text-xs uppercase tracking-wide text-purple-600 font-semibold">Gra online</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">{title}</h1>
          <p className="text-slate-600 mt-3 leading-relaxed">{description}</p>
          {catalog && (
            <p className="text-sm text-slate-500 mt-2">{playersLabel}</p>
          )}
        </header>

        <div className="flex flex-wrap gap-2 mb-8">
          <Button asChild className="bg-purple-600 hover:bg-purple-700">
            <Link to={createPageUrl('Login')}>Zaloguj się i graj</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={createPageUrl('GameRulesHub')}>Wszystkie zasady</Link>
          </Button>
        </div>

        {rules.sections?.length > 0 && (
          <section className="space-y-6 border-t border-slate-200 pt-8">
            <h2 className="text-lg font-semibold text-slate-900">Zasady</h2>
            {rules.sections.map((sec) => (
              <div
                key={sec.heading}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <h3 className="font-medium text-slate-900">{sec.heading}</h3>
                <p className="text-slate-600 text-sm mt-2 leading-relaxed">{sec.body}</p>
              </div>
            ))}
          </section>
        )}

        <p className="text-xs text-slate-500 mt-10">
          Gra wymaga bezpłatnego konta. Szczegóły punktów i rankingów w{' '}
          <Link to={createPageUrl('About')} className="text-purple-700 underline">O nas</Link>.
        </p>
      </div>
    </div>
  );
}