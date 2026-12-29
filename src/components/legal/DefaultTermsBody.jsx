/** Domyślna treść regulaminu — gdy admin nie ustawi legal_terms_html. */
export default function DefaultTermsBody() {
  return (
    <>
      <section>
        <h2 className="text-lg font-semibold">§1. Postanowienia ogólne</h2>
        <p>
          Serwis netpunkt.pl świadczy usługi: konto, gry, program punktowy i cashback.
          Korzystanie oznacza akceptację regulaminu i polityki prywatności. Usługa dla osób 18+.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§2. Konto</h2>
        <p>
          Użytkownik chroni hasło. Administrator może zablokować konto przy naruszeniach lub oszustwach punktowych.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">§3. netPunkt i nagrody</h2>
        <p>
          Punkty nie są walutą. Wypłaty i nagrody według zasad w serwisie i aktualnych regulaminów partnerów.
        </p>
      </section>
    </>
  );
}