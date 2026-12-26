import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Coins,
  Eye,
  Gamepad2,
  Target,
  Trophy,
  Zap,
  Gift,
  ShoppingBag,
  Users,
  CalendarCheck,
  ClipboardList,
  MoreHorizontal,
  Sparkles,
  Star,
  TrendingUp,
  Crown,
} from 'lucide-react';
import { LANDING_BANNER_SLIDE_IDS, MEMBERSHIP_COLOR_OPTIONS } from '@/lib/landingPageConfig';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';

const EARN_ICON_MAP = {
  eye: Eye,
  gamepad2: Gamepad2,
  target: Target,
  trophy: Trophy,
  zap: Zap,
  gift: Gift,
  shoppingBag: ShoppingBag,
  users: Users,
  calendarCheck: CalendarCheck,
  clipboardList: ClipboardList,
  moreHorizontal: MoreHorizontal,
  sparkles: Sparkles,
  coins: Coins,
  star: Star,
};

const STEP_ICONS = [Users, Coins, TrendingUp];
const MEMBERSHIP_STYLES = Object.fromEntries(
  MEMBERSHIP_COLOR_OPTIONS.map((o) => [o.value, o]),
);

function MembershipSlide({ block }) {
  const levels = block?.levels || [];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-sm shadow-md p-4 sm:p-5">
      <h2 className="text-xl sm:text-2xl font-black text-slate-900 text-center">{block?.title}</h2>
      <p className="text-slate-500 text-sm text-center mt-1 mb-4">{block?.subtitle}</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {levels.map((lvl) => {
          const style = MEMBERSHIP_STYLES[lvl.colorKey] || MEMBERSHIP_STYLES.bronze;
          return (
            <div
              key={lvl.name}
              className={`relative p-4 rounded-xl border text-left h-full ${
                lvl.popular
                  ? 'bg-gradient-to-b from-purple-100 to-slate-50 border-purple-400 shadow-md'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              {lvl.popular && (
                <Badge className="absolute -top-2 left-1/2 -translate-x-1/2 bg-gradient-to-r from-purple-600 to-pink-600 text-white text-[10px] px-2">
                  Najpopularniejszy
                </Badge>
              )}
              <div
                className={`w-9 h-9 rounded-full bg-gradient-to-br ${style.gradient} shadow-lg ${style.glow} flex items-center justify-center mb-3`}
              >
                <Crown className="w-4 h-4 text-slate-900" />
              </div>
              <h3 className="font-bold text-slate-900">{lvl.name}</h3>
              <p className="text-slate-500 text-xs mt-1">
                Mnożnik: <span className="text-slate-900 font-semibold">{lvl.multiplier}</span>
              </p>
              <p className="text-slate-500 text-xs mb-2">
                Reklamy/dzień: <span className="text-slate-900 font-semibold">{lvl.ads}</span>
              </p>
              <ul className="space-y-1">
                {lvl.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                    <Check className="w-3 h-3 text-emerald-500 flex-shrink-0 mt-0.5" />
                    {perk}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function chunkItems(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function LandingEarnMethodsCarousel({ earnConfig }) {
  const [api, setApi] = useState(null);
  const [active, setActive] = useState(0);

  const slideChunks = useMemo(() => {
    const items = (earnConfig?.items || []).map((item, i) => ({
      id: `earn-${i}`,
      ...item,
    }));
    return chunkItems(items, 3);
  }, [earnConfig]);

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
    }, 5500);
    return () => clearInterval(timer);
  }, [api]);

  if (!slideChunks.length) return null;

  return (
    <div className="w-full">
      <div className="text-center mb-4 px-2">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900">{earnConfig?.introTitle}</h2>
        <p className="text-slate-600 text-sm sm:text-base mt-1 max-w-2xl mx-auto leading-relaxed">
          {earnConfig?.introDesc}
        </p>
      </div>
      <Carousel setApi={setApi} opts={{ loop: true }} className="relative px-6 sm:px-8">
        <CarouselContent className="-ml-2">
          {slideChunks.map((chunk, slideIdx) => (
            <CarouselItem key={`chunk-${slideIdx}`} className="pl-2 basis-full">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {chunk.map((tile) => {
                  const Icon = EARN_ICON_MAP[tile.iconKey] || Sparkles;
                  const inner = (
                    <>
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-100 to-cyan-100 border border-purple-200/80 flex items-center justify-center mb-3">
                        <Icon className="w-5 h-5 text-purple-600" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mb-1 leading-snug">{tile.title}</h3>
                      <p className="text-slate-600 text-xs leading-relaxed">{tile.desc}</p>
                      {tile.routePage ? (
                        <span className="text-purple-600 text-xs font-semibold mt-2 inline-flex items-center gap-1">
                          Przejdź <ChevronRight className="w-3 h-3" />
                        </span>
                      ) : null}
                    </>
                  );
                  const className =
                    'min-h-[150px] rounded-xl border border-purple-200 bg-white/95 backdrop-blur-sm shadow-sm p-4 flex flex-col items-center text-center justify-start';
                  return tile.routePage ? (
                    <Link
                      key={tile.id}
                      to={createPageUrl(tile.routePage)}
                      className={`${className} hover:border-purple-400 hover:shadow-md transition-all`}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div key={tile.id} className={className}>
                      {inner}
                    </div>
                  );
                })}
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious
          type="button"
          className="left-0 border-purple-200 bg-white/95 text-slate-800 hover:bg-purple-50"
        />
        <CarouselNext
          type="button"
          className="right-0 border-purple-200 bg-white/95 text-slate-800 hover:bg-purple-50"
        />
      </Carousel>
      <h4 className="sr-only">Slajdy metod zarobku</h4>
      <div className="flex justify-center gap-1 mt-2">
        {slideChunks.map((_, i) => (
          <button
            key={`dot-${i}`}
            type="button"
            aria-label={`Slajd ${i + 1}`}
            className={`h-1.5 rounded-full transition-all ${active === i ? 'w-5 bg-purple-600' : 'w-1.5 bg-purple-300'}`}
            onClick={() => api?.scrollTo(i)}
          />
        ))}
      </div>
    </div>
  );
}

function HeroSlide({ hero }) {
  return (
    <div className="rounded-2xl border border-purple-200 bg-white/90 backdrop-blur-sm shadow-md shadow-purple-500/5 p-4 sm:p-6 text-center">
      <Badge className="mb-3 bg-purple-100 text-purple-700 border border-purple-200 px-3 py-1 text-sm">
        <Sparkles className="w-3.5 h-3.5 mr-1.5 inline" />
        {hero.badge}
      </Badge>
      <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mb-2">{hero.top}</h1>
      <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto leading-relaxed mb-4">
        <span className="bg-gradient-to-r from-purple-700 via-cyan-700 to-pink-600 bg-clip-text text-transparent font-semibold">
          {hero.main}
        </span>{' '}
        {hero.bottom}
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center mb-5">
        <Link to={createPageUrl('Login') + '?tab=register'}>
          <Button size="lg" className="h-12 px-6 bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700 text-white">
            {hero.ctaPrimary || 'Zacznij za darmo'}
            <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
        </Link>
        <Link to={createPageUrl('Ranking')}>
          <Button size="lg" variant="outline" className="h-12 px-6 border-purple-300 text-slate-700 hover:bg-purple-100">
            <Trophy className="w-5 h-5 mr-2 text-yellow-500" />
            {hero.ctaSecondary || 'Zobacz ranking'}
          </Button>
        </Link>
      </div>
      <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
        {(hero.trustItems || []).map((item) => (
          <span key={item} className="flex items-center gap-2 text-xs sm:text-sm text-slate-600">
            <Check className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

function HowItWorksSlide({ block }) {
  const steps = block.steps || [];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-sm shadow-md p-4 sm:p-5">
      <h2 className="text-xl sm:text-2xl font-black text-slate-900 text-center mb-4">{block.title}</h2>
      <div className="grid sm:grid-cols-3 gap-4 text-left">
        {steps.map((step, i) => {
          const Icon = STEP_ICONS[i] || Users;
          return (
            <div key={step.title} className="relative p-4 rounded-xl bg-slate-50 border border-slate-200 h-full">
              {i < steps.length - 1 && (
                <ChevronRight className="hidden sm:block absolute -right-3 top-10 w-5 h-5 text-purple-400/60" />
              )}
              <span className="text-3xl font-black bg-gradient-to-r from-purple-400/60 to-cyan-400/60 bg-clip-text text-transparent">
                0{i + 1}
              </span>
              <div className="mt-2 mb-2 w-10 h-10 rounded-lg bg-purple-100 border border-purple-200 flex items-center justify-center">
                <Icon className="w-5 h-5 text-purple-600" />
              </div>
              <h3 className="font-bold text-slate-900 mb-1 text-sm sm:text-base">{step.title}</h3>
              <p className="text-slate-500 text-xs sm:text-sm leading-relaxed">{step.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function LandingBannerCarousel({ bannerConfig }) {
  const [api, setApi] = useState(null);
  const [active, setActive] = useState(0);
  const slideOrder = bannerConfig?.slideOrder || [];
  const slides = bannerConfig?.slides || {};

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
    }, 9000);
    return () => clearInterval(timer);
  }, [api]);

  const renderSlide = (id) => {
    if (id === 'hero') return <HeroSlide hero={slides.hero} />;
    if (id === 'how_it_works') return <HowItWorksSlide block={slides.how_it_works} />;
    if (id === 'membership') return <MembershipSlide block={slides.membership} />;
    return null;
  };

  const bannerOrder = (slideOrder || []).filter((id) =>
    LANDING_BANNER_SLIDE_IDS.includes(id),
  );

  if (!bannerOrder.length) return null;

  return (
    <div className="w-full max-w-5xl mx-auto" aria-label="Baner strony głównej">
      <Carousel setApi={setApi} opts={{ loop: true }} className="relative px-8 sm:px-10">
        <CarouselContent className="-ml-2">
          {bannerOrder.map((id) => (
            <CarouselItem key={id} className="pl-2 basis-full">
              {renderSlide(id)}
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious
          type="button"
          className="left-0 border-purple-200 bg-white/95 text-slate-800 hover:bg-purple-50"
        />
        <CarouselNext
          type="button"
          className="right-0 border-purple-200 bg-white/95 text-slate-800 hover:bg-purple-50"
        />
      </Carousel>
      <div className="flex justify-center gap-2 mt-2" role="tablist">
        {bannerOrder.map((id, i) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active === i}
            className={`h-2 rounded-full transition-all ${active === i ? 'w-8 bg-purple-600' : 'w-2 bg-purple-300 hover:bg-purple-400'}`}
            onClick={() => api?.scrollTo(i)}
          />
        ))}
      </div>
    </div>
  );
}