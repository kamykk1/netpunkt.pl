import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Siatka kategorii sklepów (jak Rabatex /katalog/) — slug + liczba ofert.
 */
export default function CashbackCategoryGrid({
  categories = [],
  activeSlug = 'all',
  onSelect,
  className = '',
}) {
  const visible = categories.filter((c) => (c.store_count ?? 0) > 0);
  if (visible.length === 0) return null;

  return (
    <div className={cn('mb-8', className)}>
      <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
        <LayoutGrid className="w-5 h-5 text-emerald-600" />
        Kategorie
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
        {visible.map((cat) => {
          const active = activeSlug === cat.slug;
          return (
            <button
              key={cat.slug}
              type="button"
              onClick={() => onSelect?.(cat.slug)}
              className={cn(
                'text-left rounded-xl border px-3 py-2.5 transition-colors',
                active
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/60',
              )}
            >
              <span className="text-sm font-medium leading-snug">{cat.name}</span>
              <span className="text-xs text-slate-500 ml-1">({cat.store_count})</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}