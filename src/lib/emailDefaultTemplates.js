/**
 * Domyślne treści szablonów e-mail (PL/EN) w jednym layoucie netPunkt.
 */

import { wrapNetpunktEmailBody } from './emailLayout.js';

function plWelcomeInner() {
  return `<p>Otrzymałeś konto na <strong>netpunkt.pl</strong>. Zbieraj netPunkt, graj online i wymieniaj nagrody.</p>
  <p>Twój kod polecający: <strong>{{referral_code}}</strong></p>
  <p>Bonus powitalny: <strong>{{bonus_points}}</strong> netPunktów.</p>
  <p style="text-align:center;margin:24px 0">
    <a href="{{site_url}}" style="${'display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600'}">Wejdź na netpunkt.pl</a>
  </p>
  <p style="color:#94a3b8;font-size:13px">E-mail konta: <strong>{{email}}</strong></p>`;
}

function enWelcomeInner() {
  return `<p>Your netpunkt.pl account is ready. Earn netPunkt, play games, and redeem rewards.</p>
  <p>Your referral code: <strong>{{referral_code}}</strong></p>
  <p>Welcome bonus: <strong>{{bonus_points}}</strong> netPunkt.</p>
  <p style="text-align:center;margin:24px 0">
    <a href="{{site_url}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Go to netpunkt.pl</a>
  </p>
  <p style="color:#94a3b8;font-size:13px">Account email: <strong>{{email}}</strong></p>`;
}

const INNER = {
  welcome: { pl: plWelcomeInner(), en: enWelcomeInner() },
  welcome_advertiser: {
    pl: `<p>Twoje konto reklamodawcy dla firmy <strong>{{company_name}}</strong> jest aktywne.</p>
<p>Możesz tworzyć kampanie i zarządzać budżetem w panelu reklamodawcy.</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/AdvertiserPanel" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Panel reklamodawcy</a>
</p>`,
    en: `<p>Your advertiser account for <strong>{{company_name}}</strong> is active.</p>
<p>Create campaigns and manage your budget in the advertiser panel.</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/AdvertiserPanel" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Advertiser panel</a>
</p>`,
  },
  withdrawal_pending: {
    pl: `<p>Zarejestrowaliśmy Twoją wypłatę.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Kwota: <strong>{{amount}}</strong></li>
  <li>Metoda: <strong>{{method}}</strong></li>
</ul>
<p style="color:#94a3b8;font-size:13px">Wypłata zostanie zweryfikowana przez administratora.</p>`,
    en: `<p>We registered your withdrawal request.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Amount: <strong>{{amount}}</strong></li>
  <li>Method: <strong>{{method}}</strong></li>
</ul>
<p style="color:#94a3b8;font-size:13px">An admin will verify your payout.</p>`,
  },
  withdrawal_completed: {
    pl: `<p>Twoja wypłata została zrealizowana.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Kwota: <strong>{{amount}}</strong></li>
  <li>Metoda: <strong>{{method}}</strong></li>
  <li>Data: <strong>{{date}}</strong></li>
</ul>
<p>Dziękujemy za korzystanie z netpunkt.pl.</p>`,
    en: `<p>Your withdrawal has been completed.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Amount: <strong>{{amount}}</strong></li>
  <li>Method: <strong>{{method}}</strong></li>
  <li>Date: <strong>{{date}}</strong></li>
</ul>
<p>Thank you for using netpunkt.pl.</p>`,
  },
  password_reset: {
    pl: `<p>Otrzymaliśmy prośbę o reset hasła do Twojego konta.</p>
<p>Kliknij przycisk, aby ustawić nowe hasło:</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{reset_link}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Ustaw nowe hasło</a>
</p>
<p style="color:#94a3b8;font-size:13px">Jeśli to nie Ty — zignoruj wiadomość. Adres e-mail: <strong>{{email}}</strong></p>`,
    en: `<p>We received a password reset request for your account.</p>
<p>Click the button to set a new password:</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{reset_link}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Set new password</a>
</p>
<p style="color:#94a3b8;font-size:13px">If this wasn't you, ignore this email. Account: <strong>{{email}}</strong></p>`,
  },
  referral_bonus: {
    pl: `<p>Otrzymałeś bonus za polecenie użytkownika <strong>{{referred_user}}</strong>.</p>
<p>Kwota bonusu: <strong>{{bonus_amount}}</strong> netPunktów.</p>
<p>netPunktów zostały dodane do salda <strong>{{points_balance}}</strong>.</p>`,
    en: `<p>You earned a referral bonus for <strong>{{referred_user}}</strong>.</p>
<p>Bonus amount: <strong>{{bonus_amount}}</strong> pts.</p>
<p>Points were added to your balance <strong>{{points_balance}}</strong>.</p>`,
  },
  level_up: {
    pl: `<p>Gratulacje — awansowałeś z poziomu <strong>{{previous_level}}</strong> na <strong>{{new_level}}</strong>!</p>
<p>{{benefits}}</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/Profile" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Zobacz profil</a>
</p>`,
    en: `<p>Congratulations — you leveled up from <strong>{{previous_level}}</strong> to <strong>{{new_level}}</strong>!</p>
<p>{{benefits}}</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/Profile" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">View profile</a>
</p>`,
  },
  shop_weekly_digest: {
    pl: `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 12px">{{digest_message}}</p>
{{product_list}}
{{cta_block}}`,
    en: `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 12px">{{digest_message}}</p>
{{product_list}}
{{cta_block}}`,
  },
  shop_product_alert: {
    pl: `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">{{alert_message}}</p>
{{cta_block}}`,
    en: `<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">{{alert_message}}</p>
{{cta_block}}`,
  },
  shop_order_status: {
    pl: `<p>Produkt: <strong>{{product_name}}</strong></p>
<p style="color:#94a3b8;font-size:12px;margin:0 0 12px">Nr zamówienia: <strong>{{order_ref}}</strong></p>
<p style="color:#e2e8f0;line-height:1.6;margin:0 0 8px">Status: <strong>{{status_label}}</strong></p>
<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">{{status_message}}</p>
{{tracking_block}}
<p style="margin:8px 0 0">
  <a href="{{profile_url}}" style="color:#06b6d4;text-decoration:none;font-weight:600">Zobacz zamówienie w profilu</a>
</p>`,
    en: `<p>Product: <strong>{{product_name}}</strong></p>
<p style="color:#94a3b8;font-size:12px;margin:0 0 12px">Order: <strong>{{order_ref}}</strong></p>
<p style="color:#e2e8f0;line-height:1.6;margin:0 0 8px">Status: <strong>{{status_label}}</strong></p>
<p style="color:#cbd5e1;line-height:1.6;margin:0 0 16px">{{status_message}}</p>
{{tracking_block}}
<p style="margin:8px 0 0">
  <a href="{{profile_url}}" style="color:#06b6d4;text-decoration:none;font-weight:600">View order in profile</a>
</p>`,
  },
};

