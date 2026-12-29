import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { useAuth } from '@/lib/AuthContext';
import { ArrowRight, Shield, Landmark, ShoppingBag, Gamepad2 } from 'lucide-react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { Button } from "@/components/ui/button";
import { supabase } from '@/lib/supabase';
import {
  LANDING_PAGE_CONFIG_KEY,
  buildDefaultLandingPageConfig,
  parseLandingPageConfig,
} from '@/lib/landingPageConfig';
import { usePublicAdSenseSettings } from '@/hooks/usePublicAdSenseSettings';
import LandingLiveStats from '@/components/landing/LandingLiveStats.jsx';

const LandingBannerCarousel = lazy(() => import('@/components/landing/LandingBannerCarousel'));
const LandingEarnMethodsCarousel = lazy(() =>
  import('@/components/landing/LandingBannerCarousel').then((m) => ({ default: m.LandingEarnMethodsCarousel })),
);
const AdSenseUnit = lazy(() => import('@/components/ads/AdSenseUnit.jsx'));
const LandingLiveStatsWide = lazy(() => import('@/components/landing/LandingLiveStats.jsx'));
const LandingPopularGamesLinks = lazy(() => import('@/components/landing/LandingPopularGamesLinks.jsx'));

function LandingSectionSkeleton({ className = 'min-h-[12rem]' }) {
  return <div className={`animate-pulse rounded-2xl bg-slate-200/80 ${className}`} aria-hidden />;
}

const LANDING_DEFAULTS = {
  landing_hero_top: 'Poznawaj nowych ludzi :)',
  landing_hero_main: 'Graj w gry, oglądaj reklamy, wykonuj misje, rywalizuj w turniejach, bierz udział w konkursach, kupuj u naszych partnerów',
  landing_hero_bottom: 'i zbieraj netPunktów które wymienisz na zakupy, nagrody lub też przelew bankowy.',
  landing_hero_badge: 'Gry online, punkty i przejrzyste zasady — dołącz za darmo',
  landing_cta_title: 'Gotowy na świetną zabawę i oszczędności ?',
  landing_cta_text: 'Dołącz do naszego grona które każdego dnia zbiera i wymienia zebrane netPunktów na wybraną przez siebie nagrodę. Rejestracja jest całkowicie darmowa i zajmuje ok 30 sekund.',
  landing_step_1: 'Zarejestruj się|Załóż bezpłatne konto w 30 sekund.',
  landing_step_2: 'Zbieraj netPunktów|Graj w gry, oglądaj reklamy, wykonuj misje, kupuj u naszych partnerów, polecaj nas znajomym i wiele więcej.',
  landing_step_3: 'Wymieniaj je na gifty|Zrób za nie zakupy, zagraj w gry, wymień na nagrodę lub przelew bankowy.',
};

