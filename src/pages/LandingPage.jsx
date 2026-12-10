import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { createPageUrl } from '@/utils';
import { useAuth } from '@/lib/AuthContext';
import {
  Coins, Eye, Zap, Trophy, Gift, Gamepad2, Target, Crown,
  ShoppingBag, TrendingUp, ArrowRight, ChevronRight, Check,
  Users, Star, Shield, Play, Sparkles, CalendarCheck, ClipboardList, MoreHorizontal
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { supabase } from '@/lib/supabase';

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

const FEATURES = [
  {
    icon: Eye,
    title: 'Oglądaj Reklamy',
    desc: 'Zarabiaj punkty za każde obejrzane ogłoszenie. Prosty i szybki sposób na dodatkowy dochód.',
    color: 'from-purple-500/20 to-purple-600/10',
    border: 'border-purple-200',
    iconColor: 'text-purple-600',
  },
  {
    icon: Gamepad2,
    title: 'Gry Multiplayer',
    desc: 'Zagraj z innymi użytkownikami w Snake, Minera, Memory i więcej. Wygrywaj punkty za zwycięstwo.',
    color: 'from-cyan-500/20 to-cyan-600/10',
    border: 'border-cyan-200',
    iconColor: 'text-cyan-600',
  },
  {
    icon: Target,
    title: 'Misje Dzienne',
    desc: 'Wykonuj codzienne wyzwania i odbieraj nagrody. Im więcej misji, tym więcej punktów.',
    color: 'from-emerald-500/20 to-emerald-600/10',
    border: 'border-emerald-500/30',
    iconColor: 'text-emerald-600',
  },
  {
    icon: Trophy,
    title: 'Turnieje',
    desc: 'Rywalizuj z najlepszymi w turniejach tygodniowych. Nagrody dla top 3 graczy.',
    color: 'from-yellow-500/20 to-yellow-600/10',
    border: 'border-yellow-500/30',
    iconColor: 'text-yellow-600',
  },
  {
    icon: Zap,
    title: 'Battle Pass',
    desc: 'Sezonowy system nagród z wyjątkowymi przedmiotami i dużymi bonusami punktowymi.',
    color: 'from-pink-500/20 to-pink-600/10',
    border: 'border-pink-500/30',
    iconColor: 'text-pink-600',
  },
  {
    icon: Gift,
    title: 'Cashback',
    desc: 'Otrzymuj zwrot punktów za zakupy u partnerów. Każda złotówka wraca do Twojego portfela.',
    color: 'from-orange-500/20 to-orange-600/10',
    border: 'border-orange-500/30',
    iconColor: 'text-orange-600',
  },
  {
    icon: ShoppingBag,
    title: 'Sklep Nagród',
    desc: 'Wymieniaj punkty na karty podarunkowe, vouchery i produkty cyfrowe.',
    color: 'from-blue-500/20 to-blue-600/10',
    border: 'border-blue-500/30',
    iconColor: 'text-blue-600',
  },
  {
    icon: Users,
    title: 'Program Poleceń',
    desc: 'Zapraszaj znajomych i zarabiaj prowizję od ich aktywności przez wiele poziomów.',
    color: 'from-violet-500/20 to-violet-600/10',
    border: 'border-violet-500/30',
    iconColor: 'text-violet-400',
  },
  {
    icon: CalendarCheck,
    title: 'Codzienne logowanie',
    desc: 'Odwiedzaj nas codziennie i otrzymuj za to netpunkty. Im dłuższa passa, tym większy bonus!',
    color: 'from-teal-500/20 to-teal-600/10',
    border: 'border-teal-500/30',
    iconColor: 'text-teal-600',
  },
  {
    icon: ClipboardList,
    title: 'Wypełniaj ankiety',
    desc: 'Wypełniając ankiety otrzymasz jeszcze więcej netpunktów. Krótkie zadania, szybkie punkty.',
    color: 'from-indigo-500/20 to-indigo-600/10',
    border: 'border-indigo-500/30',
    iconColor: 'text-indigo-400',
  },
  {
    icon: MoreHorizontal,
    title: 'I wiele więcej...',
    desc: 'Konkursy, zapisy, programy partnerskie i więcej. Nowe sposoby na zarobek pojawiają się regularnie.',
    color: 'from-fuchsia-500/20 to-fuchsia-600/10',
    border: 'border-fuchsia-500/30',
    iconColor: 'text-fuchsia-400',
  },
];

const MEMBERSHIP_LEVELS = [
  { level: 1, name: 'Bronze', color: 'from-amber-700 to-amber-600', glow: 'shadow-amber-600/30', multiplier: '1×', ads: '10', perks: ['Podstawowy dostęp', '10 reklam dziennie', 'Misje dzienne'] },
  { level: 2, name: 'Silver', color: 'from-slate-400 to-slate-300', glow: 'shadow-slate-400/30', multiplier: '1.25×', ads: '20', perks: ['Wszystko z Bronze', 'Wyższy mnożnik', 'Priorytet misji'] },
  { level: 3, name: 'Gold', color: 'from-yellow-500 to-yellow-400', glow: 'shadow-yellow-500/30', multiplier: '1.5×', ads: '30', perks: ['Wszystko z Silver', 'Battle Pass gratis', 'Specjalne turnieje'] },
  { level: 4, name: 'Platinum', color: 'from-cyan-400 to-cyan-300', glow: 'shadow-cyan-400/30', multiplier: '2×', ads: '50', perks: ['Wszystko z Gold', 'Podwójny mnożnik', 'Cashback premium'] },
  { level: 5, name: 'Diamond', color: 'from-purple-500 to-pink-500', glow: 'shadow-purple-500/30', multiplier: '3×', ads: 'Bez limitu', popular: true, perks: ['Wszystko z Platinum', 'Potrójny mnożnik', 'Ekskluzywne nagrody', 'Dedykowany support'] },
];

const STEP_ICONS = [Users, Coins, TrendingUp];
const STATS_KEYS = ['landing_stat_1', 'landing_stat_2', 'landing_stat_3', 'landing_stat_4'];
const STEP_KEYS = ['landing_step_1', 'landing_step_2', 'landing_step_3'];

const EARN_INTRO = {
  icon: Sparkles,
  title: 'Wiele sposobów na zarobek',
  desc: 'Nie musisz ograniczać się do jednego źródła. Łącz wszystkie metody i maksymalizuj zyski.',
  border: 'border-purple-200',
  iconColor: 'text-purple-600',
};

function EarnMethodsBanner() {
  const [api, setApi] = useState(null);
  const [active, setActive] = useState(0);

  const slides = useMemo(
    () => [{ id: 'intro', ...EARN_INTRO }, ...FEATURES.map((f) => ({ id: f.title, ...f }))],
    [],
  );

  const onSelect = useCallback(() => {
    if (!api) return;
    setActive(api.selectedScrollSnap());
  }, [api]);

  useEffect(() => {
    if (!api) return undefined;
    onSelect();
    api.on('select', onSelect);
    return () => api.off('select', onSelect);
  }, [api, onSelect]);

  useEffect(() => {
    if (!api) return undefined;
    const timer = setInterval(() => {
      if (api.canScrollNext()) api.scrollNext();
      else api.scrollTo(0);
    }, 6500);
    return () => clearInterval(timer);
  }, [api]);

  return (
    <div className="mt-8 mb-2 w-full max-w-3xl mx-auto">
      <Carousel
        setApi={setApi}
        opts={{ loop: true, align: 'start' }}
        className="relative px-10 sm:px-12"
        aria-label="Sposoby na zarobek netpunktów"
      >
        <CarouselContent className="-ml-2">
          {slides.map((slide) => {
            const Icon = slide.icon;
            return (
              <CarouselItem key={slide.id} className="pl-2 basis-full">
                <div
                  className={`min-h-[220px] sm:min-h-[240px] rounded-2xl border ${slide.border || 'border-slate-200'} bg-white/90 backdrop-blur-sm shadow-lg shadow-purple-500/10 p-6 sm:p-8 flex flex-col items-center text-center justify-center`}
                >
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-100 to-cyan-100 border border-purple-200/80 flex items-center justify-center mb-4">
                    <Icon className={`w-7 h-7 ${slide.iconColor || 'text-purple-600'}`} />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2">{slide.title}</h2>
                  <p className="text-slate-600 text-sm sm:text-base leading-relaxed max-w-lg">{slide.desc}</p>
                </div>
              </CarouselItem>
            );
          })}
        </CarouselContent>
        <CarouselPrevious
          type="button"
          className="left-0 border-purple-200 bg-white/95 text-slate-800 hover:bg-purple-50 disabled:opacity-40"
        />
        <CarouselNext
          type="button"
          className="right-0 border-purple-200 bg-white/95 text-slate-800 hover:bg-purple-50 disabled:opacity-40"
        />
      </Carousel>
      <div className="flex justify-center gap-1.5 mt-4" role="tablist" aria-label="Slajdy banera">
        {slides.map((slide, i) => (
          <button
            key={slide.id}
            type="button"
            role="tab"
            aria-selected={active === i}
            aria-label={`Slajd ${i + 1}: ${slide.title}`}
            className={`h-2 rounded-full transition-all ${active === i ? 'w-7 bg-purple-600' : 'w-2 bg-purple-300 hover:bg-purple-400'}`}
            onClick={() => api?.scrollTo(i)}
          />
        ))}
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [content, setContent] = useState(LANDING_DEFAULTS);

  const STATS = STATS_KEYS
    .map((key) => splitPair(content[key], null))
    .filter(Boolean);
  const STEPS = STEP_KEYS
    .map((key, i) => {
      const pair = splitPair(content[key], null);
      return pair ? { ...pair, icon: STEP_ICONS[i] } : null;
    })
    .filter(Boolean);

  useEffect(() => {
    let cancelled = false;
    supabase
      .rpc('get_public_site_settings', { p_keys: Object.keys(LANDING_DEFAULTS) })
      .then(({ data }) => {
        if (cancelled || !data) return;
        const next = { ...LANDING_DEFAULTS };
        data.forEach(({ setting_key, setting_value }) => {
          if (String(setting_value ?? '').trim()) next[setting_key] = setting_value;
        });
        setContent(next);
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

        <div className="relative max-w-4xl mx-auto text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <Badge className="mb-6 bg-purple-100 text-purple-700 border border-purple-200 px-4 py-1.5 text-sm">
              <Sparkles className="w-3.5 h-3.5 mr-1.5 inline" />
              {content.landing_hero_badge}
            </Badge>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-3xl sm:text-4xl lg:text-5xl font-black leading-snug mb-2"
          >
            <span className="text-slate-800">{content.landing_hero_top}</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto mb-2 leading-relaxed"
          >
            <span className="bg-gradient-to-r from-purple-700 via-cyan-700 to-pink-600 bg-clip-text text-transparent font-semibold">
              {content.landing_hero_main}
            </span>
            {' '}
            {content.landing_hero_bottom}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <EarnMethodsBanner />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.35 }}
            className="flex flex-col sm:flex-row gap-4 justify-center mt-6"
          >
            <Link to={createPageUrl('Login') + '?tab=register'}>
              <Button size="lg" className="h-14 px-8 text-lg bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700 text-white shadow-lg shadow-purple-500/25">
                Zacznij za darmo
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
            <Link to={createPageUrl('Ranking')}>
              <Button size="lg" variant="outline" className="h-14 px-8 text-lg border-purple-300 text-slate-700 hover:bg-purple-100 hover:text-slate-900">
                <Trophy className="w-5 h-5 mr-2 text-yellow-500" />
                Zobacz ranking
              </Button>
            </Link>
          </motion.div>

          {/* Social proof */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="mt-12 flex flex-wrap justify-center gap-x-8 gap-y-3"
          >
            {['Darmowa rejestracja', 'Wypłata min. 1 000 pkt', 'Bezpieczna platforma'].map(item => (
              <span key={item} className="flex items-center gap-2 text-sm text-slate-600">
                <Check className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                {item}
              </span>
            ))}
          </motion.div>
        </div>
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

      {/* HOW IT WORKS */}
      <section className="py-24 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-black mb-4 text-slate-900">Jak to działa?</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {STEPS.map((step, i) => (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.15 }}
                className="relative"
              >
                {i < STEPS.length - 1 && (
                  <ChevronRight className="hidden md:block absolute -right-5 top-8 w-6 h-6 text-purple-500/40 z-10" />
                )}
                <div className="p-8 rounded-2xl bg-white border border-slate-200 shadow-sm h-full">
                  <span className="text-5xl font-black bg-gradient-to-r from-purple-400/50 to-cyan-400/50 bg-clip-text text-transparent">0{i + 1}</span>
                  <div className="mt-4 mb-3 w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600/20 to-cyan-600/20 border border-purple-300 flex items-center justify-center">
                    <step.icon className="w-6 h-6 text-purple-600" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-2">{step.title}</h3>
                  <p className="text-slate-500 leading-relaxed">{step.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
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
