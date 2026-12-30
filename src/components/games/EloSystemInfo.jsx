import React, { useState } from 'react';
import { Info, ChevronDown, ChevronUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';

/**
 * Wyjaśnienie systemu ELO netPunkt (K=32, start 1000, tylko tryb rankingowy).
 */
export default function EloSystemInfo({ compact = false, className = '' }) {
  const [open, setOpen] = useState(!compact);

  const body = (
    <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
      <p>
        <strong className="text-slate-800">ELO</strong> to twój ranking umiejętności w trybie{' '}
        <strong className="text-slate-800">🏆 Rankingowa (ELO)</strong> — zaczynasz od{' '}
        <strong className="text-slate-800">1000 punktów</strong>, a po każdej zakończonej partii punkty rosną lub spadają.
      </p>
      <ul className="space-y-2 text-slate-600 list-none pl-0">
        <li>
          <span className="text-slate-800 font-medium">• Jak liczymy punkty:</span>{' '}
          bierzemy wzór znany z szachów i porównujemy siłę obu graczy (maksymalnie zyskasz lub stracisz ok. 32 punkty za mecz).
        </li>
        <li>
          <span className="text-slate-800 font-medium">• Ryzyko i nagroda:</span>{' '}
          pokonanie słabszego daje mało punktów rankingowych, wygrana z mocniejszym przeciwnikiem — sporo; przegrana z faworytem boli mniej.
        </li>
        <li>
          <span className="text-slate-800 font-medium">• Wynik meczu:</span> wygrana to 1, remis 0,5, przegrana 0.
        </li>
        <li>
          <span className="text-slate-800 font-medium">• Bezpieczeństwo i nagrody:</span>{' '}
          rating nie spadnie poniżej 0, a twój najwyższy wynik w sezonie zostaje na profilu (ligi od brązu do diamentu).
        </li>
        <li className="flex flex-wrap items-center gap-1">
          <span className="text-slate-800 font-medium">• Co się nie liczy:</span>
          <span>mecze towarzyskie, solo i pojedynki o</span>
          <NetPunktIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>netPunkty poza trybem rankingowym nie zmieniają rankingu.</span>
        </li>
      </ul>
    </div>
  );

  if (compact) {
    return (
      <div className={`rounded-xl border border-cyan-200 bg-cyan-50/80 ${className}`}>
        <button
          type="button"
          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="text-cyan-800 text-sm font-semibold flex items-center gap-1.5">
            <Info className="w-4 h-4" /> Jak działa ranking ELO?
          </span>
          {open ? <ChevronUp className="w-4 h-4 text-cyan-700" /> : <ChevronDown className="w-4 h-4 text-cyan-700" />}
        </button>
        {open && <div className="px-3 pb-3 border-t border-cyan-100 pt-2">{body}</div>}
      </div>
    );
  }

  return (
    <Card className={`bg-cyan-50/60 border-cyan-200 ${className}`}>
      <CardContent className="p-4">
        <p className="text-cyan-900 font-semibold flex items-center gap-2 mb-2">
          <Info className="w-4 h-4" /> Jak działa ranking ELO?
        </p>
        {body}
      </CardContent>
    </Card>
  );
}