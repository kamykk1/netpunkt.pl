import React, { useState } from 'react';
import {
  BookOpen, Copy, Check, ChevronRight, Store, Globe,
  LayoutGrid, Users, Wallet, ShieldCheck, Boxes, KeyRound, Webhook,
  Coins, Landmark,
} from 'lucide-react';
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

import { getSupabaseUrl } from '@/lib/supabase';

function guideApiBase() {
  return (getSupabaseUrl() || 'https://TWOJA-DOMENA.pl').replace(/\/$/, '');
}

function CopyBlock({ label, value, mono = true }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard unavailable */ }
  };
  return (
    <div className="rounded-lg border border-slate-300 bg-slate-50 overflow-hidden">
      {label && (
        <div className="px-3 pt-2 text-xs font-medium text-slate-500">{label}</div>
      )}
      <div className="flex items-center gap-2 px-3 py-2">
        <code className={`flex-1 text-xs text-slate-800 break-all leading-relaxed ${mono ? 'font-mono' : ''}`}>
          {value}
        </code>
        <button
          onClick={copy}
          className="shrink-0 p-1.5 rounded-md hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors"
          title="Kopiuj"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

function Step({ n, title, children }) {
  return (
    <div className="flex gap-4">
      <div className="shrink-0 w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center text-sm font-semibold">
        {n}
      </div>
      <div className="flex-1 pb-6 space-y-3 min-w-0">
        <h4 className="font-semibold text-slate-900 leading-8">{title}</h4>
        <div className="space-y-3 text-sm text-slate-600 leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

const ParamTable = ({ rows }) => (
  <div className="rounded-lg border border-slate-200 overflow-hidden">
    <table className="w-full text-xs">
      <thead className="bg-slate-100 text-slate-500">
        <tr>
          <th className="text-left px-3 py-2 font-medium">Parametr</th>
          <th className="text-left px-3 py-2 font-medium">Znaczenie</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map(([k, v]) => (
          <tr key={k}>
            <td className="px-3 py-1.5 font-mono text-slate-800">{k}</td>
            <td className="px-3 py-1.5 text-slate-600">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const POSTBACK_SECRET_HINT = 'Sekret postbacku cashback znajdziesz w Ustawieniach (klucz: cashback_postback_secret). Jest ukryty przed zwykłymi użytkownikami — widzi go tylko administrator.';

const GUIDES = [
  {
    id: 'cashback-stores',
    title: 'System Cashback — dodawanie sklepu',
    icon: Store,
    color: 'text-cyan-600',
    summary: 'Jak dodać sklep do katalogu cashback i poprawnie skonfigurować śledzenie kliknięć.',
    steps: [
      {
        title: 'Otwórz zakładkę Cashback w panelu admina',
        children: (
          <p>W panelu administratora wybierz zakładkę <strong>Cashback</strong> (ikona sklepu) i kliknij <strong>Dodaj sklep</strong>. Sklep od razu pojawi się w katalogu na stronie Cashback dla użytkowników.</p>
        ),
      },
      {
        title: 'Wypełnij dane podstawowe sklepu',
        children: (
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Nazwa i slug</strong> — nazwa wyświetlana oraz krótki identyfikator (małe litery, bez spacji).</li>
            <li><strong>Sieć afiliacyjna</strong> — wybierz: <code>awin</code>, <code>admitad</code>, <code>tradedoubler</code> lub <code>inna</code> (dla sieci wysyłających postback w formacie ogólnym).</li>
            <li><strong>Stawka</strong> — typ <em>percent</em> (procent wartości zamówienia zwracany użytkownikowi) albo <em>fixed</em> (kwota stała w PLN). <em>Maksymalna stawka</em> to górny limit dla stawki procentowej.</li>
            <li><strong>URL afiliacyjny</strong> — docelowy link partnerski do sklepu (z Twoim identyfikatorem wydawcy).</li>
            <li><strong>Logo</strong> — opcjonalny adres obrazka; gdy puste, wyświetli się inicjał sklepu.</li>
          </ul>
        ),
      },
      {
        title: 'Skonfiguruj parametr śledzenia (SubID)',
        children: (
          <>
            <p>Dzięki temu parametrowi system rozpozna, <strong>który użytkownik</strong> kliknął w link. Przy każdym kliknięciu system generuje unikalny identyfikator (click_id) i podstawia go do URL-a przekierowania:</p>
            <ParamTable rows={[
              ['subid_param', 'Nazwa parametru w URL-u sieci. Awin: clickref, Admitad: subid, TradeDoubler: eprt.'],
              ['subid_position', 'query — dopisywany jako parametr w adresie (domyślnie); path — dopisywany na końcu adresu po ukośniku.'],
              ['subid_template', 'Gdy sieć wymaga kliku w konkretnym miejscu URL: wklej adres z placeholderem {CLICK_ID} i system podstawi tam identyfikator kliknięcia.'],
            ]} />
            <CopyBlock label="Przykład — Admitad (parametr w query)" value={`${guideApiBase().replace('.supabase.co', '')} — sklep: https://sklep.pl/?ref=XXX  +  subid_param: subid`} mono={false} />
            <CopyBlock label="Przykład — szablon w URL" value="https://sklep.pl/rejestracja?source=netPunkt&sid={CLICK_ID}" mono={false} />
          </>
        ),
      },
      {
        title: 'Jak działa kliknięcie (przepływ)',
        children: (
          <ol className="list-decimal pl-5 space-y-1">
            <li>Użytkownik klika „Przejdź do sklepu" na stronie Cashback (musi być zalogowany).</li>
            <li>System zapisuje kliknięcie (identyfikator, data, sklep) i przekierowuje 302 na URL afiliacyjny z podstawionym identyfikatorem.</li>
            <li>Sklep/sieć rejestruje zamówienie i odsyła postback z tym samym identyfikatorem — transakcja trafia do historii użytkownika ze statusem <em>oczekująca</em>.</li>
          </ol>
        ),
      },
    ],
  },
  {
    id: 'cashback-postback',
    title: 'System Cashback — postbacki sieci (Awin, Admitad, TradeDoubler)',
    icon: Webhook,
    color: 'text-cyan-600',
    summary: 'Adresy postbacków i parametry dla każdej sieci afiliacyjnej w nowym systemie cashback.',
    steps: [
      {
        title: 'Wspólny adres postbacku',
        children: (
          <>
            <p>W panelu danej sieci (jako wydawca) ustaw adres powiadomień o transakcjach na:</p>
            <CopyBlock label="Adres postbacku cashback" value={`${guideApiBase()}/functions/v1/cashback-postback?network=SIEC&secret=SEKRET`} />
            <p>Zamień <code>SIEC</code> na <code>awin</code>, <code>admitad</code>, <code>tradedoubler</code> lub <code>generic</code>. {POSTBACK_SECRET_HINT}</p>
          </>
        ),
      },
      {
        title: 'Awin — parametry',
        children: (
          <>
            <p>W Awin: <strong>Nonce → Transaction Notifications</strong>, wybierz „GET" i ustaw adres z <code>network=awin</code>:</p>
            <ParamTable rows={[
              ['clickref', 'identyfikator kliknięcia (wymagany)'],
              ['transactionId', 'numer transakcji w sieci'],
              ['amount', 'wartość zamówienia'],
              ['commission', 'prowizja wydawcy'],
              ['status', 'commissioned / declined / pending'],
            ]} />
            <CopyBlock label="Przykład" value={`${guideApiBase()}/functions/v1/cashback-postback?network=awin&secret=SEKRET&clickref={{clickref}}&transactionId={{transactionId}}&amount={{amount}}&commission={{commission}}&status={{status}}`} />
          </>
        ),
      },
      {
        title: 'Admitad — parametry',
        children: (
          <>
            <p>W Admitad: <strong>Инструменты → Postback URL</strong> (adresy zwrotne), akcja „Status zmieniony":</p>
            <ParamTable rows={[
              ['subid', 'identyfikator kliknięcia (wymagany)'],
              ['transaction_id', 'numer transakcji'],
              ['order_amount', 'wartość zamówienia'],
              ['commission', 'prowizja'],
              ['status', 'approved / declined / pending'],
            ]} />
            <CopyBlock label="Przykład" value={`${guideApiBase()}/functions/v1/cashback-postback?network=admitad&secret=SEKRET&subid={subid}&transaction_id={transaction_id}&order_amount={order_amount}&commission={commission}&status={status}`} />
          </>
        ),
      },
      {
        title: 'TradeDoubler — parametry',
        children: (
          <>
            <p>W TradeDoubler ustaw <strong>Event return</strong> (postback) z parametrem <code>eprt</code>:</p>
            <ParamTable rows={[
              ['eprt', 'identyfikator kliknięcia (wymagany)'],
              ['transactionId', 'numer transakcji'],
              ['orderValue', 'wartość zamówienia'],
              ['commission', 'prowizja wydawcy'],
            ]} />
            <CopyBlock label="Przykład" value={`${guideApiBase()}/functions/v1/cashback-postback?network=tradedoubler&secret=SEKRET&eprt=[epi]&transactionId=[orderNo]&orderValue=[orderValue]&commission=[affiliateCommission]&status=[status]`} />
          </>
        ),
      },
      {
        title: 'Statusy i naliczanie netPunktów',
        children: (
          <>
            <p>System rozpoznaje statusy: <code>approved/confirmed/1/true</code> → zatwierdzona, <code>declined/rejected/0/false</code> → odrzucona, wszystko inne → <em>oczekująca</em>.</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>1 PLN cashbacku = 100 netPunktów</strong> — naliczane automatycznie przy zatwierdzeniu transakcji.</li>
              <li>Polecający dostaje <strong>referral_bonus_percent</strong>% netPunktów od zatwierdzonego cashbacku poleconego (jeśli był kod).</li>
              <li>Transakcje są zabezpieczone przed dublowaniem (ten sam numer transakcji nie naliczy się dwa razy).</li>
              <li>Statusy możesz też zmieniać ręcznie w zakładce <strong>Cashback</strong> w panelu.</li>
            </ul>
          </>
        ),
      },
    ],
  },
  {
    id: 'cashback-payouts',
    title: 'System Cashback — wypłaty i portfel',
    icon: Wallet,
    color: 'text-cyan-600',
    summary: 'Obieg środków: zatwierdzanie wypłat, blokada punktów, zwroty.',
    steps: [
      {
        title: 'Jak użytkownik wypłaca cashback',
        children: (
          <p>Na stronie <strong>Cashback</strong> użytkownik klika „Wypłać", podaje kwotę (nie większą niż zatwierdzone środki), metodę i dane do wypłaty. netPunktów są <strong>natychmiast blokowane</strong> — nie da się wypłacić dwa razy tej samej kwoty.</p>
        ),
      },
      {
        title: 'Zatwierdzanie w panelu admina',
        children: (
          <ol className="list-decimal pl-5 space-y-1">
            <li>Zakładka <strong>Cashback</strong> → sekcja wypłat (status <em>requested</em>).</li>
            <li><strong>Oznacz jako opłacona</strong> — po wykonaniu przelewu na konto użytkownika; stan środków nie zmienia się (punkty już pobrano).</li>
            <li><strong>Odrzuć</strong> — punkty automatycznie wracają na konto użytkownika, a powód możesz wpisać w notatce.</li>
          </ol>
        ),
      },
      {
        title: 'Salda użytkownika',
        children: (
          <ParamTable rows={[
            ['cashback_confirmed', 'zatwierdzone środki — dostępne do wypłaty'],
            ['cashback_pending', 'transakcje oczekujące na zatwierdzenie przez sieć'],
            ['total_withdrawn', 'suma historycznych wypłat'],
            ['referral_earnings', 'zebrane netPunktów z poleceń (cashback + MLM)'],
          ]} />
        ),
      },
    ],
  },
  {
    id: 'systempartnerski',
    title: 'System Partnerski — produkty finansowe (API SP)',
    icon: Landmark,
    color: 'text-purple-600',
    summary: 'Klucze API per kategoria, domena wydawcy, punkty za akcje i synchronizacja ofert.',
    steps: [
      {
        title: 'Klucze API dla każdej kategorii produktów',
        children: (
          <>
            <p>Każda kategoria ma osobny klucz API z konta System Partnerski. Wklej je w <strong>Ustawienia</strong> w panelu (klucze są ukryte przed użytkownikami):</p>
            <ParamTable rows={[
              ['sp_api_key_kredyt_gotowkowy', 'kredyty gotówkowe'],
              ['sp_api_key_kredyt_konsolidacyjny', 'kredyty konsolidacyjne'],
              ['sp_api_key_konto_osobiste', 'konta osobiste'],
              ['sp_api_key_konto_firmowe', 'konta firmowe'],
              ['sp_api_key_konto_oszczednosciowe', 'konta oszczędnościowe'],
              ['sp_api_key_lokata', 'lokaty'],
              ['sp_api_key_kredyt_hipoteczny', 'kredyty hipoteczne'],
              ['sp_api_key_stats', 'statystyki konwersji (OSOBNY klucz z sekcji statystyki)'],
            ]} />
          </>
        ),
      },
      {
        title: 'Domena wydawcy i linki do produktów',
        children: (
          <p>Linki do wniosków budowane są z domeny wydawcy przypisanej do Twojego konta SP (domyślnie <code>kamykk1.produktyfinansowe.pl</code>). Do każdego linku doklejany jest identyfikator użytkownika (referral code), więc konwersje wracają z poprawnym przypisaniem do osoby polecającej.</p>
        ),
      },
      {
        title: 'netPunktów za akcje (wniosek / sprzedaż)',
        children: (
          <>
            <p>Liczbę punktów za daną akcję ustawiasz kluczami <code>sp_points_&lt;akcja&gt;</code> w Ustawieniach, np. <code>sp_points_loan</code> (wniosek kredytowy), <code>sp_points_account</code> (założenie konta), <code>sp_points_investment</code> (lokata/inwestycja), <code>sp_points_mortgage</code> (hipoteka). Alternatywnie możesz ustawić punkty per produkt w regułach produktów (zakładka <strong>Reguły finansowe</strong>).</p>
            <p>Konkurs kredytowy (ranking najwyższej kwoty) nalicza się automatycznie na podstawie zatwierdzonych transakcji — wynik losowany jest w zakładce <strong>Konkursy</strong>.</p>
          </>
        ),
      },
      {
        title: 'Synchronizacja ofert',
        children: (
          <p>Klucz <code>sp_auto_sync_enabled</code> włącza automatyczne odświeżanie ofert; data ostatniej synchronizacji zapisywana jest w <code>sp_last_sync_at</code>. Oferty pobierane są z <code>api.systempartnerski.pl</code> — adres jest zablokowany do tej domeny ze względów bezpieczeństwa.</p>
        ),
      },
    ],
  },
  {
    id: 'money2money',
    title: 'Integracja Money2Money (pożyczki pozabankowe)',
    icon: Coins,
    color: 'text-emerald-600',
    summary: 'Konfiguracja API money2money.com.pl: login, hasło, klucz, synchronizacja provisionów.',
    steps: [
      {
        title: 'Włącz integrację i wpisz dane API',
        children: (
          <>
            <p>W <strong>Ustawieniach</strong> panelu uzupełnij klucze:</p>
            <ParamTable rows={[
              ['m2m_enabled', 'ustaw „true", aby włączyć integrację (domyślnie wyłączona)'],
              ['m2m_api_url', 'https://api.money2money.com.pl (nie zmieniaj)'],
              ['m2m_api_login', 'login do API z konta partnerskiego M2M'],
              ['m2m_api_password', 'hasło do API'],
              ['m2m_api_key', 'klucz API (jeśli M2M go wymaga)'],
              ['m2m_partner_id', 'Twój identyfikator partnera w M2M'],
              ['m2m_sync_days', 'ile dni wstecz synchronizować (1–90, domyślnie 14)'],
            ]} />
          </>
        ),
      },
      {
        title: 'Jak działa synchronizacja',
        children: (
          <p>System loguje się do API M2M, pobiera <strong>provisiony</strong> (potwierdzone transakcje) z ostatnich X dni i dopasowuje je do użytkowników po identyfikatorze. Zatwierdzone provisiony naliczają punkty zgodnie z regułami produktów finansowych. Adres API jest ograniczony wyłącznie do domeny money2money.com.pl — inny adres zostanie odrzucony.</p>
        ),
      },
    ],
  },
  {
    id: 'affiliate-aliexpress',
    title: 'Afiliacja AliExpress / sieci CPA (Admitad, MyLead)',
    icon: Globe,
    color: 'text-orange-600',
    summary: 'Stary tor afiliacyjny: import produktów, postback Admitad dla AliExpress, klucze MyLead.',
    steps: [
      {
        title: 'Klucze Admitad (AliExpress)',
        children: (
          <>
            <p>W <strong>Ustawieniach</strong> (sekcja afiliacji):</p>
            <ParamTable rows={[
              ['admitad_client_id', 'ID klienta OAuth z konta Admitad'],
              ['admitad_client_secret', 'sekret klienta OAuth'],
              ['admitad_scope', 'zakupiony program (campaign) — np. aliexpress'],
              ['admitad_aliexpress_campaign_id', 'ID kampanii AliExpress w Admitad'],
              ['affiliate_active_network', 'która sieć jest aktywna (admitad / mylead / tradedoubler)'],
              ['affiliate_default_points_price', 'cena produktu w punktach przy imporcie (domyślnie 500)'],
              ['affiliate_sync_enabled', 'czy synchronizować katalog produktów („true"/„false")'],
              ['affiliate_auto_import_enabled', 'auto-import nowych produktów („true"/„false")'],
            ]} />
          </>
        ),
      },
      {
        title: 'Postback Admitad dla zamówień',
        children: (
          <>
            <p>W Admitad ustaw postback na adres poniżej (parametry przekazywane: <code>action</code>, <code>order_id</code>, <code>price</code>, <code>currency</code>, <code>subid</code>, <code>campaign_id</code>):</p>
            <CopyBlock label="Postback afiliacyjny (Admitad)" value={`${guideApiBase()}/functions/v1/affiliate-postback?network=admitad&secret=TWÓJ_SEKRET&subid={subid}&order_id={order_id}&price={price}&currency=PLN&action={status}&campaign_id={advcampaign_id}`} />
            <p className="text-xs text-slate-500 mt-2">Sekret ustaw w panelu (Ustawienia → afiliacja) jako <code>affiliate_postback_secret_admitad</code> lub wspólny <code>affiliate_postback_secret</code>. Bez poprawnego sekretu postback jest odrzucany.</p>
            <p>W polu <code>subid</code> użytkownik przekazuje swój kod polecającego — transakcja zostaje przypisana do właściwego konta. Transakcje zapisują się w historii partnera i naliczają punkty po zatwierdzeniu.</p>
          </>
        ),
      },
      {
        title: 'MyLead',
        children: (
          <p>Klucze w Ustawieniach: <code>mylead_api_key</code> (klucz API z konta MyLead) i <code>mylead_campaign_id</code>. Katalog produktów importowany jest przez serwer — klucz nigdy nie trafia do przeglądarki użytkownika.</p>
        ),
      },
    ],
  },
  {
    id: 'offerwall',
    title: 'Offerwall — sieci z ofertami (ankiety, aplikacje)',
    icon: LayoutGrid,
    color: 'text-emerald-600',
    summary: 'Dodanie sieci offerwall, sekret postbacku, mnożnik punktów i format postbacku.',
    steps: [
      {
        title: 'Dodaj sieć offerwall',
        children: (
          <p>Zakładka <strong>Offerwall</strong> w panelu → dodaj sieć: <strong>slug</strong> (np. <code>mylead</code>, <code>cpagrip</code>), <strong>sekret postbacku</strong> (dowolny wygenerowany, np. 40 znaków; musi być identyczny jak w panelu sieci) oraz <strong>mnożnik netPunktów</strong> (1 = standardowo). Włącz sieć (<em>aktywna</em>).</p>
        ),
      },
      {
        title: 'Ustaw postback w panelu sieci',
        children: (
          <>
            <p>Sieć wywoła adres z parametrami (akceptowane różne nazwy parametrów):</p>
            <CopyBlock label="Postback offerwall" value={`${guideApiBase()}/functions/v1/offerwall-postback?network=SLUG&secret=SEKRET&user=ID_UZYTKOWNIKA&offer_id=123&offer_name=Oferta&payout=0.50&points=50&transaction_id=TX&status=approved`} />
            <ParamTable rows={[
              ['network', 'slug sieci z panelu (wymagany)'],
              ['secret / api_secret / hash', 'sekret zgodny z sekretem sieci (wymagany — bez niego postback jest odrzucany)'],
              ['user / subid / user_id', 'identyfikator użytkownika (wymagany)'],
              ['offer_id / offer_name', 'nazwa lub ID oferty'],
              ['payout', 'wyplata sieci w USD — przeliczana na punkty'],
              ['points', 'jawna liczba punktów (nadpisuje przeliczenie z payout)'],
              ['transaction_id', 'numer transakcji — chroni przed dublowaniem'],
              ['status', 'approved/1/true → zatwierdzona; rejected/0 → odrzucona; reszta → oczekująca'],
            ]} />
          </>
        ),
      },
      {
        title: 'Zasady bezpieczeństwa',
        children: (
          <ul className="list-disc pl-5 space-y-1">
            <li>Postback bez poprawnego sekretu jest odrzucany (401) — sieć musi wysyłać sekret.</li>
            <li>netPunktów przyznaje wyłącznie serwer; przeglądarka użytkownika nie ma wpływu na kwotę.</li>
            <li>Ta sama transakcja (ten sam transaction_id) nie naliczy punktów drugi raz.</li>
          </ul>
        ),
      },
    ],
  },
  {
    id: 'partner-programs',
    title: 'Programy partnerskie — własne postbacki sieci',
    icon: Boxes,
    color: 'text-blue-600',
    summary: 'Uniwersalny system postbacków dla dowolnej sieci: program, sekret, reguły punktowe.',
    steps: [
      {
        title: 'Utwórz program partnerski',
        children: (
          <p>Zakładka <strong>Programy partnerskie</strong> → dodaj program: <strong>slug</strong> (identyfikator używany w URL postbacku), <strong>sekret API</strong> (OBOWIĄZKOWY — program bez sekretu odrzuca wszystkie postbacki), <strong>prowizja</strong> (typ i wartość), <strong>mnożnik netPunktów</strong>, <strong>domyślne netPunktów za akcję</strong>. Włącz program.</p>
        ),
      },
      {
        title: 'Skonfiguruj postback w sieci',
        children: (
          <>
            <CopyBlock label="Uniwersalny postback partnera" value={`${guideApiBase()}/functions/v1/partner-postback?partner=SLUG&token=SEKRET&subid=KOD_POLECENIA&action=TYP&value=99.99&order_id=TX123&status=confirmed`} />
            <ParamTable rows={[
              ['partner', 'slug programu (wymagany)'],
              ['token / api_secret / checksum', 'sekret programu — porównywany w czasie stałym (wymagany)'],
              ['subid / epi / clickref / aff_sub', 'kod polecający lub ID użytkownika (wymagany)'],
              ['action / event', 'typ akcji, np. loan, account, sale (wymagany)'],
              ['value / order_value', 'wartość w PLN'],
              ['order_id / transactionId', 'numer transakcji — pozwala na aktualizację statusu bez dublowania'],
              ['status', 'confirmed/approved → zatwierdzona; rejected/declined → odrzucona; reszta → oczekująca'],
            ]} />
          </>
        ),
      },
      {
        title: 'netPunktów za akcje',
        children: (
          <p>Kolejność ustalania netPunktów: (1) klucz <code>sp_points_&lt;akcja&gt;</code> dla systempartnerski, (2) reguła produktu w <strong>partner_product_rules</strong>, (3) domyślne netPunktów programu. Wszystko mnożone przez mnożnik programu. Limit bezpieczeństwa: maksymalnie 20 000 punktów na jeden postback.</p>
        ),
      },
    ],
  },
  {
    id: 'referrals',
    title: 'Program poleceń i prowizje',
    icon: Users,
    color: 'text-pink-600',
    summary: 'Link polecającego, prowizja od cashbacku (ustawienie %), bonus za polecenie.',
    steps: [
      {
        title: 'Link polecającego',
        children: (
          <>
            <p>Każdy użytkownik ma swój kod (widoczny na stronie <strong>Polecenia</strong>). Link zaprasza nową osobę:</p>
            <CopyBlock label="Format linku" value="https://netpunkt.pl/#/Referrals?ref=KOD_POLECENIA" mono={false} />
            <p>Kod zapisuje się w profilu nowego użytkownika przy rejestracji i zostaje na stałe.</p>
          </>
        ),
      },
      {
        title: 'Prowizja od cashbacku (referral_bonus_percent)',
        children: (
          <p>Przy zatwierdzeniu cashbacku polecający dostaje <strong>referral_bonus_percent</strong>% netPunktów naliczonych poleconemu. Kwota trafia do <code>referral_earnings</code> i historii netPunktów (SQL: <code>cashback_set_tx_status</code>).</p>
        ),
      },
      {
        title: 'Bonus za polecenie (reklamy)',
        children: (
          <p>Procent bonusu za obejrzenie reklamy przez poleconego ustawisz kluczem <code>referral_bonus_percent</code> w Ustawieniach. Bonus przyznaje wyłącznie serwer na podstawie faktycznego obejrzenia — nie da się go wymusić z przeglądarki.</p>
        ),
      },
    ],
  },
  {
    id: 'security',
    title: 'Bezpieczeństwo — jak chroniony jest system',
    icon: ShieldCheck,
    color: 'text-red-500',
    summary: 'Sekrety, uprawnienia i zabezpieczenia przed nadużyciami netPunktów.',
    steps: [
      {
        title: 'Sekrety i klucze',
        children: (
          <ul className="list-disc pl-5 space-y-1">
            <li>Wszystkie klucze API i sekrety postbacków trzymane są w <strong>Ustawieniach</strong> (widoczne tylko dla administratora) — nigdy w kodzie strony.</li>
            <li>Postbacki weryfikują sekret porównaniem w czasie stałym i <strong>odrzucają żądania bez sekretu</strong> (fail-closed).</li>
          </ul>
        ),
      },
      {
        title: 'Kto może co zrobić',
        children: (
          <ul className="list-disc pl-5 space-y-1">
            <li>Funkcje przyznające punkty (transakcje partnerskie, offerwall, cashback) wykonuje <strong>wyłącznie serwer</strong> — przeglądarka nie może ich wywołać.</li>
            <li>Funkcje graczy (bonusy, nagrody, rozliczanie gier, wypłaty) mogą wywoływać tylko <strong>zalogowani</strong> użytkownicy, a każda funkcja sprawdza tożsamość i limity.</li>
            <li>Zmiana roli moderatora/salda użytkownika odbywa się tylko przez funkcję administratora, która sama sprawdza uprawnienia.</li>
          </ul>
        ),
      },
      {
        title: 'Zabezpieczenia antyfraudowe',
        children: (
          <ul className="list-disc pl-5 space-y-1">
            <li>Transakcje są <strong>idempotentne</strong> — ten sam numer transakcji nie naliczy punktów dwa razy.</li>
            <li>Wypłata cashbacku atomowo blokuje punkty — nie da się wypłacić środków dwa razy.</li>
            <li>netPunktów przyznawane są dopiero przy statusie <em>zatwierdzona</em>; domyślnie każda nowa transakcja jest <em>oczekująca</em>.</li>
            <li>Gra multiplayer rozliczana jest przez serwer — ruchy i wyniki nie pochodzą z przeglądarki.</li>
          </ul>
        ),
      },
    ],
  },
];

export default function AdminGuides() {
  const [activeId, setActiveId] = useState(GUIDES[0].id);
  const [query, setQuery] = useState('');

  const filtered = GUIDES.filter(g => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      g.title.toLowerCase().includes(q) ||
      g.summary.toLowerCase().includes(q) ||
      g.steps.some(s => s.title.toLowerCase().includes(q))
    );
  });

  const guide = filtered.find(g => g.id === activeId) || filtered[0];

  if (!guide) {
    return (
      <div className="text-sm text-slate-500 py-10 text-center">
        Nie znaleziono poradnika dla frazy „{query}".
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
      {/* Guide list */}
      <div className="space-y-3">
        <div className="relative">
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Szukaj poradnika..."
            className="pl-9 bg-white"
          />
          <BookOpen className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        </div>
        <div className="space-y-1">
          {filtered.map(g => {
            const Icon = g.icon;
            const active = g.id === guide.id;
            return (
              <button
                key={g.id}
                onClick={() => setActiveId(g.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-3 transition-colors ${
                  active
                    ? 'bg-purple-100 text-purple-900 font-medium'
                    : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-purple-600' : g.color}`} />
                <span className="text-sm flex-1 leading-snug">{g.title}</span>
                <ChevronRight className={`w-4 h-4 shrink-0 ${active ? 'text-purple-600' : 'text-slate-300'}`} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Guide content */}
      <Card className="bg-white">
        <CardContent className="p-6 lg:p-8">
          <div className="flex items-start gap-3 mb-2">
            {React.createElement(guide.icon, { className: `w-6 h-6 shrink-0 mt-0.5 ${guide.color}` })}
            <div>
              <h3 className="text-xl font-bold text-slate-900 leading-tight">{guide.title}</h3>
              <p className="text-sm text-slate-500 mt-1">{guide.summary}</p>
            </div>
          </div>
          <Badge variant="outline" className="mb-6 border-slate-300 text-slate-500">
            {guide.steps.length} {guide.steps.length === 1 ? 'krok' : guide.steps.length < 5 ? 'kroki' : 'kroków'}
          </Badge>

          <div className="divide-y divide-slate-100">
            {guide.steps.map((step, i) => (
              <div key={i} className="pt-2">
                <Step n={i + 1} title={step.title}>{step.children}</Step>
              </div>
            ))}
          </div>

          <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 p-4 flex gap-3">
            <KeyRound className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800 leading-relaxed">
              <strong>Wskazówka:</strong> adresy w tym poradniku zawierają automatycznie Twój adres serwera ({guideApiBase()}). {POSTBACK_SECRET_HINT}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
