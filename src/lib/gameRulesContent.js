/**
 * Zasady gier NetPunkt — proste opisy zgodne z silnikami na serwerze.
 */
export const GAME_RULES = {
  literaki: {
    title: 'Literaki',
    sections: [
      { heading: 'Cel', body: 'Ułóż na planszy 15×15 jak najwięcej słów z otrzymanych liter. Wygrywa gracz z większą sumą punktów po zakończeniu partii.' },
      { heading: 'Twój ruch', body: 'Wyłóż słowo w jednym rzędzie lub kolumnie, wymień litery (gdy w puli zostaje co najmniej 7) albo spasuj. Pierwsze słowo musi przechodzić przez środek planszy.' },
      { heading: 'Słownik i punkty', body: 'Dozwolone są tylko słowa ze słownika PL (z odmianami). Litery mają wartości jak na płytkach; premie ×2/×3 na polach planszy. Na końcu odejmujesz niewykorzystane litery.' },
    ],
  },
  chess: {
    title: 'Szachy',
    sections: [
      { heading: 'Cel', body: 'Zamatuj króla przeciwnika. Remis przy pacie, powtórzeniu pozycji, zasadzie 50 ruchów lub braku materiału do mata.' },
      { heading: 'Ruchy', body: 'Obowiązuje klasyczna zasada ruchu figur, roszada, bicie w przelocie i promocja piona. Szach trzeba parować (nie można zostawić króla pod szachem).' },
      { heading: 'NetPunkt', body: 'Czas na ruch może być limitowany zegarem w pokoju. Po zakończeniu partii rozliczana jest stawka punktów / ELO w trybie rankingowym.' },
    ],
  },
  checkers: {
    title: 'Warcaby',
    sections: [
      { heading: 'Plansza', body: '8×8, po 12 pionków. Ruszasz się po przekątnych ciemnych pól tylko do przodu (pionki); damka chodzi w każdą przekątną.' },
      { heading: 'Bicia', body: 'Przeskok przez pionek przeciwnika jest obowiązkowy, jeśli jest możliwy — także seria bić w jednym ruchu.' },
      { heading: 'Zwycięstwo', body: 'Wygrywasz, gdy zbijesz wszystkie pionki przeciwnika lub zablokujesz mu legalny ruch.' },
    ],
  },
  domino: {
    title: 'Domino',
    sections: [
      { heading: 'Zestaw', body: 'Double-six (28 płytek). Każdy gracz ma 7 płytek na start rozdania.' },
      { heading: 'Gra', body: 'Dokładasz płytkę pasującą do końca łańcucha (ta sama liczba oczek). Brak ruchu — dobierasz z talii lub spasujesz, gdy talia pusta.' },
      { heading: 'Mecz', body: 'Po rozdaniu zwycięzca dostaje sumę oczek płytek przeciwnika. Gra toczy się do 100 punktów.' },
    ],
  },
  tysiac: {
    title: 'Tysiąc',
    sections: [
      { heading: 'Skład', body: '3 graczy, 24 karty. Po 7 kart na rękę, 3 w kicie; odkryta karta kita wyznacza atut.' },
      { heading: 'Licytacja', body: 'Licytujesz od 100 pkt w górę (co 10) lub pasujesz. Wygrywający licytację bierze kit, wyrzuca 3 karty i musi zdobyć zadeklarowane punkty z lew.' },
      { heading: 'Lewy', body: 'Obowiązkowe dołożenie koloru. As=11, 10=10, król=4, dama=3, walet=2, dziewiątka=0. Pierwszy z 1000 pkt wygrywa mecz.' },
    ],
  },
  battleship: {
    title: 'Okręty',
    sections: [
      { heading: 'Przygotowanie', body: 'Każdy ukrywa flotę (statki o różnej długości) na własnej planszy 10×10.' },
      { heading: 'Strzały', body: 'Na zmianę podajesz współrzędne — trafienie pozwala strzelić ponownie. Pudło przekazuje turę przeciwnikowi.' },
      { heading: 'Cel', body: 'Pierwszy, kto zatopi wszystkie statki przeciwnika, wygrywa.' },
    ],
  },
  tictactoe: {
    title: 'Kółko i krzyżyk',
    sections: [
      { heading: 'Cel', body: 'Ułóż trzy swoje symbole w linii (poziom, pion lub przekątna) na planszy 3×3.' },
      { heading: 'Remis', body: 'Gdy wszystkie pola są zajęte i nikt nie ma trójki — remis.' },
    ],
  },
  connect4: {
    title: 'Cztery w rzędzie',
    sections: [
      { heading: 'Cel', body: 'Upuść żetony do kolumny — spadają na dół. Ułóż 4 żetony swojego koloru w jednej linii (pion/poziom/skosa).' },
      { heading: 'Tura', body: 'Gracze na przemian wybierają kolumnę. Pełna plansza bez zwycięzcy to remis.' },
    ],
  },
  gomoku: {
    title: 'Gomoku',
    sections: [
      { heading: 'Cel', body: 'Na planszy 15×15 układaj kamienie na wolnych polach. Wygrywa ten, kto pierwszy połączy dokładnie pięć kamieni w linii (poziom, pion lub przekątna). Czarny (pierwszy gracz) zaczyna.' },
    ],
  },
  reversi: {
    title: 'Reversi (Othello)',
    sections: [
      { heading: 'Cel', body: 'Stawiasz dysk na polu, które otacza linią własnych dysków przeciwnikowe — one obracają się na twój kolor. Nie możesz pominąć ruchu, gdy masz legalne pole. Wygrywa gracz z większą liczbą dysków po zapełnieniu planszy lub gdy obaj nie mogą ruszyć.' },
    ],
  },
  ludo: {
    title: 'Chińczyk',
    sections: [
      { heading: 'Cel', body: 'Pierwszy wprowadź wszystkie 4 pionki do domu mety (środek planszy).' },
      { heading: 'Ruch', body: 'Rzut kością — wypadasz 6, by wyjść na start. Bicie: wchodzisz na pole przeciwnika i odsyłasz jego pionek na bazę.' },
      { heading: 'Meta', body: 'Pionki wchodzą do kolorowej ścieżki mety dokładnymi rzutami; wejście wymaga trafnego oczka.' },
    ],
  },
  gomoku: {
    title: 'Gomoku',
    sections: [
      { heading: 'Cel', body: 'Pięć swoich kamieni w jednej linii na planszy 15×15 (bez przekątnych ograniczeń — dowolny kierunek).' },
      { heading: 'Zasady', body: 'Gracze na przemian stawiają kamień. Pierwszy z piątką wygrywa; brak miejsc — remis.' },
    ],
  },
  reversi: {
    title: 'Reversi (Othello)',
    sections: [
      { heading: 'Cel', body: 'Na koniec gry miej więcej dysków swojego koloru niż przeciwnik.' },
      { heading: 'Ruch', body: 'Stawiasz dysk tak, aby linia Twoich dysków zamknęła przeciwnikowe — wtedy są odwracane na Twój kolor.' },
      { heading: 'Koniec', body: 'Gdy nikt nie może wykonać legalnego ruchu, liczone są dyski — więcej wygrywa.' },
    ],
  },
  kalambury: {
    title: 'Kalambury',
    sections: [
      { heading: 'Gracze', body: 'Minimum 3 osoby. Jeden gracz jest prezenterem i widzi hasło na ekranie.' },
      { heading: 'Opisywanie', body: 'Prezenter opisuje hasło na czacie — bez użycia tego słowa i bez zbyt oczywistych homonimów.' },
      { heading: 'Punkty', body: 'Poprawne zgadnięcie (+ Zgadnij) = 1 punkt. Wygrywa pierwszy z 12 pkt. Prezenter może wylosować nowe hasło lub przekazać kolejkę.' },
    ],
  },
  baska: {
    title: 'Baśka',
    sections: [
      { heading: 'Runda', body: '3–8 graczy. Prowadzący widzi hasło i podaje jedno słowo podpowiedzi (bez spacji).' },
      { heading: 'Zgadywanie', body: 'Pozostali wpisują hasło. Kto pierwszy trafi — dostaje punkt.' },
      { heading: 'Mecz', body: 'Gra do 10 punktów.' },
    ],
  },
  kulki: {
    title: 'Kulki',
    sections: [
      { heading: 'Tura', body: 'Ustaw moc (1–10) i tor (1–8). Wyższa moc i tor bliżej środka zwiększają szansę trafienia.' },
      { heading: 'Punkty', body: 'Trafienie daje punkty zależne od mocy (bonus za tor środkowy). Pudło — 0 i kolej gracza.' },
      { heading: 'Cel', body: 'Pierwszy z 50 punktów wygrywa.' },
    ],
  },
  mahjong: {
    title: 'Mahjong (uproszczony)',
    sections: [
      { heading: 'Karty', body: 'Barwy: bambus (b), znak (c), kropka (d). Na starcie 13 kart w ręce.' },
      { heading: 'Tura', body: 'Dobierz jedną kartę z talii albo odrzuć kartę z ręki (gdy masz co odrzucić po dobraniu).' },
      { heading: 'Wygrana', body: 'Ogłoś „Mam!”, gdy masz układ: 4 trójki tej samej rangi (w dowolnych barwach) plus para — uproszczony wzorzec NetPunkt.' },
    ],
  },
  monopoly: {
    title: 'Monopol (mini)',
    sections: [
      { heading: 'Start', body: 'Każdy ma gotówkę i pionek na polu Start. Na turę rzucasz kośćmi i przesuwasz się po planszy.' },
      { heading: 'Pola', body: 'Nieruchomość bez właściciela — możesz kupić. Pole z właścicielem — płacisz czynsz. Podatki i premie Start są automatyczne.' },
      { heading: 'Koniec', body: 'Przegrywasz przy braku gotówki. Ostatni gracz z dodatnim saldem wygrywa.' },
    ],
  },
  pilka: {
    title: 'Piłka — rzuty karne',
    sections: [
      { heading: 'Drużyny', body: 'Miejsca parzyste / nieparzyste = dwie drużyny. Wynik liczony dla par.' },
      { heading: 'Faza', body: 'Strzelec wybiera lewo / środek / prawo. Bramkarz wybiera kierunek obrony — różne kierunki to gol.' },
      { heading: 'Mecz', body: 'Pierwsza drużyna z 5 golami wygrywa serię.' },
    ],
  },
  kosci: {
    title: 'Kości (Farkle)',
    sections: [
      { heading: 'Tura', body: 'Rzucasz 5 kośćmi (do 3 razy). Wynik punktowy z rzutu możesz dodać do puli tury i rzucić ponownie albo zbankować (kończy turę).' },
      { heading: 'Punktacja', body: 'Jedynki = 100, piątki = 50, trójka N = N×100 (trójka asów = 1000). Rzut bez punktów = farkle — tracisz pulę tury.' },
      { heading: 'Cel', body: 'Pierwszy z 10 000 pkt wygrywa mecz.' },
    ],
  },
  tryktrak: {
    title: 'Tryktrak',
    sections: [
      { heading: 'Tor', body: 'Wspólna ścieżka 0–100 pól dla dwóch graczy.' },
      { heading: 'Ruch', body: 'Rzut 2 kośćmi — przesuwasz się o sumę. Przy dublecie (np. 3-3) dodajesz wszystkie cztery kostki.' },
      { heading: 'Cel', body: 'Pierwszy na lub za polem 100 wygrywa.' },
    ],
  },
  planowanie: {
    title: 'Planowanie',
    sections: [
      { heading: 'Surowce', body: 'Start: 1 drewno, 1 złoto, 1 kamień. Na początku każdej tury +1 każdego surowca.' },
      { heading: 'Akcje', body: 'Masz 2 akcje na turę: zbierz +2 wybranego surowca albo buduj (koszt 2 drewno, 1 złoto, 1 kamień) za 3 punkty zwycięstwa.' },
      { heading: 'Cel', body: 'Pierwszy z 20 punktami wygrywa (2–6 graczy).' },
    ],
  },
  duren: {
    title: 'Dureń (durak)',
    sections: [
      { heading: 'Talia', body: '36 kart, po 6 na start. Ostatnia karta talii określa atut.' },
      { heading: 'Atak i obrona', body: 'Atakujący wychodzi kartą. Obrońca bije wyższą tą samą barwą lub atutem. Można dokładać karty tej samej rangi co na stole.' },
      { heading: 'Koniec', body: 'Kto pierwszy pozbędzie się kart — wygrywa. Kto zostanie z kartami, gdy talia się skończy — przegrywa.' },
    ],
  },
  makao: {
    title: 'Makao',
    sections: [
      { heading: 'Start', body: '5 kart na rękę. Na wierzchu stosu widać kartę startową.' },
      { heading: 'Ruch', body: 'Zagraj kartę pasującą kolorem lub rangą. Ósemka jest „dowolną”. Nie możesz zagrać — dobierasz.' },
      { heading: 'Makao', body: 'Przy jednej karcie na swojej turze kliknij „Makao!”, inaczej kara +2 karty. Pierwszy bez kart wygrywa rozdanie.' },
    ],
  },
  kierki: {
    title: 'Kierki (Hearts)',
    sections: [
      { heading: 'Cel', body: 'Unikaj punktów karnych: kier = 1 pkt, pikowa dama = 13 pkt. Przy 100+ pkt wygrywa ten z najmniejszą sumą.' },
      { heading: 'Runda', body: 'Na początku przekazujesz 3 karty (lewo/prawo/przeciw). Obowiązkowe dołożenie koloru. Kierem nie wychodzisz, dopóki nie „pęknie”.' },
      { heading: 'Lewy', body: 'Wygrywa najwyższa karta w kolorze wyjścia, chyba że zagrano atutem — wtedy najwyższy atut.' },
    ],
  },
  kierki_anulowane: {
    title: 'Kierki anulowane',
    sections: [
      { heading: 'Zasady kierków', body: 'Jak w klasycznych kierkach — unikasz kierów i pikowej damy.' },
      { heading: 'Anulowana lewa', body: 'Lewa bez kierów i bez pikowej damy nie przynosi punktów w tej rundzie.' },
      { heading: 'Anulowana runda', body: 'Jeśli każdy gracz wziął co najmniej jedną lewę — punkty rundy nie są zapisywane.' },
    ],
  },
  game358: {
    title: '3-5-8',
    sections: [
      { heading: 'Gracze', body: 'Dokładnie 3 osoby. Talia 52 kart, po 16 na gracza, 4 na talon — pierwsza karta talonu to atut.' },
      { heading: 'Kontrakty', body: 'Po kolei musisz zebrać określoną liczbę lew: 3, 5 lub 8 (zależnie od miejsca). Brak kontraktu to kara, nadwyżka lew też punktuje.' },
      { heading: 'Mecz', body: 'Gra do 11 punktów łącznie na podstawie rozdań.' },
    ],
  },
  piki: {
    title: 'Piki (Spades)',
    sections: [
      { heading: 'Drużyny', body: '4 graczy w parach naprzeciwko siebie. Przed rozdaniem każdy licytuje liczbę lew (0–13).' },
      { heading: 'Atut', body: 'Piki są zawsze atutem. Nie wychodzisz pikem, dopóki piki nie są „otwarte” (ktoś już zbił pika).' },
      { heading: 'Punktacja', body: 'Drużyna zdobywa punkty za trafione lewy względem licytacji. Pierwsza para z 300 pkt wygrywa mecz.' },
    ],
  },
  pan: {
    title: 'Pan',
    sections: [
      { heading: 'Cel', body: '4 graczy, wyznaczony atut. Za każdą wygraną lewę dostajesz 1 punkt karny — wygrywa ten z najmniejszą sumą w całej grze.' },
      { heading: 'Przegrana', body: 'Kto zbierze 50 lub więcej punktów karnych — przegrywa mecz.' },
      { heading: 'Lewy', body: 'Obowiązkowe dołożenie koloru. Wyższa karta w kolorze lub atut bierze lewę.' },
    ],
  },
  bridge: {
    title: 'Brydż (uproszczony)',
    sections: [
      { heading: 'Licytacja', body: 'Kontrakty 1♣–7NT — każdy kolejny musi być wyższy. Trzy pasy po ustaleniu kontraktu kończą licytację.' },
      { heading: 'Pary', body: 'Miejsca 0 z 2 vs 1 z 3 to drużyny. Rozgrywająca para musi wziąć 6 + poziom kontraktu lew.' },
      { heading: 'Lewy', body: 'Obowiązkowe dołożenie koloru. Atut bije kolor — wygrywa najwyższa karta lewy.' },
    ],
  },
  kanasta: {
    title: 'Kanasta (uproszczona)',
    sections: [
      { heading: 'Tura', body: 'Dobierz kartę z talii (104 karty), możesz położyć meld min. 3 tej samej rangi, na koniec odrzuć jedną kartę.' },
      { heading: 'Pary', body: '4 graczy w parach naprzeciwko siebie. Meldy liczą się dla drużyny.' },
      { heading: 'Cel', body: 'Pierwsza drużyna z 1500 pkt (lub gracz bez kart) wygrywa rozdanie w tej wersji NetPunkt.' },
    ],
  },
  remik_gin: {
    title: 'Remik gin',
    sections: [
      { heading: 'Tura', body: 'Dobierz z talii lub ze stosu odrzuceń. Zakończ turę odrzuceniem karty albo knockiem (deadwood ≤10) lub ginem (0 deadwood).' },
      { heading: 'Wartości', body: 'As=1, figury=10. Gin = suma deadwood przeciwnika + 25 bonus.' },
      { heading: 'Mecz', body: 'Gra do 100 punktów łącznie.' },
    ],
  },
  skat: {
    title: 'Skat',
    sections: [
      { heading: 'Gracze', body: '3 osoby, talia 32 kart. Jeden gracz jest deklarującym po licytacji.' },
      { heading: 'Licytacja', body: 'Licytujesz wartość gry (18–50) lub pasujesz. Zwycięzca bierze skat i wybiera atut / tryb gry.' },
      { heading: 'Wynik', body: 'Deklarujący musi zebrać co najmniej 61 punktów kartowych w lewach (wartości jak w skacie).' },
    ],
  },
  quiz: {
    title: 'Quiz',
    sections: [
      { heading: 'Zasady', body: 'Odpowiadasz na pytania wielokrotnego wyboru w limicie czasu.' },
      { heading: 'Punkty', body: 'Każda poprawna odpowiedź daje punkty netpunkt według ustawień administratora.' },
    ],
  },
  memory: {
    title: 'Memory',
    sections: [
      { heading: 'Cel', body: 'Znajdź wszystkie pary kart na planszy.' },
      { heading: 'Ruch', body: 'Odsłaniasz dwie karty — jeśli pasują, zostają odkryte; jeśli nie, zakrywasz i kolej przechodzi dalej.' },
      { heading: 'Wynik', body: 'Im mniej ruchów, tym lepszy wynik i większa nagroda punktowa.' },
    ],
  },
  minesweeper: {
    title: 'Saper',
    sections: [
      { heading: 'Cel', body: 'Oznacz wszystkie miny na planszy 9×9 bez wybuchu.' },
      { heading: 'Liczby', body: 'Odkryte pole pokazuje, ile min dotyka się sąsiednich pól — ułatwia logiczne oznaczanie.' },
      { heading: 'Wygrana', body: 'Wygrana w limicie czasu daje nagrodę punktową.' },
    ],
  },
  snake: {
    title: 'Snake',
    sections: [
      { heading: 'Sterowanie', body: 'Prowadzisz węża po planszy — zbierasz jedzenie i rośniesz.' },
      { heading: 'Przegrana', body: 'Uderzenie w ścianę lub własny ogon kończy grę.' },
      { heading: 'Punkty', body: 'Wynik podzielony przez 5 to przybliżona liczba punktów netpunkt.' },
    ],
  },
  slownoku: {
    title: 'Słówoku',
    sections: [
      { heading: 'Zasada', body: 'Hasło to słowo 5-literowe ze słownika Literaki (Hunspell PL). Zgadujesz w max. 6 próbach. Zielone = litera na miejscu, żółte = litera w słowie gdzie indziej.' },
      { heading: 'Tryb 2-osobowy', body: 'Gracze na przemian wpisują słowo. Kto pierwszy trafi hasło — wygrywa mecz.' },
    ],
  },
  mlynek: {
    title: 'Młynek',
    sections: [
      { heading: 'Fazy', body: 'Najpierw stawiasz 9 pionów na węzłach planszy. Potem przesuwasz się po liniach (przy 3 pionach możesz „latać”).' },
      { heading: 'Młynek', body: '3 piony w linii = zdejmij jeden pion przeciwnika (nie ze środka młynka). Kto ma mniej niż 3 piony — przegrywa.' },
    ],
  },
  go: {
    title: 'Go 9×9',
    sections: [
      { heading: 'Ruch', body: 'Stawiasz kamień na puste przecięcie. Grupy bez libertii (wolnych sąsiadów) są zdejmowane.' },
      { heading: 'Koniec', body: 'Uproszczony koniec: pełna plansza — wygrywa więcej kamieni na planszy.' },
    ],
  },
  sznap66: {
    title: '66 / Sznap',
    sections: [
      { heading: 'Talia', body: '24 karty, atut z talii. As i 10 atutowe liczą się najmocniej.' },
      { heading: 'Punkty', body: 'Bierzesz lewy wartością kart. Małżeństwo król–dama atutu +20. Pierwszy z 66 pkt wygrywa.' },
    ],
  },
  bino: {
    title: 'Bino',
    sections: [
      { heading: 'Karta', body: 'Każdy gracz ma siatkę losowych numerów 1–75.' },
      { heading: 'Losowanie', body: 'Na zmianę prowadzący losuje numer. Kompletna linia (poziom, pion lub skos) = wygrana.' },
    ],
  },
  hex: {
    title: 'Hex',
    sections: [
      { heading: 'Cel', body: 'Czerwony łączy górną i dolną krawędź, niebieski — lewą i prawą.' },
      { heading: 'Ruch', body: 'Na turę stawiasz kamień na wolne pole heksagonalnej siatki.' },
    ],
  },
  mankala: {
    title: 'Mankala',
    sections: [
      { heading: 'Ruch', body: 'Bierzesz kamienie z jednego dołu (0–5) i rozsiewasz po kolei. Twój magazyn to dołek po prawej.' },
      { heading: 'Zasada', body: 'Trafienie w pusty dołek po swojej stronie zabiera także kamienie naprzeciwka. Więcej w magazynie na końcu = wygrana.' },
    ],
  },
  szogi: {
    title: 'Szogi (mini)',
    sections: [
      { heading: 'Figury', body: 'Król w palisadzie 3×3, piony chodzą do przodu (i na boki po promocji w złotym).'},
      { heading: 'Zwycięstwo', body: 'Zbierz króla przeciwnika.' },
    ],
  },
  xiangqi: {
    title: 'Xiangqi (mini)',
    sections: [
      { heading: 'Generał', body: 'Porusza się o jedno pole w pałacu 3×3.' },
      { heading: 'Żołnierze', body: 'Idą do przodu i na boki. Złapanie generała = wygrana.' },
    ],
  },
  wyscigi: {
    title: 'Wyścigi',
    sections: [
      { heading: 'Tor', body: 'Wspólna prosta 40 pól — każdy ma kolor auta na torze.' },
      { heading: 'Ruch', body: 'Rzut 1–6; opcja turbo dodaje +2. Pierwszy na mecie wygrywa (2–4 graczy).' },
    ],
  },
  party_card: {
    title: 'Gra towarzyska',
    sections: [
      { heading: 'NetPunkt', body: 'W tej wersji prowadzicie rozgrywkę na czacie, a wynik punktowy rozlicza silnik gry na serwerze.' },
    ],
  },
};