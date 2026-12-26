import React from 'react';
import { usePageSeo } from '@/hooks/usePageSeo';
import LegalDocumentLayout from '@/components/legal/LegalDocumentLayout';

export default function TermsOfService() {
  usePageSeo({
    title: 'Regulamin serwisu — netpunkt.pl',
    description: 'Warunki korzystania z netpunkt.pl: konto, punkty, gry, cashback, reklamy i odpowiedzialność.',
    canonicalPath: '/TermsOfService',
  });

  return (
    <LegalDocumentLayout title="Regulamin serwisu netpunkt.pl" lead="Regulamin określa zasady korzystania z platformy, programu punktowego i treści partnerskich.">
      <section>
        <h2 className="text-lg font-semibold">§1. Postanowienia ogólne</h2>
        <p>
          Serwis netpunkt.pl świadczy usługi drogą elektroniczną: konto użytkownika, gry, program punktowy, katalog ofert partnerów i cashback.
          Korzystanie oznacza akceptację regulaminu i polityki prywatności. Usługa skierowana do osób, które ukończyły 18 lat.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§2. Konto i bezpieczeństwo</h2>
        <p>
          Użytkownik podaje prawdziwy adres e-mail, chroni hasło i nie udostępnia konta osobom trzecim.
          Administrator może zablokować konto przy naruszeniu regulaminu, oszustwach punktowych lub nadużyciach linków partnerskich.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§3. netPunkt i nagrody</h2>
        <p>
          netPunkt mają charakter lojalnościowy w ramach serwisu; nie są walutą ani instrumentem finansowym.
          Wymiana na nagrody odbywa się według aktualnego cennika w sklepie. Administrator może korygować saldo przy błędach technicznych lub cofnięciu transakcji przez partnera.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§4. Cashback i linki partnerskie</h2>
        <p>
          Cashback i prowizje zależą od regulaminów sklepów i sieci afiliacyjnych. netPunkt nie gwarantuje przyznania prowizji —
          rozliczenia następują po zatwierdzeniu przez partnera. Linki są oznaczone jako partnerskie; ceny produktów w sklepach ustala wyłącznie sprzedawca.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§5. Gry i reklamy</h2>
        <p>
          Przed uruchomieniem wybranych gier może wyświetlić się reklama Google AdSense lub prezentacja oferty partnera afiliacyjnego.
          Gra rozpoczyna się po upływie wskazanego czasu lub kliknięciu „Kontynuuj grę”. Reklamy AdSense służą monetyzacji serwisu — nie stanowią nagrody w programie punktowym
          i nie dają prawa do netPunktów. Nagrody za reklamy partnerskie (PTC) opisuje osobno regulamin sekcji „Zarabiaj”.
          Zasady gier opisuje strona „Zasady gier”. W grach multiplayer dostępny jest czat tekstowy — zabronione jest nękanie,
          treści niezgodne z prawem oraz spam. Operator stosuje automatyczne filtry (m.in. wulgaryzmy, linki) i może ograniczyć czat
          lub składać komunikaty informacyjne w pokoju. Naruszenia można zgłaszać z poziomu gry; konto może zostać zablokowane
          zgodnie z §2.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§6. Centrum finansowe</h2>
        <p>
          Prezentujemy oferty podmiotów trzecich w celach informacyjnych i marketingowych. Nie udzielamy porad finansowych.
          Decyzję o zawarciu umowy podejmujesz wyłącznie u partnera.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§7. Reklamacje</h2>
        <p>
          Reklamacje:{' '}
          <a href="mailto:reklamacje@netpunkt.pl" className="text-purple-700 underline">reklamacje@netpunkt.pl</a>.
          Odpowiadamy w terminie do 14 dni roboczych.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§8. Zmiany regulaminu</h2>
        <p>
          O istotnych zmianach informujemy w serwisie lub e-mailem. Dalsze korzystanie po wejściu zmian w życie oznacza akceptację, o ile prawo nie stanowi inaczej.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}