const HEADINGS = {
  welcome: { pl: 'Witaj na netpunkt.pl', en: 'Welcome to netpunkt.pl' },
  welcome_advertiser: { pl: 'Konto reklamodawcy', en: 'Advertiser account' },
  withdrawal_pending: { pl: 'Wypłata w realizacji', en: 'Withdrawal pending' },
  withdrawal_completed: { pl: 'Wypłata zrealizowana', en: 'Withdrawal completed' },
  password_reset: { pl: 'Reset hasła', en: 'Password reset' },
  referral_bonus: { pl: 'Bonus za polecenie', en: 'Referral bonus' },
  level_up: { pl: 'Awans poziomu', en: 'Level up' },
  shop_order_status: { pl: 'Aktualizacja zamówienia', en: 'Order update' },
  shop_product_alert: { pl: 'Alert ze sklepu', en: 'Shop alert' },
  shop_weekly_digest: { pl: 'Nowości w sklepie', en: 'Shop highlights' },
};

const SUBJECTS = {
  welcome: { pl: 'Witaj na netpunkt.pl', en: 'Welcome to netpunkt.pl' },
  welcome_advertiser: { pl: 'Konto reklamodawcy — netpunkt.pl', en: 'Advertiser account — netpunkt.pl' },
  withdrawal_pending: { pl: 'Wypłata oczekuje — netpunkt.pl', en: 'Withdrawal pending — netpunkt.pl' },
  withdrawal_completed: { pl: 'Wypłata zrealizowana — netpunkt.pl', en: 'Withdrawal completed — netpunkt.pl' },
  password_reset: { pl: 'Reset hasła — netpunkt.pl', en: 'Password reset — netpunkt.pl' },
  referral_bonus: { pl: 'Bonus za polecenie — netpunkt.pl', en: 'Referral bonus — netpunkt.pl' },
  level_up: { pl: 'Awans poziomu — netpunkt.pl', en: 'Level up — netpunkt.pl' },
  shop_order_status: {
    pl: 'Zamówienie {{order_ref}} — {{status_label}}',
    en: 'Order {{order_ref}} — {{status_label}}',
  },
  shop_product_alert: {
    pl: '{{alert_title}} — netpunkt.pl',
    en: '{{alert_title}} — netpunkt.pl',
  },
  shop_weekly_digest: {
    pl: '{{digest_title}} — netpunkt.pl',
    en: '{{digest_title}} — netpunkt.pl',
  },
};

/**
 * @param {string} templateKey
 * @param {{ showBolt?: boolean, logoUrl?: string | null }} [brand]
 */
export function buildDefaultTemplateFields(templateKey, brand = {}) {
  const { showBolt = true, logoUrl = null } = brand;
  const inner = INNER[templateKey];
  const headings = HEADINGS[templateKey];
  const subjects = SUBJECTS[templateKey];
  if (!inner || !headings) return null;

  const showAccountLine = templateKey !== 'password_reset';

  return {
    subject_pl: subjects.pl,
    subject_en: subjects.en,
    body_pl: wrapNetpunktEmailBody({
      heading: headings.pl,
      innerHtml: inner.pl,
      showAccountLine,
      showBolt,
      logoUrl,
    }),
    body_en: wrapNetpunktEmailBody({
      heading: headings.en,
      innerHtml: inner.en,
      showAccountLine,
      showBolt,
      logoUrl,
    }),
  };
}

export const DEFAULT_TEMPLATE_KEYS = Object.keys(INNER);