export default function LandingPage() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();
  const adSense = usePublicAdSenseSettings();
  const [scrolled, setScrolled] = useState(false);
  const [content, setContent] = useState(LANDING_DEFAULTS);
  const [bannerConfig, setBannerConfig] = useState(() => buildDefaultLandingPageConfig());

  useEffect(() => {
    let cancelled = false;
    const keys = [...Object.keys(LANDING_DEFAULTS), LANDING_PAGE_CONFIG_KEY];
    supabase
      .rpc('get_public_site_settings', { p_keys: keys })
      .then(({ data }) => {
        if (cancelled || !data) return;
        const next = { ...LANDING_DEFAULTS };
        let configRaw = '';
        data.forEach(({ setting_key, setting_value }) => {
          if (setting_key === LANDING_PAGE_CONFIG_KEY) {
            configRaw = setting_value ?? '';
            return;
          }
          if (String(setting_value ?? '').trim()) next[setting_key] = setting_value;
        });
        setContent(next);
        setBannerConfig(parseLandingPageConfig(configRaw, next));
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!isLoadingAuth && isAuthenticated) {
      navigate(createPageUrl('Dashboard'), { replace: true });
    }
  }, [isAuthenticated, isLoadingAuth, navigate]);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 30);
    window.addEventListener('scroll', handler);
    return () => window.removeEventListener('scroll', handler);
  }, []);

  if (isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-4 border-purple-200 border-t-purple-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 overflow-x-hidden">
      <style>{`
        .landing-fade-in {
          animation: landingFadeIn 0.45s ease-out both;
        }
        @keyframes landingFadeIn {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .logo-text {
          font-family: 'Exo 2', sans-serif;
          font-weight: 900;
          background: linear-gradient(90deg, #7c3aed, #0891b2);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          letter-spacing: -0.5px;
        }
        .hero-glow {
          background: radial-gradient(ellipse 80% 60% at 50% 0%, rgba(139,92,246,0.10) 0%, transparent 70%);
        }
        .feature-card:hover {
          transform: translateY(-4px);
          transition: transform 0.2s ease;
        }
      `}</style>

      {/* NAVBAR */}
      <header className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled ? 'bg-white/95 backdrop-blur-xl border-b border-purple-200 shadow-sm' : 'bg-transparent'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 md:py-0 md:h-16 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <span className="flex items-center gap-2 flex-shrink-0">
              <NetPunktIcon className="w-5 h-5 text-purple-600" />
              <span className="logo-text text-2xl">netpunkt.pl</span>
            </span>
            <nav className="hidden md:flex items-center gap-2">
              <Link
                to={createPageUrl('FinancialCenter')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-cyan-200 text-cyan-700 hover:bg-cyan-50 transition-colors"
              >
                <Landmark className="w-3.5 h-3.5" />
                Centrum finansowe
              </Link>
              <Link
                to={createPageUrl('Cashback')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-emerald-200 text-emerald-700 hover:bg-emerald-50 transition-colors"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Centrum CashBack
              </Link>
              <Link
                to={createPageUrl('Games')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-purple-200 text-purple-700 hover:bg-purple-50 transition-colors"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                Strefa gier
              </Link>
            </nav>
          </div>
          <nav className="flex md:hidden gap-2 overflow-x-auto pb-1 w-full -mx-1 px-1" aria-label="Szybkie centra">
            <Link
              to={createPageUrl('FinancialCenter')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-cyan-200 text-cyan-700 whitespace-nowrap shrink-0"
            >
              <Landmark className="w-3.5 h-3.5" />
              Finanse
            </Link>
            <Link
              to={createPageUrl('Cashback')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-emerald-200 text-emerald-700 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              CashBack
            </Link>
            <Link
              to={createPageUrl('Games')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-purple-200 text-purple-700 whitespace-nowrap shrink-0"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              Strefa gier
            </Link>
          </nav>
          <div className="flex items-center gap-3 w-full md:w-auto justify-end">
            <LandingLiveStats compact />
            <Link to={createPageUrl('Login')}>
              <Button variant="ghost" className="text-slate-600 hover:text-slate-900 hover:bg-purple-100">
                Zaloguj się
              </Button>
            </Link>
            <Link to={createPageUrl('Login') + '?tab=register'}>
              <Button className="bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700 text-white">
                Zarejestruj się
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative pt-20 pb-4 px-4 hero-glow">
        {/* Background grid */}
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0wIDBoNjB2NjBIMHoiLz48cGF0aCBkPSJNNjAgMEgwdjYwIiBzdHJva2U9IiM4YjVjZjYiIHN0cm9rZS1vcGFjaXR5PSIuMDMiIHN0cm9rZS13aWR0aD0iLjUiLz48L2c+PC9zdmc+')] opacity-40 pointer-events-none" />

        <div className="relative max-w-5xl mx-auto landing-fade-in">
          <Suspense fallback={<LandingSectionSkeleton className="min-h-[14rem] sm:min-h-[18rem]" />}>
            <LandingBannerCarousel bannerConfig={bannerConfig} />
          </Suspense>
        </div>
      </section>

      <section className="py-6 px-4 bg-white border-b border-slate-200">
        <p className="text-center text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
          Na żywo z platformy
        </p>
        <Suspense fallback={<LandingSectionSkeleton className="min-h-[6rem]" />}>
          <LandingLiveStatsWide />
        </Suspense>
      </section>

      {/* Metody zarobku — pod głównym banerem */}
      <section className="py-4 sm:py-5 border-y border-slate-200 bg-white px-4">
        <div className="max-w-4xl mx-auto">
          <Suspense fallback={<LandingSectionSkeleton className="min-h-[10rem]" />}>
            <LandingEarnMethodsCarousel earnConfig={bannerConfig.slides?.earn_methods} />
          </Suspense>
        </div>
      </section>

      {adSense.canShowLanding && !isAuthenticated ? (
        <section className="py-6 px-4 bg-slate-50 border-y border-slate-200" aria-label="Reklama">
          <div className="max-w-3xl mx-auto">
            <Suspense fallback={<LandingSectionSkeleton className="min-h-[100px]" />}>
              <AdSenseUnit
                clientId={adSense.clientId}
                slotId={adSense.slotLanding}
                minHeight={100}
              />
            </Suspense>
            <p className="text-[10px] text-center text-slate-400 mt-2">
              Przychód z reklam Google nie jest dzielony z użytkownikami — służy utrzymaniu serwisu.
            </p>
          </div>
        </section>
      ) : null}

      <Suspense fallback={<LandingSectionSkeleton className="min-h-[8rem]" />}>
        <LandingPopularGamesLinks />
      </Suspense>

      {/* CTA */}
      <section className="py-24 px-4 bg-slate-100">
        <div className="max-w-3xl mx-auto text-center">
          <div className="p-12 rounded-3xl bg-gradient-to-br from-purple-100 via-white to-cyan-50 border border-purple-200 relative overflow-hidden landing-fade-in">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-100/50 to-cyan-100/50 pointer-events-none" />
            <Shield className="w-12 h-12 mx-auto mb-6 text-purple-500" />
            <h2 className="text-3xl sm:text-4xl font-black mb-4 text-slate-900">{content.landing_cta_title}</h2>
            <p className="text-slate-600 text-lg mb-8 max-w-xl mx-auto">
              {content.landing_cta_text}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link to={createPageUrl('Login') + '?tab=register'}>
                <Button size="lg" className="h-14 px-10 text-lg bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700 text-white shadow-xl shadow-purple-500/30">
                  Zarejestruj się teraz
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </Link>
              <Link to={createPageUrl('Login')}>
                <Button size="lg" variant="outline" className="h-14 px-10 text-lg border-purple-300 text-slate-700 hover:bg-purple-100 hover:text-slate-900">
                  Mam już konto
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200 py-10 px-4">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <span className="flex items-center gap-2">
            <NetPunktIcon className="w-4 h-4 text-purple-600" />
            <span className="logo-text text-xl">netpunkt.pl</span>
          </span>
          <div className="flex gap-6 text-sm text-slate-500">
            <Link to={createPageUrl('FinancialCenter')} className="hover:text-slate-800 transition-colors">Centrum finansowe</Link>
            <Link to={createPageUrl('Cashback')} className="hover:text-slate-800 transition-colors">Centrum CashBack</Link>
            <Link to={createPageUrl('Games')} className="hover:text-slate-800 transition-colors">Strefa gier</Link>
            <Link to={createPageUrl('Ranking')} className="hover:text-slate-800 transition-colors">Ranking</Link>
            <Link to={createPageUrl('Contact')} className="hover:text-slate-800 transition-colors">Kontakt</Link>
            <Link to={createPageUrl('About')} className="hover:text-slate-800 transition-colors">O nas</Link>
            <Link to={createPageUrl('GameRulesHub')} className="hover:text-slate-800 transition-colors">Zasady gier</Link>
            <Link to={createPageUrl('PrivacyPolicy')} className="hover:text-slate-800 transition-colors">Prywatność</Link>
            <Link to={createPageUrl('TermsOfService')} className="hover:text-slate-800 transition-colors">Regulamin</Link>
          </div>
          <p className="text-sm text-slate-500">© 2026 <NetPunktIcon className="inline-block w-3.5 h-3.5 align-text-bottom text-purple-600" />netpunkt.pl. Wszelkie prawa zastrzeżone.</p>
        </div>
        <p className="max-w-5xl mx-auto mt-6 text-center text-[11px] text-slate-400 select-all break-all">mylead-verification: a613cbe2a864668e239eba3080669ed0</p>
      </footer>
    </div>
  );
}
