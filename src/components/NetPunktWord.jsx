import React from 'react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { netpunktWord } from '@/lib/netpunktLabels';

/** Nazwa waluty z obrysową błyskawicą: netPunkt / netPunkty / netPunktów (wg count). */
export default function NetPunktWord({
  count = 2,
  className = 'inline-flex items-center gap-0.5 align-middle',
  iconClassName = 'w-3.5 h-3.5 text-amber-500 shrink-0',
  wordClassName = '',
  showIcon = true,
}) {
  return (
    <span className={className}>
      {showIcon && <NetPunktIcon className={iconClassName} />}
      <span className={wordClassName}>{netpunktWord(count)}</span>
    </span>
  );
}