/**
 * Znaczniki (placeholdery) w szablonach e-mail — w treści wpisuj dokładnie np. {{login}}.
 * Backend podmienia je w momencie wysyłki (zależnie od typu szablonu).
 */

export const EMAIL_COMMON_PLACEHOLDERS = [
  { tag: '{{site_url}}', label: 'Adres strony (https://netpunkt.pl)' },
  { tag: '{{full_name}}', label: 'Imię i nazwisko / nazwa wyświetlana' },
  { tag: '{{first_name}}', label: 'Imię' },
  { tag: '{{last_name}}', label: 'Nazwisko' },
  { tag: '{{login}}', label: 'Login (nick)' },
  { tag: '{{email}}', label: 'Adres e-mail konta' },
  { tag: '{{referral_code}}', label: 'Kod polecający użytkownika' },
  { tag: '{{points_balance}}', label: 'Aktualne saldo netPunktów' },
  { tag: '{{membership_level}}', label: 'Aktualny poziom członkostwa (liczba 1–5)' },
  { tag: '{{membership_name}}', label: 'Nazwa poziomu (Bronze, Silver, …)' },
];

/** Dodatkowe znaczniki per typ szablonu (oprócz wspólnych). */
export const EMAIL_TEMPLATE_EXTRA_PLACEHOLDERS = {
  welcome: [
    { tag: '{{bonus_points}}', label: 'netPunkt powitalne' },
  ],
  welcome_advertiser: [
    { tag: '{{company_name}}', label: 'Nazwa firmy reklamodawcy' },
  ],
  withdrawal_pending: [
    { tag: '{{amount}}', label: 'Kwota wypłaty' },
    { tag: '{{method}}', label: 'Metoda wypłaty (np. przelew)' },
  ],
  withdrawal_completed: [
    { tag: '{{amount}}', label: 'Kwota wypłaty' },
    { tag: '{{method}}', label: 'Metoda wypłaty' },
    { tag: '{{date}}', label: 'Data realizacji' },
  ],
  password_reset: [
    { tag: '{{reset_link}}', label: 'Link do ustawienia nowego hasła' },
  ],
  referral_bonus: [
    { tag: '{{bonus_amount}}', label: 'Kwota bonusu za polecenie' },
    { tag: '{{referred_user}}', label: 'Osoba polecona (login lub e-mail)' },
  ],
  level_up: [
    { tag: '{{new_level}}', label: 'Nowy poziom członkostwa' },
    { tag: '{{previous_level}}', label: 'Poprzedni poziom członkostwa' },
    { tag: '{{benefits}}', label: 'Skrót korzyści po awansie' },
  ],
  shop_weekly_digest: [
    { tag: '{{digest_title}}', label: 'Tytuł digestu' },
    { tag: '{{digest_message}}', label: 'Krótki opis tygodnia' },
    { tag: '{{product_list}}', label: 'Lista produktów (HTML)' },
    { tag: '{{product_names}}', label: 'Nazwy produktów (tekst, max 5)' },
    { tag: '{{shop_url}}', label: 'Link do /Shop' },
    { tag: '{{cta_block}}', label: 'Przycisk CTA (HTML)' },
  ],
  shop_product_alert: [
    { tag: '{{alert_title}}', label: 'Tytuł powiadomienia (np. dostępność, spadek ceny)' },
    { tag: '{{alert_message}}', label: 'Treść komunikatu' },
    { tag: '{{alert_url}}', label: 'Docelowy link (URL)' },
    { tag: '{{cta_block}}', label: 'Przycisk CTA (HTML — wstawiany automatycznie)' },
  ],
  shop_order_status: [
    { tag: '{{product_name}}', label: 'Nazwa produktu' },
    { tag: '{{order_ref}}', label: 'Skrócony numer zamówienia (6 znaków)' },
    { tag: '{{status_label}}', label: 'Etykieta statusu po polsku' },
    { tag: '{{status_message}}', label: 'Komunikat dla użytkownika' },
    { tag: '{{tracking_block}}', label: 'Blok HTML z przyciskiem śledzenia (auto)' },
    { tag: '{{profile_url}}', label: 'Link do sekcji zamówień w profilu' },
  ],
};

export function placeholdersForTemplateKey(templateKey) {
  const extra = EMAIL_TEMPLATE_EXTRA_PLACEHOLDERS[templateKey] || [];
  const seen = new Set();
  const list = [];
  for (const item of [...EMAIL_COMMON_PLACEHOLDERS, ...extra]) {
    if (seen.has(item.tag)) continue;
    seen.add(item.tag);
    list.push(item);
  }
  return list;
}