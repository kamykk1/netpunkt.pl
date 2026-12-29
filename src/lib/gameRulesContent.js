/**
 * Zasady gier netPunkt — opisy i instrukcje zgodne z silnikami na serwerze.
 * Pole `summary` to krótki opis marketingowy; `sections` to przejrzysta instrukcja krok po kroku.
 */
export const GAME_RULES = {
  pasjans: {
    title: 'Pasjans (Klondike)',
    summary: 'Klasyczny pasjans solitaire: ułóż 52 karty na czterech stosach (A→K), poruszając się po kolumnach na przemian czerwone i czarne.',
    sections: [
      { heading: 'Cel gry', body: 'Przenieś wszystkie karty na cztery stosy według barw (kier, karo, trefl, pik), rosnąco od asa do króla.' },
      { heading: 'Układ', body: 'Siedem kolumn — w każdej widać tylko wierzchnie karty (zakryte pod spodem). Reszta talii leży w stosie. Dobierasz po jednej karcie na odpad.' },
      { heading: 'Ruchy na kolumnach', body: 'Możesz położyć kartę na przeciwnym kolorze i o jeden stopień niższą. Puste miejsce przyjmuje tylko króla.' },
      { heading: 'Nagroda netPunkt', body: 'Wygrana w solo kończy się naliczeniem netPunkt — im mniej ruchów, tym wyższa premia (w granicach ustawień serwera).' },
    ],
  },
  pasjans_wyscigowy: {
    title: 'Pasjans wyścigowy',
    summary: 'Wieloosobowy wyścig w układaniu pasjansa — każdy ma oddzielną talię, bez czekania na kolejkę przeciwnika.',
    sections: [
      { heading: 'Zasada wyścigu', body: '2–4 graczy w jednym pokoju. Po starcie każdy otrzymuje pełne rozdanie Klondike. Gramy równolegle — nie ma „nie twojej tury”.' },
      { heading: 'Pasek postępu', body: 'Liczba kart na stosach (0–52) jest widoczna u wszystkich. Śledź, ile brakuje rywalom do mety.' },
      { heading: 'Dozwolone akcje', body: 'Dobierz z talii, przenieś kartę z odpadu lub wierzchu kolumny na stos albo na inną kolumnę (jak w pasjansie solo).' },
      { heading: 'Zwycięstwo', body: 'Pierwszy gracz, który ułoży wszystkie cztery stosy (52 karty), wygrywa mecz i rozliczenie netPunkt (stawka) lub ELO w pokoju.' },
    ],
  },
  literaki: {
    title: 'Literaki',
    summary: 'Polski odpowiednik Scrabble na planszy 15×15 — buduj słowa z liter i zbieraj premie na polach.',
    sections: [
      { heading: 'Cel', body: 'Ułóż na planszy 15×15 jak najwięcej słów z otrzymanych liter. Wygrywa gracz z większą sumą punktów po zakończeniu partii.' },
      { heading: 'Twój ruch', body: 'Wyłóż słowo w jednym rzędzie lub kolumnie, wymień litery (gdy w puli zostaje co najmniej 7) albo spasuj. Pierwsze słowo musi przechodzić przez środek planszy.' },
      { heading: 'Słownik i punkty', body: 'Dozwolone są tylko słowa ze słownika PL (z odmianami). Litery mają wartości jak na płytkach; premie ×2/×3 na polach planszy. Na końcu odejmujesz niewykorzystane litery.' },
    ],
  },
  chess: {
    title: 'Szachy',
    summary: 'Królewska gra strategiczna 1v1 — zamatuj króla przeciwnika przy pełnych zasadach ruchu figur na serwerze.',
    sections: [
      { heading: 'Cel', body: 'Zamatuj króla przeciwnika. Remis przy pacie, powtórzeniu pozycji, zasadzie 50 ruchów lub braku materiału do mata.' },
      { heading: 'Ruchy', body: 'Obowiązuje klasyczna zasada ruchu figur, roszada, bicie w przelocie i promocja piona. Szach trzeba parować (nie można zostawić króla pod szachem).' },
      { heading: 'netPunkt', body: 'Czas na ruch może być limitowany zegarem w pokoju. Po zakończeniu partii rozliczana jest stawka punktów / ELO w trybie rankingowym.' },
    ],
  },
  checkers: {
    title: 'Warcaby',
    summary: 'Warcaby — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Plansza', body: '8×8, po 12 pionków. Ruszasz się po przekątnych ciemnych pól tylko do przodu (pionki); damka chodzi w każdą przekątną.' },
      { heading: 'Bicia', body: 'Przeskok przez pionek przeciwnika jest obowiązkowy, jeśli jest możliwy — także seria bić w jednym ruchu.' },
      { heading: 'Zwycięstwo', body: 'Wygrywasz, gdy zbijesz wszystkie pionki przeciwnika lub zablokujesz mu legalny ruch.' },
    ],
  },
  domino: {
    title: 'Domino',
    summary: 'Domino — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Zestaw', body: 'Double-six (28 płytek). Każdy gracz ma 7 płytek na start rozdania.' },
      { heading: 'Gra', body: 'Dokładasz płytkę pasującą do końca łańcucha (ta sama liczba oczek). Brak ruchu — dobierasz z talii lub spasujesz, gdy talia pusta.' },
      { heading: 'Mecz', body: 'Po rozdaniu zwycięzca dostaje sumę oczek płytek przeciwnika. Gra toczy się do 100 punktów.' },
    ],
  },
  tysiac: {
    title: 'Tysiąc',
    summary: 'Tysiąc — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Skład', body: '3 graczy, 24 karty. Po 7 kart na rękę, 3 w kicie; odkryta karta kita wyznacza atut.' },
      { heading: 'Licytacja', body: 'Licytujesz od 100 pkt w górę (co 10) lub pasujesz. Wygrywający licytację bierze kit, wyrzuca 3 karty i musi zdobyć zadeklarowane punkty z lew.' },
      { heading: 'Lewy', body: 'Obowiązkowe dołożenie koloru. As=11, 10=10, król=4, dama=3, walet=2, dziewiątka=0. Pierwszy z 1000 pkt wygrywa mecz.' },
    ],
  },
  battleship: {
    title: 'Okręty',
    summary: 'Okręty — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Przygotowanie', body: 'Każdy ukrywa flotę (statki o różnej długości) na własnej planszy 10×10.' },
      { heading: 'Strzały', body: 'Na zmianę podajesz współrzędne — trafienie pozwala strzelić ponownie. Pudło przekazuje turę przeciwnikowi.' },
      { heading: 'Cel', body: 'Pierwszy, kto zatopi wszystkie statki przeciwnika, wygrywa.' },
    ],
  },
  tictactoe: {
    title: 'Kółko i krzyżyk',
    summary: 'Kółko i krzyżyk — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: 'Ułóż trzy swoje symbole w linii (poziom, pion lub przekątna) na planszy 3×3.' },
      { heading: 'Remis', body: 'Gdy wszystkie pola są zajęte i nikt nie ma trójki — remis.' },
    ],
  },
  connect4: {
    title: 'Cztery w rzędzie',
    summary: 'Cztery w rzędzie — zasady zgodne z silnikiem netPunkt.',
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
    summary: 'Chińczyk — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: 'Pierwszy wprowadź wszystkie 4 pionki do domu mety (środek planszy).' },
      { heading: 'Ruch', body: 'Rzut kością — wypadasz 6, by wyjść na start. Bicie: wchodzisz na pole przeciwnika i odsyłasz jego pionek na bazę.' },
      { heading: 'Meta', body: 'Pionki wchodzą do kolorowej ścieżki mety dokładnymi rzutami; wejście wymaga trafnego oczka.' },
    ],
  },
  gomoku: {
    title: 'Gomoku',
    summary: 'Gomoku — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: 'Pięć swoich kamieni w jednej linii na planszy 15×15 (bez przekątnych ograniczeń — dowolny kierunek).' },
      { heading: 'Zasady', body: 'Gracze na przemian stawiają kamień. Pierwszy z piątką wygrywa; brak miejsc — remis.' },
    ],
  },
  reversi: {
    title: 'Reversi (Othello)',
    summary: 'Reversi (Othello) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: 'Na koniec gry miej więcej dysków swojego koloru niż przeciwnik.' },
      { heading: 'Ruch', body: 'Stawiasz dysk tak, aby linia Twoich dysków zamknęła przeciwnikowe — wtedy są odwracane na Twój kolor.' },
      { heading: 'Koniec', body: 'Gdy nikt nie może wykonać legalnego ruchu, liczone są dyski — więcej wygrywa.' },
    ],
  },
  kalambury: {
    title: 'Kalambury',
    summary: 'Kalambury — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Gracze', body: 'Minimum 3 osoby. Jeden gracz jest prezenterem i widzi hasło na ekranie.' },
      { heading: 'Opisywanie', body: 'Prezenter opisuje hasło na czacie — bez użycia tego słowa i bez zbyt oczywistych homonimów.' },
      { heading: 'Punkty', body: 'Poprawne zgadnięcie (+ Zgadnij) = 1 punkt. Wygrywa pierwszy z 12 pkt. Prezenter może wylosować nowe hasło lub przekazać kolejkę.' },
    ],
  },
  baska: {
    title: 'Baśka',
    summary: 'Baśka — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Runda', body: '3–8 graczy. Prowadzący widzi hasło i podaje jedno słowo podpowiedzi (bez spacji).' },
      { heading: 'Zgadywanie', body: 'Pozostali wpisują hasło. Kto pierwszy trafi — dostaje punkt.' },
      { heading: 'Mecz', body: 'Gra do 10 punktów.' },
    ],
  },
  kulki: {
    title: 'Kulki',
    summary: 'Kulki — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Tura', body: 'Ustaw moc (1–10) i tor (1–8). Wyższa moc i tor bliżej środka zwiększają szansę trafienia.' },
      { heading: 'Punkty', body: 'Trafienie daje punkty zależne od mocy (bonus za tor środkowy). Pudło — 0 i kolej gracza.' },
      { heading: 'Cel', body: 'Pierwszy z 50 punktów wygrywa.' },
    ],
  },
  kulki_solo: {
    title: 'Kulki (solo)',
    summary: 'Ten sam model strzału co w multiplayerze, bez przeciwników — serwer liczy trafienia.',
    sections: [
      { heading: 'Strzał', body: 'Moc 1–10, tor 1–8. Szansa trafienia i punkty jak w grze wieloosobowej.' },
      { heading: 'Cel', body: 'Zdobądź 50 punktów w jednej sesji.' },
      { heading: 'Nagroda', body: 'Po osiągnięciu celu serwer nalicza netPunktów (typ kulki_solo w historii).' },
    ],
  },
  mahjong: {
    title: 'Mahjong (uproszczony)',
    summary: 'Mahjong (uproszczony) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Karty', body: 'Barwy: bambus (b), znak (c), kropka (d). Na starcie 13 kart w ręce.' },
      { heading: 'Tura', body: 'Dobierz jedną kartę z talii albo odrzuć kartę z ręki (gdy masz co odrzucić po dobraniu).' },
      { heading: 'Wygrana', body: 'Ogłoś „Mam!”, gdy masz układ: 4 trójki tej samej rangi (w dowolnych barwach) plus para — uproszczony wzorzec netPunkt.' },
    ],
  },
  monopoly: {
    title: 'Monopol (mini)',
    summary: 'Monopol (mini) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Start', body: 'Każdy ma gotówkę i pionek na polu Start. Na turę rzucasz kośćmi i przesuwasz się po planszy.' },
      { heading: 'Pola', body: 'Nieruchomość bez właściciela — możesz kupić. Pole z właścicielem — płacisz czynsz. Podatki i premie Start są automatyczne.' },
      { heading: 'Koniec', body: 'Przegrywasz przy braku gotówki. Ostatni gracz z dodatnim saldem wygrywa.' },
    ],
  },
  pilka: {
    title: 'Piłka — rzuty karne',
    summary: 'Piłka — rzuty karne — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Drużyny', body: 'Miejsca parzyste / nieparzyste = dwie drużyny. Wynik liczony dla par.' },
      { heading: 'Faza', body: 'Strzelec wybiera lewo / środek / prawo. Bramkarz wybiera kierunek obrony — różne kierunki to gol.' },
      { heading: 'Mecz', body: 'Pierwsza drużyna z 5 golami wygrywa serię.' },
    ],
  },
  kosci: {
    title: 'Kości (Farkle)',
    summary: 'Kości (Farkle) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Tura', body: 'Rzucasz 5 kośćmi (do 3 razy). Wynik punktowy z rzutu możesz dodać do puli tury i rzucić ponownie albo zbankować (kończy turę).' },
      { heading: 'Punktacja', body: 'Jedynki = 100, piątki = 50, trójka N = N×100 (trójka asów = 1000). Rzut bez punktów = farkle — tracisz pulę tury.' },
      { heading: 'Cel', body: 'Pierwszy z 10 000 pkt wygrywa mecz.' },
    ],
  },
  tryktrak: {
    title: 'Tryktrak',
    summary: 'Tryktrak — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Tor', body: 'Wspólna ścieżka 0–100 pól dla dwóch graczy.' },
      { heading: 'Ruch', body: 'Rzut 2 kośćmi — przesuwasz się o sumę. Przy dublecie (np. 3-3) dodajesz wszystkie cztery kostki.' },
      { heading: 'Cel', body: 'Pierwszy na lub za polem 100 wygrywa.' },
    ],
  },
  planowanie: {
    title: 'Planowanie',
    summary: 'Planowanie — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Surowce', body: 'Start: 1 drewno, 1 złoto, 1 kamień. Na początku każdej tury +1 każdego surowca.' },
      { heading: 'Akcje', body: 'Masz 2 akcje na turę: zbierz +2 wybranego surowca albo buduj (koszt 2 drewno, 1 złoto, 1 kamień) za 3 punkty zwycięstwa.' },
      { heading: 'Cel', body: 'Pierwszy z 20 punktami wygrywa (2–6 graczy).' },
    ],
  },
  duren: {
    title: 'Dureń (durak)',
    summary: 'Dureń (durak) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Talia', body: '36 kart, po 6 na start. Ostatnia karta talii określa atut.' },
      { heading: 'Atak i obrona', body: 'Atakujący wychodzi kartą. Obrońca bije wyższą tą samą barwą lub atutem. Można dokładać karty tej samej rangi co na stole.' },
      { heading: 'Koniec', body: 'Kto pierwszy pozbędzie się kart — wygrywa. Kto zostanie z kartami, gdy talia się skończy — przegrywa.' },
    ],
  },
  makao: {
    title: 'Makao',
    summary: 'Makao — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Start', body: '5 kart na rękę. Na wierzchu stosu widać kartę startową.' },
      { heading: 'Ruch', body: 'Zagraj kartę pasującą kolorem lub rangą. Ósemka jest „dowolną”. Nie możesz zagrać — dobierasz.' },
      { heading: 'Makao', body: 'Przy jednej karcie na swojej turze kliknij „Makao!”, inaczej kara +2 karty. Pierwszy bez kart wygrywa rozdanie.' },
    ],
  },
  kierki: {
    title: 'Kierki (Hearts)',
    summary: 'Kierki (Hearts) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: 'Unikaj punktów karnych: kier = 1 pkt, pikowa dama = 13 pkt. Przy 100+ pkt wygrywa ten z najmniejszą sumą.' },
      { heading: 'Runda', body: 'Na początku przekazujesz 3 karty (lewo/prawo/przeciw). Obowiązkowe dołożenie koloru. Kierem nie wychodzisz, dopóki nie „pęknie”.' },
      { heading: 'Lewy', body: 'Wygrywa najwyższa karta w kolorze wyjścia, chyba że zagrano atutem — wtedy najwyższy atut.' },
    ],
  },
  kierki_anulowane: {
    title: 'Kierki anulowane',
    summary: 'Kierki anulowane — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Zasady kierków', body: 'Jak w klasycznych kierkach — unikasz kierów i pikowej damy.' },
      { heading: 'Anulowana lewa', body: 'Lewa bez kierów i bez pikowej damy nie przynosi punktów w tej rundzie.' },
      { heading: 'Anulowana runda', body: 'Jeśli każdy gracz wziął co najmniej jedną lewę — punkty rundy nie są zapisywane.' },
    ],
  },
  game358: {
    title: '3-5-8',
    summary: '3-5-8 — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Gracze', body: 'Dokładnie 3 osoby. Talia 52 kart, po 16 na gracza, 4 na talon — pierwsza karta talonu to atut.' },
      { heading: 'Kontrakty', body: 'Po kolei musisz zebrać określoną liczbę lew: 3, 5 lub 8 (zależnie od miejsca). Brak kontraktu to kara, nadwyżka lew też punktuje.' },
      { heading: 'Mecz', body: 'Gra do 11 punktów łącznie na podstawie rozdań.' },
    ],
  },
  piki: {
    title: 'Piki (Spades)',
    summary: 'Piki (Spades) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Drużyny', body: '4 graczy w parach naprzeciwko siebie. Przed rozdaniem każdy licytuje liczbę lew (0–13).' },
      { heading: 'Atut', body: 'Piki są zawsze atutem. Nie wychodzisz pikem, dopóki piki nie są „otwarte” (ktoś już zbił pika).' },
      { heading: 'Punktacja', body: 'Drużyna zdobywa punkty za trafione lewy względem licytacji. Pierwsza para z 300 pkt wygrywa mecz.' },
    ],
  },
  pan: {
    title: 'Pan',
    summary: 'Pan — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: '4 graczy, wyznaczony atut. Za każdą wygraną lewę dostajesz 1 punkt karny — wygrywa ten z najmniejszą sumą w całej grze.' },
      { heading: 'Przegrana', body: 'Kto zbierze 50 lub więcej punktów karnych — przegrywa mecz.' },
      { heading: 'Lewy', body: 'Obowiązkowe dołożenie koloru. Wyższa karta w kolorze lub atut bierze lewę.' },
    ],
  },
  bridge: {
    title: 'Brydż (uproszczony)',
    summary: 'Brydż (uproszczony) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Licytacja', body: 'Kontrakty 1♣–7NT — każdy kolejny musi być wyższy. Trzy pasy po ustaleniu kontraktu kończą licytację.' },
      { heading: 'Pary', body: 'Miejsca 0 z 2 vs 1 z 3 to drużyny. Rozgrywająca para musi wziąć 6 + poziom kontraktu lew.' },
      { heading: 'Lewy', body: 'Obowiązkowe dołożenie koloru. Atut bije kolor — wygrywa najwyższa karta lewy.' },
    ],
  },
  kanasta: {
    title: 'Kanasta (uproszczona)',
    summary: 'Kanasta (uproszczona) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Tura', body: 'Dobierz kartę z talii (104 karty), możesz położyć meld min. 3 tej samej rangi, na koniec odrzuć jedną kartę.' },
      { heading: 'Pary', body: '4 graczy w parach naprzeciwko siebie. Meldy liczą się dla drużyny.' },
      { heading: 'Cel', body: 'Pierwsza drużyna z 1500 pkt (lub gracz bez kart) wygrywa rozdanie w tej wersji netPunkt.' },
    ],
  },
  remik_gin: {
    title: 'Remik gin',
    summary: 'Remik gin — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Tura', body: 'Dobierz z talii lub ze stosu odrzuceń. Zakończ turę odrzuceniem karty albo knockiem (deadwood ≤10) lub ginem (0 deadwood).' },
      { heading: 'Wartości', body: 'As=1, figury=10. Gin = suma deadwood przeciwnika + 25 bonus.' },
      { heading: 'Mecz', body: 'Gra do 100 punktów łącznie.' },
    ],
  },
  skat: {
    title: 'Skat',
    summary: 'Skat — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Gracze', body: '3 osoby, talia 32 kart. Jeden gracz jest deklarującym po licytacji.' },
      { heading: 'Licytacja', body: 'Licytujesz wartość gry (18–50) lub pasujesz. Zwycięzca bierze skat i wybiera atut / tryb gry.' },
      { heading: 'Wynik', body: 'Deklarujący musi zebrać co najmniej 61 punktów kartowych w lewach (wartości jak w skacie).' },
    ],
  },
  quiz: {
    title: 'Quiz',
    summary: 'Quiz — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Zasady', body: 'Odpowiadasz na pytania wielokrotnego wyboru w limicie czasu.' },
      { heading: 'Nagroda netPunkt', body: 'Każda poprawna odpowiedź może dać netPunkt na konto według ustawień administratora.' },
    ],
  },
  memory: {
    title: 'Memory',
    summary: 'Memory — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: 'Znajdź wszystkie pary kart na planszy.' },
      { heading: 'Ruch', body: 'Odsłaniasz dwie karty — jeśli pasują, zostają odkryte; jeśli nie, zakrywasz i kolej przechodzi dalej.' },
      { heading: 'Wynik', body: 'Im mniej ruchów, tym lepszy wynik i większa nagroda punktowa.' },
    ],
  },
  minesweeper: {
    title: 'Saper',
    summary: 'Saper — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: 'Oznacz wszystkie miny na planszy 9×9 bez wybuchu.' },
      { heading: 'Liczby', body: 'Odkryte pole pokazuje, ile min dotyka się sąsiednich pól — ułatwia logiczne oznaczanie.' },
      { heading: 'Wygrana', body: 'Wygrana w limicie czasu daje nagrodę punktową.' },
    ],
  },
  snake: {
    title: 'Snake',
    summary: 'Snake — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Sterowanie', body: 'Prowadzisz węża po planszy — zbierasz jedzenie i rośniesz.' },
      { heading: 'Przegrana', body: 'Uderzenie w ścianę lub własny ogon kończy grę.' },
      { heading: 'Nagroda netPunkt', body: 'Wynik podzielony przez 5 to przybliżona liczba netPunkt na konto.' },
    ],
  },
  slownoku: {
    title: 'Słówoku',
    summary: 'Słówoku — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Zasada', body: 'Hasło to słowo 5-literowe ze słownika Literaki (Hunspell PL). Zgadujesz w max. 6 próbach. Zielone = litera na miejscu, żółte = litera w słowie gdzie indziej.' },
      { heading: 'Tryb 2-osobowy', body: 'Gracze na przemian wpisują słowo. Kto pierwszy trafi hasło — wygrywa mecz.' },
    ],
  },
  mlynek: {
    title: 'Młynek',
    summary: 'Młynek — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Fazy', body: 'Najpierw stawiasz 9 pionów na węzłach planszy. Potem przesuwasz się po liniach (przy 3 pionach możesz „latać”).' },
      { heading: 'Młynek', body: '3 piony w linii = zdejmij jeden pion przeciwnika (nie ze środka młynka). Kto ma mniej niż 3 piony — przegrywa.' },
    ],
  },
  go: {
    title: 'Go 9×9',
    summary: 'Go 9×9 — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Ruch', body: 'Stawiasz kamień na puste przecięcie. Grupy bez libertii (wolnych sąsiadów) są zdejmowane.' },
      { heading: 'Koniec', body: 'Uproszczony koniec: pełna plansza — wygrywa więcej kamieni na planszy.' },
    ],
  },
  sznap66: {
    title: '66 / Sznap',
    summary: '66 / Sznap — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Talia', body: '24 karty, atut z talii. As i 10 atutowe liczą się najmocniej.' },
      { heading: 'Punkty', body: 'Bierzesz lewy wartością kart. Małżeństwo król–dama atutu +20. Pierwszy z 66 pkt wygrywa.' },
    ],
  },
  bino: {
    title: 'Bino',
    summary: 'Bino — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Karta', body: 'Każdy gracz ma siatkę losowych numerów 1–75.' },
      { heading: 'Losowanie', body: 'Na zmianę prowadzący losuje numer. Kompletna linia (poziom, pion lub skos) = wygrana.' },
    ],
  },
  hex: {
    title: 'Hex',
    summary: 'Hex — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Cel', body: 'Czerwony łączy górną i dolną krawędź, niebieski — lewą i prawą.' },
      { heading: 'Ruch', body: 'Na turę stawiasz kamień na wolne pole heksagonalnej siatki.' },
    ],
  },
  mankala: {
    title: 'Mankala',
    summary: 'Mankala — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Ruch', body: 'Bierzesz kamienie z jednego dołu (0–5) i rozsiewasz po kolei. Twój magazyn to dołek po prawej.' },
      { heading: 'Zasada', body: 'Trafienie w pusty dołek po swojej stronie zabiera także kamienie naprzeciwka. Więcej w magazynie na końcu = wygrana.' },
    ],
  },
  szogi: {
    title: 'Szogi (mini)',
    summary: 'Szogi (mini) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Figury', body: 'Król w palisadzie 3×3, piony chodzą do przodu (i na boki po promocji w złotym).'},
      { heading: 'Zwycięstwo', body: 'Zbierz króla przeciwnika.' },
    ],
  },
  xiangqi: {
    title: 'Xiangqi (mini)',
    summary: 'Xiangqi (mini) — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Generał', body: 'Porusza się o jedno pole w pałacu 3×3.' },
      { heading: 'Żołnierze', body: 'Idą do przodu i na boki. Złapanie generała = wygrana.' },
    ],
  },
  wyscigi: {
    title: 'Wyścigi',
    summary: 'Wyścigi — zasady zgodne z silnikiem netPunkt.',
    sections: [
      { heading: 'Tor', body: 'Wspólna prosta 40 pól — każdy ma kolor auta na torze.' },
      { heading: 'Ruch', body: 'Rzut 1–6; opcja turbo dodaje +2. Pierwszy na mecie wygrywa (2–4 graczy).' },
    ],
  },
  scratch: {
    title: 'Zdrapka',
    summary: 'Losowa zdrapka punktowa — odkryj pola i sprawdź, czy trafiłeś nagrodę wg szans w ustawieniach.',
    sections: [
      { heading: 'Jak grać', body: 'Odsłaniasz ukryte pola na karcie zdrapki w ramach dziennego limitu.' },
      { heading: 'Nagroda', body: 'Wygrywające kombinacje naliczają punkty automatycznie na konto.' },
    ],
  },
  wheel: {
    title: 'Koło fortuny',
    summary: 'Jedno zakręcenie dziennie kołem z sektorami punktowymi — wynik zależy od ustawień administratora.',
    sections: [
      { heading: 'Zakład', body: 'Kręcisz kołem raz na okres odnowienia (np. dobę).' },
      { heading: 'Wypłata', body: 'Wskazany sektor dodaje punkty na saldo bez dodatkowych kroków.' },
    ],
  },
  party_card: {
    title: 'Gra towarzyska',
    summary: 'Ogólne zasady gier towarzyskich z czatem na serwerze netPunkt.',
    sections: [
      { heading: 'netPunkt', body: 'W tej wersji prowadzicie rozgrywkę na czacie, a wynik punktowy rozlicza silnik gry na serwerze.' },
    ],
  },
};

