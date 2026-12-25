import React from 'react';
import { motion } from 'framer-motion';
import { Clock, Users, Search, ShoppingBag, Percent, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';

/**
 * Zielony baner cashbacku — lista sklepów i strona pojedynczej oferty.
 */
export default function CashbackHeroBanner({
  copy,
  pendingPoints = 0,
  referralLink = '',
  showReferral = false,
  storeCount = 0,
  searchInput = '',
  onSearchInputChange,
  onSearchSubmit,
}) {
  const heroPendingWallet = (
    <div className="rounded-xl bg-emerald-800/50 border border-emerald-300/40 p-2.5 sm:p-3 shadow-md shadow-emerald-900/25 w-full sm:max-w-[19rem] sm:flex-1 sm:min-w-[12rem]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-emerald-50/95 text-[11px] sm:text-xs font-medium">{copy.wallet_pending_label}</p>
          <div className="mt-1">
            <NetPunktAmount
              value={pendingPoints}
              numberClassName="text-lg sm:text-xl font-bold text-white"
              wordClassName="text-emerald-50 text-sm font-semibold"
              iconClassName="w-4 h-4 text-amber-300 shrink-0"
            />
          </div>
          {copy.wallet_pending_hint ? (
            <p className="text-emerald-50/80 text-[10px] sm:text-[11px] leading-snug mt-2">{copy.wallet_pending_hint}</p>
          ) : null}
          {copy.wallet_approved_hint ? (
            <p className="text-emerald-50/90 text-[10px] sm:text-[11px] leading-snug mt-1 font-medium">{copy.wallet_approved_hint}</p>
          ) : null}
        </div>
        <Clock className="w-5 h-5 text-amber-200 shrink-0 mt-0.5" aria-hidden />
      </div>
    </div>
  );

  return (
    <section className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          <h1 className="text-xs sm:text-sm md:text-base font-bold tracking-tight leading-snug text-white">
            <span>{copy.hero_title}</span>
            {copy.hero_subtitle ? (
              <span className="font-normal text-emerald-50/95">
                {' '}
                {copy.hero_subtitle}
              </span>
            ) : null}
          </h1>

          <div className="flex flex-col sm:flex-row sm:items-stretch gap-3 sm:gap-4">
            {heroPendingWallet}
            {showReferral && referralLink ? (
              <div className="rounded-xl bg-emerald-500/90 border border-emerald-300/50 p-2.5 shadow-md shadow-emerald-900/20 w-full sm:max-w-[19rem] sm:flex-1 sm:min-w-[12rem]">
                <h3 className="text-xs sm:text-sm font-semibold flex items-center gap-1 text-white leading-tight">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  {copy.referral_title}
                </h3>
                <p className="text-emerald-50 text-[11px] sm:text-xs mt-0.5 leading-snug line-clamp-2">{copy.referral_body}</p>
                <div className="mt-1.5 flex gap-1.5">
                  <Input readOnly value={referralLink} className="h-7 text-[10px] bg-white/95 border-0 text-slate-800 px-2" />
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2 text-xs shrink-0 bg-white text-emerald-800 hover:bg-emerald-50"
                    onClick={() => {
                      navigator.clipboard.writeText(referralLink);
                      toast.success('Link skopiowany');
                    }}
                  >
                    Kopiuj
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          {onSearchSubmit ? (
            <div className="flex gap-2 min-w-0">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-700/70" />
                <Input
                  value={searchInput}
                  onChange={(e) => onSearchInputChange?.(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') onSearchSubmit(); }}
                  placeholder={copy.hero_search_placeholder || 'Szukaj sklepu (np. moda, elektronika)…'}
                  className="pl-10 h-10 bg-white text-slate-900 border-0 shadow-md shadow-emerald-900/15 rounded-lg text-sm"
                />
              </div>
              <Button
                type="button"
                onClick={onSearchSubmit}
                className="h-10 px-3 bg-white text-emerald-800 hover:bg-emerald-50 shadow-md shadow-emerald-900/15 rounded-lg shrink-0 text-sm"
              >
                <Search className="w-4 h-4 sm:mr-1" />
                <span className="hidden sm:inline">Szukaj</span>
              </Button>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] sm:text-xs text-emerald-50/95">
            <span className="inline-flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              {storeCount} aktywnych sklepów
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Percent className="w-3.5 h-3.5 shrink-0" />
              Stawki aktualizowane automatycznie
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              Kupony + cashback w jednym miejscu
            </span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}