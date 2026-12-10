import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { createPageUrl } from '@/utils';
import { useAuth } from '@/lib/AuthContext';
import {
  Zap, Trophy, Crown, ArrowRight, Check, Shield,
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from '@/lib/supabase';
import LandingBannerCarousel from '@/components/landing/LandingBannerCarousel';
import {
  LANDING_PAGE_CONFIG_KEY,
  buildDefaultLandingPageConfig,
  parseLandingPageConfig,
} from '@/lib/landingPageConfig';

const LANDING_DEFAULTS = {
  landing_hero_top: 'Poznawaj nowych ludzi :)',
  landing_hero_main: 'Graj w gry, oglądaj reklamy, wykonuj misje, rywalizuj w turniejach, bierz udział w konkursach, kupuj u naszych partnerów',
  landing_hero_bottom: 'i zbieraj netpunkty które wymienisz na zakupy, nagrody lub też przelew bankowy.',
  landing_hero_badge: 'Ciągle się rozwijamy. Jesteśmy nr 1. Lepszych nie znajdziesz :)',
  landing_cta_title: 'Gotowy na świetną zabawę i oszczędności ?',
  landing_cta_text: 'Dołącz do naszego grona które każdego dnia zbiera i wymienia zebrane netpunkty na wybraną przez siebie nagrodę. Rejestracja jest całkowicie darmowa i zajmuje ok 30 sekund.',
  landing_stat_1: '50 000+|Aktywnych użytkowników',
  landing_stat_2: '1 200 000+|Wypłaconych punktów',
  landing_stat_3: '98%|Zadowolonych użytkowników',
  landing_stat_4: '24/7|Dostępność platformy',
  landing_step_1: 'Zarejestruj się|Załóż bezpłatne konto w 30 sekund.',
  landing_step_2: 'Zbieraj netpunkty|Graj w gry, oglądaj reklamy, wykonuj misje, kupuj u naszych partnerów, polecaj nas znajomym i wiele więcej.',
  landing_step_3: 'Wymieniaj je na gifty|Zrób za nie zakupy, zagraj w gry, wymień na nagrodę lub przelew bankowy.',
};

const splitPair = (raw, fallback) => {
  const [a, ...rest] = String(raw || '').split('|');
  const b = rest.join('|').trim();
  if (!a.trim() || !b) return fallback;
  return { title: a.trim(), desc: b };
};

const MEMBERSHIP_LEVELS = [
  { level: 1, name: 'Bronze', color: 'from-amber-700 to-amber-600', glow: 'shadow-amber-600/30', multiplier: '1×', ads: '10', perks: ['Podstawowy dostęp', '10 reklam dziennie', 'Misje dzienne'] },
  { level: 2, name: 'Silver', color: 'from-slate-400 to-slate-300', glow: 'shadow-slate-400/30', multiplier: '1.25×', ads: '20', perks: ['Wszystko z Bronze', 'Wyższy mnożnik', 'Priorytet misji'] },
  { level: 3, name: 'Gold', color: 'from-yellow-500 to-yellow-400', glow: 'shadow-yellow-500/30', multiplier: '1.5×', ads: '30', perks: ['Wszystko z Silver', 'Battle Pass gratis', 'Specjalne turnieje'] },
  { level: 4, name: 'Platinum', color: 'from-cyan-400 to-cyan-300', glow: 'shadow-cyan-400/30', multiplier: '2×', ads: '50', perks: ['Wszystko z Gold', 'Podwójny mnożnik', 'Cashback premium'] },
  { level: 5, name: 'Diamond', color: 'from-purple-500 to-pink-500', glow: 'shadow-purple-500/30', multiplier: '3×', ads: 'Bez limitu', popular: true, perks: ['Wszystko z Platinum', 'Potrójny mnożnik', 'Ekskluzywne nagrody', 'Dedykowany support'] },
];

const STATS_KEYS = ['landing_stat_1', 'landing_stat_2', 'landing_stat_3', 'landing_stat_4'];

export default function LandingPage() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [content, setContent] = useState(LANDING_DEFAULTS);
  const [bannerConfig, setBannerConfig] = useState(() => buildDefaultLandingPageConfig());

  const STATS = STATS_KEYS
    .map((key) => splitPair(content[key], null))
    .filter(Boolean);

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
        @import url('https://fonts.googleapis.com/css2?family=Exo+2:wght@700;900&display=swap');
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-purple-600" aria-hidden="true" />
            <span className="logo-text text-2xl">netpunkt.pl</span>
          </span>
          <div className="flex items-center gap-3">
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
      <section className="relative pt-32 pb-24 px-4 hero-glow">
        {/* Background grid */}
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0wIDBoNjB2NjBIMHoiLz48cGF0aCBkPSJNNjAgMEgwdjYwIiBzdHJva2U9IiM4YjVjZjYiIHN0cm9rZS1vcGFjaXR5PSIuMDMiIHN0cm9rZS13aWR0aD0iLjUiLz48L2c+PC9zdmc+')] opacity-40 pointer-events-none" />

        <motion.div
          className="relative max-w-4xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <LandingBannerCarousel bannerConfig={bannerConfig} />
        </motion.div>
      </section>

      {/* STATS */}
      <section className="py-16 border-y border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 grid grid-cols-2 md:grid-cols-4 gap-8">
          {STATS.map((stat, i) => (
            <motion.div
              key={stat.desc}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              className="text-center"
            >
              <p className="text-3xl sm:text-4xl font-black bg-gradient-to-r from-purple-600 to-cyan-600 bg-clip-text text-transparent">
                {stat.title}
              </p>
              <p className="text-slate-500 text-sm mt-1">{stat.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* MEMBERSHIP LEVELS */}
      <section className="py-24 px-4 bg-white">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-black mb-4 text-slate-900">Poziomy członkostwa</h2>
            <p className="text-slate-500 text-lg">Im więcej zarabiasz, tym wyższy poziom i lepsze nagrody</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {MEMBERSHIP_LEVELS.map((lvl, i) => (
              <motion.div
                key={lvl.name}
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className={`relative p-5 rounded-2xl border transition-all ${lvl.popular
                  ? 'bg-gradient-to-b from-purple-100 to-slate-50 border-purple-400 shadow-lg shadow-purple-200/50 scale-105'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'}`}
              >
                {lvl.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs px-3">
                      Najpopularniejszy
                    </Badge>
                  </div>
                )}
                <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${lvl.color} shadow-lg ${lvl.glow} flex items-center justify-center mb-4`}>
                  <Crown className="w-5 h-5 text-slate-900" />
                </div>
                <h3 className="font-bold text-slate-900 text-lg mb-1">{lvl.name}</h3>
                <p className="text-slate-500 text-sm mb-1">Mnożnik: <span className="text-slate-900 font-semibold">{lvl.multiplier}</span></p>
                <p className="text-slate-500 text-sm mb-4">Reklamy/dzień: <span className="text-slate-900 font-semibold">{lvl.ads}</span></p>
                <ul className="space-y-2">
                  {lvl.perks.map(perk => (
                    <li key={perk} className="flex items-start gap-2 text-xs text-slate-600">
                      <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5" />
                      {perk}
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-4 bg-slate-100">
        <div className="max-w-3xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="p-12 rounded-3xl bg-gradient-to-br from-purple-100 via-white to-cyan-50 border border-purple-200 relative overflow-hidden"
          >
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
          </motion.div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200 py-10 px-4">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <span className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-purple-600" aria-hidden="true" />
            <span className="logo-text text-xl">netpunkt.pl</span>
          </span>
          <div className="flex gap-6 text-sm text-slate-500">
            <Link to={createPageUrl('FinancialCenter')} className="hover:text-slate-800 transition-colors">Centrum finansowe</Link>
            <Link to={createPageUrl('Ranking')} className="hover:text-slate-800 transition-colors">Ranking</Link>
            <Link to={createPageUrl('Contact')} className="hover:text-slate-800 transition-colors">Kontakt</Link>
          </div>
          <p className="text-sm text-slate-500">© 2026 <Zap className="inline-block w-3.5 h-3.5 align-text-bottom text-purple-600" aria-hidden="true" />netpunkt.pl. Wszelkie prawa zastrzeżone.</p>
        </div>
        <p className="max-w-5xl mx-auto mt-6 text-center text-[11px] text-slate-400 select-all break-all">mylead-verification: a613cbe2a864668e239eba3080669ed0</p>
      </footer>
    </div>
  );
}
