/** Domyślna treść polityki — gdy admin nie ustawi legal_privacy_html. */
export default function DefaultPrivacyBody() {
  return (
    <>
      <section>
        <h2 className="text-lg font-semibold">1. Administrator danych</h2>
        <p>
          Administratorem danych jest podmiot prowadzący serwis netpunkt.pl (kontakt:{' '}
          <a href="mailto:kontakt@netpunkt.pl" className="text-purple-700 underline">kontakt@netpunkt.pl</a>
          ).
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">2. Jakie dane przetwarzamy</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>dane konta: e-mail, nick, hasło (hash);</li>
          <li>aktywność: gry, punkty, cashback, kliknięcia partnerskie;</li>
          <li>dane techniczne: IP, logi serwera;</li>
          <li>czat w grach — moderacja i bezpieczeństwo.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold">3. Prawa RODO</h2>
        <p>
          Dostęp, sprostowanie, usunięcie, sprzeciw — kontakt:{' '}
          <a href="mailto:kontakt@netpunkt.pl" className="text-purple-700 underline">kontakt@netpunkt.pl</a>.
        </p>
      </section>
    </>
  );
}