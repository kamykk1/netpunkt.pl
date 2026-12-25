import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { BookOpen, ShieldCheck, Scale } from 'lucide-react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';

/** Treść redakcyjna pod wymagania AdSense — wartość poza samą listą ofert afiliacyjnych. */
export default function FinancialEditorialSection() {
  return (
    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6" aria-labelledby="fc-editorial-heading">
      <header>
        <h2 id="fc-editorial-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-cyan-600" />
          Jak korzystać z Centrum Finansowego
        </h2>
        <p className="text-slate-600 text-sm mt-2 leading-relaxed max-w-3xl">
          Ta sekcja porównuje oferty partnerskie (kredyty, konta, lokaty) i informuje o nagrodzie w walucie serwisu —
          <span className="inline-flex items-center gap-0.5 font-medium text-slate-800 mx-1">
            <NetPunktIcon className="w-3.5 h-3.5 text-amber-500 inline" /> netpunktach
          </span>
          po zatwierdzeniu wniosku. Nie zastępuje konsultacji z doradcą finansowym ani oficjalnych tabelek banku.
        </p>
      </header>

      <div className="grid md:grid-cols-3 gap-4 text-sm">
        <article className="rounded-xl bg-slate-50 border border-slate-100 p-4">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2 mb-2">
            <Scale className="w-4 h-4 text-purple-600" /> Skąd biorą się oferty
          </h3>
          <p className="text-slate-600 leading-relaxed">
            Karty produktów pochodzą z połączonych feedów (m.in. SystemPartnerski.pl, TradeDoubler, Awin, ComperiaLead).
            Aktualizujemy parametry (RRSO, oprocentowanie, kwoty) przy synchronizacji — przed wnioskiem zawsze sprawdź warunki na stronie instytucji.
          </p>
        </article>
        <article className="rounded-xl bg-slate-50 border border-slate-100 p-4">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2 mb-2">
            <NetPunktIcon className="w-4 h-4 text-amber-500" /> Netpunkty za wniosek
          </h3>
          <p className="text-slate-600 leading-relaxed">
            Po kliknięciu „Złóż wniosek” przechodzisz na stronę partnera. Netpunkty trafiają na konto dopiero po potwierdzeniu
            konwersji przez sieć afiliacyjną (zwykle 1–14 dni roboczych). Wymagane jest{' '}
            <Link to={createPageUrl('Login')} className="text-cyan-700 underline">konto użytkownika</Link>.
          </p>
        </article>
        <article className="rounded-xl bg-slate-50 border border-slate-100 p-4">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2 mb-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Czym nie jesteśmy
          </h3>
          <p className="text-slate-600 leading-relaxed">
            netpunkt.pl nie jest bankiem, pośrednikiem kredytowym ani doradcą inwestycyjnym. Linki partnerskie mogą generować
            przychód serwisu — część przekazujemy jako netpunkty. Szczegóły w{' '}
            <Link to={createPageUrl('About')} className="text-cyan-700 underline">O nas</Link> i{' '}
            <Link to={createPageUrl('TermsOfService')} className="text-cyan-700 underline">regulaminie</Link>.
          </p>
        </article>
      </div>
    </section>
  );
}