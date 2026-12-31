import {
  LayoutGrid,
  Mail,
  ShoppingBag,
  Eye,
  CreditCard,
  Users,
  Briefcase,
  Settings,
  Shield,
  FileText,
  Handshake,
  ClipboardList,
  Landmark,
  CalendarCheck,
  Gift,
  BarChart3,
  Target,
  Zap,
  Store,
  RefreshCw,
  BookOpen,
  Building2,
  Crown,
  Flag,
} from 'lucide-react';

/** Grupy menu panelu admina — jedna lista źródłowa dla sidebaru i mapy startowej. */
export const ADMIN_NAV_GROUPS = [
  {
    id: 'start',
    label: 'Start i obsługa',
    items: [
      {
        value: 'overview',
        label: 'Mapa panelu',
        shortLabel: 'Start',
        icon: LayoutGrid,
        keywords: 'start początek menu mapa szukaj',
        description: 'Szybkie przejścia do wszystkich sekcji',
      },
      {
        value: 'messages',
        label: 'Wiadomości i zgłoszenia',
        shortLabel: 'Kontakt',
        icon: Mail,
        keywords: 'kontakt support wiadomości gra zgłoszenia',
        description: 'Wiadomości z formularza kontaktowego i zgłoszenia z gier',
      },
      {
        value: 'orders',
        label: 'Zamówienia nagród',
        icon: ShoppingBag,
        keywords: 'sklep nagrody katalog stripe zamówienia',
        badgeKey: 'pendingShopOrders',
      },
    ],
  },
  {
    id: 'users-money',
    label: 'Użytkownicy i finanse',
    items: [
      {
        value: 'users',
        label: 'Użytkownicy',
        icon: Users,
        keywords: 'konta punkty blokada moderator',
      },
      {
        value: 'advertisers',
        label: 'Reklamodawcy',
        icon: Building2,
        keywords: 'reklamodawca kampanie budżet',
      },
      {
        value: 'payments',
        label: 'Wypłaty netPunktów',
        icon: CreditCard,
        keywords: 'wypłata paypal przelew oczekujące',
        badgeKey: 'pendingFulfillment',
      },
      {
        value: 'payouts',
        label: 'Harmonogram wypłat',
        icon: CalendarCheck,
        keywords: 'harmonogram payout schedule',
      },
      {
        value: 'transactions',
        label: 'Historia transakcji',
        icon: ClipboardList,
        keywords: 'historia punkty ledger',
      },
      {
        value: 'economy-kpi',
        label: 'KPI ekonomii',
        icon: BarChart3,
        keywords: 'ekonomia zobowiązanie cashback liability kpi',
      },
      {
        value: 'invoices',
        label: 'Faktury',
        icon: FileText,
        keywords: 'faktura vat billing',
      },
      {
        value: 'subscriptions',
        label: 'Subskrypcje',
        icon: Crown,
        keywords: 'subskrypcja premium plan',
      },
      {
        value: 'fraud',
        label: 'Antyfraud',
        icon: Shield,
        keywords: 'oszustwo fraud score',
      },
    ],
  },
  {
    id: 'partners',
    label: 'Partnerzy i sklep',
    items: [
      {
        value: 'affiliate-sync-hub',
        label: 'Synchronizacja sieci',
        shortLabel: 'Sync sieci',
        icon: RefreshCw,
        keywords: 'admitad mylead tradedoubler awin webepartners.pl webepartners webpartners cashback import synchronizacja',
        description: 'Jedno miejsce: cashback, sklep partnerski, klucze API sieci afiliacyjnych',
      },
      {
        value: 'settings',
        label: 'Ustawienia strony',
        shortLabel: 'Ustawienia',
        icon: Settings,
        keywords: 'systempartnerski comperia tradedoubler sp cl td sekcje landing stripe punkty',
        description: 'netPunktów, sekcje strony, SP/CL/TD, sklep afiliacyjny, płatności',
      },
      {
        value: 'partners',
        label: 'Programy partnerskie',
        icon: Handshake,
        keywords: 'postback cpl cpa reguły punktów sieci',
      },
      {
        value: 'financial-rules',
        label: 'Reguły CF (kwoty)',
        icon: Landmark,
        keywords: 'centrum finansowe punkty od kwoty',
      },
      {
        value: 'affiliate',
        label: 'Afiliacja — sklep',
        icon: ShoppingBag,
        keywords: 'aliexpress allegro admitad mylead import oferty',
      },
      {
        value: 'cashback-engine',
        label: 'Cashback i kupony',
        icon: Store,
        keywords: 'cashback kupon sklep tradedoubler admitad',
      },
      {
        value: 'shop',
        label: 'Sklep nagród (admin)',
        icon: Gift,
        keywords: 'nagrody produkty katalog',
      },
      {
        value: 'offerwall',
        label: 'Offerwall',
        icon: Zap,
        keywords: 'offerwall sieci zadania',
      },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing i reklamy',
    items: [
      {
        value: 'ads',
        label: 'Reklamy PTV/PTR',
        icon: Eye,
        keywords: 'ptc ptv ptr kampania',
      },
      {
        value: 'emails',
        label: 'Kampanie e-mail',
        icon: Mail,
        keywords: 'newsletter mailing kampania szablon templates',
      },
      {
        value: 'templates',
        label: 'Szablony e-mail',
        icon: FileText,
        keywords: 'szablon email html kampania newsletter powitalny welcome',
      },
    ],
  },
  {
    id: 'games',
    label: 'Gry i konkursy',
    items: [
      {
        value: 'contests',
        label: 'Konkursy',
        icon: Target,
        keywords: 'konkurs nagroda',
      },
      {
        value: 'sponsored-tournaments',
        label: 'Turnieje sponsorowane',
        icon: Flag,
        keywords: 'turniej sponsor',
      },
      {
        value: 'game-analytics',
        label: 'Analityka gier',
        icon: BarChart3,
        keywords: 'multiplayer statystyki',
      },
      {
        value: 'wheel',
        label: 'Koło fortuny',
        icon: Gift,
        keywords: 'koło fortuna losowanie',
      },
      {
        value: 'daily-bonus',
        label: 'Codzienny bonus',
        icon: CalendarCheck,
        keywords: 'streak dzienny login',
      },
    ],
  },
  {
    id: 'org',
    label: 'Organizacja',
    items: [
      {
        value: 'recruitment',
        label: 'Rekrutacja',
        icon: Briefcase,
        keywords: 'praca oferty pracownik',
      },
      {
        value: 'guides',
        label: 'Poradniki admina',
        icon: BookOpen,
        keywords: 'dokumentacja pomoc instrukcja',
      },
      {
        value: 'legal-docs',
        label: 'Regulamin i zasady',
        shortLabel: 'Prawne',
        icon: FileText,
        keywords: 'regulamin polityka prywatność zasady gier rodo',
        description: 'Polityka prywatności, regulamin, zasady gier (HTML / JSON)',
      },
    ],
  },
];

export const ADMIN_NAV_FLAT = ADMIN_NAV_GROUPS.flatMap((g) =>
  g.items.map((item) => ({ ...item, groupId: g.id, groupLabel: g.label })),
);

export function findAdminNavItem(value) {
  return ADMIN_NAV_FLAT.find((item) => item.value === value) ?? null;
}

/** Filtr po etykiecie, opisie i słowach kluczowych (bez polskiej normalizacji). */
export function filterAdminNavGroups(groups, query) {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const blob = [
          item.label,
          item.shortLabel,
          item.description,
          item.keywords,
          group.label,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return blob.includes(q);
      }),
    }))
    .filter((g) => g.items.length > 0);
}