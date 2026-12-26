import React, { useState } from 'react';
import { Info, ChevronDown, ChevronUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

/**
 * Wyjaśnienie systemu ELO netPunkt (K=32, start 1000, tylko tryb rankingowy).
 */
export default function EloSystemInfo({ compact = false, className = '' }) {
  const [open, setOpen] = useState(!compact);

  const body = (
    <div className="text-sm text-slate-600 space-y-2 leading-relaxed">
      <p>
        <strong className="text-slate-800">ELO</strong> to rating umiejętności w grach rankingowych.
        Startujesz z <strong className="text-slate-800">1000 punktów</strong>. Po każdej rozstrzygniętej partii
        w trybie <strong className="text-slate-800">🏆 Rankingowa (ELO)</strong> rating rośnie lub maleje.
      </p>
      <p>
        Serwer liczy zmianę według klasyki szachowej: oczekiwany wynik zależy od różnicy ratingów przeciwników
        (wzór logistyczny 400), a maksymalny skok jednej partii to około <strong className="text-slate-800">±32</strong>.
        Wygrana ze słabszym rywalem daje mniej punktów niż z silniejszym; przegrana z mocniejszym — mniejszą stratę.
      </p>
      <ul className="list-disc pl-5 space-y-1 text-slate-600">
        <li>Wygrana = 1 pkt wzoru, remis = 0,5, przegrana = 0.</li>
        <li>Rating nie spada poniżej 0; szczyt sezonu zapisywany jest na profilu (ligi brąz → diament).</li>
        <li>Gry towarzyskie, solo i pojedynki o netPunkty <em>bez</em> trybu rankingowego nie zmieniają ELO.</li>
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
          <Info className="w-4 h-4" /> System ocen ELO
        </p>
        {body}
      </CardContent>
    </Card>
  );
}