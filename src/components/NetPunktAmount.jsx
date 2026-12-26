import React from 'react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { netpunktWord } from '@/lib/netpunktLabels';

/**
 * Wyświetla saldo: liczba + ikona błyskawicy + netPunkt / netPunkty.
 */
export default function NetPunktAmount({
  value,
  className = '',
  iconClassName = 'w-3.5 h-3.5 text-amber-500 shrink-0',
  numberClassName = '',
  wordClassName = '',
  showIcon = true,
  showWord = true,
  signed = false,
}) {
  const n = Number(value) || 0;
  const prefix = signed && n > 0 ? '+' : '';
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      <span className={numberClassName}>{prefix}{n.toLocaleString('pl-PL')}</span>
      {showIcon && <NetPunktIcon className={iconClassName} />}
      {showWord ? <span className={wordClassName}>{netpunktWord(n)}</span> : null}
    </span>
  );
}