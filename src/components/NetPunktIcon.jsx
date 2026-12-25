import React from 'react';
import { Zap } from 'lucide-react';

/**
 * Błyskawica po obrysie (bez wypełnienia) — symbol netpunktów i marki netpunkt.pl.
 */
export default function NetPunktIcon({
  className = '',
  strokeWidth = 2,
  ...rest
}) {
  return (
    <Zap
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    />
  );
}