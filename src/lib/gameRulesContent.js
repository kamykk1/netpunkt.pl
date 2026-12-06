/**
 * Zasady gier — pełne opisy w lobby NetPunkt (bez zewnętrznych odnośników).
 */
export const GAME_RULES = {
  literaki: {
    title: 'Literaki — zasady gry',
    sections: [
      {
        heading: 'Cel',
        body: 'Gra na planszy 15×15. Układasz słowa z losowych liter na kolorowych płytkach, jak w krzyżówce. Wygrywa gracz z największą liczbą punktów po zakończeniu partii.',
      },
      {
        heading: 'Ruch',
        body: 'Możesz: wyłożyć płytki w jednym wierszu lub kolumnie, wymienić płytki (do 3×, gdy w puli zostaje ≥7 płytek) lub spasować. Pierwsze słowo musi przechodzić przez pole centralne i mieć co najmniej 2 litery.',
      },
      {
        heading: 'Słownik',
        body: 'Dozwolone są wyłącznie słowa z polskiego słownika ortograficznego (wraz z odmianami) — serwer odrzuca nieznane wyrazy. Poprawne są wyrazy obce bez wielkiej litery na początku.',
      },
      {
        heading: 'Punktacja',
        body: 'Wartość liter: 1 / 2 / 3 / 5 pkt zależnie od koloru płytki. Premia ×3, gdy kolor płytki zgadza się z kolorem pola planszy. Premie słowne 2× i 3× na oznaczonych polach. +50 pkt za ułożenie wszystkich 7 płytek w jednym ruchu. Na koniec odejmowane są niewykorzystane płytki; gracz, który „domknął” rękę, dodaje pipsy przeciwnika.',
      },
    ],
  },
  domino: {
    title: 'Domino — zasady gry',
    sections: [
      {
        heading: 'Zestaw',
        body: 'Klasyczne domino double-six (28 płytek). Każdy gracz dostaje 7 płytek na start rozdania.',
      },
      {
        heading: 'Rozgrywka',
        body: 'Dokładasz płytkę do lewego lub prawego końca łańcucha, dopasowując liczbę oczek. Jeśli nie możesz zagrać — dobierasz z kryjówki lub spasujesz, gdy jej nie ma.',
      },
      {
        heading: 'Punkty',
        body: 'Po zakończeniu rozdania (pusta ręka lub blokada) zwycięzca dodaje sumę oczek pozostałych płytek przeciwnika. Gra toczy się do 100 punktów — wtedy wygrywasz mecz i stawkę punktów netpunkt.',
      },
    ],
  },
  checkers: {
    title: 'Warcaby — zasady gry',
    sections: [
      {
        heading: 'Plansza',
        body: '8×8 pól, 12 pionków na gracza. Ruszaj się po przekątnych ciemnych polach.',
      },
      {
        heading: 'Bicie',
        body: 'Przeskakujesz pionek przeciwnika na wolne pole za nim. Wiele bić w jednym ruchu, gdy są możliwe, są obowiązkowe. Damka bije w dowolnym kierunku po przekątnej.',
      },
      {
        heading: 'Zwycięstwo',
        body: 'Wygrywasz, gdy zbijesz wszystkie pionki przeciwnika lub zablokujesz mu ruch. Remis przy powtarzającej się pozycji lub braku progresu — zgodnie z zasadami serwera.',
      },
    ],
  },
  tysiac: {
    title: 'Tysiąc — zasady gry',
    sections: [
      {
        heading: 'Gracze i talia',
        body: 'Gra dla 3 osób. Talia 24 karty (9, 10, walet, dama, król, as w każdej barwie). Rozdawane po 7 kart, 3 w kicie — ostatnia karta odkrywa atut.',
      },
      {
        heading: 'Licytacja i kontrakt',
        body: 'Licytujesz od 100 w górę co 10 pkt lub spasujesz. Zwycięzca licytacji bierze kit, wyrzuca 3 karty i musi zdobyć co najmniej tyle punktów, ile zadeklarował.',
      },
      {
        heading: 'Lewy i punkty',
        body: 'Musisz dołożyć do koloru, jeśli możesz; atut bije kolor. As=11, 10=10, król=4, dama=3, walet=2, dziewiątka=0. Zbierasz lewy i punkty kart. Pierwszy z 1000 pkt wygrywa mecz i stawkę w netpunkt (w pojedynku rankingu 1. miejsce vs przegrany w rozliczeniu 2-osobowym).',
      },
    ],
  },
  chess: {
    title: 'Szachy — zasady gry',
    sections: [
      { heading: 'Cel', body: 'Szach-mat królowi przeciwnika. Remis: pat, trzykrotne powtórzenie pozycji, 50 ruchów bez bicia/pionka, niewystarczający materiał.' },
      { heading: 'Ruchy', body: 'Zasady FIDE: roszada, bicie w przelocie, promocja piona, szach obowiązkowy do obrony.' },
    ],
  },
  battleship: {
    title: 'Okręty',
    sections: [
      { heading: 'Cel', body: 'Umieść flotę na planszy 10×10 i zatop wszystkie statki przeciwnika strzałami na współrzędnych.' },
    ],
  },
  tictactoe: {
    title: 'Kółko i krzyżyk',
    sections: [
      { heading: 'Cel', body: 'Ułóż 3 swoje symbole w linii (poziom, pion lub przekątna) na planszy 3×3.' },
    ],
  },
  connect4: {
    title: 'Cztery w rzędzie',
    sections: [
      { heading: 'Cel', body: 'Ustaw 4 żetony swojego koloru w jednej linii na planszy pionowej, zanim zrobi to przeciwnik.' },
    ],
  },
  ludo: {
    title: 'Chińczyk',
    sections: [
      { heading: 'Cel', body: 'Pierwszy wprowadź wszystkie 4 pionki do domu mety na planszy — rzuty kością, kolizje wysyłają pionek na start.' },
    ],
  },
  quiz: {
    title: 'Quiz',
    sections: [{ heading: 'Zasady', body: '5 pytań wielokrotnego wyboru. Każda poprawna odpowiedź daje punkty netpunkt zgodnie z ustawieniami administratora.' }],
  },
  memory: {
    title: 'Memory',
    sections: [{ heading: 'Zasady', body: 'Odkrywasz pary kart — im mniej ruchów, tym lepszy wynik i więcej punktów za ukończenie.' }],
  },
  minesweeper: {
    title: 'Saper',
    sections: [{ heading: 'Zasady', body: 'Oznacz wszystkie miny na planszy 9×9 bez wybuchu. Wygrana w limicie czasu daje nagrodę punktową.' }],
  },
  snake: {
    title: 'Snake',
    sections: [{ heading: 'Zasady', body: 'Steruj wężem, zbieraj jedzenie, unikaj ścian i własnego ogona. Wynik dzielony przez 5 to przybliżona liczba punktów.' }],
  },
  gomoku: {
    title: 'Gomoku',
    sections: [
      { heading: 'Cel', body: 'Ułóż pięć swoich kamieni w jednej linii (poziom, pion lub przekątna) na planszy 15×15.' },
      { heading: 'Ruch', body: 'Gracze na przemian stawiają kamień na wolne pole. Pierwszy z piątką wygrywa; pełna plansza bez zwycięzcy to remis.' },
    ],
  },
  reversi: {
    title: 'Reversi (Othello)',
    sections: [
      { heading: 'Cel', body: 'Zakończ grę z większą liczbą dysków swojego koloru na planszy 8×8.' },
      { heading: 'Ruch', body: 'Stawiasz dysk tak, aby sandwičować przeciwnikowe piony między twoimi — są wtedy odwracane na twój kolor.' },
    ],
  },
  kalambury: {
    title: 'Kalambury',
    sections: [
      { heading: 'Start', body: 'Minimum 3 graczy. Prezenter widzi hasło na ekranie i opisuje je na czacie — bez użycia tego słowa ani oczywistych homonimów.' },
      { heading: 'Punkty', body: 'Poprawne zgadnięcie (pole + Zgadnij) daje +1 pkt. Wygrywa pierwszy z 12 pkt. Prezenter może wylosować nowe hasło lub przekazać kolejkę.' },
    ],
  },
  kulki: {
    title: 'Kulki',
    sections: [
      { heading: 'Tura', body: 'Ustaw moc (1–10) i tor (1–8). Wyższa moc i tor środkowy zwiększają szansę trafienia.' },
      { heading: 'Cel', body: 'Za trafienie dostajesz punkty zależne od mocy. Pierwszy z 50 pkt wygrywa mecz.' },
    ],
  },
  mahjong: {
    title: 'Mahjong (uproszczony)',
    sections: [
      { heading: 'Ręka', body: '13 kart. Na turę możesz dobrać z talii albo — jeśli masz układ — ogłosić wygraną.' },
      { heading: 'Wygrana', body: 'Meld 4 trójek (ten sam rank barwy b/c/d) plus para — uproszczony wzorzec zwycięskiej ręki w NetPunkt.' },
    ],
  },
  monopoly: {
    title: 'Monopol (mini)',
    sections: [
      { heading: 'Tura', body: 'Rzuć kośćmi, przesuń pionek, traf na pole — możesz kupić nieruchomość jeśli nikt jej nie ma.' },
      { heading: 'Koniec', body: 'Płacisz czynsz właścicielowi. Przegrywasz przy braku gotówki; ostatni z pieniędzmi wygrywa.' },
    ],
  },
  pilka: {
    title: 'Piłka (rzuty karne)',
    sections: [
      { heading: 'Strzał', body: 'Strzelec wybiera lewo/środek/prawo. Bramkarz wybiera kierunek obrony — różne kierunki to gol.' },
      { heading: 'Wynik', body: 'Drużyny naprzemiennie strzelają. Pierwsza para z 5 golami wygrywa mecz (parzyste miejsca = jedna drużyna).' },
    ],
  },
  kosci: {
    title: 'Kości',
    sections: [
      { heading: 'Tura', body: 'Rzucasz 5 kośćmi (do 3 razy w turze). Każdy wynik punktowy dodajesz do puli tury i możesz rzucić ponownie albo zbankować.' },
      { heading: 'Punktacja', body: '1 = 100 pkt, 5 = 50 pkt, trójka N = N×100 (trójka asów = 1000). Brak punktów = farkle — tracisz pulę tury. Wygrywa pierwszy z 10 000 pkt.' },
    ],
  },
  tryktrak: {
    title: 'Tryktrak (uproszczony)',
    sections: [
      { heading: 'Wyścig', body: 'Dwóch graczy, wspólny tor 0–100 pól. Na turę rzucasz 2 kośćmi i przesuwasz się o sumę oczek.' },
      { heading: 'Para', body: 'Przy dublecie (np. 4-4) dodajesz wszystkie cztery kostki — szybsze tempo gry.' },
    ],
  },
  planowanie: {
    title: 'Planowanie',
    sections: [
      { heading: 'Surowce', body: 'Na start masz po 1 drewnie, złocie i kamieniu. Na początku każdej tury dostajesz +1 każdego surowca.' },
      { heading: 'Akcje', body: 'Masz 2 akcje: zbierz +2 wybranego surowca albo buduj (koszt 2 drewno, 1 złoto, 1 kamień) za 3 punkty. Cel: 20 punktów.' },
    ],
  },
  duren: {
    title: 'Dureń (durak)',
    sections: [
      { heading: 'Talia', body: '36 kart (6–as). Po 6 kart na start, reszta to dobieranie. Ostatnia karta talii określa atut.' },
      { heading: 'Tura', body: 'Atakujący wychodzi kartą. Obrońca bije wyższą tą samą barwą lub atutem. Można dokładać te same rangi (podkidnoy). Nieobronione karty obrońca zabiera.' },
    ],
  },
  makao: {
    title: 'Makao',
    sections: [
      { heading: 'Zasady', body: '5 kart na start. Graj kartę pasującą do wierzchu stosu (kolor lub ranga). Osmiczka działa jako dowolna. Nie możesz zagrać — dobierz.' },
      { heading: 'Makao', body: 'Przy jednej karcie przy swojej turze kliknij „Makao!”, inaczej dostaniesz karę 2 karty.' },
    ],
  },
  kierki: {
    title: 'Kierki (Hearts)',
    sections: [
      { heading: 'Cel', body: 'Unikaj punktów: każdy kier to 1 pkt, pikowa dama to 13 pkt. Przy 100+ wygrywa gracz z najmniejszą sumą.' },
      { heading: 'Przebieg', body: 'Na początku rundy przekazujesz 3 karty (lewo/prawo/przeciw). Obowiązkowe dołożenie koloru. Kierem nie wychodzisz, dopóki nie „pęknie”.' },
    ],
  },
  game358: {
    title: '3-5-8',
    sections: [
      { heading: 'Gracze', body: 'Dokładnie 3 osoby. Talia 52 kart, po 16 na gracza i 4 na talon — pierwsza karta talonu wyznacza atut.' },
      { heading: 'Kontrakty', body: 'Każdy musi zebrać określoną liczbę lew (3, 5 lub 8). Brak kontraktu to kara punktowa, nadwyżka lew też punktuje. Gra do 11 pkt.' },
    ],
  },
  piki: {
    title: 'Piki (Spades)',
    sections: [
      { heading: 'Drużyny', body: '4 graczy w parach naprzeciwko siebie. Przed rozdaniem każdy licytuje liczbę lew (0–13).' },
      { heading: 'Atut', body: 'Piki są zawsze atutem. Nie wychodzisz pikem, dopóki nie są „otwarte”. Wygrana drużyna pierwsza z 300 pkt.' },
    ],
  },
  kanasta: {
    title: 'Kanasta',
    sections: [
      { heading: 'Tura', body: 'Dobierz jedną kartę z talii (104 karty), opcjonalnie połóż meld min. 3 tej samej rangi, na koniec odrzuć jedną kartę.' },
      { heading: 'Cel', body: 'Punkty za meldy w parze. Uproszczona wersja NetPunkt — pierwsza drużyna z 1500 pkt lub gracz bez kart w ręce wygrywa rozdanie.' },
    ],
  },
  remik_gin: {
    title: 'Remik gin',
    sections: [
      { heading: 'Tura', body: 'Dobierz z talii lub ze stosu odrzuceń, potem odrzuć kartę albo zakończ knockiem (deadwood ≤10) lub ginem (0 deadwood).' },
      { heading: 'Punkty', body: 'As=1, figury=10. Gin daje deadwood przeciwnika +25. Gra do 100 punktów łącznie.' },
    ],
  },
  skat: {
    title: 'Skat',
    sections: [
      { heading: 'Licytacja', body: 'Trzech graczy, talia 32 kart. Licytujesz wartość gry (18–50) lub pasujesz. Zwycięzca bierze skat i wybiera atut.' },
      { heading: 'Wynik', body: 'Deklarujący musi zebrać co najmniej 61 punktów kartowych w lewach (wartości jak w skacie).' },
    ],
  },
  bridge: {
    title: 'Brydż',
    sections: [
      { heading: 'Licytacja', body: 'Kontrakty 1–7 w kolorze (♣♦♥♠) lub NT — każdy kolejny musi być wyższy. Trzy pasy po kontrakcie kończą licytację.' },
      { heading: 'Gra', body: 'Para rozgrywającego musi wziąć 6 + poziom kontraktu lew. Partnerzy siedzą naprzeciwko siebie (miejsca 0–2 vs 1–3).' },
    ],
  },
  kierki_anulowane: {
    title: 'Kierki anulowane',
    sections: [
      { heading: 'Anulowane lewy', body: 'Lewa bez kierów i bez pikowej damy nie daje punktów karnych.' },
      { heading: 'Anulowana runda', body: 'Jeśli w rundzie każdy gracz wziął co najmniej jedną lewę — punkty rundy nie są zapisywane.' },
    ],
  },
  pan: {
    title: 'Pan',
    sections: [
      { heading: 'Cel', body: '4 graczy, wyznaczony atut. Za każdą wygraną lewę dostajesz 1 punkt karny — wygrywasz mając najmniej punktów w całej grze (przegrywa się przy 50+).' },
      { heading: 'Zasady', body: 'Obowiązkowe dołożenie koloru. Wyższa karta w kolorze lub atut bierze lewę.' },
    ],
  },
  baska: {
    title: 'Baśka',
    sections: [
      { heading: 'Zasady', body: '3–8 graczy. Prowadzący widzi hasło i podaje jedno słowo podpowiedzi (bez spacji).' },
      { heading: 'Punkty', body: 'Kto pierwszy wpisze poprawne hasło — dostaje 1 punkt. Gra do 10 punktów.' },
    ],
  },
  party_card: {
    title: 'Gra karciana towarzyska',
    sections: [
      { heading: 'Pokój z czatem', body: 'Rozdaj karty fizycznie lub w innym narzędziu — na NetPunkcie prowadzicie rozmowę, zapis wyników i punkty przyznaje gospodarz.' },
    ],
  },
};