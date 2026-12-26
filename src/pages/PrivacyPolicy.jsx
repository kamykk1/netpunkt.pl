import React from 'react';
import { usePageSeo } from '@/hooks/usePageSeo';
import LegalDocumentLayout from '@/components/legal/LegalDocumentLayout';

export default function PrivacyPolicy() {
  usePageSeo({
    title: 'Polityka prywatności — netpunkt.pl',
    description: 'Zasady przetwarzania danych osobowych, pliki cookie, reklamy i partnerzy afiliacyjni na netpunkt.pl.',
    canonicalPath: '/PrivacyPolicy',
  });

  return (
    <LegalDocumentLayout title="Polityka prywatności" lead="Dbamy o przejrzystość: opisujemy, jakie dane zbieramy w serwisie netpunkt.pl, po co je przetwarzamy i jakie masz prawa.">
      <section>
        <h2 className="text-lg font-semibold">1. Administrator danych</h2>
        <p>
          Administratorem danych jest podmiot prowadzący serwis netpunkt.pl (kontakt:{' '}
          <a href="mailto:kontakt@netpunkt.pl" className="text-purple-700 underline">kontakt@netpunkt.pl</a>
          ). Pełna nazwa i adres siedziby zostaną ujawnione w stopce regulaminu po zakończeniu formalności rejestrowych.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">2. Jakie dane przetwarzamy</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>dane konta: e-mail, nick, hasło (hash), opcjonalnie adres i telefon przy wypłacie nagród;</li>
          <li>dane aktywności: historia gier, punkty, transakcje cashback, kliknięcia w linki partnerskie (w zakresie niezbędnym do rozliczeń);</li>
          <li>dane techniczne: adres IP, typ przeglądarki, logi serwera (bezpieczeństwo);</li>
          <li>wiadomości z formularza kontaktowego;</li>
          <li>treści czatu w grach wieloosobowych (czas, pseudonim gracza, treść wiadomości) — w zakresie niezbędnym do moderacji, bezpieczeństwa i obsługi zgłoszeń naruszeń.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold">3. Cele i podstawy prawne (RODO)</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>świadczenie usług serwisu — wykonanie umowy (art. 6 ust. 1 lit. b RODO);</li>
          <li>marketing własny, analityka — prawnie uzasadniony interes (art. 6 ust. 1 lit. f), z prawem sprzeciwu;</li>
          <li>zgody (np. newsletter) — art. 6 ust. 1 lit. a, możliwość wycofania w dowolnym momencie;</li>
          <li>obowiązki prawne (np. rozliczenia) — art. 6 ust. 1 lit. c.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold">4. Pliki cookie i podobne technologie</h2>
        <p>
          Używamy cookies niezbędnych do logowania i sesji oraz — za Twoją zgodą lub w zakresie wymaganym partnerami — cookies analitycznych i reklamowych.
          Google AdSense i inni partnerzy reklamowi mogą ustawiać własne identyfikatory zgodnie z{' '}
          <a href="https://policies.google.com/technologies/ads" className="text-purple-700 underline" rel="noopener noreferrer" target="_blank">
            zasadami Google dotyczącymi reklam
          </a>
          . Możesz zarządzać cookies w ustawieniach przeglądarki.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">5. Odbiorcy danych</h2>
        <p>
          Dane mogą być przekazywane dostawcom hostingu, e-mail, płatności (jeśli dotyczy), narzędziom antyspamowych oraz sieciom afiliacyjnym wyłącznie w zakresie potrzebnym do śledzenia konwersji (np. identyfikator kliknięcia).
          Nie sprzedajemy list użytkowników podmiotom trzecim.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">6. Twoje prawa</h2>
        <p>
          Masz prawo dostępu, sprostowania, usunięcia, ograniczenia, przenoszenia danych, sprzeciwu oraz skargi do Prezesa UODO.
          Wnioski:{' '}
          <a href="mailto:kontakt@netpunkt.pl" className="text-purple-700 underline">kontakt@netpunkt.pl</a>.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">7. Okres przechowywania</h2>
        <p>
          Dane konta przechowujemy do czasu usunięcia konta lub przedawnienia roszczeń. Logi techniczne — zwykle do 12 miesięcy, o ile przepisy nie wymagają dłużej.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}