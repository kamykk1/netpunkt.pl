import React from 'react';
import { usePageSeo } from '@/hooks/usePageSeo';
import LegalDocumentLayout from '@/components/legal/LegalDocumentLayout';

export default function About() {
  usePageSeo({
    title: 'O nas — netpunkt.pl',
    description:
      'Kim jesteśmy: platforma łącząca gry online, program punktowy, cashback i oferty partnerskie. Przejrzysty model monetyzacji.',
    canonicalPath: '/About',
  });

  return (
    <LegalDocumentLayout
      title="O nas"
      lead="netPunkt to polska platforma rozrywkowa i lojalnościowa. Łączymy gry (solo i multiplayer), program punktowy oraz narzędzia pomagające porównać oferty partnerów — bez obietnic szybkiego zysku."
    >
      <section>
        <h2 className="text-lg font-semibold text-slate-900">Czym jest netpunkt.pl</h2>
        <p>
          Serwis umożliwia założenie konta, zdobywanie netPunkt (m.in. za aktywność w grach, misje i — po zalogowaniu — cashback od zakupów u partnerów)
          oraz wymianę netPunkt na nagrody w sklepie, zgodnie z regulaminem. Część funkcji wymaga rejestracji ze względu na saldo, ranking i bezpieczeństwo kont.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">Jak zarabiamy</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Reklamy Google AdSense</strong> — na stronie głównej oraz przed startem gry (oznaczone „Reklama”, oddzielone od treści i przycisków).
            Przychód z AdSense trafia wyłącznie do operatora serwisu — <strong>nie przyznajemy netPunktów za samo obejrzenie reklamy AdSense</strong>.
          </li>
          <li>
            <strong>Programy afiliacyjne i reklamy za nagrodę</strong> — osobna ścieżka (np. sekcja „Zarabiaj”, cashback, offerwall); prowizja lub kampania może przekładać się na netPunkt po zasadach opisanych w regulaminie.
          </li>
          <li>
            <strong>Kampanie reklamowe</strong> dla firm w sekcjach B2B (za zgodą administratora).
          </li>
        </ul>
        <p className="mt-2 text-slate-600">
          Nie jesteśmy bankiem, pośrednikiem kredytowym ani doradcą inwestycyjnym. Oferty w Centrum finansowym pochodzą od podmiotów trzecich — szczegóły na kartach ofert.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">Czat w grach i moderacja</h2>
        <p>
          W grach wieloosobowych możesz korzystać z czatu tekstowego. Serwer automatycznie blokuje lub ukrywa
          wulgaryzmy, linki i typowy spam — administracja może wyłączyć tę ochronę lub cały czat w ustawieniach.
          Krótkie komunikaty informacyjne (np. od operatora serwisu) mogą pojawić się na starcie partii lub w trakcie gry;
          nie zastępują one nagród netPunkt za reklamy partnerskie. Możesz zgłosić naruszenie z poziomu pokoju gry.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">Dla kogo</h2>
        <p>
          Dla osób pełnoletnich (18+) mieszkających w Polsce, które chcą spędzać czas w grach planszowych i logicznych online
          oraz korzystać z programu punktowego. Zasady poszczególnych gier publikujemy na stronie{' '}
          <strong>Zasady gier</strong>.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">Kontakt i operator</h2>
        <p>
          Pytania o serwis:{' '}
          <a href="mailto:kontakt@netpunkt.pl" className="text-purple-700 underline">kontakt@netpunkt.pl</a>
          . Reklamacje:{' '}
          <a href="mailto:reklamacje@netpunkt.pl" className="text-purple-700 underline">reklamacje@netpunkt.pl</a>.
          {' '}Dane rejestrowe administratora (NIP, adres siedziby) podajemy na żądanie oraz w umowach B2B — uzupełniamy je też w regulaminie po finalizacji danych firmy.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}