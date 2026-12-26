import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TicketPercent, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { createPageUrl } from '@/utils';
import { StoreLogo, fmtPct, shortRateBadge } from '@/components/cashback/storeUi';
import { effectiveCashbackRate, userDisplayedCashbackPercent } from '@/lib/cashbackHelpers';
import { getCashbackCategoryLabel } from '@/lib/cashbackCategories';

export default function StoreCard({
  store,
  couponCount = 0,
  index = 0,
  featured = false,
  userSharePercent,
}) {
  const rate = effectiveCashbackRate(store, userSharePercent);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.35) }}
    >
      <Link
        to={`${createPageUrl('CashbackStore')}?id=${store.id}`}
        className={`group relative block h-full rounded-2xl border bg-white text-left transition-all hover:-translate-y-0.5 hover:shadow-lg ${
          featured ? 'border-emerald-300 ring-1 ring-emerald-200/80' : 'border-slate-200 hover:border-emerald-300'
        }`}
      >
        <Badge
          variant="outline"
          className="absolute top-3 right-3 z-10 border-transparent bg-emerald-700 text-white text-sm font-bold px-2.5 py-1 shadow-md ring-2 ring-white pointer-events-none hover:bg-emerald-800 hover:text-white"
        >
          {shortRateBadge(store, userSharePercent)}
        </Badge>
        <div className="p-4 sm:p-5 pt-4">
          {featured && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 mb-2 pr-16">
              <TrendingUp className="w-3.5 h-3.5" /> Top cashback
            </span>
          )}
          <StoreLogo store={store} variant="card" />
          <div className="mt-4 min-w-0 pr-2">
            <p className="text-slate-900 font-semibold truncate group-hover:text-emerald-900">{store.name}</p>
            {store.category && (
              <p className="text-slate-500 text-xs mt-0.5 truncate">{getCashbackCategoryLabel(store.category)}</p>
            )}
            <p className="text-slate-700 text-sm font-medium mt-2 group-hover:text-emerald-900">
              {store.rate_type === 'percent'
                ? `Zwrot do ${fmtPct(userDisplayedCashbackPercent(store, userSharePercent))}`
                : `${fmtPct(Number(store.rate_value))} zł za zamówienie`}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-4 pt-3 border-t border-slate-100">
            <span className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white shadow-sm group-hover:bg-emerald-700 transition-colors">
              Szczegóły i aktywacja
            </span>
            <span className="flex items-center justify-center sm:justify-end gap-1 text-xs font-medium text-slate-600">
              <TicketPercent className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              {couponCount} {couponCount === 1 ? 'kupon' : 'kuponów'}
            </span>
          </div>
          {rate >= 5 && store.rate_type === 'percent' && (
            <p className="sr-only">Wysoka stawka {rate} procent</p>
          )}
        </div>
      </Link>
    </motion.div>
  );
}