// Rozszerz skróty „zasady zgodne z silnikiem” o treść sekcji zasad.
const _GENERIC_SUMMARY_MARK = 'zasady zgodne z silnikiem netPunkt';
for (const rules of Object.values(GAME_RULES)) {
  if (
    rules.summary?.includes(_GENERIC_SUMMARY_MARK)
    && Array.isArray(rules.sections)
    && rules.sections.length
  ) {
    rules.summary = rules.sections
      .slice(0, 2)
      .map((s) => s.body)
      .join(' ');
  }
}

function mergeRuleEntry(base, override) {
  if (!override || typeof override !== 'object') return base;
  const sections = Array.isArray(override.sections) ? override.sections : base.sections;
  return {
    ...base,
    title: override.title || base.title,
    summary: override.summary ?? base.summary,
    sections: sections?.length ? sections : base.sections,
  };
}

/** Dopisuje skrócony opis z katalogu; overrides z admina (legal_game_rules_json). */
export function resolveGameRules(gameKey, catalogDesc = '', overridesMap = null) {
  const base = GAME_RULES[gameKey] || GAME_RULES.party_card;
  if (!base) return null;
  const over = overridesMap?.[gameKey];
  const rules = mergeRuleEntry(base, over);
  return {
    ...rules,
    summary: rules.summary || catalogDesc || rules.sections?.[0]?.body || '',
  };
}

/** Wszystkie gry z nadpisaniami admina. */
export function resolveAllGameRules(overridesMap = null) {
  const keys = Object.keys(GAME_RULES);
  const out = {};
  for (const key of keys) {
    out[key] = resolveGameRules(key, '', overridesMap);
  }
  return out;
}