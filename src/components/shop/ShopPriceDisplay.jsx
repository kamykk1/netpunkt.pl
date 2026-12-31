import React from 'react';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';

/** Cena zł po lewej, netPunkty po prawej. */
export default function ShopPriceDisplay({
  plnValue,
  pointsValue,
  plnClassName = 'text-slate-600 text-sm font-medium tabular-nums',
  pointsNumberClassName = 'font-bold text-lg text-yellow-600',
  className = 'flex flex-wrap items-baseline gap-x-3 gap-y-1',
}) {
  const pln = Number(plnValue);
  const showPln = Number.isFinite(pln) && pln > 0;
  return (
    <div className={className}>
      {showPln && (
        <span className={plnClassName}>
          {pln.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł
        </span>
      )}
      <NetPunktAmount
        value={pointsValue}
        showWord={false}
        numberClassName={pointsNumberClassName}
        iconClassName="w-5 h-5 text-amber-500 shrink-0"
      />
    </div>
  );
}